/* =====================================================================
   ASIAN GALA — main tournament (13–20 Dec 2026) · shared app code
   Same layout and look as ASIAN GALA TH (Tatler markup, tatler-base.css + app.css).
   Levels Amateur / Advanced / Pro × Men / Women, single elimination.
   ===================================================================== */
const CONFIG = {
  SHEET_ID: '1WqjBEo4so3SvjZ3XSQpkP2OOyYhlZBSPEyUvyAB9RNI',   // Google Sheet «ASIAN GALA MAIN»
  refreshMs: 30000,
  timeZone: 'Asia/Bangkok',
  start: new Date('2026-12-13T10:00:00+07:00'),
  end: new Date('2026-12-20T18:45:00+07:00'),
  startLabel: 'Sun 13 Dec 2026, 10:00 (Bangkok)',
};
const TABS = { teams: '1_teams', matches: '2_matches', rules: '3_rules' };
// Non-match programme items shown in the schedule (edit here)
const PROGRAMME = [
  { date: '2026-12-19', start: '16:00', end: '', endAt: '16:45', type: 'Show', title: 'Bullpadel Fashion Show' },
  { date: '2026-12-20', start: '16:00', end: '', endAt: '16:45', type: 'Show', title: 'Bullpadel Fashion Show' },
  { date: '2026-12-20', start: '18:45', type: 'Ceremony', title: 'Awards Ceremony' },
  { date: '2026-12-20', start: '20:00', end: '01:00', type: 'Party', title: 'After Party with Henri PFR · Tomorrowland DJ @ Spectrum rooftop / Hyatt Regency Bangkok Sukhumvit', tickets: 'https://www.ticketmelon.com/Asian-Gala-Bangkok/asian-gala-2026' },
];
const TAB_KEY = { teams: 'Team ID', matches: 'Match ID', rules: 'Parameter' };
const LEVELS = ['Amateur', 'Advanced', 'Pro'];
const CATS = ['Men', 'Women'];
const LEVEL_TIER = { Pro: 'gold', Advanced: 'silver', Amateur: 'bronze' };
const GROUP_ROUNDS = ['Group A', 'Group B', 'Group C', 'Group D'];
const ROUND_ORDER = GROUP_ROUNDS.concat(['R1', 'R2', 'QF', 'SQ', 'SF', '3P', 'F']);
const ROUND_NAME = { R1: 'Round 1', R2: 'Round 2', QF: 'Quarter-final', SQ: 'Semi-final qualifier', SF: 'Semi-final', '3P': 'Third place', F: 'Final' };
const ROUND_SHORT = { R1: 'Round 1', R2: 'Round 2', QF: 'QF', SQ: 'SF qualifier', SF: 'SF', '3P': '3rd place', F: 'Final' };
const ROUND_PLURAL = { R1: 'Round 1', R2: 'Round 2', QF: 'Quarter-finals', SQ: 'Semi-final qualifiers', SF: 'Semi-finals', '3P': 'Third place', F: 'Final' };
GROUP_ROUNDS.forEach(g => { ROUND_NAME[g] = g; ROUND_SHORT[g] = g; ROUND_PLURAL[g] = g; });
const isGroup = m => GROUP_ROUNDS.includes(m.round);

// Scoring per stage (from the ASIAN GALA DRAWS rules)
function formatOf(m) {
  if (m.level === 'Amateur') return { sets: 3, games: 6, decider: 'mtb', tb: 10, label: '2 sets to 6 · STB to 10 at 1-1' };
  // Finals 20 Dec: Pro Men best of 3 sets; Advanced (men + women) and Pro Women 2 sets + super TB to 10 at 1-1
  if (m.round === 'F') return (m.level === 'Pro' && m.category === 'Men')
    ? { sets: 3, games: 6, decider: 'set', label: 'Best of 3 sets · star point · TB to 7 at 6-6' }
    : { sets: 3, games: 6, decider: 'mtb', tb: 10, label: '2 sets · TB to 7 at 6-6 · STB to 10 at 1-1' };
  // Advanced groups + semi-finals: 2 sets, TB to 7 at 6-6, super TB to 10 at 1-1.
  // S3 T1/T2 = total tie-break points won in sets 1-2 (group standings, rule 3).
  if (m.level === 'Advanced') return { sets: 3, games: 6, decider: 'mtb', tb: 10, tbPts: true, label: '2 sets · golden point · TB to 7 at 6-6 · STB to 10 at 1-1' };
  // Pro Men groups (17-18 Dec): same scoring as Advanced groups, 75-min slot
  if (m.level === 'Pro' && (isGroup(m) || m.round === 'SQ')) return { sets: 3, games: 6, decider: 'mtb', tb: 10, tbPts: true, label: '2 sets · golden point · TB to 7 at 6-6 · STB to 10 at 1-1' };
  if (m.level === 'Pro' && (m.round === 'SF' || m.round === '3P')) return m.category === 'Men'
    ? { sets: 3, games: 6, decider: 'set', label: 'Best of 3 sets · TB to 7 at 6-6' }
    : { sets: 3, games: 6, decider: 'mtb', tb: 10, label: '2 sets · 10-pt match TB at 1-1' };
  if (m.level === 'Pro') return { sets: 1, games: 9, label: '1 set to 9 games' };
  return { sets: 1, games: 9, label: 'Superset: 1 set to 9' };
}

const AG = window.AG = {
  CONFIG, TABS, ROUND_NAME, formatOf,
  APP: { teams: [], matches: [], rules: [], live: false, source: 'seed' },
  FILTER: { level: 'All', cat: 'All' },
  loadRaw: null, getOverrides: () => ({}), onMatchClick: null, decorateCard: null, afterInit: null, afterRefresh: null,
};

