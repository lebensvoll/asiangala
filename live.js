/* =====================================================================
   ASIAN GALA — "Live score" tab (admin only, test). Big scoreboards for the
   semi-finals and finals, scored by hand.
   Tap a cell = +1, hold it 2 s = −1.
   Points: 0 · 15 · 30 · 40 (golden point) — one more tap wins the game:
   games +1, points reset, serve passes to the other pair.
   At 6-6: tie-break to 7 (win by 2); super tie-break to 10 in the decider
   when the format says so. Tap the ball column to give the serve.
   State is saved on this device only (localStorage), per match.
   ===================================================================== */
(function () {
  const AG = window.AG, U = AG.util, esc = U.esc;
  const KEY = 'ag-live-score';
  const ROUNDS = ['SQ', 'SF', 'F'];   // Pro men SF qualifiers, semi-finals, finals
  const PTS = ['0', '15', '30', '40', 'Ad'];   // 'Ad' only in star-point games (Pro Men final)
  let ALL = {}; try { ALL = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ALL)); } catch (e) {} };
  const blank = () => ({ g: [[0, 0], [0, 0], [0, 0]], p: [0, 0], srv: 1, tb: {}, hist: [] });
  const st = id => (ALL[id] = ALL[id] || blank());
  const clone = s => JSON.parse(JSON.stringify({ g: s.g, p: s.p, srv: s.srv, tb: s.tb || {}, brk: s.brk || null, dc: s.dc || 0 }));

  // ---------------------------------------------------------- scoring rules
  const fmt = m => m.fmt || AG.formatOf(m);
  const need = m => (fmt(m).sets === 3 ? 2 : 1);
  const isStb = (m, i) => i === 2 && fmt(m).decider === 'mtb';
  function setDone(m, s, i) {
    const [a, b] = s.g[i], hi = Math.max(a, b), d = Math.abs(a - b);
    if (isStb(m, i)) return hi >= 10 && d >= 2;
    return (hi >= 6 && d >= 2) || hi === 7;
  }
  function setsWon(m, s) {
    const w = [0, 0];
    for (let i = 0; i < 3; i++) if (setDone(m, s, i)) w[s.g[i][0] > s.g[i][1] ? 0 : 1]++;
    return w;
  }
  const over = (m, s) => Math.max(...setsWon(m, s)) >= need(m);
  function cur(m, s) { for (let i = 0; i < 3; i++) if (!setDone(m, s, i)) return i; return 2; }
  const inTb = (m, s, i) => !isStb(m, i) && s.g[i][0] === 6 && s.g[i][1] === 6;

  function point(m, s, side) {            // side 0/1
    if (over(m, s)) return;
    const i = cur(m, s), o = 1 - side;
    if (isStb(m, i)) {                   // super tie-break: points are the set score
      s.g[i][side]++; const t = s.g[i][0] + s.g[i][1]; if (t % 2 === 1) s.srv = 3 - s.srv; return;
    }
    if (inTb(m, s, i)) {
      s.p[side]++; const [a, b] = s.p, t = a + b;
      if (Math.max(a, b) >= 7 && Math.abs(a - b) >= 2) { s.tb = s.tb || {}; s.tb[i] = [a, b]; s.g[i][side]++; s.p = [0, 0]; s.srv = 3 - s.srv; }
      else if (t % 2 === 1) s.srv = 3 - s.srv;
      return;
    }
    if (starOn(m)) {                     // star point (Pro Men final): two advantages, the third deuce is one deciding point
      if (s.p[side] < 3) { s.p[side]++; if (s.p[0] === 3 && s.p[1] === 3) s.dc = (s.dc || 0) + 1; return; }
      if (s.p[o] === 4) { s.p = [3, 3]; s.dc = (s.dc || 0) + 1; return; }               // advantage lost: deuce again
      if (s.p[side] === 3 && s.p[o] === 3 && (s.dc || 0) < 3) { s.p[side] = 4; return; } // deuce 1 or 2: advantage
      s.g[i][side]++; s.p = [0, 0]; s.dc = 0; s.srv = 3 - s.srv; return;               // Ad + point, 40 v <40, or star point
    }
    if (s.p[side] < 3) { s.p[side]++; return; }
    s.g[i][side]++; s.p = [0, 0]; s.srv = 3 - s.srv;   // golden point: 40 + point = game
    void o;
  }
  function unpoint(m, s, side) {
    const i = cur(m, s);
    if (isStb(m, i)) { if (s.g[i][side] > 0) s.g[i][side]--; return; }
    if (s.p[side] === 4) { s.p[side] = 3; return; }                       // take the advantage back
    if (s.p[side] > 0) { if (s.p[0] === 3 && s.p[1] === 3 && s.dc) s.dc--; s.p[side]--; }
  }
  function game(m, s, i, side, d) { s.g[i][side] = Math.max(0, s.g[i][side] + d); s.p = [0, 0]; if (s.tb && s.tb[i] && !(Math.max(...s.g[i]) === 7 && Math.min(...s.g[i]) === 6)) delete s.tb[i]; }

  const starOn = m => m.level === 'Pro' && m.category === 'Men' && m.round === 'F';
  const starPoint = (m, s) => starOn(m) && !inTb(m, s, cur(m, s)) && s.p[0] === 3 && s.p[1] === 3 && (s.dc || 0) >= 3;
  function pointState(m, s) {           // 'match' | 'set' | ''
    if (over(m, s)) return '';
    let best = '';
    for (const side of [0, 1]) {
      const t = JSON.parse(JSON.stringify({ g: s.g, p: s.p, srv: s.srv, tb: s.tb || {}, dc: s.dc || 0 }));
      const before = setsWon(m, t)[side]; point(m, t, side);
      if (over(m, t)) return 'match';
      if (setsWon(m, t)[side] > before) best = 'set';
    }
    return best;
  }
  const clock = ms => { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60, ss = t % 60;
    return (h ? h + ':' + String(mm).padStart(2, '0') : String(mm).padStart(2, '0')) + ':' + String(ss).padStart(2, '0'); };
  const tval = s => s.tm ? clock((s.te || Date.now()) - s.tm) : '00:00';   // te: stopped on match point
  setInterval(() => document.querySelectorAll('.ls-timer[data-run="1"] b').forEach(b => { const s = ALL[b.closest('.ls-timer').dataset.lst]; if (s) { const v = tval(s); if (b.textContent !== v) { b.textContent = v; b.classList.toggle('hr', v.length > 5); } } }), 100);
  // break timers tick on the same second boundary as the match timer
  const snap = (s, t) => s.tm ? s.tm + Math.ceil((t - s.tm) / 1000) * 1000 : t;

  // ---------------------------------------------------------- breaks: change of ends 90 s, set break 3 min, medical 5 min, technical 5 min
  const BRK = { change: ['Changeover', 90e3], set: ['Set break', 180e3], medical: ['Medical time-out', 300e3], technical: ['Technical break', 300e3] };
  function autoBrk(m, s, b4, now) {
    if (s.brk && (s.brk.k === 'medical' || s.brk.k === 'technical') && now < s.brk.st + s.brk.d) return;   // a manual break keeps running
    if (over(m, s)) { if (s.brk && (s.brk.k === 'change' || s.brk.k === 'set')) s.brk = null; return; }
    const sw = setsWon(m, s)[0] + setsWon(m, s)[1];
    if (sw > b4.sw) { s.brk = { k: 'set', st: snap(s, now), d: BRK.set[1] }; return; }
    const i = cur(m, s), gt = s.g[i][0] + s.g[i][1];
    if (i === b4.i && !isStb(m, i) && gt > b4.gt && gt % 2 === 1) s.brk = { k: 'change', st: snap(s, now), d: i > 0 && gt === 1 ? 30e3 : BRK.change[1] };
  }
  const brkLeft = b => Math.max(0, b.d - Math.max(0, Date.now() - b.st));
  function brkHtml(id, s) {
    const b = s.brk; if (!b || !BRK[b.k]) return '';
    const left = brkLeft(b);
    return `<button type="button" class="ls-brk k-${b.k}${left ? '' : ' up'}" data-lsx="${esc(id)}" title="Hold 2 s to close"><span class="ls-bl">${BRK[b.k][0]}</span><b>${clock(Math.ceil(left / 1000) * 1000)}</b><i class="ls-up">Time</i><span class="ls-hold"></span></button>`;
  }
  setInterval(() => document.querySelectorAll('.ls-brk').forEach(el => {
    const s = ALL[el.dataset.lsx]; if (!s || !s.brk) return;
    const left = brkLeft(s.brk), v = clock(Math.ceil(left / 1000) * 1000), b = el.querySelector('b'); if (b.textContent !== v) b.textContent = v; el.classList.toggle('up', !left);
  }), 100);

  // ---------------------------------------------------------- referees + Google Sheet link (games, sets, tie-breaks only)
  const MARK = /\s*\[LIVE:\s*([^\]]+)\]/;
  const ADM = () => AG.admin || null;
  const myRole = () => (ADM() ? ADM().role() : '');
  const ctrlOf = m => { const r = MARK.exec(U.str(m.row && m.row['Note'])); return r ? r[1].trim() : ''; };
  const n0 = v => { const x = U.num(v); return x == null ? 0 : x; };
  function fromSheet(m) {
    const R = m.row || {}, s = blank(); s.srv = 0;
    for (let k = 0; k < 3; k++) {
      s.g[k] = [n0(R[`S${k + 1} T1`]), n0(R[`S${k + 1} T2`])];
      if (U.num(R[`S${k + 1} TB T1`]) != null || U.num(R[`S${k + 1} TB T2`]) != null) s.tb[k] = [n0(R[`S${k + 1} TB T1`]), n0(R[`S${k + 1} TB T2`])];
    }
    if (isStb(m, 2)) s.g[2] = [n0(R['TB T1']), n0(R['TB T2'])];
    const i = cur(m, s); if (inTb(m, s, i) && s.tb[i]) { s.p = s.tb[i]; delete s.tb[i]; }   // tie-break still in play
    const t0 = /\[T0:\s*(\d+)\]/.exec(U.str(R['Note'])); if (t0) s.tm = +t0[1];          // match timer started on the board
    const sv = /\[SRV:\s*([12])\]/.exec(U.str(R['Note'])); if (sv) s.srv = +sv[1];
    return s;
  }
  const anyScore = s => s.g.some(x => x[0] + x[1] > 0) || s.p[0] + s.p[1] > 0;
  function fieldsOf(m, s) {
    const f = {}, done = over(m, s), sw = setsWon(m, s);
    for (let k = 0; k < 3; k++) {
      const stb = isStb(m, k), on = !stb && s.g[k][0] + s.g[k][1] > 0;
      f[`S${k + 1} T1`] = on ? String(s.g[k][0]) : ''; f[`S${k + 1} T2`] = on ? String(s.g[k][1]) : '';
      const t = !stb && s.tb && s.tb[k] && setDone(m, s, k) ? s.tb[k]
        : !stb && !done && k === cur(m, s) && inTb(m, s, k) && s.p[0] + s.p[1] > 0 ? s.p : null;   // tie-break in play: live points
      f[`S${k + 1} TB T1`] = t ? String(t[0]) : ''; f[`S${k + 1} TB T2`] = t ? String(t[1]) : '';
    }
    const st2 = isStb(m, 2) && s.g[2][0] + s.g[2][1] > 0;
    f['TB T1'] = st2 ? String(s.g[2][0]) : ''; f['TB T2'] = st2 ? String(s.g[2][1]) : '';
    f.Status = done ? 'Completed' : anyScore(s) || s.tm ? 'In Progress' : 'Scheduled';   // timer started = on court
    f.Winner = done ? String(sw[0] > sw[1] ? 1 : 2) : '';
    return f;
  }
  function sheetFields(m) { const f = fieldsOf(m, fromSheet(m)); ['Status', 'Winner'].forEach(k => { f[k] = U.str(m.row[k]); }); return f; }
  function claim(m, force) {
    const role = myRole(); if (!role || !ADM()) return;
    const s = st(m.id), sh = fromSheet(m);
    if (force || (!anyScore(s) && anyScore(sh))) { const keep = { tm: s.tm, brk: s.brk }; Object.assign(s, sh, { srv: 1, hist: [] }, keep); }
    s.pushed = sheetFields(m); save();
    const base = U.str(m.row['Note']).replace(MARK, '').trim();
    ADM().queue(m.id, { Note: (base ? base + ' ' : '') + `[LIVE: ${role}]` });
  }
  function tagNote(m, s) {                   // Note = free text + [LIVE: who] [T0: start ms] [TIME: duration]
    const base = U.str(m.row && m.row['Note']).replace(/\s*\[(LIVE|T0|TIME|SRV):[^\]]*\]/g, '').trim();
    const srv = !over(m, s) && (s.srv === 1 || s.srv === 2) && (anyScore(s) || s.tm) ? `[SRV: ${s.srv}]` : '';   // serving pair for the public cards
    return [base, `[LIVE: ${myRole()}]`, s.tm ? `[T0: ${s.tm}]` : '', s.tm && s.te ? `[TIME: ${clock(s.te - s.tm)}]` : '', srv].filter(Boolean).join(' ');
  }
  function canEdit(id) {
    const m = AG.APP.matchById[id]; if (!m) return false;
    const role = myRole();
    if (!role) { ADM() && ADM().toast('Enter your name / device in Settings first', true); return false; }
    const c = ctrlOf(m);
    if (!c) { claim(m); return true; }
    if (c === role) return true;
    ADM() && ADM().toast(`${c} is scoring this match · hold “Take control” 2 s`, true);
    return false;
  }
  function push(id) {
    const m = AG.APP.matchById[id], s = ALL[id]; if (!m || !s || !ADM() || ctrlOf(m) !== myRole()) return;
    const f = fieldsOf(m, s), d = {};
    // compare with the row as the sheet + pending edits have it (not with what we think we sent): a lost write heals on the next tap
    Object.keys(f).forEach(k => { if (String(f[k]) !== U.str(m.row && m.row[k])) d[k] = f[k]; });
    const nt = tagNote(m, s); if (nt !== U.str(m.row && m.row['Note'])) d.Note = nt;   // [LIVE] [T0] [TIME] tags heal the same way
    if (!Object.keys(d).length) return;
    s.pushed = f; save(); ADM().queue(id, d);
  }
  function viewState(m) {
    const c = ctrlOf(m), role = myRole();
    if (c && c !== role) return fromSheet(m);                       // someone else scores: show the sheet
    const s = st(m.id);
    if (c === role && !anyScore(s) && anyScore(fromSheet(m))) { const keep = { tm: s.tm, brk: s.brk }; Object.assign(s, fromSheet(m), { srv: 1, hist: [] }, keep); s.pushed = sheetFields(m); save(); }
    return s;
  }

  // ---------------------------------------------------------- tap / double tap
  let last = { k: '', t: 0, snap: null }; const HOLDK = { t: null, b: null, skip: false };
  function tap(id, k, inc, dec) {
    const m = AG.APP.matchById[id], s = st(id), now = Date.now();
    if (HOLDK.skip) { HOLDK.skip = false; return; }       // the click that ends a 2 s hold does nothing
    if (dec === 'hold') {                                 // hold 2 s on a point / game tile = −1
      s.hist.push(clone(s)); inc(m, s); if (s.brk && (s.brk.k === 'change' || s.brk.k === 'set') && s.brk.st > now - 5000) s.brk = null; save(); push(id); draw(id); return;
    } else {
      s.hist.push(clone(s)); if (s.hist.length > 200) s.hist.shift();
      last = { k: id + k, t: now, snap: clone(s) };
      const b4 = { sw: setsWon(m, s)[0] + setsWon(m, s)[1], i: cur(m, s) }; b4.gt = s.g[b4.i][0] + s.g[b4.i][1];
      if (!s.tm && !over(m, s)) { s.tm = now; delete s.te; }   // first point / game with the clock at 00:00 starts the match timer
      inc(m, s); autoBrk(m, s, b4, now);
    }
    if (over(m, s) && s.tm && !s.te) {        // match point: stop the timer and log the duration ([TIME: …] in Note, hidden on the public page)
      s.te = now; ADM() && ctrlOf(m) === myRole() && ADM().queue(id, { Note: tagNote(m, s) });
    }
    save(); push(id); draw(id);
  }

  // ---------------------------------------------------------- render
  const names = side => {
    if (side && side.team) { const t = side.team; return (t.p1 || t.p2) ? [t.p1, t.p2].filter(Boolean) : [t.name]; }
    return [side && side.label ? side.label : 'TBD'];
  };
  function ptsLabel(m, s, side) {
    const i = cur(m, s);
    if (over(m, s)) return '';
    if (isStb(m, i) || inTb(m, s, i)) return isStb(m, i) ? String(s.g[i][side]) : String(s.p[side]);
    return PTS[s.p[side]];
  }
  // title shimmer: slow, direction/angle picked per match (stable across re-renders, no restart)
  function shine(id) {
    let h = 2166136261; for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0;
    const dur = 13 + (h % 5), ang = (h >>> 3) % 360, path = 1 + ((h >>> 5) % 4);
    return `--ang:${ang}deg;animation:ls-sh${path} ${dur}s ease-in-out ${-((Date.now() / 1000) % (dur * 2)).toFixed(2)}s infinite alternate`;
  }
  function card(m) {
    const s = viewState(m), i = cur(m, s), done = over(m, s), sw = setsWon(m, s);
    if (done && s.tm && !s.te) { s.te = Date.now(); save(); } else if (!done && s.te) { delete s.te; save(); }   // match over: timer stops and stays visible
    const ctrl = ctrlOf(m), role = myRole(), mine = !!ctrl && ctrl === role, locked = !!ctrl && !mine;
    const win = done ? (sw[0] > sw[1] ? 0 : 1) : -1;
    const stbOn = isStb(m, 2) && ((!done && i === 2) || s.g[2][0] + s.g[2][1] > 0);
    const tbOn = !done && inTb(m, s, i);
    const win3 = stbOn || tbOn;
    // set columns: S1 and S2 always; S3 only for a full third set (not super tie-break) once sets are 1-1
    const nSets = !isStb(m, 2) && ((sw[0] >= 1 && sw[1] >= 1) || s.g[2][0] + s.g[2][1] > 0) ? 3 : 2;
    const ks = [...Array(nSets).keys()];
    const row = side => {
      const cells = ks.map(k => {
        const shown = k <= i || s.g[k][0] + s.g[k][1] > 0;
        const v = s.g[k][side], lost = setDone(m, s, k) && v < s.g[k][1 - side];
        const tbp = s.tb && s.tb[k] && setDone(m, s, k) ? `<sup class="ls-tbp">${s.tb[k][side]}</sup>` : '';
        return `<button type="button" class="ls-set${k === i && !done && !stbOn ? ' now' : ''}${lost ? ' lost' : ''}${shown ? '' : ' off'}" data-ls="${m.id}" data-k="g${k}${side}" aria-label="Set ${k + 1}">${shown ? v + tbp : ''}</button>`;
      }).join('');
      const pv = done ? (win === side ? '✓' : '') : win3 ? '' : esc(PTS[s.p[side]]);
      return `<div class="ls-row${win === side ? ' win' : win >= 0 ? ' lose' : ''}">
        <button type="button" class="ls-srv" data-ls="${m.id}" data-k="srv${side}" aria-label="Serve">${done ? (win === side ? '<i class="cup" title="Winner">🏆</i>' : '') : s.srv === side + 1 ? '<img class="ls-bp" src="bullpadel_white.png" alt="Serving">' : ''}</button>
        <div class="ls-names">${names(side ? m.side2 : m.side1).map(n => `<span>${esc(n)}</span>`).join('')}</div>
        <div class="ls-sets">${cells}</div>
        <button type="button" class="ls-pts${win3 && !done ? ' idle' : ''}" data-ls="${m.id}" data-k="p${side}" aria-label="Point">${pv}</button>
      </div>`;
    };
    const tbVal = side => stbOn ? s.g[2][side] : s.p[side];
    const tbWin = win3 ? `<div class="ls-tbwin${stbOn ? ' stb' : ''}"><i class="ls-tbl">${stbOn ? 'STB' : 'Tie-break'}</i>${[0, 1].map(sd => `<button type="button" class="ls-tbv" data-ls="${m.id}" data-k="p${sd}" aria-label="Tie-break point">${tbVal(sd)}</button>`).join('')}</div>` : '';
    const round = AG.ROUND_NAME[m.round] || m.round;
    const f = fmt(m);
    return `<article class="ls-card ${esc(m.category)} rnd-${esc(m.round)} lv-${esc(m.level)}${locked ? ' locked' : ''}" id="ls-${esc(m.id)}">
      <header class="ls-head"><span class="ls-tl"><img class="ls-logo" src="logo.png" alt="Asian Gala"><span class="ls-title lvl-${esc(m.level)}" style="${shine(m.id)}">${esc(m.level)} ${esc(m.category)} · ${esc(round)}</span></span>${(() => { const ps = pointState(m, s), sp = !done && starPoint(m, s); return (sp ? '<span class="ls-mp star">Star point</span>' : '') + (ps ? `<span class="ls-mp ${ps}">${ps === 'match' ? 'Match point' : 'Set point'}</span>` : ''); })()}${brkHtml(m.id, s)}<button type="button" class="ls-timer" data-lst="${esc(m.id)}" data-run="${s.tm && !s.te ? 1 : 0}" title="Tap to start · hold 3 s to reset"><img class="ls-st" src="sterling_white.png" alt="Sterling"><b${tval(s).length > 5 ? ' class="hr"' : ''}>${tval(s)}</b><span class="ls-hold"></span></button></header>
      <div class="ls-board${win3 ? ' has-tb' : ''}">
        <div class="ls-main">
          ${row(0)}${row(1)}
        </div>${tbWin}
      </div>
      <footer class="ls-foot"><span class="ls-fmt"><span class="ls-ref${mine ? ' mine' : ctrl ? ' other' : ''}">${ctrl ? esc(ctrl) : 'No referee yet'}</span>${locked ? `<button type="button" class="ls-take" data-ltk="${esc(m.id)}" title="Hold 2 s">Take control<span class="ls-hold"></span></button>` : ''}${ADM() ? `<button type="button" class="ls-form" data-lform="${esc(m.id)}">Score</button>` : ''}${done ? ' <b>Match finished</b>' : ''}</span>
        <span class="ls-tools"><button type="button" class="ls-ico" data-lsu="${m.id}" title="Hold 2 s to undo" aria-label="Undo (hold 2 seconds)"><svg class="ls-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20"/></svg><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 7H4V2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.6 7A8 8 0 1 1 4 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><button type="button" class="ls-ico ls-md" data-lsk="medical" data-lid="${m.id}" title="Hold 2 s: medical time-out (5 min)" aria-label="Medical time-out (hold 2 seconds)"><svg class="ls-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20"/></svg><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button><button type="button" class="ls-ico ls-tc" data-lsk="technical" data-lid="${m.id}" title="Hold 2 s: technical break (5 min)" aria-label="Technical break (hold 2 seconds)"><svg class="ls-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20"/></svg><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L4 16.7 7.3 20l5.3-5.3a4 4 0 0 0 5.1-5.4l-2.5 2.5-2.4-.6-.6-2.4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button><button type="button" class="ls-ico" data-lsr="${m.id}" title="Hold 3 s to reset the match" aria-label="Reset match (hold 3 seconds)"><svg class="ls-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20"/></svg><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg></button></span></footer>
    </article>`;
  }
  function draw(id) {
    const el = document.getElementById('ls-' + id), m = AG.APP.matchById[id];
    if (el && m) el.outerHTML = card(m);
    align();
  }
  // Sterling logo starts at the left edge of the first set box
  function align() {
    document.querySelectorAll('.ls-card').forEach(c => {
      const t = c.querySelector('.ls-timer'), s1 = c.querySelector('.ls-set'); if (!t || !s1) return;
      t.style.minWidth = '';
      const w = t.getBoundingClientRect().right - s1.getBoundingClientRect().left;
      if (w > 0) t.style.minWidth = Math.round(w) + 'px';
      const lg = c.querySelector('.ls-logo'), sv = c.querySelector('.ls-srv');   // ASIAN GALA logo on the same axis as the Bullpadel serve column
      if (lg && sv) { lg.style.marginLeft = ''; const r1 = lg.getBoundingClientRect(), r2 = sv.getBoundingClientRect(); const d = (r2.left + r2.width / 2) - (r1.left + r1.width / 2); if (Math.abs(d) > .5) lg.style.marginLeft = Math.round(d) + 'px'; }
    });
  }
  window.addEventListener('resize', () => requestAnimationFrame(align));
  setInterval(align, 700);   // also covers tab switches and focus mode
  function render() {
    const wrap = document.getElementById('liveScoreList'); if (!wrap) return;
    const F = AG.FILTER;
    const today = U.bkkDate ? U.bkkDate(new Date()) : new Date().toISOString().slice(0, 10);
    const list = AG.APP.matches.filter(m => ROUNDS.includes(m.round) && m.date >= today && (F.level === 'All' || m.level === F.level) && (F.cat === 'All' || m.category === F.cat))
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start) || a.court.localeCompare(b.court));
    if (!list.length) { wrap.innerHTML = '<p class="panel-note">No semi-finals or finals for this filter.</p>'; return; }
    const days = [...new Set(list.map(m => m.date))];
    const helpOpen = !!(wrap.querySelector('details.ls-help') || {}).open;
    wrap.innerHTML = `<details class="panel-note ls-help"${helpOpen ? ' open' : ''}><summary>How the live scoreboard works</summary><p>Test · saved on this device only. Referee = Main referee (organiser) or “Referee” + the first letter of the device name in Settings. The first point you enter makes you the referee of that match; others see it read-only and can hold “Take control” 2 s. Games, sets and tie-breaks go to the sheet (public site); points and timers stay on this device. <b>Tap</b> = +1 · <b>hold a tile 2 s</b> = −1. Hold ↶ 2 s to undo, hold ⟳ 3 s to reset a match, hold ✚ / 🔧 2 s for a medical time-out / technical break (5 min). Changeover (90 s after every odd game; 30 s at 1-0 in the 2nd and 3rd set) and set break (3 min) start by themselves 5 s after the score. Hold the break bubble 2 s to close it. Tap PTS to score a point (40 + point = game, serve passes). At 6-6 a tie-break window opens on the right; at one set all, the STB window. Tap a set to fix games. Tap left of the names to change the server. Tap a scoreboard to bring it to the front.</p></details>` +
      days.map(d => `<h2 class="ls-day">${esc(U.dayLabel ? U.dayLabel(d) : d)}</h2><div class="ls-grid">${list.filter(m => m.date === d).map(card).join('')}</div>`).join('');
    if (FOCUS) { const fresh = document.querySelector('#liveScoreList #ls-' + CSS.escape(FOCUS.id)), st_ = document.querySelector('#lsFocus .lsf-stage');
      if (fresh && st_) { const ph = document.createElement('div'); ph.className = 'ls-ph'; ph.style.height = fresh.offsetHeight + 'px'; fresh.replaceWith(ph); FOCUS.ph = ph; st_.innerHTML = ''; st_.appendChild(fresh); }
      else if (st_ && AG.APP.matchById[FOCUS.id]) st_.innerHTML = card(AG.APP.matchById[FOCUS.id]); }
    requestAnimationFrame(align);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ls]');
    if (b) {
      const id = b.dataset.ls, k = b.dataset.k;
      if (!canEdit(id)) return;
      if (k.startsWith('srv')) { const s = st(id); s.hist.push(clone(s)); s.srv = +k[3] + 1; save(); draw(id); return; }
      if (k[0] === 'p') { const side = +k[1]; tap(id, k, (m, s) => point(m, s, side), (m, s) => unpoint(m, s, side)); return; }
      if (k[0] === 'g') { const i = +k[1], side = +k[2]; tap(id, k, (m, s) => game(m, s, i, side, 1), (m, s) => game(m, s, i, side, -1)); return; }
    }
  });
  // ---------------------------------------------------------- hold a point / game tile 2 s = −1
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-ls]'); if (!b) return; const k = b.dataset.k, id = b.dataset.ls;
    HOLDK.skip = false;
    if (k[0] !== 'p' && k[0] !== 'g') return;
    if (ctrlOf(AG.APP.matchById[id] || {}) && ctrlOf(AG.APP.matchById[id]) !== myRole()) return;
    b.style.setProperty('--hold', '2000ms'); b.classList.add('holding'); HOLDK.b = b;
    HOLDK.t = setTimeout(() => {
      HOLDK.t = null; b.classList.remove('holding'); HOLDK.skip = false;
      if (k[0] === 'p') { const side = +k[1]; tap(id, k, (m, s) => unpoint(m, s, side), 'hold'); }
      else { const i = +k[1], side = +k[2]; tap(id, k, (m, s) => game(m, s, i, side, -1), 'hold'); }
      HOLDK.skip = true;   // swallow the click that ends this hold; cleared on the next press
    }, 2000);
  });
  // the 30 s sheet refresh must not rebuild the scoreboards under a finger: a tap or hold in progress would be lost
  let LAST_PTR = 0, WAIT = false;
  const busyLive = () => !!(HOLDK.b || HB || HOLD) || Date.now() - LAST_PTR < 900;
  document.addEventListener('pointerdown', e => { if (e.target.closest('.ls-card, #lsFocus')) LAST_PTR = Date.now(); }, true);
  setInterval(() => { if (WAIT && !busyLive()) { WAIT = false; render(); } }, 500);
  const stopK = () => { if (HOLDK.t) { clearTimeout(HOLDK.t); HOLDK.t = null; } if (HOLDK.b) { HOLDK.b.classList.remove('holding'); HOLDK.b = null; } };
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, stopK, true));
  document.addEventListener('pointerleave', e => { if (HOLDK.b && e.target === HOLDK.b) stopK(); }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-ls]')) e.preventDefault(); });

  // ---------------------------------------------------------- hold to confirm: Undo 2 s, Reset 3 s
  let HB = null;
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-lsu], [data-lsr], [data-lsk], [data-lsx], [data-ltk]'); if (!b) return;
    const isR = 'lsr' in b.dataset, ms = isR ? 3000 : 2000, id = b.dataset.lsr || b.dataset.lsu || b.dataset.lid || b.dataset.lsx || b.dataset.ltk;
    if ('ltk' in b.dataset) { if (!myRole()) { ADM() && ADM().toast('Enter your name / device in Settings first', true); return; } }
    else if (!canEdit(id)) return;
    b.style.setProperty('--hold', ms + 'ms'); b.classList.add('holding');
    HB = { b, t: setTimeout(() => {
      HB = null; b.classList.remove('holding');
      if ('ltk' in b.dataset) { const m = AG.APP.matchById[id]; if (m) { claim(m, true); ADM() && ADM().toast('You are scoring this match now'); } draw(id); return; }
      if ('lsx' in b.dataset) { const s = st(id); s.hist.push(clone(s)); s.brk = null; }
      else if ('lsk' in b.dataset) { const s = st(id), k = b.dataset.lsk; s.hist.push(clone(s)); s.brk = { k, st: snap(s, Date.now()), d: BRK[k][1] }; }
      else if (isR) { ALL[id] = blank(); } else { const s = st(id), p = s.hist.pop(); if (p) Object.assign(s, p); }
      save(); push(id); draw(id);
    }, ms) };
  });
  const stopHB = () => { if (HB) { clearTimeout(HB.t); HB.b.classList.remove('holding'); HB = null; } };
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, stopHB, true));
  document.addEventListener('pointerleave', e => { if (HB && e.target === HB.b) stopHB(); }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('.ls-ico, .ls-brk')) e.preventDefault(); });
  // ---------------------------------------------------------- focus mode
  let FOCUS = null;
  function overlay() {
    let o = document.getElementById('lsFocus');
    if (!o) {
      o = document.createElement('div'); o.id = 'lsFocus';
      o.innerHTML = '<div class="lsf-shade"><i></i><i></i><i></i></div><div class="lsf-stage"></div><button type="button" class="lsf-close" aria-label="Close">×</button>';
      document.body.appendChild(o);
      o.addEventListener('click', e => { if (!e.target.closest('.ls-card') || e.target.closest('.lsf-close')) closeFocus(); });
    }
    return o;
  }
  function openFocus(id) {
    const el = document.getElementById('ls-' + id); if (!el) return;
    const o = overlay(), ph = document.createElement('div');
    ph.className = 'ls-ph'; ph.style.height = el.offsetHeight + 'px'; el.replaceWith(ph);
    o.querySelector('.lsf-stage').appendChild(el); FOCUS = { id, ph };
    document.body.classList.add('ls-focusing'); requestAnimationFrame(() => o.classList.add('on'));
  }
  function closeFocus() {
    const o = document.getElementById('lsFocus'); if (!o || !FOCUS) return;
    const { id, ph } = FOCUS; FOCUS = null; o.classList.remove('on'); document.body.classList.remove('ls-focusing');
    setTimeout(() => { const el = document.querySelector('#lsFocus #ls-' + CSS.escape(id)); if (el && ph.isConnected) ph.replaceWith(el); else { if (el) el.remove(); if (ph.isConnected) ph.remove(); } }, 380);
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('.ls-card');
    if (!c || e.target.closest('button') || FOCUS) return;
    openFocus(c.id.slice(3));
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && FOCUS) closeFocus(); });
  // ---------------------------------------------------------- match timer: tap = start, hold 3 s = reset
  let HOLD = null, SKIP = false;
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.ls-timer'); if (!b) return;
    b.classList.add('holding');
    HOLD = { b, t: setTimeout(() => { const s = st(b.dataset.lst), m0 = AG.APP.matchById[b.dataset.lst]; delete s.tm; delete s.te; save(); if (m0 && ADM() && ctrlOf(m0) === myRole()) { push(b.dataset.lst); ADM().queue(b.dataset.lst, { Note: tagNote(m0, s) }); } SKIP = true; b.classList.remove('holding'); draw(b.dataset.lst); HOLD = null; }, 3000) };
  });
  const cancelHold = () => { if (HOLD) { clearTimeout(HOLD.t); HOLD.b.classList.remove('holding'); HOLD = null; } };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => document.addEventListener(ev, e => { if (HOLD && (ev !== 'pointerleave' || e.target === HOLD.b)) cancelHold(); }, true));
  document.addEventListener('click', e => {
    const b = e.target.closest('.ls-timer'); if (!b) return;
    if (SKIP) { SKIP = false; return; }
    const id = b.dataset.lst, s = st(id); if (s.tm) return;
    if (!canEdit(id)) return;                 // starting the clock claims the match like a first point
    s.tm = Date.now(); save(); push(id); ADM() && ADM().queue(id, { Note: tagNote(AG.APP.matchById[id], s) }); draw(id);
  });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.ls-timer')) e.preventDefault(); });

  // no double-tap zoom on the scoreboard
  document.addEventListener('dblclick', e => { if (e.target.closest('.ls-card')) e.preventDefault(); });

  // admin: tapping a SQ / SF / F card in Schedule or Draw opens its scoreboard; other matches keep the score form
  function openLive(id) {
    const m = AG.APP.matchById[id]; if (!m) return;
    if (FOCUS) closeFocus();
    let el = document.getElementById('ls-' + id);
    if (!el) { let h = document.getElementById('lsHold'); if (!h) { h = document.createElement('div'); h.id = 'lsHold'; h.style.display = 'none'; document.body.appendChild(h); } h.insertAdjacentHTML('beforeend', card(m)); }
    setTimeout(() => { openFocus(id); align(); }, FOCUS ? 400 : 0);
  }
  // the score form (Schedule / Draw) gets a second mode below it: point-by-point scoreboard
  // classic Score form on a match scored on the live board: the live board has priority
  AG.liveCtrl = id => { const m = AG.APP.matchById[id]; return m ? ctrlOf(m) : ''; };
  AG.liveAdopt = (id, fields) => {            // classic form saved by the controlling device: the board continues from these numbers
    const m = AG.APP.matchById[id]; if (!m || !ALL[id]) return;
    const s = st(id), sh = fromSheet(Object.assign({}, m, { row: Object.assign({}, m.row, fields) }));
    s.hist.push(clone(s)); Object.assign(s, { g: sh.g, p: sh.p, tb: sh.tb });
    s.pushed = fieldsOf(m, s); save(); draw(id);
  };
  AG.livePreview = (m, body) => {
    if (!ROUNDS.includes(m.round)) return;
    const sec = document.createElement('div'); sec.className = 'mdx-live';
    sec.innerHTML = `<div class="mdx-live-head"><span>Point by point</span><button type="button" class="adm-btn primary" data-lopen="${esc(m.id)}">Open scoreboard</button></div>
      <div class="mdx-live-prev" data-lopen="${esc(m.id)}" title="Open the scoreboard">${card(m).replace('id="ls-', 'data-prev="')}</div>`;
    body.querySelector('.mdx').appendChild(sec);
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lopen]'); if (!b) return;
    AG.closePanel && AG.closePanel('matchDrawer'); setTimeout(() => openLive(b.dataset.lopen), 300);
  });
  document.addEventListener('click', e => {
    const f = e.target.closest('[data-lform]'); if (!f) return;
    const m = AG.APP.matchById[f.dataset.lform]; if (!m || !ADM()) return;
    closeFocus(); setTimeout(() => ADM().openForm(m), 400);
  });

  const prevRefresh = AG.afterRefresh, prevInit = AG.afterInit;
  AG.afterRefresh = () => { if (prevRefresh) prevRefresh(); if (busyLive()) { WAIT = true; return; } render(); };
  AG.afterInit = () => { if (prevInit) prevInit(); render(); };
  document.addEventListener('click', e => { if (e.target.closest('#levelFilter .pill-btn, #categoryFilter .pill-btn, .tab-btn[data-tab="live"]')) setTimeout(render, 0); });
})();
