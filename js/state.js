// Save system.
//  * Progress is keyed by a stable ID of each reason's TEXT (not its number), so re-ordering or adding reasons
//    can never light up the wrong cards.
//  * One JSON blob in localStorage (per browser + per website address, so testing on localhost never touches the
//    real game on github.io, and her phone never touches yours).
//  * A portable "save code": version + content signature + progress bits + CRC-32, base32. A typo, a truncated code,
//    or a code made for a different set of reasons is rejected. Importing MERGES (never removes progress).
import { CONFIG, GATES } from './config.js';

const VERSION = 2;
const STAGES = ['new', 'playing', 'ending', 'done'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // base32 without the look-alikes 0 O 1 I
const PREFIX = 'PENGU2';
export const SAVE_KEY = CONFIG.saveKey; // 'pengu-save-v2'

// ---------------------------------------------------------------- hashing / ids
export const normText = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9ऀ-ॿ]+/g, ' ').trim();
export function fnv32(str, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const hex8 = (n) => (n >>> 0).toString(16).padStart(8, '0');

// stable ids for a list of cards ({text}), unique even if two reasons are word-for-word identical
export function makeCardIds(cards) {
  const seen = new Map(), used = new Set();
  return cards.map((c) => {
    const base = normText(c.text), dup = (seen.get(base) || 0) + 1; seen.set(base, dup);
    let salt = dup > 1 ? '#' + dup : '', id = hex8(fnv32(base + salt));
    for (let k = 1; used.has(id); k++) id = hex8(fnv32(base + salt + '~' + k)); // astronomically unlikely, but never ambiguous
    used.add(id); return id;
  });
}

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return (c ^ 0xffffffff) >>> 0;
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const rd32 = (b, o) => (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);

function b32encode(bytes) {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; value &= (1 << bits) - 1; } }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}
// returns null unless the text decodes to exactly `nBytes` bytes with all padding bits zero (one valid spelling per code)
function b32decode(str, nBytes) {
  if (str.length !== Math.ceil((nBytes * 8) / 5)) return null;
  let bits = 0, value = 0; const out = [];
  for (const ch of str) {
    const v = ALPHABET.indexOf(ch); if (v < 0) return null;
    value = (value << 5) | v; bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; value &= (1 << bits) - 1; }
  }
  if (out.length !== nBytes || value !== 0) return null;
  return out;
}

// ---------------------------------------------------------------- the store
export function defaultSave() {
  return {
    v: VERSION, created: Date.now(), updated: Date.now(),
    stage: 'new',
    read: [],            // ids of the reasons read (= the lit stars)
    lastId: null,
    pos: null,           // {x, z, n}  (n = number of reasons when saved; ignored if the game changed size)
    gates: {},           // gateId -> 'done' | 'skipped'
    stars: { seen: false },
    endingSeen: false,
    settings: { muted: false, quality: 'auto' },
  };
}

export class SaveStore {
  constructor(ids, storage) {
    this.ids = ids.slice(); this.N = ids.length;
    this.numOf = new Map(this.ids.map((id, i) => [id, i + 1]));
    this.sorted = [...this.ids].sort();
    this.sig = fnv32(this.sorted.join('|') + '#' + GATES.map((g) => g.id).join(',')); // same for any ORDER of the same reasons; changes if one is added/edited/removed
    this.storage = storage === undefined ? (typeof localStorage !== 'undefined' ? localStorage : null) : storage;
    this.persistent = !!this.storage;
    this.data = defaultSave(); this._set = new Set(); this._timer = null;
    this.load();
  }