// ---------------------------------------------------------------- utils
const esc = s => (s == null ? '' : String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = v => { if (v == null || String(v).trim() === '') return null; const n = parseFloat(v); return isNaN(n) ? null : n; };
const str = v => v == null ? '' : String(v).trim();
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function rowsToObjects(rows, key) {
  if (!rows || !rows.length) return [];
  const hi = rows.findIndex(r => r && r.some(c => str(c) === key)); if (hi < 0) return [];
  const head = rows[hi].map(str);
  return rows.slice(hi + 1).filter(r => r && r.some(c => str(c) !== '')).map(r => { const o = {}; head.forEach((h, i) => { if (h) o[h] = r[i]; }); return o; });
}
const bkkDate = d => d.toLocaleDateString('en-CA', { timeZone: CONFIG.timeZone });
const bkkTime = d => d.toLocaleTimeString('en-GB', { timeZone: CONFIG.timeZone, hour12: false });
const dayLabel = ds => { const d = new Date(ds + 'T12:00:00'); return isNaN(d) ? ds : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
const shortDay = ds => { const d = new Date(ds + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { weekday: 'short' }); };
function normTime(t) { t = str(t); const m = t.match(/^(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : t; }
function normDate(d) { d = str(d); if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10); const m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : d; }
const courtNo = c => { const m = str(c).match(/(\d+)/); return m ? +m[1] : 0; };
// Pro Women is hidden on the public site for now (Pro Men opened 16 Dec); admin still sees everything
const HIDE_PRO = typeof location === 'undefined' || !/admin/.test(location.pathname || '');
// 17 Dec: Pro Women public (semi-finals only). Add a category here to hide it again: ['Pro|Women']
const HIDE_CATS = [];
const hiddenCat = (level, cat) => HIDE_PRO && HIDE_CATS.includes(level + '|' + cat);
// matches kept in the data (standings, sources) but not listed on the public page
const SOFT_HIDE = [];
// public page shows these matches with neutral names (data and standings keep the real pairs)
const MASK_SIDES = { 'PM-11': ['Wildcard 1', 'Wildcard 2'] };
// how an unresolved source is shown (PM-11 is hidden, its winner joins group D as a wildcard)
const SRC_ALIAS = { 'Winner PM-11': 'PM-11 Wildcard' };
const softHidden = m => HIDE_PRO && SOFT_HIDE.includes(m.id);
const pub = ms => ms.filter(m => !hiddenCat(m.level, m.category) && !softHidden(m));
// Saturday 19 Dec schedule is being reworked (16 Dec): public site hides its times, courts and schedule cards; admin sees all
const HIDE_DAYS = [];
// matches kept off the public site (admin still sees them)
const HIDE_MATCHES = ['PR-3W'];
const hiddenDay = m => HIDE_PRO && HIDE_DAYS.includes(m.date);
function proSoon() {
  if (!HIDE_PRO || !HIDE_CATS.length || !(AG.FILTER.level === 'All' || AG.FILTER.level === 'Pro')) return '';
  const cats = ['Women'].filter(c => AG.FILTER.cat === 'All' || AG.FILTER.cat === c); if (!cats.length) return '';
  return `<div class="day-section" style="margin-top:18px"><div class="day-title">Pro Women</div>
    <div style="display:grid;gap:8px;margin:10px 0">${cats.map(c => `<div class="draw-cat ${c}" style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border:1px solid var(--border);border-radius:12px;background:var(--${c === 'Men' ? 'men' : 'women'}-bg)"><b style="font-size:16px">Pro ${c}</b><span style="color:var(--gold);font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:12px">Upcoming</span></div>`).join('')}</div></div>`;
}
if (!HIDE_PRO && (HIDE_CATS.length || HIDE_DAYS.length) && typeof document !== 'undefined') {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:sticky;top:0;z-index:999;background:#f2c26b;color:#1a1206;font-weight:700;text-align:center;padding:10px 14px;font-size:14px;line-height:1.35';
  bar.innerHTML = '⚠ Hidden on the public site: PRO WOMEN (visitors see “Upcoming”) and the SATURDAY 19 DEC schedule (times show as TBA). Your edits to them are saved and appear publicly once unhidden. Ask Claude to unhide when ready.';
  document.body.insertBefore(bar, document.body.firstChild);
}
const passes = (level, cat) => !hiddenCat(level, cat) && (AG.FILTER.level === 'All' || AG.FILTER.level === level) && (AG.FILTER.cat === 'All' || AG.FILTER.cat === cat);
const timeSort = (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || courtNo(a.court) - courtNo(b.court);
const buckets = () => LEVELS.flatMap(l => CATS.map(c => ({ level: l, category: c }))).filter(b => passes(b.level, b.category));
AG.util = { esc, num, str, dayLabel, shortDay, normTime, normDate, bkkDate, bkkTime, parseCSV };

// ---------------------------------------------------------------- loading
const gvizUrl = tab => `https://docs.google.com/spreadsheets/d/${CONFIG.SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}&_=${Date.now()}`;
AG.gvizUrl = gvizUrl;
async function loadRawFromGviz() {
  const keys = Object.keys(TABS);
  const texts = await Promise.all(keys.map(k => fetch(gvizUrl(TABS[k]), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })));
  const raw = {}; keys.forEach((k, i) => { raw[k] = parseCSV(texts[i]); }); return raw;
}
AG.loadRawFromGviz = loadRawFromGviz;
async function loadData() {
  let raw = null, source = 'seed';
  try {
    if (AG.loadRaw) { raw = await AG.loadRaw(); source = raw && raw.__source || 'custom'; }
    else if (CONFIG.SHEET_ID) { raw = await loadRawFromGviz(); source = 'sheet'; }
  } catch (e) { console.warn('[AG] live load failed, using built-in data', e); raw = null; }
  if (raw && !rowsToObjects(raw.matches, TAB_KEY.matches).length) raw = null;
  if (!raw) { raw = window.AG_SEED; source = 'seed'; }
  AG.lastRaw = raw; buildModel(raw); AG.APP.source = source; AG.APP.live = source !== 'seed';
}

// ---------------------------------------------------------------- model
const SCORE_KEYS = [['S1 T1', 'S1 T2'], ['S2 T1', 'S2 T2'], ['S3 T1', 'S3 T2']];
function buildModel(raw) {
  const A = AG.APP, ov = AG.getOverrides() || {};
  const tov = (AG.getTeamOverrides && AG.getTeamOverrides()) || {};
  A.teams = rowsToObjects(raw.teams, TAB_KEY.teams).map(o => {
    const t0 = tov[str(o['Team ID'])]; if (t0) o = Object.assign({}, o, t0);
    const p1 = str(o['Player 1']), p2 = str(o['Player 2']), pos = str(o['Draw position']);
    const named = !!(p1 || p2);
    return { id: str(o['Team ID']), level: str(o['Level']), category: str(o['Category']), pos, seed: str(o['Seed']),
      p1, p2, named, name: named ? [p1, p2].filter(Boolean).join(' / ') : `Pair ${pos}`, status: str(o['Status']), note: str(o['Note']).replace(/\s*\[(LIVE|TIME|T0|SRV):[^\]]*\]/g, '').trim() };
  });
  A.teamById = {}; A.teams.forEach(t => { A.teamById[t.id] = t; });
  A.matches = rowsToObjects(raw.matches, TAB_KEY.matches).filter(o => !(HIDE_PRO && HIDE_MATCHES.includes(str(o['Match ID'])))).map(o => {
    const id = str(o['Match ID']); if (ov[id]) o = Object.assign({}, o, ov[id]);
    const m = { row: o, id, num: str(o['Match #']), level: str(o['Level']), category: str(o['Category']), round: str(o['Round']),
      date: normDate(o['Date']), start: normTime(o['Start']), end: normTime(o['End']), court: str(o['Court']),
      t1id: str(o['Team 1 ID']), t2id: str(o['Team 2 ID']), src1: str(o['Team 1 Source']), src2: str(o['Team 2 Source']),
      sets: SCORE_KEYS.map(([a, b], i) => ({ a: num(o[a]), b: num(o[b]), ta: num(o[`S${i + 1} TB T1`]), tb: num(o[`S${i + 1} TB T2`]) })), tb: { a: num(o['TB T1']), b: num(o['TB T2']) },
      statusRaw: str(o['Status']), winnerRaw: num(o['Winner']), t0: +((/\[T0:\s*(\d+)\]/.exec(str(o['Note'])) || [])[1] || 0), srv: +((/\[SRV:\s*([12])\]/.exec(str(o['Note'])) || [])[1] || 0), dur: ((/\[TIME:\s*([^\]]+)\]/.exec(str(o['Note'])) || [])[1] || '').trim(), note: str(o['Note']).replace(/\s*\[(LIVE|TIME|T0|SRV):[^\]]*\]/g, '').trim() };
    m.fmt = formatOf(m); return m;
  });
  A.matches.sort(timeSort);
  A.matchById = {}; A.matches.forEach(m => { A.matchById[m.id] = m; });
  A.rules = rowsToObjects(raw.rules, TAB_KEY.rules).map(o => ({ param: str(o['Parameter']), value: str(o['Value']) }));
  A.groupCache = {};
  ROUND_ORDER.forEach(r => A.matches.filter(m => m.round === r).forEach(m => { m.side1 = side(m.t1id, m.src1, m); m.side2 = side(m.t2id, m.src2, m); evaluate(m); }));
  A.matches.filter(m => !m.side1).forEach(m => { m.side1 = side(m.t1id, m.src1, m); m.side2 = side(m.t2id, m.src2, m); evaluate(m); });
  if (HIDE_PRO) A.matches.forEach(m => { const k = MASK_SIDES[m.id]; if (!k) return; m.side1 = { team: null, label: k[0], manual: false, src: '' }; m.side2 = { team: null, label: k[1], manual: false, src: '' }; });
}
function side(id, src, m) {
  const A = AG.APP;
  if (id) return { team: A.teamById[id] || null, label: A.teamById[id] ? A.teamById[id].name : id, manual: true, src };
  const gp = m && src.match(/^(1st|2nd) (Group [A-Z])$/i);
  if (gp) { const g = groupTable(m.level, m.category, gp[2]), n = gp[1].toLowerCase() === '1st' ? 0 : 1, r = g.rows[n];
    if (g.complete && r && !r.open) return { team: r.team, label: r.team.name, manual: false, src };
    return { team: null, label: `${gp[1]} ${gp[2]}` + (g.complete ? ' · level, set by admin' : ''), manual: false, src }; }
  const bw = src.match(/^Best winner (\d+) of (.+)$/i);
  if (bw) { const r = bestWinners(bw[2]), n = +bw[1];
    if (r.ok && r.list[n - 1] && !r.tied[n - 1]) { const s = r.list[n - 1].side; return { team: s.team, label: s.label, manual: false, src }; }
    return { team: null, label: `QF winner #${n}` + (r.ok ? ' · tie, coin toss (set by admin)' : ' (game difference)'), manual: false, src }; }
  const mm = src.match(/^(Winner|Loser) ([A-Z]{2}-[A-Z0-9]+)$/i);
  if (mm) {
    const f = A.matchById[mm[2].toUpperCase()];
    if (f && f.finished) { const w = f.winnerSide === 1 ? f.side1 : f.side2, l = f.winnerSide === 1 ? f.side2 : f.side1; const s = mm[1].toLowerCase() === 'winner' ? w : l; return { team: s.team, label: s.label, manual: false, src }; }
    return { team: null, label: SRC_ALIAS[src] || `${mm[1]} ${mm[2].toUpperCase()}`, manual: false, src };
  }
  return { team: null, label: src || 'TBD', manual: false, src };
}
// «Best winner N of AM-06,AM-07,…»: winners of those matches ranked by game difference, then fewer games lost.
// A super tie-break counts as one game for its winner. Waits until every listed match is finished; a tie that
// still decides who goes through is left for the admin (pick the team in the match form).
function matchGames(m) {
  let a = 0, b = 0; const used = m.fmt.sets === 1 ? m.sets.slice(0, 1) : m.fmt.decider === 'mtb' ? m.sets.slice(0, 2) : m.sets;
  used.forEach(x => { a += x.a || 0; b += x.b || 0; });
  if (m.fmt.decider === 'mtb') { const t = tbWinner(m.tb, m.fmt.tb || 10); if (t === 1) a++; if (t === 2) b++; }
  return [a, b];
}
function bestWinners(ids) {
  const ms = ids.split(/[ ,]+/).filter(Boolean).map(i => AG.APP.matchById[i.toUpperCase()]);
  if (!ms.length || ms.some(m => !m || !m.finished)) return { ok: false, list: [], tied: [] };
  const list = ms.map(m => { const [a, b] = matchGames(m), w = m.winnerSide === 1; return { side: w ? m.side1 : m.side2, won: w ? a : b, lost: w ? b : a, diff: w ? a - b : b - a, m }; })
    .sort((x, y) => y.diff - x.diff || x.lost - y.lost);
  const same = (x, y) => x && y && x.diff === y.diff && x.lost === y.lost;
  const cut = list.length - 1; // the last place drops out
  const tied = list.map((e, i) => i < cut && (same(e, list[cut]) ) ? true : false);
  return { ok: true, list, tied };
}
AG.bestWinners = bestWinners;
// Group standings (Advanced): 1) match difference 2) game difference 3) tie-break + super tie-break
// point difference (S3 = set tie-break points, TB = super tie-break) 4) head-to-head (two teams level).
// Three or more teams still level after 1-3 are marked open: the admin picks the team in the semi-final.
// A walkover counts as 6-0 6-0 for the winner.
function groupTable(level, cat, g) {
  const A = AG.APP, key = level + '|' + cat + '|' + g; if (A.groupCache && A.groupCache[key]) return A.groupCache[key];
  // a pair can come from a source (e.g. Winner PM-11): use the resolved team id
  const tid1 = m => (m.side1 && m.side1.team && m.side1.team.id) || m.t1id, tid2 = m => (m.side2 && m.side2.team && m.side2.team.id) || m.t2id;
  const ms = A.matches.filter(m => m.level === level && m.category === cat && m.round === g);
  const st = {}, h2h = {};
  const rec = id => st[id] = st[id] || { team: A.teamById[id] || { id, name: id, p1: id, p2: '', named: false, pos: '' }, id, p: 0, w: 0, l: 0, sf: 0, sa: 0, gf: 0, ga: 0, pf: 0, pa: 0 };
  ms.forEach(m => { if (tid1(m)) rec(tid1(m)); if (tid2(m)) rec(tid2(m)); });
  ms.filter(m => (m.finished || m.drawn) && tid1(m) && tid2(m)).forEach(m => {
    const a = rec(tid1(m)), b = rec(tid2(m)), w1 = m.winnerSide === 1;
    let g1 = 0, g2 = 0, p1 = 0, p2 = 0, s1 = 0, s2 = 0;
    // a set counts only when it was finished (6-x with 2 clear, 7-5 or 7-6); a super tie-break counts as a set
    const setDone = (a, b) => (Math.max(a, b) >= 6 && Math.abs(a - b) >= 2) || Math.max(a, b) === 7;
    if (m.status === 'Walkover') { g1 = w1 ? 12 : 0; g2 = w1 ? 0 : 12; s1 = w1 ? 2 : 0; s2 = w1 ? 0 : 2; }
    else {
      m.sets.slice(0, 2).forEach(x => { const a = x.a || 0, b = x.b || 0; g1 += a; g2 += b; if (setDone(a, b)) { if (a > b) s1++; else s2++; } });
      const per = m.sets.slice(0, 2).some(x => x.ta != null || x.tb != null);
      p1 = (per ? m.sets.slice(0, 2).reduce((n, x) => n + (x.ta || 0), 0) : (m.sets[2].a || 0)) + (m.tb.a || 0);
      p2 = (per ? m.sets.slice(0, 2).reduce((n, x) => n + (x.tb || 0), 0) : (m.sets[2].b || 0)) + (m.tb.b || 0);
      if (m.tb.a != null && m.tb.b != null && m.tb.a !== m.tb.b) { if (m.tb.a > m.tb.b) s1++; else s2++; }
    }
    a.p++; b.p++; if (!m.drawn) { (w1 ? a : b).w++; (w1 ? b : a).l++; }
    a.sf += s1; a.sa += s2; b.sf += s2; b.sa += s1;
    a.gf += g1; a.ga += g2; b.gf += g2; b.ga += g1; a.pf += p1; a.pa += p2; b.pf += p2; b.pa += p1;
    if (!m.drawn) h2h[tid1(m) + '|' + tid2(m)] = h2h[tid2(m) + '|' + tid1(m)] = w1 ? tid1(m) : tid2(m);
  });
  const k = r => [r.w - r.l, r.sf - r.sa, r.gf - r.ga, r.pf - r.pa];
  const cmp = (x, y) => { const a = k(x), b = k(y); for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; };
  const sorted = Object.values(st).sort((x, y) => cmp(x, y) || (parseInt(x.team.pos.slice(1), 10) || 0) - (parseInt(y.team.pos.slice(1), 10) || 0));
  const rows = []; let i = 0;
  while (i < sorted.length) { let j = i; while (j + 1 < sorted.length && !cmp(sorted[i], sorted[j + 1])) j++;
    let blk = sorted.slice(i, j + 1);
    if (blk.length === 2) { const h = h2h[blk[0].id + '|' + blk[1].id]; if (h) { if (h !== blk[0].id) blk = [blk[1], blk[0]]; blk[0].h2h = blk[1].h2h = true; } else blk.forEach(r => r.open = true); }
    else if (blk.length > 2) blk.forEach(r => r.open = true);
    rows.push(...blk); i = j + 1; }
  const played = ms.filter(m => m.finished || m.drawn).length;
  // pairs still coming from another match (e.g. Winner PM-11): reserve a row
  const pending = Array.from(new Set(ms.flatMap(m => [[m.side1, m.src1], [m.side2, m.src2]]).filter(([sd, src]) => src && !(sd && sd.team)).map(([, src]) => src)));
  const res = { rows, matches: ms, played, pending, complete: ms.length > 0 && played === ms.length };
  if (A.groupCache) A.groupCache[key] = res; return res;
}
AG.groupTable = groupTable;
// Set to 6: 6-0…6-4, 7-5, 7-6 (TB at 6-6). Set to 9: 9-0…9-7, 9-8 (TB at 8-8).
function setWinner(s, g) {
  if (s.a == null || s.b == null || s.a === s.b) return 0;
  const hi = Math.max(s.a, s.b), lo = Math.min(s.a, s.b);
  const done = g === 6 ? (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6)) : (hi === g && lo <= g - 1);
  return done ? (s.a > s.b ? 1 : 2) : 0;
}
function tbWinner(t, to) { if (t.a == null || t.b == null) return 0; return Math.max(t.a, t.b) >= to && Math.abs(t.a - t.b) >= 2 ? (t.a > t.b ? 1 : 2) : 0; }
function scoreResult(m, fmt) {
  fmt = fmt || m.fmt;
  const used = fmt.sets === 1 ? m.sets.slice(0, 1) : fmt.decider === 'mtb' ? m.sets.slice(0, 2) : m.sets;
  const any = used.some(s => s.a != null || s.b != null) || (fmt.decider === 'mtb' && (m.tb.a != null || m.tb.b != null));
  const w = used.map(s => setWinner(s, fmt.games));
  let s1 = w.filter(x => x === 1).length, s2 = w.filter(x => x === 2).length;
  if (fmt.sets === 1) return { any, side: w[0] || 0, complete: !!w[0], needTb: false, needS3: false };
  const level = (fmt.decider === 'mtb' ? w[0] && w[1] : w[0] && w[1]) && s1 === 1 && s2 === 1;
  if (fmt.decider === 'mtb' && level) { const t = tbWinner(m.tb, fmt.tb || 10); if (t === 1) s1++; if (t === 2) s2++; }
  const sideW = s1 >= 2 ? 1 : s2 >= 2 ? 2 : 0;
  return { any, side: sideW, complete: !!sideW, needTb: fmt.decider === 'mtb' && level, needS3: fmt.decider === 'set' && level };
}
function evaluate(m) {
  const r = scoreResult(m), raw = m.statusRaw; m.scored = r.any;
  if (raw === 'Walkover') { m.status = 'Walkover'; m.winnerSide = m.winnerRaw === 1 || m.winnerRaw === 2 ? m.winnerRaw : 0; }
  else if (r.complete) { m.status = 'Completed'; m.winnerSide = r.side; }
  else if (raw === 'Completed') { m.status = 'Completed'; m.winnerSide = m.winnerRaw || 0; }
  else if (r.any || raw === 'In Progress') { m.status = 'In Progress'; m.winnerSide = 0; }
  else { m.status = 'Scheduled'; m.winnerSide = 0; }
  m.finished = (m.status === 'Completed' || m.status === 'Walkover') && !!m.winnerSide;
  // group match stopped by the time limit with equal games: closed as a draw (no winner), still counts in the group table
  m.drawn = m.status === 'Completed' && !m.winnerSide && isGroup(m) && r.any;
}
AG.scoreResult = scoreResult; AG.buildModel = buildModel;

