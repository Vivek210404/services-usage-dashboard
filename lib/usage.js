const REQUIRED_TEXT_FIELDS = ['date', 'service', 'region'];
const NUMERIC_FIELDS = ['requests', 'errors', 'cost_usd'];

function isValidDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function normaliseService(value) {
  return value.trim().toLowerCase();
}

function cleanUsage(rawRows) {
  const issues = { received: Array.isArray(rawRows) ? rawRows.length : 0, dropped: 0, duplicates: 0, missingLatency: 0, invalidCost: 0, normalisedServices: 0 };
  const seen = new Set();
  const rows = [];

  for (const raw of Array.isArray(rawRows) ? rawRows : []) {
    if (!raw || REQUIRED_TEXT_FIELDS.some((field) => typeof raw[field] !== 'string' || !raw[field].trim()) || !isValidDate(raw.date)) {
      issues.dropped += 1;
      continue;
    }
    if (NUMERIC_FIELDS.some((field) => !Number.isFinite(raw[field]) || raw[field] < 0) || (raw.p95_ms != null && (!Number.isFinite(raw.p95_ms) || raw.p95_ms < 0))) {
      issues.dropped += 1;
      if (!Number.isFinite(raw.cost_usd) || raw.cost_usd < 0) issues.invalidCost += 1;
      continue;
    }

    const service = normaliseService(raw.service);
    if (service !== raw.service) issues.normalisedServices += 1;
    const row = { date: raw.date, service, region: raw.region.trim(), requests: raw.requests, errors: raw.errors, p95_ms: raw.p95_ms ?? null, cost_usd: raw.cost_usd };
    const fingerprint = JSON.stringify(row);
    if (seen.has(fingerprint)) { issues.duplicates += 1; continue; }
    seen.add(fingerprint);
    if (row.p95_ms === null) issues.missingLatency += 1;
    rows.push(row);
  }
  return { rows: rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service)), issues };
}

function filterRows(rows, { service, start, end, search } = {}) {
  const needle = (search || '').trim().toLowerCase();
  return rows.filter((row) =>
    (!service || service === 'all' || row.service === service) &&
    (!start || row.date >= start) && (!end || row.date <= end) &&
    (!needle || row.service.includes(needle) || row.region.toLowerCase().includes(needle))
  );
}

function summarize(rows) {
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  const cost = rows.reduce((sum, row) => sum + row.cost_usd, 0);
  const latencyRows = rows.filter((row) => row.p95_ms !== null);
  const weightedLatency = latencyRows.reduce((sum, row) => sum + row.p95_ms * row.requests, 0);
  const latencyWeight = latencyRows.reduce((sum, row) => sum + row.requests, 0);
  return { requests, errors, cost: Number(cost.toFixed(2)), errorRate: requests ? Number(((errors / requests) * 100).toFixed(3)) : 0, p95Ms: latencyWeight ? Math.round(weightedLatency / latencyWeight) : null, records: rows.length };
}

function dailySeries(rows) {
  const byDate = new Map();
  for (const row of rows) {
    const item = byDate.get(row.date) || { date: row.date, requests: 0, errors: 0, cost: 0 };
    item.requests += row.requests; item.errors += row.errors; item.cost += row.cost_usd;
    byDate.set(row.date, item);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((item) => ({ ...item, cost: Number(item.cost.toFixed(2)), errorRate: item.requests ? Number(((item.errors / item.requests) * 100).toFixed(3)) : 0 }));
}

function worseningServices(rows) {
  const result = [];
  for (const service of [...new Set(rows.map((row) => row.service))]) {
    const series = dailySeries(rows.filter((row) => row.service === service));
    if (series.length < 4) continue;
    const midpoint = Math.floor(series.length / 2);
    const before = summarize(rows.filter((row) => row.service === service && row.date <= series[midpoint - 1].date));
    const after = summarize(rows.filter((row) => row.service === service && row.date >= series[midpoint].date));
    if (after.errorRate > before.errorRate * 1.2 && after.p95Ms > before.p95Ms * 1.15) result.push({ service, errorRateChange: Number((after.errorRate - before.errorRate).toFixed(3)), latencyChange: after.p95Ms - before.p95Ms });
  }
  return result.sort((a, b) => b.errorRateChange - a.errorRateChange);
}

module.exports = { cleanUsage, filterRows, summarize, dailySeries, worseningServices };
