const names = [
  'VirusTotal', 'Shodan', 'IPinfo', 'AbuseIPDB', 'urlscan.io',
  'AlienVault OTX', 'GreyNoise', 'ViewDNS', 'Pulsedive', 'DNSDumpster'
];

const MONO = {
  'VirusTotal': 'VT',
  'Shodan': 'SH',
  'IPinfo': 'IP',
  'AbuseIPDB': 'AB',
  'urlscan.io': 'US',
  'AlienVault OTX': 'OTX',
  'GreyNoise': 'GN',
  'ViewDNS': 'VD',
  'Pulsedive': 'PD',
  'DNSDumpster': 'DD',
};

const REPORTS_STORAGE_KEY = 'thewizard8k_reports_v1';
let report = null;
let statusState = {};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const slug = name => 'card-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function badgeLabel(status) {
  switch (status) {
    case 'running': return 'RUNNING';
    case 'success': return 'RUN / OK';
    case 'error': return 'FAIL';
    case 'not_configured': return 'NO KEY';
    case 'no_data': return 'NO DATA';
    case 'not_applicable': return 'N/A';
    case 'not_integrated': return 'UNLINKED';
    default: return 'IDLE';
  }
}

/* View Navigation */
function switchView(viewName) {
  document.querySelectorAll('.view').forEach(v => {
    const active = v.id === `view-${viewName}`;
    v.hidden = !active;
    v.classList.toggle('active', active);
  });
  document.querySelectorAll('.nav[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
}

document.querySelectorAll('.nav[data-view]').forEach(btn => {
  btn.onclick = () => switchView(btn.dataset.view);
});

$('goto-ti').onclick = () => switchView('threat-intel');
$('ti-go-search').onclick = () => switchView('investigations');
$('reports-go-search').onclick = () => switchView('investigations');

/* Quick Samples */
document.querySelectorAll('.sample-btn').forEach(btn => {
  btn.onclick = () => {
    $('target').value = btn.dataset.sample;
    $('run').click();
  };
});

/* Status Bar */
function initStatusState(mode = 'idle') {
  statusState = {};
  for (const name of names) {
    statusState[name] = {
      status: mode,
      summary: mode === 'running' ? 'Querying provider…' : 'Waiting to run',
    };
  }
}

function renderStatusBar() {
  const bar = $('status-bar');
  bar.innerHTML = names.map(name => {
    const info = statusState[name] || { status: 'idle', summary: '' };
    const st = info.status || 'idle';
    const tip = info.error ? `${info.summary}: ${info.error}` : (info.summary || '');
    return `<div class="sb-item sb-${esc(st)}" data-provider="${esc(name)}" title="${esc(tip)}">
      <span class="sb-name">${esc(name)}</span>
      <span class="sb-badge"><i class="sb-dot"></i>${esc(badgeLabel(st))}</span>
    </div>`;
  }).join('');

  bar.querySelectorAll('.sb-item').forEach(el => {
    el.onclick = () => {
      const targetCard = $(slug(el.dataset.provider));
      if (targetCard) targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
  });

  const vals = Object.values(statusState);
  const runningCount = vals.filter(v => v.status === 'running').length;
  const doneCount = vals.length - runningCount;
  const okCount = vals.filter(v => v.status === 'success').length;
  const failCount = vals.filter(v => v.status === 'error').length;
  const idleCount = vals.filter(v => v.status === 'idle').length;

  const fill = $('progress-fill');
  const summaryEl = $('status-summary');

  if (idleCount === vals.length) {
    fill.style.width = '0%';
    summaryEl.textContent = `IDLE · ${vals.length} PROVIDERS READY`;
  } else if (runningCount > 0) {
    const pct = Math.round((doneCount / vals.length) * 100);
    fill.style.width = `${pct}%`;
    summaryEl.textContent = `RUNNING · ${doneCount} / ${vals.length} COMPLETED · ${okCount} OK · ${failCount} FAIL`;
  } else {
    fill.style.width = '100%';
    const otherCount = vals.length - okCount - failCount;
    summaryEl.textContent = `COMPLETED · ${okCount} RUN/OK · ${failCount} FAIL · ${otherCount} SKIPPED/NO DATA`;
  }
}

function showError(msg) {
  const errEl = $('error');
  if (!msg) {
    errEl.textContent = '';
    errEl.hidden = true;
    return;
  }
  errEl.textContent = msg;
  errEl.hidden = false;
}

async function health() {
  try {
    const r = await fetch('/api/health');
    const d = await r.json();
    const configured = Object.values(d.providers).filter(Boolean).length;
    $('count').textContent = `${configured} / ${names.length} API KEYS CONFIGURED`;
    $('config-warning').hidden = configured > 0;
    $('providers').innerHTML = names.map(x => `
      <div class="provider">
        <b>${esc(x)}</b>
        <span><i class="dot ${d.providers[x] ? 'on' : ''}">●</i> ${d.providers[x] ? 'KEY CONFIGURED' : 'KEY NOT CONFIGURED'}</span>
      </div>
    `).join('');
  } catch (e) {
    $('count').textContent = 'Backend unavailable';
    $('sys-status').textContent = '● BACKEND OFFLINE';
    $('sys-status').style.color = 'var(--red)';
  }
}

/* Results Rendering */
function renderResults(d) {
  const entries = Object.entries(d.results);
  const ok = entries.filter(([, v]) => v.status === 'success').length;
  const fail = entries.filter(([, v]) => v.status === 'error').length;
  const other = entries.length - ok - fail;

  $('title').textContent = `Investigation: ${d.target} (${d.target_type.toUpperCase()})`;
  $('metrics').innerHTML = `
    <div class="metric"><small>PROVIDERS QUERIED</small><b>${entries.length}</b></div>
    <div class="metric"><small>RUN / OK</small><b style="color:var(--aqua)">${ok}</b></div>
    <div class="metric"><small>FAILED</small><b style="color:var(--red)">${fail}</b></div>
    <div class="metric"><small>NO KEY / NO DATA / N/A</small><b>${other}</b></div>
  `;

  $('cards').innerHTML = entries.map(([n, v]) => {
    const st = v.status || 'unknown';
    const jsonText = JSON.stringify(v.data || {}, null, 2);
    return `<article class="card" id="${slug(n)}">
      <div class="cardhead">
        <div class="card-title">
          <span class="card-mono">${esc(MONO[n] || 'OS')}</span>
          <b>${esc(n)}</b>
        </div>
        <span class="pill ${esc(st)}">${esc(badgeLabel(st))}</span>
      </div>
      <div class="summary">${esc(v.summary || 'No summary')}${v.error ? ' · ' + esc(v.error) : ''}</div>
      <details>
        <summary>
          <span>VIEW PROVIDER DATA</span>
        </summary>
        <div class="details-bar" style="margin-top:8px">
          <small>RAW JSON PAYLOAD</small>
          <button type="button" class="copy-json-btn" data-copy="${esc(n)}">COPY JSON</button>
        </div>
        <pre id="json-${slug(n)}">${esc(jsonText)}</pre>
      </details>
    </article>`;
  }).join('');

  $('cards').querySelectorAll('.copy-json-btn').forEach(btn => {
    btn.onclick = async () => {
      const pre = $('json-' + slug(btn.dataset.copy));
      if (!pre) return;
      try {
        await navigator.clipboard.writeText(pre.textContent);
        btn.textContent = 'COPIED';
        setTimeout(() => { btn.textContent = 'COPY JSON'; }, 1500);
      } catch {
        btn.textContent = 'FAILED';
      }
    };
  });

  $('results').hidden = false;
  renderThreatIntel(d);
}

/* Threat Intelligence View */
function extractSignal(provider, res) {
  const data = res.data || {};
  if (res.status !== 'success') {
    return { risk: badgeLabel(res.status), tone: res.status, details: res.error || res.summary || '-' };
  }
  switch (provider) {
    case 'VirusTotal': {
      const stats = data.analysis_stats || {};
      const mal = stats.malicious || 0;
      const susp = stats.suspicious || 0;
      return {
        risk: mal > 0 ? 'HIGH / MALICIOUS' : (susp > 0 ? 'MEDIUM / SUSPICIOUS' : 'CLEAN'),
        tone: mal > 0 ? 'error' : (susp > 0 ? 'not_configured' : 'success'),
        details: `${mal} malicious, ${susp} suspicious, reputation ${data.reputation ?? 'n/a'}`,
      };
    }
    case 'AbuseIPDB': {
      const score = data.abuseConfidenceScore || 0;
      return {
        risk: score >= 50 ? `HIGH (${score}%)` : (score > 0 ? `LOW (${score}%)` : 'CLEAN (0%)'),
        tone: score >= 50 ? 'error' : (score > 0 ? 'not_configured' : 'success'),
        details: `${data.totalReports || 0} reports · ISP: ${data.isp || 'unknown'}`,
      };
    }
    case 'GreyNoise': {
      const cls = (data.classification || 'unknown').toUpperCase();
      return {
        risk: cls,
        tone: cls === 'MALICIOUS' ? 'error' : (cls === 'BENIGN' ? 'success' : 'no_data'),
        details: `Noise: ${Boolean(data.noise)} · RIOT: ${Boolean(data.riot)}${data.name ? ' · ' + data.name : ''}`,
      };
    }
    case 'Pulsedive': {
      const risk = (data.risk || 'unknown').toUpperCase();
      return {
        risk,
        tone: risk === 'HIGH' || risk === 'CRITICAL' ? 'error' : (risk === 'NONE' ? 'success' : 'not_configured'),
        details: `Recommended: ${data.risk_recommended || 'n/a'}`,
      };
    }
    case 'AlienVault OTX': {
      const count = data.pulse_info?.count || 0;
      return {
        risk: count > 0 ? `${count} PULSES` : 'NO PULSES',
        tone: count > 0 ? 'not_configured' : 'success',
        details: res.summary,
      };
    }
    case 'Shodan': {
      const vulns = Array.isArray(data.vulns) ? data.vulns.length : 0;
      return {
        risk: vulns > 0 ? `${vulns} VULNS` : 'EXPOSURE INFO',
        tone: vulns > 0 ? 'error' : 'no_data',
        details: res.summary,
      };
    }
    default:
      return { risk: 'INFORMATIONAL', tone: 'success', details: res.summary || '-' };
  }
}

function renderThreatIntel(d) {
  if (!d) return;
  $('ti-target-label').textContent = `${d.target} (${d.target_type.toUpperCase()})`;
  $('ti-empty').hidden = true;
  $('ti-content').hidden = false;

  const entries = Object.entries(d.results || {});
  const signals = entries.map(([name, res]) => ({ name, res, sig: extractSignal(name, res) }));
  const highCount = signals.filter(s => s.sig.tone === 'error' && s.res.status === 'success').length;
  const warnCount = signals.filter(s => s.sig.tone === 'not_configured' && s.res.status === 'success').length;
  const cleanCount = signals.filter(s => s.sig.tone === 'success' && s.res.status === 'success').length;

  const badge = $('ti-badge');
  badge.textContent = String(highCount + warnCount);
  badge.hidden = (highCount + warnCount) === 0;

  $('ti-metrics').innerHTML = `
    <div class="metric"><small>TARGET INDICATOR</small><b style="font-size:17px">${esc(d.target)}</b></div>
    <div class="metric"><small>HIGH-RISK SIGNALS</small><b style="color:var(--red)">${highCount}</b></div>
    <div class="metric"><small>MODERATE / PULSES</small><b style="color:var(--amber)">${warnCount}</b></div>
    <div class="metric"><small>CLEAN / BENIGN</small><b style="color:var(--aqua)">${cleanCount}</b></div>
  `;

  $('ti-rows').innerHTML = signals.map(({ name, res, sig }) => `
    <tr>
      <td><strong>${esc(name)}</strong></td>
      <td><span class="pill ${esc(res.status)}">${esc(badgeLabel(res.status))}</span></td>
      <td><span class="pill ${esc(sig.tone)}">${esc(sig.risk)}</span></td>
      <td>${esc(sig.details)}</td>
    </tr>
  `).join('');
}

/* Reports History (localStorage) */
function loadSavedReports() {
  try {
    return JSON.parse(localStorage.getItem(REPORTS_STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveReportToHistory(d) {
  const list = loadSavedReports();
  list.unshift(d);
  localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(list.slice(0, 25)));
  renderReports();
}

async function exportReport(d) {
  if (!d) return;
  const r = await fetch('/api/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(d),
  });
  if (!r.ok) {
    showError('Excel export failed');
    return;
  }
  const u = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = u;
  a.download = `TheWizard8k_OSINT_${d.target}.xlsx`;
  a.click();
  URL.revokeObjectURL(u);
}

function renderReports() {
  const list = loadSavedReports();
  const badge = $('reports-badge');
  badge.textContent = String(list.length);
  badge.hidden = list.length === 0;

  $('reports-empty').hidden = list.length > 0;
  $('reports-list').hidden = list.length === 0;

  $('reports-list').innerHTML = list.map((item, idx) => {
    const vals = Object.values(item.results || {});
    const ok = vals.filter(v => v.status === 'success').length;
    const fail = vals.filter(v => v.status === 'error').length;
    const ts = item.investigated_at ? new Date(item.investigated_at).toLocaleString() : 'Unknown time';
    return `<div class="report-row">
      <div class="report-meta">
        <strong>${esc(item.target)} <span class="pill success">${esc((item.target_type || '').toUpperCase())}</span></strong>
        <small>${esc(ts)} · ${ok} RUN/OK · ${fail} FAIL · ${vals.length} TOTAL</small>
      </div>
      <div class="action-group">
        <button type="button" class="secondary" data-open="${idx}">⌕ OPEN</button>
        <button type="button" class="secondary" data-xlsx="${idx}">⇩ EXCEL</button>
      </div>
    </div>`;
  }).join('');

  $('reports-list').querySelectorAll('[data-open]').forEach(btn => {
    btn.onclick = () => {
      const item = list[Number(btn.dataset.open)];
      if (!item) return;
      report = item;
      $('target').value = item.target;
      for (const [name, res] of Object.entries(item.results || {})) {
        statusState[name] = res;
      }
      renderStatusBar();
      renderResults(item);
      switchView('investigations');
    };
  });

  $('reports-list').querySelectorAll('[data-xlsx]').forEach(btn => {
    btn.onclick = () => exportReport(list[Number(btn.dataset.xlsx)]);
  });
}

$('clear-reports').onclick = () => {
  localStorage.removeItem(REPORTS_STORAGE_KEY);
  renderReports();
};

/* Investigation Execution */
async function runStreamingInvestigation(target) {
  const response = await fetch(`/api/investigate/stream?target=${encodeURIComponent(target)}`);
  if (!response.ok) {
    let errMsg = 'Investigation failed';
    try {
      const errJson = await response.json();
      errMsg = errJson.error || errMsg;
    } catch (_) {}
    throw new Error(errMsg);
  }
  if (!response.body) throw new Error('Streaming not supported');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalData = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';

    for (const chunk of chunks) {
      const lines = chunk.split('\n');
      let eventType = 'message';
      const dataLines = [];
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      const payload = JSON.parse(dataLines.join('\n'));

      if (eventType === 'provider' && payload.provider) {
        statusState[payload.provider] = payload.result;
        renderStatusBar();
      } else if (eventType === 'done') {
        finalData = payload;
      }
    }
  }
  return finalData;
}

async function runFallbackInvestigation(target) {
  const r = await fetch('/api/investigate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Investigation failed');
  for (const [name, res] of Object.entries(d.results || {})) {
    statusState[name] = res;
  }
  renderStatusBar();
  return d;
}

$('run').onclick = async () => {
  const target = $('target').value.trim();
  showError('');
  if (!target) {
    showError('Enter an IP address, domain, or URL.');
    return;
  }

  $('run').disabled = true;
  $('run').textContent = 'QUERYING PROVIDERS…';
  initStatusState('running');
  renderStatusBar();

  try {
    let data = null;
    try {
      data = await runStreamingInvestigation(target);
    } catch (streamErr) {
      if (streamErr.message && streamErr.message.includes('Enter a valid')) throw streamErr;
      data = await runFallbackInvestigation(target);
    }

    if (!data) throw new Error('No investigation data received.');
    report = data;
    for (const [name, res] of Object.entries(data.results || {})) {
      statusState[name] = res;
    }
    renderStatusBar();
    renderResults(data);
    saveReportToHistory(data);
  } catch (e) {
    initStatusState('idle');
    renderStatusBar();
    showError(e.message || 'Investigation failed');
  } finally {
    $('run').disabled = false;
    $('run').textContent = '↗ RUN INVESTIGATION';
  }
};

$('target').onkeydown = e => {
  if (e.key === 'Enter') $('run').click();
};

$('export').onclick = () => exportReport(report);

initStatusState('idle');
renderStatusBar();
renderReports();
health();