// ---------------------------------------------------------------- card (Tatler markup)
function sideLines(s) {
  if (!s.team) return `<span class="tbd">${esc(s.label)}</span>`;
  const t = s.team;
  if (!t.named) return `<span class="tbd">${esc(t.name)}${t.seed ? ' · seed' : ''}</span>`;
  return `<span>${esc(t.p1)}</span>${t.p2 ? `<span>${esc(t.p2)}</span>` : ''}`;
}
function scoreCells(m, k) {
  const out = [];
  (m.fmt.tbPts ? m.sets.slice(0, 2) : m.sets).forEach(s => { if (s.a == null && s.b == null) return; const v = k === 1 ? s.a : s.b, t = k === 1 ? s.ta : s.tb; out.push(`<span class="sb-set">${v != null ? v : '-'}${t != null ? `<sup class="sb-tbp">${t}</sup>` : ''}</span>`); });
  if (m.tb.a != null || m.tb.b != null) { const v = k === 1 ? m.tb.a : m.tb.b; out.push(`<span class="sb-set sb-stb"><small>TB</small>${v != null ? v : '-'}</span>`); }
  return out.join('');
}
// running match clock on the cards (start sent by the live board as [T0: ms] in Note)
function runClock(t0) { const t = Math.max(0, Math.floor((Date.now() - t0) / 1000)), h = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60, ss = t % 60, p = n => String(n).padStart(2, '0'); return (h ? h + ':' + p(mm) : p(mm)) + ':' + p(ss); }
setInterval(() => document.querySelectorAll('.match-start.run').forEach(el => { const v = runClock(+el.dataset.t0), n = el.lastChild; if (n && n.nodeType === 3 && n.textContent !== v) { n.textContent = v; el.classList.toggle('hr', v.length > 5); } }), 1000);
// stopwatch shown on matches ended by the time limit (note starts 'Time limit reached')
const TIMER_ICON = '<span class="timer-ic" tabindex="0" data-tip="Time limit"><svg role="img" aria-label="Ended on time limit" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"></circle><path d="M12 9v4l2.5 2"></path><path d="M9.5 2.5h5"></path><path d="M12 2.5v2.5"></path></svg></span>';
const stageLabel = m => `${m.level} ${m.category} · ${ROUND_NAME[m.round] || m.round}`;
AG.stageLabel = stageLabel;
function statusLabel(m) {
  if (m.status === 'In Progress') return 'On court';
  if (m.status === 'Walkover') return 'WO';
  if (m.drawn) return 'Draw';
  if (m.status === 'Completed') return 'Completed';
  if (AG.APP.nextIds && AG.APP.nextIds.has(m.id)) return 'Up next';
  return '';
}
// finals: card in the look of the live board 2.0 (logos, set tiles, Bullpadel ball on the serving pair; no points)
function finalCardHtml(m) {
  const live = m.status === 'In Progress', done = m.finished || m.drawn, wo = m.status === 'Walkover';
  const fmt = m.fmt || {}, mtb = fmt.decider === 'mtb';
  const sets = (mtb ? m.sets.slice(0, 2) : m.sets).map((x, i) => ({ x, i })).filter(o => o.x.a != null || o.x.b != null);
  const stb = mtb && (m.tb.a != null || m.tb.b != null);
  const curI = live ? (stb ? -1 : sets.length ? sets[sets.length - 1].i : 0) : -2;
  const setDoneG = x => { const hi = Math.max(x.a || 0, x.b || 0), lo = Math.min(x.a || 0, x.b || 0); return (hi >= 6 && hi - lo >= 2) || hi === 7; };
  const nameSpans = sd => sd.team ? (sd.team.named ? [sd.team.p1, sd.team.p2].filter(Boolean) : [sd.team.name]).map(n => `<span>${esc(n)}</span>`).join('') : `<span class="tbd">${esc(sd.label)}</span>`;
  const row = k => {
    const sd = k === 1 ? m.side1 : m.side2, win = done && m.winnerSide === k, lose = done && m.winnerSide && m.winnerSide !== k;
    let tiles = wo ? (win ? '<span class="fc-set">WO</span>' : '') : sets.map(({ x, i }) => {
      const v = k === 1 ? x.a : x.b, o = k === 1 ? x.b : x.a, t = k === 1 ? x.ta : x.tb;
      const lost = setDoneG(x) && (v || 0) < (o || 0);
      return `<span class="fc-set${i === curI && !setDoneG(x) ? ' now' : ''}${lost ? ' lost' : ''}">${v != null ? v : 0}${t != null ? `<sup>${t}</sup>` : ''}</span>`;
    }).join('');
    if (!wo && stb) { const v = k === 1 ? m.tb.a : m.tb.b, o = k === 1 ? m.tb.b : m.tb.a; tiles += `<span class="fc-set stb${live ? ' now' : ''}${done && (v || 0) < (o || 0) ? ' lost' : ''}"><small>STB</small>${v != null ? v : 0}</span>`; }
    if (!tiles && !done) tiles = `<span class="fc-set off"></span><span class="fc-set off"></span>`;
    return `<div class="fc-row${win ? ' win' : lose ? ' lose' : ''}"><div class="fc-names">${nameSpans(sd)}</div><span class="fc-srv">${live && m.srv === k ? '<img src="bullpadel_white.png" alt="Serving">' : ''}</span><div class="fc-sets">${tiles}</div></div>`;
  };
  const clock = live && m.t0 ? `<b class="match-start run fc-clock${runClock(m.t0).length > 5 ? ' hr' : ''}" data-t0="${m.t0}">${runClock(m.t0)}</b>` : done ? (m.dur ? `<b class="fc-clock done${m.dur.length > 5 ? ' hr' : ''}">${esc(m.dur)}</b>` : '') : `<b class="fc-clock">${esc(m.start)}</b>`;
  const pill = live ? '<span class="status-pill InProgress">On court</span>' : done ? '<span class="status-pill Completed">Final result</span>' : '';
  return `<div class="match-card fc ${m.category} lv-${esc(m.level)} ${live ? 'live' : ''} ${done ? 'completed' : ''}" data-mid="${esc(m.id)}">
    <div class="fc-head"><span class="fc-tl"><img class="fc-logo" src="logo.png" alt="Asian Gala"><span class="ls-title fc-title lvl-${esc(m.level)}">${esc(m.level)} ${esc(m.category)} · Final</span></span><span class="fc-tr"><img class="fc-st" src="sterling_white.png" alt="Sterling">${clock}</span></div>
    <div class="fc-rows">${row(1)}${row(2)}</div>
    <div class="fc-foot">${pill}<span class="fc-brand">ASIAN GALA</span></div>
  </div>`;
}
function matchCardHtml(m, opts) {
  opts = opts || {};
  if (m.round === 'F' && !opts.plain) return finalCardHtml(m);
  const live = m.status === 'In Progress', done = m.finished || m.drawn, next = !live && AG.APP.nextIds && AG.APP.nextIds.has(m.id);
  const lbl = statusLabel(m), sc = m.status === 'Walkover' ? 'Walkover' : next ? 'Next' : m.status.replace(/\s+/g, '');
  const w1 = done && m.winnerSide === 1, w2 = done && m.winnerSide === 2, wo = m.status === 'Walkover';
  const extra = AG.decorateCard ? AG.decorateCard(m) : '';
  const grp = isGroup(m) ? m.round.replace(/^Group\s+/, '') : '';
  const tag = grp ? (opts.full ? `${m.level} ${m.category} ${grp}` : `${m.level} ${grp}`) : opts.full ? stageLabel(m) : `${m.level} · ${ROUND_SHORT[m.round] || m.round}`;
  // finished matches: only the status pill (no time, no court); others: court as a small silver label + time
  const dayTxt = opts.showDay ? shortDay(m.date) : '';
  const timeHtml = done ? '' : live && m.t0 ? `<span class="match-start run" data-t0="${m.t0}"><small>Playing</small>${runClock(m.t0)}</span>` : hiddenDay(m) ? `<span class="match-start"><small>Sat 19 Dec</small>TBA</span>` : `<span class="match-start">${dayTxt ? `<small>${esc(dayTxt)}</small>` : ''}${esc(m.start)}</span>`;
  const courtHtml = m.court && !done && !hiddenDay(m) ? `<span class="card-court">${esc(m.court)}</span>` : '';
  return `
    <div class="match-card ${m.category} ${['SQ', 'SF', '3P', 'F'].includes(m.round) ? 'rnd-' + m.round : ''} ${live ? 'live' : ''} ${done ? 'completed' : ''} ${next ? 'next' : ''} ${extra}" data-mid="${esc(m.id)}">
      <div class="match-card-top">
        <span class="match-num">${esc(m.id)}</span>
        <span class="match-tag">${esc(tag)}</span>
        <span class="card-right">${/time limit/i.test(m.note || '') ? TIMER_ICON : ''}${lbl ? `<span class="status-pill ${sc}">${esc(lbl)}</span>` : ''}${courtHtml}${timeHtml}</span>
      </div>
      <div class="scoreboard">
        <div class="sb-row ${w1 ? 'winner' : done ? 'loser' : ''}"><div class="sb-names">${sideLines(m.side1)}</div><div class="sb-sets">${wo ? (w1 ? '<span class="sb-set">WO</span>' : '') : scoreCells(m, 1)}</div></div>
        <div class="sb-row ${w2 ? 'winner' : done ? 'loser' : ''}"><div class="sb-names">${sideLines(m.side2)}</div><div class="sb-sets">${wo ? (w2 ? '<span class="sb-set">WO</span>' : '') : scoreCells(m, 2)}</div></div>
      </div>
    </div>`;
}
AG.matchCardHtml = matchCardHtml;

