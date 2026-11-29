// All DOM UI: loading, start screen, HUD, card polaroid, menu, letter, mini-game HUD.
import { renderScene } from './art.js';
const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.e = {};
    ['loading', 'loadMsg', 'loadBar', 'start', 'btnStart', 'btnContinue', 'installHint', 'hud', 'counter', 'countNum', 'countTotal', 'zoneBanner', 'zoneMonth', 'zoneName',
      'compass', 'compassArrow', 'compassDist', 'btnMusic', 'btnStarsTop', 'btnMenu', 'prompt', 'toast', 'cardModal', 'polaroid', 'cardImg', 'cardArt', 'cardNum', 'cardText', 'cardSeq',
      'cardNext', 'cardHearts', 'starsView', 'starsCanvas', 'starsTip', 'starsCount', 'starsTotal', 'starsClose', 'starsNext', 'starsHome', 'starsProg', 'starsDone', 'menu', 'mResume', 'mStars', 'mMusic', 'mQuality', 'mSaveCode',
      'mLoadCode', 'mReset', 'codeBox', 'codeHelp', 'codeText', 'codeAction', 'codeCancel', 'codeMsg', 'saveNote', 'ending', 'letterPhoto', 'letterTitle', 'letterBody',
      'letterClose', 'miniHud', 'miniTitle', 'miniHint', 'miniBar', 'miniSkip', 'miniCount', 'miniPrompt', 'miniCam', 'speedo', 'speedNum', 'choice', 'chHug', 'chKiss', 'chBoth', 'fade', 'ribbon', 'rotate', 'rotateOk', 'herName', 'reasonCount', 'introNote', 'introText', 'intro', 'btnIntroGo'].forEach((id) => { this.e[id] = $(id); });
    this._toastT = 0; this._bannerT = 0; this._cardQueue = []; this._cardIdx = 0; this._cardOnClose = null; this.cardOpen = false;
    this.menuOpen = false; this.letterOpen = false; this._promptCb = null;
    this.e.cardNext.addEventListener('click', () => this.nextCard());
    this.e.prompt.addEventListener('pointerdown', (ev) => { ev.preventDefault(); this._promptCb && this._promptCb(); });
    this._rotateInit();
  }

  // ---------- boot ----------
  setLoading(msg, p) { if (msg) this.e.loadMsg.textContent = msg; if (p != null) this.e.loadBar.style.width = Math.round(p * 100) + '%'; }
  hideLoading() { this.e.loading.classList.add('hidden'); }
  showError(msg) {
    let box = $('errBox');
    if (!box) { box = document.createElement('pre'); box.id = 'errBox'; box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;max-height:40vh;overflow:auto;z-index:999;background:rgba(120,10,30,.92);color:#fff;font:12px/1.4 ui-monospace,Menlo,monospace;padding:10px;border-radius:10px;white-space:pre-wrap;user-select:text;-webkit-user-select:text;touch-action:pan-y'; box.addEventListener('dblclick', () => box.remove()); document.body.appendChild(box); }
    box.textContent += msg + '\n';
  }

  showStart({ name, hasSave, count, total, ribbon, intro, onStart, onContinue }) {
    this.e.herName.textContent = name; this.e.reasonCount.textContent = total;
    this._intro = (intro || '').trim();
    this.e.start.classList.remove('hidden');
    this.e.ribbon.textContent = ribbon || ''; this.e.ribbon.classList.toggle('hidden', !ribbon);
    this.e.btnContinue.classList.toggle('hidden', !hasSave);
    this.e.btnStart.classList.toggle('hidden', hasSave); this.e.btnStart.textContent = 'Start walking';
    if (hasSave) this.e.btnContinue.textContent = `Continue · ${count}/${total}`;
    this.e.btnStart.onclick = () => { this.e.start.classList.add('hidden'); onStart(); };
    this.e.btnContinue.onclick = () => { this.e.start.classList.add('hidden'); onContinue(); };
    const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const touch = matchMedia('(pointer: coarse)').matches;
    this.e.installHint.textContent = standalone ? '' : (ios ? 'On iPhone: tap Share → “Add to Home Screen” so Pengu remembers exactly where you stopped.' : (touch ? 'Tip: browser menu → “Add to Home screen” so Pengu remembers where you stopped.' : 'Your progress saves automatically on this device.'));
  }

  // the note, on its own screen after "Start walking"
  showIntro(onGo) {
    const text = this._intro || '', box = this.e.introText; box.innerHTML = '';
    if (!text) { onGo(); return; }
    text.split(/(\b\d{2,3}\b)/).forEach((part) => { // the big numbers (112) get a pink scribble underline
      if (!part) return; if (/^\d{2,3}$/.test(part)) { const b = document.createElement('b'); b.className = 'num'; b.textContent = part; box.appendChild(b); } else box.appendChild(document.createTextNode(part));
    });
    this.e.intro.classList.remove('hidden');
    this.e.btnIntroGo.onclick = () => { this.e.intro.classList.add('hidden'); onGo(); };
  }

  // ---------- HUD ----------
  showHud(on) { this.e.hud.classList.toggle('hidden', !on); }
  setCount(n, total, bump) {
    this.e.countNum.textContent = n; this.e.countTotal.textContent = total;
    if (bump) { this.e.counter.classList.remove('bump'); void this.e.counter.offsetWidth; this.e.counter.classList.add('bump'); }
  }
  banner(month, name) {
    this.e.zoneMonth.textContent = month; this.e.zoneName.textContent = name;
    this.e.zoneBanner.classList.add('show'); clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => this.e.zoneBanner.classList.remove('show'), 3600);
  }
  setCompass(visible, angle, dist) {
    this.e.compass.classList.toggle('hidden', !visible);
    if (!visible) return;
    this.e.compassArrow.style.transform = `rotate(${angle}rad)`; this.e.compassDist.textContent = dist < 4 ? 'right here' : Math.round(dist) + ' m';
  }
  prompt(text, cb) {
    if (!text) { this.e.prompt.classList.add('hidden'); this._promptCb = null; return; }
    this.e.prompt.textContent = text; this.e.prompt.classList.remove('hidden'); this._promptCb = cb || null;
  }
  toast(msg, ms = 3200) {
    this.e.toast.textContent = msg; this.e.toast.classList.remove('hidden'); clearTimeout(this._toastT);
    this._toastT = setTimeout(() => this.e.toast.classList.add('hidden'), ms);
  }
  setMusicIcon(muted) { this.e.btnMusic.classList.toggle('off', muted); this.e.mMusic.textContent = 'Music: ' + (muted ? 'off' : 'on'); }
  fade(on) { this.e.fade.classList.toggle('on', on); return new Promise((r) => setTimeout(r, 580)); }

  // ---------- card ----------
  // cards: [{n,text,photo,w,h,c}]; onClose runs after the last one is dismissed
  showCards(cards, { onClose, seqLabel, lastLabel } = {}) {
    this._cardQueue = cards; this._cardIdx = 0; this._cardOnClose = onClose || null; this._seqLabel = seqLabel || ''; this._lastLabel = lastLabel || 'Keep walking ♥';
    this.cardOpen = true; this.e.cardModal.classList.remove('hidden'); this._renderCard(true);
  }
  _renderCard(first) {
    const c = this._cardQueue[this._cardIdx], total = this._cardQueue.length, last = this._cardIdx === total - 1;
    const img = this.e.cardImg;
    this.e.cardNum.textContent = `Reason #${c.n}`;
    this.e.cardSeq.textContent = total > 1 ? `${this._seqLabel}${this._cardIdx + 1} of ${total}` : '';
    this.e.cardNext.textContent = last ? this._lastLabel : 'Next ♥';
    // text, revealed word by word
    const t = (c.text || '').trim(), words = t.split(/(\s+)/);
    this.e.cardText.className = t.length > 260 ? 'xlong' : (t.length > 130 ? 'long' : '');
    this.e.cardText.innerHTML = '';
    let wi = 0; const step = Math.min(70, 1500 / Math.max(1, words.filter((w) => w.trim()).length));
    words.forEach((w) => { if (!w.trim()) { this.e.cardText.appendChild(document.createTextNode(w)); return; } const s = document.createElement('span'); s.className = 'w'; s.textContent = w; s.style.animationDelay = (250 + wi++ * step) + 'ms'; this.e.cardText.appendChild(s); });
    // every card has its own hand-made animated scene; a real photo (optional) fades in on top if there is one
    renderScene(this.e.cardArt, c, { lite: !!this.lite });
    img.classList.remove('ok'); img.removeAttribute('src');
    if (c.photo) { img.onload = () => img.classList.add('ok'); img.onerror = () => img.classList.remove('ok'); img.src = c.photo; }
    // restart polaroid animation
    const p = this.e.polaroid; p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
    p.style.transform = `rotate(${(((c.n * 37) % 7) - 3) * 0.55}deg)`;
    this._hearts(first ? 16 : 9);
    this.e.cardNext.focus({ preventScroll: true });
  }
  _hearts(n) {
    const box = this.e.cardHearts; box.innerHTML = '';
    const set = ['♥', '♥', '♥', '✦', '♡'], cols = ['#ff7eb6', '#ff5fa8', '#ffd54a', '#ffb6d6', '#fff'];
    for (let i = 0; i < n; i++) {
      const h = document.createElement('i'); h.textContent = set[i % set.length]; h.style.left = Math.random() * 100 + '%';
      h.style.fontSize = 14 + Math.random() * 26 + 'px'; h.style.color = cols[i % cols.length]; h.style.animationDuration = 2.6 + Math.random() * 2.4 + 's'; h.style.animationDelay = Math.random() * 0.9 + 's';
      box.appendChild(h);
    }
  }
  nextCard(cancelled = false) {
    if (!this.cardOpen) return;
    if (this._cardIdx < this._cardQueue.length - 1) { this._cardIdx++; this._renderCard(false); return; }
    this.cardOpen = false; this.e.cardModal.classList.add('hidden');
    const cb = this._cardOnClose; this._cardOnClose = null; cb && cb(cancelled);
  }

  // ---------- constellation chrome ----------
  setStarsCount(n, total) { this.e.starsCount.textContent = n; this.e.starsTotal.textContent = total; const done = total > 0 && n >= total; this.e.starsProg.classList.toggle('hidden', done); this.e.starsDone.classList.toggle('hidden', !done); }

  // ---------- mini-game HUD ----------
  mini(title, hint, onSkip) {
    this.e.miniHud.classList.remove('hidden'); this.e.miniTitle.textContent = title; this.e.miniHint.textContent = hint;
    this.e.miniBar.firstElementChild.style.width = '0%'; this.e.miniSkip.onclick = onSkip;
  }
  miniProgress(p) { this.e.miniBar.firstElementChild.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'; }
  miniHint(t) { this.e.miniHint.textContent = t; }
  miniPrompt(text, cb) { const p = this.e.miniPrompt; if (!text) { p.classList.add('hidden'); p.onclick = null; return; } p.textContent = text; p.classList.remove('hidden'); p.onclick = cb || null; }
  miniCount(text) { const c = this.e.miniCount; c.textContent = text || ''; c.classList.remove('pop'); if (text) { void c.offsetWidth; c.classList.add('pop'); } }
  miniCam(cb) { const b = this.e.miniCam; if (!cb) { b.classList.add('hidden'); b.onclick = null; return; } b.classList.remove('hidden'); b.onclick = cb; }
  showChoice(cb) { // hug / kissie pissie / both
    this.e.choice.classList.remove('hidden');
    const pick = (k) => () => { if (this.e.choice.classList.contains('hidden')) return; this.e.choice.classList.add('hidden'); cb(k); };
    this.e.chHug.onclick = pick('hug'); this.e.chKiss.onclick = pick('kiss'); this.e.chBoth.onclick = pick('both');
  }
  speedo(mph) { if (mph == null) { this.e.speedo.classList.add('hidden'); return; } this.e.speedo.classList.remove('hidden'); this.e.speedNum.textContent = Math.round(mph); }
  hideMini() { this.e.miniHud.classList.add('hidden'); this.miniCam(null); this.miniPrompt(null); this.miniCount(''); this.speedo(null); }

  // ---------- menu ----------
  openMenu(h) {
    this.menuOpen = true; this.e.menu.classList.remove('hidden'); this.e.codeBox.classList.add('hidden');
    this.e.mQuality.textContent = 'Graphics: ' + h.quality(); this.setMusicIcon(h.muted());
    this.e.saveNote.textContent = h.persistent() ? 'Progress saves automatically on this device.' : 'This browser is not letting me save (private mode?). Use “Save code” to keep your place.';
    this.e.mResume.onclick = () => h.resume();
    this.e.mStars.onclick = () => h.stars();
    this.e.mMusic.onclick = () => h.toggleMusic();
    this.e.mQuality.onclick = () => { this.e.mQuality.textContent = 'Graphics: ' + h.cycleQuality(); };
    this.e.mSaveCode.onclick = () => {
      this.e.codeBox.classList.remove('hidden'); this.e.codeText.value = h.getCode(); this.e.codeText.readOnly = true; this.e.codeMsg.textContent = '';
      this.e.codeHelp.textContent = 'Copy this code. If you ever switch phone or browser, paste it under “Load code” to continue.';
      this.e.codeAction.textContent = 'Copy';
      this.e.codeAction.onclick = async () => { try { await navigator.clipboard.writeText(this.e.codeText.value); this.e.codeMsg.textContent = 'Copied ♥'; } catch (e) { this.e.codeText.select(); this.e.codeMsg.textContent = 'Select and copy the code above.'; } };
    };
    this.e.mLoadCode.onclick = () => {
      this.e.codeBox.classList.remove('hidden'); this.e.codeText.value = ''; this.e.codeText.readOnly = false; this.e.codeMsg.textContent = '';
      this.e.codeHelp.textContent = 'Paste a save code from another device:'; this.e.codeAction.textContent = 'Load';
      this.e.codeAction.onclick = () => { const r = h.loadCode(this.e.codeText.value); this.e.codeMsg.textContent = r.ok ? (r.added > 0 ? `Loaded ♥ ${r.added} more reasons added (${r.count} of ${r.total}). Reloading…` : `Nothing new in that code, you already have all of those ♥ (${r.count} of ${r.total}).`) : r.error; };
    };
    this.e.codeCancel.onclick = () => this.e.codeBox.classList.add('hidden');
    let armed = 0;
    this.e.mReset.textContent = 'Start over';
    this.e.mReset.onclick = () => {
      if (!armed) { armed = 1; this.e.mReset.textContent = 'Tap again to erase everything'; setTimeout(() => { armed = 0; this.e.mReset.textContent = 'Start over'; }, 4000); return; }
      h.reset();
    };
  }
  closeMenu() { this.menuOpen = false; this.e.menu.classList.add('hidden'); }

  // ---------- ending letter ----------
  showLetter({ title, body, photo, onClose }) {
    this.letterOpen = true; const e = this.e;
    e.ending.classList.remove('hidden'); e.letterTitle.textContent = title; e.letterBody.innerHTML = '';
    e.letterPhoto.classList.toggle('hidden', !photo); e.letterPhoto.innerHTML = photo ? `<img src="${photo}" alt="">` : '';
    e.letterClose.classList.add('hidden');
    const parts = body.split(/(\s+)/); let wi = 0;
    parts.forEach((w) => { if (!w.trim()) { e.letterBody.appendChild(document.createTextNode(w)); return; } const s = document.createElement('span'); s.className = 'w'; s.textContent = w; s.style.animationDelay = (600 + wi++ * 90) + 'ms'; e.letterBody.appendChild(s); });
    setTimeout(() => e.letterClose.classList.remove('hidden'), 1000 + wi * 90);
    e.letterClose.onclick = () => { this.letterOpen = false; e.ending.classList.add('hidden'); onClose && onClose(); };
  }

  // ---------- portrait hint ----------
  _rotateInit() {
    let dismissed = false;
    const check = () => {
      const touch = matchMedia('(pointer: coarse)').matches, portrait = innerHeight > innerWidth * 1.1;
      this.e.rotate.classList.toggle('hidden', !(touch && portrait && !dismissed));
    };
    this.e.rotateOk.onclick = () => { dismissed = true; check(); };
    addEventListener('resize', check); addEventListener('orientationchange', check); check();
  }
}
