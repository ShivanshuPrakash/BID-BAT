'use strict';
// Legend sold-animations: a few players get their own cinematic when they are sold.
// Add a player: add a row in LEGENDS (name must match players.json) and, if you like, a picture at /epic/<name-slug>.jpg.
// Timeline values are milliseconds from the start. The engine holds the result screen for dur + 400 ms (see LEGEND_GAP in src/engine.js).
(function () {
  const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const LEGENDS = {
    'Virat Kohli': { theme: 'king', title: 'The King', sub: 'King of Cricket · 18', dur: 12000, ph: 2900, tt: 3700, sd: 7200, pal: ['#f5c542', '#ffe38a', '#ff8a1f'], full: true, img: '/epic/virat-kohli.jpg' },
    'AB de Villiers': { theme: 'alien', title: 'The Alien', sub: 'Mr. 360 · 17', dur: 8200, ph: 1700, tt: 1400, sd: 4700, pal: ['#3dffb0', '#b6ffe3', '#7a5cff'], img: '/epic/abd-poster.jpg' },
    'Chris Gayle': { theme: 'universe', title: 'The Universe Boss', sub: 'Chris Gayle · 333', dur: 8200, ph: 1700, tt: 1400, sd: 4700, pal: ['#ff5a2a', '#ffd0a0', '#c01818'], img: '/epic/gayle-poster.jpg' },
    'Jasprit Bumrah': { theme: 'boom', title: 'Boom Boom', sub: 'Bumrah', dur: 7800, ph: 1800, tt: 900, sd: 4300, pal: ['#2f8cff', '#ff8a1f', '#ffffff'] },
    'Hardik Pandya': { theme: 'clutch', title: 'Clutch Pandya', sub: 'Last ball. Six needed. No problem.', dur: 7800, ph: 2400, tt: 2500, sd: 4600, pal: ['#3d7bff', '#ffd54a', '#ff4b4b'] },
    'KL Rahul': { theme: 'silk', title: 'कमाल लाजवाब', sub: 'Kamal Lajawab Rahul', dur: 7800, ph: 1000, tt: 1100, sd: 3900, pal: ['#2fd0c0', '#f0c96a', '#ffffff'] },
    'Rajat Patidar': { theme: 'dark', title: 'Hamza Ali Mazari', sub: 'Rajat Patidar', dur: 7800, ph: 2000, tt: 1900, sd: 4400, pal: ['#e11d2e', '#ffffff', '#5a0a12'] },
    'Bhuvneshwar Kumar': { theme: 'swing', title: 'Swing King', sub: 'Bhuvneshwar Kumar', dur: 7800, ph: 2300, tt: 2500, sd: 4700, pal: ['#38bdf8', '#ffffff', '#e23b3b'] },
    'Josh Hazlewood': { theme: 'divine', title: 'Hazel God', sub: 'Josh Hazlewood', dur: 7800, ph: 1700, tt: 2200, sd: 4600, pal: ['#ffe9a8', '#ffffff', '#f5c542'] },
    'Shreyas Iyer': { theme: 'panch', title: 'Sarpanch Sahab', sub: 'Shreyas Iyer', dur: 7800, ph: 2000, tt: 700, sd: 4400, pal: ['#ff9933', '#138808', '#fff4dc'] },
    'Rohit Sharma': { theme: 'hitman', title: 'Hitman Sharma', sub: 'Rohit Sharma · 45', dur: 7800, ph: 1800, tt: 900, sd: 4400, pal: ['#2f7bff', '#ffd24a', '#ffffff'] },
    'MS Dhoni': { theme: 'thala', title: 'Thala for a reason', sub: 'MS Dhoni · தல · 7', dur: 7800, ph: 1900, tt: 2300, sd: 4600, pal: ['#f5c518', '#ffe27a', '#ff7a00'] },
    'Jos Buttler': { theme: 'boss', title: 'Jos the Boss', sub: 'Jos Buttler', dur: 7800, ph: 1800, tt: 2200, sd: 4500, pal: ['#ff2f9a', '#ffd1ec', '#3a4bff'], img: '/epic/jos-buttler.jpg' },
    'Shubman Gill': { theme: 'royal', title: 'Prince of Cricket', sub: 'Shubman Gill', dur: 7800, ph: 1700, tt: 2400, sd: 4600, pal: ['#6d5cff', '#f0c96a', '#ffffff'] },
  };
  window.LEGENDS = LEGENDS;
  window.playLegendSound = (name) => { const ac = AC(); if (ac && SND[name]) SND[name](ac, ac.currentTime + 0.04); };
  window.LEGEND_SLUG = slug;

  // ---------- tiny sound kit (uses the game's audio context, volume and mute) ----------
  const AC = () => { if (typeof soundOn === 'undefined' || !soundOn) return null; try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); return audio; } catch { return null; } };
  const out = (ac) => master(ac);
  const env = (ac, g, t, v, att, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + d); };
  const kick = (ac, t, f = 120, v = 0.9, d = 0.38) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(38, t + d * 0.7); env(ac, g, t, v, 0.005, d); o.connect(g).connect(out(ac)); o.start(t); o.stop(t + d + 0.05); };
  const tone = (ac, t, f, d = 0.3, v = 0.2, type = 'triangle', att = 0.02) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; env(ac, g, t, v, att, d); o.connect(g).connect(out(ac)); o.start(t); o.stop(t + att + d + 0.05); };
  const noise = (ac, t, d, v, f0, f1, type = 'bandpass', q = 1) => {
    const n = Math.floor(ac.sampleRate * (d + 0.05)), b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
    env(ac, g, t, v, Math.min(0.15, d * 0.3), d * 0.7); s.connect(fl).connect(g).connect(out(ac)); s.start(t); s.stop(t + d + 0.05);
  };
  const pad = (ac, t, fs, d, v, type = 'sawtooth', att = 0.8, cut = 1400) => { const fl = ac.createBiquadFilter(), g = ac.createGain(); fl.type = 'lowpass'; fl.frequency.value = cut; env(ac, g, t, v, att, d); fl.connect(g).connect(out(ac)); fs.forEach((f, i) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = (i % 2 ? 1 : -1) * 6; o.connect(fl); o.start(t); o.stop(t + att + d + 0.1); }); };

  // lion roar: growling saw + vibrato, a noisy throat, and a deep body thump
  const roar = (ac, t, d = 2.3, v = 1) => {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), fl = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(130, t + 0.35); o.frequency.exponentialRampToValueAtTime(52, t + d);
    o2.frequency.setValueAtTime(35, t); o2.frequency.linearRampToValueAtTime(65, t + 0.35); o2.frequency.exponentialRampToValueAtTime(26, t + d);
    lf.frequency.value = 26; lg.gain.value = 34; lf.connect(lg); lg.connect(o.frequency);
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(500, t); fl.frequency.linearRampToValueAtTime(1500, t + 0.4); fl.frequency.exponentialRampToValueAtTime(260, t + d); fl.Q.value = 3;
    env(ac, g, t, 0.55 * v, 0.12, d); o.connect(fl); o2.connect(fl); fl.connect(g).connect(out(ac));
    [o, o2, lf].forEach((x) => { x.start(t); x.stop(t + d + 0.2); });
    noise(ac, t, d, 0.5 * v, 1100, 350, 'bandpass', 1.4); noise(ac, t, 0.6, 0.6 * v, 3500, 500, 'bandpass', 0.8); kick(ac, t, 62, 1, 0.9);
  };
  const N = { C3: 130.8, E3: 164.8, G3: 196, A3: 220, C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, E5: 659.3, G5: 784, C6: 1046.5, D2: 73.4, A2: 110 };
  const SND = {
    // the King's arrival: deep boom, a swelling crowd, and a "Ko-hli, Ko-hli" clap chant
    kintro: (ac, t) => {
      kick(ac, t, 70, 1, 0.9); noise(ac, t, 3.2, 0.5, 200, 3200, 'bandpass', 0.5);
      pad(ac, t + 0.1, [55, 82.4, 110, 165], 3.4, 0.28, 'sawtooth', 0.9, 700);
      [1.05, 1.35, 1.8, 2.1].forEach((d) => { noise(ac, t + d, 0.12, 0.55, 5000, 1800, 'highpass'); kick(ac, t + d, 100, 0.5, 0.2); });
      kick(ac, t + 2.5, 60, 1, 0.8); noise(ac, t + 2.5, 1.1, 0.6, 6000, 120, 'lowpass');
    },
    thunder: (ac, t) => { noise(ac, t, 2.6, 0.7, 900, 60, 'lowpass', 0.05); kick(ac, t + 0.1, 50, 0.9, 1.0); },
    sword: (ac, t) => { noise(ac, t, 0.5, 0.5, 6000, 1500, 'highpass'); kick(ac, t + 0.55, 60, 1, 0.9); tone(ac, t + 0.58, 880, 1.6, 0.18, 'sine', 0.005); tone(ac, t + 0.58, 1320, 1.4, 0.1, 'sine', 0.005); noise(ac, t + 0.55, 0.9, 0.7, 4000, 150, 'lowpass'); },
    cash: (ac, t) => { tone(ac, t, 1568, 0.12, 0.14, 'sine', 0.003); tone(ac, t + 0.07, 2093, 0.22, 0.14, 'sine', 0.003); noise(ac, t, 0.06, 0.15, 7000, 4000, 'highpass'); },
    boom: (ac, t) => { noise(ac, t, 0.9, 0.5, 600, 4000, 'bandpass'); kick(ac, t + 0.9, 110, 1, 0.6); noise(ac, t + 0.9, 0.5, 0.7, 3000, 200, 'lowpass'); kick(ac, t + 1.5, 100, 1, 0.6); noise(ac, t + 1.5, 0.5, 0.6, 3000, 200, 'lowpass'); pad(ac, t + 1.8, [N.D2, N.A2], 3, 0.25, 'sawtooth', 0.4, 500); },
    clutch: (ac, t) => { for (let i = 0; i < 5; i++) { kick(ac, t + i * 0.6, 70, 0.5, 0.2); kick(ac, t + i * 0.6 + 0.16, 65, 0.4, 0.18); } tone(ac, t + 1.8, 1200, 0.1, 0.4, 'square'); noise(ac, t + 1.8, 0.2, 0.9, 5000, 800, 'highpass'); noise(ac, t + 1.85, 1.6, 0.4, 500, 3000, 'bandpass'); [0, 0.5, 1, 1.5].forEach((d, i) => { noise(ac, t + 2.2 + d, 0.6, 0.3, 4000, 300, 'bandpass'); kick(ac, t + 2.2 + d, 90, 0.5, 0.3); }); pad(ac, t + 2.2, [N.C4, N.E4, N.G4, N.C5], 3.5, 0.18, 'sawtooth', 0.15, 2200); },
    silk: (ac, t) => { pad(ac, t, [N.A3, N.C4, N.E4], 4.5, 0.16, 'triangle', 1.2, 1800); pad(ac, t + 1.1, [N.E4, N.A4, N.C5], 4, 0.12, 'sine', 0.6, 3000); [N.E5, N.G5, N.A4 * 2, N.C6].forEach((f, i) => tone(ac, t + 1.1 + i * 0.22, f, 1.1, 0.12, 'sine', 0.01)); },
    dark: (ac, t) => { pad(ac, t, [N.D2, N.D2 * 1.5, N.A2], 6, 0.3, 'sawtooth', 0.5, 380); [0.5, 0.9, 1.3].forEach((d) => { noise(ac, t + d, 0.35, 0.7, 6000, 500, 'bandpass', 2); kick(ac, t + d, 80, 0.7, 0.3); }); kick(ac, t + 1.9, 60, 1, 0.9); noise(ac, t + 1.9, 0.9, 0.5, 2000, 100, 'lowpass'); },
    swing: (ac, t) => { [0.3, 1.1, 1.9].forEach((d) => noise(ac, t + d, 0.7, 0.45, 400, 2600, 'bandpass', 3)); [0, 1, 2].forEach((i) => tone(ac, t + 2.4 + i * 0.12, [N.G4, N.C5, N.E5][i], 0.5, 0.2, 'triangle')); kick(ac, t + 2.5, 110, 0.9, 0.5); pad(ac, t + 2.5, [N.C4, N.G4, N.C5], 3, 0.15, 'triangle', 0.2, 2400); },
    divine: (ac, t) => { pad(ac, t, [N.C4, N.E4, N.G4, N.C5], 6, 0.2, 'sine', 1.8, 4000); pad(ac, t + 0.4, [N.G3, N.D4, N.A4], 6, 0.12, 'triangle', 1.8, 2000); [N.E5, N.G5, N.C6].forEach((f, i) => tone(ac, t + 1.6 + i * 0.3, f, 1.6, 0.1, 'sine', 0.05)); kick(ac, t + 2.2, 70, 0.6, 0.8); },
    panch: (ac, t) => { const hit = (d, f) => { kick(ac, t + d, f, 0.8, 0.22); noise(ac, t + d, 0.12, 0.3, 900, 300, 'bandpass', 2); }; [0, 0.25, 0.5, 0.75, 1.0].forEach((d, i) => hit(d, i % 2 ? 150 : 95)); kick(ac, t + 1.2, 60, 1, 0.8); noise(ac, t + 1.2, 0.6, 0.6, 1200, 120, 'lowpass'); [1.8, 2.05, 2.3, 2.55, 2.8, 3.05].forEach((d, i) => hit(d, i % 3 === 0 ? 100 : 160)); pad(ac, t + 2, [N.D4, N.A4, N.D4 * 2], 3, 0.1, 'triangle', 0.5, 2000); },
    royal: (ac, t) => { noise(ac, t + 0.4, 1.1, 0.25, 300, 1600, 'bandpass'); [N.C4, N.E4, N.G4, N.C5, N.E5, N.G5].forEach((f, i) => tone(ac, t + 1.5 + i * 0.12, f, 0.9, 0.16, 'sawtooth', 0.02)); pad(ac, t + 2.2, [N.C4, N.E4, N.G4, N.C5], 4, 0.18, 'sawtooth', 0.1, 2200); kick(ac, t + 1.5, 90, 0.8, 0.6); },
    hitman: (ac, t) => { [0.6, 1.3, 2.0].forEach((d, i) => { noise(ac, t + d, 0.09, 1, 6000, 1500, 'highpass'); tone(ac, t + d, 240, 0.12, 0.5, 'square', 0.001); kick(ac, t + d + 0.05, 100, 0.8, 0.4); noise(ac, t + d + 0.35, 1.4, 0.35 + i * 0.1, 500, 2500, 'bandpass', 0.6); }); pad(ac, t + 2.4, [N.C3, N.G3, N.C4, N.E4], 4, 0.22, 'sawtooth', 0.2, 1800); },
    thala: (ac, t) => { const beats = [0, 0.35, 0.7, 0.9, 1.25, 1.6, 1.8, 2.15]; beats.forEach((d, i) => { kick(ac, t + 0.4 + d, i % 2 ? 150 : 110, 0.8, 0.22); noise(ac, t + 0.4 + d, 0.1, 0.35, 2500, 900, 'bandpass', 2); });
      for (let k = 0; k < 2; k++) { const o = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), b = t + 2.5 + k * 0.5; o.type = 'sine'; o.frequency.value = 2900; l.frequency.value = 38; lg.gain.value = 120; l.connect(lg).connect(o.frequency); env(ac, g, b, 0.22, 0.02, 0.4); o.connect(g).connect(out(ac)); o.start(b); l.start(b); o.stop(b + 0.5); l.stop(b + 0.5); }
      pad(ac, t + 2.2, [N.D4, N.A4, N.D4 * 2, N.A4 * 2], 4, 0.14, 'triangle', 0.4, 2800); kick(ac, t + 2.3, 70, 0.9, 0.7); },
    universe: (ac, t) => { [0.5, 1.05, 1.6, 2.15].forEach((d, i) => { kick(ac, t + d, 62, 1, 0.5); noise(ac, t + d, 0.1, 0.9, 6000, 1800, 'highpass'); noise(ac, t + d + 0.2, 0.8, 0.3, 500, 2800, 'bandpass', 0.6); });
      pad(ac, t + 2.8, [N.A2, N.E3, N.A3], 4, 0.25, 'sawtooth', 0.1, 900); kick(ac, t + 2.8, 48, 1, 1.0); noise(ac, t + 2.8, 1.2, 0.6, 5000, 100, 'lowpass'); },
    alien: (ac, t) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(180, t + 1.0); env(ac, g, t, 0.25, 0.05, 1.0); o.connect(g).connect(out(ac)); o.start(t); o.stop(t + 1.1);
      pad(ac, t + 0.6, [N.A2, N.E3, N.G3], 3.4, 0.2, 'sine', 0.8, 900); [2.0, 2.5].forEach((d) => { kick(ac, t + d, 80, 0.8, 0.4); noise(ac, t + d, 0.5, 0.5, 6000, 800, 'highpass'); tone(ac, t + d, 880, 0.3, 0.25, 'sine'); });
      kick(ac, t + 3.0, 55, 1, 0.9); },
    boss: (ac, t) => {
      [0.6, 1.2, 1.8].forEach((d, i) => { kick(ac, t + d, 58, 1, 0.55); noise(ac, t + d, 0.1, 0.9, 6000, 1800, 'highpass'); tone(ac, t + d, 200 + i * 40, 0.1, 0.4, 'square', 0.001); noise(ac, t + d + 0.3, 0.9, 0.3 + i * 0.08, 500, 2600, 'bandpass', 0.6); });
      noise(ac, t + 0.2, 5, 0.18, 300, 1400, 'bandpass', 0.5);
      [N.A3, N.C4, N.E4].forEach((f, i) => tone(ac, t + 2.3 + i * 0.08, f, 1.4, 0.2, 'sawtooth', 0.01)); pad(ac, t + 2.3, [N.A3, N.E4, N.A4, N.C5], 4, 0.2, 'sawtooth', 0.1, 2400);
      kick(ac, t + 2.3, 52, 1, 1.0); noise(ac, t + 2.3, 1.2, 0.6, 5000, 100, 'lowpass');
      [3.0, 3.35, 3.7].forEach((d) => { kick(ac, t + d, 90, 0.6, 0.25); noise(ac, t + d + 0.17, 0.12, 0.3, 4000, 1500, 'highpass'); });
    },
    king: (ac, t) => {
      [0.3, 0.6, 0.9, 1.2, 1.5, 1.8].forEach((d) => { tone(ac, t + d, 90, 0.18, 0.35, 'square', 0.002); noise(ac, t + d, 0.25, 0.4, 3000, 400, 'highpass'); });
      noise(ac, t + 0.2, 8, 0.28, 300, 1200, 'bandpass', 0.6);
      noise(ac, t + 2.0, 1.6, 0.9, 5000, 80, 'lowpass'); kick(ac, t + 2.0, 60, 1, 1.2); noise(ac, t + 2.5, 1.2, 0.8, 4000, 80, 'lowpass'); kick(ac, t + 2.5, 55, 1, 1.0);
      for (let r = 0; r < 6; r++) { const b = t + 2.9 + r * 0.95; kick(ac, b, 85, 0.75, 0.3); kick(ac, b + 0.25, 85, 0.7, 0.3); noise(ac, b + 0.5, 0.2, 0.3, 1500, 600, 'bandpass', 2); }
      pad(ac, t + 2.8, [N.C3, N.G3, N.C4, N.E4, N.G4], 7, 0.3, 'sawtooth', 0.35, 2600); pad(ac, t + 3.6, [N.C5, N.E5, N.G5], 5, 0.12, 'triangle', 0.4, 4000);
      [N.C4, N.E4, N.G4, N.C5, N.G4, N.C5, N.E5, N.G5].forEach((f, i) => tone(ac, t + 3.7 + i * 0.16, f, 0.8, 0.14, 'triangle'));
      roar(ac, t + 3.4, 2.5, 1); roar(ac, t + 6.1, 1.6, 0.7);
      noise(ac, t + 6.0, 2.5, 0.35, 6000, 800, 'highpass');
    },
  };

  // ---------- canvas helpers ----------
  const R = Math.random, TAU = Math.PI * 2, ease = (k) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3), clamp01 = (k) => Math.max(0, Math.min(1, k));
  const GL = {};
  const glow = (g, x, y, r, c, a) => { let sp = GL[c]; if (!sp) { sp = GL[c] = document.createElement('canvas'); sp.width = sp.height = 96; const x2 = sp.getContext('2d'), gr = x2.createRadialGradient(48, 48, 0, 48, 48, 48); gr.addColorStop(0, c); gr.addColorStop(1, 'transparent'); x2.fillStyle = gr; x2.fillRect(0, 0, 96, 96); } g.globalAlpha = a; g.drawImage(sp, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
  const once = (S, k, t, at, fn) => { if (t >= at && !S.done[k]) { S.done[k] = 1; fn(); } };
  const emit = (S, n, x, y, sp, cols, o = {}) => { if (S.lite) n = Math.max(1, Math.ceil(n * (S.lite > 1 ? 0.35 : 0.6))); for (let i = 0; i < n; i++) { const a = o.up ? -Math.PI / 2 + (R() - .5) * (o.spread || 1) : R() * TAU, v = sp * (0.3 + R() * 0.9); S.p.push({ x: x + (o.jx || 0) * (R() - .5), y: y + (o.jy || 0) * (R() - .5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, dl: o.dl || 0.014 + R() * 0.01, r: o.r || 1.5 + R() * 2, c: cols[i % cols.length], g: o.g ?? 0.06, f: o.f ?? 0.99, kind: o.kind || 'dot' }); } };
  const stepP = (g, S) => {
    for (let i = S.p.length - 1; i >= 0; i--) { const q = S.p[i]; q.x += q.vx; q.y += q.vy; q.vy += q.g; q.vx *= q.f; q.l -= q.dl; if (q.l <= 0) { S.p.splice(i, 1); continue; }
      g.globalAlpha = Math.min(1, q.l * 1.6); g.fillStyle = q.c;
      if (q.kind === 'rect') { g.save(); g.translate(q.x, q.y); g.rotate(q.x * 0.05); g.fillRect(-q.r * 2, -1.5, q.r * 4, 3); g.restore(); }
      else if (q.kind === 'petal') { g.save(); g.translate(q.x, q.y); g.rotate(q.x * 0.03 + q.y * 0.02); g.beginPath(); g.ellipse(0, 0, q.r * 2.2, q.r, 0, 0, TAU); g.fill(); g.restore(); }
      else if (q.kind === 'star') star(g, q.x, q.y, q.r * (0.6 + 0.4 * Math.sin(q.l * 20)));
      else { g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.fill(); } }
    g.globalAlpha = 1;
  };
  const rings = (S, t, W, H, at, col, n = 3) => { for (let i = 0; i < n; i++) S.rings.push({ x: S.cx || W / 2, y: S.cy || H / 2, t0: at + i * 160, c: col }); };
  const drawRings = (g, S, t, W, H) => { for (const r of S.rings) { const k = (t - r.t0) / 1100; if (k < 0 || k > 1) continue; g.globalAlpha = (1 - k) * 0.9; g.strokeStyle = r.c; g.lineWidth = 6 * (1 - k) + 1; g.beginPath(); g.arc(r.x, r.y, ease(k) * Math.max(W, H) * 0.7, 0, TAU); g.stroke(); } g.globalAlpha = 1; };
  const bolt = (g, x0, y0, x1, y1, col, w) => { const pts = [[x0, y0]]; const n = 12; for (let i = 1; i < n; i++) { const k = i / n; pts.push([x0 + (x1 - x0) * k + (R() - .5) * 90, y0 + (y1 - y0) * k + (R() - .5) * 20]); } pts.push([x1, y1]); for (const [lw, a] of [[w * 4, .18], [w * 2, .4], [w, 1]]) { g.globalAlpha = a; g.strokeStyle = lw === w ? '#fff' : col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); } g.globalAlpha = 1; };
  const star = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); };

  // ---------- per-theme scenes: draw(g, t, W, H, S, hit) ----------
  const DRAW = {
    boom(g, t, W, H, S, hit, pal) {
      const cx = W / 2, by = H * 0.8, sh = H * 0.3, sg = Math.min(W * 0.05, 46);
      S.cx = cx; S.cy = by - sh / 2;
      const hitAt = 900; let bx = -W * 0.1, byy = H * 0.1;
      if (t < hitAt) { const k = ease(t / hitAt) * 0 + t / hitAt, kk = k * k; bx = -W * 0.1 + (cx - -W * 0.1) * k; byy = H * 0.12 + (by - sh * 0.4 - H * 0.12) * kk;
        for (let i = 0; i < 16; i++) { const q = Math.max(0, k - i * 0.025), qx = -W * 0.1 + (cx + W * 0.1) * q, qy = H * 0.12 + (by - sh * 0.4 - H * 0.12) * q * q; g.globalAlpha = (1 - i / 16) * 0.6; g.fillStyle = pal[1]; g.beginPath(); g.arc(qx, qy, 14 - i * 0.7, 0, TAU); g.fill(); } g.globalAlpha = 1;
        g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, byy, 16, 0, TAU); g.fill(); g.strokeStyle = '#d33'; g.lineWidth = 2; g.beginPath(); g.arc(bx, byy, 10, -.8, .8); g.stroke(); }
      once(S, 'hit1', t, hitAt, () => { hit(1, 22); rings(S, t, W, H, hitAt, pal[1]); S.st = [-1, 0, 1].map((i) => ({ x: cx + i * sg, y: by - sh, vx: i * 3 + (R() - .5) * 2, vy: -9 - R() * 4, r: 0, vr: (R() - .5) * .5, h: sh, w: 9 })); S.bails = [-.5, .5].map((i) => ({ x: cx + i * sg, y: by - sh - 4, vx: i * 9, vy: -16 - R() * 4, r: 0, vr: i * .5 })); emit(S, 110, cx, by - sh * 0.6, 14, [pal[1], '#fff', pal[0]], { dl: 0.02, g: 0.12 }); });
      once(S, 'hit2', t, 1500, () => { hit(0.7, 18); rings(S, t, W, H, 1500, pal[0], 2); emit(S, 60, cx, by - sh * 0.4, 12, [pal[0], '#fff'], { dl: 0.02, g: 0.1 }); });
      if (!S.st) { g.fillStyle = '#e8e2cf'; for (const i of [-1, 0, 1]) g.fillRect(cx + i * sg - 4.5, by - sh, 9, sh); g.fillRect(cx - sg - 6, by - sh - 7, sg - 3, 7); g.fillRect(cx + 3, by - sh - 7, sg - 3, 7); }
      else { g.fillStyle = '#e8e2cf'; for (const q of S.st) { q.x += q.vx; q.y += q.vy; q.vy += 0.5; q.r += q.vr; g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillRect(-q.w / 2, 0, q.w, q.h); g.restore(); } for (const q of S.bails) { q.x += q.vx; q.y += q.vy; q.vy += 0.5; q.r += q.vr; g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillRect(-sg / 2 + 3, 0, sg - 6, 7); g.restore(); } }
      if (t > hitAt) { g.globalAlpha = clamp01(1 - (t - hitAt) / 1800) * 0.5; g.fillStyle = pal[1]; g.fillRect(0, S.cy - 3, W, 6); g.globalAlpha = 1; if (t % 90 < 45 && t < 3500 && R() < .4) emit(S, 3, R() * W, H, 7, [pal[1], pal[0]], { up: 1, spread: .8, g: -0.01 }); }
    },
    clutch(g, t, W, H, S, hit, pal) {
      const cx = W / 2, cy = H * 0.52;
      if (t < 1800) { const pulse = Math.abs(Math.sin(t / 300 * Math.PI)) * (0.35 + t / 1800 * 0.4); const gr = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.2, cx, cy, Math.max(W, H) * 0.75); gr.addColorStop(0, 'transparent'); gr.addColorStop(1, `rgba(255,50,50,${pulse})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const n = 3 - Math.floor(t / 600); if (n > 0) { const kk = (t % 600) / 600; g.save(); g.translate(cx, cy); g.scale(1.5 - kk * 0.5, 1.5 - kk * 0.5); g.globalAlpha = 1 - kk * 0.6; g.fillStyle = '#fff'; g.font = `900 ${Math.min(W, H) * 0.42}px Impact,'Arial Narrow',sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, 0); g.restore(); g.globalAlpha = 1; } }
      const hitAt = 1850, ft = 1500; const sx = W * 0.18, sy = H * 0.9, ex = W * 0.92, ey = -H * 0.12;
      once(S, 'bat', t, hitAt, () => { hit(1, 16); S.cx = sx; S.cy = sy; rings(S, t, W, H, hitAt, pal[1], 2); emit(S, 60, sx, sy, 10, [pal[1], '#fff'], { dl: 0.025 }); });
      if (t > hitAt && t < hitAt + ft) { const k = (t - hitAt) / ft; const px = (kk) => sx + (ex - sx) * kk, py = (kk) => sy + (ey - sy) * kk - Math.sin(kk * Math.PI) * H * 0.5;
        for (let i = 0; i < 24; i++) { const q = Math.max(0, k - i * 0.012); g.globalAlpha = (1 - i / 24) * 0.7; g.fillStyle = i < 3 ? '#fff' : pal[1]; g.beginPath(); g.arc(px(q), py(q), 15 - i * 0.55, 0, TAU); g.fill(); } g.globalAlpha = 1; }
      once(S, 'six', t, 2150, () => { S.six = t; });
      if (S.six) { const k = (t - S.six) / 1000; if (k < 1) { g.save(); g.translate(cx, H * 0.3); const s = 0.4 + ease(k * 3) * 1.1; g.scale(s, s); g.globalAlpha = 1 - clamp01((k - .6) / .4); g.font = `900 ${Math.min(W, H) * 0.34}px Impact,'Arial Narrow',sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = '#0b1230'; g.strokeText('SIX!', 0, 0); g.fillStyle = pal[1]; g.fillText('SIX!', 0, 0); g.restore(); g.globalAlpha = 1; } }
      for (const [i, at] of [2300, 2900, 3400, 4000, 4600].entries()) once(S, 'fw' + i, t, at, () => { const x = W * (0.15 + R() * 0.7), y = H * (0.15 + R() * 0.35); emit(S, 70, x, y, 7, [pal[1], '#fff', pal[0], pal[2]], { dl: 0.012, g: 0.07 }); });
      if (t > 1850) { S.fl = S.fl || []; if (R() < 0.5) S.fl.push({ x: R() * W, y: H * (0.7 + R() * 0.3), l: 1 }); S.fl = S.fl.filter((q) => (q.l -= 0.08) > 0); for (const q of S.fl) { g.globalAlpha = q.l; g.fillStyle = '#fff'; star(g, q.x, q.y, 6 + 6 * q.l); } g.globalAlpha = 1; }
    },
    silk(g, t, W, H, S, hit, pal) {
      const wave = (k, col, a, amp, ph, w) => { g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = w; g.beginPath(); for (let x = -10; x <= W + 10; x += 12) { const y = H * (0.3 + k * 0.18) + Math.sin(x / (W * 0.16) + t / 900 + ph) * amp + Math.sin(x / (W * 0.07) - t / 700) * amp * 0.3; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.globalAlpha = 1; };
      const fade = clamp01(t / 900);
      for (let i = 0; i < 5; i++) wave(i, i % 2 ? pal[0] : pal[1], 0.5 * fade, H * 0.05 + i * 4, i * 1.1, 3 - i * 0.3);
      const sx = ((t / 3000) % 1.4 - 0.2) * W; const gr = g.createLinearGradient(sx - W * 0.2, 0, sx + W * 0.2, 0); gr.addColorStop(0, 'transparent'); gr.addColorStop(.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      if (R() < 0.5) emit(S, 1, R() * W, H * (0.5 + R() * 0.5), 1.2, [pal[0], pal[1], '#fff'], { up: 1, spread: .6, g: -0.004, dl: 0.006, kind: 'star', r: 3 + R() * 4 });
      once(S, 'open', t, 1100, () => { hit(0.6, 0); rings(S, t, W, H, 1100, pal[1], 2); S.cx = W / 2; S.cy = H * 0.45; });
    },
    dark(g, t, W, H, S, hit, pal) {
      if (!S.smoke) S.smoke = [...Array(26)].map(() => ({ x: R() * W, y: H * (0.4 + R() * 0.8), r: Math.min(W, H) * (0.18 + R() * 0.3), v: 0.2 + R() * 0.5, o: R() * TAU }));
      for (const m of S.smoke) { m.y -= m.v; m.x += Math.sin(t / 1500 + m.o) * 0.5; if (m.y < -m.r) m.y = H + m.r; glow(g, m.x, m.y, m.r, pal[0], 0.1 * clamp01(t / 700)); }
      S.slashes = S.slashes || [];
      [[500, 0.1, 0.1, 0.95, 0.75], [900, 0.9, 0.12, 0.08, 0.8], [1300, 0.15, 0.85, 0.9, 0.2]].forEach(([at, x0, y0, x1, y1], i) => once(S, 's' + i, t, at, () => { S.slashes.push({ t0: t, x0: x0 * W, y0: y0 * H, x1: x1 * W, y1: y1 * H }); hit(0.7, 14); emit(S, 36, (x0 + x1) / 2 * W, (y0 + y1) / 2 * H, 9, ['#fff', pal[0]], { dl: 0.03, g: 0.02 }); }));
      for (const s of S.slashes) { const k = (t - s.t0) / 700; if (k > 1) continue; const p = ease(k * 2.2); g.globalAlpha = 1 - clamp01(k); g.strokeStyle = pal[0]; g.lineWidth = 20 * (1 - k) + 4; g.beginPath(); g.moveTo(s.x0, s.y0); g.lineTo(s.x0 + (s.x1 - s.x0) * p, s.y0 + (s.y1 - s.y0) * p); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 7 * (1 - k) + 1; g.beginPath(); g.moveTo(s.x0, s.y0); g.lineTo(s.x0 + (s.x1 - s.x0) * p, s.y0 + (s.y1 - s.y0) * p); g.stroke(); g.globalAlpha = 1; }
      once(S, 'boom', t, 1900, () => { hit(1, 20); S.cx = W / 2; S.cy = H * 0.5; rings(S, t, W, H, 1900, pal[0], 3); emit(S, 90, W / 2, H * 0.5, 11, [pal[0], '#fff', pal[2]], { dl: 0.016, g: 0.03 }); });
      if (t > 2000 && R() < 0.3) emit(S, 1, R() * W, H + 5, 3, [pal[0], '#ff6a5e'], { up: 1, spread: .5, g: -0.01, dl: 0.008 });
    },
    swing(g, t, W, H, S, hit, pal) {
      S.wind = S.wind || [...Array(26)].map(() => ({ x: R() * W, y: R() * H, l: 80 + R() * 220, v: 10 + R() * 18 }));
      g.strokeStyle = '#fff'; g.lineWidth = 2; for (const w of S.wind) { w.x += w.v; if (w.x - w.l > W) { w.x = -10; w.y = R() * H; } g.globalAlpha = 0.18; g.beginPath(); g.moveTo(w.x - w.l, w.y); g.lineTo(w.x, w.y); g.stroke(); } g.globalAlpha = 1;
      [[300, 1, 0.25, 1], [1100, -1, 0.7, 1], [1900, 1, 0.45, 1]].forEach(([at, dir, base], i) => {
        const k = (t - at) / 900; if (k < 0 || k > 1.25) return; const pt = (q) => ({ x: -W * 0.1 + W * 1.2 * q, y: H * base + dir * H * 0.2 * Math.pow(q, 2.4) * 2 - dir * H * 0.08 * Math.sin(q * Math.PI * 2) * (1 - q) });
        for (let j = 0; j < 30; j++) { const q = Math.max(0, Math.min(1, k) - j * 0.012), p = pt(q); g.globalAlpha = (1 - j / 30) * 0.65; g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 13 - j * 0.38, 0, TAU); g.fill(); } g.globalAlpha = 1;
        if (k <= 1) { const p = pt(k); g.fillStyle = pal[2]; g.beginPath(); g.arc(p.x, p.y, 17, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 11, -.9 + k * 6, .9 + k * 6); g.stroke(); } });
      once(S, 'crown', t, 2500, () => { hit(0.8, 10); S.cx = W / 2; S.cy = H * 0.2; rings(S, t, W, H, 2500, '#fff', 2); emit(S, 50, W / 2, H * 0.22, 8, ['#fff', pal[0], '#ffe38a'], { dl: 0.02, g: 0.05 }); });
    },
    divine(g, t, W, H, S, hit, pal) {
      const k = ease(t / 1800), cx = W / 2, cy = -H * 0.08; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) { const a = Math.PI / 2 + (i / 16 - 0.5) * 2.1 + Math.sin(t / 2600 + i) * 0.06, w = 0.07 + 0.04 * Math.sin(i * 2.3 + t / 1800); const gr = g.createLinearGradient(cx, cy, cx + Math.cos(a) * H * 1.3, cy + Math.sin(a) * H * 1.3); gr.addColorStop(0, `rgba(255,233,168,${0.32 * k})`); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - w) * H * 1.4, cy + Math.sin(a - w) * H * 1.4); g.lineTo(cx + Math.cos(a + w) * H * 1.4, cy + Math.sin(a + w) * H * 1.4); g.fill(); }
      glow(g, cx, H * 0.1, H * 0.7, '#fff6d6', 0.55 * k); g.globalCompositeOperation = 'source-over';
      S.cl = S.cl || [...Array(9)].map((_, i) => ({ x: (i / 8) * W, y: H * (0.88 + R() * 0.1), r: H * (0.14 + R() * 0.1), v: 0.2 + R() * 0.3 })); for (const c of S.cl) { c.x += c.v; if (c.x > W + c.r) c.x = -c.r; glow(g, c.x, c.y, c.r, '#ffffff', 0.35 * k); }
      if (R() < 0.6) emit(S, 1, R() * W, H + 4, 1.6, [pal[0], '#fff', pal[2]], { up: 1, spread: .4, g: -0.003, dl: 0.004, r: 2 + R() * 2 });
      once(S, 'halo', t, 2000, () => { hit(0.7, 0); S.cx = W / 2; S.cy = H * 0.3; rings(S, t, W, H, 2000, '#fff6d6', 3); emit(S, 90, W / 2, H * 0.3, 8, [pal[0], '#fff'], { dl: 0.008, g: -0.01 }); });
    },
    panch(g, t, W, H, S, hit, pal) {
      if (R() < 0.45) emit(S, 1, R() * W, -10, 2.2, [pal[0], '#ffb347', '#ffd24d', pal[1]], { up: 0, g: 0.012, f: 0.998, dl: 0.0035, r: 5 + R() * 4, kind: 'petal' }), S.p[S.p.length - 1].vy = 1 + R() * 2, S.p[S.p.length - 1].vx = (R() - .5) * 2;
      once(S, 'land', t, 1200, () => { hit(1, 20); S.cx = W / 2; S.cy = H * 0.2; rings(S, t, W, H, 1200, pal[0], 2); for (let i = 0; i < 40; i++) S.p.push({ x: W / 2 + (R() - .5) * W * 0.5, y: H * 0.24, vx: (R() - .5) * 9, vy: -R() * 4, l: 1, dl: 0.012, r: 8 + R() * 12, c: '#c9a46a', g: -0.02, f: 0.96, kind: 'dot' }); });
      once(S, 'tri', t, 2600, () => { hit(0.5, 0); emit(S, 80, W / 2, H * 0.5, 9, [pal[0], pal[1], '#fff'], { dl: 0.012, g: 0.05, kind: 'rect' }); });
    },
    royal(g, t, W, H, S, hit, pal) {
      if (R() < 0.5) emit(S, 1, R() * W, H * (0.2 + R() * 0.8), 0.6, [pal[1], '#fff', pal[0]], { up: 1, spread: 1, g: -0.002, dl: 0.007, r: 2 + R() * 2.5 });
      once(S, 'open', t, 1500, () => { hit(0.8, 8); S.cx = W / 2; S.cy = H * 0.5; rings(S, t, W, H, 1500, pal[1], 3); });
      for (const [i, at] of [1700, 2400, 3100, 3800].entries()) once(S, 'fw' + i, t, at, () => { const x = W * (0.12 + R() * 0.76), y = H * (0.12 + R() * 0.4); emit(S, 80, x, y, 7.5, [pal[1], '#fff', pal[0]], { dl: 0.011, g: 0.06 }); });
    },

    hitman(g, t, W, H, S, hit, pal) {
      const cx = W / 2, sx = cx, sy = H * 0.86;
      [[600, -0.34, 1.15], [1300, 0.4, 1.2], [2000, 0.02, 1.35]].forEach(([at, dx, hh], i) => {
        const dur = 1250, k = (t - at) / dur;
        once(S, 'b' + i, t, at, () => { hit(0.9, 20); S.cx = sx; S.cy = sy; rings(S, t, W, H, at, pal[1], 2); emit(S, 70, sx, sy, 11, [pal[1], '#fff', pal[0]], { dl: 0.025, g: 0.06 }); });
        if (k < 0 || k > 1.1) return; const ex = cx + dx * W * 1.5, ey = -H * 0.2, px = (q) => sx + (ex - sx) * q, py = (q) => sy + (ey - sy) * q - Math.sin(Math.min(q, 1) * Math.PI) * H * 0.35 * hh;
        for (let j = 0; j < 26; j++) { const q = Math.max(0, Math.min(1, k) - j * 0.012); g.globalAlpha = (1 - j / 26) * 0.75; g.fillStyle = j < 3 ? '#fff' : pal[1]; g.beginPath(); g.arc(px(q), py(q), 14 - j * 0.5, 0, TAU); g.fill(); } g.globalAlpha = 1; });
      for (const [i, at] of [1100, 1800, 2500].entries()) once(S, 'cam' + i, t, at, () => { for (let k = 0; k < 40; k++) S.p.push({ x: R() * W, y: H * (0.6 + R() * 0.4), vx: 0, vy: 0, l: 1, dl: 0.07, r: 3 + R() * 4, c: '#fff', g: 0, f: 1, kind: 'star' }); });
      once(S, 'fin', t, 2400, () => { hit(1, 26); S.cx = cx; S.cy = H * 0.45; rings(S, t, W, H, 2400, pal[0], 3); emit(S, 100, cx, H * 0.4, 13, [pal[1], '#fff', pal[0]], { dl: 0.012, g: 0.07 }); });
    },
    thala(g, t, W, H, S, hit, pal) {
      const cx = W / 2; [0, 350, 700, 900, 1250, 1600, 1800, 2150].forEach((d, i) => once(S, 'dr' + i, t, 400 + d, () => { hit(0.12 + (i % 2) * 0.1, 8); S.cx = cx; S.cy = H * 0.5; S.rings.push({ x: cx, y: H * 0.5, t0: t, c: pal[0] }); }));
      once(S, 'whistle', t, 2500, () => { hit(0.9, 12); rings(S, t, W, H, 2500, pal[1], 3); emit(S, 120, cx, H * 0.45, 12, [pal[0], pal[1], '#fff', pal[2]], { dl: 0.012, g: 0.05 }); });
      if (R() < 0.7) { emit(S, 1, R() * W, -10, 1.5, [pal[1], '#fff', pal[0]], { g: 0.012, f: 0.998, dl: 0.004, r: 4 + R() * 3, kind: 'petal' }); const q = S.p[S.p.length - 1]; q.vy = 1 + R() * 2; q.vx = (R() - .5) * 2; }
      if (t > 400 && R() < 0.4) emit(S, 1, R() * W, H + 4, 3, [pal[0], pal[2]], { up: 1, spread: .6, g: -0.01, dl: 0.007, r: 2 + R() * 2 });
    },
    boss(g, t, W, H, S, hit, pal) {
      const cx = W / 2, sx = cx, sy = H * 0.86;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const a = Math.sin(t / 1100 + i * 2.1) * 0.45, x0 = W * (0.2 + i * 0.3), x1 = x0 + Math.tan(a) * H, w = W * 0.14; g.globalAlpha = 0.09 * clamp01(t / 700); g.fillStyle = i === 1 ? pal[1] : pal[0]; g.beginPath(); g.moveTo(x0 - 14, 0); g.lineTo(x0 + 14, 0); g.lineTo(x1 + w, H); g.lineTo(x1 - w, H); g.closePath(); g.fill(); }
      g.restore(); g.globalAlpha = 1;
      [[600, -0.3, 1.1], [1200, 0.36, 1.2], [1800, 0.02, 1.35]].forEach(([at, dx, hh], i) => {
        const k = (t - at) / 1150;
        once(S, 'b' + i, t, at, () => { hit(0.5, 20); S.cx = sx; S.cy = sy; rings(S, t, W, H, at, pal[0], 2); emit(S, 50, sx, sy, 11, [pal[0], pal[1], '#fff'], { dl: 0.025, g: 0.06 }); });
        if (k < 0 || k > 1.1) return; const ex = cx + dx * W * 1.5, ey = -H * 0.2, px = (q) => sx + (ex - sx) * q, py = (q) => sy + (ey - sy) * q - Math.sin(Math.min(q, 1) * Math.PI) * H * 0.35 * hh;
        for (let j = 0; j < 16; j++) { const q = Math.max(0, Math.min(1, k) - j * 0.018); g.globalAlpha = (1 - j / 16) * 0.75; g.fillStyle = j < 3 ? '#fff' : pal[0]; g.beginPath(); g.arc(px(q), py(q), 14 - j * 0.7, 0, TAU); g.fill(); } g.globalAlpha = 1; });
      for (const [i, at] of [2600, 3100, 3600, 4200].entries()) once(S, 'cam' + i, t, at, () => { for (let k = 0; k < 14; k++) S.p.push({ x: R() * W, y: H * (0.55 + R() * 0.45), vx: 0, vy: 0, l: 1, dl: 0.09, r: 3 + R() * 4, c: '#fff', g: 0, f: 1 }); });
      once(S, 'fin', t, 2300, () => { hit(1, 24); S.cx = cx; S.cy = H * 0.45; rings(S, t, W, H, 2300, pal[0], 3); emit(S, 80, cx, H * 0.4, 13, [pal[0], pal[1], '#fff'], { dl: 0.012, g: 0.07 }); });
      once(S, 'conf', t, 4400, () => { emit(S, 90, cx, H * 0.3, 10, [pal[0], pal[1], pal[2], '#fff'], { dl: 0.009, g: 0.09, kind: 'rect' }); });
    },
    // Gayle: a red planet hangs in the sky and the Universe Boss hits sixes out of the world, "SIX!" flashing on each one
    universe(g, t, W, H, S, hit, pal) {
      const px = W * 0.2, py = H * 0.27, pr = Math.min(W, H) * 0.26, k = clamp01(t / 900);
      g.save(); g.globalAlpha = 0.9 * k; const gr = g.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr);
      gr.addColorStop(0, '#ffb070'); gr.addColorStop(0.45, pal[0]); gr.addColorStop(1, '#2a0504'); g.fillStyle = gr; g.beginPath(); g.arc(px, py, pr * (0.94 + 0.06 * k), 0, TAU); g.fill();
      g.globalAlpha = 0.35 * k; g.strokeStyle = pal[1]; g.lineWidth = 3; g.beginPath(); g.ellipse(px, py, pr * 1.55, pr * 0.34, -0.35, 0, TAU); g.stroke(); g.restore(); g.globalAlpha = 1;
      const sx = W * 0.5, sy = H * 0.88;
      [[500, -0.7, 0.9], [1050, 0.75, 1.1], [1600, -0.2, 1.3], [2150, 0.4, 1.0]].forEach(([at, dx, hh], i) => {
        const kk = (t - at) / 1000;
        once(S, 'six' + i, t, at, () => { hit(0.55, 18); S.cx = sx; S.cy = sy; rings(S, t, W, H, at, pal[i % 2], 2); emit(S, 36, sx, sy, 10, [pal[0], pal[1], '#fff'], { dl: 0.025, g: 0.06 }); });
        if (kk < 0 || kk > 1.05) return; const q0 = Math.min(1, kk), ex = sx + dx * W * 0.9, ey = -H * 0.25, X = (q) => sx + (ex - sx) * q, Y = (q) => sy + (ey - sy) * q - Math.sin(q * Math.PI) * H * 0.3 * hh;
        for (let j = 0; j < 12; j++) { const q = Math.max(0, q0 - j * 0.02); g.globalAlpha = (1 - j / 12) * 0.7; g.fillStyle = j < 2 ? '#fff' : pal[0]; g.beginPath(); g.arc(X(q), Y(q), 13 - j * 0.8, 0, TAU); g.fill(); }
        g.globalAlpha = clamp01(1 - kk) ; g.fillStyle = '#fff'; g.font = `900 ${Math.min(W, H) * 0.09}px Impact,Arial Black,sans-serif`; g.textAlign = 'center'; g.fillText('SIX!', Math.min(W * 0.9, Math.max(W * 0.1, X(Math.min(q0, 0.55)))), Math.max(H * 0.08, Y(Math.min(q0, 0.55)))); g.globalAlpha = 1; });
      once(S, 'fin', t, 2800, () => { hit(1, 22); S.cx = W / 2; S.cy = H * 0.45; rings(S, t, W, H, 2800, pal[0], 3); emit(S, 70, W / 2, H * 0.4, 12, [pal[0], pal[1], '#fff'], { dl: 0.012, g: 0.07 }); });
    },
    // ABD: a saucer lands, a green beam opens, then fours and sixes shoot out in every direction: Mr. 360
    alien(g, t, W, H, S, hit, pal) {
      const cx = W / 2, cy = H * 0.5, d = clamp01(t / 1000), uy = -H * 0.1 + (H * 0.14 + H * 0.1) * ease(d);
      if (t > 500) { const bw = clamp01((t - 500) / 600); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.22 * bw; g.fillStyle = pal[0]; g.beginPath(); g.moveTo(cx - 26, uy + 18); g.lineTo(cx + 26, uy + 18); g.lineTo(cx + W * 0.3 * bw, H); g.lineTo(cx - W * 0.3 * bw, H); g.fill(); g.restore(); g.globalAlpha = 1; }
      const fly = t > 3600 ? ease(clamp01((t - 3600) / 700)) : 0, y = uy - fly * H * 0.4;
      g.fillStyle = '#9fb4ad'; g.beginPath(); g.ellipse(cx, y + 12, 74, 17, 0, 0, TAU); g.fill();
      g.fillStyle = pal[1]; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(cx, y + 2, 34, 22, 0, Math.PI, TAU); g.fill(); g.globalAlpha = 1;
      for (let i = -2; i <= 2; i++) { g.fillStyle = (Math.floor(t / 180) + i) % 2 ? pal[0] : '#fff'; g.beginPath(); g.arc(cx + i * 26, y + 14, 4, 0, TAU); g.fill(); }
      S.cx = cx; S.cy = cy;
      [2000, 2500].forEach((at, w) => once(S, 'ring' + w, t, at, () => { hit(0.8, 16); rings(S, t, W, H, at, pal[w], 2); S['b' + w] = at; }));
      for (const w of [0, 1]) { const at = S['b' + w]; if (!at) continue; const k = (t - at) / 1100; if (k < 0 || k > 1.05) continue;
        const n = 8, off = w ? Math.PI / n : 0, far = Math.hypot(W, H) * 0.7;
        for (let i = 0; i < n; i++) { const a = off + i * TAU / n, q0 = Math.min(1, k);
          for (let j = 0; j < 9; j++) { const q = Math.max(0, q0 - j * 0.03), r = far * ease(q); g.globalAlpha = (1 - j / 9) * 0.8; g.fillStyle = j < 2 ? '#fff' : pal[w ? 2 : 0]; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 11 - j, 0, TAU); g.fill(); } } g.globalAlpha = 1; }
      once(S, 'fin', t, 3000, () => { hit(1, 20); emit(S, 60, cx, cy, 12, [pal[0], pal[1], '#fff'], { dl: 0.012, g: 0.04 }); });
    },
    king(g, t, W, H, S, hit, pal) {
      const gold = pal[0], cx = W / 2;
      // stage 1: floodlights switch on, one by one
      const towers = [0.08, 0.28, 0.5, 0.72, 0.92, 0.18]; g.globalCompositeOperation = 'lighter';
      towers.forEach((tx, i) => { const on = 300 + i * 300, k = clamp01((t - on) / 260); if (k <= 0) return; const flick = t < on + 500 ? (R() < 0.7 ? 1 : 0.3) : 0.9 + 0.1 * Math.sin(t / 90 + i); const x = tx * W, tw = (tx < 0.5 ? 1 : -1) * W * 0.2;
        const gr = g.createLinearGradient(x, 0, x + tw * 2, H); gr.addColorStop(0, `rgba(255,244,210,${0.55 * k * flick})`); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 10, 0); g.lineTo(x + 10, 0); g.lineTo(cx + tw * 0.3 + W * 0.18, H); g.lineTo(cx + tw * 0.3 - W * 0.18, H); g.fill(); glow(g, x, 6, 90, '#fff6d6', 0.9 * k * flick); });
      g.globalCompositeOperation = 'source-over';
      // stage 2: two lightning strikes
      for (const [i, at] of [2000, 2500].entries()) once(S, 'lt' + i, t, at, () => { S.bolt = { t0: t, x: W * (0.38 + i * 0.24) }; hit(1, 28); S.cx = cx; S.cy = H * 0.5; rings(S, t, W, H, at, gold, 3); emit(S, 100, S.bolt.x, H * 0.55, 15, [gold, '#fff', pal[2]], { dl: 0.014, g: 0.1 }); });
      if (S.bolt && t - S.bolt.t0 < 260) { bolt(g, S.bolt.x, 0, cx + (R() - .5) * 120, H * 0.62, gold, 3); if (t - S.bolt.t0 < 90) bolt(g, S.bolt.x + 80, 0, cx - 60, H * 0.6, '#fff', 2); }
      // the lion roars: claw marks tear across the screen and the mane burns
      once(S, 'roar', t, 3400, () => { S.claw = t; hit(1, 38); S.cx = cx; S.cy = H * 0.45; rings(S, t, W, H, 3400, '#fff', 3); rings(S, t, W, H, 3500, gold, 3); emit(S, 160, cx, H * 0.45, 17, [gold, '#fff', pal[2]], { dl: 0.011, g: 0.04 }); });
      once(S, 'roar2', t, 6100, () => { hit(0.9, 26); rings(S, t, W, H, 6100, gold, 3); emit(S, 90, cx, H * 0.45, 14, [gold, pal[2], '#fff'], { dl: 0.012, g: 0.05 }); });
      if (S.claw) { const k = (t - S.claw) / 1900; if (k < 1) for (let j = 0; j < 3; j++) { const p = ease((t - S.claw - j * 70) / 240), off = (j - 1) * Math.min(W, H) * 0.16; if (p <= 0) continue; const x0 = W * 0.08 + off * 0.6, y0 = -H * 0.05, x1 = W * 0.92 + off * 0.6, y1 = H * 1.05; g.save(); g.globalAlpha = (1 - clamp01((k - 0.35) / 0.65)); g.fillStyle = '#fff'; g.beginPath(); const mx = x0 + (x1 - x0) * p, my = y0 + (y1 - y0) * p, nx = 14, ny = 4; g.moveTo(x0, y0); g.lineTo(mx - nx, my + ny * 2); g.lineTo(mx, my); g.lineTo(mx + nx * 0.2, my - ny); g.closePath(); g.fill(); g.restore(); } }
      if (t > 3300 && t < 7600) for (let i = 0; i < 3; i++) { const a = R() * TAU, r0 = Math.min(W, H) * 0.42; emit(S, 1, cx + Math.cos(a) * r0, H * 0.45 + Math.sin(a) * r0, 3.5, [gold, pal[2], '#fff'], { up: 1, spread: 1.2, g: -0.02, dl: 0.014, r: 2 + R() * 3 }); }
      // stage 3: embers throughout, light pillar and gold shower when he is crowned
      if (t > 1800 && R() < 0.9) emit(S, 2, R() * W, H + 4, 3.5, [gold, pal[1], pal[2]], { up: 1, spread: .7, g: -0.012, dl: 0.006, r: 1.5 + R() * 2.5 });
      once(S, 'crown', t, 3900, () => { hit(0.8, 14); S.cx = cx; S.cy = H * 0.2; rings(S, t, W, H, 3900, '#fff', 3); emit(S, 120, cx, H * 0.2, 12, [gold, '#fff', pal[1]], { dl: 0.012, g: 0.06 }); });
      for (const [i, at] of [5200, 5900, 6600].entries()) once(S, 'fw' + i, t, at, () => { for (let k = 0; k < 2; k++) emit(S, 70, W * (0.15 + R() * 0.7), H * (0.12 + R() * 0.3), 8, [gold, '#fff', pal[1], pal[2]], { dl: 0.010, g: 0.06 }); hit(0.35, 0); });
      once(S, 'rain', t, 7000, () => { for (let i = 0; i < 160; i++) S.p.push({ x: R() * W, y: -20 - R() * H * 0.6, vx: (R() - .5) * 2, vy: 2.5 + R() * 4, l: 1, dl: 0.0035, r: 3 + R() * 4, c: [gold, '#fff', pal[1], pal[2]][i % 4], g: 0.01, f: 1, kind: 'rect' }); });
    },
  };


  // ---------- dark cinematic layer in FRONT of the photo: smoke, fire, thunderstorm, rain ----------
  // per theme: smoke tint, fire (start ms, strength, where), storm (lightning every few seconds), rain
  const ATM = {
    universe: { smoke: [200, 60, 30], fire: [1400, 0.5, 'all'], storm: 0.5 },
    alien:  { smoke: [60, 190, 140], fire: null, storm: 0.5 },
    king:   { smoke: [200, 170, 120], fire: [2200, 1.5, 'all'], storm: 1, strike: 1.4 },
    boss:   { smoke: [200, 60, 140], fire: [1400, 0.6, 'all'], storm: 0.7 },
    hitman: { smoke: [110, 140, 210], fire: [1200, 0.8, 'all'], storm: 1 },
    thala:  { smoke: [190, 160, 60], fire: [300, 1.1, 'sides'], storm: 0.7 },
    boom:   { smoke: [120, 150, 200], fire: [900, 0.8, 'all'], storm: 1 },
    clutch: { smoke: [170, 120, 120], fire: [2100, 0.7, 'all'], storm: 0.8 },
    silk:   { smoke: [110, 170, 170], fire: [2600, 0.25, 'all'], storm: 0.7 },
    dark:   { smoke: [160, 40, 50], fire: [1500, 1.7, 'all'], storm: 1.1 },
    swing:  { smoke: [120, 160, 200], fire: null, storm: 1, rain: 1 },
    divine: { smoke: [190, 195, 220], fire: null, storm: 1.2 },
    panch:  { smoke: [150, 110, 70], fire: [200, 1, 'sides'], storm: 0.4 },
    royal:  { smoke: [140, 110, 200], fire: [1800, 0.6, 'all'], storm: 0.8 },
  };
  let SPR = null;
  const sprites = () => {
    if (SPR) return SPR; const mk = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, col]) => gr.addColorStop(o, col)); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return c; };
    return (SPR = { smoke: mk([[0, 'rgba(255,255,255,.55)'], [0.5, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']]), fire: mk([[0, 'rgba(255,190,90,.95)'], [0.3, 'rgba(255,110,25,.7)'], [0.65, 'rgba(190,30,5,.3)'], [1, 'rgba(90,5,0,0)']]) });
  };
  function front(g, t, W, H, S, cfg, thunder) {
    const F = S.f = S.f || { smoke: [...Array(8)].map(() => ({ x: R() * W, y: H * (0.45 + R() * 0.6), r: Math.min(W, H) * (0.3 + R() * 0.3), v: 0.15 + R() * 0.35, o: R() * TAU })), fl: [], next: 700 + R() * 700, bolts: [], rain: [] };
    const sp = sprites(), fade = clamp01(t / 1200);
    // smoke: dark, tinted, low and drifting (it hides nothing important, it just makes the scene heavy)
    if (!F.spr) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = `rgb(${cfg.smoke.map((v) => Math.round(v * 0.22)).join(',')})`; x.fillRect(0, 0, 128, 128); x.globalCompositeOperation = 'destination-in'; x.drawImage(sp.smoke, 0, 0); F.spr = c; }
    g.save(); g.globalAlpha = 0.6 * fade;
    if (S.lite < 1) for (const m of F.smoke) { m.x += Math.sin(t / 2200 + m.o) * 0.4 + m.v * 0.3; m.y -= m.v * 0.2; if (m.x > W + m.r) m.x = -m.r; if (m.y < H * 0.55) m.y = H * 1.1; g.drawImage(F.spr, m.x - m.r, m.y - m.r * 0.6, m.r * 2, m.r * 1.2); }
    g.restore();
    // fire along the bottom (and torches at the sides for the Sarpanch scene)
    if (cfg.fire && t > cfg.fire[0] && S.lite < 2) {
      const k = clamp01((t - cfg.fire[0]) / 1500) * cfg.fire[1], n = Math.floor((2.2 * k + R() * 2.2 * k) * (S.lite ? 0.5 : 1)), sides = cfg.fire[2] === 'sides';
      for (let i = 0; i < n; i++) { const x = sides ? (R() < 0.5 ? W * (0.02 + R() * 0.1) : W * (0.88 + R() * 0.1)) : R() * W, y = sides ? H * (0.55 + R() * 0.3) : H + 10; F.fl.push({ x, y, vx: (R() - .5) * 1.4, vy: -(1.6 + R() * 3.2) * (sides ? 0.8 : 1), l: 1, dl: 0.022 + R() * 0.02, r: (sides ? 34 : 38) + R() * 46 }); }
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = F.fl.length - 1; i >= 0; i--) { const q = F.fl[i]; q.x += q.vx + Math.sin(t / 160 + q.y) * 0.6; q.y += q.vy; q.l -= q.dl; if (q.l <= 0) { F.fl.splice(i, 1); continue; } const r = q.r * (0.4 + q.l * 0.7); g.globalAlpha = Math.min(1, q.l * 1.1) * 0.4; g.drawImage(sp.fire, q.x - r, q.y - r, r * 2, r * 2); }
      g.restore();
    }
    // rain
    if (cfg.rain) { while (F.rain.length < 140) F.rain.push({ x: R() * W * 1.2, y: R() * H, v: 20 + R() * 16 }); g.strokeStyle = 'rgba(190,215,255,.35)'; g.lineWidth = 1.3; g.beginPath(); for (const d of F.rain) { d.y += d.v; d.x -= d.v * 0.25; if (d.y > H) { d.y = -20; d.x = R() * W * 1.2; } g.moveTo(d.x, d.y); g.lineTo(d.x + 5, d.y - 22); } g.stroke(); }
    // thunderstorm: flashes with a rumble, now and then a bolt
    if (cfg.storm && t > F.next) { const str = cfg.strike || 1; F.next = t + (1500 + R() * 2200) / cfg.storm; F.flash = 0.2 * str; F.dbl = t + 130; const bx = W * (0.1 + R() * 0.8); F.bolts.push({ t0: t, x: bx, tx: bx + (R() - .5) * W * 0.3 }); thunder(str); S.shake = Math.max(S.shake, 6 * str); }
    if (F.dbl && t > F.dbl) { F.flash = 0.15; F.dbl = 0; }
    for (let i = F.bolts.length - 1; i >= 0; i--) { const b = F.bolts[i], k = t - b.t0; if (k > 320) { F.bolts.splice(i, 1); continue; } if (k < 200) { g.save(); g.globalAlpha = k < 120 ? 1 : 0.5; bolt(g, b.x, 0, b.tx, H * (0.45 + R() * 0.2), 'rgba(170,190,255,1)', 2.2); g.restore(); } }
    if (F.flash > 0.015 && S.lite < 2) { g.fillStyle = `rgba(200,215,255,${F.flash})`; g.fillRect(0, 0, W, H); F.flash *= 0.88; }
  }
  const rumble = (str) => { const ac = AC(); if (!ac) return; const t = ac.currentTime; noise(ac, t, 1.7, 0.55 * Math.min(1.4, str), 700, 60, 'lowpass', 0.7); noise(ac, t + 0.1, 0.5, 0.35, 3000, 400, 'bandpass', 1); };

  // ---------- extra HTML per theme ----------
  const CROWN = '<svg viewBox="0 0 120 80" class="lgcrown"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset="1" stop-color="#c8901a"/></linearGradient></defs><path d="M8 70 L2 20 L36 44 L60 6 L84 44 L118 20 L112 70 Z" fill="url(#cg)" stroke="#7a5410" stroke-width="3" stroke-linejoin="round"/><circle cx="2" cy="20" r="6" fill="#fff2b0"/><circle cx="60" cy="6" r="7" fill="#fff2b0"/><circle cx="118" cy="20" r="6" fill="#fff2b0"/><rect x="8" y="62" width="104" height="12" rx="3" fill="#a56d12"/></svg>';

  // two huge predator eyes looming out of the dark on either side of the throne (they open slowly, then flare with each roar)
  const EYES = (() => {
    const one = (cls) => `<svg class="lgeye3 ${cls}" viewBox="0 0 300 140" aria-hidden="true"><defs><radialGradient id="ey${cls}" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fff6c8"/><stop offset=".35" stop-color="#ffb81f"/><stop offset=".75" stop-color="#d4340a"/><stop offset="1" stop-color="#5a0a05"/></radialGradient></defs>
      <path d="M4 96 C60 18 210 6 296 44 C250 118 90 142 4 96Z" fill="url(#ey${cls})"/>
      <ellipse cx="170" cy="76" rx="11" ry="50" fill="#050000" transform="rotate(14 170 76)"/>
      <path d="M0 96 C60 14 214 0 300 36 L300 -10 L0 -10Z" fill="#000" opacity=".6"/></svg>`;
    return `<div class="lgeyes">${one('l')}${one('r')}</div>`;
  })();
  const EXTRA = {
    clutch: () => '<div class="lgsb"><span>Need <b>6</b> runs</span><span><b>1</b> ball left</span><span class="blk">Last over</span></div>',
    swing: () => CROWN.replace('lgcrown', 'lgcrown swc'),
    royal: () => '<div class="lgcurt l"></div><div class="lgcurt r"></div>' + CROWN.replace('lgcrown', 'lgcrown rc'),
    hitman: () => '<div class="lgnum hm">45</div>',
    boss: () => '<div class="lgnum boss">BOSS</div>',
    universe: () => '<div class="lgnum uni">333</div>',
    alien: () => '<div class="lgnum al">360</div>',
    thala: () => '<div class="lgtamil">தல</div>',
    king: () => '<div class="lgnum">18</div>' + CROWN.replace('lgcrown', 'lgcrown kc') + '<div class="lgpillar"></div>',
    panch: () => '<div class="lgplate"><i></i><i></i><b>Sarpanch<br>Sahab</b><u><s></s><s></s><s></s></u></div>',
    hazel: () => '',
    divine: () => '<div class="lghalo"></div>',
  };

  // ---------- run ----------
  let raf = 0, tm = [];
  function stop() { cancelAnimationFrame(raf); tm.forEach(clearTimeout); tm = []; if (window.__lgIv) clearInterval(window.__lgIv); }
  window.fireLegend = function (r, team, L) {
    const fx = document.getElementById('fx'); if (!fx) return;
    try { cancelAnimationFrame(frRaf); clearTimeout(fireHammer.a); clearTimeout(fireHammer.b); clearTimeout(fireHammer.c); clearInterval(fireHammer.a); } catch { /* first run */ }
    stop();
    const pal = L.pal, key = slug(r.player.name), fb = r.player.photo || '';
    const photo = L.img || '/epic/' + key + '.jpg';
    fx.className = 'fr lgon'; fx.classList.add('on');
    const title = L.title, sub = L.sub;
    fx.innerHTML = `<div class="lgx lg-${L.theme}${L.full ? ' full' : ''}" style="--a:${pal[0]};--b:${pal[1]};--c:${pal[2]};--ph:${L.ph}ms;--tt:${L.tt}ms;--sd:${L.sd}ms;--dur:${L.dur}ms"><div class="lgbg"></div><canvas id="lgc"></canvas>
      <div class="lgph"><img src="${esc(L.img ? L.img : photo)}" alt="" onerror="this.onerror=null;this.src='${esc(fb)}'"></div>
      ${(EXTRA[L.theme] || (() => ''))()}
      <canvas id="lgf"></canvas><div class="lggrain"></div>
      <div class="lgttl"><small>${esc(sub)}</small><b>${esc(title)}</b></div>
      <div class="lgsold"><div class="w">Sold</div><div class="n">${esc(r.player.name)}</div><div class="p">${badge(team, 'sm')}<span>${esc(r.team)} for <b id="lgprice">${money(0)}</b></span></div></div></div>`;
    const root = fx.querySelector('.lgx'), cv = document.getElementById('lgc'), W = innerWidth, H = innerHeight, dpr = Math.min(1, Math.sqrt(1100000 / (innerWidth * innerHeight)));   // about a million pixels is plenty for soft effects
    cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const fcv = document.getElementById('lgf'); fcv.width = W * dpr; fcv.height = H * dpr; const gf = fcv.getContext('2d'); gf.scale(dpr, dpr);
    const S = { p: [], rings: [], done: {}, flash: 0, shake: 0, cx: W / 2, cy: H / 2, lite: window.__lgLite != null ? window.__lgLite : 1 }, atm = ATM[L.theme];
    const hit = (f, s) => { S.flash = Math.max(S.flash, f); S.shake = Math.max(S.shake, s); };
    const ac = AC(); if (ac && SND[L.theme]) { try { SND[L.theme](ac, ac.currentTime + 0.05); } catch { /* sound is optional */ } }
    const T0 = performance.now(), draw = DRAW[L.theme];
    // when SOLD lands, count the price up
    tm.push(setTimeout(() => { const pe = document.getElementById('lgprice'), st = performance.now(); window.__lgIv = setInterval(() => { const k = clamp01((performance.now() - st) / 1500); if (pe) pe.textContent = money(Math.round(r.price * ease(k))); if (k >= 1) clearInterval(window.__lgIv); }, 40); }, L.sd + 300));
    tm.push(setTimeout(() => { try { thud(true); } catch { /* sound */ } }, L.sd));
    let lastF = 0, ema = 16, lastDown = 0;
    root.classList.add('lite' + S.lite);
    function frame(now) {
      const t = now - T0; if (lastF) { ema = ema * 0.88 + (now - lastF) * 0.12; } lastF = now;
      if (t > 500 && ema > 25 && S.lite < 2 && now - lastDown > 700) { S.lite++; lastDown = now; ema = 16; window.__lgLite = S.lite; root.classList.add('lite' + S.lite); if (S.lite > 1) gf.clearRect(0, 0, W, H); }   // too slow: quietly drop the heavy extras
      g.clearRect(0, 0, W, H);
      draw(g, t, W, H, S, hit, pal); drawRings(g, S, t, W, H); stepP(g, S);
      if (atm && S.lite < 2) { gf.clearRect(0, 0, W, H); front(gf, t, W, H, S, atm, rumble); }
      if (S.flash > 0.02) { g.fillStyle = `rgba(255,255,255,${S.flash})`; g.fillRect(0, 0, W, H); S.flash *= 0.86; }
      if (S.shake > 0.4 && S.lite < 2) { root.style.transform = `translate(${(R() - .5) * S.shake}px,${(R() - .5) * S.shake}px)`; S.shake *= 0.9; } else if (root.style.transform) root.style.transform = '';
      if (t < L.dur) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    tm.push(setTimeout(() => fx.classList.add('out'), L.dur - 350));
    tm.push(setTimeout(() => { stop(); fx.className = ''; fx.innerHTML = ''; }, L.dur + 50));
  };
})();
