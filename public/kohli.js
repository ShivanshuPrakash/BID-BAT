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
  // ABD only: a few drifting fog patches tinted with the colour of the team that is winning the bid (plain gradients, opacity/transform only)
  let fogEl = null;
  function fog(on_) {
    if (!on_ || reduced()) { if (fogEl) { fogEl.remove(); fogEl = null; } return; }
    if (fogEl) return;
    fogEl = document.createElement('div'); fogEl.id = 'abdfog';
    fogEl.innerHTML = '<i></i><i></i><i></i><i></i><i></i>'; document.body.appendChild(fogEl);
  }
  function holder(col) { if (fogEl && col) fogEl.style.setProperty('--fg', col); }
  function end() { clearTimeout(introT); if (introEl) { introEl.remove(); introEl = null; } }
  function banner(text) {
    if (!text || reduced()) return;
    const b = document.createElement('div'); b.className = 'kbanner'; b.textContent = text; document.body.appendChild(b); setTimeout(() => b.remove(), 1700);
  }
  function level(bid) {
    if (!on) return; const t = tierOf(bid || 0); if (t === tier) return;
    const up = t > tier && tier >= 0; tier = t; body.dataset.kt = t; if (up) banner(cur.words[t]);
  }
  window.kohli = {
    set(who) {
      const sp = who ? SPECIALS[who] : null, flag = !!sp;
      if (flag === on && (!flag || sp === cur)) return;
      if (on) { body.classList.remove(cur.cls); fog(false); end(); tier = -1; delete body.dataset.kt; document.querySelectorAll('.kbanner').forEach((n) => n.remove()); on = false; }
      if (flag) { cur = sp; on = true; body.classList.add(cur.cls); fog(cur.cls === 'abd'); tier = 0; body.dataset.kt = 0; intro(); }
    },
    level, bid: level, holder,
    get on() { return on; },
  };
})();
