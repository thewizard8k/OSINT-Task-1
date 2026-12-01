import os
import requests
from datetime import datetime, timezone
from urllib.parse import quote

TIMEOUT = 20


def result(status, summary, data=None, error=None):
    return {
        'status': status,
        'summary': summary,
        'data': data or {},
        'error': error,
        'retrieved_at': datetime.now(timezone.utc).isoformat(),
    }


def key(name):
    return os.getenv(name, '').strip()


def get_json(url, headers=None, params=None):
    try:
        r = requests.get(url, headers=headers or {}, params=params or {}, timeout=TIMEOUT)
    except requests.Timeout:
        raise RuntimeError(f'Request timed out after {TIMEOUT}s')
    except requests.RequestException as exc:
        raise RuntimeError(f'Network error: {exc}')

    if r.status_code == 404:
        return {'_not_found': True}

    if not r.ok:
        detail = ''
        try:
            payload = r.json()
            if isinstance(payload, dict):
                detail = (
                    payload.get('error', {}).get('message')
                    if isinstance(payload.get('error'), dict)
                    else payload.get('error') or payload.get('message') or ''
                )
        except ValueError:
            detail = r.text[:160].strip()
        msg = f'HTTP {r.status_code}'
        if detail:
            msg = f'{msg}: {detail}'
        raise RuntimeError(msg)

    try:
        return r.json()
    except ValueError as exc:
        raise RuntimeError(f'Invalid JSON response: {exc}')


