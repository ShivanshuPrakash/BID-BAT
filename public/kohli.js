// Virat Kohli's auction: when he comes up for bidding the whole screen turns to fire,
// "THE KING HAS ARRIVED" plays once, and every bid sends cash flying up the screen.
(() => {
  'use strict';
  let on = false, cv = null, g = null, raf = 0, parts = [], lastT = 0, flying = 0, spr = null;
  const body = document.body, lite = () => window.__lgLite || 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function sprite() {
    if (spr) return spr; spr = document.createElement('canvas'); spr.width = spr.height = 48; const x = spr.getContext('2d'), gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.3, 'rgba(255,140,30,.8)'); gr.addColorStop(1, 'rgba(255,50,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 48, 48); return spr;
  }
  function startEmbers() {
    if (lite() >= 2 || reduced()) return;
    cv = document.createElement('canvas'); cv.id = 'kembers'; const W = Math.ceil(innerWidth / 2), H = Math.ceil(innerHeight / 2); cv.width = W; cv.height = H; document.body.appendChild(cv); g = cv.getContext('2d');
    const N = lite() ? 22 : 46, sp = sprite();
    const mk = (init) => ({ x: rand(0, W), y: init ? rand(0, H) : H + 10, vx: rand(-0.15, 0.25), vy: rand(-0.7, -1.7), r: rand(3, 9), l: init ? rand(0.2, 1) : 1, d: rand(0.002, 0.006), w: rand(0, 6.28) });
    parts = Array.from({ length: N }, () => mk(true));
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || now - lastT < 33) return; lastT = now;
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        p.w += 0.05; p.x += p.vx + Math.sin(p.w) * 0.25; p.y += p.vy; p.l -= p.d * 2;
        if (p.l <= 0 || p.y < -10) Object.assign(p, mk(false));
        g.globalAlpha = Math.min(1, p.l * 1.2) * 0.8; g.drawImage(sp, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
  }
  function stopEmbers() { cancelAnimationFrame(raf); raf = 0; if (cv) cv.remove(); cv = null; g = null; parts = []; }

  function flames(add) {                       // two layers of flame tongues along the bottom edge (only moving transforms, so it stays light)
    const old = document.getElementById('kflames'); if (old) old.remove();
    if (!add || lite() >= 2 || reduced()) return;
    const d = document.createElement('div'); d.id = 'kflames'; d.innerHTML = '<i class="f1"></i><i class="f2"></i>'; document.body.appendChild(d);
  }
  function intro() {
    if (reduced()) return;
    const el = document.createElement('div'); el.id = 'kintro';
    el.innerHTML = '<div class="kin-bg"></div><img class="kin-ph" src="/epic/virat-kohli.jpg" alt=""><div class="kin-18">18</div><div class="kin-l1">THE KING</div><div class="kin-l2">HAS ARRIVED</div><div class="kin-l3">THE GOAT IS BACK</div>';
    document.body.appendChild(el);
    try { window.playLegendSound && window.playLegendSound('kintro'); } catch (e) { /* sound is optional */ }
    setTimeout(() => el.classList.add('out'), 3300); setTimeout(() => el.remove(), 3900);
  }

  // cash notes flying up the screen; fewer when the computer is slow
  function bid() {
    if (!on || reduced()) return;
    try { window.playLegendSound && window.playLegendSound('cash'); } catch (e) { /* optional */ }
    const n = lite() >= 2 ? 3 : lite() ? 6 : 11;
    for (let i = 0; i < n && flying < 40; i++) {
      const el = document.createElement('i'); el.className = 'kcash'; el.textContent = '₹'; const x0 = rand(3, 94), side = Math.random() < 0.5;
      el.style.left = x0 + 'vw'; document.body.appendChild(el); flying++;
      const rise = rand(55, 105), drift = rand(-14, 14) * (side ? 1 : -1), rot = rand(-260, 260), dur = rand(1300, 2300);
      const a = el.animate([{ transform: 'translate(0,0) rotate(0deg) scale(.7)', opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: `translate(${drift}vw,-${rise}vh) rotate(${rot}deg) scale(1.15)`, opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.4,1)', delay: rand(0, 220) });
      a.onfinish = () => { el.remove(); flying--; };
    }
    const f = document.createElement('div'); f.className = 'kflash'; document.body.appendChild(f); setTimeout(() => f.remove(), 450);
  }

  window.kohli = {
    set(flag) {
      if (flag === on) return; on = flag; body.classList.toggle('kohli', flag);
      if (flag) { startEmbers(); flames(true); intro(); } else { stopEmbers(); flames(false); const k = document.getElementById('kintro'); if (k) k.remove(); }
    },
    bid,
    get on() { return on; },
  };
})();
