/* Daily Notes – progress: Today "Update progress" + "Log money" cards, the Money-tab money log, and the read-only Goals tab
   (computed from habits, Health, WD1, the MPAT auto-feed, the VA client hunt and finance). No personal data
   lives in this file: every number comes from the decrypted notes, the encrypted overlay (Outbox edits) or the habit tracker.
   Entry happens only on Today / Money; the Goals tab renders no inputs, buttons or selects. */
(function () {
  'use strict';
  const C = window.EditsCore;
  const TZ = 'Asia/Manila';
  const D = () => window.DN, F = () => (window.Features && window.Features.ready() ? window.Features : null);
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const weekStart = (iso) => addDays(iso, -((new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const isoOf = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s == null ? '' : String(s)); return m ? m[0] : null; };
  const fmtD = (iso, o) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }, o || {}));
  const today = () => D().todayISO();
  const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : null);
  const toast = (m) => { const f = window.Features; if (f && f.toast) f.toast(m); };
  const TX_WORD = { expense: 'Expense', bill: 'Paid bill', sent: 'Sent money', received: 'Received' };
  const TX_ICO = { expense: '🛒', bill: '💳', sent: '📤', received: '📥' };

  /* ---------- shared bits ---------- */
  function bar(p, label, cls) {
    const { h } = D();
    return h('div', { class: `bar${p == null ? ' unknown' : ''}${cls ? ' ' + cls : ''}`, role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': p ?? 0 }, h('span', { style: { width: (p ?? 0) + '%' } }));
  }
  const tile = (v, l, cls) => D().h('div', { class: `m-stat ${cls || ''}` }, D().h('span', { class: 'm-stat-v' }, v), D().h('span', { class: 'm-stat-l' }, l));
  let closeSheet = null;
  function sheet(title, body, id) {
    const { h } = D();
    if (closeSheet) closeSheet();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const panel = h('div', { class: 'sheet pg-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, id: id || null },
      h('div', { class: 'pg-sheet-h' }, h('strong', null, title), h('button', { type: 'button', class: 'icon', 'aria-label': 'Close', onclick: () => close() }, '✕')), body);
    const bg = h('div', { class: 'sheet-bg pg-sheet-bg', onclick: (e) => { if (e.target === bg) close(); } }, panel);
    function close() { bg.remove(); document.removeEventListener('keydown', onKey); if (closeSheet === close) closeSheet = null; }
    document.addEventListener('keydown', onKey);
    document.body.append(bg); closeSheet = close;
    setTimeout(() => { const f = panel.querySelector('input,select,button:not(.icon)'); if (f) f.focus({ preventScroll: true }); }, 0);
    return close;
  }
  function seg(options, cur, onPick, label, idp) {
    const { h } = D();
    const box = h('div', { class: 'seg pg-seg', role: 'radiogroup', 'aria-label': label });
    options.forEach(([v, l]) => box.append(h('button', { type: 'button', role: 'radio', 'data-v': v, id: idp ? `${idp}-${String(v).toLowerCase().replace(/[^a-z]+/g, '')}` : null, 'aria-checked': String(v === cur), class: v === cur ? 'on' : '',
      onclick: (e) => { box.querySelectorAll('button').forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); onPick(v); } }, l)));
    return box;
  }
  const field = (label, el, cls) => D().h('label', { class: 'pg-f' + (cls ? ' ' + cls : '') }, D().h('span', null, label), el);

  /* ---------- data access (merged notes) ---------- */
  const fin = (d) => (isObj(d.finance) ? d.finance : {});
  const vaOf = (d) => (isObj(d.va) ? d.va : {});
  function txList(d) {
    return D().objs(d.transactions, 'date').map((it) => ({ it, v: C.txVal(it) })).filter((x) => x.v).sort((a, b) => b.v.date.localeCompare(a.v.date) || String(b.it.id || '').localeCompare(String(a.it.id || '')));
  }
  const isOut = (t) => t !== 'received';
  function flows(list) {
    const o = { in: 0, out: 0, cats: {}, accts: {} };
    list.forEach(({ v }) => {
      const a = (o.accts[v.account] = o.accts[v.account] || { in: 0, out: 0 });
      if (isOut(v.type)) { o.out += v.amount; a.out += v.amount; o.cats[v.category] = (o.cats[v.category] || 0) + v.amount; } else { o.in += v.amount; a.in += v.amount; }
    });
    o.net = o.in - o.out;
    return o;
  }
  function vaDaily(d) {
    const m = {};
    D().objs(vaOf(d).daily, 'date').forEach((x) => { const iso = isoOf(x.date); if (!iso) return; const s = D().num(x.sent), r = D().num(x.replies); m[iso] = { sent: Math.max(0, Math.round(s || 0)), replies: Math.max(0, Math.round(r || 0)), local: !!x._local }; });
    return m;
  }
  const leadsOf = (d) => D().objs(vaOf(d).leads, 'name').map((it) => ({ it, v: C.leadVal(it) })).filter((x) => x.v);
  const WD1 = { years: ['⏳', 'Time in service', 'yrs'], live: ['🛰️', 'Live intercepts', ''], sim: ['🖥️', 'Sim intercepts', ''], hours: ['⏱️', 'Hours', 'h'] };
  function wd1Rows(d) {
    const w = isObj(d.wd1) ? d.wd1 : null;
    if (!w) return [];
    const order = Object.keys(WD1);
    return Object.keys(w).filter((k) => isObj(w[k]) && /^[a-z][a-z0-9_]{0,19}$/.test(k)).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)).map((k) => {
      const [ico, label, unit] = WD1[k] || ['📌', k.replace(/_/g, ' '), ''];
      const req = D().num(w[k].req ?? w[k].required), cur = w[k].src === 'auto' ? D().num(w[k].cur) : null; // WD1 values come from the board feed only (src 'auto'); a typed notes.json cur is never shown
      return { k, ico, label, unit, req, cur, auto: w[k].src === 'auto', missing: w[k].src === 'auto-missing', pct: req && cur != null ? pct(cur, req) : null };
    });
  }
  const habits = () => (window.Habits && window.Habits.summary ? window.Habits.summary() : []);
  const habitBy = (hs, seed, re) => hs.find((x) => x.seed === seed) || hs.find((x) => re.test(x.name)) || null;
  function savingsOf(d) {
    const f = fin(d), n = D().num;
    const cur = n(f.savingsTotal) ?? n(f.netWorth) ?? n(f.net_worth);
    const g = isObj(f.savingsGoal) ? f.savingsGoal : null;
    const target = g ? n(g.target) : null, due = g ? isoOf(g.target_date) : null;
    return { cur, src: n(f.savingsTotal) != null ? 'savings total' : cur != null ? 'net worth' : null, asOf: isoOf(f.savingsAsOf), local: !!f._local, goal: g, target, due, title: g ? D().pick(g, 'title') : '' };
  }
  function monthsLeft(due, t) {
    const [y1, m1, d1] = t.split('-').map(Number), [y2, m2, d2] = due.split('-').map(Number);
    return (y2 - y1) * 12 + (m2 - m1) + (d2 - d1) / 30;
  }
  // Pace for a savings goal: remaining / months to the deadline (at least 1 month).
  function savingsMath(cur, target, due, t) {
    if (target == null || !(target > 0)) return null;
    const ml = due ? monthsLeft(due, t) : null;
    if (cur == null) return { target, ml };
    const remaining = Math.max(0, target - cur);
    return { target, ml, cur, remaining, pct: pct(cur, target), pace: ml != null && ml > 0 ? remaining / Math.max(1, ml) : null, past: ml != null && ml <= 0 };
  }

  /* ================= Today: Update progress ================= */
  function counter(label, val, onSet, idp) {
    const { h } = D();
    return h('div', { class: 'pg-ctr' }, h('span', { class: 'pg-ctr-l' }, label),
      h('div', { class: 'pg-ctr-b' },
        h('button', { type: 'button', class: 'st-btn', id: idp + '-minus', 'aria-label': 'Less: ' + label, disabled: val <= 0 || null, onclick: () => onSet(Math.max(0, val - 1)) }, '−'),
        h('span', { class: 'pg-ctr-v', id: idp + '-val', 'aria-live': 'polite' }, String(val)),
        h('button', { type: 'button', class: 'st-btn', id: idp + '-plus', 'aria-label': 'More: ' + label, onclick: () => onSet(val + 1) }, '+')));
  }
  function leadForm(it, close) {
    const { h, pick } = D();
    const v0 = it ? C.leadVal(it) || {} : {};
    const name = h('input', { type: 'text', id: 'ld-name', maxlength: '80', value: v0.name || '', placeholder: 'Client / company', autocomplete: 'off' });
    const role = h('input', { type: 'text', id: 'ld-role', maxlength: '80', value: v0.role || '', placeholder: 'e.g. Executive assistant', autocomplete: 'off' });
    const st = h('select', { id: 'ld-status' }, C.LEAD_STATUS.map((s) => h('option', { value: s, selected: s === (v0.status || 'Interested') || null }, s)));
    const note = h('input', { type: 'text', id: 'ld-note', maxlength: '300', value: v0.note || '', placeholder: 'Optional', autocomplete: 'off' });
    const err = h('p', { class: 'lk-err', role: 'alert' });
    return h('form', { class: 'pg-form', id: 'ld-form', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const f = F(); if (!f) return;
      if (C.longDigits(note.value)) { err.textContent = 'Notes can’t contain long numbers (account / ID numbers).'; return; }
      const v = C.leadVal({ name: name.value.trim(), role: role.value.trim(), status: st.value, note: note.value.trim() });
      if (!v) { err.textContent = 'Give the lead a client / company name.'; return; }
      if (it) f.recSet('va.leads', it, v, pick(it, 'name')); else f.recAdd('va.leads', v, v.name);
      if (close) close();
      toast(it ? '✎ Lead updated – syncing via the Outbox' : '🤝 Lead added – syncing via the Outbox');
    } }, h('div', { class: 'pg-grid2' }, field('Client / company', name), field('Role / service', role), field('Status', st), field('Note', note)), err,
      h('div', { class: 'row-btns' }, h('button', { type: 'submit', class: 'qc-add', id: 'ld-save' }, it ? 'Save lead' : 'Add lead'), close ? h('button', { type: 'button', class: 'tiny ghost', onclick: close }, 'Cancel') : null));
  }
  function progressPane(d) {
    const { h, num, fmtNum, peso } = D();
    const f = F(), t = today();
    if (!f) return null;
    const sec = (ico, title, kids, cls) => h('section', { class: 'pg-sec' + (cls ? ' ' + cls : '') }, h('h3', { class: 'pg-h' }, ico + ' ' + title), kids);
    // leads
    const leads = leadsOf(d), active = leads.filter((x) => x.v.status !== 'Lost');
    const leadSec = sec('🤝', 'Significant leads', [
      active.length ? h('ul', { class: 'pg-leads' }, active.map((x) => h('li', { class: 'pg-lead' + (['Interview', 'Offer'].includes(x.v.status) ? ' hot' : '') },
        h('span', { class: 'pg-lead-t' }, h('strong', null, x.v.name), x.v.role ? h('span', { class: 'muted small' }, ' · ' + x.v.role) : null, D().h('span', null, ' '), window.Features.localChip(x.it)),
        h('select', { class: 'st-sel', 'aria-label': 'Lead status: ' + x.v.name, onchange: (e) => { f.recSet('va.leads', x.it, Object.assign({}, x.v, { status: e.target.value }), x.v.name); toast(`🤝 ${x.v.name} → ${e.target.value}`); } },
          C.LEAD_STATUS.map((s) => h('option', { value: s, selected: s === x.v.status || null }, s))),
        h('button', { type: 'button', class: 'icon', 'aria-label': 'Edit lead: ' + x.v.name, onclick: () => { const cl = sheet('✎ Edit lead', leadForm(x.it, () => cl()), 'ld-sheet'); } }, '✎')))) : h('p', { class: 'small muted' }, 'No leads yet.'),
      leads.length > active.length ? h('p', { class: 'small muted' }, `${leads.length - active.length} lost lead${leads.length - active.length > 1 ? 's' : ''} hidden`) : null,
      h('button', { type: 'button', class: 'tiny', id: 'ld-add', onclick: () => { const cl = sheet('🤝 Significant lead', leadForm(null, () => cl()), 'ld-sheet'); } }, '＋ Significant lead')]);
    // savings
    const sv = savingsOf(d);
    const sIn = h('input', { type: 'number', id: 'sv-total', inputmode: 'decimal', step: 'any', min: '0', placeholder: 'Total savings ₱', value: num(fin(d).savingsTotal) == null ? '' : String(num(fin(d).savingsTotal)) });
    const svSec = sec('💰', 'Savings total', h('form', { class: 'pg-form', id: 'sv-form', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const s = sIn.value.trim(), v = s === '' ? null : num(s);
      if (s !== '' && (v == null || v < 0)) { toast('Enter the total in pesos'); return; }
      f.setProgress('finance.savingsTotal', v == null ? null : Math.round(v * 100) / 100); toast(v == null ? 'Savings total cleared' : '💰 Savings total saved – syncing via the Outbox');
    } }, h('div', { class: 'qc-row' }, sIn, h('button', { type: 'submit', class: 'qc-add', id: 'sv-save' }, 'Save')),
      h('p', { class: 'small muted' }, sv.cur != null ? `Now ${peso(sv.cur)}${sv.asOf ? ' · as of ' + fmtD(sv.asOf) : ''} (${sv.src})` : 'Current savings not set yet. All accounts combined; account names only, never numbers.')));
    // Work applications, WD1 controls/hours and MPAT come only from the 📡 Auto-synced card (pulled from the sheets) – no manual entry.
    return h('div', { class: 'pg-secs', id: 'c-progress' }, leadSec, svSec);
  }
  /* ================= Today: one "Update" card – 💸 Money · 💪 Health · 📈 Progress (one pane at a time) ================= */
  let upPane = 'money';
  function updateCard(d) {
    const { h, card } = D();
    const f = F();
    if (!f) return null;
    const panes = { money: logMoneyPane(d), health: f.healthLogForm ? h('div', { id: 'c-healthlog' }, f.healthLogForm()) : null, progress: progressPane(d) };
    const show = (v) => { upPane = v; Object.entries(panes).forEach(([k, el]) => { if (el) el.hidden = k !== v; }); };
    const segEl = seg([['money', '💸 Money'], ['health', '💪 Health'], ['progress', '📈 Progress']].filter(([k]) => panes[k]), upPane, show, 'What to update', 'up-t');
    show(panes[upPane] ? upPane : 'money');
    return card('lilac', '📝', 'Update', [segEl, Object.values(panes)], { wide: true, sub: 'Money · health · progress → feeds Money & Goals · syncs via the Outbox' });
  }

  /* ================= Money: transaction form (Today quick entry + edit sheet) ================= */
  function txForm(d, it, close, idp) {
    const { h, pick, num, billRows, peso } = D();
    const v0 = it ? C.txVal(it) : null, t = today();
    let type = v0 ? v0.type : 'expense';
    const amt = h('input', { type: 'number', id: idp + '-amt', inputmode: 'decimal', step: '0.01', min: '0', placeholder: 'Amount ₱', value: v0 ? String(v0.amount) : '', 'aria-label': 'Amount in PHP' });
    const cat = h('select', { id: idp + '-cat', 'aria-label': 'Category' });
    const acct = h('select', { id: idp + '-acct', 'aria-label': 'Account' }, C.TX_ACCOUNTS.map((a) => h('option', { value: a, selected: (v0 ? v0.account : 'GCash') === a || null }, a)));
    const date = h('input', { type: 'date', id: idp + '-date', value: v0 ? v0.date : t, 'aria-label': 'Date' });
    const note = h('input', { type: 'text', id: idp + '-note', maxlength: '200', placeholder: 'Note (optional)', value: v0 && v0.note ? v0.note : '', autocomplete: 'off', 'aria-label': 'Note' });
    const unpaid = billRows(d).filter((r) => r.key !== 'paid' || (v0 && v0.bill && pick(r.it, 'name', 'title') === v0.bill));
    const bill = h('select', { id: idp + '-bill', 'aria-label': 'Which bill / loan' }, h('option', { value: '' }, '— pick a bill / loan (optional) —'),
      unpaid.map((r, i) => { const nm = pick(r.it, 'name', 'title') || 'Bill'; return h('option', { value: String(i), selected: (v0 && v0.bill === nm) || null }, `${nm}${r.amount != null ? ' · ' + peso(r.amount) : ''}${r.dt && r.dt.iso ? ' · ' + fmtD(r.dt.iso, { weekday: undefined }) : ''}`); }));
    const billWrap = h('div', { class: 'pg-bill' }, bill);
    bill.addEventListener('change', () => { const r = unpaid[+bill.value]; if (r && r.amount != null && !amt.value) amt.value = String(r.amount); if (r) { const nm = pick(r.it, 'name', 'title'); const c = /loan/i.test(nm) ? 'Loan' : 'Bills'; cat.value = c; } });
    const fillCats = () => { const cs = type === 'received' ? C.TX_IN : C.TX_OUT, keep = cat.value || (v0 && v0.type === type ? v0.category : type === 'bill' ? 'Bills' : type === 'sent' ? 'Family' : type === 'received' ? 'Salary' : 'Food');
      cat.replaceChildren(...cs.map((c) => h('option', { value: c, selected: c === keep || null }, c))); if (!cs.includes(cat.value)) cat.value = cs[0]; billWrap.hidden = type !== 'bill'; };
    const segEl = seg(C.TX_TYPES.map((k) => [k, `${TX_ICO[k]} ${TX_WORD[k]}`]), type, (v) => { type = v; cat.value = ''; fillCats(); }, 'Type', idp + '-t');
    fillCats();
    const err = h('p', { class: 'lk-err', role: 'alert' });
    const form = h('form', { class: 'pg-form tx-form', id: idp + '-form', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const f = F(); if (!f) return;
      if (C.longDigits(note.value)) { err.textContent = 'Notes can’t contain long numbers (account / ID numbers) – account names only.'; return; }
      const r = type === 'bill' ? unpaid[+bill.value] : null, billName = r ? pick(r.it, 'name', 'title') : v0 && type === 'bill' ? v0.bill : '';
      const v = C.txVal({ type, amount: num(amt.value), category: cat.value, account: acct.value, date: date.value || t, note: note.value.trim(), bill: billName });
      if (!v) { err.textContent = 'Enter an amount above ₱0 and a date.'; return; }
      if (it) f.recSet('transactions', it, v, C.textOf('transactions', it)); else f.recAdd('transactions', v);
      // "Paid bill" + a picked bill → reuse the existing bill "mark paid" edit
      if (r && r.key !== 'paid') f.set({ sec: 'bills', op: 'status', item: r.it, label: billName || 'bill', val: 'paid' });
      if (close) close();
      else { amt.value = ''; note.value = ''; }
      toast(`${TX_ICO[type]} ${it ? 'Entry updated' : 'Logged'} ${peso(v.amount)}${r && r.key !== 'paid' ? ' · bill marked paid' : ''} – syncing via the Outbox`);
    } }, segEl,
      h('div', { class: 'tx-row' }, amt, cat, acct), h('div', { class: 'tx-row' }, date, note), billWrap, err,
      h('div', { class: 'row-btns' }, h('button', { type: 'submit', class: 'qc-add', id: idp + '-save' }, it ? 'Save' : 'Log'),
        close ? h('button', { type: 'button', class: 'tiny ghost', onclick: close }, 'Cancel') : null,
        it ? h('button', { type: 'button', class: 'tiny ghost lk-del', id: idp + '-del', onclick: () => {
          if (!confirm('Delete this money entry?')) return; const f = F(); if (f) f.recDel('transactions', it, C.textOf('transactions', it)); if (close) close(); toast('🗑️ Entry deleted – undo by discarding it in the Outbox');
        } }, '🗑️ Delete') : null));
    return form;
  }
  const editTx = (d, it) => { const cl = sheet('✎ Edit money entry', txForm(d, it, () => cl(), 'txe'), 'tx-sheet'); };
  function txRow(d, x, canEdit) {
    const { h, peso } = D(), v = x.v;
    return h('li', { class: 'tx-it' + (isOut(v.type) ? ' out' : ' in') },
      h('span', { class: 'tx-ico', 'aria-hidden': 'true' }, TX_ICO[v.type]),
      h('span', { class: 'tx-main' }, h('strong', null, v.bill || v.category), h('span', { class: 'muted small' }, ` · ${v.account} · ${fmtD(v.date)}`), v.note ? h('span', { class: 'tx-note small' }, v.note) : null, window.Features.localChip(x.it)),
      h('span', { class: 'tx-amt m-num' }, (isOut(v.type) ? '−' : '+') + peso(v.amount)),
      canEdit ? h('button', { type: 'button', class: 'icon tx-edit', 'aria-label': 'Edit entry', onclick: () => editTx(d, x.it) }, '✎') : null);
  }
  function logMoneyPane(d) {
    const { h, peso } = D();
    const t = today(), fl = flows(txList(d).filter((x) => x.v.date === t));
    return h('div', { id: 'c-logmoney' }, txForm(d, null, null, 'tx'),
      h('p', { class: 'small muted' }, `Today: −${peso(fl.out)} out · +${peso(fl.in)} in · full list on 💰 Money`));
  }
  function moneyLogCard(d) {
    const { h, card, peso, empty } = D();
    const t = today(), month = t.slice(0, 7), canEdit = !!F();
    const list = txList(d), mon = list.filter((x) => x.v.date.slice(0, 7) === month), fl = flows(mon);
    const mName = new Date(t + 'T12:00:00+08:00').toLocaleDateString('en-GB', { timeZone: TZ, month: 'long', year: 'numeric' });
    const tiles = h('div', { class: 'm-stats' }, tile('+' + peso(fl.in), '📥 In', 'm-paid'), tile('−' + peso(fl.out), '📤 Out', 'm-over'), tile((fl.net < 0 ? '−' : '+') + peso(Math.abs(fl.net)), '= Net', fl.net < 0 ? 'm-unpaid' : 'm-gross'));
    const cats = Object.entries(fl.cats).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...cats.map((c) => c[1]));
    const catEl = cats.length ? h('ul', { class: 'ex-bars tx-cats' }, cats.map(([k, v]) => h('li', null, h('span', { class: 'ex-k' }, k), h('span', { class: 'ex-bar' }, h('span', { style: { width: Math.round((v / mx) * 100) + '%' } })), h('span', { class: 'ex-v' }, peso(v))))) : null;
    const accts = Object.entries(fl.accts).sort((a, b) => (b[1].in + b[1].out) - (a[1].in + a[1].out));
    const acctEl = accts.length ? h('table', { class: 'hl-tbl tx-acct' }, h('thead', null, h('tr', null, h('th', null, 'Account'), h('th', null, 'In'), h('th', null, 'Out'), h('th', null, 'Net'))),
      h('tbody', null, accts.map(([k, a]) => h('tr', null, h('td', null, k), h('td', { class: 'm-num' }, peso(a.in)), h('td', { class: 'm-num' }, peso(a.out)), h('td', { class: 'm-num' + (a.in - a.out < 0 ? ' neg' : '') }, (a.in - a.out < 0 ? '−' : '') + peso(Math.abs(a.in - a.out))))))) : null;
    const recent = list.slice(0, 3), rest = list.slice(3, 25);
    const fold = D().foldBox;
    const body = [h('p', { class: 'm-h' }, `📅 ${mName}`), tiles,
      h('div', { class: 'row-btns' }, h('p', { class: 'm-h' }, '🕒 Recent'), canEdit ? h('button', { type: 'button', class: 'tiny', id: 'txm-add', onclick: () => { const cl = sheet('💸 Log money', txForm(d, null, () => cl(), 'txn'), 'tx-sheet'); } }, '＋ Log money') : null),
      recent.length ? h('ul', { class: 'tx-list' }, recent.map((x) => txRow(d, x, canEdit))) : empty('No money logged yet — use 📝 Update → Money on Today.'),
      fold ? fold('m-tx-more', rest.length || catEl || acctEl ? `More of this month (${list.length} logged)` : 'More of this month', [
        catEl ? [h('p', { class: 'm-h' }, '🧾 Spending by category'), catEl] : null,
        acctEl ? [h('p', { class: 'm-h' }, '🏦 Per account'), acctEl] : null,
        rest.length ? h('ul', { class: 'tx-list' }, rest.map((x) => txRow(d, x, canEdit))) : null,
        list.length > 25 ? h('p', { class: 'small muted' }, `${list.length - 25} older entries not shown`) : null], false) : null,
      h('p', { class: 'small muted' }, 'From your own log (and Denx’s receipts) – not a bank statement. Account names only.')];
    return card('aqua', '📒', 'Money log', body, { wide: true, badge: mon.length ? `${mon.length} this month` : null, sub: 'Money · expenses, bills, transfers and income you logged' });
  }
  // For the Free cash card (app.js): real logged spending in [start, end).
  function loggedBetween(d, start, end) {
    const xs = txList(d).filter((x) => x.v.date >= start && x.v.date < end);
    const out = xs.filter((x) => isOut(x.v.type)).reduce((a, x) => a + x.v.amount, 0);
    const extraIn = xs.filter((x) => !isOut(x.v.type) && x.v.category !== 'Salary').reduce((a, x) => a + x.v.amount, 0);
    const billOut = xs.filter((x) => x.v.type === 'bill').reduce((a, x) => a + x.v.amount, 0);
    return { n: xs.length, out, extraIn, billOut };
  }

  /* ================= Goals (read-only) ================= */
  function metricOf(g) {
    const m = String(g.metric || '').toLowerCase().trim();
    if (m) return m;
    const t = `${D().pick(g, 'title', 'name')} ${D().pick(g, 'area', 'category')}`.toLowerCase();
    if (/\bwd1\b|upgrade/.test(t)) return 'wd1';
    if (/\bmpat\b/.test(t)) return 'mpat';
    if (/exercise|fitness|\bpft\b|\brun\b|gym/.test(t)) return 'exercise';
    if (/sleep/.test(t)) return 'sleep';
    if (/devotion|prayer|bible|faith|spiritual/.test(t)) return 'faith';
    if (/\bva\b|virtual assist|client hunt/.test(t)) return 'va';
    if (/saving|net worth|million|₱|\bphp\b/.test(t)) return 'savings';
    return '';
  }
  function computeGoal(d, g, hs, t) {
    const metric = metricOf(g), lines = [];
    let p = null;
    const hab = (seed, re) => habitBy(hs, seed, re);
    const habLine = (x) => x ? `${x.emoji} ${x.name}: ${x.weekly ? `${x.weekDays}/${x.weekly} this week` : `${x.type === 'check' ? '' : `${x.today}/${x.target} today · `}${Math.round((x.rate30 ?? 0) * 100)}% of days (30d)`}` : null;
    if (metric === 'wd1') {
      const rs = wd1Rows(d), set = rs.filter((r) => r.pct != null);
      if (set.length) p = Math.round(set.reduce((a, r) => a + r.pct, 0) / set.length); // per-criterion detail: wd1Block
    } else if (metric === 'mpat') {
      const m = mpatAuto(d, t);
      if (m) {
        const wkDays = m.week ? m.week.days : 0;
        p = pct(wkDays, 7); // days practiced in the last 7
        if (m.streak) lines.push(`🔥 ${m.streak}-day streak${m.bestStreak > m.streak ? ` (best ${m.bestStreak})` : ''}`);
        if (m.week) lines.push(`Last 7 days: ${m.week.sessions} session${m.week.sessions === 1 ? '' : 's'} · ${D().fmtNum(m.week.answered)} questions answered${m.week.acc != null ? ` · ${m.week.acc}% accuracy` : ''}`);
      }
    } else if (metric === 'exercise' || metric === 'sleep' || metric === 'faith') {
      const xs = metric === 'exercise' ? [hab('exercise', /^exercise/i)] : metric === 'sleep' ? [hab('sleep', /sleep/i)] : [hab('devotion', /devotion|bible/i), hab('prayer', /^prayer/i)];
      const live = xs.filter((x) => x && x.monthVal);
      if (live.length) { p = Math.round((live.reduce((a, x) => a + (x.rate30 ?? 0), 0) / live.length) * 100); live.forEach((x) => lines.push(habLine(x))); }
      if (metric === 'sleep') { const sl = sleepAvg(d, t); if (sl) { lines.push(`😴 ${sl.avg.toFixed(1)} h average (last ${sl.n} nights)`); if (p == null) p = pct(sl.avg, 7); } }
    } else if (metric === 'va') {
      const s = vaStats(d, t); const rank = { Interested: 25, Interview: 50, Offer: 75, Hired: 100 };
      const best = Math.max(0, ...leadsOf(d).map((x) => rank[x.v.status] || 0));
      if (s.all.sent || best) p = best; // totals table: vaBlock
    } else if (metric === 'savings') {
      const sv = savingsOf(d), m = savingsMath(sv.cur, D().num(g.target) ?? sv.target, isoOf(g.target_date) || sv.due, t);
      if (m && m.cur != null) { p = m.pct; lines.push(`${D().peso(m.cur)} of ${D().peso(m.target)}`); }
    }
    let src = metric && p != null ? 'auto' : null;
    const ms = D().objs(g.milestones, 'text');
    if (p == null && D().num(g.progress_pct) != null) { p = Math.max(0, Math.min(100, D().num(g.progress_pct))); src = 'notes'; }
    if (p == null && ms.length) { p = pct(ms.filter((m) => m.done).length, ms.length); src = 'milestones'; }
    return { p, lines: lines.filter(Boolean), src, metric, ms };
  }
  function sleepAvg(d, t) {
    const hh = isObj(d.health) ? d.health : {};
    const xs = D().objs(hh.sleep, 'date').map((x) => ({ iso: isoOf(x.date), v: D().num(x.hours) })).filter((x) => x.iso && x.v != null && x.iso <= t && x.iso >= addDays(t, -6));
    return xs.length ? { avg: xs.reduce((a, x) => a + x.v, 0) / xs.length, n: xs.length } : null;
  }
  const AREA_COLORS = ['sky', 'mint', 'lav', 'peach', 'rose', 'lemon', 'aqua', 'lilac', 'coral'];
  const goalState = (g) => { const s = String(g.status || '').toLowerCase().trim(); return /hold|pause|parked/.test(s) ? 'hold' : /done|complete|achieved|closed/.test(s) ? 'done' : 'active'; };
  function goalLink(d, g) {
    const { h, pick, objs } = D();
    const ref = D().str(g.link); if (!ref) return null;
    const L = objs(d.links, 'title').find((x) => D().str(x.id) === ref);
    const url = C.safeUrl(L ? pick(L, 'url', 'href') : ref);
    return url ? h('a', { class: 'gl-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, '🔗 ', L ? pick(L, 'title', 'name') : 'Open', ' ↗') : null;
  }
  function wd1Block(d) {
    const { h, fmtNum, objs, pick, fmtDate, isoDate } = D();
    const rs = wd1Rows(d);
    const ab = isObj(d.auto) && isObj(d.auto.abm) ? d.auto.abm : null, cr = ab && isObj(ab.career) ? ab.career : null, ld = ab && isObj(ab.lastDuty) ? ab.lastDuty : null;
    const duty = objs(d.duty_log ?? d.duty, 'notes').filter((x) => isoDate(x.date) && isoDate(x.date) <= today()).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!rs.length && !duty.length && !ld) return null;
    const last = duty[0];
    const why = (r) => (r.missing ? (cr && cr.missing && cr.missing[0] ? `waiting for the board: ${cr.missing[0]}` : 'waiting for the board') : null);
    const lastLine = ld
      ? h('p', { class: 'small muted' }, '📡 Last duty on the board: ', fmtDate(isoDate(ld.date), { weekday: 'short' }), ld.hours ? ` · ${fmtNum(ld.hours)} h` : '', ld.controls ? ` · ${fmtNum(ld.controls)} control${ld.controls === 1 ? '' : 's'}` : '', ld.days ? ` · ${ld.days} duty day${ld.days === 1 ? '' : 's'} recorded` : '', ' · updates automatically')
      : last ? h('p', { class: 'small muted' }, '📡 Last duty: ', fmtDate(isoDate(last.date), { weekday: 'short' }), [pick(last, 'bcc', 'site'), pick(last, 'shift')].filter(Boolean).map((x) => ' · ' + x).join(''), ` · ${duty.length} logged`) : null;
    return h('div', { class: 'gl-blk', id: 'c-wd1' }, rs.map((r) => h('div', { class: 'gl-crit' + (r.pct === 100 ? ' met' : '') },
      h('div', { class: 'meter-top' }, h('span', null, r.ico, ' ', r.label),
        h('span', { class: 'small' }, r.cur == null ? h('span', { class: 'muted' }, `${why(r) ? 'waiting for the board' : 'not set'} / ${fmtNum(r.req)}`) : `${fmtNum(r.cur)} / ${fmtNum(r.req)}${r.unit ? ' ' + r.unit : ''}`, r.pct != null ? ` · ${r.pct >= 100 ? '✓' : r.pct + '%'}` : '')),
      bar(r.pct, r.label, 'thin'), why(r) ? h('p', { class: 'small muted' }, '📡 ', why(r)) : null)),
      cr && cr.level ? h('p', { class: 'small muted' }, `📡 Board: ${cr.level}${cr.effective ? ' since ' + fmtDate(cr.effective) : ''}${cr.remarks ? ' · ' + cr.remarks : ''} · all numbers pulled automatically`) : null,
      lastLine);
  }
  // MPAT is fully automatic: `auto.mpat` (Daniel's answers in the MPAT Practice app + MPAT Trainer) is written at publish from the Guard sheet.
  const mpatRaw = (d) => { const m = isObj(d.auto) && isObj(d.auto.mpat) ? d.auto.mpat : null; return m && Array.isArray(m.days) ? m : null; };
  const dayAdd = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  // Stats are recomputed from the per-day rows against *today*, so a streak never goes stale between publishes.
  function mpatAuto(d, t) {
    const m = mpatRaw(d); if (!m) return null;
    t = t || today();
    const days = m.days.filter((x) => x && isoOf(x.date) && x.answered > 0).sort((a, b) => a.date.localeCompare(b.date));
    const set = new Set(days.map((x) => x.date));
    let cur = set.has(t) ? t : dayAdd(t, -1), streak = 0;
    while (set.has(cur)) { streak++; cur = dayAdd(cur, -1); }
    let best = 0, run = 0, prev = null;
    for (const x of days) { run = prev && dayAdd(x.date, -1) === prev ? run + 1 : 1; best = Math.max(best, run); prev = x.date; }
    const from7 = dayAdd(t, -6), w = days.filter((x) => x.date >= from7 && x.date <= t);
    const sum = (k) => w.reduce((a, x) => a + (x[k] || 0), 0), graded = w.filter((x) => x.acc != null);
    const gq = graded.reduce((a, x) => a + x.answered, 0), gc = graded.reduce((a, x) => a + x.correct, 0);
    return { days, streak, bestStreak: best, practicedToday: set.has(t), lastPracticed: days.length ? days[days.length - 1].date : null, updated: m.updated,
      week: { days: w.length, sessions: sum('sessions'), answered: sum('answered'), acc: gq ? Math.round((gc / gq) * 100) : null },
      total: { sessions: days.reduce((a, x) => a + x.sessions, 0), answered: days.reduce((a, x) => a + x.answered, 0), days: days.length } };
  }
  function mpatWeekRows(m, t) {
    const by = new Map(m.days.map((x) => [x.date, x]));
    return Array.from({ length: 7 }, (_, i) => { const iso = new Date(Date.parse(t + 'T00:00:00Z') - i * 86400000).toISOString().slice(0, 10); return { iso, x: by.get(iso) || null }; });
  }
  function mpatBlock(d) {
    const { h, fmtNum } = D();
    const m = mpatAuto(d), t = today();
    if (!m || !m.days.length) return h('div', { class: 'gl-blk', id: 'c-mpat' }, h('p', { class: 'small muted' }, '📡 Waiting for the first MPAT answers — they sync automatically from the MPAT app and MPAT Trainer (nothing to log).'));
    const rows = mpatWeekRows(m, t);
    return h('div', { class: 'gl-blk', id: 'c-mpat' },
      h('p', { class: 'small' }, `🔥 Streak ${m.streak} day${m.streak === 1 ? '' : 's'}`, m.practicedToday ? ' · practiced today ✅' : ' · not yet today', m.lastPracticed ? h('span', { class: 'muted' }, ` · last ${fmtD(m.lastPracticed)}`) : null),
      h('ul', { class: 'gl-why small mp-days' }, rows.map(({ iso, x }) => h('li', { class: x ? 'mp-on' : 'mp-off' }, `${x ? '✅' : '▫️'} ${fmtD(iso)}`,
        x ? ` · ${x.sessions} session${x.sessions === 1 ? '' : 's'} · ${fmtNum(x.answered)} answered${x.acc != null ? ` · ${x.acc}%` : ''}${x.trainer ? ` (${x.trainer} Trainer)` : ''}` : h('span', { class: 'muted' }, ' · no practice')))),
      h('p', { class: 'small muted' }, `Total ${fmtNum(m.total ? m.total.answered : 0)} questions in ${m.total ? m.total.sessions : 0} sessions · updates automatically`));
  }
  function vaBlock(d) {
    const { h } = D();
    const t = today(), s = vaStats(d, t), leads = leadsOf(d);
    if (!s.all.sent && !s.all.replies && !leads.length) return h('div', { class: 'gl-blk', id: 'c-va' }, h('p', { class: 'small muted' }, '💼 No applications yet — pulled automatically from the Work Application Tracker.'));
    const rate = (x) => (x.sent ? `${Math.round((x.replies / x.sent) * 100)}%` : '—');
    const by = {}; leads.forEach((x) => { by[x.v.status] = (by[x.v.status] || 0) + 1; });
    const hot = leads.filter((x) => ['Interview', 'Offer'].includes(x.v.status));
    return h('div', { class: 'gl-blk', id: 'c-va' },
      h('table', { class: 'hl-tbl va-tbl' }, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Sent'), h('th', null, 'Replies'), h('th', null, 'Rate'))),
        h('tbody', null, [['This week', s.week], ['All-time', s.all]].map(([l, x]) => h('tr', null, h('td', null, l), h('td', { class: 'm-num' }, String(x.sent)), h('td', { class: 'm-num' }, String(x.replies)), h('td', { class: 'm-num' }, rate(x)))))),
      leads.length ? h('div', { class: 'wk-chips' }, C.LEAD_STATUS.filter((k) => by[k] && k !== 'Lost').map((k) => h('span', { class: `chip va-st va-${k.toLowerCase()}` }, `${k} ${by[k]}`))) : null,
      hot.length ? h('ul', { class: 'va-hot' }, hot.map((x) => h('li', null, x.v.status === 'Offer' ? '🎉 ' : '🗓️ ', h('strong', null, x.v.name), x.v.role ? ` · ${x.v.role}` : '', ' ', h('span', { class: 'chip va-st va-' + x.v.status.toLowerCase() }, x.v.status), x.v.note ? h('span', { class: 'muted small' }, ' · ' + x.v.note) : null))) : null);
  }
  function savingsBlock(d) {
    const { h, peso } = D();
    const sv = savingsOf(d), t = today();
    if (!sv.goal) return null;
    const m = savingsMath(sv.cur, sv.target, sv.due, t);
    const month = t.slice(0, 7), mon = txList(d).filter((x) => x.v.date.slice(0, 7) === month), fl = flows(mon);
    const dueTxt = sv.due ? fmtD(sv.due, { weekday: undefined, year: 'numeric' }) : 'no target date';
    const kids = [];
    if (!m) kids.push(h('p', { class: 'small muted' }, 'Savings goal has no target amount yet.'));
    else if (m.cur == null) kids.push(h('div', { class: 'meter' }, bar(null, sv.title), h('div', { class: 'meter-foot small muted' }, `current savings not set yet · target ${peso(m.target)} by ${dueTxt}${m.ml != null ? ` (${Math.max(0, Math.round(m.ml))} mo)` : ''}`)),
      h('p', { class: 'small muted' }, 'Set your total savings on 🏠 Today → Update → Progress (or Denx adds finance.savingsTotal).'));
    else kids.push(h('div', { class: 'meter' }, h('div', { class: 'meter-top' }, h('span', null, `${peso(m.cur)} of ${peso(m.target)}`), h('span', { class: 'small' }, `${m.pct}%`)), bar(m.pct, sv.title),
        h('div', { class: 'meter-foot small muted' }, `${sv.src}${sv.asOf ? ' · as of ' + fmtD(sv.asOf) : ''}${sv.local ? ' · ✎ this device' : ''} · target ${dueTxt}`)),
      h('div', { class: 'm-stats' }, tile(peso(m.remaining), '⛰️ Remaining', 'm-over'),
        tile(m.remaining <= 0 ? '🎉 done' : m.past ? 'past due' : m.pace != null ? peso(Math.ceil(m.pace)) : '—', m.remaining <= 0 ? 'Goal reached' : `📆 Needed / month${m.ml != null && m.ml > 0 ? ` · ${Math.ceil(m.ml)} mo left` : ''}`, 'm-unpaid')));
    if (mon.length) kids.push(h('p', { class: 'small muted' }, `📒 Logged this month: ${fl.net < 0 ? '−' : '+'}${peso(Math.abs(fl.net))} net (supporting info only – never changes the total)`));
    return h('div', { class: 'gl gl-sav', id: 'c-savings' }, h('div', { class: 'm-top' }, h('strong', { class: 'm-name' }, '💰 ', sv.title || 'Savings goal'), h('span', { class: 'chip area c-sun' }, 'Finance')), kids);
  }
  const BLOCK = { wd1: [wd1Block, 'WD1 upgrade', 'Career'], mpat: [mpatBlock, 'MPAT practice', 'Career'], va: [vaBlock, 'Work applications', 'Career'] };
  function goalsCard(d) {
    const { h, card, pick, objs, dueInfo, empty, hid } = D();
    const t = today(), hs = habits();
    const gs = objs(d.goals, 'title').map((g) => ({ g, st: goalState(g), r: computeGoal(d, g, hs, t) }));
    gs.forEach((x) => { if (x.st === 'active' && x.r.src !== 'auto' && x.r.p === 100) x.st = 'done'; });
    const active = gs.filter((x) => x.st === 'active'), hold = gs.filter((x) => x.st === 'hold'), done = gs.filter((x) => x.st === 'done');
    // trackers without a goal in notes.json still get a row (nothing that used to be on Goals disappears)
    const hasData = { wd1: () => wd1Rows(d).length || D().arr(d.duty_log).length, mpat: () => !!mpatAuto(d), va: () => isObj(d.va) };
    Object.keys(BLOCK).forEach((k) => { if (!active.some((x) => x.r.metric === k) && !hold.some((x) => x.r.metric === k) && hasData[k]()) { const g = { title: BLOCK[k][1], area: BLOCK[k][2], metric: k }; active.push({ g, st: 'active', r: computeGoal(d, g, hs, t) }); } });
    const used = new Set();
    const areaChip = (area) => (area ? h('span', { class: `chip area c-${AREA_COLORS[parseInt(hid(area.toLowerCase()), 36) % AREA_COLORS.length]}` }, area) : null);
    const row = ({ g, r }) => {
      const area = pick(g, 'area', 'category'), di = dueInfo(g.target_date, r.p === 100);
      const blk = BLOCK[r.metric] && !used.has(r.metric) ? (used.add(r.metric), BLOCK[r.metric][0](d)) : null;
      const msLeft = r.ms.filter((m) => !m.done), msDone = r.ms.length - msLeft.length;
      return h('div', { class: 'gl' },
        h('div', { class: 'm-top' }, h('strong', { class: 'm-name' }, pick(g, 'title', 'name') || '(goal)'), areaChip(area)),
        h('div', { class: 'meter' }, bar(r.p, pick(g, 'title')),
          h('div', { class: 'meter-foot small muted' }, r.p == null ? (r.metric === 'mpat' ? 'waiting for the first MPAT sync' : 'no data yet') : `${r.p}%${r.src === 'notes' ? ' · from notes' : r.src === 'milestones' ? ' · milestones' : ''}`, di ? h('span', { class: `chip ${di.cls}` }, '🏁 ', di.label) : null)),
        r.lines.length ? h('ul', { class: 'gl-why small' }, r.lines.map((x) => h('li', null, x))) : null,
        blk,
        pick(g, 'next_step', 'next') ? h('p', { class: 'gl-next' }, '👉 ', pick(g, 'next_step', 'next')) : null,
        msLeft.length ? h('ul', { class: 'gl-mlist' }, msLeft.map((m) => h('li', null, '⬜ ', pick(m, 'text', 'title', 'item')))) : null,
        msDone ? h('p', { class: 'small muted' }, `✅ ${msDone} milestone${msDone > 1 ? 's' : ''} done`) : null,
        goalLink(d, g));
    };
    const sav = savingsBlock(d);
    if (!active.length && !hold.length && !sav) return card('peach', '🎯', 'Goals', empty('No goals yet — Denx adds them to notes.json (see README).'));
    const holdEl = hold.length ? h('div', { class: 'gl-hold' }, h('p', { class: 'm-h' }, `⏸️ On hold (${hold.length})`),
      h('ul', { class: 'gl-why small' }, hold.map(({ g }) => h('li', null, h('strong', null, pick(g, 'title', 'name')), pick(g, 'next_step', 'next', 'note') ? h('span', { class: 'muted' }, ' — ' + pick(g, 'next_step', 'next', 'note')) : null, ' ', goalLink(d, g))))) : null;
    const auto = active.filter((x) => x.r.src === 'auto').length;
    return card('peach', '🎯', 'Goals', [h('div', { class: 'gl-list' }, active.map(row), sav), holdEl,
      done.length ? h('p', { class: 'small muted' }, `✅ ${done.length} goal${done.length > 1 ? 's' : ''} done (kept in notes.json)`) : null,
      h('p', { class: 'small muted' }, 'Read-only · computed from habits, logs and trackers – update them on 🏠 Today → Update.')], { badge: `${active.length} active${hold.length ? ` · ${hold.length} on hold` : ''}`, wide: true, sub: auto ? `${auto} computed automatically` : null });
  }
  function habitProgressCard() {
    const { h, card, empty } = D();
    const hs = habits();
    if (!hs.length) return card('rose', '🌸', 'Habit progress', empty('Habits load after unlock.'));
    return card('rose', '🌸', 'Habit progress', h('ul', { class: 'hp-list' }, hs.map((x) => {
      const p = x.weekly ? pct(x.weekDays, x.weekly) : Math.round((x.rate7 ?? 0) * 100);
      return h('li', { class: 'hp' }, h('div', { class: 'meter-top' }, h('span', null, x.emoji, ' ', x.name), h('span', { class: 'small' }, x.type === 'check' ? (x.doneToday ? '✓ today' : '— today') : `${x.today}/${x.target}${x.unit ? ' ' + x.unit : ''} today`)),
        bar(p, x.name), h('div', { class: 'meter-foot small muted' }, x.weekly ? `${x.weekDays}/${x.weekly} this week` : `${Math.round((x.rate7 ?? 0) * 100)}% of last 7 days`, ` · 30d ${Math.round((x.rate30 ?? 0) * 100)}%`, x.streak ? ` · 🔥 ${x.streak}${x.unit2}` : '', x.exercise ? ` · ${x.weekVal} min this week` : ''));
    })), { sub: 'From the habit tracker on Today', badge: hs.length });
  }
  function vaStats(d, t) {
    const vd = vaDaily(d), ws = weekStart(t), sum = (pred) => Object.entries(vd).filter(([k]) => pred(k)).reduce((a, [, x]) => ({ sent: a.sent + x.sent, replies: a.replies + x.replies }), { sent: 0, replies: 0 });
    return { week: sum((k) => k >= ws && k <= t), all: sum((k) => k <= t), vd };
  }
  /* ================= exercise log sheet (from the Exercise habit on Today) ================= */
  function openExerciseLog(date) {
    const { h } = D();
    if (!F()) return;
    const t = today(); let type = 'Exercise';
    const min = h('input', { type: 'number', id: 'xl-min', inputmode: 'numeric', step: '1', min: '1', max: '600', placeholder: 'Minutes' });
    const dt = h('input', { type: 'date', id: 'xl-date', value: date || t, max: t });
    const quick = h('div', { class: 'row-btns' }, [15, 30, 45, 60].map((m) => h('button', { type: 'button', class: 'tiny ghost', onclick: () => { min.value = String(m); } }, m + ' min')));
    let close;
    const form = h('form', { class: 'pg-form', id: 'xl-form', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const m = D().num(min.value);
      if (m == null || m < 1 || m > 600) { toast('Minutes look off (1–600)'); return; }
      if (window.Features.logExercise(dt.value || t, type, m)) { close(); toast(`🏃 ${type} ${Math.round(m)} min logged – counts toward the Exercise habit`); }
    } }, seg(C.EX_TYPES.map((x) => [x, x]), type, (v) => { type = v; }, 'Activity', 'xl-t'), h('div', { class: 'qc-row' }, dt, min), quick,
      h('div', { class: 'row-btns' }, h('button', { type: 'submit', class: 'qc-add', id: 'xl-save' }, 'Log session')));
    close = sheet('🏃 Log exercise', form, 'xl-sheet');
  }
  if (window.Features) window.Features.openExerciseLog = openExerciseLog;


  /* ================= Today: 📡 Auto-synced – controls/ABM, MPAT and work applications (read-only, filled at publish) ================= */
  function autoCard(d) {
    const { h, card, fmtNum } = D();
    const a = isObj(d.auto) ? d.auto : null;
    if (!a) return null;
    const asOf = (iso) => { if (!iso) return ''; const t = new Date(iso); return isNaN(t) ? '' : 'as of ' + t.toLocaleString('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' PHT'; };
    const grp = (ico, title, when, kids, id) => h('section', { class: 'au-grp', id }, h('div', { class: 'au-h' }, h('h3', null, ico + ' ' + title), when ? h('span', { class: 'au-when' }, when) : null), kids);
    const none = (msg) => h('p', { class: 'small muted au-none' }, msg);
    const g = [];
    // Controls & ABM
    const ab = a.abm;
    if (ab) {
      const c = ab.controls || {}, r = ab.radar || {}, w = isObj(d.wd1) ? d.wd1 : {}, cr = isObj(ab.career) ? ab.career : null, ld = isObj(ab.lastDuty) ? ab.lastDuty : null;
      const lr = isObj(w.live) ? w.live.req : null, hr = isObj(w.hours) ? w.hours.req : null, sr = isObj(w.sim) ? w.sim.req : null;
      const live = cr && cr.live != null ? cr.live : c.total, hours = r.total != null ? r.total : cr ? cr.hours : null;
      g.push(grp('✈️', 'WD1 · intercepts & ABM hours', asOf(ab.updated), [
        h('div', { class: 'm-stats au-stats' }, tile(fmtNum(live ?? 0), `live intercepts${lr ? ` · WD1 needs ${lr}` : ''}`, 'au-t'), tile(cr && cr.sim != null ? fmtNum(cr.sim) : '—', `sim intercepts${sr ? ` · needs ${sr}` : ''}`, 'au-t'),
          tile(fmtNum(hours ?? 0), `ABM hours${hr ? ` · of ${fmtNum(hr)}` : ''}`, 'au-t'), tile(ld ? fmtD(ld.date) : '—', 'last duty', 'au-t')),
        lr ? bar(pct(live || 0, lr), 'Live intercepts toward WD1', 'au-bar') : null,
        hr ? bar(pct(hours || 0, hr), 'ABM hours toward WD1', 'au-bar') : null,
        cr && cr.missing && cr.missing.length ? none('Time in service: waiting for the board — ' + cr.missing[0] + '.') : null,
        ld && (ld.recent || []).length ? h('ul', { class: 'au-list' }, ld.recent.slice().reverse().map((x) => h('li', null, h('span', null, fmtD(x.date)), h('strong', null, `${fmtNum(x.hours)} h on duty`)))) : none('No duty days on the board yet.')], 'au-abm'));
    } else g.push(grp('✈️', 'WD1 · intercepts & ABM hours', '', none('Waiting for the first board pull — it syncs automatically (nothing to log).'), 'au-abm'));
    // MPAT
    const m = mpatAuto(d);
    if (m && m.days.length) {
      const rows = mpatWeekRows(m, today()).filter((r) => r.x);
      g.push(grp('🎯', 'MPAT practice', asOf(m.updated), [
        h('div', { class: 'm-stats au-stats' }, tile(String(m.streak), m.practicedToday ? 'day streak · today ✅' : 'day streak', 'au-t'), tile(String(m.week.sessions), 'sessions · 7 days', 'au-t'),
          tile(fmtNum(m.week.answered), 'questions · 7 days', 'au-t'), tile(m.week.acc != null ? m.week.acc + '%' : '—', 'accuracy · 7 days', 'au-t')),
        rows.length ? h('ul', { class: 'au-list' }, rows.slice(0, 5).map(({ iso, x }) => h('li', null, h('span', null, `${fmtD(iso)} · ${x.sessions} session${x.sessions === 1 ? '' : 's'}${x.trainer ? ` (${x.trainer} Trainer)` : ''}`), h('strong', null, `${fmtNum(x.answered)} answered${x.acc != null ? ' · ' + x.acc + '%' : ''}`)))) : null], 'au-mpat'));
    } else g.push(grp('🎯', 'MPAT practice', '', none('Waiting for the first MPAT answers — the MPAT app and MPAT Trainer report them automatically (nothing to log).'), 'au-mpat'));
    // Work applications
    const w = a.work;
    if (w) {
      const K = { jobs: 'Jobs', faculty: 'Faculty', leads: 'VA leads' };
      g.push(grp('💼', 'Work applications', asOf(w.updated), [
        h('div', { class: 'm-stats au-stats' }, tile(String(w.today.sent), 'sent today', 'au-t'), tile(String(w.sent7), 'sent · 7 days', 'au-t'), tile(String(w.replies7), 'replies · 7 days', 'au-t'), tile(String(w.total), 'contacted · all', 'au-t')),
        h('div', { class: 'au-chips' }, Object.entries(w.kinds || {}).map(([k, x]) => h('span', { class: 'chip au-chip' }, `${K[k] || k} · ${x.contacted}${x.replies ? ` · ${x.replies} repl${x.replies === 1 ? 'y' : 'ies'}` : ''}`))),
        (w.recent || []).length ? h('ul', { class: 'au-list' }, w.recent.slice(0, 5).map((x) => h('li', null, h('span', { class: 'au-ell' }, [x.title, x.org].filter(Boolean).join(' · ')), h('span', { class: 'au-st' }, `${x.status} · ${fmtD(x.date, { weekday: undefined })}`)))) : null], 'au-work'));
    } else g.push(grp('💼', 'Work applications', '', none('Not synced yet — Denx snapshots the Work Application Tracker each refresh.'), 'au-work'));
    return card('sky', '📡', 'Auto-synced', h('div', { class: 'au-grid' }, g), { wide: true, sub: 'Filled automatically at every refresh · nothing to enter' });
  }
  // Slots for app.js
  function cards(d) {
    const safe = (fn, id) => { try { const el = fn(d); if (el) el.id = id; return el; } catch (e) { console.error(e); return null; } };
    return {
      today: [safe(autoCard, 'c-auto'), safe(updateCard, 'c-update')],
      money: [safe(moneyLogCard, 'm-txlog')],
      goals: [safe(goalsCard, 'c-goals'), safe(habitProgressCard, 'c-habitprog')],
    };
  }
  window.Progress = { wd1Rows, mpatAuto, cards, loggedBetween, openExerciseLog, savingsMath, computeGoal, metricOf, flows, txList, vaStats, sheet };
})();