  load() {
    let raw = null;
    try { raw = this.storage && this.storage.getItem(SAVE_KEY); } catch (e) { this.persistent = false; }
    if (raw) {
      try {
        const d = JSON.parse(raw), base = defaultSave();
        if (d && d.v === VERSION) {
          this.data = { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) }, stars: { ...base.stars, ...(d.stars || {}) } };
          this._set = new Set((d.read || []).filter((id) => this.numOf.has(id))); // progress on reasons that no longer exist is dropped
          const g = {}; for (const x of GATES) if (d.gates && d.gates[x.id]) g[x.id] = d.gates[x.id]; this.data.gates = g;
          if (!this.data.pos || this.data.pos.n !== this.N) this.data.pos = null;
          if (!this.numOf.has(this.data.lastId)) this.data.lastId = null;
        }
      } catch (e) { /* corrupted: start fresh */ }
    }
    if (!STAGES.includes(this.data.stage)) this.data.stage = 'new';
    if (this._set.size === 0 && !Object.keys(this.data.gates).length) this.data.stage = 'new';
  }

  save() {
    this.data.updated = Date.now();
    this.data.read = this.ids.filter((id) => this._set.has(id)); // in current reading order
    this.data.sig = this.sig; this.data.N = this.N;
    if (!this.storage) return false;
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(this.data)); return true; } catch (e) { this.persistent = false; return false; }
  }
  saveSoon() { clearTimeout(this._timer); this._timer = setTimeout(() => this.save(), 400); }

  // ---- progress (public API still speaks in card NUMBERS; ids are internal)
  get count() { return this._set.size; }
  get complete() { return this.N > 0 && this._set.size >= this.N; }
  get progress() { return this.N ? this._set.size / this.N : 0; }
  get lastCard() { return this.numOf.get(this.data.lastId) || 0; }
  isRead(n) { return n >= 1 && n <= this.N && this._set.has(this.ids[n - 1]); }
  readList() { const out = []; for (let n = 1; n <= this.N; n++) if (this._set.has(this.ids[n - 1])) out.push(n); return out; }
  markRead(n) {
    if (n < 1 || n > this.N) return false; const id = this.ids[n - 1]; if (this._set.has(id)) return false;
    this._set.add(id); this.data.lastId = id; if (this.data.stage === 'new') this.data.stage = 'playing'; this.save(); return true;
  }
  debugRead(k) { for (let n = 1; n <= Math.min(k, this.N); n++) this._set.add(this.ids[n - 1]); } // test shortcut (caller must use storage = null)

  setStage(s) { this.data.stage = s; this.save(); }
  getPos() { const p = this.data.pos; return p && p.n === this.N && Number.isFinite(p.x) && Number.isFinite(p.z) ? p : null; }
  setPos(x, z) { this.data.pos = { x: +x.toFixed(2), z: +z.toFixed(2), n: this.N }; this.saveSoon(); }
  gateState(id) { return this.data.gates[id] || null; }
  gateDone(id) { return !!this.data.gates[id]; }
  setGate(id, state) { this.data.gates[id] = state; this.save(); }
  setSetting(k, v) { this.data.settings[k] = v; this.save(); }
  markStarsSeen() { if (!this.data.stars.seen) { this.data.stars.seen = true; this.save(); } }

  reset() {
    this.data = defaultSave(); this._set = new Set();
    try { this.storage && this.storage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  }

  // ---- portable code: [ver][sig:4][N:2][stage][gates][progress bits][crc32:4] -> base32 in groups of 6
  _payloadBytes() { return 1 + 4 + 2 + 1 + 1 + Math.ceil(this.N / 8) + 4; }

  exportCode() {
    const N = this.N, bits = new Array(Math.ceil(N / 8)).fill(0);
    this.sorted.forEach((id, i) => { if (this._set.has(id)) bits[i >> 3] |= 1 << (i & 7); }); // canonical order = sorted ids
    let mask = 0; GATES.forEach((g, i) => { if (this.data.gates[g.id]) mask |= 1 << i; });
    const bytes = [VERSION, ...u32(this.sig), (N >> 8) & 255, N & 255, Math.max(0, STAGES.indexOf(this.data.stage)), mask, ...bits];
    bytes.push(...u32(crc32(bytes)));
    return PREFIX + '-' + b32encode(bytes).match(/.{1,6}/g).join('-');
  }

  importCode(code) {
    const fail = (error) => ({ ok: false, error });
    const raw = String(code || '').toUpperCase().replace(/\s+/g, '');
    if (/^PENGU-/.test(raw)) return fail('That is an old-style code from an earlier version of the game, so it cannot be used.');
    if (!raw.startsWith(PREFIX)) return fail('That does not look like a Pengu save code. It should start with PENGU2-.');
    const body = raw.slice(PREFIX.length).replace(/-/g, '');
    if (!body.length || [...body].some((ch) => ALPHABET.indexOf(ch) < 0)) return fail('That code has characters that cannot be in a save code. Try copying it again.');
    const need = this._payloadBytes(), wantLen = Math.ceil((need * 8) / 5);
    if (body.length !== wantLen) {
      const head = b32decode(body.slice(0, Math.ceil((7 * 8) / 5)), 7); // is it at least from this game, with a different number of reasons?
      return fail(body.length < wantLen ? 'That code is incomplete. Try copying the whole thing.' : (head ? 'That code was made for a game with a different number of reasons.' : 'That code is too long.'));
    }
    const bytes = b32decode(body, need);
    if (!bytes) return fail('That code does not check out. Try copying it again.');
    if (crc32(bytes.slice(0, need - 4)) !== rd32(bytes, need - 4)) return fail('That code does not check out. Try copying it again.');
    if (bytes[0] !== VERSION) return fail('That code is from a different version of the game.');
    if (((bytes[5] << 8) | bytes[6]) !== this.N || rd32(bytes, 1) !== this.sig) return fail('That code was made when the reasons were different (one was added or changed), so it cannot be loaded safely.');
    const before = this._set.size;
    this.sorted.forEach((id, i) => { if (bytes[9 + (i >> 3)] & (1 << (i & 7))) this._set.add(id); }); // merge: never removes anything
    GATES.forEach((g, i) => { if ((bytes[8] & (1 << i)) && !this.data.gates[g.id]) this.data.gates[g.id] = 'done'; });
    const stageIdx = Math.max(STAGES.indexOf(this.data.stage), Math.min(bytes[7], STAGES.length - 1), this.complete ? 2 : (this._set.size ? 1 : 0));
    this.data.stage = STAGES[stageIdx]; this.save();
    return { ok: true, added: this._set.size - before, count: this._set.size, total: this.N };
  }
}
