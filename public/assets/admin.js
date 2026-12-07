(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ORIGIN = location.origin;
  const CAT = { aya: 'Aya’s guests', taher: 'Taher’s guests', general: 'General link' };
  const ICON_OPTS = { welcome: 'Welcome / door', entrance: 'Grand entrance', dance: 'Dancing couple', celebrate: 'Toast / glasses', cake: 'Cake', dinner: 'Dinner', bouquet: 'Bouquet', music: 'Music', farewell: 'Moon & stars', rings: 'Rings', photo: 'Camera' };

  let guests = [], stats = null, content = null, published = null, charts = {};

  /* ---------- api */
  async function api(url, opts = {}) {
    const o = { method: opts.method || 'GET', headers: { 'X-Admin': '1' } };
    if (opts.body instanceof FormData) o.body = opts.body;
    else if (opts.body !== undefined) { o.body = JSON.stringify(opts.body); o.headers['Content-Type'] = 'application/json'; }
    const r = await fetch(url, o);
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && !url.endsWith('/login')) { showLogin(); throw new Error('Please sign in again'); }
    if (!r.ok) throw new Error(j.error || 'Request failed');
    return j;
  }
  let tt;
  function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : ''); clearTimeout(tt); tt = setTimeout(() => (t.className = 'toast'), 2600); }
  const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const pct = (x) => Math.round((x || 0) * 100) + '%';
  const link = (g) => `${ORIGIN}/i/${g.token}`;
  const statusOf = (g) => (g.rsvp_status === 'accepted' ? 'green' : g.rsvp_status === 'declined' ? 'red' : g.open_count > 0 ? 'amber' : 'gray');
  const statusText = { green: 'Confirmed', red: 'Declined', amber: 'Opened, no reply', gray: 'Not opened' };
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied'); }
    catch (e) { const i = document.createElement('textarea'); i.value = text; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove(); toast('Copied'); }
  }
  function waLink(g) {
    const c = content || published;
    const ar = g.lang === 'ar';
    const tpl = (ar && c.ar && c.ar.whatsapp && c.ar.whatsapp.template) || c.whatsapp.template;
    const seats = ar ? String(g.seats).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : g.seats;
    const msg = tpl.replace(/\{name\}/g, g.name).replace(/\{link\}/g, link(g)).replace(/\{seats\}/g, seats);
    const phone = (g.phone || '').replace(/[^\d]/g, '').replace(/^0(?=1\d{9}$)/, '20'); // Egyptian 01xxxxxxxxx -> 201xxxxxxxxx
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  /* ---------- auth */
  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; }
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#login-err').textContent = '';
    try { await api('/api/admin/login', { method: 'POST', body: { password: e.target.password.value } }); e.target.reset(); start(); }
    catch (er) { $('#login-err').textContent = er.message; }
  });
  $('#btn-logout').onclick = async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); location.reload(); };
  $('#pw-form').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#pw-err').textContent = '';
    try { await api('/api/admin/password', { method: 'POST', body: { current: e.target.current.value, next: e.target.next.value } }); e.target.reset(); toast('Password updated'); }
    catch (er) { $('#pw-err').textContent = er.message; }
  });

  /* ---------- tabs */
  $$('.tabs button').forEach((b) => (b.onclick = () => {
    $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $$('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
    if (b.dataset.tab === 'overview') loadStats();
    if (b.dataset.tab === 'guests') loadGuests();
    history.replaceState(null, '', '#' + b.dataset.tab);
  }));

  /* ---------- overview */
  async function loadStats() {
    try { stats = await api('/api/admin/stats'); } catch (e) { return; }
    const s = stats;
    const T = (v, l, sub, c) => `<div class="tile" style="--c:${c || 'var(--rose)'}"><div class="v">${v}</div><div class="l">${l}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
    $('#tiles').innerHTML = [
      T(s.invitations, 'Personal invitations', 'guests & families'),
      T(s.reservedSeats, 'Reserved seats'),
      T(s.opened, 'Invitations opened', `${pct(s.openRate)} opening rate`, 'var(--plum)'),
      T(s.curtainOpened, 'Clicked “Open Invitation”', `${s.openClicks.total} clicks in total`, 'var(--plum)'),
      T(s.accepted, 'Confirmed', `${pct(s.responseRate)} response rate`, 'var(--green)'),
      T(s.declined, 'Declined', '', 'var(--red)'),
      T(s.pending, 'Not responded', `${s.openedNoReply} opened but silent`, 'var(--amber)'),
      T(s.totalAttendees, 'Confirmed attendees', s.general.responses ? `incl. ${s.general.attendees} via general link` : 'people attending', 'var(--green)'),
      T(s.remainingSeats, s.remainingBasis === 'capacity' ? 'Seats left (venue capacity)' : 'Reserved seats not yet confirmed', s.remainingBasis === 'capacity' ? `capacity ${s.capacity}` : 'set venue capacity in Invitation tab', 'var(--gray)'),
      T(pct(s.conversion), 'RSVP conversion', 'opened links that replied', 'var(--rasp)'),
    ].join('');
    $('#updated').textContent = 'Updated ' + new Date(s.generatedAt).toLocaleTimeString('en-GB') + ' · refreshes every 30s';
    $('#engage').innerHTML = `<div class="kv">
      <span>Total page views (all visits)</span><b>${s.views.total}</b>
      <span>— on personal links</span><b>${s.views.personal}</b>
      <span>— on the general link</span><b>${s.views.general}</b>
      <span class="sep"></span>
      <span>Unique personal links opened</span><b>${s.opened} of ${s.invitations}</b>
      <span>Repeat visits on personal links</span><b>${s.views.repeat}</b>
      <span>“Open Invitation” clicks (all)</span><b>${s.openClicks.total}</b>
      <span>Guests who clicked “Open Invitation”</span><b>${s.curtainOpened}</b>
      <span class="sep"></span>
      <span>RSVPs submitted (personal links)</span><b>${s.accepted + s.declined}</b>
      <span>Replies via general link</span><b>${s.general.responses}</b>
      <span>RSVP updates made by guests</span><b>${s.rsvpUpdates}</b>
    </div>`;
    drawCharts(s);
    if (!guests.length) await loadGuests(true);
    const nud = guests.filter((g) => g.rsvp_status === 'pending' && g.open_count > 0 && g.category !== 'general').sort((a, b) => (b.last_opened_at || '').localeCompare(a.last_opened_at || ''));
    $('#nudge').innerHTML = nud.length ? nud.map((g) => `<div class="li"><i class="dot amber"></i><div class="grow"><b>${esc(g.name)}</b><div class="muted small">opened ${g.open_count}× · last ${fmt(g.last_opened_at)}</div></div>${g.phone ? `<a class="b sm" target="_blank" rel="noopener" href="${esc(waLink(g))}">WhatsApp</a>` : ''}</div>`).join('') : '<p class="muted small">No one yet.</p>';
    const label = { view: 'opened their invitation', view_general: 'Someone opened the general link', open: 'clicked “Open Invitation”', open_general: 'Someone clicked “Open Invitation” on the general link', rsvp: 'replied', rsvp_update: 'updated their reply' };
    $('#recent').innerHTML = s.recent.length ? s.recent.map((e) => `<div class="li"><div class="grow">${e.name ? `<b>${esc(e.name)}</b> ${label[e.type] || e.type}` : label[e.type] || e.type}</div><span class="t">${fmt(e.ts)}</span></div>`).join('') : '<p class="muted small">No activity yet. Share your first links!</p>';
  }
  function drawCharts(s) {
    if (!window.Chart) return;
    Chart.defaults.font.family = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
    Chart.defaults.color = '#7a6a6e';
    const mk = (id, cfg) => { if (charts[id]) { charts[id].data = cfg.data; charts[id].update('none'); } else charts[id] = new Chart($(id), cfg); };
    const days = s.days.map((d) => new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
    mk('#ch-days', { type: 'line', data: { labels: days, datasets: [
      { label: 'Page views', data: s.days.map((d) => d.views), borderColor: '#AD606D', backgroundColor: 'rgba(173,96,109,.12)', fill: true, tension: .35 },
      { label: 'Links opened for the first time', data: s.days.map((d) => d.firstOpens), borderColor: '#90234F', tension: .35 },
      { label: 'RSVPs', data: s.days.map((d) => d.rsvps), borderColor: '#2e8b57', tension: .35 },
    ] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } } });
    mk('#ch-status', { type: 'doughnut', data: { labels: ['Confirmed', 'Declined', 'Opened, no reply', 'Not opened'], datasets: [{ data: [s.accepted, s.declined, s.openedNoReply, s.pending - s.openedNoReply], backgroundColor: ['#2e8b57', '#c0392b', '#d99a1c', '#c9c2c4'], borderWidth: 2 }] }, options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom' } } } });
    const cats = ['aya', 'taher', 'general'].map((c) => s.byCat.find((x) => x.category === c) || { n: 0, seats: 0, attendees: 0, declined: 0 });
    mk('#ch-cat', { type: 'bar', data: { labels: ['Aya’s guests', 'Taher’s guests', 'General link'], datasets: [
      { label: 'Reserved seats', data: cats.map((c) => c.seats || 0), backgroundColor: '#e8cfd3' },
      { label: 'Confirmed attendees', data: cats.map((c) => c.attendees || 0), backgroundColor: '#590D20' },
    ] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } } });
  }

  /* ---------- guests */
  async function loadGuests(silent) {
    try { guests = await api('/api/admin/guests'); } catch (e) { return; }
    if (!silent) renderGuests();
  }
  ['#q', '#f-status', '#f-cat', '#f-sort'].forEach((s) => $(s).addEventListener('input', renderGuests));
  function renderGuests() {
    const q = $('#q').value.trim().toLowerCase(), st = $('#f-status').value, cat = $('#f-cat').value, sort = $('#f-sort').value;
    let list = guests.filter((g) => {
      if (cat && g.category !== cat) return false;
      if (st === 'accepted' || st === 'declined') { if (g.rsvp_status !== st) return false; }
      if (st === 'opened' && !(g.rsvp_status === 'pending' && g.open_count > 0)) return false;
      if (st === 'unopened' && !(g.rsvp_status === 'pending' && !g.open_count)) return false;
      if (q && ![g.name, g.phone, g.notes, g.rsvp_message, g.rsvp_name].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    const order = { green: 0, amber: 1, gray: 2, red: 3 };
    const by = {
      name: (a, b) => a.name.localeCompare(b.name), recent: (a, b) => b.id - a.id, seats: (a, b) => b.seats - a.seats,
      opened: (a, b) => (b.last_opened_at || '').localeCompare(a.last_opened_at || ''), rsvp: (a, b) => (b.rsvp_updated_at || '').localeCompare(a.rsvp_updated_at || ''),
      status: (a, b) => order[statusOf(a)] - order[statusOf(b)] || a.name.localeCompare(b.name),
    };
    list.sort(by[sort]);
    const seats = list.reduce((n, g) => n + g.seats, 0), att = list.reduce((n, g) => n + (g.rsvp_status === 'accepted' ? g.rsvp_count : 0), 0);
    $('#g-count').textContent = `${list.length} of ${guests.length} invitations · ${seats} reserved seats · ${att} confirmed attendees`;
    $('#gt tbody').innerHTML = list.length ? list.map((g) => {
      const s = statusOf(g);
      return `<tr data-id="${g.id}">
        <td><i class="dot ${s}" title="${statusText[s]}"></i></td>
        <td><div class="nm">${esc(g.name)}</div><div class="sub">${esc(g.phone || '')}${g.notes ? ' · ' + esc(g.notes) : ''}${!g.personalize ? ' · not personalised' : ''}${g.lang === 'ar' ? ' · <b>العربية</b>' : ''}</div></td>
        <td data-l="Side">${CAT[g.category]}</td>
        <td data-l="Seats">${g.seats}</td>
        <td data-l="Opened">${g.open_count ? `<b>${g.open_count}×</b><div class="sub">first ${fmt(g.first_opened_at)}<br>last ${fmt(g.last_opened_at)}</div>${g.curtain_opened_at ? '<div class="sub">✓ opened the curtains</div>' : ''}` : '<span class="sub">Not opened</span>'}</td>
        <td data-l="RSVP"><span class="pill ${s}">${statusText[s]}</span>${g.rsvp_status === 'accepted' ? `<div class="sub">${g.rsvp_count} of ${g.seats} attending</div>` : ''}${g.rsvp_at ? `<div class="sub">${fmt(g.rsvp_updated_at || g.rsvp_at)}${g.rsvp_source === 'admin' ? ' · set by you' : ''}</div>` : ''}${g.rsvp_name && g.rsvp_name !== g.name ? `<div class="sub">as “${esc(g.rsvp_name)}”</div>` : ''}</td>
        <td data-l="Message" class="msg">${esc(g.rsvp_message || '')}</td>
        <td><div class="acts"><button class="b sm" data-a="copy">Copy link</button>${g.phone ? `<a class="b sm" target="_blank" rel="noopener" href="${esc(waLink(g))}">WhatsApp</a>` : `<a class="b sm" target="_blank" rel="noopener" href="${esc(waLink(g))}" title="Choose the chat in WhatsApp">WhatsApp…</a>`}<button class="b sm" data-a="edit">Edit</button></div></td>
      </tr>`;
    }).join('') : `<tr><td colspan="8" class="muted" style="padding:30px;text-align:center">${guests.length ? 'No guests match these filters.' : 'No guests yet — add one or import your list.'}</td></tr>`;
  }
  $('#gt').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const g = guests.find((x) => x.id == b.closest('tr').dataset.id);
    if (b.dataset.a === 'copy') copy(link(g));
    if (b.dataset.a === 'edit') openGuest(g);
  });
  $('#btn-add').onclick = () => openGuest(null);

  function openGuest(g) {
    const d = $('#dlg-guest'), f = $('#guest-form');
    const isNew = !g; g = g || { name: '', category: 'aya', seats: 1, phone: '', notes: '', personalize: 1, rsvp_status: 'pending', rsvp_count: 0, rsvp_message: '' };
    f.innerHTML = `<div class="hd"><h3 style="margin:0">${isNew ? 'Add guest' : 'Edit guest'}</h3><button class="b sm" value="cancel" formnovalidate>✕</button></div>
      <div class="bd">
        <label>Guest or family name<input name="name" required maxlength="120" value="${esc(g.name)}" placeholder="e.g. Sarah, or The Hassan Family"></label>
        <div class="fg" style="grid-template-columns:1fr 1fr">
          <label>Side<select name="category"><option value="aya">Aya’s guests</option><option value="taher">Taher’s guests</option><option value="general">General link</option></select></label>
          <label>Reserved seats<input name="seats" type="number" min="1" max="50" value="${g.seats}"></label>
        </div>
        <label>WhatsApp number <span class="muted small">(with country code, e.g. +201001234567)</span><input name="phone" inputmode="tel" value="${esc(g.phone || '')}"></label>
        <label>Invitation language<select name="lang"><option value="en">English</option><option value="ar">العربية — Arabic</option></select></label>
        <label>Private note<input name="notes" maxlength="500" value="${esc(g.notes || '')}"></label>
        <label class="check"><input type="checkbox" name="personalize" ${g.personalize ? 'checked' : ''}> Show the guest’s name on the invitation</label>
        ${isNew ? '' : `<div class="panel" style="margin:0;background:#fcf9f7">
          <h3>RSVP (manual update)</h3>
          <div class="fg" style="grid-template-columns:1fr 1fr">
            <label>Status<select name="rsvp_status"><option value="pending">No response</option><option value="accepted">Confirmed</option><option value="declined">Declined</option></select></label>
            <label>Attending<input name="rsvp_count" type="number" min="1" max="${g.seats}" value="${g.rsvp_count || g.seats}"></label>
          </div>
          <label>Message<textarea name="rsvp_message" rows="2">${esc(g.rsvp_message || '')}</textarea></label>
          <div class="copyrow"><input readonly value="${esc(link(g))}"><button type="button" class="b" data-x="copy">Copy</button></div>
        </div>`}
      </div>
      <div class="ft">${isNew ? '<span></span>' : `<div class="r"><button type="button" class="b sm danger" data-x="del">Delete</button><button type="button" class="b sm" data-x="newlink" title="Old link stops working">New link</button><button type="button" class="b sm" data-x="reset">Reset open tracking</button></div>`}
        <div class="r"><button class="b" value="cancel" formnovalidate>Cancel</button><button class="b primary" value="save">Save</button></div></div>`;
    f.category.value = g.category; f.lang.value = g.lang || 'en';
    if (!isNew) f.rsvp_status.value = g.rsvp_status;
    f.onclick = async (e) => {
      const x = e.target.dataset.x; if (!x) return;
      try {
        if (x === 'copy') return copy(link(g));
        if (x === 'del') { if (!confirm(`Delete ${g.name}? Their link will stop working and their reply will be removed.`)) return; await api(`/api/admin/guests/${g.id}`, { method: 'DELETE' }); toast('Guest deleted'); }
        if (x === 'newlink') { if (!confirm('Create a new link? The current link will stop working.')) return; await api(`/api/admin/guests/${g.id}/new-link`, { method: 'POST' }); toast('New link created'); }
        if (x === 'reset') { await api(`/api/admin/guests/${g.id}/reset-tracking`, { method: 'POST' }); toast('Open tracking reset'); }
        d.close(); await loadGuests();
      } catch (er) { toast(er.message, true); }
    };
    f.onsubmit = async (e) => {
      if (e.submitter && e.submitter.value !== 'save') return;
      e.preventDefault();
      const body = { name: f.name.value, category: f.category.value, seats: f.seats.value, phone: f.phone.value, notes: f.notes.value, personalize: f.personalize.checked, lang: f.lang.value };
      if (!isNew) Object.assign(body, { rsvp_status: f.rsvp_status.value, rsvp_count: f.rsvp_count.value, rsvp_message: f.rsvp_message.value });
      try {
        const saved = isNew ? await api('/api/admin/guests', { method: 'POST', body }) : await api(`/api/admin/guests/${g.id}`, { method: 'PUT', body });
        d.close(); await loadGuests(); toast(isNew ? 'Guest added — link ready to share' : 'Saved');
        if (isNew) copy(link(saved));
      } catch (er) { toast(er.message, true); }
    };
    d.showModal();
  }

  /* ---------- import */
  $('#btn-import').onclick = () => {
    const d = $('#dlg-import');
    $('#import-body').innerHTML = `<div class="hd"><h3 style="margin:0">Import guest list</h3><button class="b sm" data-close>✕</button></div>
      <div class="bd"><p class="muted small">Upload an Excel (.xlsx) or CSV file. The first row should contain column names. Recognised columns: <b>Name</b> (required), <b>Category</b>/Side (Aya or Taher), <b>Seats</b>, <b>Language</b> (English or Arabic), <b>Phone</b>, <b>Notes</b>.</p>
      <p><a href="/api/admin/template.xlsx">Download a ready-made template</a></p>
      <input type="file" id="imp-file" accept=".xlsx,.xls,.csv"><div id="imp-prev"></div></div>
      <div class="ft"><span></span><div class="r"><button class="b" data-close>Cancel</button><button class="b primary" id="imp-go" disabled>Import</button></div></div>`;
    let rows = [];
    $$('[data-close]', d).forEach((b) => (b.onclick = () => d.close()));
    $('#imp-file').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        const pick = (r, keys) => { for (const k of Object.keys(r)) { const n = k.toLowerCase().trim(); if (keys.some((x) => n === x || n.includes(x))) return r[k]; } return ''; };
        rows = raw.map((r) => ({
          name: String(pick(r, ['name', 'guest', 'الاسم', 'اسم'])).trim(),
          category: String(pick(r, ['category', 'side', 'group', 'الجهة'])).trim(),
          seats: parseInt(pick(r, ['seats', 'seat', 'guests', 'count', 'number', 'عدد']), 10) || 1,
          phone: String(pick(r, ['phone', 'mobile', 'whatsapp', 'tel', 'رقم', 'موبايل'])).trim(),
          notes: String(pick(r, ['note', 'comment', 'ملاحظ'])).trim(),
          lang: String(pick(r, ['language', 'lang', 'اللغة', 'لغة'])).trim(),
        })).filter((r) => r.name);
        const side = (c) => (/taher|groom|طاهر/i.test(c) ? 'Taher' : 'Aya');
        $('#imp-prev').innerHTML = rows.length ? `<p><b>${rows.length}</b> guests found (${rows.reduce((n, r) => n + r.seats, 0)} seats). First rows:</p>
          <table class="preview-tbl"><tr><th>Name</th><th>Side</th><th>Seats</th><th>Language</th><th>Phone</th></tr>${rows.slice(0, 8).map((r) => `<tr><td>${esc(r.name)}</td><td>${side(r.category)}</td><td>${r.seats}</td><td>${/^(ar|arabic|عرب|ع)/i.test(r.lang) ? 'Arabic' : 'English'}</td><td>${esc(r.phone)}</td></tr>`).join('')}</table>
          <p class="muted small">Rows without a recognisable side are added to Aya’s guests — you can change them afterwards.</p>` : '<p class="form-err">No rows with a name were found. Check that the first row has a “Name” column.</p>';
        $('#imp-go').disabled = !rows.length;
      } catch (er) { $('#imp-prev').innerHTML = `<p class="form-err">Could not read this file: ${esc(er.message)}</p>`; }
    };
    $('#imp-go').onclick = async () => {
      try { const r = await api('/api/admin/guests/bulk', { method: 'POST', body: { rows } }); d.close(); toast(`Imported ${r.added} guests`); await loadGuests(); }
      catch (er) { toast(er.message, true); }
    };
    d.showModal();
  };

  /* ---------- content editor */
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const set = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
  const inp = (path, label, type = 'text', extra = '') => `<label>${label}<input data-p="${path}" type="${type}" value="${esc(get(content, path))}" ${extra}></label>`;
  const area = (path, label, rows = 3, cls = 'full') => `<label class="${cls}">${label}<textarea data-p="${path}" rows="${rows}">${esc(get(content, path))}</textarea></label>`;
  const paras = (path, label) => `<label class="full">${label} <span class="muted small">(blank line between paragraphs)</span><textarea data-paras="${path}" rows="6">${esc(get(content, path).join('\n\n'))}</textarea></label>`;
  const chk = (path, label) => `<label class="check"><input type="checkbox" data-p="${path}" ${get(content, path) ? 'checked' : ''}> ${label}</label>`;

  async function loadContent() {
    const r = await api('/api/admin/content');
    content = r.draft; published = r.published; setDirty(r.dirty);
    renderContent(); renderMedia();
    $('#general-link').value = ORIGIN + '/';
    $('#general-link-ar').value = ORIGIN + '/ar';
    $('#general-link-en').value = ORIGIN + '/en';
  }
  function setDirty(d) { const c = $('#draft-state'); c.textContent = d ? 'Unpublished changes' : 'Live & up to date'; c.classList.toggle('dirty', !!d); $('#btn-publish').disabled = !d; }
  let saveT;
  function queueSave() { clearTimeout(saveT); $('#draft-state').textContent = 'Saving…'; saveT = setTimeout(saveDraft, 600); }
  async function saveDraft() {
    try { const r = await api('/api/admin/content', { method: 'PUT', body: { draft: content } }); setDirty(r.dirty); }
    catch (e) { toast(e.message, true); $('#draft-state').textContent = 'Not saved'; }
  }

  function renderContent() {
    const c = content;
    const secNames = { saveDate: 'Save the Date (hero)', invitation: 'Invitation message', couple: 'Bride & groom', gallery: 'Photo gallery', reception: 'Reception details', countdown: 'Countdown', calendar: 'Calendar', timeline: 'Timeline', venue: 'Venue & map', rsvp: 'RSVP form', closing: 'Closing message' };
    $('#content-form').innerHTML = `
    <div class="fs"><h3>Couple &amp; families</h3><div class="fg">
      ${inp('couple.groom', 'Groom (short name)')}${inp('couple.bride', 'Bride (short name)')}
      ${inp('couple.groomFull', 'Groom full name')}${inp('couple.brideFull', 'Bride full name')}
      ${inp('couple.groomFamily', 'Groom’s family')}${inp('couple.brideFamily', 'Bride’s family')}
      ${inp('couple.groomParent', 'Groom’s parent(s)')}${inp('couple.brideParent', 'Bride’s parent(s)')}
      ${inp('couple.monogramLeft', 'Monogram letter 1', 'text', 'maxlength="2"')}${inp('couple.monogramRight', 'Monogram letter 2', 'text', 'maxlength="2"')}
    </div></div>

    <div class="fs"><h3>Wedding details</h3><div class="fg">
      ${inp('event.date', 'Wedding date', 'date')}${inp('event.start', 'Starts (Cairo time)', 'time')}${inp('event.end', 'Ends', 'time')}
      ${inp('event.venue', 'Venue')}${inp('event.address', 'Address')}
      ${inp('event.lat', 'Map latitude', 'number', 'step="any"')}${inp('event.lng', 'Map longitude', 'number', 'step="any"')}
      ${inp('event.rsvpDeadline', 'RSVP deadline', 'date')}${inp('event.capacity', 'Venue capacity (optional)', 'number', 'min="0"')}
      ${inp('event.dressCode', 'Dress code (optional)', 'text', 'placeholder="e.g. Black tie"')}
    </div><p class="muted small">Tip: to get map coordinates, right-click the venue in Google Maps and click the numbers at the top of the menu.</p></div>

    <div class="fs"><h3>Opening screen &amp; headings</h3><div class="fg">
      ${inp('texts.openingKicker', 'Opening line')}${inp('texts.openButton', 'Button text')}
      ${inp('texts.heroKicker', 'Hero kicker')}${inp('texts.heroTagline', 'Hero tagline')}${inp('texts.heroLine', 'Hero closing line')}
      ${inp('texts.invitationTitle', 'Invitation heading')}${inp('texts.familiesTitle', 'Families line')}${inp('texts.coupleTitle', 'Couple heading')}
      ${inp('texts.galleryTitle', 'Gallery heading')}${inp('texts.receptionTitle', 'Reception heading')}${inp('texts.countdownTitle', 'Countdown heading')}
      ${inp('texts.calendarTitle', 'Calendar heading')}${inp('texts.timelineTitle', 'Timeline heading')}${inp('texts.venueTitle', 'Venue heading')}
    </div></div>

    <div class="fs"><h3>Invitation message</h3><div class="fg">
      ${paras('texts.invitation', 'Message')}
    </div></div>

    <div class="fs"><h3>Personalised greeting</h3>
      ${chk('personalization.enabled', 'Show each guest’s name on their personal invitation')}
      <div class="fg">${inp('texts.personalGreeting', 'Greeting (1 seat)')}${inp('texts.personalGreetingPlural', 'Greeting (2+ seats)')}</div>
      <p class="muted small">Use {name} for the guest’s name and {seats} for the number of seats. Individual guests can also be set to “not personalised” in the Guests tab.</p>
    </div>

    <div class="fs"><h3>Timeline <button type="button" class="b sm" id="tl-add">+ Add moment</button></h3><div id="tl-rows"></div></div>

    <div class="fs"><h3>RSVP</h3><div class="fg">
      ${inp('texts.rsvpTitle', 'RSVP heading')}${inp('texts.rsvpIntro', 'Intro ({deadline} = deadline)')}
      ${area('texts.rsvpThanksAccept', 'Thank-you message (accepts)', 2, '')}${area('texts.rsvpThanksDecline', 'Thank-you message (declines)', 2, '')}
      ${inp('rsvp.generalMaxSeats', 'Max seats via general link', 'number', 'min="1" max="20"')}
    </div>
      ${chk('rsvp.allowUpdates', 'Let guests change their reply')}
      ${chk('rsvp.closeAfterDeadline', 'Close replies after the deadline')}
      ${chk('rsvp.allowGeneral', 'Allow replies from the general link (without a personal link)')}
    </div>

    <div class="fs"><h3>Closing message</h3><div class="fg">${paras('texts.closing', 'Closing')}${inp('texts.signoff', 'Sign-off')}</div></div>

    <div class="fs"><h3>WhatsApp message</h3><div class="fg">${area('whatsapp.template', 'Message sent with each link ({name}, {link}, {seats})', 5)}</div></div>

    <div class="fs ar-fs"><h3>Arabic version · النسخة العربية</h3>
      <p class="muted small">Guests set to Arabic, and the <b>/ar</b> link, see these texts in a right-to-left layout with Arabic calligraphy. Any field left empty uses the English text. Use {name}, {seats}, {deadline} and {link} the same way as in English.</p>
      <div class="fg"><label>General link (/) opens in<select data-p="defaultLang"><option value="en" ${c.defaultLang !== 'ar' ? 'selected' : ''}>English</option><option value="ar" ${c.defaultLang === 'ar' ? 'selected' : ''}>العربية</option></select></label></div>
      <h3 style="margin-top:16px">العروسان والعائلتان</h3><div class="fg ar">
        ${inp('ar.couple.groom', 'Groom (short)')}${inp('ar.couple.bride', 'Bride (short)')}${inp('ar.couple.groomFull', 'Groom full name')}${inp('ar.couple.brideFull', 'Bride full name')}
        ${inp('ar.couple.groomFamily', 'Groom’s family')}${inp('ar.couple.brideFamily', 'Bride’s family')}${inp('ar.couple.groomParent', 'Groom’s parent(s)')}${inp('ar.couple.brideParent', 'Bride’s parent(s)')}
        ${inp('ar.event.venue', 'Venue')}${inp('ar.event.address', 'Address')}${inp('ar.event.dressCode', 'Dress code (optional)')}
      </div>
      <h3 style="margin-top:16px">العناوين والنصوص</h3><div class="fg ar">
        ${inp('ar.texts.openingKicker', 'Opening line')}${inp('ar.texts.openButton', 'Button text')}${inp('ar.texts.heroKicker', 'Hero kicker')}${inp('ar.texts.heroTagline', 'Hero tagline')}${inp('ar.texts.heroLine', 'Hero closing line')}
        ${inp('ar.texts.invitationTitle', 'Invitation heading')}${inp('ar.texts.familiesTitle', 'Families line')}${inp('ar.texts.coupleTitle', 'Couple heading')}${inp('ar.texts.galleryTitle', 'Gallery heading')}
        ${inp('ar.texts.receptionTitle', 'Reception heading')}${inp('ar.texts.countdownTitle', 'Countdown heading')}${inp('ar.texts.calendarTitle', 'Calendar heading')}${inp('ar.texts.timelineTitle', 'Timeline heading')}${inp('ar.texts.venueTitle', 'Venue heading')}
        ${paras('ar.texts.invitation', 'Invitation message')}
        ${inp('ar.texts.personalGreeting', 'Greeting (1 seat)')}${inp('ar.texts.personalGreetingPlural', 'Greeting (2+ seats)')}
        ${inp('ar.texts.rsvpTitle', 'RSVP heading')}${inp('ar.texts.rsvpIntro', 'RSVP intro')}
        ${area('ar.texts.rsvpThanksAccept', 'Thank-you (accepts)', 2, '')}${area('ar.texts.rsvpThanksDecline', 'Thank-you (declines)', 2, '')}
        ${paras('ar.texts.closing', 'Closing')}${inp('ar.texts.signoff', 'Sign-off')}
      </div>
      <h3 style="margin-top:16px">برنامج الأمسية</h3><div class="fg ar">
        ${c.timeline.map((t, i) => `<label>${esc(t.title)}<input data-p="ar.timeline.${i}" value="${esc((c.ar.timeline || [])[i] || '')}"></label>`).join('')}
      </div>
      <h3 style="margin-top:16px">رسالة واتساب</h3><div class="fg ar">${area('ar.whatsapp.template', 'Message for guests set to Arabic', 5)}</div>
    </div>

    <div class="fs"><h3>Sections</h3><div class="fg">${Object.keys(secNames).map((k) => chk('sections.' + k, secNames[k])).join('')}</div></div>

    <div class="fs"><h3>Colours <button type="button" class="b sm" id="col-reset">Reset to wedding palette</button></h3><div class="colors">
      ${[['burgundy', 'Deep Burgundy'], ['plum', 'Berry Plum'], ['rose', 'Dusty Rose'], ['raspberry', 'Raspberry Pink'], ['ivory', 'Ivory']].map(([k, l]) => `<label>${l}<input type="color" data-p="theme.${k}" value="${esc(c.theme[k])}"></label>`).join('')}
    </div></div>

    <div class="fs"><h3>Decoration &amp; motion</h3><div class="fg">
      ${chk('decor.curtains', 'Satin curtains on the opening screen')}${chk('decor.florals', 'Floral arrangements')}
      ${chk('decor.petals', 'Floating petals')}${chk('decor.parallax', 'Parallax movement')}
    </div><p class="muted small">Guests whose phones are set to “reduce motion” automatically get a calmer version.</p></div>

    <div class="fs"><h3>Start over</h3><p class="muted small">Restore all texts, timeline and settings to the original version (photos and music are kept). This only changes the draft until you publish.</p><button type="button" class="b danger" id="reset-def">Restore original texts</button> <button type="button" class="b" id="discard">Discard unpublished changes</button></div>`;
    renderTimeline();
    $('#tl-add').onclick = () => { content.timeline.push({ time: '22:00', title: 'New moment', icon: 'celebrate' }); renderContent(); queueSave(); };
    $('#col-reset').onclick = () => { content.theme = { burgundy: '#590D20', plum: '#90234F', rose: '#AD606D', raspberry: '#C13568', ivory: '#F5EDE4' }; renderContent(); queueSave(); };
    $('#reset-def').onclick = async () => { if (!confirm('Restore the original texts and settings in the draft?')) return; const r = await api('/api/admin/reset-defaults', { method: 'POST' }); content = r.draft; renderContent(); renderMedia(); queueSave(); };
    $('#discard').onclick = async () => { if (!confirm('Discard all unpublished changes?')) return; const r = await api('/api/admin/discard', { method: 'POST' }); content = r.draft; renderContent(); renderMedia(); setDirty(false); toast('Draft reset to the live version'); };
  }
  function renderTimeline() {
    $('#tl-rows').innerHTML = content.timeline.map((t, i) => `<div class="tlrow" data-i="${i}">
      <input type="time" data-tl="time" value="${esc(t.time)}"><input data-tl="title" value="${esc(t.title)}">
      <select data-tl="icon">${Object.entries(ICON_OPTS).map(([k, l]) => `<option value="${k}" ${k === t.icon ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <div class="rowacts"><button type="button" class="b sm" data-m="-1" title="Move up">↑</button><button type="button" class="b sm" data-m="1" title="Move down">↓</button><button type="button" class="b sm danger" data-m="x" title="Remove">✕</button></div></div>`).join('');
  }
  $('#content-form').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.p) {
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.type === 'number' && t.dataset.p !== 'event.capacity') v = v === '' ? '' : Number(v);
      set(content, t.dataset.p, v); queueSave();
    } else if (t.dataset.paras) {
      set(content, t.dataset.paras, t.value.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)); queueSave();
    } else if (t.dataset.tl) {
      content.timeline[+t.closest('.tlrow').dataset.i][t.dataset.tl] = t.value; queueSave();
    }
  });
  $('#content-form').addEventListener('click', (e) => {
    const m = e.target.dataset.m; if (!m) return;
    const i = +e.target.closest('.tlrow').dataset.i, tl = content.timeline;
    const at = content.ar.timeline || (content.ar.timeline = []);
    if (m === 'x') { tl.splice(i, 1); at.splice(i, 1); }
    else { const j = i + +m; if (j < 0 || j >= tl.length) return; [tl[i], tl[j]] = [tl[j], tl[i]]; [at[i], at[j]] = [at[j] || '', at[i] || '']; }
    renderContent(); queueSave();
  });

  $('#btn-publish').onclick = async () => {
    clearTimeout(saveT); await saveDraft();
    try { await api('/api/admin/publish', { method: 'POST' }); published = JSON.parse(JSON.stringify(content)); setDirty(false); toast('Published — guests now see the latest version'); }
    catch (e) { toast(e.message, true); }
  };

  /* ---------- media */
  async function upload(file, kind) {
    const fd = new FormData(); fd.append('file', file);
    toast(`Uploading ${file.name}…`);
    return api(`/api/admin/upload?kind=${kind}`, { method: 'POST', body: fd });
  }
  function renderMedia() {
    const c = content;
    // music
    const m = c.music;
    $('#music-box').innerHTML = `<div class="musicrow">
      ${m.file ? `<div><b>${esc(m.title || 'Current song')}</b><audio controls preload="metadata" src="/media/${esc(m.file)}"></audio></div>` : '<p class="muted small">No song uploaded yet. Upload an MP3 or M4A you have permission to use (max 30 MB).</p>'}
      <div class="actions"><label class="b primary file">${m.file ? 'Replace song' : 'Upload song'}<input type="file" id="up-music" accept=".mp3,.m4a,.aac,audio/mpeg,audio/mp4"></label>${m.file ? '<button class="b danger" id="rm-music">Remove</button>' : ''}</div>
      <label>Song title (for your reference)<input id="m-title" value="${esc(m.title)}"></label>
      <label>Volume: <span id="vol-l">${Math.round(m.volume * 100)}%</span><input type="range" id="m-vol" min="0.05" max="1" step="0.05" value="${m.volume}"></label>
      <label class="check"><input type="checkbox" id="m-on" ${m.enabled ? 'checked' : ''}> Play music when the guest opens the invitation</label>
      <label class="check"><input type="checkbox" id="m-loop" ${m.loop ? 'checked' : ''}> Loop the song</label>
      <p class="muted small">Music starts when the guest taps “Open Invitation”. Phones never allow sound before a tap, so this is the earliest possible moment. Guests can pause it with the floating music button.</p></div>`;
    $('#up-music').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await upload(f, 'music'); content.music.file = r.file; if (!content.music.title) content.music.title = f.name.replace(/\.[^.]+$/, ''); renderMedia(); queueSave(); toast('Song uploaded — publish to go live'); } catch (er) { toast(er.message, true); } };
    const rm = $('#rm-music'); if (rm) rm.onclick = () => { content.music.file = ''; renderMedia(); queueSave(); };
    $('#m-title').oninput = (e) => { content.music.title = e.target.value; queueSave(); };
    $('#m-vol').oninput = (e) => { content.music.volume = +e.target.value; $('#vol-l').textContent = Math.round(e.target.value * 100) + '%'; const a = $('#music-box audio'); if (a) a.volume = +e.target.value; queueSave(); };
    $('#m-on').onchange = (e) => { content.music.enabled = e.target.checked; queueSave(); };
    $('#m-loop').onchange = (e) => { content.music.loop = e.target.checked; queueSave(); };

    // portraits
    const pslot = (key, label, val, kind, wide) => `<div class="portrait${wide ? ' wide' : ''}">${val ? `<img src="/media/${esc(val)}" alt="">` : `<div class="empty">No image</div>`}<b>${label}</b><div class="actions" style="justify-content:center;margin-top:6px"><label class="b sm file">${val ? 'Replace' : 'Upload'}<input type="file" data-slot="${key}" data-kind="${kind}" accept=".jpg,.jpeg,.png,.webp"></label>${val ? `<button class="b sm danger" data-clear="${key}">Remove</button>` : ''}</div></div>`;
    $('#portraits').innerHTML = pslot('couplePhotos.groom', c.couple.groomFull, c.couplePhotos.groom, 'photo') + pslot('couplePhotos.bride', c.couple.brideFull, c.couplePhotos.bride, 'photo');
    $('#decor-box').innerHTML = pslot('decor.floralImage', 'Corner floral (PNG)', c.decor.floralImage, 'decor', true) + pslot('decor.ogImage', 'WhatsApp preview image', c.decor.ogImage, 'og', true);
    $$('[data-slot]').forEach((i) => (i.onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await upload(f, i.dataset.kind); set(content, i.dataset.slot, r.file); renderMedia(); queueSave(); toast('Uploaded — publish to go live'); } catch (er) { toast(er.message, true); } }));
    $$('[data-clear]').forEach((b) => (b.onclick = () => { set(content, b.dataset.clear, ''); renderMedia(); queueSave(); }));

    // gallery
    $('#photos').innerHTML = c.photos.length ? c.photos.map((p, i) => `<div class="ph" data-i="${i}"><img src="/media/${esc(p.file)}" alt="" loading="lazy"><div class="pb"><input placeholder="Caption (optional)" data-cap value="${esc(p.caption || '')}"><div class="rowacts"><span><button class="b sm" data-pm="-1">←</button> <button class="b sm" data-pm="1">→</button></span><button class="b sm danger" data-pm="x">Remove</button></div></div></div>`).join('') : '<p class="muted small">No photos yet.</p>';
  }
  $('#up-photos').onchange = async (e) => {
    for (const f of Array.from(e.target.files)) {
      try { const r = await upload(f, 'photo'); content.photos.push({ file: r.file, caption: '' }); } catch (er) { toast(`${f.name}: ${er.message}`, true); }
    }
    e.target.value = ''; renderMedia(); queueSave(); toast('Photos added — publish to go live');
  };
  $('#photos').addEventListener('input', (e) => { if (e.target.dataset.cap !== undefined) { content.photos[+e.target.closest('.ph').dataset.i].caption = e.target.value; queueSave(); } });
  $('#photos').addEventListener('click', (e) => {
    const m = e.target.dataset.pm; if (!m) return;
    const i = +e.target.closest('.ph').dataset.i, P = content.photos;
    if (m === 'x') P.splice(i, 1); else { const j = i + +m; if (j < 0 || j >= P.length) return; [P[i], P[j]] = [P[j], P[i]]; }
    renderMedia(); queueSave();
  });
  $$('[data-copy]').forEach((b) => (b.onclick = () => copy($(b.dataset.copy).value)));

  /* ---------- boot */
  let timer;
  async function start() {
    $('#login').hidden = true; $('#app').hidden = false;
    await loadContent();
    await loadGuests(true);
    const tab = (location.hash || '#overview').slice(1);
    const btn = $(`.tabs button[data-tab="${tab}"]`) || $('.tabs button');
    btn.click();
    clearInterval(timer);
    timer = setInterval(() => { if (document.hidden) return; if (!$('[data-panel=overview]').hidden) loadStats(); else if (!$('[data-panel=guests]').hidden && !$('#dlg-guest').open) loadGuests(); }, 30000);
  }
  (async () => {
    const r = await fetch('/api/admin/me').then((x) => x.json()).catch(() => ({}));
    if (r.admin) start(); else showLogin();
  })();
})();
