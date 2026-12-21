const STATIONS = {
  1: { title: 'ייצוג עצמי', by: 'נוצר ב־', tool: 'Gemini Canvas' },
  2: { title: 'ארגון חומר לימודי ולמידה עצמאית', sub: 'היסטוריה: המאה ה־19 ומלחמת העולם הראשונה', by: 'נוצר עם ', tool: 'NotebookLM' },
  3: { title: 'הנגשת תרשימים חזותיים עמוסים', by: 'נוצר עם ', tool: 'Gemini Skill' },
  4: { title: 'מערכת להנגשת דפי עבודה', by: 'נוצר ב־', tool: 'Gemini Canvas' },
};
const QUESTIONS = [
  { short: 'יתרונות', q: 'מה היתרונות של הכלי? האם הוא יכול לעזור לכן וכיצד?' },
  { short: 'חסרונות', q: 'מה החסרונות של הכלי? האם אפשר לגשר עליהם וכיצד?' },
  { short: 'בתפקיד שלי', q: 'איך תשתמשי בכלי בתפקיד שלך? איזו השראה הוא נותן לך למשהו שתוכלי ליצור ביום־יום?' },
];
// Builds elements with text only, so answers can never run as markup.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return el;
}
const madeWith = g => h('span', {}, STATIONS[g].by, h('bdi', { lang: 'en', dir: 'ltr' }, STATIONS[g].tool));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('st:' + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem('st:' + k, JSON.stringify(v)) } catch {} },
};
// One database function answers every request. It checks the facilitator code on the server.
async function api(route, body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(API_URL, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', apikey: API_KEY }, body: JSON.stringify({ body: { ...body, route } }) });
    const d = await r.json();
    if (!r.ok || d.error) throw Object.assign(new Error(d.error || 'server'), { code: d.error || 'server', data: d });
    return d;
  } finally { clearTimeout(t) }
}

// QR code as SVG, or nothing if the library did not load.
function qr(url, label) {
  try { const c = qrcode(0, 'M'); c.addData(url); c.make(); const n = c.getModuleCount(); let p = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) p += `M${x} ${y}h1v1h-1z`;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), d = document.createElementNS(s.namespaceURI, 'path');
    s.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); s.setAttribute('shape-rendering', 'crispEdges'); d.setAttribute('d', p); s.append(d); return s;
  } catch { return '' }
}
