(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const PREVIEW = params.get('preview') === '1';
  const pathTok = (location.pathname.match(/^\/i\/([A-Za-z0-9_-]{6,64})/) || [])[1];
  let token = pathTok || null;
  if (!token) { try { token = localStorage.getItem('ta_rsvp_token'); } catch (e) {} }
  let DATA = null, C = null, guest = null;

  /* -------- icons (fine line, consistent stroke) */
  const ic = (d) => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    welcome: ic('<path d="M8 28V12a8 8 0 0 1 16 0v16"/><path d="M5 28h22"/><path d="M16 10c-1.6-2-4.6-1-3.8 1.3.6 1.7 3.8 3.7 3.8 3.7s3.2-2 3.8-3.7C20.6 9 17.6 8 16 10z"/>'),
    entrance: ic('<path d="M6 28V6h20v22"/><path d="M16 6v22"/><path d="M13 17h.01M19 17h.01"/><path d="M3 28h26"/><path d="M11 3l5-1 5 1"/>'),
    dance: ic('<circle cx="12" cy="6" r="2.2"/><circle cx="21" cy="7" r="2.2"/><path d="M12 9v8l-3 9M12 17l4 9M21 10l-2 7 3 9M19 17l-3 1"/><path d="M12 12l5 1 4-1"/>'),
    celebrate: ic('<path d="M9 4h6l-1 9a2 2 0 0 1-4 0z"/><path d="M12 15v10M9 28h6"/><path d="M19 6h6l-1 9a2 2 0 0 1-4 0z"/><path d="M22 17v8M19 28h6"/><path d="M14 2l1 1M18 2l-1 1"/>'),
    cake: ic('<path d="M6 28h20"/><path d="M8 28v-7h16v7"/><path d="M10 21v-5h12v5"/><path d="M13 16v-4h6v4"/><path d="M16 12V9"/><path d="M16 9c-1-1-1-2.5 0-4 1 1.5 1 3 0 4z"/><path d="M8 24c2 1.5 4-1.5 6 0s4-1.5 6 0 4 1.5 4 0"/>'),
    dinner: ic('<circle cx="16" cy="17" r="8"/><circle cx="16" cy="17" r="5"/><path d="M4 8v6a2 2 0 0 0 2 2v10M4 8v4M8 8v6a2 2 0 0 1-2 2"/><path d="M27 8c-2 0-3 3-3 7h3v11"/>'),
    bouquet: ic('<path d="M16 30l-5-12h10z"/><circle cx="12" cy="10" r="3.2"/><circle cx="20" cy="10" r="3.2"/><circle cx="16" cy="6" r="3.2"/><circle cx="16" cy="13" r="2.6"/><path d="M13 21l3 2 3-2"/>'),
    music: ic('<path d="M12 24V7l14-3v17"/><circle cx="8.5" cy="24" r="3.5"/><circle cx="22.5" cy="21" r="3.5"/><path d="M12 12l14-3"/>'),
    farewell: ic('<path d="M22 4a11 11 0 1 0 6 18A9 9 0 0 1 22 4z"/><path d="M9 6l.8 1.7L11.5 8.5 9.8 9.3 9 11l-.8-1.7L6.5 8.5l1.7-.8z"/><path d="M15 3.5v2M14 4.5h2"/>'),
    rings: ic('<circle cx="12" cy="19" r="7"/><circle cx="20" cy="19" r="7"/><path d="M14 6l2-3 2 3-2 2z"/>'),
    photo: ic('<rect x="4" y="9" width="24" height="17" rx="2"/><circle cx="16" cy="17.5" r="5"/><path d="M11 9l2-3h6l2 3"/>'),
    calendar: ic('<rect x="4" y="6" width="24" height="22" rx="2"/><path d="M4 12h24M10 3v6M22 3v6"/><path d="M16 23c-1.5-1.3-4-3-4-5a2 2 0 0 1 4-.5 2 2 0 0 1 4 .5c0 2-2.5 3.7-4 5z"/>'),
    pin: ic('<path d="M16 29s9-8.6 9-15.5a9 9 0 0 0-18 0C7 20.4 16 29 16 29z"/><circle cx="16" cy="13.5" r="3.5"/>'),
    dress: ic('<path d="M12 3l1 6-4 6 2 13h10l2-13-4-6 1-6"/><path d="M13 9h6"/>'),
    yes: ic('<path d="M16 27s-11-6.6-11-14a6 6 0 0 1 11-3.3A6 6 0 0 1 27 13c0 7.4-11 14-11 14z"/>'),
    no: ic('<path d="M16 27s-11-6.6-11-14a6 6 0 0 1 11-3.3A6 6 0 0 1 27 13c0 7.4-11 14-11 14z"/><path d="M17 8l-3 6 4 3-3 6"/>'),
  };
  const ICON_NAMES = Object.keys(ICONS);

  /* -------- formatting */
  /* -------- language: the server sets <html lang> from ?lang=, the guest's language or the default */
  const AR = document.documentElement.lang === 'ar';
  const LOC = AR ? 'ar-EG' : 'en-GB';
  const num = (x) => (AR ? String(x).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : String(x));
  const seatsAcc = (n) => (n === 2 ? 'مقعدين مميزين' : n <= 10 ? `${num(n)} مقاعد مميزة` : `${num(n)} مقعدًا مميزًا`);
  const seatsNom = (n) => (n === 1 ? 'مقعد واحد' : n === 2 ? 'مقعدان' : n <= 10 ? `${num(n)} مقاعد` : `${num(n)} مقعدًا`);
  const STR = AR ? {
    dear: 'إلى {name}', groom: 'العريس', bride: 'العروس', prev: 'الصورة السابقة', next: 'الصورة التالية', photo: 'صورة {n}', dress: 'قواعد اللباس',
    units: ['أيام', 'ساعات', 'دقائق', 'ثوانٍ'], cairo: 'بتوقيت القاهرة', week: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'], wday: 'يوم زفافنا',
    save: 'احفظوا الموعد', gcal: 'تقويم جوجل', acal: 'تقويم آبل', directions: 'الاتجاهات', amaps: 'خرائط آبل', calText: 'حفل زفاف {a} و{b}',
    calDetails: 'ننتظر بشوق الاحتفال معكم.', mapTitle: 'خريطة الوصول إلى {v}', live: 'الاحتفال قائم الآن', married: 'تمّ الزفاف — شكرًا لاحتفالكم معنا',
    accept: 'يسعدني الحضور', decline: 'أعتذر عن الحضور', thanks: 'شكرًا', change: 'تعديل الرد', keep: 'الإبقاء على ردي السابق',
    closed: 'انتهى موعد تأكيد الحضور. إن تغيّرت خططكم، يُرجى التواصل مع العروسين مباشرة.', personalOnly: 'يُرجى الرد من خلال رابط الدعوة الخاص الذي وصلكم من العروسين.',
    name: 'الاسم', attend: 'هل ستشرّفوننا بالحضور؟', howMany: 'عدد الحضور', note: 'رسالة للعروسين', optional: '(اختياري)', send: 'إرسال الرد', sending: 'جارٍ الإرسال…',
    needName: 'يُرجى كتابة الاسم.', needStatus: 'يُرجى اختيار ما إذا كنتم ستحضرون.', preview: 'هذه معاينة — الردود معطّلة هنا.', fewer: 'عدد أقل', more: 'عدد أكبر',
    loadFail: 'تعذّر تحميل الدعوة. يُرجى تحديث الصفحة.', title: 'حفل زفاف {a} و{b}', other: 'English', otherLang: 'en',
  } : {
    dear: 'Dear {name}', groom: 'The Groom', bride: 'The Bride', prev: 'Previous photo', next: 'Next photo', photo: 'Photo {n}', dress: 'Dress code',
    units: ['Days', 'Hours', 'Mins', 'Secs'], cairo: 'Cairo time', week: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], wday: 'Our wedding day',
    save: 'Save the Date', gcal: 'Google Calendar', acal: 'Apple Calendar', directions: 'Get Directions', amaps: 'Apple Maps', calText: 'Wedding of {a} & {b}',
    calDetails: 'We can’t wait to celebrate with you.', mapTitle: 'Map to {v}', live: 'The celebration is happening now', married: 'Just married — thank you for celebrating with us',
    accept: 'Joyfully Accepts', decline: 'Regretfully Declines', thanks: 'Thank you', change: 'Change my response', keep: 'Keep my previous response',
    closed: 'The RSVP deadline has passed. If your plans have changed, please contact the couple directly.', personalOnly: 'Please reply using the personal invitation link you received from the couple.',
    name: 'Your name', attend: 'Will you attend?', howMany: 'Number of guests attending', note: 'A note for the couple', optional: '(optional)', send: 'Send my reply', sending: 'Sending…',
    needName: 'Please enter your name.', needStatus: 'Please let us know whether you will attend.', preview: 'This is a preview — replies are disabled here.', fewer: 'Fewer guests', more: 'More guests',
    loadFail: 'We could not load the invitation. Please refresh the page.', title: 'The Wedding of {a} & {b}', other: 'عربي', otherLang: 'ar',
  };
  const AMP = AR ? 'و' : '&amp;';
  const tr = (k, v = {}) => String(STR[k]).replace(/\{(\w+)\}/g, (_, x) => (x in v ? v[x] : ''));
  // overlay the Arabic wording (empty fields fall back to English)
  function localize() {
    if (!AR || !C.ar) return;
    const a = C.ar, put = (dst, src) => { for (const k in src) { const v = src[k]; if (Array.isArray(v) ? v.filter(Boolean).length : v) dst[k] = Array.isArray(v) ? v.filter(Boolean) : v; } };
    put(C.couple, Object.assign({}, a.couple, { monogramLeft: '', monogramRight: '' }));
    put(C.event, a.event || {});
    put(C.texts, a.texts || {});
    C.timeline = C.timeline.map((t, i) => ({ ...t, title: (a.timeline && a.timeline[i]) || t.title }));
  }

  const fmtTime = (t) => {
    const [h, m] = (t || '00:00').split(':').map(Number);
    if (AR) return `${num(((h + 11) % 12) + 1)}:${num(String(m).padStart(2, '0'))} ${h >= 12 ? 'م' : 'ص'}`;
    const p = h >= 12 ? 'PM' : 'AM'; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${p}`;
  };
  const dateObj = () => { const [y, m, d] = C.event.date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
  const fmtDate = (o) => dateObj().toLocaleDateString(LOC, Object.assign({ timeZone: 'UTC' }, o));
  const dotted = () => { const [y, m, d] = C.event.date.split('-'); return AR ? `\u200F${num(+d)} - ${num(+m)} - ${num(y)}` : `${d}.${m}.${y}`; };
  const fill = (tpl, vars) => esc(tpl).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : ''));
  const personal = () => !!(guest && guest.personalize && C.personalization.enabled);

  /* -------- API */
  async function api(url, body) {
    const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
    return j;
  }
  const track = (type) => { if (!PREVIEW) api('/api/track', { type, token: pathTok || null }).catch(() => {}); };

  /* -------- theme */
  function applyTheme() {
    const t = C.theme, s = document.documentElement.style;
    s.setProperty('--burg', t.burgundy); s.setProperty('--plum', t.plum); s.setProperty('--rose', t.rose); s.setProperty('--rasp', t.raspberry); s.setProperty('--ivory', t.ivory); s.setProperty('--paper', t.ivory);
  }

  /* -------- florals: painted orchids on their own drifting layer */
  const ORCH = { corner: '/assets/orchid-corner.webp', bloom: '/assets/orchid-bloom.webp', buds: '/assets/orchid-buds.webp', stem: '/assets/orchid-stem.webp', pale: '/assets/orchid-buds-pale.webp', garland: '/assets/garland.webp' };
  const floralHTML = () => `<img src="${C.decor.floralImage ? '/media/' + esc(C.decor.floralImage) : ORCH.corner}" alt="" decoding="async">`;
  // fl(image, position css, speed, image transform, front?) — negative speed = foreground layer (moves faster, softly blurred)
  const fl = (img, pos, s, tf = '', front = false, origin = '0 0') => {
    if (!C.decor.florals) return '';
    const src = img === 'corner' && C.decor.floralImage ? '/media/' + esc(C.decor.floralImage) : ORCH[img];
    return `<div class="fl${front ? ' front' : ''}" data-s="${s}" style="${pos}" aria-hidden="true"><div class="sw" style="--o:${origin}"><img src="${src}" alt="" loading="lazy" decoding="async"${tf ? ` style="transform:${tf}"` : ''}></div></div>`;
  };
  const garland = () => `<img class="garl rv" src="${ORCH.garland}" alt="" loading="lazy" decoding="async">`;
  const FRAME = `<svg class="frame-svg" viewBox="0 0 320 480" aria-hidden="true"><g fill="none" stroke="#bf9f84">
    <path stroke-width="1.4" d="M22 74Q22 22 74 22H124Q160 4 196 22H246Q298 22 298 74V406Q298 458 246 458H196Q160 476 124 458H74Q22 458 22 406Z"/>
    <path stroke-width=".7" d="M32 78Q32 32 78 32H126Q160 16 194 32H242Q288 32 288 78V402Q288 448 242 448H194Q160 464 126 448H78Q32 448 32 402Z"/>
    <path stroke-width="1" d="M160 2l7 9-7 9-7-9z M148 11h-14M172 11h14 M160 460l7 9-7 9-7-9z M148 469h-14M172 469h14"/></g></svg>`;

  /* -------- opening */
  function buildOpening() {
    $('.op-mono').innerHTML = Floral.monogram(esc(C.couple.monogramLeft), esc(C.couple.monogramRight), { accent: '#f3c2d1' });
    $('.op-kicker').textContent = C.texts.openingKicker;
    $('.op-names .n1').textContent = C.couple.groom;
    $('.op-names .n2').textContent = C.couple.bride;
    $('.op-names .amp').innerHTML = AMP;
    $('.op-date').textContent = dotted();
    $('.op-guest').textContent = personal() ? tr('dear', { name: guest.name }) : '';
    const b = $('#btn-open'); b.querySelector('span').textContent = C.texts.openButton; b.disabled = false;
    if (C.decor.florals) {
      const seeds = { tl: 11, tr: 23, bl: 37, br: 51 };
      for (const k in seeds) $(`.op-flora.${k} .fl-in`).innerHTML = floralHTML();
    }
    if (!C.decor.curtains) $$('.curtain,.valance').forEach((e) => (e.style.display = 'none'));
    requestAnimationFrame(() => $('#opening').classList.add('ready'));
  }

  function openInvitation() {
    const op = $('#opening');
    if (op.classList.contains('open')) return;
    startMusic();
    track('open');
    op.classList.add('open');
    document.body.classList.remove('locked');
    $('#site').removeAttribute('aria-hidden');
    window.scrollTo(0, 0);
        setTimeout(() => { $$('#top .rv, #top .fl').forEach((e) => e.classList.add('in')); }, RM ? 0 : 900);
    setTimeout(() => { op.classList.add('gone'); op.innerHTML = ''; }, RM ? 400 : 2900);
    startPetals();
  }

  /* -------- sections */
  function heroSec() {
    return `<section class="sec hero" id="top">
      <div class="frame rv">${FRAME}<div class="in">
        <p class="k">${esc(C.texts.heroTagline)}</p>
        <h2 class="names">${esc(C.couple.groom)}<span class="amp">${AMP}</span>${esc(C.couple.bride)}</h2>
        <p class="fdate">${esc(dotted().replace(/\./g, ' · '))}</p>
        <p class="hline">${esc(C.texts.heroLine)}</p>
      </div></div>
      ${fl('corner', 'top:2%;left:-14vw;width:min(74vw,440px)', .18, '', false, '20% 20%')}
      ${fl('corner', 'bottom:4%;right:-14vw;width:min(70vw,420px)', .1, 'rotate(180deg)', false, '80% 80%')}
      ${fl('buds', 'top:64%;left:-10vw;width:min(24vw,150px)', -.35, 'rotate(70deg)', true)}
      <div class="scroll-cue" aria-hidden="true"></div>
    </section>`;
  }
  function invitationSec() {
    let greet = '';
    if (personal()) {
      const tpl = guest.seats > 1 ? C.texts.personalGreetingPlural : C.texts.personalGreeting;
      greet = `<p class="greet rv">${fill(tpl, { name: `<strong>${esc(guest.name)}</strong>`, seats: AR ? seatsAcc(guest.seats) : guest.seats })}</p>`;
    }
    return `<section class="sec" id="invitation"><div class="txt">
      ${garland()}<p class="k rv">${esc(C.texts.invitationTitle)}</p>${greet}
      <div class="msg">${C.texts.invitation.map((p, i) => `<p class="rv">${esc(p)}</p>`).join('')}</div>
      <p class="sig rv">${esc(C.couple.groom)} ${AMP} ${esc(C.couple.bride)}</p></div>
      ${fl('bloom', 'top:-8%;right:-28vw;width:min(50vw,320px)', .2, 'scaleX(-1) rotate(14deg)', false, '100% 30%')}
      ${fl('buds', 'bottom:-4%;left:-12vw;width:min(28vw,190px)', -.3, 'rotate(-24deg)', true, '0 100%')}
    </section>`;
  }
  function person(role, full, fam, parent, photo) {
    const pic = photo ? `<div class="arch rv"><img src="/media/${esc(photo)}" alt="${esc(full)}" loading="lazy" decoding="async"></div>` : '';
    return `${pic}<p class="who rv">${esc(full)}</p><p class="role rv">${esc(role)}</p>`;
  }
  function coupleSec() {
    const c = C.couple;
    const fams = (c.groomFamily || c.groomParent || c.brideFamily || c.brideParent)
      ? `<div class="fam rv"><div><b>${esc(c.groomFamily)}</b><span>${esc(c.groomParent)}</span></div><div class="bar"></div><div><b>${esc(c.brideFamily)}</b><span>${esc(c.brideParent)}</span></div></div>` : '';
    return `<section class="sec" id="couple"><div class="txt">
      <p class="k rv">${esc(C.texts.familiesTitle)}</p><h2 class="t rv">${esc(C.texts.coupleTitle)}</h2>${fams}
      ${person(tr('groom'), c.groomFull, c.groomFamily, c.groomParent, C.couplePhotos.groom)}
      <p class="and rv">${AMP}</p>
      ${person(tr('bride'), c.brideFull, c.brideFamily, c.brideParent, C.couplePhotos.bride)}</div>
      ${fl('bloom', 'top:4%;left:-30vw;width:min(50vw,320px)', .22, 'rotate(-8deg)', false, '0 50%')}
      ${fl('stem', 'top:70%;right:-12vw;width:min(28vw,190px)', .12, 'scaleX(-1) rotate(-20deg)', false, '100% 0')}
    </section>`;
  }
  function gallerySec() {
    if (!C.photos.length) return '';
    const figs = C.photos.map((p, i) => `<figure class="${i ? '' : 'on'}"><img src="/media/${esc(p.file)}" alt="${esc(p.caption || `${C.couple.groom} and ${C.couple.bride}`)}" ${i ? 'loading="lazy"' : ''} decoding="async">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('');
    const nav = C.photos.length > 1 ? `<button class="gnav prev" aria-label="${tr('prev')}">‹</button><button class="gnav next" aria-label="${tr('next')}">›</button>` : '';
    return `<section class="sec" id="gallery"><div class="txt wide">
      <p class="k rv">${esc(C.couple.groom)} ${AMP} ${esc(C.couple.bride)}</p><h2 class="t rv">${esc(C.texts.galleryTitle)}</h2>
      <div class="gallery rv"><div class="stage">${figs}${nav}</div>${C.photos.length > 1 ? `<div class="gdots">${C.photos.map((_, i) => `<button aria-label="${tr('photo', { n: num(i + 1) })}" class="${i ? '' : 'on'}"></button>`).join('')}</div>` : ''}</div></div>
      ${fl('stem', 'top:-2%;left:-14vw;width:min(30vw,200px)', .18, 'rotate(-14deg)')}
    </section>`;
  }
  function receptionSec() {
    const dress = C.event.dressCode ? `<p class="rv dress"><span class="k">${tr('dress')}</span><br>${esc(C.event.dressCode)}</p>` : '';
    return `<section class="sec" id="reception"><div class="txt">
      <p class="k rv">${esc(fmtDate({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p><h2 class="t rv">${esc(C.texts.receptionTitle)}</h2>
      <div class="when rv"><div class="side">${esc(fmtDate({ weekday: 'long' }))}</div><div class="big">${esc(fmtDate({ day: '2-digit' }))}</div><div class="side">${esc(fmtTime(C.event.start))}</div></div>
      <p class="rv" style="margin:0;font-style:italic">${esc(fmtDate({ month: 'long', year: 'numeric' }))} · ${esc(fmtTime(C.event.start))} – ${esc(fmtTime(C.event.end))}</p>
      <p class="vname rv">${esc(C.event.venue)}</p><p class="rv addr">${esc(C.event.address)}</p>${dress}</div>
      ${fl('corner', 'top:-6%;left:-26vw;width:min(52vw,340px)', .16, 'rotate(-12deg)')}
      ${fl('stem', 'bottom:-6%;right:-12vw;width:min(30vw,200px)', .26, 'rotate(200deg)', false, '100% 100%')}
    </section>`;
  }
  function countdownSec() {
    return `<section class="sec" id="countdown"><div class="txt">
      <p class="k rv">${esc(dotted())}</p><h2 class="t rv">${esc(C.texts.countdownTitle)}</h2>
      <div class="count rv" role="timer" aria-live="off">${['Days', 'Hours', 'Minutes', 'Seconds'].map((l, i) => `<div class="u"><b data-u="${l}">${num('00')}</b><span>${STR.units[i]}</span></div>`).join('')}</div>
      <p class="rv" style="font-style:italic;margin-top:1rem">${esc(fmtTime(C.event.start))} · ${tr('cairo')}</p></div>
      ${fl('bloom', 'top:20%;right:-30vw;width:min(50vw,320px)', .2, 'scaleX(-1)', false, '100% 50%')}
    </section>`;
  }
  function calendarSec() {
    const [y, m, d] = C.event.date.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let cells = STR.week.map((w) => `<div class="wd">${w}</div>`).join('');
    for (let i = 0; i < first; i++) cells += '<div class="d mute"></div>';
    for (let i = 1; i <= days; i++) cells += `<div class="d${i === d ? ' hit' : ''}"${i === d ? ` aria-label="${tr('wday')}"` : ''}><span>${num(i)}</span></div>`;
    const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(LOC, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return `<section class="sec" id="calendar"><div class="txt">
      <p class="k rv">${tr('save')}</p><h2 class="t rv">${esc(C.texts.calendarTitle)}</h2>
      <div class="card cal rv"><h3>${esc(month)}</h3><div class="cal-grid">${cells}</div></div>
      <div class="btns rv"><a class="btn" id="gcal" target="_blank" rel="noopener">${ICONS.calendar} ${tr('gcal')}</a><a class="btn" href="/calendar.ics${AR ? '?lang=ar' : ''}">${ICONS.calendar} ${tr('acal')}</a></div></div>
      ${fl('bloom', 'top:-6%;left:-30vw;width:min(48vw,310px)', .2, 'rotate(10deg)', false, '0 30%')}
      ${fl('buds', 'bottom:-6%;right:-10vw;width:min(24vw,150px)', -.28, 'scaleX(-1) rotate(110deg)', true)}
    </section>`;
  }
  function timelineSec() {
    return `<section class="sec" id="timeline"><div class="txt wide">
      <p class="k rv">${esc(fmtDate({ weekday: 'long', day: 'numeric', month: 'long' }))}</p><h2 class="t rv">${esc(C.texts.timelineTitle)}</h2>
      <div class="tline"><span class="grow" aria-hidden="true"></span><ol class="tl-list">
      ${C.timeline.map((t) => `<li class="tli"><div class="tx"><time>${esc(fmtTime(t.time))}</time><h3>${esc(t.title)}</h3></div><div class="med">${ICONS[t.icon] || ICONS.celebrate}</div></li>`).join('')}
      </ol></div></div>
      ${fl('stem', 'top:-4%;left:-16vw;width:min(32vw,220px)', .18, 'rotate(-14deg)')}
      ${fl('bloom', 'top:80%;right:-30vw;width:min(48vw,300px)', .24, 'scaleX(-1) rotate(-10deg)', false, '100% 0')}
    </section>`;
  }
  function venueSec() {
    const q = `${C.event.lat},${C.event.lng}`;
    return `<section class="sec dark" id="venue"><div class="txt wide">
      <p class="k rv">${esc(C.texts.venueTitle)}</p><h2 class="t rv">${esc(C.event.venue)}</h2>
      <p class="addr rv">${esc(C.event.address)}</p>
      <div class="map rv" data-src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed"><div class="ph"></div></div>
      <div class="btns rv"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}">${ICONS.pin} ${tr('directions')}</a>
      <a class="btn" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${encodeURIComponent(q)}&q=${encodeURIComponent(C.event.venue)}">${ICONS.pin} ${tr('amaps')}</a></div></div>
      ${fl('pale', 'top:4%;right:-8vw;width:min(34vw,210px)', -.25, 'scaleX(-1) rotate(30deg)', true, '100% 0')}
    </section>`;
  }
  function rsvpSec() {
    const dl = C.event.rsvpDeadline ? new Date(C.event.rsvpDeadline + 'T12:00:00Z').toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
    return `<section class="sec" id="rsvp"><div class="txt">
      ${garland()}<p class="k rv">${AR ? 'الرد على الدعوة' : 'RSVP'}</p><h2 class="t rv">${esc(C.texts.rsvpTitle)}</h2>
      ${dl ? `<p class="intro rv">${fill(C.texts.rsvpIntro, { deadline: esc(dl) })}</p>` : ''}
      <div class="card rsvp-card rv" id="rsvp-card" aria-live="polite"></div></div>
      ${fl('bloom', 'top:-6%;left:-30vw;width:min(48vw,310px)', .2, 'rotate(10deg)', false, '0 30%')}
      ${fl('buds', 'top:84%;right:-10vw;width:min(24vw,150px)', -.32, 'scaleX(-1) rotate(50deg)', true)}
    </section>`;
  }
  function closingSec() {
    return `<section class="sec hero closing" id="closing">
      <div class="frame rv">${FRAME}<div class="in">
        <div class="mono">${Floral.monogram(esc(C.couple.monogramLeft), esc(C.couple.monogramRight), { color: C.theme.burgundy, accent: C.theme.raspberry })}</div>
        ${C.texts.closing.map((p) => `<p class="cl">${esc(p)}</p>`).join('')}
        <p class="k" style="margin:.8rem 0 0">${esc(C.texts.signoff.replace(/,\s*$/, ''))}</p>
        <p class="names sm">${esc(C.couple.groom)} <span>${AMP}</span> ${esc(C.couple.bride)}</p>
      </div></div>
      ${fl('corner', 'top:0;right:-14vw;width:min(70vw,420px)', .14, 'scaleX(-1)', false, '100% 0')}
      ${fl('corner', 'bottom:2%;left:-14vw;width:min(66vw,400px)', .1, 'scaleY(-1)', false, '0 100%')}
    </section>`;
  }

  function buildSite() {
    const S = C.sections;
    const order = [['saveDate', heroSec], ['invitation', invitationSec], ['couple', coupleSec], ['gallery', gallerySec], ['reception', receptionSec],
      ['countdown', countdownSec], ['calendar', calendarSec], ['timeline', timelineSec], ['venue', venueSec], ['rsvp', rsvpSec], ['closing', closingSec]];
    $('#site').innerHTML = order.filter(([k]) => S[k]).map(([, fn]) => fn()).join('');
    const g = $('#gcal');
    if (g) {
      const f = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      const u = new URL('https://calendar.google.com/calendar/render');
      u.searchParams.set('action', 'TEMPLATE');
      u.searchParams.set('text', tr('calText', { a: C.couple.groom, b: C.couple.bride }));
      u.searchParams.set('dates', `${f(DATA.start)}/${f(DATA.end)}`);
      u.searchParams.set('details', `${tr('calDetails')} ${location.origin}${location.pathname}`);
      u.searchParams.set('location', `${C.event.venue}, ${C.event.address}`);
      u.searchParams.set('ctz', 'Africa/Cairo');
      g.href = u.toString();
    }
    initReveal(); initCountdown(); initGallery(); initTimeline(); initParallax(); renderRsvp();
  }

  /* -------- reveal & lazy map */
  function initReveal() {
    const els = $$('.rv:not(#top .rv), .fl');
    if (RM || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); }
    else {
      const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .12 });
      els.forEach((e) => io.observe(e));
    }
    const map = $('.map');
    if (map) {
      const load = () => { if (!map.dataset.done) { map.dataset.done = 1; map.innerHTML = `<iframe title="${esc(tr('mapTitle', { v: C.event.venue }))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${map.dataset.src}"></iframe>`; } };
      if ('IntersectionObserver' in window) { const io2 = new IntersectionObserver((e) => { if (e[0].isIntersecting) { load(); io2.disconnect(); } }, { rootMargin: '400px' }); io2.observe(map); } else load();
    }
  }

  /* -------- countdown (target computed server-side in Cairo time) */
  function initCountdown() {
    const box = $('.count'); if (!box) return;
    const target = new Date(DATA.start).getTime(), end = new Date(DATA.end).getTime();
    const els = Object.fromEntries($$('b', box).map((b) => [b.dataset.u, b]));
    const tick = () => {
      const now = Date.now();
      if (now >= target) {
        box.innerHTML = `<p class="count-done">${now < end ? tr('live') : tr('married')}</p>`;
        return clearInterval(tm);
      }
      let s = Math.floor((target - now) / 1000);
      const v = { Days: Math.floor(s / 86400), Hours: Math.floor((s % 86400) / 3600), Minutes: Math.floor((s % 3600) / 60), Seconds: s % 60 };
      for (const k in v) {
        const t = num(String(v[k]).padStart(2, '0'));
        if (els[k].textContent !== t) { els[k].textContent = t; if (!RM && k !== 'Days') { els[k].classList.remove('tick'); void els[k].offsetWidth; els[k].classList.add('tick'); } }
      }
    };
    const tm = setInterval(tick, 1000); tick();
  }

  /* -------- gallery */
  function initGallery() {
    const st = $('.stage'); if (!st) return;
    const figs = $$('figure', st), dots = $$('.gdots button');
    if (figs.length < 2) return;
    let i = 0, timer;
    const go = (n) => { figs[i].classList.remove('on'); dots[i] && dots[i].classList.remove('on'); i = (n + figs.length) % figs.length; figs[i].classList.add('on'); dots[i] && dots[i].classList.add('on'); const nx = figs[(i + 1) % figs.length].querySelector('img'); nx.loading = 'eager'; };
    const auto = () => { clearInterval(timer); if (!RM) timer = setInterval(() => go(i + 1), 5200); };
    $('.gnav.prev', st).onclick = () => { go(i - 1); auto(); };
    $('.gnav.next', st).onclick = () => { go(i + 1); auto(); };
    dots.forEach((d, k) => (d.onclick = () => { go(k); auto(); }));
    let x0 = null;
    st.addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
    st.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); auto(); } x0 = null; });
    auto();
  }

  /* -------- timeline line & parallax (one rAF-throttled scroll handler) */
  let scrollers = [];
  function initTimeline() {
    const tl = $('.tline'); if (!tl) return;
    const grow = $('.grow', tl), items = $$('.tli', tl);
    if ('IntersectionObserver' in window && !RM) {
      const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) en.target.classList.add('in'); }), { rootMargin: '0px 0px -30% 0px' });
      items.forEach((e) => io.observe(e));
    } else items.forEach((e) => e.classList.add('in'));
    scrollers.push(() => {
      const r = tl.getBoundingClientRect(), vh = innerHeight;
      const p = Math.min(1, Math.max(0, (vh * .7 - r.top) / r.height));
      grow.style.setProperty('--p', RM ? 1 : p.toFixed(3));
    });
  }
  function initParallax() {
    // each orchid drifts at its own speed, separate from the text layer
    if (!RM && C.decor.parallax) {
      const els = $$('.fl');
      let base = [];
      const measure = () => { els.forEach((f) => (f.style.transform = '')); base = els.map((f) => { const r = f.getBoundingClientRect(); return r.top + scrollY + r.height / 2; }); };
      measure();
      addEventListener('resize', measure, { passive: true });
      addEventListener('load', measure);
      setTimeout(measure, 1500);
      scrollers.push(() => {
        const mid = scrollY + innerHeight / 2, vh = innerHeight;
        els.forEach((f, i) => { const d = base[i] - mid; if (Math.abs(d) > vh * 1.6) return; f.style.transform = `translate3d(0,${(d * +f.dataset.s).toFixed(1)}px,0)`; });
      });
    }
    let ticking = false;
    const run = () => { ticking = false; scrollers.forEach((f) => f()); };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
    addEventListener('resize', run, { passive: true });
    run();
  }

  /* -------- RSVP */
  let editing = false;
  function renderRsvp(err) {
    const card = $('#rsvp-card'); if (!card) return;
    const max = guest ? guest.seats : C.rsvp.generalMaxSeats;
    const r = guest && guest.rsvp;
    if (r && r.status !== 'pending' && !editing) {
      const acc = r.status === 'accepted';
      card.innerHTML = `<div class="confirm"><div class="seal">${acc ? '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M13 25l7 7 15-16"/></svg>' : ICONS.yes}</div>
        <p class="k">${acc ? tr('accept') : tr('decline')}</p>
        <h3>${tr('thanks')}${r.name ? (AR ? '، ' : ', ') + esc(r.name.split(' ')[0]) : ''}</h3>
        <p>${esc(acc ? C.texts.rsvpThanksAccept : C.texts.rsvpThanksDecline)}</p>
        ${acc ? `<p class="sum">${AR ? `عدد الحضور المؤكد: ${num(r.count)}` : `${r.count} ${r.count > 1 ? 'guests' : 'guest'} confirmed`}</p>` : ''}
        ${r.message ? `<p class="hint">“${esc(r.message)}”</p>` : ''}
        ${C.rsvp.allowUpdates && !DATA.rsvpClosed ? `<button class="linkbtn" id="rsvp-edit">${tr('change')}</button>` : ''}</div>`;
      const e = $('#rsvp-edit'); if (e) e.onclick = () => { editing = true; renderRsvp(); card.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }); };
      return;
    }
    if (DATA.rsvpClosed) { card.innerHTML = `<p class="confirm">${tr('closed')}</p>`; return; }
    if (!guest && !C.rsvp.allowGeneral) { card.innerHTML = `<p class="confirm">${tr('personalOnly')}</p>`; return; }
    const pre = (r && r.name) || (personal() ? guest.name : '');
    const cnt = r && r.status === 'accepted' ? r.count : max;
    card.innerHTML = `<form id="rsvp-form" novalidate>
      <p class="err" role="alert">${esc(err || '')}</p>
      <div class="field"><label for="rn">${tr('name')}</label><input type="text" id="rn" name="name" autocomplete="name" maxlength="120" required value="${esc(pre)}"></div>
      <div class="field"><span class="lab" id="att-l">${tr('attend')}</span><div class="choices" role="radiogroup" aria-labelledby="att-l">
        <label class="choice"><input type="radio" name="status" value="accepted" ${r && r.status === 'accepted' ? 'checked' : ''}><span>${ICONS.yes}${tr('accept')}</span></label>
        <label class="choice"><input type="radio" name="status" value="declined" ${r && r.status === 'declined' ? 'checked' : ''}><span>${ICONS.no}${tr('decline')}</span></label></div></div>
      <div class="field" id="cnt-f" hidden><span class="lab">${tr('howMany')}</span>
        ${max > 1 ? `<div class="stepper"><button type="button" data-d="-1" aria-label="${tr('fewer')}">−</button><output id="cnt" aria-live="polite">${num(cnt)}</output><button type="button" data-d="1" aria-label="${tr('more')}">+</button></div>` : `<output id="cnt" style="font-size:1.6rem">${num(1)}</output>`}
        <p class="hint">${AR ? (guest ? `خُصّص لكم ${seatsNom(max)}.` : `الحد الأقصى: ${num(max)}`) : guest ? `${max} seat${max > 1 ? 's have' : ' has'} been reserved in your honour.` : `Up to ${max} guest${max > 1 ? 's' : ''}.`}</p></div>
      <div class="field"><label for="rm">${tr('note')} <span style="text-transform:none;letter-spacing:0;font-family:var(--serif);font-style:italic">${tr('optional')}</span></label><textarea id="rm" name="message" maxlength="1000">${esc((r && r.message) || '')}</textarea></div>
      <button class="btn solid" type="submit">${tr('send')}</button>
      ${editing ? `<p style="text-align:center"><button type="button" class="linkbtn" id="rsvp-cancel">${tr('keep')}</button></p>` : ''}
    </form>`;
    const form = $('#rsvp-form'), cf = $('#cnt-f'), out = $('#cnt');
    let n = cnt;
    const sync = () => { cf.hidden = !(form.status.value === 'accepted'); $$('.stepper button', cf).forEach((b) => (b.disabled = (b.dataset.d < 0 && n <= 1) || (b.dataset.d > 0 && n >= max))); out.textContent = num(n); };
    $$('input[name=status]', form).forEach((i) => (i.onchange = sync));
    $$('.stepper button', cf).forEach((b) => (b.onclick = () => { n = Math.min(max, Math.max(1, n + +b.dataset.d)); sync(); }));
    sync();
    const cancel = $('#rsvp-cancel'); if (cancel) cancel.onclick = () => { editing = false; renderRsvp(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const errEl = $('.err', form);
      const body = { lang: AR ? 'ar' : 'en', token: token || null, name: form.name.value.trim(), status: form.status.value, count: n, message: form.message.value.trim() };
      if (!body.name) { errEl.textContent = tr('needName'); form.name.focus(); return; }
      if (!body.status) { errEl.textContent = tr('needStatus'); return; }
      if (PREVIEW) { errEl.textContent = tr('preview'); return; }
      const btn = $('button[type=submit]', form); btn.setAttribute('aria-busy', 'true'); btn.textContent = tr('sending');
      try {
        const j = await api('/api/rsvp', body);
        guest = Object.assign(guest || { personalize: false }, j.guest);
        if (!pathTok) { token = j.token; try { localStorage.setItem('ta_rsvp_token', j.token); } catch (er) {} }
        editing = false; renderRsvp();
      } catch (er) { errEl.textContent = er.message; btn.removeAttribute('aria-busy'); btn.textContent = tr('send'); }
    };
  }

  /* -------- music: one audio element for the whole page, so it never restarts between sections */
  const audio = $('#bgm'), mbtn = $('#music-btn');
  let wantPlay = false;
  function setupMusic() {
    const m = C.music;
    if (!m.enabled || !m.file) return;
    audio.src = '/media/' + m.file; audio.loop = !!m.loop; audio.preload = 'auto';
    mbtn.hidden = false;
    mbtn.onclick = () => { if (audio.paused) { wantPlay = true; fadeIn(); } else { wantPlay = false; audio.pause(); } };
    audio.onplay = () => { mbtn.setAttribute('aria-pressed', 'true'); mbtn.setAttribute('aria-label', 'Pause music'); };
    audio.onpause = () => { mbtn.setAttribute('aria-pressed', 'false'); mbtn.setAttribute('aria-label', 'Play music'); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) audio.pause(); else if (wantPlay) audio.play().catch(() => {}); });
  }
  function fadeIn() {
    const target = Math.max(0, Math.min(1, +C.music.volume || .6));
    audio.volume = 0;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { wantPlay = false; });
    let v = 0; const step = () => { v = Math.min(target, v + target / 40); audio.volume = v; if (v < target && !audio.paused) setTimeout(step, 60); }; step();
  }
  function startMusic() { if (C.music.enabled && C.music.file) { wantPlay = true; fadeIn(); } }

  /* -------- petals (canvas, light-weight, pauses when hidden) */
  function startPetals() {
    if (RM || !C.decor.petals) return;
    const cv = $('#petals'), ctx = cv.getContext('2d');
    let W, H, dpr = Math.min(2, devicePixelRatio || 1);
    const resize = () => { W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; };
    resize(); addEventListener('resize', resize, { passive: true });
    const N = innerWidth < 600 ? 12 : 22;
    const cols = [['#590D20', '#9a3a58'], ['#7a1b42', '#c06a8a'], ['#AD606D', '#e3b1bb'], ['#8c2a45', '#d98ea6']];
    const mk = (top) => ({ x: Math.random() * W, y: top ? -40 * dpr : Math.random() * H, s: (7 + Math.random() * 9) * dpr, vy: (.35 + Math.random() * .55) * dpr, ph: Math.random() * 6.28, sw: .6 + Math.random() * 1.2, r: Math.random() * 6.28, vr: (Math.random() - .5) * .03, c: cols[(Math.random() * cols.length) | 0], fl: Math.random() * 6.28 });
    const ps = Array.from({ length: N }, () => mk(false));
    let last = performance.now(), alive = true;
    document.addEventListener('visibilitychange', () => { alive = !document.hidden; if (alive) { last = performance.now(); requestAnimationFrame(frame); } });
    function draw(p) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(Math.cos(p.fl) * .5 + .7, 1);
      const g = ctx.createLinearGradient(0, -p.s, 0, p.s); g.addColorStop(0, p.c[1]); g.addColorStop(1, p.c[0]);
      ctx.fillStyle = g; ctx.globalAlpha = .82;
      ctx.beginPath(); ctx.moveTo(0, p.s);
      ctx.bezierCurveTo(p.s * .95, p.s * .35, p.s * .7, -p.s * .9, 0, -p.s * .7);
      ctx.bezierCurveTo(-p.s * .7, -p.s * .9, -p.s * .95, p.s * .35, 0, p.s);
      ctx.fill(); ctx.restore();
    }
    function frame(t) {
      if (!alive) return;
      const dt = Math.min(3, (t - last) / 16.7); last = t;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.ph += .02 * dt; p.y += p.vy * dt; p.x += Math.sin(p.ph) * p.sw * dpr * .5 * dt; p.r += p.vr * dt; p.fl += .03 * dt;
        if (p.y > H + 40 * dpr) ps[i] = mk(true);
        draw(p);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* -------- boot */
  async function boot() {
    try {
      DATA = await api(`/api/invite?${new URLSearchParams({ token: token || '', preview: PREVIEW ? '1' : '' })}`);
    } catch (e) {
      $('.op-kicker').textContent = tr('loadFail'); $('#opening').classList.add('ready'); return;
    }
    C = DATA.content; guest = DATA.guest; localize();
    if (!guest && token && !pathTok) { try { localStorage.removeItem('ta_rsvp_token'); } catch (e) {} token = null; }
    if (DATA.preview) $('#preview-banner').hidden = false;
    applyTheme();
    const ttl = tr('title', { a: C.couple.groom, b: C.couple.bride });
    document.title = personal() ? `${guest.name} — ${ttl}` : ttl;
    const lb = $('#lang-btn');
    if (lb) { const q = new URLSearchParams(location.search); q.set('lang', STR.otherLang); lb.href = location.pathname.replace(/^\/(ar|en)$/, '/') + '?' + q; lb.textContent = STR.other; lb.lang = STR.otherLang; lb.hidden = false; }
    buildOpening(); setupMusic(); buildSite();
    track('view');
    $('#btn-open').addEventListener('click', openInvitation);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.__ICONS = ICON_NAMES;
})();
