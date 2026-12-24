// Virat Kohli's auction, kept deliberately light: a short poster intro, a dark storm colour scheme that changes every 10 Cr, and a text banner.
// No canvas, no particles, no filters: only opacity and transform animations.
(() => {
  'use strict';
  let on = false, tier = -1, introEl = null, introT = 0, cur = null;
  const body = document.body, STEPS = [1000, 2000, 3000, 4000];
  const tierOf = (bid) => STEPS.filter((s) => bid >= s).length;
  const SPECIALS = {
    'Virat Kohli': { cls: 'kohli', img: '/epic/king-poster.jpg', t1: 'THE KING', t2: 'HAS ARRIVED', words: ['', '10 CR. THE STORM BREAKS.', '20 CR. NOBODY BLINKS.', '30 CR. UNSTOPPABLE.', '40 CR. THE KING DECIDES.'] },
    'AB de Villiers': { cls: 'abd', img: '/epic/abd-poster.jpg', t1: 'THE ALIEN', t2: 'HAS ARRIVED', words: ['', '10 CR. SIGNAL DETECTED.', '20 CR. NOT FROM THIS EARTH.', '30 CR. 360 DEGREES.', '40 CR. THE ALIEN LANDS.'] },
    'Chris Gayle': { cls: 'cg', img: '/epic/gayle-poster.jpg', t1: 'UNIVERSE BOSS', t2: 'HAS ARRIVED', words: ['', '10 CR. GAYLE STORM WARMING UP.', '20 CR. SIXES FROM ANOTHER PLANET.', '30 CR. THE BOSS DOES NOT ASK.', '40 CR. UNIVERSE BOSS RULES.'] },
  };
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function intro() {
    if (reduced()) return;
    const el = introEl = document.createElement('div'); el.id = 'kintro'; el.className = cur.cls;
    el.innerHTML = '<img class="ki-img" src="' + cur.img + '" alt=""><div class="ki-t1">' + cur.t1 + '</div><div class="ki-t2">' + cur.t2 + '</div>';
    document.body.appendChild(el);
    introT = setTimeout(end, 2800); el.addEventListener('click', end, { once: true });
  }
  // ---- effects that grow with the price (all plain CSS animations on a handful of elements: no canvas, no filters) ----
  // ABD: drifting fog patches in different colours; more patches, stronger and more colourful at each 10 Cr
  const FOG = ['#3dffb0', '#7a5cff', '#ff3dcb', '#ffd23d', '#3dd8ff', '#ff6a3d', '#b6ff3d', '#ff3d5a'], FOGN = [3, 4, 6, 7, 8], FOGO = [0.14, 0.17, 0.2, 0.24, 0.27];
  let fogEl = null, holderCol = '#3dffb0';
  function fog(t) {
    if (t < 0 || reduced()) { if (fogEl) { fogEl.remove(); fogEl = null; } return; }
    if (!fogEl) { fogEl = document.createElement('div'); fogEl.id = 'abdfog'; fogEl.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>'; document.body.appendChild(fogEl); }
    const ps = fogEl.children;
    for (let i = 0; i < ps.length; i++) { ps[i].style.display = i < FOGN[t] ? '' : 'none'; ps[i].style.setProperty('--fg', i < 2 ? holderCol : FOG[(i + t) % FOG.length]); }   // the first two follow the team holding the bid
    fogEl.style.setProperty('--fo', FOGO[t]);
  }
  function holder(col) { if (col && col !== holderCol) { holderCol = col; if (fogEl && on && cur && cur.cls === 'abd') fog(Math.max(0, tier)); } }
  // Kohli: rain and falling money, from 10 Cr up
  let rainEl = null, cashEl = null;
  const CASH = [0, 4, 7, 10, 14], RAIN = [0, 0.22, 0.34, 0.46, 0.6];
  function storm(t) {
    if (t <= 0 || reduced()) { if (rainEl) { rainEl.remove(); rainEl = null; } if (cashEl) { cashEl.remove(); cashEl = null; } return; }
    if (!rainEl) { rainEl = document.createElement('div'); rainEl.id = 'krain'; document.body.appendChild(rainEl); }
    rainEl.style.opacity = RAIN[t]; rainEl.style.animationDuration = (1.1 - t * 0.15).toFixed(2) + 's';
    if (!cashEl) { cashEl = document.createElement('div'); cashEl.id = 'kcash'; document.body.appendChild(cashEl); }
    const n = CASH[t]; while (cashEl.children.length < n) { const c = document.createElement('i'); c.textContent = '₹'; c.style.setProperty('--x', Math.round(Math.random() * 96) + 'vw'); c.style.setProperty('--d', (2.4 + Math.random() * 2).toFixed(1) + 's'); c.style.setProperty('--w', (Math.random() * 3).toFixed(1) + 's'); c.style.setProperty('--r', Math.round(Math.random() * 360) + 'deg'); cashEl.appendChild(c); }
  }
  function effects(t) { if (!cur) return; if (cur.cls === 'abd') fog(t); else if (cur.cls === 'kohli') storm(t); }
  function end() { clearTimeout(introT); if (introEl) { introEl.remove(); introEl = null; } }
  function banner(text) {
    if (!text || reduced()) return;
    const b = document.createElement('div'); b.className = 'kbanner'; b.textContent = text; document.body.appendChild(b); setTimeout(() => b.remove(), 1700);
  }
  function level(bid) {
    if (!on) return; const t = tierOf(bid || 0); if (t === tier) return;
    const up = t > tier && tier >= 0; tier = t; body.dataset.kt = t; effects(t); if (up) banner(cur.words[t]);
  }
  window.kohli = {
    set(who) {
      const sp = who ? SPECIALS[who] : null, flag = !!sp;
      if (flag === on && (!flag || sp === cur)) return;
      if (on) { body.classList.remove(cur.cls); fog(-1); storm(0); end(); tier = -1; delete body.dataset.kt; document.querySelectorAll('.kbanner').forEach((n) => n.remove()); on = false; }
      if (flag) { cur = sp; on = true; body.classList.add(cur.cls); tier = 0; effects(0); body.dataset.kt = 0; intro(); }
    },
    level, bid: level, holder,
    get on() { return on; },
  };
})();
