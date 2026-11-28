// Audio: procedural ambient (wind + soft pad), small sound effects, and the music
// (a local mp3 if you add one at assets/music/theme.mp3, otherwise the official YouTube embed).
import { CONFIG } from './config.js';

const PENTA = [0, 2, 4, 7, 9]; // major pentatonic
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class GameAudio {
  constructor() {
    this.ctx = null; this.master = null; this.wind = null; this.muted = false;
    this.music = null; this.yt = null; this.ytReady = false; this.musicOn = false; this.started = false;
    this._lastStep = 0; this._chimeIdx = 0;
  }

  async start() {
    if (this.started) return; this.started = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC(); if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(this.ctx.destination);
      this._buildAmbient();
    } catch (e) { console.warn('audio unavailable', e); }
    this._startMusic();
  }

  _buildAmbient() {
    const c = this.ctx;
    // wind: looping filtered noise with a slow swell
    const len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    const g = c.createGain(); g.gain.value = 0.16;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 0.07;
    lfo.connect(lg); lg.connect(g.gain); const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.05; const lg2 = c.createGain(); lg2.gain.value = 260; lfo2.connect(lg2); lg2.connect(bp.frequency);
    src.connect(bp); bp.connect(g); g.connect(this.master); src.start(); lfo.start(); lfo2.start();
    this.wind = g;
    // soft pad
    const pad = c.createGain(); pad.gain.value = 0.0; pad.connect(this.master);
    [55, 82.41, 110.0, 164.81].forEach((f, i) => {
      const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 4;
      const og = c.createGain(); og.gain.value = 0.35 / (i + 1); o.connect(og); og.connect(pad); o.start();
    });
    const pl = c.createOscillator(); pl.frequency.value = 0.04; const plg = c.createGain(); plg.gain.value = 0.02; pl.connect(plg); plg.connect(pad.gain); pad.gain.value = 0.03; pl.start();
    this.pad = pad;
  }

  async _startMusic() {
    let haveFile = false;
    try { const r = await fetch(CONFIG.musicFile, { method: 'HEAD' }); haveFile = r.ok && /audio|octet/.test(r.headers.get('content-type') || ''); } catch (e) { /* none */ }
    if (haveFile) {
      this.music = new Audio(CONFIG.musicFile); this.music.loop = true; this.music.volume = 0.55; this.music.muted = this.muted;
      try { await this.music.play(); this.musicOn = true; this._duck(true); } catch (e) { /* blocked */ }
      return;
    }
    if (!CONFIG.musicVideoId) return;
    try { this._startYouTube(); } catch (e) { console.warn('music unavailable, continuing with ambient sound only', e); this.musicOn = false; }
  }

  _startYouTube() {
    const mount = document.createElement('div'); mount.id = 'ytMount'; document.getElementById('ytHost').appendChild(mount);
    const make = () => {
      this.yt = new YT.Player('ytMount', {
        width: 200, height: 200, videoId: CONFIG.musicVideoId,
        playerVars: { autoplay: 1, controls: 0, loop: 1, playlist: CONFIG.musicVideoId, playsinline: 1, modestbranding: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, enablejsapi: 1, ...(/^https?:/.test(location.protocol) ? { origin: location.origin } : {}) },
        events: {
          onReady: (e) => { try { this.ytReady = true; e.target.setVolume(55); if (this.muted) e.target.mute(); e.target.playVideo(); this.musicOn = true; this._duck(true); } catch (err) { console.warn('music player hiccup', err); } },
          onStateChange: (e) => { try { if (e.data === 0) e.target.playVideo(); } catch (err) { /* ignore */ } },
          onError: () => { this.musicOn = false; this._duck(false); },
        },
      });
    };
    const safeMake = () => { try { make(); } catch (e) { console.warn('music player could not start', e); this.musicOn = false; } };
    if (window.YT && window.YT.Player) safeMake();
    else { window.onYouTubeIframeAPIReady = safeMake; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true; s.onerror = () => { /* offline: ambient only */ }; document.head.appendChild(s); }
  }

  _duck(on) { if (this.wind) this.wind.gain.setTargetAtTime(on ? 0.08 : 0.16, this.ctx.currentTime, 0.8); }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    if (this.music) this.music.muted = m;
    if (this.yt && this.ytReady) { try { m ? this.yt.mute() : this.yt.unMute(); if (!m) this.yt.playVideo(); } catch (e) { /* ignore */ } }
  }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  // ---------- sfx ----------
  _tone(freq, t0, dur, type = 'sine', vol = 0.12, attack = 0.01) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  _noise(t0, dur, freq, vol = 0.08) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, len = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.master); s.start(t0);
  }
  step() { if (!this.ctx) return; const now = this.ctx.currentTime; if (now - this._lastStep < 0.12) return; this._lastStep = now; this._noise(now, 0.07, 1800 + Math.random() * 900, 0.05); }
  jump() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(420, t, 0.16, 'sine', 0.08); this._tone(640, t + 0.05, 0.14, 'sine', 0.06); }
  chime(n = 0) { // sparkly pentatonic arpeggio, varies per card
    if (!this.ctx) return; const t = this.ctx.currentTime, base = 72 + PENTA[n % 5] + (Math.floor(n / 5) % 2) * 0;
    [0, 4, 7, 12].forEach((iv, i) => { this._tone(midi(base + iv), t + i * 0.07, 0.9, 'sine', 0.09); this._tone(midi(base + iv + 12), t + i * 0.07, 0.5, 'triangle', 0.03); });
  }
  pop() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(880, t, 0.1, 'sine', 0.06); }
  whoosh() { if (!this.ctx) return; this._noise(this.ctx.currentTime, 0.5, 700, 0.07); }
  splash() { if (!this.ctx) return; this._noise(this.ctx.currentTime, 0.28, 1200, 0.07); }
  bonk() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(150, t, 0.2, 'triangle', 0.14); this._noise(t, 0.1, 400, 0.06); }
  win() { if (!this.ctx) return; const t = this.ctx.currentTime; [0, 4, 7, 12, 16, 19].forEach((iv, i) => this._tone(midi(65 + iv), t + i * 0.1, 1.3, 'triangle', 0.1)); }
}