// ---------------------------------------------------------------- status note
let clockTimer = null;
function fmtCountdown(ms) { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), p = n => String(n).padStart(2, '0'); return (d ? d + 'd ' : '') + p(Math.floor(s % 86400 / 3600)) + ':' + p(Math.floor(s % 3600 / 60)) + ':' + p(s % 60); }
function renderDataNote() {
  const el = document.getElementById('dataNote'); if (!el) return;
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  const A = AG.APP, now = new Date(), PM = pub(A.matches), played = PM.filter(m => m.finished).length, all = PM.length;
  const src = A.live ? '' : '<span class="data-note-detail"> &middot; offline copy of the draw</span>';
  if ((all && played === all) || now > CONFIG.end) {
    el.className = 'data-note complete' + (el.closest('nav.tabs, .foot-live') ? ' in-tabs' : '');
    el.innerHTML = `<span class="dot"></span> <b>${played === all ? 'COMPLETE' : 'FINISHED'}</b><span class="data-note-detail"> &middot; ${played} of ${all} matches played</span>`;
  } else if (now < CONFIG.start) {
    el.className = 'data-note' + (el.closest('nav.tabs, .foot-live') ? ' in-tabs' : '');
    el.innerHTML = `<span class="dot"></span> Starts in <b id="liveClock">${fmtCountdown(CONFIG.start - now)}</b><span class="data-note-detail"> &middot; ${esc(CONFIG.startLabel)}</span>${src}`;
    clockTimer = setInterval(() => { const n = new Date(); if (n >= CONFIG.start) return renderDataNote(); const c = document.getElementById('liveClock'); if (c) c.textContent = fmtCountdown(CONFIG.start - n); }, 1000);
  } else {
    const onCourt = PM.filter(m => m.status === 'In Progress').length;
    el.className = 'data-note live' + (el.closest('nav.tabs, .foot-live') ? ' in-tabs' : '');
    el.innerHTML = `<span class="dot"></span> <b>LIVE</b> <span class="live-date">${+bkkDate(now).slice(8)} Dec</span> <span id="liveClock">${bkkTime(now)}</span><span class="data-note-detail"> &middot; Bangkok time &middot; ${played} of ${all} played${onCourt ? ' &middot; ' + onCourt + ' on court' : ''}</span>${src}`;
    clockTimer = setInterval(() => { const n = new Date(); if (n > CONFIG.end) return renderDataNote(); const c = document.getElementById('liveClock'); if (c) c.textContent = bkkTime(n); }, 1000);
  }
}
function computeNext() {
  const ids = new Set(), A = AG.APP;
  const started = A.matches.some(m => m.scored || m.finished) || new Date() >= CONFIG.start;
  if (started) {
    const cur = A.matches.find(m => !m.finished); const day = cur ? cur.date : '';
    const seen = new Set();
    A.matches.forEach(m => { if (softHidden(m) || m.date !== day || m.status !== 'Scheduled' || seen.has(m.court)) return; seen.add(m.court); if (m.side1.team || m.side2.team) ids.add(m.id); });
  }
  A.nextIds = ids;
}

