'use strict';

// Live detection monitor: a tiny page that shows every booking attempt the
// detector sees, as it happens. No dependencies; uses Server-Sent Events.
//   const { startMonitor } = require('./monitor');
//   startMonitor(detector, { port: 4174 });

const http = require('node:http');

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TicketGuard | Live bot detection</title>
<style>
  :root { color-scheme: dark; --bg:#0b0b0c; --panel:#151517; --line:#2a2a2e; --text:#f4f4f5; --muted:#a1a1aa;
          --fan:#34d399; --bot:#f87171; --warn:#fbbf24; }
  * { box-sizing: border-box; }
  body { margin:0; font:14px/1.45 system-ui, -apple-system, Segoe UI, sans-serif; background:var(--bg); color:var(--text); }
  header { display:flex; align-items:center; justify-content:space-between; padding:16px 28px; border-bottom:1px solid var(--line); }
  h1 { font-size:18px; margin:0; }
  .live { color:var(--muted); font-size:13px; } .live b { color:var(--fan); }
  main { max-width:1100px; margin:0 auto; padding:24px 28px; }
  .stats { display:grid; grid-template-columns:repeat(4, 1fr); gap:14px; margin-bottom:22px; }
  .stat { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:16px 18px; }
  .stat strong { display:block; font-size:34px; font-variant-numeric:tabular-nums; }
  .stat span { color:var(--muted); }
  .stat.fan strong { color:var(--fan); } .stat.bot strong { color:var(--bot); } .stat.warn strong { color:var(--warn); }
  table { width:100%; border-collapse:collapse; background:var(--panel); border:1px solid var(--line); border-radius:14px; overflow:hidden; }
  th, td { text-align:left; padding:10px 14px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { color:var(--muted); font-weight:500; font-size:12px; text-transform:uppercase; letter-spacing:.04em; }
  td.time { color:var(--muted); font-variant-numeric:tabular-nums; white-space:nowrap; }
  td.who code { font-size:12px; color:var(--muted); }
  .badge { display:inline-block; padding:2px 9px; border-radius:99px; font-size:12px; font-weight:600; }
  .badge.fan { background:#064e3b; color:var(--fan); } .badge.bot { background:#4c1d1d; color:var(--bot); }
  .badge.suspicious { background:#4a3a0a; color:var(--warn); }
  tr.new { animation: flash 1.2s ease-out; }
  @keyframes flash { from { background:#26262b; } to { background:transparent; } }
  ul { margin:0; padding-left:18px; } .empty { color:var(--muted); padding:28px; text-align:center; }
</style>
</head>
<body>
<header><h1>TicketGuard · Live bot detection</h1><span class="live" id="status">connecting…</span></header>
<main>
  <section class="stats">
    <div class="stat"><strong id="s-total">0</strong><span>Booking attempts</span></div>
    <div class="stat fan"><strong id="s-fan">0</strong><span>Fans let through</span></div>
    <div class="stat bot"><strong id="s-bot">0</strong><span>Bot attempts blocked</span></div>
    <div class="stat warn"><strong id="s-cool">0</strong><span>Fan cooldowns</span></div>
  </section>
  <table>
    <thead><tr><th>Time</th><th>Who</th><th>Verdict</th><th>Why</th></tr></thead>
    <tbody id="feed"><tr><td colspan="4" class="empty">Waiting for booking attempts…</td></tr></tbody>
  </table>
</main>
<script>
  const feed = document.getElementById('feed');
  const counts = { total: 0, fan: 0, bot: 0, cool: 0 };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function render() {
    for (const k of Object.keys(counts)) document.getElementById('s-' + k).textContent = counts[k];
  }
  function add(e, fresh) {
    if (feed.querySelector('.empty')) feed.replaceChildren();
    counts.total++;
    if (e.label === 'bot') counts.bot++; else if (e.decision === 'allow') counts.fan++; else counts.cool++;
    const tr = el('tr', fresh ? 'new' : '');
    tr.append(el('td', 'time', new Date(e.at).toLocaleTimeString()));
    const who = el('td', 'who');
    who.append(el('div', '', e.id || '(no id)'));
    who.append(el('code', '', (e.ip || '?') + (e.sharedNetwork ? ' · shared network' : '') + ' · ' + (e.userAgent || 'no user agent').slice(0, 48)));
    tr.append(who);
    const verdict = el('td');
    const text = e.label === 'bot' ? 'Bot · blocked' : e.decision === 'allow' ? 'Fan · allowed' : 'Fan · cooldown';
    verdict.append(el('span', 'badge ' + e.label, text));
    tr.append(verdict);
    const why = el('td');
    if (e.reasons.length) { const ul = el('ul'); for (const r of e.reasons) ul.append(el('li', '', r)); why.append(ul); }
    else why.textContent = 'No bot signals';
    tr.append(why);
    feed.prepend(tr);
    while (feed.children.length > 200) feed.lastChild.remove();
    render();
  }
  const src = new EventSource('/events');
  src.addEventListener('attempt', (m) => add(JSON.parse(m.data), true));
  src.addEventListener('history', (m) => { for (const e of JSON.parse(m.data)) add(e, false); });
  src.onopen = () => { document.getElementById('status').innerHTML = '<b>●</b> live'; };
  src.onerror = () => { document.getElementById('status').textContent = 'reconnecting…'; };
</script>
</body>
</html>`;

function startMonitor(detector, { port = 4174, host = '127.0.0.1' } = {}) {
  const clients = new Set();

  detector.onEvent((event) => {
    const data = `event: attempt\ndata: ${JSON.stringify(event)}\n\n`;
    for (const res of clients) res.write(data);
  });

  const server = http.createServer((req, res) => {
    if (req.url === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: history\ndata: ${JSON.stringify(detector.recentEvents())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (req.url === '/' || req.url.startsWith('/?')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(PAGE);
      return;
    }
    res.writeHead(404).end();
  });

  server.on('error', (err) => console.error(`[TicketGuard monitor] could not start on port ${port}: ${err.message}`));
  server.listen(port, host, () => console.log(`  Live bot detection: http://${host}:${port}`));
  server.unref();
  return server;
}

module.exports = { startMonitor };
