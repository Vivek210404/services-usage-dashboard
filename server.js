const express = require('express');
const path = require('path');
const rawUsage = require('./data/service-usage.json');
const { cleanUsage, filterRows, summarize, dailySeries, worseningServices } = require('./lib/usage');

const app = express();
const { rows, issues } = cleanUsage(rawUsage);
const validDate = (value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
function queryRows(req, res) {
  const { service, start, end, search } = req.query;
  if (!validDate(start) || !validDate(end) || (start && end && start > end)) { res.status(400).json({ error: 'Use valid YYYY-MM-DD dates and ensure start is not after end.' }); return null; }
  return filterRows(rows, { service, start, end, search });
}

app.get('/api/meta', (_req, res) => res.json({ services: [...new Set(rows.map((r) => r.service))], dateRange: { start: rows[0].date, end: rows.at(-1).date }, dataQuality: issues }));
app.get('/api/usage', (req, res) => { const result = queryRows(req, res); if (result) res.json({ data: result, count: result.length }); });
app.get('/api/summary', (req, res) => { const result = queryRows(req, res); if (result) res.json(summarize(result)); });
app.get('/api/trends', (req, res) => { const result = queryRows(req, res); if (result) res.json({ daily: dailySeries(result), worsening: worseningServices(result) }); });
app.use(express.static(path.join(__dirname, 'public')));
app.listen(process.env.PORT || 3000, () => console.log('Service Usage Dashboard running at http://localhost:3000'));
