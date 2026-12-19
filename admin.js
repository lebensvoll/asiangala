/* =====================================================================
   ASIAN GALA (main) — score entry layer for admin.html (loaded after app.js).
   Online:  each save goes to the Google Sheet through the Apps Script web app
            (2_matches) and is logged in 4_score_log.
   Offline: saves stay on this device ("unsynced") and are pushed every 20 s
            once the connection works. CSV backup in Settings.
   The score form follows the match format: 1 set to 9 / best of 3 / 2 sets + match tie-break.
   ===================================================================== */
(function () {
  const AG = window.AG, U = AG.util, esc = U.esc;
  const LS = { settings: 'ag-main-admin-settings', edits: 'ag-main-admin-edits', log: 'ag-main-admin-log', names: 'ag-main-admin-names' };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Apps Script web app of the main tournament sheet (paste after deployment; not secret).
  const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyCQop-Uvc31ycgjwqqUSkyteSRxqX99kZ3rFH7ulQZv1gd52YNqSwhv8lfHWwn6GUryA/exec';
  let S = Object.assign({ key: '', device: '', autoCsv: false, ref: '' }, lsGet(LS.settings, {}));
  if (!S.ref && /oleg/i.test(S.device || '')) S.ref = 'Main referee';   // the organiser's devices
  // referee label: Main referee, or "Referee" + first letter of the device name
  const refName = () => S.ref === 'Main referee' ? 'Main referee' : (S.device ? 'Referee ' + S.device.trim()[0].toUpperCase() : '');
  S.scriptUrl = DEFAULT_SCRIPT_URL;
  let edits = lsGet(LS.edits, {});
  let log = lsGet(LS.log, []);
  let names = lsGet(LS.names, {});   // {teamId: {fields: {'Player 1','Player 2'}, ts, synced}}
  let conn = { state: 'warn', msg: DEFAULT_SCRIPT_URL ? 'Connecting…' : 'Not connected yet (no script link)' }, syncing = false;
  const online = () => !!(S.scriptUrl && S.key);
  const pendingNames = () => Object.keys(names).filter(id => !names[id].synced);
  const pending = () => Object.keys(edits).filter(id => !edits[id].synced).concat(pendingNames());
  const saveNames = () => lsSet(LS.names, names);
  const saveEdits = () => lsSet(LS.edits, edits);
  const stamp = ts => new Date(ts).toLocaleString('en-GB', { timeZone: AG.CONFIG.timeZone, hour12: false });

  // ------------------------------------------------------------ data hooks
  AG.loadRaw = async function () {
    if (S.scriptUrl) {
      const r = await fetch(S.scriptUrl + '?action=read&_=' + Date.now(), { cache: 'no-store' });
      const j = await r.json(); if (!j.ok) throw new Error(j.error || 'read failed');
      const raw = { __source: 'script' }; Object.keys(AG.TABS).forEach(k => { raw[k] = j.tabs[AG.TABS[k]] || []; });
      Object.keys(edits).forEach(id => { if (edits[id].synced) delete edits[id]; }); saveEdits();
      Object.keys(names).forEach(id => { if (names[id].synced) delete names[id]; }); saveNames();
      setConn('ok', 'Live · Google Sheet'); return raw;
    }
    if (AG.CONFIG.SHEET_ID) { const raw = await AG.loadRawFromGviz(); raw.__source = 'sheet'; return raw; }
    return null;
  };
  AG.getOverrides = () => { const o = {}; Object.keys(edits).forEach(id => { o[id] = edits[id].fields; }); return o; };
  AG.getTeamOverrides = () => { const o = {}; Object.keys(names).forEach(id => { o[id] = names[id].fields; }); return o; };
  AG.decorateCard = m => (edits[m.id] && !edits[m.id].synced ? 'has-pending' : '');
  AG.onMatchClick = openEditor;
  AG.afterInit = () => { renderBar(); flush(); setInterval(flush, 20000); if (!S.key && DEFAULT_SCRIPT_URL) openSettings(); };
  AG.afterRefresh = renderBar;

  // ------------------------------------------------------------ admin bar + sync
  function renderBar() {
    const el = document.getElementById('admBar'); if (!el) return; const p = pending().length;
    const dot = p ? 'warn' : conn.state;
    el.innerHTML = `<b>ADMIN</b><span class="adm-state"><span class="adm-dot ${dot}"></span>${esc((p ? p + ' unsynced · ' : '') + (S.key || !DEFAULT_SCRIPT_URL ? conn.msg : 'Enter the password in Settings'))}</span>${S.device ? `<span>· ${esc(S.device)}</span>` : ''}${refName() ? `<span class="adm-ref">· ${esc(refName())}</span>` : ''}<span class="spacer"></span>
      <button class="adm-btn" type="button" id="admNames">Players</button><button class="adm-btn" type="button" id="admLogs">Logs</button><button class="adm-btn" type="button" id="admSync">Sync now</button><button class="adm-btn" type="button" id="admSet">Settings &amp; backup</button>`;
    el.querySelector('#admSync').onclick = () => flush(true);
    el.querySelector('#admSet').onclick = openSettings;
    el.querySelector('#admNames').onclick = openNames;
    el.querySelector('#admLogs').onclick = openLogs;
  }
  function setConn(state, msg) { conn = { state, msg }; renderBar(); }
  function toast(msg, err) { const t = document.getElementById('toast'); t.textContent = msg; t.className = 'adm-toast show' + (err ? ' err' : ''); clearTimeout(toast._t); toast._t = setTimeout(() => { t.className = 'adm-toast'; }, 2600); }
  async function post(body) {
    const r = await fetch(S.scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || 'write failed'); return j;
  }
  async function flush(manual) {
    if (syncing) return; const ids = pending();
    if (!ids.length) { if (manual) { toast('Nothing to sync · refreshing'); AG.refresh(); } renderBar(); return; }
    if (!online()) { if (manual) toast(S.scriptUrl ? 'Enter the password in Settings' : 'No script link yet: saved on this device', true); renderBar(); return; }
    syncing = true; setConn('warn', 'Syncing ' + ids.length + '…'); let ok = 0, liveDone = false;
    const nids = pendingNames();
    if (nids.length) {
      try { await post({ action: 'teams', key: S.key, teams: nids.map(id => Object.assign({ id }, names[id].fields)), source: S.device || 'admin.html' });
        nids.forEach(id => { names[id].synced = true; names[id].syncedAt = Date.now(); }); ok += nids.length; saveNames();
      } catch (e) { syncing = false; setConn('err', String(e.message || e)); AG.rebuild(); if (manual) toast('Names not synced: ' + (e.message || e), true); return; }
    }
    for (const id of ids.filter(i => !names[i])) {
      const sent = edits[id], fields = Object.assign({}, sent.fields);
      try { await post({ action: 'update', key: S.key, matchId: id, fields, source: S.device || 'admin.html' });
        ok++;
        if (edits[id] !== sent) {                 // more taps arrived while this write was in flight: keep what is still unsent
          const cur = edits[id]; Object.keys(fields).forEach(k => { if (String(cur.fields[k]) === String(fields[k])) delete cur.fields[k]; });
          if (!Object.keys(cur.fields).length) { delete edits[id]; if (cur.live) liveDone = true; }
        } else {
          sent.synced = true; sent.syncedAt = Date.now();
          if (sent.live) { delete edits[id]; liveDone = true; }   // live-score writes: the sheet is the truth again once they are in
        }
        saveEdits();
      } catch (e) { syncing = false; setConn('err', String(e.message || e)); AG.rebuild(); if (manual) toast('Not synced: ' + (e.message || e), true); return; }
    }
    syncing = false; setConn('ok', 'Synced ' + ok + ' · Live'); if (manual) toast('Synced ' + ok);
    if (pending().length) { AG.rebuild(); setTimeout(flush, 300); } else if (liveDone) AG.refresh(); else AG.rebuild();
  }
  // ------------------------------------------------------------ used by live.js (Live score → sheet)
  AG.admin = {
    role: refName,
    device: () => S.device || '',
    toast,
    openForm: m => openEditor(m),
    queue(id, fields) {
      const m = AG.APP.matchById[id]; if (!m) return;
      const prev = edits[id] && !edits[id].synced ? edits[id] : null;
      edits[id] = { fields: Object.assign({}, prev ? prev.fields : {}, fields), ts: Date.now(), synced: false, live: prev ? !!prev.live : true }; saveEdits();
      const nm = k => { const sd = k === 1 ? m.side1 : m.side2; return sd.team ? sd.team.name : sd.label; };
      log.unshift({ ts: Date.now(), id, match: `${id} ${nm(1)} v ${nm(2)} · live`, fields, device: (S.device || '') + (refName() ? ' · ' + refName() : '') }); log = log.slice(0, 500); lsSet(LS.log, log);
      AG.rebuild(); renderBar(); flush();
    }
  };

  // ------------------------------------------------------------ score editor
  const SCORE = ['S1 T1', 'S1 T2', 'S2 T1', 'S2 T2', 'S3 T1', 'S3 T2', 'TB T1', 'TB T2', 'S1 TB T1', 'S1 TB T2', 'S2 TB T1', 'S2 TB T2', 'S3 TB T1', 'S3 TB T2'];
  function openEditor(m) {
    const fmt = m.fmt;
    const f = {}; SCORE.concat(['Status', 'Winner', 'Team 1 ID', 'Team 2 ID', 'Court', 'Note']).forEach(h => { f[h] = U.str(m.row[h]); });
    f.Date = m.date; f.Start = m.start;
    const st = f.Status === 'Walkover' ? 'Walkover' : (f.Status === 'In Progress' && !m.scored ? 'In Progress' : 'Auto');
    const teams = AG.APP.teams.filter(t => t.level === m.level && t.category === m.category);
    const courts = Array.from(new Set(['Court 1', 'Court 2', 'Court 3', 'Court 4', 'Court 5'].concat(AG.APP.matches.map(x => x.court)))).filter(Boolean).sort();
    const days = Array.from(new Set(AG.APP.matches.map(x => x.date))).sort();
    const name = k => { const s = k === 1 ? m.side1 : m.side2; return s.team ? s.team.name : s.label; };
    document.getElementById('mdMatchTitle').textContent = AG.stageLabel(m);
    document.getElementById('mdNum').textContent = m.id;
    const sp = document.getElementById('mdStatus'); sp.textContent = m.status; sp.className = 'status-pill ' + m.status.replace(/\s+/g, '');
    document.getElementById('mdTime').textContent = `${U.dayLabel(m.date)} · ${m.start} · ${m.court} · ${fmt.label}`;
    const max = h => h.startsWith('TB') || / TB /.test(h) || (fmt.tbPts && h.startsWith('S3')) ? 40 : fmt.games + 1;
    // set tie-break points: a box under each set, shown when the set is 7-6 / 6-7 (or already filled)
    const tbBox = i => `<div class="adm-set adm-settb" data-set="${i}"><div class="adm-set-title">Tie-break · points</div>
      <div class="adm-score-row"><span class="who" title="${esc(name(1))}">${esc(name(1))}</span>${stepper(`S${i} TB T1`)}</div>
      <div class="adm-score-row"><span class="who" title="${esc(name(2))}">${esc(name(2))}</span>${stepper(`S${i} TB T2`)}</div></div>`;
    const stepper = h => `<span class="adm-stepper" data-h="${h}"><button type="button" data-d="-1" aria-label="minus">−</button><input inputmode="numeric" value="${esc(f[h])}" aria-label="${h}"><button type="button" data-d="1" aria-label="plus">+</button></span>`;
    const setBox = (title, a, b, cls) => `<div class="adm-set ${cls || ''}"><div class="adm-set-title">${title}</div>
      <div class="adm-score-row"><span class="who" title="${esc(name(1))}">${esc(name(1))}</span>${stepper(a)}</div>
      <div class="adm-score-row"><span class="who" title="${esc(name(2))}">${esc(name(2))}</span>${stepper(b)}</div></div>`;
    let boxes;
    if (fmt.sets === 1) boxes = setBox(`Set · to ${fmt.games} (tie-break at ${fmt.games - 1}-${fmt.games - 1})`, 'S1 T1', 'S1 T2');
    const col = h => `<div class="mdx-col">${h}</div>`;
    if (fmt.sets === 1) boxes = col(boxes);
    else if (fmt.decider === 'mtb') boxes = col(setBox('Set 1 · to 6', 'S1 T1', 'S1 T2') + tbBox(1)) + col(setBox('Set 2 · to 6', 'S2 T1', 'S2 T2') + tbBox(2)) + col(setBox(`STB to ${fmt.tb} · at one set all`, 'TB T1', 'TB T2', 'adm-deciding'));
    else boxes = col(setBox('Set 1 · to 6', 'S1 T1', 'S1 T2') + tbBox(1)) + col(setBox('Set 2 · to 6', 'S2 T1', 'S2 T2') + tbBox(2)) + col(setBox('Set 3 · at one set all', 'S3 T1', 'S3 T2', 'adm-deciding') + tbBox(3));
    const teamSel = k => { const src = k === 1 ? m.src1 : m.src2, cur = f[`Team ${k} ID`];
      return `<div class="adm-field"><label>Team ${k}</label><select data-f="Team ${k} ID">${src ? `<option value="">Auto · ${esc(src)}</option>` : ''}${teams.map(t => `<option value="${esc(t.id)}"${cur === t.id ? ' selected' : ''}>${esc(t.pos)} · ${esc(t.name)}</option>`).join('')}</select></div>`; };
    const body = document.getElementById('mdBody');
    const IC = {
      auto: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>',
      court: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="9"/></svg>',
      wo: '<svg viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/></svg>' };
    const chip = (grp, v, label, icon, sub) => `<button type="button" class="mdx-chip" data-g="${grp}" data-v="${esc(v)}">${icon || ''}<span><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
    const lc = AG.liveCtrl ? AG.liveCtrl(m.id) : '', lcMine = !!lc && lc === refName();
    body.innerHTML = `<div class="adm-form mdx">
      <div class="mdx-score">
        <div class="mdx-sets">${boxes}</div>
        <div class="adm-preview" id="edMsg"></div>
        <div class="adm-actions mdx-actions"><button class="adm-btn primary" type="button" id="edSave">Save result</button><button class="adm-btn" type="button" id="edClear">Clear score</button><button class="adm-btn" type="button" id="edCancel">Cancel</button></div>
      </div>
      <div class="mdx-side">
        <div class="adm-field"><label>Status</label><div class="mdx-chips">
          ${chip('st', 'Auto', 'Auto', IC.auto, 'from the score')}${chip('st', 'In Progress', 'On court', IC.court, 'no score yet')}${chip('st', 'Walkover', 'Walkover', IC.wo, 'or retired')}
        </div><input type="hidden" id="edStatus"></div>
        <div class="adm-field mdx-win"><label>Winner · walkover / retired</label><div class="mdx-chips">
          ${chip('win', '1', name(1), '', 'Team 1')}${chip('win', '2', name(2), '', 'Team 2')}
        </div><input type="hidden" id="edWinner"></div>
        <div class="adm-field"><label>Court</label><div class="mdx-chips mdx-courts">${courts.map(c => chip('court', c, c.replace('Court ', ''), '', '')).join('')}</div><input type="hidden" data-f="Court" value="${esc(f.Court)}"></div>
        <div class="adm-row2">
          <div class="adm-field"><label>Day</label><select data-f="Date">${days.map(d => `<option value="${d}"${d === f.Date ? ' selected' : ''}>${U.dayLabel(d)}</option>`).join('')}</select></div>
          <div class="adm-field"><label>Start</label><input type="time" data-f="Start" value="${esc(f.Start)}" step="300"></div>
        </div>
        <div class="adm-row2">${teamSel(1)}${teamSel(2)}</div>
        <div class="adm-field"><label>Note</label><input type="text" data-f="Note" value="${esc(f.Note)}" maxlength="200"></div>
        ${edits[m.id] && !edits[m.id].synced ? '<div class="adm-hint" style="color:var(--walkover)">This match has an unsynced change on this device.</div>' : ''}
        ${lc ? `<div class="adm-hint" style="color:var(--walkover)">${lcMine ? 'You score this match on the live board. Saving here also moves the live board to these numbers.' : `Scored on the live board by ${esc(lc)}. The live board has priority: change the score there, or Take control first.`}</div>` : ''}
      </div>
    </div>`;
    if (AG.livePreview) AG.livePreview(m, body);   // SQ / SF / F: point-by-point scoreboard below the form
    const paint = () => { body.querySelectorAll('.mdx-chip').forEach(c => { const tgt = c.dataset.g === 'st' ? '#edStatus' : c.dataset.g === 'win' ? '#edWinner' : '[data-f="Court"]';
      c.classList.toggle('on', body.querySelector(tgt).value === c.dataset.v); });
      body.querySelector('.mdx-win').classList.toggle('mdx-dim', body.querySelector('#edStatus').value !== 'Walkover'); };
    body.querySelectorAll('.mdx-chip').forEach(c => c.addEventListener('click', () => { const g = c.dataset.g, tgt = body.querySelector(g === 'st' ? '#edStatus' : g === 'win' ? '#edWinner' : '[data-f="Court"]');
      tgt.value = g === 'win' && tgt.value === c.dataset.v ? '' : c.dataset.v; paint(); }));
    body.querySelector('#edStatus').value = st; body.querySelector('#edWinner').value = f.Winner === '1' || f.Winner === '2' ? f.Winner : ''; paint();
    const val = h => { const i = body.querySelector(`.adm-stepper[data-h="${h}"] input`); return i ? i.value.trim() : ''; };
    function check() {
      const t = { sets: [['S1 T1', 'S1 T2'], ['S2 T1', 'S2 T2'], ['S3 T1', 'S3 T2']].map(([a, b]) => ({ a: U.num(val(a)), b: U.num(val(b)) })), tb: { a: U.num(val('TB T1')), b: U.num(val('TB T2')) } };
      const r = AG.scoreResult(t, fmt);
      body.querySelectorAll('.adm-settb').forEach(bx => { const i = +bx.dataset.set, s = t.sets[i - 1], g = [s.a, s.b].sort().join('-'); bx.hidden = !(g === '6-7' || val(`S${i} TB T1`) !== '' || val(`S${i} TB T2`) !== ''); });
      const dec = body.querySelector('.adm-deciding');
      if (dec) { const used = fmt.decider === 'mtb' ? (t.tb.a != null || t.tb.b != null) : (t.sets[2].a != null || t.sets[2].b != null); dec.classList.toggle('adm-off', !(r.needTb || r.needS3) && !used); }
      const msg = body.querySelector('#edMsg'); msg.className = 'adm-preview' + (r.complete ? ' ok' : '');
      msg.textContent = r.complete ? `Complete → ▸ ${name(r.side)}` : r.any ? (r.needTb ? `One set all: enter the STB to ${fmt.tb}` : r.needS3 ? 'One set all: enter set 3' : 'Not complete yet → shows as On court') : 'No score yet';
      return r;
    }
    body.querySelectorAll('.adm-stepper').forEach(s => {
      const inp = s.querySelector('input'), mx = max(s.dataset.h);
      s.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { const v = (U.num(inp.value) ?? -1) + +b.dataset.d; inp.value = v < 0 ? '' : Math.min(v, mx); check(); }));
      inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 2); check(); });
    });
    check();
    if (lc && !lcMine) { body.querySelectorAll('.adm-stepper input, .adm-stepper button, #edClear, .mdx-chip[data-g="st"], .mdx-chip[data-g="win"]').forEach(el => { el.disabled = true; }); body.querySelector('.mdx-sets').style.opacity = '.45'; }
    body.querySelector('#edCancel').onclick = () => AG.closePanel('matchDrawer');
    body.querySelector('#edClear').onclick = () => { body.querySelectorAll('.adm-stepper input').forEach(i => { i.value = ''; }); body.querySelector('#edStatus').value = 'Auto'; body.querySelector('#edWinner').value = ''; paint(); check(); };
    body.querySelector('#edSave').onclick = () => {
      const r = check(), stv = body.querySelector('#edStatus').value, win = body.querySelector('#edWinner').value;
      if (stv === 'Walkover' && !win) { toast('Pick the winner for a walkover', true); return; }
      const nf = {}; SCORE.forEach(h => { nf[h] = val(h); });
      body.querySelectorAll('[data-f]').forEach(el => { nf[el.dataset.f] = el.value.trim(); });
      nf.Status = stv === 'Walkover' ? 'Walkover' : stv === 'In Progress' && !r.any ? 'In Progress' : r.complete ? 'Completed' : r.any ? 'In Progress' : 'Scheduled';
      nf.Winner = stv === 'Walkover' ? win : r.complete ? String(r.side) : (win || '');
      if (lc && !lcMine) SCORE.concat(['Status', 'Winner']).forEach(h => { delete nf[h]; });   // live board has priority: keep its score
      const changed = {}; Object.keys(nf).forEach(h => { const old = h === 'Date' ? m.date : h === 'Start' ? m.start : U.str(m.row[h]); if (String(nf[h]) !== String(old)) changed[h] = nf[h]; });
      if (!Object.keys(changed).length) { AG.closePanel('matchDrawer'); return; }
      const prev = edits[m.id] && !edits[m.id].synced ? edits[m.id].fields : {};
      edits[m.id] = { fields: Object.assign({}, prev, changed), ts: Date.now(), synced: false }; saveEdits();
      log.unshift({ ts: Date.now(), id: m.id, match: `${m.id} ${name(1)} v ${name(2)}`, fields: changed, device: S.device || '' }); log = log.slice(0, 500); lsSet(LS.log, log);
      if (lcMine && AG.liveAdopt && SCORE.some(h => h in changed)) AG.liveAdopt(m.id, changed);
      AG.closePanel('matchDrawer'); AG.rebuild(); renderBar(); toast(online() ? 'Saved · syncing…' : 'Saved on this device');
      if (S.autoCsv) downloadMatches(); flush();
    };
    AG.openPanel('matchDrawer');
  }

  // ------------------------------------------------------------ logs (sheet 4_score_log)
  let logRows = [], logQ = '', logWho = '', logView = 'log';
  async function openLogs() {
    const b = document.getElementById('logsBody');
    b.innerHTML = '<div class="adm-hint">Loading the log…</div>'; AG.openPanel('logsDrawer');
    try {
      const r = await fetch(AG.gvizUrl('4_score_log'), { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const rows = U.parseCSV(await r.text()); const head = (rows.shift() || []).map(U.str);
      const col = h => head.indexOf(h);
      logRows = rows.filter(x => x.some(c => U.str(c))).map(x => ({ t: U.str(x[col('Time (BKK)')]), id: U.str(x[col('Match ID')]), what: U.str(x[col('Match')]), now: U.str(x[col('Result now')]), before: U.str(x[col('Before')]), who: U.str(x[col('Who')]) })).reverse();
      renderLogs();
    } catch (e) { b.innerHTML = `<div class="adm-hint" style="color:var(--walkover)">Could not load the log: ${esc(e.message || e)}</div><div class="adm-actions"><button class="adm-btn" type="button" id="lgRetry">Try again</button></div>`; b.querySelector('#lgRetry').onclick = openLogs; }
  }
  function renderLogs() {
    const b = document.getElementById('logsBody');
    const whos = Array.from(new Set(logRows.map(r => r.who).filter(Boolean))).sort();
    const pend = pending();
    const tabs = `<div class="lg-tabs"><button type="button" data-lgv="log"${logView === 'log' ? ' class="on"' : ''}>Changes</button><button type="button" data-lgv="dev"${logView === 'dev' ? ' class="on"' : ''}>Devices</button></div>`;
    if (logView === 'dev') { b.innerHTML = `<div class="adm-form">${tabs}${devicesHtml()}</div>`; bindLogTabs(b); b.querySelector('#lgRef').onclick = openLogs; return; }
    b.innerHTML = `<div class="adm-form">${tabs}
      <div class="lg-tools"><input type="text" id="lgQ" class="lg-q" placeholder="Search: match, player, M01, W12…" value="${esc(logQ)}" autocomplete="off">
        <select id="lgWho" class="lg-who"><option value="">Everyone</option>${whos.map(w => `<option${w === logWho ? ' selected' : ''}>${esc(w)}</option>`).join('')}</select>
        <button class="adm-btn" type="button" id="lgRef">Refresh</button></div>
      ${pend.length ? `<div class="adm-hint" style="color:#ffb366">${pend.length} change(s) on this device are not in the log yet (unsynced): ${esc(pend.join(', '))}</div>` : ''}
      <div class="adm-hint" id="lgCount"></div>
      <div class="lg-list" id="lgList"></div>
    </div>`;
    const draw = () => {
      const q = logQ.toLowerCase();
      const list = logRows.filter(r => (!logWho || r.who === logWho) && (!q || [r.t, r.id, r.what, r.now, r.before, r.who].join(' ').toLowerCase().includes(q)));
      b.querySelector('#lgCount').textContent = `${list.length} of ${logRows.length} entries · newest first · Google Sheet 4_score_log`;
      b.querySelector('#lgList').innerHTML = list.slice(0, 300).map(r => `<div class="lg-item${r.what === 'Player names' ? ' nm' : ''}">
        <div class="lg-top"><span class="lg-time">${esc(r.t)}</span><span class="lg-id">${esc(r.id)}</span><span class="lg-who-tag">${esc(r.who || '—')}</span></div>
        <div class="lg-what">${esc(r.what)}</div>
        <div class="lg-now">→ ${esc(r.now)}</div>${r.before ? `<div class="lg-before">was: ${esc(r.before)}</div>` : ''}</div>`).join('') || '<div class="adm-hint">Nothing found</div>';
    };
    b.querySelector('#lgQ').addEventListener('input', e => { logQ = e.target.value; draw(); });
    b.querySelector('#lgWho').onchange = e => { logWho = e.target.value; draw(); };
    b.querySelector('#lgRef').onclick = openLogs;
    bindLogTabs(b);
    draw();
  }
  function bindLogTabs(b) { b.querySelectorAll('[data-lgv]').forEach(x => x.onclick = () => { logView = x.dataset.lgv; renderLogs(); }); }
  // Devices: built from the log's Who column (each device writes its name with every change); no separate login records exist
  function devicesHtml() {
    const parse = t => { const m = String(t).match(/(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], m[4] - 7, +m[5], +(m[6] || 0)) : 0; };
    const by = {};
    logRows.forEach(r => { const w = r.who || '—', ts = parse(r.t); const d = by[w] || (by[w] = { who: w, n: 0, last: 0, lastT: '', first: Infinity, firstT: '', lastWhat: '' });
      d.n++; if (ts > d.last) { d.last = ts; d.lastT = r.t; d.lastWhat = [r.id, r.what].filter(Boolean).join(' · '); } if (ts && ts < d.first) { d.first = ts; d.firstT = r.t; } });
    const me = (AG.admin && typeof AG.admin.device === 'function' ? AG.admin.device() : '') || '', now = Date.now();
    const ago = ms => ms < 6e4 ? 'just now' : ms < 36e5 ? Math.round(ms / 6e4) + ' min ago' : ms < 864e5 ? Math.round(ms / 36e5) + ' h ago' : Math.round(ms / 864e5) + ' d ago';
    const live = {}; AG.APP.matches.forEach(m => { const c = String(m.row && m.row.Note || '').match(/\[LIVE:\s*([^\]]+)\]/); if (c && m.status === 'In Progress') (live[c[1].trim()] = live[c[1].trim()] || []).push(m.id); });
    const list = Object.values(by).sort((a, z) => z.last - a.last);
    return `<div class="lg-tools"><span class="adm-hint" style="flex:1">${list.length} devices · from the change log (Google Sheet 4_score_log)</span><button class="adm-btn" type="button" id="lgRef">Refresh</button></div>
      ${me ? `<div class="adm-hint">This device: <b>${esc(me)}</b></div>` : ''}
      ${Object.keys(live).length ? `<div class="adm-hint">Scoring live now: ${Object.keys(live).map(k => `<b>${esc(k)}</b> (${esc(live[k].join(', '))})`).join(' · ')}</div>` : ''}
      <div class="lg-list">${list.map(d => { const age = d.last ? now - d.last : Infinity, st = age < 9e5 ? 'on' : age < 864e5 ? 'today' : 'off';
        return `<div class="lg-item lg-dev ${st}"><div class="lg-top"><span class="lg-dot"></span><b class="lg-dev-name">${esc(d.who)}</b>${d.who === me ? '<span class="lg-who-tag">this device</span>' : ''}<span class="lg-time" style="margin-left:auto">${d.last ? ago(age) : '—'}</span></div>
          <div class="lg-dev-meta">Last change ${esc(d.lastT || '—')}${d.lastWhat ? ' · ' + esc(d.lastWhat) : ''}<br>First seen ${esc(d.firstT || '—')} · ${d.n} change${d.n === 1 ? '' : 's'}</div></div>`; }).join('')}</div>
      <div class="adm-hint">Green: active in the last 15 min · gold: today. Devices that only watch and never save a change are not recorded.</div>`;
  }

  // ------------------------------------------------------------ settings & backup
  // ------------------------------------------------------------ player names
  const GROUPS = [['Amateur', 'Men'], ['Amateur', 'Women'], ['Advanced', 'Men'], ['Advanced', 'Women'], ['Pro', 'Men'], ['Pro', 'Women']];
  const clean = v => v.replace(/\s+/g, ' ').trim();
  function openNames() {
    const b = document.getElementById('namesBody');
    const posKey = t => { const m = String(t.pos).match(/^([A-Z]*)(\d+)$/i); return m ? [m[1], +m[2]] : [t.pos, 0]; };
    const sortPos = (a, z) => { const x = posKey(a), y = posKey(z); return x[0] === y[0] ? x[1] - y[1] : (x[0] < y[0] ? -1 : 1); };
    const row = t => { const pend = names[t.id] && !names[t.id].synced;
      return `<tr data-id="${esc(t.id)}"${pend ? ' class="pend"' : ''}><td class="nm-no">${esc(t.pos)}</td>
        <td><input type="text" data-p="Player 1" value="${esc(t.p1)}" data-old="${esc(t.p1)}" maxlength="60" autocomplete="off" placeholder="—"></td>
        <td><input type="text" data-p="Player 2" value="${esc(t.p2)}" data-old="${esc(t.p2)}" maxlength="60" autocomplete="off" placeholder="—"></td></tr>`; };
    b.innerHTML = `<div class="adm-form">
      <div class="adm-hint">Type or change a name and press Save. It changes at once in the schedule, draw, teams and results (Google Sheet 1_teams). Pairs, draw positions and results stay as they are. An empty pair shows as «Pair M1».</div>
      <input type="text" class="nm-q" id="nmQ" placeholder="Search a name or position (M5, W12)…" autocomplete="off">
      ${GROUPS.map(([lv, c]) => { const ts = AG.APP.teams.filter(t => t.level === lv && t.category === c).sort(sortPos); if (!ts.length) return '';
        const named = ts.filter(t => t.p1 || t.p2).length;
        return `<div class="adm-set nm-cat ${c}"><div class="adm-set-title">${lv} · ${c} · ${named} of ${ts.length} named</div>
          <table class="nm-table"><thead><tr><th>Pos</th><th>Player 1</th><th>Player 2</th></tr></thead><tbody>${ts.map(row).join('')}</tbody></table></div>`; }).join('')}
      <div class="adm-preview" id="nmMsg"></div>
      <div class="adm-actions nm-actions"><button class="adm-btn primary" type="button" id="nmSave">Save names</button><button class="adm-btn" type="button" id="nmCancel">Cancel</button></div>
    </div>`;
    const msg = b.querySelector('#nmMsg');
    const changedRows = () => Array.from(b.querySelectorAll('tr[data-id]')).filter(tr => Array.from(tr.querySelectorAll('input')).some(i => clean(i.value) !== i.dataset.old));
    const upd = () => { b.querySelectorAll('input[data-p]').forEach(i => i.classList.toggle('nm-ch', clean(i.value) !== i.dataset.old)); const n = changedRows().length; msg.className = 'adm-preview'; msg.textContent = n ? n + ' pair(s) changed · not saved yet' : ''; };
    b.querySelectorAll('input[data-p]').forEach(i => i.addEventListener('input', upd));
    b.querySelector('#nmQ').addEventListener('input', e => { const q = clean(e.target.value).toLowerCase();
      b.querySelectorAll('tr[data-id]').forEach(tr => { const t = AG.APP.teamById[tr.dataset.id]; const txt = [t.pos, t.id].concat(Array.from(tr.querySelectorAll('input')).map(i => i.value)).join(' ').toLowerCase(); tr.hidden = !!q && !txt.includes(q); });
      b.querySelectorAll('.nm-cat').forEach(g => { g.hidden = !!q && !g.querySelector('tr[data-id]:not([hidden])'); }); });
    b.querySelector('#nmCancel').onclick = () => AG.closePanel('namesDrawer');
    b.querySelector('#nmSave').onclick = () => {
      const rows = changedRows(); if (!rows.length) { AG.closePanel('namesDrawer'); return; }
      rows.forEach(tr => {
        const id = tr.dataset.id, f = {};
        tr.querySelectorAll('input[data-p]').forEach(i => { f[i.dataset.p] = clean(i.value); });
        if (!f['Player 1'] && f['Player 2']) { f['Player 1'] = f['Player 2']; f['Player 2'] = ''; }
        names[id] = { fields: f, ts: Date.now(), synced: false };
        log.unshift({ ts: Date.now(), id, match: 'Player names', fields: f, device: S.device || '' });
      });
      log = log.slice(0, 500); lsSet(LS.log, log); saveNames();
      AG.closePanel('namesDrawer'); AG.rebuild(); renderBar(); toast(online() ? 'Names saved · syncing…' : 'Names saved on this device'); flush();
    };
    AG.openPanel('namesDrawer');
  }

  function openSettings() {
    const b = document.getElementById('setBody');
    b.innerHTML = `<div class="adm-form">
      <div class="adm-field"><label>Referee password</label><input type="password" id="sKey" value="${esc(S.key)}" autocomplete="off"></div>
      <div class="adm-field"><label>Your name / device (shows in the log)</label><input type="text" id="sDev" value="${esc(S.device)}" maxlength="40"></div>
      <label class="adm-hint"><input type="checkbox" id="sRef"${S.ref === 'Main referee' ? ' checked' : ''}> Main referee (organiser's devices). Otherwise this device scores as “Referee” + the first letter of its name.</label>
      <label class="adm-hint"><input type="checkbox" id="sCsv"${S.autoCsv ? ' checked' : ''}> Download a CSV backup after every save</label>
      <div class="adm-actions"><button class="adm-btn primary" type="button" id="sSave">Save</button><button class="adm-btn" type="button" id="sTest">Test connection</button></div>
      <div class="adm-preview" id="sMsg"></div>
      <div class="adm-set-title">Backup</div>
      <div class="adm-actions"><button class="adm-btn" type="button" id="sDlM">Matches (CSV)</button><button class="adm-btn" type="button" id="sDlL">This device's log (CSV)</button></div>
      <div class="adm-hint">${pending().length} unsynced change(s) on this device.</div>
      <div class="adm-log"><table>${log.slice(0, 40).map(e => `<tr><td>${esc(stamp(e.ts))}</td><td>${esc(e.id)}</td><td>${esc(Object.entries(e.fields).map(([k, v]) => k + '=' + v).join(', '))}</td></tr>`).join('') || '<tr><td>No changes yet</td></tr>'}</table></div>
    </div>`;
    const keep = () => { S.key = b.querySelector('#sKey').value; S.device = b.querySelector('#sDev').value.trim(); S.autoCsv = b.querySelector('#sCsv').checked; S.ref = b.querySelector('#sRef').checked ? 'Main referee' : ''; lsSet(LS.settings, { key: S.key, device: S.device, autoCsv: S.autoCsv, ref: S.ref }); };
    b.querySelector('#sSave').onclick = () => { keep(); toast('Settings saved'); renderBar(); AG.closePanel('setDrawer'); AG.refresh(); flush(); };
    b.querySelector('#sTest').onclick = async () => {
      keep(); const msg = b.querySelector('#sMsg'); msg.className = 'adm-preview'; msg.textContent = 'Testing…';
      try {
        if (!S.scriptUrl) throw new Error('No script link in admin.js yet');
        const j = await (await fetch(S.scriptUrl + '?action=ping&_=' + Date.now())).json(); if (!j.ok) throw new Error(j.error);
        await post({ action: 'ping', key: S.key });
        msg.className = 'adm-preview ok'; msg.textContent = '✓ Sheet reachable: ' + j.name + '   ✓ Password accepted';
      } catch (e) { msg.className = 'adm-preview'; msg.style.color = 'var(--walkover)'; msg.textContent = '✗ ' + (e.message || e); }
    };
    b.querySelector('#sDlM').onclick = downloadMatches;
    b.querySelector('#sDlL').onclick = () => download('ag-main-device-log', [['Time', 'Match ID', 'Match', 'Change', 'Device']].concat(log.map(e => [stamp(e.ts), e.id, e.match, Object.entries(e.fields).map(([k, v]) => k + '=' + v).join('; '), e.device])));
    AG.openPanel('setDrawer');
  }
  function download(name, rows) {
    const cell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const blob = new Blob(['﻿' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `${name}-${new Date().toLocaleString('sv-SE', { timeZone: AG.CONFIG.timeZone }).replace(/[: ]/g, '-').slice(0, 16)}.csv`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function downloadMatches() {
    const H = ['Match ID', 'Level', 'Category', 'Round', 'Date', 'Start', 'Court', 'Team 1', 'Team 2'].concat(SCORE, ['Status', 'Winner', 'Note']);
    download('ag-main-matches', [H].concat(AG.APP.matches.map(m => [m.id, m.level, m.category, m.round, m.date, m.start, m.court, m.side1.label, m.side2.label].concat(SCORE.map(h => U.str(m.row[h])), [m.status, m.winnerSide || '', m.note]))));
  }
})();
