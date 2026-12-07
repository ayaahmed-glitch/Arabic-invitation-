/* Procedural botanical SVG artwork: roses, hydrangeas, calla lilies, tulips, greenery.
   Drawn once per page load, painted with layered gradients for a realistic, painterly finish. */
(function (global) {
  'use strict';
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const f = (n) => Math.round(n * 10) / 10;
  function hex2rgb(h) { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); }
  function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }

  const PAL = {
    rasp: { deep: '#4a0619', mid: '#9c1846', light: '#C13568', edge: '#ec8fae' },
    burg: { deep: '#24040c', mid: '#590D20', light: '#86213d', edge: '#b9546f' },
    dusty: { deep: '#5f2733', mid: '#9d5361', light: '#AD606D', edge: '#ecc1c6' },
    berry: { deep: '#3d0a22', mid: '#7a1c43', light: '#90234F', edge: '#cf6a92' },
  };
  const G = { dark: '#233322', leaf: '#41553c', sage: '#7d9178', euc: '#93a89f', eucD: '#5d7469' };

  function defs(uid) {
    let d = '<defs>';
    for (const k in PAL) {
      const p = PAL[k];
      d += `<radialGradient id="${uid}${k}o" cx=".5" cy="1" r="1.05"><stop offset="0" stop-color="${p.deep}"/><stop offset=".45" stop-color="${p.mid}"/><stop offset=".82" stop-color="${p.light}"/><stop offset="1" stop-color="${p.edge}"/></radialGradient>`;
      d += `<radialGradient id="${uid}${k}i" cx=".5" cy="1" r="1.1"><stop offset="0" stop-color="${p.deep}"/><stop offset=".6" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.light}"/></radialGradient>`;
      d += `<linearGradient id="${uid}${k}l" x1="0" y1="1" x2=".3" y2="0"><stop offset="0" stop-color="${p.deep}"/><stop offset=".55" stop-color="${p.mid}"/><stop offset=".9" stop-color="${p.light}"/><stop offset="1" stop-color="${p.edge}"/></linearGradient>`;
    }
    d += `<linearGradient id="${uid}tul" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#b85d74"/><stop offset=".5" stop-color="#e2a0b0"/><stop offset="1" stop-color="#f8dbe1"/></linearGradient>`;
    d += `<linearGradient id="${uid}tul2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#9c4560"/><stop offset=".6" stop-color="#d4899c"/><stop offset="1" stop-color="#f1c6d0"/></linearGradient>`;
    d += `<linearGradient id="${uid}lf" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${G.dark}"/><stop offset=".6" stop-color="${G.leaf}"/><stop offset="1" stop-color="${G.sage}"/></linearGradient>`;
    d += `<radialGradient id="${uid}sh"><stop offset=".55" stop-color="#12020a" stop-opacity=".45"/><stop offset="1" stop-color="#12020a" stop-opacity="0"/></radialGradient>`;
    d += `<radialGradient id="${uid}hy"><stop offset="0" stop-color="#1a0208" stop-opacity=".55"/><stop offset="1" stop-color="#1a0208" stop-opacity="0"/></radialGradient>`;
    return d + '</defs>';
  }

  const petalPath = (l, w) => `M0 0C${f(-w * 1.15)} ${f(-l * .3)} ${f(-w * .95)} ${f(-l * 1.04)} ${f(-w * .12)} ${f(-l * .95)}Q0 ${f(-l * .9)} ${f(w * .12)} ${f(-l * .95)}C${f(w * .95)} ${f(-l * 1.04)} ${f(w * 1.15)} ${f(-l * .3)} 0 0Z`;

  function rose(cx, cy, r, pal, R, uid) {
    let s = `<g transform="translate(${f(cx)} ${f(cy)})"><circle cx="${f(r * .1)}" cy="${f(r * .14)}" r="${f(r * 1.18)}" fill="url(#${uid}sh)"/><g transform="rotate(${f(R() * 360)})">`;
    const layers = [[6, 1, .66, 'o'], [5, .84, .62, 'o'], [5, .67, .58, 'o'], [4, .5, .55, 'i'], [4, .36, .5, 'i'], [3, .24, .48, 'i']];
    const P = PAL[pal];
    layers.forEach(([n, len, w, g], li) => {
      const off = R() * 360;
      for (let i = 0; i < n; i++) {
        const a = off + (i * 360) / n + (R() - .5) * 16;
        const L = r * len * (.9 + R() * .16), W = L * w;
        s += `<g transform="rotate(${f(a)})"><path d="${petalPath(L, W)}" fill="url(#${uid}${pal}${g})" stroke="${P.deep}" stroke-opacity=".45" stroke-width="${li < 3 ? 1 : .7}"/>`;
        s += `<path d="M${f(-W * .55)} ${f(-L * .82)}Q0 ${f(-L * 1.02)} ${f(W * .55)} ${f(-L * .82)}" fill="none" stroke="${P.edge}" stroke-opacity="${li < 3 ? .55 : .35}" stroke-width="${f(Math.max(.8, r * .018))}" stroke-linecap="round"/></g>`;
      }
    });
    // tight spiral heart
    const c = r * .16;
    s += `<circle r="${f(c)}" fill="${P.deep}"/>`;
    for (let k = 0; k < 3; k++) s += `<path transform="rotate(${k * 120 + R() * 30})" d="M${f(-c * .9)} 0A${f(c * .9)} ${f(c * .9)} 0 0 1 ${f(c * .7)} ${f(-c * .5)}" fill="none" stroke="${P.light}" stroke-opacity=".7" stroke-width="${f(Math.max(.8, r * .022))}" stroke-linecap="round"/>`;
    return s + '</g></g>';
  }

  function bud(x, y, ang, sz, pal, uid) {
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><path d="M0 0Q2 ${-sz * 1.2} 0 ${-sz * 2.2}" stroke="${G.leaf}" stroke-width="3" fill="none"/><g transform="translate(0 ${f(-sz * 2.2)})"><path d="M0 0C${-sz * .7} ${-sz * .2} ${-sz * .55} ${-sz * 1.2} 0 ${-sz * 1.4}C${sz * .55} ${-sz * 1.2} ${sz * .7} ${-sz * .2} 0 0Z" fill="url(#${uid}${pal}l)"/><path d="M0 2C${-sz * .6} ${-sz * .1} ${-sz * .7} ${-sz * .6} ${-sz * .55} ${-sz * .9}L0 ${-sz * .2}L${sz * .55} ${-sz * .9}C${sz * .7} ${-sz * .6} ${sz * .6} ${-sz * .1} 0 2Z" fill="${G.leaf}"/></g></g>`;
  }

  function hydrangea(cx, cy, Rad, base, R) {
    let s = `<g transform="translate(${f(cx)} ${f(cy)})"><circle cx="${f(Rad * .12)}" cy="${f(Rad * .16)}" r="${f(Rad * 1.15)}" fill="url(#__UID__hy)"/>`;
    s += `<circle r="${f(Rad * .96)}" fill="${mix(base[0], '#12020a', .45)}"/>`;
    const pts = [];
    const n = Math.round((Rad * Rad) / 70);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * Rad * .9;
      pts.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    pts.sort((p, q) => p[1] - q[1]);
    for (const [x, y] of pts) {
      const fs = Rad * (.15 + R() * .07);
      const dist = Math.hypot(x + Rad * .3, y + Rad * .3) / (Rad * 1.6); // light from top-left
      const col = base[Math.floor(R() * base.length)];
      const fill = mix(mix(col, '#fff2f4', Math.max(0, .28 - dist * .3)), '#12020a', Math.min(.5, dist * .45));
      const rot = R() * 90;
      s += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})">`;
      for (let k = 0; k < 4; k++) s += `<path transform="rotate(${k * 90})" d="M0 0C${f(fs * .55)} ${f(-fs * .15)} ${f(fs * .6)} ${f(-fs)} 0 ${f(-fs * 1.05)}C${f(-fs * .6)} ${f(-fs)} ${f(-fs * .55)} ${f(-fs * .15)} 0 0Z" fill="${fill}" stroke="${mix(fill, '#12020a', .35)}" stroke-width=".6"/>`;
      s += `<circle r="${f(fs * .14)}" fill="${mix(fill, '#fff2f4', .45)}"/></g>`;
    }
    return s + '</g>';
  }

  function calla(x, y, ang, len, uid, pal) {
    const t = -len;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">
<path d="M0 0Q${f(len * .05)} ${f(t * .5)} 0 ${f(t * .78)}" stroke="${G.leaf}" stroke-width="5" fill="none" stroke-linecap="round"/>
<g transform="translate(0 ${f(t * .78)}) scale(${f(len / 300)})">
<path d="M-5 0C-22 -30 -40 -78 -34 -112C-12 -104 22 -110 46 -134C38 -86 22 -34 6 0Z" fill="url(#${uid}${pal}l)" stroke="${PAL[pal].deep}" stroke-width="1"/>
<path d="M-34 -112C-12 -104 22 -110 46 -134C30 -112 4 -96 -30 -100Z" fill="${PAL[pal].deep}" opacity=".75"/>
<path d="M0 -58Q4 -76 8 -90" stroke="#e9d6a6" stroke-opacity=".85" stroke-width="5" stroke-linecap="round" fill="none"/>
<path d="M-34 -112C-12 -104 22 -110 46 -134" stroke="${PAL[pal].edge}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".9"/>
<path d="M-5 0C-20 -28 -32 -64 -32 -96" stroke="${PAL[pal].edge}" stroke-opacity=".35" stroke-width="2" fill="none"/>
</g></g>`;
  }

  function tulip(x, y, ang, len, uid, alt) {
    const g = alt ? `${uid}tul2` : `${uid}tul`;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">
<path d="M0 0Q-8 ${f(-len * .45)} 0 ${f(-len * .8)}" stroke="${G.leaf}" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M0 ${f(-len * .1)}C-30 ${f(-len * .3)} -34 ${f(-len * .62)} -14 ${f(-len * .78)}C-22 ${f(-len * .55)} -16 ${f(-len * .3)} 0 ${f(-len * .1)}Z" fill="url(#${uid}lf)"/>
<g transform="translate(0 ${f(-len * .8)}) scale(${f(len / 260)})">
<path d="M-4 0C-30 -6 -32 -52 -6 -82C2 -60 12 -40 6 0Z" fill="url(#${g})" opacity=".9"/>
<path d="M-24 -6C-46 -30 -36 -70 -26 -84C-14 -64 -2 -42 0 0C-10 2 -18 -2 -24 -6Z" fill="url(#${g})" stroke="#9c4560" stroke-opacity=".4"/>
<path d="M24 -6C46 -30 36 -70 26 -84C14 -64 2 -42 0 0C10 2 18 -2 24 -6Z" fill="url(#${g})" stroke="#9c4560" stroke-opacity=".4"/>
<path d="M-26 -84C-20 -70 -12 -50 -6 -30M26 -84C20 -70 12 -50 6 -30" stroke="#fbe6ea" stroke-opacity=".6" stroke-width="1.6" fill="none"/>
</g></g>`;
  }

  function leaf(x, y, ang, l, w, uid) {
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><path d="M0 0C${f(w)} ${f(-l * .25)} ${f(w * .8)} ${f(-l * .8)} 0 ${f(-l)}C${f(-w * .8)} ${f(-l * .8)} ${f(-w)} ${f(-l * .25)} 0 0Z" fill="url(#${uid}lf)"/><path d="M0 0Q${f(w * .1)} ${f(-l * .5)} 0 ${f(-l * .95)}" stroke="${G.sage}" stroke-opacity=".6" stroke-width="1" fill="none"/></g>`;
  }

  function eucalyptus(x, y, ang, len, R) {
    let s = `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><path d="M0 0Q${f(len * .08)} ${f(-len * .5)} 0 ${f(-len)}" stroke="${G.eucD}" stroke-width="2.2" fill="none"/>`;
    for (let t = .12; t < 1; t += .11) {
      const yy = -len * t, side = (Math.round(t * 100) % 2 ? 1 : -1), rr = 9 + (1 - t) * 9 + R() * 4;
      s += `<ellipse cx="${f(side * rr * .9)}" cy="${f(yy)}" rx="${f(rr)}" ry="${f(rr * .78)}" fill="${mix(G.euc, G.eucD, R() * .5)}" stroke="${G.eucD}" stroke-opacity=".5" stroke-width=".8"/>`;
    }
    return s + '</g>';
  }

  let counter = 0;
  /* Corner bouquet; anchored to the top-left corner of a 640×640 box. Mirror with CSS for other corners. */
  function corner(seed, variant) {
    const R = rng(seed), uid = 'fl' + (++counter) + '_';
    let s = `<svg viewBox="0 0 640 640" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${defs(uid)}`;
    // greenery fan
    for (let i = 0; i < 8; i++) s += eucalyptus(60 + R() * 40, 60 + R() * 40, 98 + i * 10 + R() * 6, 420 + R() * 150, R);
    for (let i = 0; i < 10; i++) s += leaf(150 + R() * 90, 150 + R() * 90, 96 + i * 9 + R() * 8, 170 + R() * 80, 36 + R() * 12, uid);
    s += calla(170, 190, 112, 340, uid, 'rasp');
    s += calla(190, 160, 128, 300, uid, variant ? 'berry' : 'rasp');
    s += tulip(150, 230, 152, 330, uid, false);
    s += tulip(240, 120, 104, 300, uid, true);
    s += calla(140, 210, 160, 280, uid, 'rasp');
    s += hydrangea(330, 92, 98, ['#590D20', '#6e1530', '#7f2440', '#90234F'], R).replace(/__UID__/g, uid);
    s += hydrangea(92, 330, 96, ['#AD606D', '#b8737f', '#c48892', '#9c5160'], R).replace(/__UID__/g, uid);
    s += hydrangea(300, 300, 62, ['#AD606D', '#9c5160', '#c48892'], R).replace(/__UID__/g, uid);
    s += bud(380, 210, 118, 18, 'rasp', uid) + bud(210, 380, 150, 16, 'dusty', uid);
    s += rose(410, 150, 52, 'burg', R, uid);
    s += rose(150, 420, 50, 'berry', R, uid);
    s += rose(240, 245, 78, variant ? 'dusty' : 'rasp', R, uid);
    s += rose(130, 130, 128, 'rasp', R, uid);
    return s + '</svg>';
  }

  /* Horizontal garland used as a section ornament */
  function garland(seed) {
    const R = rng(seed), uid = 'gl' + (++counter) + '_';
    let s = `<svg viewBox="0 0 600 170" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${defs(uid)}`;
    for (let i = 0; i < 4; i++) { s += eucalyptus(300, 92, -104 + i * 8, 210 + R() * 60, R); s += eucalyptus(300, 92, 104 - i * 8, 210 + R() * 60, R); }
    for (let i = 0; i < 3; i++) { s += leaf(300, 95, -78 - i * 10, 120, 26, uid); s += leaf(300, 95, 78 + i * 10, 120, 26, uid); }
    s += hydrangea(222, 92, 40, ['#590D20', '#7f2440', '#90234F'], R).replace(/__UID__/g, uid);
    s += hydrangea(378, 92, 40, ['#AD606D', '#c48892', '#9c5160'], R).replace(/__UID__/g, uid);
    s += rose(258, 100, 34, 'dusty', R, uid) + rose(342, 100, 34, 'berry', R, uid) + rose(300, 88, 50, 'rasp', R, uid);
    return s + '</svg>';
  }

  /* Intertwined monogram inside a fine botanical ring */
  function monogram(L, Rt, opts) {
    opts = opts || {};
    const uid = 'mg' + (++counter);
    const stroke = opts.color || 'currentColor';
    let laurel = '';
    for (let side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = (side < 0 ? 200 : -20) + side * -i * 15;
      const rad = (a * Math.PI) / 180, x = 100 + Math.cos(rad) * 86, y = 100 + Math.sin(rad) * 86;
      laurel += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="7" ry="2.6" transform="rotate(${f(a + 90 + side * 30)} ${f(x)} ${f(y)})" fill="${stroke}" opacity=".75"/>`;
    }
    return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" class="mono-svg" role="img" aria-label="${L} and ${Rt} monogram">
<defs><clipPath id="${uid}c"><rect x="100" y="98" width="70" height="80"/></clipPath></defs>
<circle cx="100" cy="100" r="94" fill="none" stroke="${stroke}" stroke-width=".8" opacity=".7"/>
<circle cx="100" cy="100" r="78" fill="none" stroke="${stroke}" stroke-width=".5" opacity=".55"/>
${laurel}
<text x="88" y="128" text-anchor="middle" font-family="Pinyon Script, cursive" font-size="104" fill="${stroke}">${L}</text>
<text x="114" y="138" text-anchor="middle" font-family="Pinyon Script, cursive" font-size="104" fill="${opts.accent || stroke}" opacity=".96">${Rt}</text>
<g clip-path="url(#${uid}c)"><text x="88" y="128" text-anchor="middle" font-family="Pinyon Script, cursive" font-size="104" fill="${stroke}">${L}</text></g>
<path d="M100 14l3 4-3 4-3-4z M100 178l3 4-3 4-3-4z" fill="${stroke}" opacity=".8"/>
</svg>`;
  }

  global.Floral = { corner, garland, monogram, PAL };
})(window);
