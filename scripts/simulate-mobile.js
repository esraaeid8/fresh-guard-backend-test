// scripts/simulate-mobile.js
// الاستخدام: npm run simulate:mobile -- supervisor   (أو quality أو manager)
// متغيرات اختيارية: BASE_URL (الافتراضي http://localhost:3000) و POLL_MS (الافتراضي 3000)
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const role = process.argv[2] || 'supervisor';
const POLL_MS = Number(process.env.POLL_MS) || 3000;

// آخر وقت سحبنا عنده التنبيهات الجديدة (الموبايل الحقيقي هيعمل نفس الفكرة)
let lastSeen = new Date().toISOString();

const endpoints = {
  supervisor: [
    () => '/api/supervisor/current-batch',
    () => '/api/supervisor/inspections?limit=5',
    () => '/api/supervisor/alerts?unread=true&limit=5',
  ],
  quality: [
    () => '/api/quality/defects?limit=5',
    () => '/api/quality/needs-review?limit=5',
    () => `/api/quality/alerts/new?since=${encodeURIComponent(lastSeen)}`,
    () => '/api/quality/stats/defects-by-type',
  ],
  manager: [
    () => '/api/manager/summary',
    () => '/api/manager/trends?days=7',
  ],
};

if (!endpoints[role]) {
  console.error(`Unknown role "${role}". Use: ${Object.keys(endpoints).join(' | ')}`);
  process.exit(1);
}

function show(json) {
  if (json && Array.isArray(json.data)) {
    console.log(`total=${json.total}  returned=${json.data.length}`);
    if (json.data[0]) console.log('first item:', JSON.stringify(json.data[0], null, 1).slice(0, 400));
  } else {
    console.log(JSON.stringify(json, null, 1).slice(0, 600));
  }
}

async function poll() {
  console.clear();
  console.log(`📱 Mobile app (${role}) - ${new Date().toLocaleTimeString()}`);
  for (const build of endpoints[role]) {
    const p = build();
    try {
      const r = await fetch(BASE + p);
      const j = await r.json().catch(() => null);
      console.log(`\n${p} -> ${r.status}`);
      show(j);
      if (p.startsWith('/api/quality/alerts/new') && j && j.server_time) {
        if (j.total > 0) console.log(`🔔 ${j.total} new alert(s)!`);
        lastSeen = j.server_time;
      }
    } catch (e) {
      console.log(`\n${p} -> ERROR ${e.message}`);
    }
  }
}

poll();
setInterval(poll, POLL_MS);
