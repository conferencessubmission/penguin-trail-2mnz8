// Card scenes: every reason has its own little hand-made animated scene (content/scenes.json, authored per card).
// A scene is plain data: background mood, optional ground band, "actors" (emoji that can move along custom paths),
// speech/caption "words", and an optional particle layer. Nothing is guessed from keywords: a card with no
// authored scene just shows a simple floating heart until one is made for it.
import { mulberry32 } from './layout.js';

export const MOODS = {
  sunny: ['#ffe9a8', '#ffb6c9'], rose: ['#ffd6e8', '#ffa9cf'], dusk: ['#5a4aa8', '#e08bff'], night: ['#16224f', '#4a3586'],
  warm: ['#ffdcae', '#ff9fa8'], ice: ['#d8eeff', '#f3faff'], sky: ['#c4e4ff', '#a3c8ff'], rain: ['#b4c4da', '#8499b8'],
  mint: ['#d2f8e4', '#a3e6cd'], sunrise: ['#ffd9a8', '#ff8fb0'], lilac: ['#e6d8ff', '#c9b0ff'],
};

// particle layers. g = glyphs, css = pure-CSS particle, dir = motion
export const FX = {
  hearts: { g: ['💖', '💗', '💕', '🩷', '♥'], dir: 'up' }, confetti: { g: ['🎉', '✨', '🎊', '💛', '💖', '⭐'], dir: 'down' },
  sparkle: { g: ['✨', '⭐', '✦', '💫'], dir: 'twinkle' }, stars: { g: ['⭐', '✨', '🌟', '✦'], dir: 'twinkle' },
  notes: { g: ['🎵', '🎶', '♪', '♫'], dir: 'up' }, snow: { g: ['❄️', '❅', '❆'], dir: 'down' }, petals: { g: ['🌸', '🌺', '🌷', '🌼'], dir: 'down' },
  zzz: { g: ['💤', 'z', 'Z'], dir: 'up' }, clouds: { g: ['☁️'], dir: 'drift' },
  steam: { css: 'puff', dir: 'up' }, bubbles: { css: 'bubble', dir: 'up' }, rain: { css: 'drop', dir: 'down', fast: true }, embers: { css: 'ember', dir: 'up' },
  flash: { css: 'flash', dir: 'once', n: 1 },
};
// CSS presets for an actor's own wiggle (the actor can ALSO follow a custom path `m`)
export const PRESETS = ['bounce', 'sway', 'pulse', 'beat', 'wiggle', 'float', 'spin', 'pop', 'look', 'shake', 'waddle', 'blink', 'nod', 'flicker', 'breathe', 'fade'];

export const DEFAULT_SCENE = { bg: 'rose', hero: '💌', fx: 'hearts', actors: [{ e: '💌', x: 50, y: 52, s: 3, a: 'float' }] };
export const sceneOf = (card) => card.scene || DEFAULT_SCENE;
export const heroEmoji = (card) => (card.scene && card.scene.hero) || '💌';

const el = (cls, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function animate(node, base, m) {
  if (!m || !m.kf || !m.kf.length || typeof node.animate !== 'function') return;
  const n = m.kf.length;
  const frames = m.kf.map((k, i) => {
    const s = num(k.s, 1), r = num(k.r, base.r);
    return {
      left: `${num(k.x, base.x)}%`, top: `${num(k.y, base.y)}%`, opacity: num(k.o, base.o),
      transform: `translate(-50%,-50%) rotate(${r}deg) scale(${base.flip ? -s : s}, ${s})`, offset: k.t !== undefined ? k.t : (n === 1 ? 0 : i / (n - 1)),
    };
  });
  node.animate(frames, { duration: m.d || 3000, iterations: m.n || Infinity, direction: m.alt ? 'alternate' : 'normal', easing: m.ease || 'linear', delay: m.delay || 0, fill: 'both' });
}

export function renderScene(host, card, { lite = false } = {}) {
  const sc = sceneOf(card), rnd = mulberry32((card.n || 1) * 977 + 5);
  const bg = Array.isArray(sc.bg) ? sc.bg : (MOODS[sc.bg] || MOODS.rose);
  host.innerHTML = ''; host.className = 'art'; host.style.cssText = `--c1:${bg[0]};--c2:${bg[1]};`;
  host.appendChild(el('art-doodle'));

  const fxSpec = typeof sc.fx === 'string' ? { k: sc.fx } : (sc.fx || null);
  if (fxSpec && FX[fxSpec.k]) {
    const fx = FX[fxSpec.k], layer = el('art-fx'); host.appendChild(layer);
    const n = fxSpec.n !== undefined ? fxSpec.n : (fx.n !== undefined ? fx.n : (lite ? 9 : 15)), glyphs = fxSpec.g || fx.g;
    for (let i = 0; i < n; i++) {
      const p = el(`p ${fx.css || ''} p-${fx.dir}`, 'i');
      if (!fx.css && glyphs) p.textContent = glyphs[(rnd() * glyphs.length) | 0];
      const dur = fx.fast ? 0.8 + rnd() * 0.8 : 5 + rnd() * 6, top = fx.dir === 'twinkle' || fx.dir === 'drift' ? rnd() * 90 : 0;
      p.style.cssText = `left:${(rnd() * 96).toFixed(1)}%;top:${top.toFixed(1)}%;--d:${(-rnd() * dur).toFixed(2)}s;--t:${dur.toFixed(2)}s;--s:${(0.65 + rnd()).toFixed(2)};--r:${((rnd() * 2 - 1) * 40).toFixed(0)}deg;`;
      layer.appendChild(p);
    }
  }
  if (sc.ground) {
    const g = el('ground'), [c, h] = sc.ground; g.style.cssText = `height:${h}%;background:linear-gradient(180deg,${c},${c}cc);`; host.appendChild(g);
  }
  (sc.actors || []).forEach((a) => {
    const base = { x: num(a.x, 50), y: num(a.y, 50), r: num(a.r, 0), o: num(a.o, 1), flip: !!a.flip };
    const w = el('actor'); w.style.cssText = `left:${base.x}%;top:${base.y}%;--s:${num(a.s, 1.6)};z-index:${num(a.z, 2)};opacity:${base.o};transform:translate(-50%,-50%) rotate(${base.r}deg) scale(${base.flip ? -1 : 1},1);`;
    const i = el(`ac${a.a ? ' a-' + a.a : ''}`, 'span'); i.textContent = a.e; if (a.ad) i.style.animationDelay = `${a.ad}s`; w.appendChild(i);
    host.appendChild(w); animate(w, base, a.m);
  });
  (sc.words || []).forEach((t) => {
    const base = { x: num(t.x, 50), y: num(t.y, 50), r: num(t.r, 0), o: 1, flip: false };
    const w = el('actor word-wrap'); w.style.cssText = `left:${base.x}%;top:${base.y}%;--s:${num(t.s, 1)};z-index:5;transform:translate(-50%,-50%) rotate(${base.r}deg);`;
    const i = el(`word w-${t.style || 'hand'}${t.a ? ' a-' + t.a : ''}`, 'span'); i.textContent = t.t; if (t.ad) i.style.animationDelay = `${t.ad}s`; if (t.c) i.style.color = t.c;
    w.appendChild(i); host.appendChild(w); animate(w, base, t.m);
  });
  return sc;
}
