// Virat Kohli's auction.
//  1. Intro: the ground cracks, broken pieces rise out of the crack and build the poster, "THE KING HAS ARRIVED", the poster zaps out.
//  2. His own crimson-and-gold screen. Every 10 Cr (10, 20, 30, 40) it gets angrier: new colours, more fire, harder shakes, lightning.
//  3. Every bid sends cash flying up the screen.
(() => {
  'use strict';
  let on = false, tier = -1, cv = null, g = null, raf = 0, parts = [], lastT = 0, flying = 0, spr = null, bolt = 0, introEl = null, introT = [];
  let EW = 0, EH = 0;
  const body = document.body, lite = () => window.__lgLite || 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEPS = [1000, 2000, 3000, 4000];                       // bids in lakh: 10, 20, 30, 40 Cr
  const tierOf = (bid) => STEPS.filter((s) => bid >= s).length;
  const WORDS = ['', "10 CR. THE STORM BREAKS.", '20 CR. NOBODY BLINKS.', '30 CR. UNSTOPPABLE.', '40 CR. THE KING DECIDES.'];
  
  // storm: rain on a canvas, and slow dark clouds
  const DROPS = [90, 140, 210, 300, 420];
  const wantDrops = () => Math.round(DROPS[Math.max(0, tier)] * (lite() ? 0.5 : 1));
  const mkp = (init) => ({ x: rand(-100, EW + 100), y: init ? rand(0, EH) : rand(-60, -5), l: rand(12, 30), v: rand(16, 28), a: rand(0.3, 0.7) });
  function startRain() {
    if (lite() >= 2 || reduced()) return;
    cv = document.createElement('canvas'); cv.id = 'kembers'; EW = innerWidth; EH = innerHeight; cv.width = EW; cv.height = EH; document.body.appendChild(cv); g = cv.getContext('2d');
    parts = Array.from({ length: wantDrops() }, () => mkp(true));
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || now - lastT < 33) return; lastT = now;
      const k = 1 + 0.18 * Math.max(0, tier), N = wantDrops(), slant = 0.22 + 0.06 * Math.max(0, tier);
      while (parts.length < N) parts.push(mkp(false)); if (parts.length > N + 8) parts.length = N;
      g.clearRect(0, 0, EW, EH); g.lineCap = 'round'; g.lineWidth = 1.7;
      for (const p of parts) {
        p.y += p.v * k; p.x += p.v * k * slant; if (p.y > EH + 20) Object.assign(p, mkp(false));
        g.strokeStyle = `rgba(215,232,255,${p.a})`; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.l * slant * k, p.y - p.l * k); g.stroke();
      }
    };
    raf = requestAnimationFrame(frame);
  }
  function stopRain() { cancelAnimationFrame(raf); raf = 0; if (cv) cv.remove(); cv = null; g = null; parts = []; }
  function clouds(add) {
    const old = document.getElementById('kclouds'); if (old) old.remove();
    if (!add || lite() >= 2 || reduced()) return;
    const d = document.createElement('div'); d.id = 'kclouds'; d.innerHTML = '<i class="c1"></i><i class="c2"></i>'; document.body.appendChild(d);
  }
  // a forked bolt from the sky; also used to light the sword
  function boltPath(x0, y1, W) {
    const out = []; const walk = (x, y, ang, len, w, depth) => { let d = `M${x.toFixed(1)} ${y.toFixed(1)}`, run = 0;
      while (run < len) { const st = rand(18, 40); ang += rand(-0.35, 0.35); x += Math.cos(ang) * st * 0.9; y += Math.abs(Math.sin(ang)) * st; run += st; d += `L${x.toFixed(1)} ${y.toFixed(1)}`; if (y > y1) break;
        if (depth < 2 && Math.random() < 0.16) walk(x, y, ang + rand(0.5, 1) * (Math.random() < 0.5 ? 1 : -1) + Math.PI / 2 - Math.PI / 2, len * 0.45, w * 0.55, depth + 1); }
      out.push({ d, w }); };
    walk(x0, -10, Math.PI / 2 + rand(-0.15, 0.15), y1 * 1.15, 1, 0); return out;
  }
  function strike(x0, y1, big) {
    if (reduced()) return; const W = innerWidth, H = innerHeight, el = document.createElement('div'); el.className = 'kstrike';
    const P = boltPath(x0 == null ? rand(0.08, 0.92) * W : x0, y1 == null ? H * rand(0.45, 0.85) : y1, W);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${['g', 'o', 'w'].map((k) => P.map((p) => `<path class="bl-${k}" d="${p.d}" style="stroke-width:${({ g: 16, o: 5, w: 2 })[k] * p.w}px"/>`).join('')).join('')}</svg>`;
    document.body.appendChild(el);
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.25, offset: 0.22 }, { opacity: 1, offset: 0.34 }, { opacity: 0 }], { duration: big ? 650 : 480, easing: 'linear' }).onfinish = () => el.remove();
    const f = document.createElement('div'); f.className = 'kbolt'; document.body.appendChild(f); setTimeout(() => f.remove(), 520);
    try { setTimeout(() => window.playLegendSound && window.playLegendSound('thunder'), rand(120, 520)); } catch (e) { /* optional */ }
  }

  // ---------- the intro ----------
  function crackPaths(W, H) {                                  // jagged cracks spreading from one point, with side branches
    const cx = W / 2, cy = H * 0.66, out = [];
    const walk = (x, y, a, len, w, depth) => {
      let d = `M${x.toFixed(1)} ${y.toFixed(1)}`, run = 0;
      while (run < len) {
        const s = rand(26, 58); a += rand(-0.38, 0.38); x += Math.cos(a) * s; y += Math.sin(a) * s * 0.8; run += s; d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
        if (depth < 2 && Math.random() < 0.2) walk(x, y, a + rand(0.6, 1.2) * (Math.random() < 0.5 ? 1 : -1), len * 0.4, w * 0.6, depth + 1);
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) break;
      }
      out.push({ d, w });
    };
    const n = lite() ? 7 : 11;
    for (let i = 0; i < n; i++) walk(cx + rand(-14, 14), cy + rand(-8, 8), (i / n) * 6.283 + rand(-0.2, 0.2), Math.max(W, H) * rand(0.45, 0.85), 1, 0);
    return out;
  }
  function posterShards(box, W, H) {                           // broken-glass pieces that fly up out of the crack and snap together
    const cols = lite() ? 4 : 6, rows = lite() ? 5 : 8, P = [];
    for (let r = 0; r <= rows; r++) { P[r] = []; for (let c = 0; c <= cols; c++) P[r][c] = [c / cols * W + (c && c < cols ? rand(-0.35, 0.35) * W / cols : 0), r / rows * H + (r && r < rows ? rand(-0.35, 0.35) * H / rows : 0)]; }
    const tris = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = P[r][c], b = P[r][c + 1], d = P[r + 1][c], e = P[r + 1][c + 1];
      const flip = (r + c) % 2; tris.push(flip ? [a, b, d] : [a, b, e], flip ? [b, e, d] : [a, e, d]);
    }
    const anims = [];
    for (const t of tris) {
      const s = document.createElement('i'); s.className = 'kshard'; s.style.clipPath = `polygon(${t.map((p) => p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px').join(',')})`;
      box.appendChild(s);
      const my = (t[0][1] + t[1][1] + t[2][1]) / 3 / H, mx = (t[0][0] + t[1][0] + t[2][0]) / 3 / W - 0.5;
      const dx = mx * W * rand(0.8, 2.2) + rand(-120, 120), dy = innerHeight * rand(0.5, 1.1) - my * H * 0.2;
      anims.push(s.animate([{ transform: `translate(${dx}px,${dy}px) rotate(${rand(-160, 160)}deg) scale(${rand(0.3, 0.8)})`, opacity: 0, filter: 'brightness(3)' }, { opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1, filter: 'brightness(1)' }], { duration: rand(750, 1150), delay: (1 - my) * 520 + rand(0, 160), easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'both' }));
    }
    return anims;
  }
  function intro() {
    if (reduced()) return;
    const W = innerWidth, H = innerHeight, ph = Math.min(H * 0.8, 720), pw = ph * 401 / 498;
    const el = introEl = document.createElement('div'); el.id = 'kintro'; el.style.setProperty('--pw', pw + 'px'); el.style.setProperty('--ph', ph + 'px');
    const cr = crackPaths(W, H);
    el.innerHTML = `<div class="ki-dark"></div><div class="ki-glow"></div>
      <svg class="ki-crack" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${['g', 'o', 'w'].map((k) => cr.map((p) => `<path class="kc-${k}" d="${p.d}" style="stroke-width:${({ g: 14, o: 5, w: 1.8 })[k] * p.w}px"/>`).join('')).join('')}</svg>
      <div class="ki-poster"><div class="ki-ph" style="width:${pw}px;height:${ph}px"></div></div>
      <div class="ki-ring"></div><div class="ki-t1">THE KING</div><div class="ki-t2">HAS ARRIVED</div><div class="ki-skip">tap to skip</div><div class="ki-flash"></div>`;
    document.body.appendChild(el);
    const T = (fn, ms) => introT.push(setTimeout(fn, ms));
    const paths = [...el.querySelectorAll('.ki-crack path')];
    for (const p of paths) { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: rand(600, 1000), delay: rand(0, 220), easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'both' }); }
    body.classList.add('kquake'); T(() => body.classList.remove('kquake'), 1700);
    try { window.playLegendSound && window.playLegendSound('kintro'); } catch (e) { /* optional */ }
    // debris falling from the crack
    for (let i = 0; i < (lite() ? 10 : 26); i++) { const d = document.createElement('i'); d.className = 'ki-deb'; d.style.cssText = `left:${50 + rand(-12, 12)}vw;top:66vh;width:${rand(5, 16)}px;height:${rand(5, 16)}px`; el.appendChild(d);
      d.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${rand(-45, 45)}vw,${rand(-55, -10)}vh) rotate(${rand(-300, 300)}deg)`, opacity: 1, offset: 0.45 }, { transform: `translate(${rand(-60, 60)}vw,${rand(40, 60)}vh) rotate(${rand(-500, 500)}deg)`, opacity: 0 }], { duration: rand(1400, 2200), delay: 650 + rand(0, 500), easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'both' }); }
    const pos = el.querySelector('.ki-poster'), box = el.querySelector('.ki-ph');
    T(() => { pos.style.opacity = 1; const an = posterShards(box, pw, ph); an.forEach((a) => a.play()); }, 1050);
    T(() => el.classList.add('beat'), 2500);                    // flash, ring, the poster pulses once
    T(() => el.classList.add('txt'), 2750);                     // the words slam in; poster darkens
    T(() => el.classList.add('zap'), 4300);                     // the poster zaps out like a screen switching off
    T(() => el.classList.add('out'), 4900);
    T(end, 5500);
    el.addEventListener('click', () => { el.classList.add('out'); T(end, 380); }, { once: true });
  }
  function end() { introT.forEach(clearTimeout); introT = []; body.classList.remove('kquake'); if (introEl) { introEl.remove(); introEl = null; } }

  // ---------- the tiers ----------
  function banner(text) {
    if (!text || reduced()) return;
    const b = document.createElement('div'); b.className = 'kbanner'; b.textContent = text; document.body.appendChild(b);
    b.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(2.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.14 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.04)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.25)' }], { duration: 1900, easing: 'ease-out' }).onfinish = () => b.remove();
  }
  function lightning() {
    clearTimeout(bolt); if (!on || reduced() || lite() >= 2) return;
    const gap = [[5500, 9500], [3200, 6000], [2200, 4200], [1300, 2600], [700, 1600]][Math.max(0, tier)];
    bolt = setTimeout(() => { if (!on) return; if (tier === 0) { const f = document.createElement('div'); f.className = 'kbolt soft'; document.body.appendChild(f); setTimeout(() => f.remove(), 520); } else { strike(null, null, tier >= 3); if (tier >= 3) shake(); } lightning(); }, rand(gap[0], gap[1]));
  }
  function level(bid) {
    if (!on) return; const t = tierOf(bid || 0); if (t === tier) return;
    const up = t > tier && tier >= 0; tier = t; body.dataset.kt = t;
    if (up) { banner(WORDS[t]); shake(); strike(null, null, true); }
    lightning();
  }
  function shake() { if (reduced()) return; body.classList.remove('kshake'); void body.offsetWidth; body.classList.add('kshake'); setTimeout(() => body.classList.remove('kshake'), 520); }

  function bid(amount) {
    if (!on || reduced()) return;
    if (amount) level(amount);
    try { window.playLegendSound && window.playLegendSound('cash'); } catch (e) { /* optional */ }
    if (tier >= 1) shake();
    const n = (lite() >= 2 ? 3 : lite() ? 6 : 11) + Math.max(0, tier) * 3;
    for (let i = 0; i < n && flying < 60; i++) {
      const el = document.createElement('i'); el.className = 'kcash'; el.textContent = '₹'; const x0 = rand(3, 94), side = Math.random() < 0.5;
      el.style.left = x0 + 'vw'; document.body.appendChild(el); flying++;
      const rise = rand(55, 105), drift = rand(-14, 14) * (side ? 1 : -1), rot = rand(-260, 260), dur = rand(1300, 2300);
      const a = el.animate([{ transform: 'translate(0,0) rotate(0deg) scale(.7)', opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: `translate(${drift}vw,-${rise}vh) rotate(${rot}deg) scale(1.15)`, opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.4,1)', delay: rand(0, 220) });
      a.onfinish = () => { el.remove(); flying--; };
    }
    const f = document.createElement('div'); f.className = 'kflash'; document.body.appendChild(f); setTimeout(() => f.remove(), 450);
  }

  // ---------- sold: a sword falls from the storm and drives into the ground, then the sold animation plays ----------
  function sword(done) {
    if (reduced()) return done();
    const W = innerWidth, H = innerHeight, sh = Math.min(H * 0.72, 600), sw = sh * 0.2, gy = H * 0.8, left = W / 2 - sw / 2, top = gy - sh * 0.9;
    const el = document.createElement('div'); el.id = 'ksword';
    el.innerHTML = `<div class="ks-dark"></div><div class="ks-ground"></div>
      <svg class="ks-blade" viewBox="0 0 100 500" style="left:${left}px;top:${top}px;width:${sw}px;height:${sh}px" aria-hidden="true"><defs><linearGradient id="ksg" x1="0" x2="1"><stop offset="0" stop-color="#8fa4c4"/><stop offset=".48" stop-color="#ffffff"/><stop offset=".52" stop-color="#cfdcf0"/><stop offset="1" stop-color="#6f86aa"/></linearGradient></defs>
        <path d="M50 500 L38 118 L38 96 L62 96 L62 118 Z" fill="url(#ksg)"/><path d="M50 478 L50 112" stroke="#7f95b8" stroke-width="2.2"/>
        <rect x="6" y="80" width="88" height="16" rx="7" fill="#c9d6ea"/><rect x="6" y="80" width="88" height="5" rx="3" fill="#fff"/><circle cx="8" cy="88" r="7" fill="#aebfd8"/><circle cx="92" cy="88" r="7" fill="#aebfd8"/>
        <rect x="42" y="30" width="16" height="52" rx="5" fill="#1b2538"/><path d="M42 40 L58 46 M42 54 L58 60 M42 68 L58 74" stroke="#5d7396" stroke-width="2"/><circle cx="50" cy="20" r="13" fill="#c9d6ea"/><circle cx="50" cy="20" r="5" fill="#fff"/></svg>
      <div class="ks-ring"></div><div class="ks-flash"></div>`;
    document.body.appendChild(el);
    const blade = el.querySelector('.ks-blade'), ring = el.querySelector('.ks-ring'); ring.style.top = gy + 'px';
    const fall = blade.animate([{ transform: `translateY(${-top - sh - 60}px) rotate(-2deg)` }, { transform: 'translateY(0) rotate(0)' }], { duration: 620, delay: 380, easing: 'cubic-bezier(.55,0,1,.6)', fill: 'both' });
    const hit = setTimeout(() => {
      el.classList.add('hit'); body.classList.add('kquake'); setTimeout(() => body.classList.remove('kquake'), 1200);
      try { window.playLegendSound && window.playLegendSound('sword'); } catch (e) { /* optional */ }
      blade.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(2.2deg)', offset: 0.18 }, { transform: 'rotate(-1.6deg)', offset: 0.4 }, { transform: 'rotate(.9deg)', offset: 0.62 }, { transform: 'rotate(0)' }], { duration: 900, easing: 'ease-out' });
      const P = crackPaths(W, H).slice(0, 8); const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sv.setAttribute('class', 'ks-crack'); sv.setAttribute('viewBox', `0 0 ${W} ${H}`);
      sv.innerHTML = P.map((p) => `<path d="${p.d.replace(/^M[\d.]+ [\d.]+/, `M${W / 2} ${gy}`)}" style="stroke-width:${rand(1.5, 3.2)}px"/>`).join(''); el.appendChild(sv);
      sv.querySelectorAll('path').forEach((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 520, easing: 'ease-out', fill: 'both' }); });
      for (let i = 0; i < (lite() ? 10 : 26); i++) { const d = document.createElement('i'); d.className = 'ki-deb'; d.style.cssText = `left:${W / 2 + rand(-40, 40)}px;top:${gy}px;width:${rand(4, 12)}px;height:${rand(4, 12)}px`; el.appendChild(d);
        d.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${rand(-260, 260)}px,${rand(-260, -60)}px) rotate(${rand(-300, 300)}deg)`, opacity: 1, offset: 0.45 }, { transform: `translate(${rand(-340, 340)}px,${rand(40, 160)}px) rotate(${rand(-500, 500)}deg)`, opacity: 0 }], { duration: rand(800, 1300), easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'both' }); }
    }, 1000);
    const bolt1 = setTimeout(() => { strike(W / 2, gy * 0.9, true); el.classList.add('lit'); }, 1700);
    const next = setTimeout(() => { done(); }, 2850);
    setTimeout(() => { el.classList.add('out'); }, 2900); setTimeout(() => { el.remove(); }, 3600);
    el.addEventListener('click', () => { clearTimeout(hit); clearTimeout(bolt1); clearTimeout(next); el.remove(); done(); }, { once: true });
  }

  window.kohli = {
    set(flag) {
      if (flag === on) return; on = flag; body.classList.toggle('kohli', flag);
      if (flag) { tier = -1; body.dataset.kt = 0; startRain(); clouds(true); intro(); tier = 0; lightning(); }
      else { clearTimeout(bolt); stopRain(); clouds(false); end(); tier = -1; delete body.dataset.kt; document.querySelectorAll('.kbanner,.kbolt,.kstrike').forEach((n) => n.remove()); }
    },
    level, bid, sword, strike,
    get on() { return on; },
  };
})();
