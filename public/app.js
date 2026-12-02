const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const exact = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
let meta;
function params() { const q = new URLSearchParams(); ['service','start','end','search'].forEach((key) => { const value = $(key).value; if (value && value !== 'all') q.set(key, value); }); return q; }
async function get(path) { const response = await fetch(path); if (!response.ok) throw new Error((await response.json()).error || 'Could not load dashboard data'); return response.json(); }
function sparkline(daily) { if (!daily.length) return '<p class="empty">No records match these filters.</p>'; const w = 760, h = 210, pad = 14, max = Math.max(...daily.map(d => d.requests)); const points = daily.map((d, i) => `${pad + i * ((w - pad * 2) / Math.max(daily.length - 1, 1))},${h - pad - (d.requests / max) * (h - pad * 2)}`).join(' '); return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#7c5cff" stop-opacity=".34"/><stop offset="1" stop-color="#7c5cff" stop-opacity="0"/></linearGradient></defs><polygon points="${pad},${h - pad} ${points} ${w-pad},${h-pad}" fill="url(#fill)"/><polyline points="${points}" fill="none" stroke="#a896ff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`; }
function renderTable(rows) { $('table-body').innerHTML = rows.map(r => `<tr><td>${r.date}</td><td><b>${r.service}</b></td><td>${r.region}</td><td>${exact.format(r.requests)}</td><td>${exact.format(r.errors)}</td><td>${r.p95_ms == null ? '<em>Unavailable</em>' : `${r.p95_ms} ms`}</td><td>${money.format(r.cost_usd)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No validated records found.</td></tr>'; }
async function load() {
  try {
    const q = params().toString(); const suffix = q ? `?${q}` : '';
    const [summary, trends, usage] = await Promise.all([get(`/api/summary${suffix}`), get(`/api/trends${suffix}`), get(`/api/usage${suffix}`)]);
    $('requests').textContent = fmt.format(summary.requests); $('error-rate').textContent = `${summary.errorRate}%`; $('error-detail').textContent = `${exact.format(summary.errors)} errors`; $('latency').textContent = summary.p95Ms == null ? '—' : `${summary.p95Ms} ms`; $('cost').textContent = money.format(summary.cost);
    $('records').textContent = `${summary.records} validated records`; $('result-note').textContent = `${summary.records} records · ${q ? 'filtered view' : 'all validated data'}`;
    $('chart').innerHTML = sparkline(trends.daily); const peak = trends.daily.reduce((a, b) => !a || b.requests > a.requests ? b : a, null); $('peak-label').textContent = peak ? `Peak ${fmt.format(peak.requests)}` : '';
    $('risks').innerHTML = trends.worsening.length ? trends.worsening.map(r => `<div class="risk"><b>${r.service}</b><span>+${r.errorRateChange}% errors · +${r.latencyChange} ms p95</span></div>`).join('') : '<p class="empty">No service crossed the worsening threshold in this view.</p>';
    renderTable(usage.data);
  } catch (error) { $('result-note').textContent = error.message; }
}
async function init() { meta = await get('/api/meta'); meta.services.forEach(s => $('service').insertAdjacentHTML('beforeend', `<option value="${s}">${s}</option>`)); $('start').min = $('end').min = meta.dateRange.start; $('start').max = $('end').max = meta.dateRange.end; $('start').value = meta.dateRange.start; $('end').value = meta.dateRange.end; const q = meta.dataQuality; $('quality').textContent = `Data quality: ${q.received} source rows · ${q.duplicates} duplicate removed · ${q.dropped} invalid record removed · ${q.missingLatency} missing latency value retained safely.`; document.querySelectorAll('input, select').forEach(el => el.addEventListener('change', load)); $('search').addEventListener('input', () => { clearTimeout(window.searchTimer); window.searchTimer = setTimeout(load, 180); }); $('reset').onclick = () => { $('service').value = 'all'; $('search').value = ''; $('start').value = meta.dateRange.start; $('end').value = meta.dateRange.end; load(); }; load(); }
init().catch(error => { $('result-note').textContent = error.message; });
