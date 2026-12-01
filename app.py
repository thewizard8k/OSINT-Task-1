from flask import Flask, request, jsonify, send_from_directory, send_file, Response, stream_with_context
from dotenv import load_dotenv
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from io import BytesIO
from urllib.parse import urlparse
import os
import re
import ipaddress
import json
from openpyxl import Workbook
from backend.providers import PROVIDERS

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / '.env')
app = Flask(__name__, static_folder='frontend', static_url_path='')

DOMAIN_RE = re.compile(
    r'(?=.{1,253}$)([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{2,59})'
)


def _extract_host(raw):
    text = (raw or '').strip().strip('"\'')
    if not text:
        raise ValueError('Enter an IP address or domain.')

    # Try direct IP first (handles bare IPv4 and IPv6)
    try:
        ipaddress.ip_address(text)
        return text
    except ValueError:
        pass

    # Handle URLs or host/path inputs
    if '://' in text or '/' in text or '?' in text or '#' in text:
        parsed = urlparse(text if '://' in text else f'http://{text}')
        if parsed.hostname:
            text = parsed.hostname
    elif text.startswith('[') and ']' in text:
        # [IPv6]:port or [IPv6]
        inner = text[1:text.index(']')]
        text = inner
    elif text.count(':') == 1:
        host, port = text.split(':', 1)
        if port.isdigit():
            text = host

    return text.strip().rstrip('.')


def validate_target(raw):
    target = _extract_host(raw)
    if not target:
        raise ValueError('Enter an IP address or domain.')
    try:
        ipaddress.ip_address(target)
        return target, 'ip'
    except ValueError:
        pass
    if len(target) > 253 or not DOMAIN_RE.fullmatch(target):
        raise ValueError('Enter a valid IPv4, IPv6, or domain name (e.g. 8.8.8.8 or example.com).')
    return target.lower(), 'domain'


def _run_provider(name, spec, target, kind):
    try:
        return spec['fn'](target, kind)
    except Exception as exc:
        return {
            'status': 'error',
            'summary': 'Provider request failed',
            'error': str(exc),
            'data': {},
            'retrieved_at': datetime.now(timezone.utc).isoformat(),
        }


@app.get('/')
def home():
    return send_from_directory('frontend', 'index.html')


@app.get('/api/health')
def health():
    providers_health = {
        name: bool(spec.get('integrated', True) and os.getenv(spec['env'], '').strip())
        for name, spec in PROVIDERS.items()
    }
    return jsonify({'status': 'ok', 'providers': providers_health})


@app.post('/api/investigate')
def investigate():
    body = request.get_json(silent=True) or {}
    try:
        target, kind = validate_target(body.get('target'))
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400

    results = {}
    with ThreadPoolExecutor(max_workers=min(10, len(PROVIDERS))) as pool:
        futures = {pool.submit(_run_provider, name, spec, target, kind): name for name, spec in PROVIDERS.items()}
        for future in as_completed(futures):
            name = futures[future]
            results[name] = future.result()

    ordered = {name: results[name] for name in PROVIDERS}
    return jsonify({
        'target': target,
        'target_type': kind,
        'investigated_at': datetime.now(timezone.utc).isoformat(),
        'results': ordered,
    })


@app.get('/api/investigate/stream')
def investigate_stream():
    raw_target = request.args.get('target', '')
    try:
        target, kind = validate_target(raw_target)
    except ValueError as exc:
        return jsonify({'error': str(exc)}), 400

    def sse(event, payload):
        return f'event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n'

    @stream_with_context
    def generate():
        yield sse('init', {'target': target, 'target_type': kind, 'providers': list(PROVIDERS.keys())})
        results = {}
        with ThreadPoolExecutor(max_workers=min(10, len(PROVIDERS))) as pool:
            futures = {pool.submit(_run_provider, name, spec, target, kind): name for name, spec in PROVIDERS.items()}
            for future in as_completed(futures):
                name = futures[future]
                res = future.result()
                results[name] = res
                yield sse('provider', {'provider': name, 'result': res})

        ordered = {name: results[name] for name in PROVIDERS}
        yield sse('done', {
            'target': target,
            'target_type': kind,
            'investigated_at': datetime.now(timezone.utc).isoformat(),
            'results': ordered,
        })

    return Response(
        generate(),
        mimetype='text/event-stream',
        headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no'},
    )


@app.post('/api/export')
def export():
    body = request.get_json(silent=True) or {}
    target = str(body.get('target', 'investigation'))
    kind = str(body.get('target_type', 'unknown'))
    results = body.get('results') or {}

    wb = Workbook()
    ws_summary = wb.active
    ws_summary.title = 'Executive Summary'
    ws_summary.append(['Target', 'Target Type', 'Provider', 'Status', 'Summary', 'Retrieved UTC', 'Error'])

    ws_details = wb.create_sheet(title='Provider Details')
    ws_details.append(['Provider', 'Field', 'Value'])

    for provider, r in results.items():
        if not isinstance(r, dict):
            continue
        ws_summary.append([
            target,
            kind,
            provider,
            r.get('status', ''),
            r.get('summary', ''),
            r.get('retrieved_at', ''),
            r.get('error', '') or '',
        ])
        for field, value in (r.get('data') or {}).items():
            formatted = json.dumps(value, ensure_ascii=False, default=str) if isinstance(value, (dict, list)) else str(value)
            ws_details.append([provider, field, formatted])

    for ws in wb.worksheets:
        ws.freeze_panes = 'A2'
        if ws.max_row >= 1 and ws.max_column >= 1:
            ws.auto_filter.ref = ws.dimensions
        for col in ws.columns:
            max_len = max((len(str(c.value or '')) for c in col), default=0)
            ws.column_dimensions[col[0].column_letter].width = min(max(max_len + 2, 12), 65)

    output = BytesIO()
    wb.save(output)
    output.seek(0)
    safe = re.sub(r'[^A-Za-z0-9_.-]', '_', target)[:80] or 'investigation'
    return send_file(
        output,
        as_attachment=True,
        download_name=f'TheWizard8k_OSINT_{safe}_{datetime.now():%Y%m%d_%H%M%S}.xlsx',
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=False)
