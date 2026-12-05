/* Custom team badges, drawn in code (no images, no real team logos).
 * A badge is a small recipe: { v:1, shape, pattern, symbol, c1, c2, c3, text }. The server keeps it as plain data. */
(function () {
  const SHAPES = [['shield', 'Shield'], ['round', 'Round'], ['crest', 'Crest'], ['banner', 'Banner'], ['hex', 'Hexagon'], ['diamond', 'Diamond']];
  const PATTERNS = [['plain', 'Plain'], ['stripes', 'Stripes'], ['split', 'Split'], ['chevron', 'Chevron'], ['rings', 'Rings'], ['sunburst', 'Sunburst'], ['checks', 'Checks']];
  const SYMBOLS = [['none', 'No symbol'], ['lion', 'Lion'], ['tiger', 'Tiger'], ['eagle', 'Eagle'], ['bull', 'Bull'], ['wolf', 'Wolf'], ['dragon', 'Dragon'], ['cobra', 'Cobra'], ['shark', 'Shark'],
    ['elephant', 'Elephant'], ['panther', 'Panther'], ['bat', 'Bat'], ['ball', 'Ball'], ['crown', 'Crown'], ['bolt', 'Lightning'], ['flame', 'Flame'], ['star', 'Star'], ['sword', 'Sword'], ['helmet', 'Helmet']];
  const DEFAULT = { v: 1, shape: 'shield', pattern: 'stripes', symbol: 'lion', c1: '#1f4da3', c2: '#f9cd05', c3: '#ffd24a', text: '' };
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const SHAPE_D = {
    shield: 'M60 6 L108 20 V58 C108 86 86 106 60 116 C34 106 12 86 12 58 V20 Z',
    round: 'M60 8 A52 52 0 1 1 59.9 8 Z',
    crest: 'M16 10 H104 V62 C104 90 82 106 60 116 C38 106 16 90 16 62 Z',
    banner: 'M18 8 H102 V106 L60 88 L18 106 Z',
    hex: 'M60 6 L106 33 V87 L60 114 L14 87 V33 Z',
    diamond: 'M60 4 L112 60 L60 116 L8 60 Z',
  };
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function sanitize(d) {
    d = d && typeof d === 'object' ? d : {};
    const col = (c, f) => (HEX.test(c || '') ? c : f);
    return { v: 1, shape: SHAPES.some((x) => x[0] === d.shape) ? d.shape : DEFAULT.shape, pattern: PATTERNS.some((x) => x[0] === d.pattern) ? d.pattern : DEFAULT.pattern,
      symbol: SYMBOLS.some((x) => x[0] === d.symbol) ? d.symbol : DEFAULT.symbol, c1: col(d.c1, DEFAULT.c1), c2: col(d.c2, DEFAULT.c2), c3: col(d.c3, DEFAULT.c3),
      text: String(d.text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) };
  }

  // symbols: drawn in a 100x100 box. f = main colour, b = the opposite (dark or light) used for details
  const circ = (cx, cy, r, f) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"/>`;
  const SYM = {
    star: (f) => `<polygon fill="${f}" points="50,12 62,38 90,41 69,60 75,88 50,73 25,88 31,60 10,41 38,38"/>`,
    bolt: (f) => `<polygon fill="${f}" points="60,6 24,56 46,56 36,94 78,40 54,40"/>`,
    flame: (f, b) => `<path fill="${f}" d="M50 8 C56 28 78 40 76 62 C75 80 62 92 50 92 C37 92 24 80 24 62 C24 48 34 40 38 26 C44 34 46 38 50 42 C54 32 52 20 50 8 Z"/><path fill="${b}" d="M50 54 C57 64 62 70 60 77 C58 84 53 86 50 86 C46 86 41 82 41 75 C41 68 46 62 50 54 Z"/>`,
    crown: (f, b) => `<path fill="${f}" d="M14 74 L10 32 L32 50 L50 20 L68 50 L90 32 L86 74 Z"/><rect x="14" y="79" width="72" height="10" rx="3" fill="${f}"/>${circ(10, 30, 5, f)}${circ(50, 18, 5, f)}${circ(90, 30, 5, f)}<circle cx="50" cy="60" r="6" fill="${b}"/>`,
    ball: (f, b) => `${circ(50, 50, 38, f)}<path d="M30 20 C46 36 46 64 30 80 M70 20 C54 36 54 64 70 80" fill="none" stroke="${b}" stroke-width="4" stroke-linecap="round"/><path d="M33 30 l-6 2 M38 40 l-7 0 M39 50 l-7 0 M38 60 l-7 0 M33 70 l-6 -2 M67 30 l6 2 M62 40 l7 0 M61 50 l7 0 M62 60 l7 0 M67 70 l6 -2" stroke="${b}" stroke-width="2.5" stroke-linecap="round"/>`,
    bat: (f, b) => `<g transform="rotate(38 50 50)"><rect x="44" y="2" width="12" height="28" rx="5" fill="${f}"/><rect x="34" y="28" width="32" height="66" rx="11" fill="${f}"/><path d="M44 12 H56 M44 18 H56 M44 24 H56" stroke="${b}" stroke-width="2.4"/><rect x="48" y="40" width="4" height="40" rx="2" fill="${b}"/></g>`,
    sword: (f, b) => `<polygon points="50,4 57,60 43,60" fill="${f}"/><rect x="30" y="60" width="40" height="8" rx="4" fill="${f}"/><rect x="45" y="68" width="10" height="18" rx="3" fill="${f}"/>${circ(50, 90, 6, f)}<line x1="50" y1="14" x2="50" y2="52" stroke="${b}" stroke-width="2"/>`,
    helmet: (f, b) => `<path fill="${f}" d="M14 66 C14 36 32 18 54 18 C74 18 88 34 88 54 L88 70 L62 70 L62 80 L36 80 L32 66 Z"/><path d="M62 52 H88 M62 60 H88 M46 34 C58 34 70 40 76 50" stroke="${b}" stroke-width="3.5" fill="none" stroke-linecap="round"/><rect x="62" y="48" width="26" height="22" fill="none" stroke="${b}" stroke-width="3.5" rx="2"/>`,
    lion: (f, b) => { let m = ''; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; m += circ((50 + 33 * Math.cos(a)).toFixed(1), (52 + 33 * Math.sin(a)).toFixed(1), 11, f); } return `${m}${circ(50, 52, 33, f)}<ellipse cx="50" cy="56" rx="21" ry="24" fill="${b}"/>${circ(41, 50, 3.6, f)}${circ(59, 50, 3.6, f)}<path d="M44 62 H56 L50 70 Z M50 70 V76 M42 78 Q50 84 58 78" fill="${f}" stroke="${f}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`; },
    tiger: (f, b) => `${circ(22, 28, 12, f)}${circ(78, 28, 12, f)}<ellipse cx="50" cy="54" rx="34" ry="32" fill="${f}"/><path d="M50 24 l-5 14 h10 z M30 34 l10 8 -4 5 z M70 34 l-10 8 4 5 z M18 52 l14 3 -1 5 z M82 52 l-14 3 1 5 z" fill="${b}"/>${circ(38, 52, 4, b)}${circ(62, 52, 4, b)}<path d="M44 64 H56 L50 71 Z M50 71 V77 M41 79 Q50 85 59 79" fill="${b}" stroke="${b}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    panther: (f, b) => `<path fill="${f}" d="M16 16 L38 30 H62 L84 16 L90 52 C90 74 72 90 50 90 C28 90 10 74 10 52 Z"/><path d="M28 50 L44 56 L42 62 L26 58 Z M72 50 L56 56 L58 62 L74 58 Z" fill="${b}"/><path d="M44 70 H56 L50 77 Z M20 24 L32 34 L22 42 Z M80 24 L68 34 L78 42 Z" fill="${b}"/>`,
    wolf: (f, b) => `<path fill="${f}" d="M16 12 L40 30 H60 L84 12 L88 48 L68 86 H32 L12 48 Z"/><path d="M22 24 L34 34 L24 42 Z M78 24 L66 34 L76 42 Z M30 48 L44 52 L42 58 L28 54 Z M70 48 L56 52 L58 58 L72 54 Z" fill="${b}"/><path d="M44 74 H56 L50 82 Z" fill="${b}"/>`,
    bull: (f, b) => `<path fill="${f}" d="M6 18 C8 44 22 50 34 48 L34 36 C24 36 14 30 6 18 Z M94 18 C92 44 78 50 66 48 L66 36 C76 36 86 30 94 18 Z"/><path fill="${f}" d="M32 34 H68 L74 62 C74 78 64 90 50 90 C36 90 26 78 26 62 Z"/>${circ(40, 54, 4, b)}${circ(60, 54, 4, b)}<ellipse cx="50" cy="74" rx="14" ry="10" fill="${b}"/>${circ(45, 74, 2.8, f)}${circ(55, 74, 2.8, f)}`,
    eagle: (f, b) => `<path fill="${f}" d="M50 36 L8 12 L14 28 L2 34 L12 46 L6 58 L24 60 L50 54 L76 60 L94 58 L88 46 L98 34 L86 28 L92 12 Z"/><path fill="${f}" d="M42 50 H58 L62 82 L50 94 L38 82 Z"/>${circ(50, 32, 12, f)}<path d="M44 36 L50 50 L56 36 Z" fill="${b}"/>${circ(45, 29, 2.6, b)}${circ(55, 29, 2.6, b)}<path d="M28 40 L22 54 M72 40 L78 54" stroke="${b}" stroke-width="2.4"/>`,
    dragon: (f, b) => `<path fill="${f}" d="M50 46 L6 12 L16 40 L2 54 L26 58 L22 76 L46 66 Z M50 46 L94 12 L84 40 L98 54 L74 58 L78 76 L54 66 Z"/><ellipse cx="50" cy="62" rx="10" ry="24" fill="${f}"/><path d="M50 84 C46 92 38 94 32 90" stroke="${f}" stroke-width="6" fill="none" stroke-linecap="round"/>${circ(50, 30, 13, f)}<path d="M41 22 L34 6 L48 18 M59 22 L66 6 L52 18" stroke="${f}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${circ(45, 29, 3, b)}${circ(55, 29, 3, b)}<path d="M45 38 H55" stroke="${b}" stroke-width="3" stroke-linecap="round"/>`,
    cobra: (f, b) => `<path fill="${f}" d="M50 6 C76 6 90 24 84 46 C80 60 66 66 62 72 C60 78 64 82 74 84 L74 92 L36 92 C24 92 28 80 38 74 C34 68 20 60 16 46 C10 24 24 6 50 6 Z"/>${circ(40, 26, 4, b)}${circ(60, 26, 4, b)}<path d="M36 44 C36 58 44 66 50 74 C56 66 64 58 64 44" stroke="${b}" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M50 38 V52" stroke="${b}" stroke-width="3" stroke-linecap="round"/>`,
    shark: (f, b) => `<path fill="${f}" d="M4 60 C20 40 46 36 64 44 L74 20 L82 46 C92 48 96 54 98 62 C90 58 84 60 80 64 L90 84 L68 72 C48 80 20 78 4 60 Z"/>${circ(28, 54, 3.4, b)}<path d="M40 52 L38 64 M46 52 L44 66 M52 52 L50 68" stroke="${b}" stroke-width="2.6" stroke-linecap="round"/><path d="M8 62 L20 66 L32 62 L44 70" stroke="${b}" stroke-width="2.4" fill="none" stroke-linejoin="round"/>`,
    elephant: (f, b) => `${circ(22, 46, 20, f)}${circ(78, 46, 20, f)}${circ(22, 46, 11, b)}${circ(78, 46, 11, b)}${circ(50, 44, 25, f)}<path fill="${f}" d="M40 56 H60 V76 C60 88 50 92 44 86 C42 84 44 80 48 82 C50 83 50 80 50 78 V64 Z"/>${circ(41, 40, 3.5, b)}${circ(59, 40, 3.5, b)}<path d="M36 64 C30 74 30 80 36 84 M64 64 C70 74 70 80 64 84" stroke="${b}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  };
  let uid = 0;
  function pattern(d) {
    const { pattern: p, c1, c2 } = d;
    if (p === 'stripes') { let s = ''; for (let x = 0; x < 120; x += 30) s += `<rect x="${x}" y="0" width="15" height="120" fill="${c2}"/>`; return `<rect width="120" height="120" fill="${c1}"/>${s}`; }
    if (p === 'split') return `<rect width="120" height="120" fill="${c1}"/><rect x="60" width="60" height="120" fill="${c2}"/>`;
    if (p === 'chevron') return `<rect width="120" height="120" fill="${c1}"/><path d="M0 34 L60 70 L120 34 V58 L60 94 L0 58 Z" fill="${c2}"/>`;
    if (p === 'rings') return `<rect width="120" height="120" fill="${c1}"/><g fill="none" stroke="${c2}" stroke-width="7"><circle cx="60" cy="60" r="22"/><circle cx="60" cy="60" r="40"/><circle cx="60" cy="60" r="58"/></g>`;
    if (p === 'sunburst') { let s = ''; for (let i = 0; i < 12; i++) { const a1 = i * Math.PI / 6, a2 = a1 + Math.PI / 12; s += `<polygon fill="${c2}" points="60,60 ${(60 + 90 * Math.cos(a1)).toFixed(1)},${(60 + 90 * Math.sin(a1)).toFixed(1)} ${(60 + 90 * Math.cos(a2)).toFixed(1)},${(60 + 90 * Math.sin(a2)).toFixed(1)}"/>`; } return `<rect width="120" height="120" fill="${c1}"/>${s}`; }
    if (p === 'checks') { let s = ''; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) s += `<rect x="${x * 20}" y="${y * 20}" width="20" height="20" fill="${c2}"/>`; return `<rect width="120" height="120" fill="${c1}"/>${s}`; }
    return `<rect width="120" height="120" fill="${c1}"/>`;
  }
  /** a complete SVG string for a design; px sets the rendered size */
  function svg(design, px) {
    const d = sanitize(design), id = 'bd' + (++uid), path = SHAPE_D[d.shape];
    const dark = lum(d.c1) > 0.55, fg = dark ? '#10131a' : '#ffffff', bg = dark ? '#ffffff' : '#10131a';
    const hasSym = d.symbol !== 'none' && SYM[d.symbol], hasTxt = !!d.text;
    let inner = '';
    if (hasSym) { const sc = hasTxt ? 0.56 : 0.78, ty = hasTxt ? 10 : 60 - 50 * sc - 4, tx = 60 - 50 * sc; inner += `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${sc})" stroke="${bg}" stroke-width="${(2.6 / sc).toFixed(1)}" stroke-linejoin="round" paint-order="stroke">${SYM[d.symbol](fg, bg)}</g>`; }
    if (hasTxt) { const fs = hasSym ? 27 : 44; inner += `<text x="60" y="${hasSym ? 92 : 74}" text-anchor="middle" font-family="Arial Black,Impact,Helvetica,sans-serif" font-weight="900" font-size="${fs}" fill="${fg}" stroke="${bg}" stroke-width="4" paint-order="stroke" stroke-linejoin="round">${esc(d.text)}</text>`; }
    const size = px ? ` width="${px}" height="${px}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"${size}><defs><clipPath id="${id}"><path d="${path}"/></clipPath></defs><g clip-path="url(#${id})">${pattern(d)}</g><path d="${path}" fill="none" stroke="${d.c3}" stroke-width="6" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.2"/>${inner}</svg>`;
  }
  const dataURL = (design) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(design, 240));
  const img = (design, px) => `<img class="bdg" src="${dataURL(design)}" width="${px || 32}" height="${px || 32}" alt="" draggable="false">`;
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  const rcol = () => '#' + [0, 0, 0].map(() => Math.floor(40 + Math.random() * 190).toString(16).padStart(2, '0')).join('');
  const random = () => sanitize({ shape: rnd(SHAPES)[0], pattern: rnd(PATTERNS)[0], symbol: rnd(SYMBOLS.slice(1))[0], c1: rcol(), c2: rcol(), c3: rnd(['#ffd24a', '#ffffff', '#111111', '#c0c0c0']) });

  /** interactive designer. onChange gets the cleaned design after every change */
  function designer(host, design, onChange) {
    let d = sanitize(design || DEFAULT);
    const set = (patch) => { d = sanitize({ ...d, ...patch }); paint(); onChange && onChange(d); };
    const thumbs = (key, list) => list.map(([id, label]) => `<button type="button" class="bd-th" data-k="${key}" data-v="${id}" aria-pressed="${d[key] === id}" title="${label}" aria-label="${label}">${id === 'none' ? '<span class="bd-no">none</span>' : img({ ...d, [key]: id, ...(key === 'symbol' ? { text: '' } : { symbol: key === 'shape' || key === 'pattern' ? d.symbol : d.symbol }) }, 44)}</button>`).join('');
    function paint() {
      host.innerHTML = `<div class="bd-ed"><div class="bd-prev">${img(d, 150)}<div class="bd-prevbtns"><button type="button" class="btn sm" data-bd="random">🎲 Random</button><button type="button" class="btn sm" data-bd="reset">Start again</button></div></div>
        <div class="bd-ctl"><div class="bd-g"><b>Shape</b><div class="bd-row">${thumbs('shape', SHAPES)}</div></div>
          <div class="bd-g"><b>Pattern</b><div class="bd-row">${thumbs('pattern', PATTERNS)}</div></div>
          <div class="bd-g"><b>Symbol</b><div class="bd-row">${thumbs('symbol', SYMBOLS)}</div></div>
          <div class="bd-g bd-cols"><label>Main<input type="color" data-c="c1" value="${d.c1}"></label><label>Second<input type="color" data-c="c2" value="${d.c2}"></label><label>Border<input type="color" data-c="c3" value="${d.c3}"></label>
            <label>Letters<input type="text" data-t="1" maxlength="3" value="${esc(d.text)}" placeholder="up to 3" autocomplete="off"></label></div></div></div>`;
    }
    host.onclick = (e) => {
      const th = e.target.closest('.bd-th'); if (th) return set({ [th.dataset.k]: th.dataset.v });
      const b = e.target.closest('[data-bd]'); if (!b) return;
      if (b.dataset.bd === 'random') set(random()); else set({ ...DEFAULT, text: '' });
    };
    host.oninput = (e) => {
      const c = e.target.dataset.c, t = e.target.dataset.t;
      if (c) { d = sanitize({ ...d, [c]: e.target.value }); onChange && onChange(d); const p = host.querySelector('.bd-prev img'); if (p) p.src = dataURL(d); clearTimeout(host._bdT); host._bdT = setTimeout(() => { if (!host.contains(document.activeElement) || document.activeElement.type !== 'color') paint(); }, 600); }
      else if (t) { d = sanitize({ ...d, text: e.target.value }); onChange && onChange(d); const p = host.querySelector('.bd-prev img'); if (p) p.src = dataURL(d); }
    };
    host._bdSet = (x) => { d = sanitize(x || DEFAULT); paint(); };
    paint();
  }
  designer.set = (host, x) => host._bdSet && host._bdSet(x);
  window.Badge = { DEFAULT, SHAPES: SHAPES.map(([id, label]) => ({ id, label })), PATTERNS: PATTERNS.map(([id, label]) => ({ id, label })), SYMBOLS: SYMBOLS.map(([id, label]) => ({ id, label })), sanitize, svg, img, dataURL, random, designer };
})();