def virustotal(t, k):
    api = key('VIRUSTOTAL_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    ep = 'ip_addresses' if k == 'ip' else 'domains'
    d = get_json(f'https://www.virustotal.com/api/v3/{ep}/{quote(t, safe="")}', {'x-apikey': api})
    if d.get('_not_found'):
        return result('no_data', 'No VirusTotal record found')
    a = d.get('data', {}).get('attributes', {})
    s = a.get('last_analysis_stats', {})
    return result(
        'success',
        f"{s.get('malicious', 0)} malicious · {s.get('suspicious', 0)} suspicious",
        {
            'reputation': a.get('reputation'),
            'analysis_stats': s,
            'country': a.get('country'),
            'as_owner': a.get('as_owner'),
            'categories': a.get('categories'),
            'last_analysis_date': a.get('last_analysis_date'),
        },
    )


def shodan(t, k):
    api = key('SHODAN_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    if k == 'ip':
        d = get_json(f'https://api.shodan.io/shodan/host/{quote(t, safe="")}', params={'key': api})
        if d.get('_not_found'):
            return result('no_data', 'No Shodan host record found')
        if d.get('error'):
            return result('error', 'Shodan API error', {}, str(d['error']))
        fields = {
            x: d.get(x)
            for x in [
                'ip_str', 'hostnames', 'domains', 'org', 'isp', 'asn',
                'country_name', 'city', 'ports', 'tags', 'last_update', 'vulns',
            ]
        }
        return result('success', f"{len(d.get('ports', []))} observed open ports", fields)
    d = get_json(f'https://api.shodan.io/dns/domain/{quote(t, safe="")}', params={'key': api})
    if d.get('_not_found'):
        return result('no_data', 'No Shodan domain record found')
    if d.get('error'):
        return result('error', 'Shodan API error', {}, str(d['error']))
    return result(
        'success',
        f"{len(d.get('subdomains', []))} subdomains returned",
        {x: d.get(x) for x in ['domain', 'tags', 'subdomains', 'data', 'more']},
    )


def ipinfo(t, k):
    api = key('IPINFO_API_KEY')
    if not api:
        return result('not_configured', 'API token not configured')
    if k != 'ip':
        return result('not_applicable', 'IPinfo lookup is IP-focused in this version')
    d = get_json(f'https://ipinfo.io/{quote(t, safe="")}/json', params={'token': api})
    if d.get('_not_found'):
        return result('no_data', 'No IPinfo record found')
    if d.get('error'):
        err = d['error'].get('message') if isinstance(d['error'], dict) else str(d['error'])
        return result('error', 'IPinfo API error', {}, err)
    return result('success', f"{d.get('org', 'Organization unknown')} · {d.get('country', 'Country unknown')}", d)


def abuseipdb(t, k):
    api = key('ABUSEIPDB_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    if k != 'ip':
        return result('not_applicable', 'AbuseIPDB check endpoint accepts IP addresses')
    d = get_json(
        'https://api.abuseipdb.com/api/v2/check',
        {'Key': api, 'Accept': 'application/json'},
        {'ipAddress': t, 'maxAgeInDays': '90', 'verbose': ''},
    )
    if d.get('_not_found'):
        return result('no_data', 'No AbuseIPDB record found')
    if d.get('errors'):
        return result('error', 'AbuseIPDB API error', {}, str(d['errors']))
    x = d.get('data', {})
    return result(
        'success',
        f"Abuse confidence {x.get('abuseConfidenceScore', 0)}% · {x.get('totalReports', 0)} reports",
        x,
    )


def urlscan(t, k):
    api = key('URLSCAN_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    q = f'domain:{t}' if k == 'domain' else f'page.ip:{t}'
    d = get_json('https://urlscan.io/api/v1/search/', {'API-Key': api}, {'q': q, 'size': 10})
    if d.get('_not_found'):
        return result('no_data', 'No urlscan.io record found')
    hits = []
    for x in d.get('results', []):
        p = x.get('page', {})
        hits.append({
            'url': p.get('url'),
            'domain': p.get('domain'),
            'ip': p.get('ip'),
            'country': p.get('country'),
            'scan_id': x.get('_id'),
            'verdicts': x.get('verdicts'),
        })
    return result('success', f"{d.get('total', len(hits))} existing scans matched", {'total': d.get('total', len(hits)), 'matches': hits})


def otx(t, k):
    api = key('OTX_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    typ = ('IPv6' if ':' in t else 'IPv4') if k == 'ip' else 'domain'
    d = get_json(
        f'https://otx.alienvault.com/api/v1/indicators/{typ}/{quote(t, safe="")}/general',
        {'X-OTX-API-KEY': api},
    )
    if d.get('_not_found'):
        return result('no_data', 'No AlienVault OTX record found')
    return result(
        'success',
        f"Pulse count: {d.get('pulse_info', {}).get('count', 0)}",
        {
            'indicator': d.get('indicator'),
            'type': d.get('type'),
            'pulse_info': d.get('pulse_info'),
            'reputation': d.get('reputation'),
            'validation': d.get('validation'),
        },
    )


def greynoise(t, k):
    api = key('GREYNOISE_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    if k != 'ip' or ':' in t:
        return result('not_applicable', 'GreyNoise Community lookup supports IPv4 in this version')
    d = get_json(
        f'https://api.greynoise.io/v3/community/{quote(t, safe="")}',
        {'key': api, 'Accept': 'application/json'},
    )
    if d.get('_not_found'):
        return result('no_data', 'IP not observed in GreyNoise')
    return result(
        'success',
        f"Classification: {d.get('classification', 'unknown')}",
        {x: d.get(x) for x in ['ip', 'noise', 'riot', 'classification', 'name', 'link', 'last_seen', 'message']},
    )


def viewdns(t, k):
    api = key('VIEWDNS_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    if k != 'domain':
        return result('not_applicable', 'ViewDNS integration uses reverse-IP lookup for domain input')
    d = get_json('https://api.viewdns.info/reverseip/', params={'host': t, 'apikey': api, 'output': 'json'})
    if d.get('_not_found'):
        return result('no_data', 'No ViewDNS record found')
    resp = d.get('response', {})
    if resp.get('error'):
        return result('error', 'ViewDNS API error', {}, str(resp['error']))
    return result('success', f"{len(resp.get('records', []))} reverse-IP records", {'domain': t, 'response': resp})


def pulsedive(t, k):
    api = key('PULSEDIVE_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    d = get_json('https://pulsedive.com/api/info.php', params={'indicator': t, 'key': api, 'pretty': '1'})
    if d.get('_not_found'):
        return result('no_data', 'No Pulsedive record found')
    if d.get('error'):
        return result('error', 'Pulsedive API error', {}, str(d['error']))
    return result(
        'success',
        f"Risk: {d.get('risk', 'unknown')}",
        {
            x: d.get(x)
            for x in [
                'iid', 'indicator', 'type', 'risk', 'risk_recommended',
                'threats', 'feeds', 'attributes', 'seen', 'stamp_added', 'stamp_updated',
            ]
        },
    )


def dnsdumpster(t, k):
    api = key('DNSDUMPSTER_API_KEY')
    if not api:
        return result('not_configured', 'API key not configured')
    if k != 'domain':
        return result('not_applicable', 'DNSDumpster API lookup supports domain input')
    d = get_json(f'https://api.dnsdumpster.com/domain/{quote(t, safe="")}', {'X-API-Key': api})
    if d.get('_not_found'):
        return result('no_data', 'No DNSDumpster record found')
    if d.get('error'):
        return result('error', 'DNSDumpster API error', {}, str(d['error']))
    a_recs = d.get('a', [])
    ns_recs = d.get('ns', [])
    mx_recs = d.get('mx', [])
    return result(
        'success',
        f"{len(a_recs)} A · {len(ns_recs)} NS · {len(mx_recs)} MX records",
        d,
    )


PROVIDERS = {
    'VirusTotal': {'env': 'VIRUSTOTAL_API_KEY', 'fn': virustotal, 'integrated': True},
    'Shodan': {'env': 'SHODAN_API_KEY', 'fn': shodan, 'integrated': True},
    'IPinfo': {'env': 'IPINFO_API_KEY', 'fn': ipinfo, 'integrated': True},
    'AbuseIPDB': {'env': 'ABUSEIPDB_API_KEY', 'fn': abuseipdb, 'integrated': True},
    'urlscan.io': {'env': 'URLSCAN_API_KEY', 'fn': urlscan, 'integrated': True},
    'AlienVault OTX': {'env': 'OTX_API_KEY', 'fn': otx, 'integrated': True},
    'GreyNoise': {'env': 'GREYNOISE_API_KEY', 'fn': greynoise, 'integrated': True},
    'ViewDNS': {'env': 'VIEWDNS_API_KEY', 'fn': viewdns, 'integrated': True},
    'Pulsedive': {'env': 'PULSEDIVE_API_KEY', 'fn': pulsedive, 'integrated': True},
    'DNSDumpster': {'env': 'DNSDUMPSTER_API_KEY', 'fn': dnsdumpster, 'integrated': True},
}
