// End-to-end API checks. Run against a server started with a throwaway DATA_DIR:
//   DATA_DIR=/tmp/wtest ADMIN_PASSWORD=testpass123 PORT=3100 node server.js &
//   BASE=http://localhost:3100 PASS=testpass123 node tests/api.test.js [song.mp3] [photo.jpg]
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3100';
const PASS = process.env.PASS || 'testpass123';
let cookie = '', passed = 0, failed = 0;
const ok = (cond, msg) => { if (cond) { passed++; console.log('  ✓', msg); } else { failed++; console.log('  ✗', msg); } };
async function call(path, { method = 'GET', body, admin = true, raw = false, headers = {} } = {}) {
  const h = { ...headers };
  if (admin && cookie) h.Cookie = cookie;
  if (admin) h['X-Admin'] = '1';
  let b = body;
  if (body && !(body instanceof FormData)) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(BASE + path, { method, headers: h, body: b });
  const sc = r.headers.get('set-cookie'); if (sc && sc.startsWith('wsess=')) cookie = sc.split(';')[0];
  if (raw) return r;
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
}

(async () => {
  console.log('Security');
  ok((await call('/api/admin/guests', { admin: false })).status === 401, 'guest list is private without login');
  ok((await call('/api/admin/stats', { admin: false })).status === 401, 'stats are private without login');
  ok((await call('/api/admin/login', { method: 'POST', body: { password: 'wrong' }, admin: false })).status === 401, 'wrong password rejected');
  ok((await call('/api/admin/login', { method: 'POST', body: { password: PASS }, admin: false })).status === 200 && cookie, 'correct password signs in');
  const noHdr = await fetch(BASE + '/api/admin/guests', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{"name":"x"}' });
  ok(noHdr.status === 403, 'state-changing admin call without CSRF header is refused');

  console.log('Guests');
  const sarah = (await call('/api/admin/guests', { method: 'POST', body: { name: 'Sarah', category: 'aya', seats: 2, phone: '01001234567' } })).j;
  ok(sarah && sarah.token && sarah.token.length >= 16, 'guest created with an unguessable token');
  const bulk = (await call('/api/admin/guests/bulk', { method: 'POST', body: { rows: [{ name: 'The Hassan Family', category: 'Taher', seats: 4 }, { name: 'Omar', category: 'groom side', seats: 1 }, { name: '' }] } })).j;
  ok(bulk.added === 2 && bulk.skipped === 1, 'bulk import adds named rows and skips empty ones');
  let list = (await call('/api/admin/guests')).j;
  ok(list.length === 3 && list.filter((g) => g.category === 'taher').length === 2, 'imported guests assigned to Taher’s side');

  console.log('Invitation & tracking');
  const inv = (await call('/api/invite?token=' + sarah.token, { admin: false })).j;
  ok(inv.guest && inv.guest.name === 'Sarah' && inv.guest.seats === 2, 'personal invitation returns the guest’s name and seats');
  ok(!('phone' in inv.guest) && !('token' in inv.guest), 'invitation does not expose private guest fields');
  ok(inv.start === '2027-01-01T16:00:00.000Z', 'start time = 6:00 PM Cairo (UTC+2)');
  ok((await call('/api/invite?token=nope123456', { admin: false })).j.invalidToken === true, 'unknown token flagged as invalid');
  const page = await call('/i/' + sarah.token, { admin: false, raw: true });
  const html = await page.text();
  ok(html.includes('og:image') && html.includes('Sarah'), 'link preview tags include the guest name');
  await call('/api/track', { method: 'POST', body: { type: 'view', token: sarah.token }, admin: false });
  await call('/api/track', { method: 'POST', body: { type: 'view', token: sarah.token }, admin: false });
  await call('/api/track', { method: 'POST', body: { type: 'open', token: sarah.token }, admin: false });
  await call('/api/track', { method: 'POST', body: { type: 'view' }, admin: false });
  const adminView = await call('/api/track', { method: 'POST', body: { type: 'view', token: sarah.token } });
  ok(adminView.j.skipped === 'admin', 'your own visits while signed in are not counted');
  list = (await call('/api/admin/guests')).j;
  const s1 = list.find((g) => g.id === sarah.id);
  ok(s1.open_count === 2 && s1.first_opened_at && s1.curtain_opened_at, 'open count, first/last open and curtain click recorded');

  console.log('RSVP');
  let r = await call('/api/rsvp', { method: 'POST', body: { token: sarah.token, name: 'Sarah', status: 'accepted', count: 3 }, admin: false });
  ok(r.status === 400, 'cannot confirm more seats than reserved');
  r = await call('/api/rsvp', { method: 'POST', body: { token: sarah.token, name: 'Sarah', status: 'accepted', count: 0 }, admin: false });
  ok(r.status === 400, 'accepting requires at least one attendee');
  r = await call('/api/rsvp', { method: 'POST', body: { token: sarah.token, name: 'Sarah M.', status: 'accepted', count: 2, message: 'So happy for you!' }, admin: false });
  ok(r.status === 200 && r.j.guest.rsvp.status === 'accepted' && r.j.guest.rsvp.count === 2, 'RSVP saved');
  r = await call('/api/rsvp', { method: 'POST', body: { token: sarah.token, name: 'Sarah M.', status: 'declined' }, admin: false });
  ok(r.status === 200 && r.j.guest.rsvp.status === 'declined' && r.j.guest.rsvp.count === 0, 'guest can update their response');
  await call('/api/rsvp', { method: 'POST', body: { token: sarah.token, name: 'Sarah M.', status: 'accepted', count: 1, message: 'So happy for you!' }, admin: false });
  r = await call('/api/rsvp', { method: 'POST', body: { name: 'Walk-in Guest', status: 'accepted', count: 2 }, admin: false });
  ok(r.status === 200 && r.j.token, 'general-link reply stored with its own token for later updates');
  r = await call('/api/rsvp', { method: 'POST', body: { name: 'Too many', status: 'accepted', count: 5 }, admin: false });
  ok(r.status === 400, 'general-link reply limited to the configured max seats');

  console.log('Manual status & stats');
  const omar = list.find((g) => g.name === 'Omar');
  r = await call('/api/admin/guests/' + omar.id, { method: 'PUT', body: { rsvp_status: 'declined' } });
  ok(r.j.rsvp_status === 'declined' && r.j.rsvp_source === 'admin', 'admin can set a status manually');
  const st = (await call('/api/admin/stats')).j;
  ok(st.invitations === 3 && st.reservedSeats === 7, 'stats: invitations & reserved seats');
  ok(st.accepted === 1 && st.declined === 1 && st.pending === 1, 'stats: confirmed / declined / pending');
  ok(st.attendees === 1 && st.totalAttendees === 3, 'stats: confirmed attendees incl. general link');
  ok(st.views.total === 3 && st.views.personal === 2 && st.opened === 1 && st.views.repeat === 1, 'analytics: total views vs unique links vs repeat visits');
  ok(st.openClicks.total === 1 && st.curtainOpened === 1, 'analytics: “Open Invitation” clicks');
  ok(Math.abs(st.openRate - 1 / 3) < 1e-9 && Math.abs(st.responseRate - 2 / 3) < 1e-9, 'analytics: opening & response rates');
  ok(st.days.length >= 1 && st.days[0].firstOpens === 1, 'analytics: trend by day');

  console.log('Exports');
  const csv = await (await call('/api/admin/export?format=csv', { raw: true })).text();
  ok(csv.includes('Sarah') && csv.includes('Joyfully accepts') && csv.includes('So happy for you!'), 'CSV export includes replies and messages');
  const x = await call('/api/admin/export?format=xlsx', { raw: true });
  const buf = Buffer.from(await x.arrayBuffer());
  ok(x.status === 200 && buf.slice(0, 2).toString() === 'PK', 'Excel export is a valid .xlsx file');
  ok((await call('/api/admin/export?format=csv', { admin: false })).status === 401, 'exports are private');

  console.log('Content, draft & publish');
  const c = (await call('/api/admin/content')).j;
  c.draft.texts.heroLine = 'Draft line for testing';
  await call('/api/admin/content', { method: 'PUT', body: { draft: c.draft } });
  ok((await call('/api/invite', { admin: false })).j.content.texts.heroLine !== 'Draft line for testing', 'draft changes are not visible to guests');
  ok((await call('/api/invite?preview=1')).j.content.texts.heroLine === 'Draft line for testing', 'preview shows the draft to the admin');
  ok((await call('/api/invite?preview=1', { admin: false })).j.preview === false, 'preview is not available to guests');
  await call('/api/admin/publish', { method: 'POST' });
  ok((await call('/api/invite?token=' + sarah.token, { admin: false })).j.content.texts.heroLine === 'Draft line for testing', 'published changes appear on the same guest link');
  c.draft.event.rsvpDeadline = '2020-01-01';
  await call('/api/admin/content', { method: 'PUT', body: { draft: c.draft } }); await call('/api/admin/publish', { method: 'POST' });
  r = await call('/api/rsvp', { method: 'POST', body: { token: sarah.token, name: 'Sarah', status: 'declined' }, admin: false });
  ok(r.status === 403, 'replies close after the deadline');
  c.draft.event.rsvpDeadline = '2026-12-20'; c.draft.texts.heroLine = 'Together with our loved ones';
  await call('/api/admin/content', { method: 'PUT', body: { draft: c.draft } }); await call('/api/admin/publish', { method: 'POST' });

  console.log('Uploads');
  const fake = new FormData(); fake.append('file', new Blob(['<script>alert(1)</script>']), 'evil.mp3');
  ok((await call('/api/admin/upload?kind=music', { method: 'POST', body: fake })).status === 400, 'non-audio file disguised as .mp3 is rejected');
  if (process.argv[2]) {
    const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(process.argv[2])]), 'song.mp3');
    r = await call('/api/admin/upload?kind=music', { method: 'POST', body: fd });
    ok(r.status === 200 && r.j.file, 'MP3 upload accepted');
    const media = await call('/media/' + r.j.file, { admin: false, raw: true });
    ok(media.status === 200, 'uploaded song is served to guests');
    await call('/api/admin/media/' + r.j.file, { method: 'DELETE' });
  }
  if (process.argv[3]) {
    const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(process.argv[3])]), 'p.jpg');
    r = await call('/api/admin/upload?kind=photo', { method: 'POST', body: fd });
    ok(r.status === 200, 'photo upload accepted');
    await call('/api/admin/media/' + r.j.file, { method: 'DELETE' });
  }
  ok((await call('/calendar.ics', { admin: false, raw: true })).headers.get('content-type').includes('text/calendar'), 'Apple/Outlook calendar file served');

  console.log('Link management');
  r = await call(`/api/admin/guests/${sarah.id}/new-link`, { method: 'POST' });
  ok(r.j.token !== sarah.token && (await call('/api/invite?token=' + sarah.token, { admin: false })).j.invalidToken, 'regenerated link invalidates the old one');

  console.log('Arabic version');
  const ar = (await call('/api/admin/guests', { method: 'POST', body: { name: 'منى', category: 'aya', seats: 3, lang: 'ar' } })).j;
  ok(ar.lang === 'ar', 'guest can be set to Arabic');
  let page2 = await (await call('/i/' + ar.token, { admin: false, raw: true })).text();
  ok(page2.includes('lang="ar" dir="rtl"') && page2.includes('إلى منى'), 'Arabic guest link opens right-to-left with an Arabic preview title');
  ok((await (await call('/ar', { admin: false, raw: true })).text()).includes('dir="rtl"'), '/ar general link is Arabic');
  ok((await (await call('/i/' + ar.token + '?lang=en', { admin: false, raw: true })).text()).includes('lang="en" dir="ltr"'), 'language switch (?lang=en) overrides the guest setting');
  ok((await call('/api/invite?token=' + ar.token, { admin: false })).j.content.ar.texts.rsvpTitle === 'تأكيد الحضور', 'Arabic texts delivered');
  r = await call('/api/rsvp', { method: 'POST', body: { lang: 'ar', token: ar.token, name: 'منى', status: 'accepted', count: 9 }, admin: false });
  ok(r.status === 400 && /المقاعد/.test(r.j.error), 'RSVP errors come back in Arabic');
  r = await call('/api/rsvp', { method: 'POST', body: { lang: 'ar', name: 'ضيف عام', status: 'accepted', count: 1 }, admin: false });
  const gl = (await call('/api/admin/guests')).j.find((g) => g.name === 'ضيف عام');
  ok(gl && gl.lang === 'ar', 'Arabic general-link replies are saved as Arabic guests');
  await call('/api/admin/guests/bulk', { method: 'POST', body: { rows: [{ name: 'Ahmed', category: 'Taher', seats: 2, lang: 'Arabic' }, { name: 'Lina', seats: 1, lang: 'English' }] } });
  const all = (await call('/api/admin/guests')).j;
  ok(all.find((g) => g.name === 'Ahmed').lang === 'ar' && all.find((g) => g.name === 'Lina').lang === 'en', 'import reads the Language column');
  const csv2 = await (await call('/api/admin/export?format=csv', { raw: true })).text();
  ok(csv2.includes('Language') && csv2.includes('Arabic'), 'export includes each guest’s language');
  ok((await (await call('/calendar.ics?lang=ar', { admin: false, raw: true })).text()).includes('حفل زفاف'), 'Arabic calendar entry');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
