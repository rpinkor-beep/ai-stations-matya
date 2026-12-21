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
  if (!API_URL) return demoApi(route, body || {});
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(API_URL, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', apikey: API_KEY }, body: JSON.stringify({ body: { ...body, route } }) });
    const d = await r.json();
    if (!r.ok || d.error) throw Object.assign(new Error(d.error || 'server'), { code: d.error || 'server', data: d });
    return d;
  } finally { clearTimeout(t) }
}

// Until API_URL is set, answers stay in this browser only and a banner says so.
const demoRows = p => Object.keys(localStorage).filter(k => k.startsWith('demo:' + p)).sort().map(k => ({ ...JSON.parse(localStorage[k]), key: k }));
function demoApi(route, b) {
  if (route === 'config') return { links: store.get('demoLinks', { 1: 'https://share.gemini.google/FgqSqml7CTXN', 4: 'https://share.gemini.google/RikvvGT2lQfx' }) };
  if (route === 'answer') {
    const { id, name, kind, group, answers, tools, other, level, hope, learn } = b;
    const row = kind === 'station' ? { group, name, a: answers.map(x => (x || '').trim()) } : { name, tools, other, level, hope, learn };
    if (!(kind === 'station' ? row.a : [...tools, other, level, hope, learn]).some(Boolean)) throw Object.assign(new Error('empty'), { code: 'empty' });
    localStorage['demo:' + (kind === 'station' ? `station/${group}/` : 'personal/') + id] = JSON.stringify(row);
  } else if (b.action === 'stations') return { rows: demoRows('station/'), personalCount: demoRows('personal/').length };
  else if (b.action === 'personal') return { rows: demoRows('personal/') };
  else if (b.action === 'links') store.set('demoLinks', b.links);
  else if (b.action === 'reset') demoRows(b.what).forEach(r => localStorage.removeItem(r.key));
  return { ok: true };
}
if (!API_URL) addEventListener('DOMContentLoaded', () => document.documentElement.append(h('p', { style: 'position:fixed;inset:auto 0 0;z-index:9;margin:0;padding:8px 16px;background:#a3160c;color:#fff;text-align:center;font:700 15px/1.4 Assistant,Arial,sans-serif' }, 'הדגמה: התשובות נשמרות רק במכשיר הזה ועוד לא מסתנכרנות')));