// ---------------------------------------------------------------- tabs
function renderChampions() {
  const wrap = document.getElementById('championsContent'), cats = CATS.filter(c => AG.FILTER.cat === 'All' || AG.FILTER.cat === c);
  const levels = LEVELS.slice().reverse().filter(l => (AG.FILTER.level === 'All' || AG.FILTER.level === l));
  const plate = (tag, s, cls, pending) => s && s.team
    ? `<div class="rank-plate ${cls} clickable" data-team="${esc(s.team.id)}"><span class="rank-tag">${tag}</span><span class="rank-name">${esc(s.team.name)}</span></div>`
    : `<div class="rank-plate ${cls}"><span class="rank-tag">${tag}</span><span class="rank-name pending">${esc(pending)}</span></div>`;
  const card = (l, c) => {
    const f = AG.APP.matches.find(m => m.level === l && m.category === c && m.round === 'F'); if (!f) return '<div></div>';
    let ch = null, ru = null; if (f.finished) { ch = f.winnerSide === 1 ? f.side1 : f.side2; ru = f.winnerSide === 1 ? f.side2 : f.side1; }
    const pend = f.status === 'In Progress' ? 'Final on court now' : `Final · ${shortDay(f.date)} ${f.start} · ${f.court}`;
    return `<div class="champ-card" data-tier="${LEVEL_TIER[l]}">${plate('Champion', ch, 'win', pend)}${plate('Runner-up', ru, 'run', pend)}</div>`;
  };
  wrap.innerHTML = `<div class="podium" style="grid-template-columns:repeat(${cats.length},1fr)">${cats.map(c => `<div class="col-header ${c.toLowerCase()}">${c}</div>`).join('')}${levels.map(l => `<div class="tier-header" data-tier="${LEVEL_TIER[l]}">${l}</div>` + cats.map(c => card(l, c)).join('')).join('')}</div>${proSoon()}`;
}
function renderSchedule() {
  const wrap = document.getElementById('scheduleList');
  const f = (document.getElementById('matchSearch').value || '').trim().toLowerCase();
  const ms = AG.APP.matches.filter(m => passes(m.level, m.category) && !hiddenDay(m) && !softHidden(m) && (!f || m.id.toLowerCase() === f || (m.side1.label + ' ' + m.side2.label + ' ' + stageLabel(m) + ' ' + m.court).toLowerCase().includes(f)));
  if (!ms.length) { wrap.innerHTML = (f ? '' : proSoon()) || '<div class="empty-state">No matches found.</div>'; return; }
  const byDate = {}; ms.forEach(m => { (byDate[m.date] = byDate[m.date] || []).push(m); });
  const today = bkkDate(new Date());
  // vertical day tabs (like browser tabs): one day shown at a time; the day sections keep their full markup
  const dates = Object.keys(byDate).sort();
  if (!dates.includes(SCHED_DAY)) SCHED_DAY = dates.find(x => x >= today) || dates[dates.length - 1];
  const keepDays = (wrap.querySelector('.sched-days') || {}).scrollLeft || 0;
  if (keepDays) requestAnimationFrame(() => { const n = wrap.querySelector('.sched-days'); if (n) n.scrollLeft = keepDays; });
  const tabs = f ? '' : `<nav class="sched-days" role="tablist">${dates.map(d => `<button type="button" class="sched-day${d === SCHED_DAY ? ' on' : ''}${d === today ? ' today' : ''}" data-sday="${d}" role="tab"><b>${esc(shortDay(d))}</b><span>${+d.slice(8)} Dec</span></button>`).join('')}</nav>`;
  wrap.innerHTML = `<div class="sched-wrap${f ? ' searching' : ''}">${tabs}<div class="sched-pane">` + dates.map(d => {
    const list = byDate[d], allDone = list.every(m => m.finished), open = (!(allDone && d !== today) && (d >= today || Object.keys(byDate).length === 1)) || !!f || d === Object.keys(byDate).sort().find(x => x >= today);
    const what = Array.from(new Set(list.map(m => m.level))).join(' & ');
    const byT = {}; list.forEach(m => { (byT[m.start] = byT[m.start] || []).push(m); });
    const evs = f ? [] : PROGRAMME.filter(p => p.date === d && !hiddenDay(p));
    evs.forEach(p => { (byT[p.start] = byT[p.start] || []); });
    const blocks = Object.keys(byT).sort().map(t => !byT[t].length ? evs.filter(p => p.start === t).map(p => `<div class="tl-event ${esc(p.type)}"><span class="ev-time">${esc(p.start)}</span><span class="ev-type">${esc(p.type)}</span><span>${esc(p.title)}${p.end ? ` &middot; until ${esc(p.end)}` : ''}</span>${p.tickets ? `<a class="ev-tickets" href="${esc(p.tickets)}" target="_blank" rel="noopener">Get tickets</a>` : ''}</div>`).join('') : `<div class="slot-head"><b>${esc(t)}</b><span class="slot-meta">${byT[t].length} match${byT[t].length === 1 ? '' : 'es'} &middot; ${esc(Array.from(new Set(byT[t].map(m => m.level + ' ' + String(ROUND_NAME[m.round] || m.round).replace(/^Group\s+/, '')))).join(', '))}</span></div><div class="slot-grid">${byT[t].map(m => matchCardHtml(m)).join('')}</div>`).join('');
    return `<details class="day-section"${open ? ' open' : ''}><summary class="day-title">${esc(dayLabel(d))}<span class="day-meta">${esc(what)} &middot; from ${esc(list[0].start)} &middot; ${list.length} match${list.length === 1 ? '' : 'es'}${allDone ? ' &middot; done' : ''}</span></summary>${f ? '' : dayTickets(d)}<div class="tl">${blocks}</div></details>`;
  }).join('') + '</div></div>' + (f ? '' : proSoon());
  wrap.querySelectorAll('.day-section').forEach((el, i) => { el.dataset.sday = dates[i]; if (!f) { el.open = true; el.classList.toggle('on', dates[i] === SCHED_DAY); } });
}
let SCHED_DAY = '';
const TICKETS_URL = 'https://www.ticketmelon.com/Asian-Gala-Bangkok/asian-gala-2026';
const DAY_TICKETS = { '2026-12-19': 'Semi-finals live at Sterling', '2026-12-20': 'Grand Finals live at Sterling' };
const dayTickets = d => DAY_TICKETS[d] ? `<a class="day-tickets" href="${TICKETS_URL}" target="_blank" rel="noopener"><span>${DAY_TICKETS[d]}</span><b>Get tickets</b></a>` : '';
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sday].sched-day'); if (!b) return;
  SCHED_DAY = b.dataset.sday;
  document.querySelectorAll('.sched-day').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('#scheduleList .day-section').forEach(x => x.classList.toggle('on', x.dataset.sday === SCHED_DAY));
});
function renderDraw() {
  const wrap = document.getElementById('drawContent');
  const keepX = [...wrap.querySelectorAll('.bracket')].map(b => b.scrollLeft);   // the 30 s refresh keeps a scrolled bracket where it was
  requestAnimationFrame(() => wrap.querySelectorAll('.bracket').forEach((b, i) => { if (keepX[i]) b.scrollLeft = keepX[i]; }));
  wrap.innerHTML = buckets().map(b => {
    const all = AG.APP.matches.filter(m => m.level === b.level && m.category === b.category); if (!all.length) return '';
    const ms = all.filter(m => !isGroup(m)), gs = GROUP_ROUNDS.filter(g => all.some(m => m.round === g));
    const groupsHtml = gs.length ? `<div class="groups-grid">${gs.map(g => groupCardHtml(b.level, b.category, g)).join('')}</div>` : '';
    const rounds = ROUND_ORDER.filter(r => ms.some(m => m.round === r));
    // bracket order: walk back from the final, upper half first, so every match sits next to the one it feeds
    const order = {}; let k = 0;
    const walk = id => { const m = AG.APP.matchById[id]; if (!m || order[id] != null) return; [m.src1, m.src2].forEach(s => { const x = (s.match(/^Winner (\S+)$/) || [])[1]; if (x) walk(x); const b = (s.match(/^Best winner \d+ of (.+)$/) || [])[1]; if (b) b.split(/[ ,]+/).forEach(walk); }); order[id] = k++; };
    ms.filter(m => m.round === 'F').forEach(m => walk(m.id));
    const days = Array.from(new Set(all.map(m => shortDay(m.date) + ' ' + m.date.slice(8).replace(/^0/, '')))).join(' · ');
    return `<div class="draw-cat ${b.category}"><div class="playoff-bucket-title">${b.level} ${b.category} &middot; ${esc(days)} Dec</div>${groupsHtml}
      <div class="bracket" style="grid-template-columns:repeat(${rounds.length},minmax(${rounds.length > 4 ? 215 : 260}px,1fr))">${rounds.map(r => `<div class="bcol"><div class="bracket-round-title">${ROUND_PLURAL[r]}</div><div class="bms">${ms.filter(m => m.round === r).sort((a, c) => (order[a.id] ?? 999) - (order[c.id] ?? 999)).map(m => matchCardHtml(m)).join('')}</div></div>`).join('')}</div></div>`;
  }).join('') + proSoon();
}
function groupCardHtml(level, cat, g) {
  const gi = groupTable(level, cat, g), q = cat === 'Men' ? 1 : 2;
  return `<div class="group-card ${cat}">
    <div class="group-card-head"><span>${esc(level)} ${esc(cat)} &middot; ${esc(g)}</span><span class="tier-tag">${gi.played}/${gi.matches.length} played</span></div>
    <table class="standings">
      <tr><th class="team-col">Pair</th><th>W</th><th>L</th><th>Sets</th><th>Games</th><th>TB pts</th></tr>
      ${gi.rows.map((s, i) => `<tr class="clickable ${i < q && s.p ? 'rank-1' : ''}" data-team="${esc(s.id)}">
        <td class="team-col"><div class="rank-team-cell"><span class="rank-badge">${i + 1}</span><span class="rank-team-names">${s.team.named ? `<span class="rank-team-line">${esc(s.team.p1)}</span>${s.team.p2 ? `<span class="rank-team-line">${esc(s.team.p2)}</span>` : ''}` : `<span class="rank-team-line" style="color:var(--text-muted)">${esc(s.team.name)}</span>`}</span>${s.open && gi.complete ? '<span class="level-mark" title="Level on rules 1-4: the referee decides by a draw or a tie-break to 10">=</span>' : ''}</div></td>
        <td>${s.w}</td><td>${s.l}</td><td>${s.sf}-${s.sa}</td><td>${s.gf}-${s.ga}</td><td>${s.pf}-${s.pa}</td></tr>`).join('')}
      ${gi.pending.map((src, i) => `<tr class="grp-pending"><td class="team-col"><div class="rank-team-cell"><span class="rank-badge">${gi.rows.length + i + 1}</span><span class="rank-team-names"><span class="rank-team-line"><b>${esc(SRC_ALIAS[src] || src)}</b></span></span></div><div class="grp-pending-sub">qualifies to this group</div></td><td>–</td><td>–</td><td>–</td><td>–</td><td>–</td></tr>`).join('')}
    </table>
    <div class="group-foot">${gi.complete ? (cat === 'Men' ? `Group winner: <b>${esc(gi.rows[0].team.name)}</b>` : `Through: <b>${esc(gi.rows[0].team.name)}</b> and <b>${esc(gi.rows[1].team.name)}</b>`) : (cat === 'Men' ? (level === 'Pro' ? 'Winner goes to the semi-final qualifiers' : 'Winner goes to the semi-finals') : 'Top two go to the semi-finals')}</div>
  </div>`;
}
function teamState(t) {
  const ms = AG.APP.matches.filter(m => !softHidden(m) && (m.side1.team === t || m.side2.team === t)).sort((a, b) => ROUND_ORDER.indexOf(a.round) - ROUND_ORDER.indexOf(b.round));
  const last = ms[ms.length - 1], done = ms.filter(m => m.finished);
  const won = done.filter(m => (m.winnerSide === 1 ? m.side1 : m.side2).team === t).length;
  let gf = 0, ga = 0; done.forEach(m => { const me = m.side1.team === t ? 1 : 2; (m.fmt.tbPts ? m.sets.slice(0, 2) : m.sets).forEach(s => { if (s.a == null || s.b == null) return; gf += me === 1 ? s.a : s.b; ga += me === 1 ? s.b : s.a; }); });
  let txt = t.seed ? (t.level === 'Pro' && t.category === 'Men' ? 'Seed · straight to the semi-finals (Sat 19 Dec)' : 'Seed · starts in QF') : '', cls = '';
  if (last) {
    if (last.finished) {
      const w = (last.winnerSide === 1 ? last.side1 : last.side2).team === t;
      if (isGroup(last)) {
        const gi = groupTable(t.level, t.category, last.round), at = gi.rows.findIndex(r => r.team === t), q = t.category === 'Men' ? 1 : 2;
        if (!gi.complete) { txt = `${last.round} · ${gi.rows[at] ? gi.rows[at].p : 0} of ${gi.matches.filter(x => x.side1.team === t || x.side2.team === t).length} played`; cls = 'st-alive'; }
        else if (at < q && !gi.rows[at].open) { txt = `${at === 0 ? '1st' : '2nd'} in ${last.round} · ${t.level === 'Pro' ? 'semi-final qualifier' : 'semi-final'}`; cls = 'st-alive'; }
        else if (gi.rows[at] && gi.rows[at].open) { txt = `${last.round} · level: referee decides (draw or tie-break to 10)`; }
        else { txt = `Out · ${at + 1}${['st', 'nd', 'rd', 'th'][Math.min(at, 3)]} in ${last.round}`; cls = 'st-out'; }
      }
      else if (w && last.round === 'F') { txt = 'Champions'; cls = 'st-champ'; }
      else if (!w) { txt = 'Out · ' + ROUND_NAME[last.round]; cls = 'st-out'; }
      else {
        const bm = AG.APP.matches.find(x => [x.src1, x.src2].some(q => (q.match(/^Best winner \d+ of (.+)$/) || [])[1]?.split(/[ ,]+/).includes(last.id)));
        const r = bm && bestWinners((bm.src1.match(/^Best winner \d+ of (.+)$/) || bm.src2.match(/^Best winner \d+ of (.+)$/))[1]);
        const lastOut = r && r.ok && r.list[r.list.length - 1].side.team === t && !r.list.slice(0, -1).some(e => e.diff === r.list[r.list.length - 1].diff && e.lost === r.list[r.list.length - 1].lost);
        if (lastOut) { txt = 'Out · lowest game difference among quarter-final winners'; cls = 'st-out'; }
        else { txt = 'Through · waiting for the next match'; cls = 'st-alive'; }
      }
    } else { const nx = ms.find(m => !m.finished) || last; txt = hiddenDay(nx) ? `${ROUND_NAME[nx.round]} · Sat 19 Dec · time TBA` : `${ROUND_NAME[nx.round]} · ${shortDay(nx.date)} ${nx.start} · ${nx.court}`; cls = last.status === 'In Progress' ? 'st-alive' : ''; }
  }
  const ov = STATUS_OVERRIDE[t.id]; if (ov) { txt = ov.txt; cls = ov.cls; }
  return { p: done.length, w: won, gf, ga, txt, cls };
}
// manual status lines (Teams tab), set by the organiser
const STATUS_OVERRIDE = {
  'AM-W06': { txt: 'Out · lost the deciding play-off set for a semi-final place to W3 (Christine Bermas / Mayumi Toribio)', cls: 'st-out' },
  'AM-M08': { txt: 'Withdrawn', cls: 'st-out' },
};
function renderTeams() {
  const wrap = document.getElementById('teamsList');
  const f = (document.getElementById('teamSearch').value || '').trim().toLowerCase();
  const posNo = t => (t.pos[0] === 'S' ? 100 : 0) + (parseInt(t.pos.slice(1), 10) || 0);
  wrap.innerHTML = buckets().map(b => {
    const all = AG.APP.teams.filter(t => t.level === b.level && t.category === b.category);
    const rows = all.filter(t => !f || t.name.toLowerCase().includes(f)).map(t => Object.assign({ t }, teamState(t))).sort((a, c) => posNo(a.t) - posNo(c.t));
    if (!rows.length) return '';
    return `<div class="ranking-section ${b.category}"><div class="ranking-section-title">${b.level} ${b.category}</div>
      <div class="ranking-table-wrap"><table class="standings">
        <tr><th class="team-col">Pair</th><th>P</th><th>W</th><th>Games</th><th class="team-col" style="width:34%">Status</th></tr>
        ${rows.map(r => `<tr class="clickable ${r.cls === 'st-champ' ? 'rank-1' : ''}" data-team="${esc(r.t.id)}">
          <td class="team-col"><div class="rank-team-cell"><span class="rank-badge">${esc(r.t.pos)}</span><span class="rank-team-names">${r.t.named ? `<span class="rank-team-line">${esc(r.t.p1)}</span><span class="rank-team-line">${esc(r.t.p2)}</span>` : `<span class="rank-team-line" style="color:var(--text-muted)">Pair ${esc(r.t.pos)} · name to come</span>`}</span></div></td>
          <td>${r.p}</td><td>${r.w}</td><td>${r.p ? r.gf + '-' + r.ga : '–'}</td><td class="team-col"><span class="${r.cls}">${esc(r.txt)}</span></td></tr>`).join('')}
      </table></div></div>`;
  }).join('') + (f ? '' : proSoon()) || '<div class="empty-state">No pairs match.</div>';
}
// "Tournament at a glance" cards (16 Dec): replace the long 3_rules text block on the Format tab
const LV_CARDS = [
  { cls: 'lv-am', name: 'Amateur', when: 'Sun 13 Dec · from 12:00', rows: [
    ['Draw', 'Knockout from the quarter-finals'],
    ['Women', '5 quarter-finals → 4 best winners by game difference* → semis #1 v #4, #2 v #3'],
    ['Match', '2 sets to 6 · STB to 10 at 1-1'],
  ], foot: '* games won minus lost; a STB counts as 1 game to nil; then fewer games lost; then a coin toss' },
  { cls: 'lv-adv', name: 'Advanced', when: 'Wed 16 Dec · from 11:00', rows: [
    ['Groups', 'Round robin · 3 matches per pair'],
    ['Semis', 'Men 1A v 1B, 1C v 1D · Women 1A v 2B, 1B v 2A'],
    ['Match', '2 sets to 6 · tie-break to 7 at 6-6 · STB to 10 at 1-1'],
    ['Final', 'Sunday 20 December'],
  ] },
  { cls: 'lv-pro', name: 'Pro', when: 'Thu 17 – Sun 20 Dec', rows: [
    ['Men', 'Groups A–D on Thu 17 & Fri 18 Dec'],
    ['Qualifiers', 'Sat 19 Dec 11:00 · 1A v 1D, 1B v 1C'],
    ['Semis', 'Men: 2 seeded pairs v qualifier winners · Sat 14:00 and 17:00 · Women: 4 pairs straight to the semi-finals · Sat 12:30'],
    ['Match', 'Groups, qualifiers, women semis and women final: 2 sets · tie-break to 7 at 6-6 · STB to 10 at 1-1 · Men semis and men final: best of 3 sets'],
    ['Final', 'Sunday 20 December · women 14:30 · men 16:45'],
  ] },
  { cls: 'lv-rank', name: 'Group places', when: 'in this order', rows: [
    ['1', 'Match difference (won − lost)'],
    ['2', 'Set difference (won − lost)'],
    ['3', 'Game difference (won − lost)'],
    ['4', 'Tie-break + STB points (won − lost)'],
    ['5', 'Head-to-head'],
    ['6', 'Still level: referee decides by a draw or a tie-break to 10'],
  ] },
  { cls: 'lv-court', name: 'On court', when: 'all levels', rows: [
    ['Warm-up', '5 minutes'],
    ['Late', 'Not on court 10 min after start → walkover'],
    ['Time', 'Players may not end a match early because of time. To stop a match for time, go to the referee desk and get approval first.', 'row-hl'],
    ['Knockout', 'Single elimination · no consolation'],
  ] },
];
function renderFormat() {
  const fmtRows = [
    ['Amateur · all rounds incl. final', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1 (win by 2)', 'past'],
    ['Advanced · groups and semi-finals (Wed 16 Dec)', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1', 'past'],
    ['Pro men · groups (Thu 17 & Fri 18 Dec)', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1 · group winners to the semi-final qualifiers'],
    ['Pro men · semi-final qualifiers (Fri 18 Dec)', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1 · winners meet the 2 seeded pairs in the semi-finals'],
    ['Pro men · Semi-final', 'Best of 3 sets', 'To 7 at 6-6', 'Third set'],
    ['Pro women · Semi-final', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1'],
    ['Advanced finals · men and women (Sun 20 Dec)', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1'],
    ['Pro women · Final (Sun 20 Dec)', '2 sets to 6', 'To 7 at 6-6', 'STB to 10 at 1-1'],
    ['Pro men · Final (Sun 20 Dec)', 'Best of 3 sets · star point', 'To 7 at 6-6', 'Third set'],
  ];
  document.getElementById('formatContent').innerHTML = `
    <div class="day-section"><div class="day-title">Match formats</div>
      <div class="ranking-table-wrap"><table class="standings fmt-standings">
        <tr><th class="team-col">Stage</th><th>Format</th><th>Tie-break</th><th>Decider</th></tr>
        ${fmtRows.map(r => { const d = (r[0].match(/\s*\(([^)]+)\)\s*$/) || [])[1] || '', st = r[0].replace(/\s*\([^)]+\)\s*$/, ''); return `<tr${r[4] ? ' style="opacity:.45"' : ''}><td class="team-col"${d ? ` title="${esc(d)}"` : ''}>${esc(st)}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`; }).join('')}
      </table></div>
      <div class="panel-note" style="margin-top:10px;"><b>Golden point at every deuce (40-40)</b> in all matches, except the <b>Pro Men Final</b>: <b>Star Point</b> · the first two deuces are played with advantage; at the third deuce one deciding point wins the game.</div>
      <div class="panel-note" style="margin-top:6px;font-style:italic;">Formats may change at the discretion of the Tournament Director.</div></div>
    <div class="day-section"><div class="day-title">Tournament at a glance</div>
      <div class="lv-grid">${LV_CARDS.map(c => `<div class="lv-card ${c.cls}"><div class="lv-head"><span class="lv-name">${c.name}</span><span class="lv-when">${c.when}</span></div>
        <div class="lv-rows">${c.rows.map(r => `<div class="lv-row ${r[2] || ''}"><span class="lv-k">${r[0]}</span><span class="lv-v">${r[1]}</span></div>`).join('')}</div>${c.foot ? `<div class="lv-foot">${c.foot}</div>` : ''}</div>`).join('')}</div></div>
    <div class="panel-note" style="font-style:italic;">Format may be subject to minor changes in case of unforeseen circumstances.</div>`;
}
function renderAll() { computeNext(); renderDataNote(); renderChampions(); renderSchedule(); renderDraw(); renderTeams(); renderFormat(); }
AG.renderAll = renderAll;

// ---------------------------------------------------------------- drawers
function openPanel(id) { document.getElementById(id).classList.add('open'); document.getElementById(id + 'Overlay').classList.add('open'); }
function closePanel(id) { document.getElementById(id).classList.remove('open'); document.getElementById(id + 'Overlay').classList.remove('open'); }
AG.openPanel = openPanel; AG.closePanel = closePanel;
AG.closePanels = () => document.querySelectorAll('.side-panel.open').forEach(p => closePanel(p.id));
function openTeamDrawer(id) {
  const A = AG.APP, t = A.teamById[id]; if (!t) return;
  const ms = A.matches.filter(m => !softHidden(m) && (m.side1.team === t || m.side2.team === t));
  document.getElementById('drawerTitle').textContent = t.name;
  document.getElementById('drawerSub').textContent = `${t.level} ${t.category} · position ${t.pos}${t.seed ? ' · seed' : ''}`;
  document.getElementById('drawerBody').innerHTML = (ms.length ? `<h4>Matches</h4><div class="match-list">${ms.map(m => matchCardHtml(m, { showDay: true, full: true })).join('')}</div>` : '<div class="empty-state">No matches yet.</div>') +
    '<p class="notice-sub" style="margin-top:12px">The next match appears here once the opponent is known.</p>';
  openPanel('drawer');
}
function openMatchDrawer(m) {
  document.getElementById('mdMatchTitle').textContent = stageLabel(m);
  document.getElementById('mdNum').textContent = m.id;
  const st = document.getElementById('mdStatus'); st.textContent = statusLabel(m) || m.status; st.className = 'status-pill ' + m.status.replace(/\s+/g, '');
  document.getElementById('mdTime').textContent = `${dayLabel(m.date)} · ${m.start} · ${m.court} · ${m.fmt.label}`;
  const w1 = m.finished && m.winnerSide === 1, w2 = m.finished && m.winnerSide === 2;
  document.getElementById('mdBody').innerHTML = `
    <div class="scoreboard mm-scoreboard">
      <div class="sb-row ${w1 ? 'winner' : ''}"><div class="sb-names">${sideLines(m.side1)}</div><div class="sb-sets">${scoreCells(m, 1)}</div></div>
      <div class="sb-row ${w2 ? 'winner' : ''}"><div class="sb-names">${sideLines(m.side2)}</div><div class="sb-sets">${scoreCells(m, 2)}</div></div>
    </div>
    ${m.status === 'Walkover' ? '<p class="mm-bye-label" style="text-align:center">Decided by walkover</p>' : ''}
    ${m.note && !(HIDE_PRO && /time limit/i.test(m.note)) ? `<div class="md-note" style="margin-top:10px">${esc(m.note)}</div>` : ''}`;
  openPanel('matchDrawer');
}
AG.openMatchDrawer = openMatchDrawer;

// ---------------------------------------------------------------- shell
function showTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.panel').forEach(p => { const on = p.id === 'panel-' + tab; p.classList.remove('active'); if (on) { void p.offsetWidth; p.classList.add('active'); } });
  try { localStorage.setItem('ag-main-tab', tab); } catch (e) {}
}
let userPickedView = false;
function setView(v) {
  document.body.classList.toggle('view-mobile', v === 'mobile'); document.body.classList.toggle('view-web', v === 'web');
  document.querySelectorAll('.view-toggle button[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));  placeLive(); placeCtl();
}
// web: the LIVE line sits at the right end of the tab bar; mobile: it stays in its own place above the search
let liveHome = null;
function placeLive() {
  return;   // LIVE now lives at the very bottom of the page (under the credits), on web and mobile
  const el = document.getElementById('dataNote'), nav = document.querySelector('nav.tabs'); if (!el || !nav) return;
  if (!liveHome) { liveHome = document.createComment('dataNote'); el.parentNode.insertBefore(liveHome, el); }
  const web = !document.body.classList.contains('view-mobile') && window.innerWidth > 640;
  if (web && el.parentNode !== nav) { nav.appendChild(el); el.classList.add('in-tabs'); }
  else if (!web && el.parentNode === nav) { liveHome.parentNode.insertBefore(el, liveHome.nextSibling); el.classList.remove('in-tabs'); }
}
// web: Tickets + web/mobile switch sit at the right end of the tab bar (no extra header row); mobile: under the logos
function placeCtl() {
  const row = document.querySelector('.ctl-row'), nav = document.querySelector('nav.tabs'), home = document.querySelector('.topbar-controls'); if (!row || !nav || !home) return;
  const web = !document.body.classList.contains('view-mobile') && window.innerWidth > 640;
  if (web && row.parentNode !== nav) { nav.appendChild(row); row.classList.add('in-nav'); }
  else if (!web && row.parentNode === nav) { home.appendChild(row); row.classList.remove('in-nav'); }
}
window.addEventListener('resize', () => { placeLive(); placeCtl(); });
function pills(sel, attr, apply) {
  document.querySelectorAll(sel + ' .pill-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll(sel + ' .pill-btn').forEach(x => x.classList.toggle('active', x === b)); apply(b.dataset[attr]);
  }));
}
async function refresh() { await loadData(); renderAll(); if (AG.afterRefresh) AG.afterRefresh(); }
AG.refresh = refresh; AG.rebuild = () => { buildModel(AG.lastRaw || window.AG_SEED); renderAll(); };
async function init() {
  await loadData(); renderAll();
  placeLive(); placeCtl();
  ['matchSearch', 'teamSearch'].forEach(id => document.getElementById(id).addEventListener('input', renderAll));
  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelectorAll('.view-toggle button[data-view]').forEach(b => b.addEventListener('click', () => { userPickedView = true; setView(b.dataset.view); }));
  document.body.dataset.cat = AG.FILTER.cat;
  pills('#categoryFilter', 'catf', v => { AG.FILTER.cat = v; document.body.dataset.cat = v; renderAll(); });
  pills('#levelFilter', 'levelf', v => { AG.FILTER.level = v; renderAll(); });
  ['drawer', 'matchDrawer', 'setDrawer', 'namesDrawer', 'logsDrawer'].forEach(id => {
    const c = document.getElementById(id + 'Close'), o = document.getElementById(id + 'Overlay');
    if (c) c.addEventListener('click', () => closePanel(id)); if (o) o.addEventListener('click', () => closePanel(id));
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') AG.closePanels(); });
  document.addEventListener('click', e => {
    const card = e.target.closest('.match-card[data-mid]');
    if (card) { const m = AG.APP.matchById[card.dataset.mid]; if (m) { closePanel('drawer'); (AG.onMatchClick || openMatchDrawer)(m); } return; }
    const tm = e.target.closest('[data-team]'); if (tm) openTeamDrawer(tm.dataset.team);
  });
  const auto = () => { if (!userPickedView) setView(window.innerWidth < 760 ? 'mobile' : 'web'); };
  auto(); let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(auto, 150); });
  let saved = null; try { saved = localStorage.getItem('ag-main-tab'); } catch (e) {}
  showTab(saved && document.getElementById('panel-' + saved) ? saved : 'schedule');
  if (CONFIG.SHEET_ID || AG.loadRaw) setInterval(() => { if (!document.hidden) refresh(); }, CONFIG.refreshMs);
  if (AG.afterInit) AG.afterInit();
}
document.addEventListener('DOMContentLoaded', init);
