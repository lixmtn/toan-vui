'use strict';
/* Toán Vui — tách số, cộng, trừ trong phạm vi 10 cho bé 2.5–5 tuổi.
   Đi theo Thật → Hình → Số: đồ vật trước, chấm tròn sau, ký hiệu cuối cùng.
   Vanilla JS, offline, giọng đọc = file thu sẵn (audio/vi), dự phòng speechSynthesis của iPad. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const fx = $('#fx');
const rnd = n => Math.floor(Math.random() * n);
const rint = (a, b) => a + rnd(b - a + 1);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

/* ---------------- state ---------------- */
const KEY = 'toan-vui-v1';
const SET = 5; // 5 lượt = 1 bông hoa
const newKid = (name, age, av) => ({ name, age, av, lv: {}, plays: {}, stars: 0, garden: [] });
const DEFAULT = { kids: { minh: newKid('Minh', '2.5 tuổi', '🦖'), pony: newKid('Pony', '4 tuổi', '🦄') }, kid: null, rate: 1, voice: '' };
let S;
try { S = Object.assign(structuredClone(DEFAULT), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = structuredClone(DEFAULT); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const kid = () => S.kids[S.kid];
const small = () => S.kid === 'minh';

/* ---------------- timers ---------------- */
let timers = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

/* ---------------- voice (tiếng Việt) ---------------- */
let viVoice = null, viVoices = [];
const voiceScore = v => (/premium/i.test(v.voiceURI + v.name) ? 100 : /enhanced|natural|neural/i.test(v.voiceURI + v.name) ? 60 : 0)
  + (/Linh/i.test(v.name) ? 5 : 0);
function loadVoice() {
  viVoices = speechSynthesis.getVoices().filter(v => /^vi/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a));
  viVoice = viVoices.find(v => v.voiceURI === S.voice) || viVoices[0] || null;
}
if ('speechSynthesis' in window) { loadVoice(); speechSynthesis.onvoiceschanged = loadVoice; }

/* giọng thu sẵn (Gemini TTS, tools/gen_voice.py): mỗi câu = audio/vi/<hash>.mp3.
   Có đủ file cho mọi câu thì phát bằng Web Audio, thiếu câu nào thì dùng giọng iPad. */
const splitSentences = t => t.replace(/([.!?])\s+/g, '$1\n').split('\n').map(s => s.trim()).filter(Boolean); // không dùng lookbehind: Safari cũ lỗi cú pháp
const vkey = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
let clipIndex = {}, clipBufs = new Map(), playing = [], sayId = 0;
fetch('audio/vi/index.json').then(r => r.ok ? r.json() : {}).then(j => { clipIndex = j; }).catch(() => {});
function audioCtx() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {} return actx; }
['pointerdown', 'touchend'].forEach(ev => document.addEventListener(ev, audioCtx, { passive: true }));
function clip(h) {
  if (!clipBufs.has(h)) clipBufs.set(h, fetch(`audio/vi/${h}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
    .then(b => new Promise((ok, no) => audioCtx().decodeAudioData(b, ok, no))).catch(e => { clipBufs.delete(h); throw e; }));
  return clipBufs.get(h);
}
function stopSay() {
  sayId++; playing.forEach(s => { try { s.stop(); } catch {} }); playing = [];
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
function say(text, rate) {
  if (!text) return;
  stopSay();
  const hs = splitSentences(text).map(s => fnv(vkey(s)));
  if (audioCtx() && hs.every(h => clipIndex[h])) {
    const id = sayId;
    Promise.all(hs.map(clip)).then(bufs => {
      if (id !== sayId) return;
      const pr = S.rate * (!rate && small() ? 0.94 : 1);
      let t = actx.currentTime + 0.02;
      bufs.forEach(b => {
        const s = actx.createBufferSource(); s.buffer = b; s.playbackRate.value = pr; s.connect(actx.destination);
        s.start(t); t += b.duration / pr + 0.12; playing.push(s);
      });
    }).catch(() => { if (id === sayId) ttsSay(text, rate); });
    return;
  }
  ttsSay(text, rate);
}
function ttsSay(text, rate) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (viVoice) u.voice = viVoice;
  u.lang = 'vi-VN';
  u.rate = (rate || (small() ? 0.88 : 0.95)) * S.rate;
  u.pitch = 1.15;
  speechSynthesis.speak(u);
}
const NUMW = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
const W = n => NUMW[n] ?? String(n);
const PRAISE = ['Đúng rồi!', 'Giỏi quá!', 'Chính xác!', 'Hay quá!', 'Tuyệt vời!'];

/* ---------------- sound fx ---------------- */
let actx;
function tone(freqs, dur = 0.12, type = 'sine', vol = 0.18) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    freqs.forEach(f => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur * 1.8);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur * 2);
      t += dur;
    });
  } catch {}
}
const sfx = {
  good: () => tone([660, 880, 1175], 0.09),
  pop: () => tone([520 + rnd(200)], 0.05, 'triangle', 0.12),
  tick: n => tone([392 * Math.pow(2, (n % 12) / 12)], 0.07, 'triangle', 0.13),
  oops: () => tone([300, 240], 0.1, 'sine', 0.1),
  whoosh: () => tone([300, 420, 560], 0.05, 'sine', 0.08),
  chomp: () => tone([180, 140], 0.06, 'square', 0.06),
  win: () => tone([523, 659, 784, 1047, 1319], 0.1, 'triangle', 0.16),
};

function confetti(n = 40) {
  const cols = ['#ff7a6b', '#4fa3ff', '#3fcf9e', '#ffc63d', '#9a7bff', '#ff8fc0'];
  for (let i = 0; i < n; i++) {
    const p = el('i', 'conf');
    p.style.left = (Math.random() * 100) + 'vw';
    p.style.background = pick(cols);
    p.style.animationDuration = (1.4 + Math.random() * 1.4) + 's';
    p.style.animationDelay = (Math.random() * 0.3) + 's';
    fx.appendChild(p);
    setTimeout(() => p.remove(), 3200);
  }
}
function toast(html) {
  const t = el('div', 'toast', html); fx.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

/* ---------------- graphics ---------------- */
function bongSVG() {
  return `<svg class="bong-svg" viewBox="0 0 120 122">
    <defs><radialGradient id="bongG" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff27a"/><stop offset=".6" stop-color="#ffd23f"/><stop offset="1" stop-color="#f5b30f"/></radialGradient></defs>
    <ellipse cx="60" cy="114" rx="30" ry="5" fill="#0002"/>
    <g stroke="#f39a2b" stroke-width="4" stroke-linecap="round"><path d="M48 102 l-6 9 M48 102 v10 M48 102 l6 9"/><path d="M72 102 l-6 9 M72 102 v10 M72 102 l6 9"/></g>
    <path d="M56 22 q-7 -12 4 -15 q-1 8 4 10 q5 -10 13 -5 q-9 3 -9 12" fill="#ffc61f"/>
    <g class="wing wl"><ellipse cx="21" cy="70" rx="10" ry="17" fill="#ffc61f" transform="rotate(25 21 70)"/></g>
    <g class="wing wr"><ellipse cx="99" cy="70" rx="10" ry="17" fill="#ffc61f" transform="rotate(-25 99 70)"/></g>
    <circle cx="60" cy="64" r="42" fill="url(#bongG)"/>
    <ellipse cx="60" cy="82" rx="25" ry="18" fill="#fff3b8"/>
    <g class="eyes-o"><ellipse cx="46" cy="56" rx="5.5" ry="7" fill="#2a1f3d"/><ellipse cx="74" cy="56" rx="5.5" ry="7" fill="#2a1f3d"/>
      <circle cx="48" cy="53" r="2" fill="#fff"/><circle cx="76" cy="53" r="2" fill="#fff"/></g>
    <g class="eyes-h" fill="none" stroke="#2a1f3d" stroke-width="4" stroke-linecap="round"><path d="M40 58 q6 -9 12 0"/><path d="M68 58 q6 -9 12 0"/></g>
    <circle cx="35" cy="68" r="6" fill="#ff9db0" opacity=".7"/><circle cx="85" cy="68" r="6" fill="#ff9db0" opacity=".7"/>
    <path d="M53 65 L67 65 L60 74 Z" fill="#ff9f2e"/>
  </svg>`;
}
function monsterSVG() {
  return `<svg viewBox="0 0 140 150">
    <ellipse cx="70" cy="142" rx="44" ry="6" fill="#0002"/>
    <path d="M38 34 L30 8 L52 28Z M102 34 L110 8 L88 28Z" fill="#ffc63d"/>
    <path d="M18 136 Q6 40 70 26 Q134 40 122 136 Q96 128 70 136 Q44 128 18 136Z" fill="#9a7bff"/>
    <ellipse cx="70" cy="104" rx="30" ry="22" fill="#b9a6ff"/>
    <circle cx="70" cy="56" r="20" fill="#fff"/><circle class="pupil" cx="72" cy="58" r="9" fill="#2a1f3d"/><circle cx="75" cy="54" r="3" fill="#fff"/>
    <g class="mouth"><path d="M44 82 Q70 112 96 82 Z" fill="#4a2477"/><path d="M52 83 l5 7 l5 -7 M78 83 l5 7 l5 -7" fill="#fff"/></g>
    <circle cx="36" cy="78" r="6" fill="#ff9db0" opacity=".6"/><circle cx="104" cy="78" r="6" fill="#ff9db0" opacity=".6"/>
  </svg>`;
}
function cupSVG() {
  return `<svg viewBox="0 0 200 120" preserveAspectRatio="none">
    <path d="M8 112 C8 36 42 10 100 10 C158 10 192 36 192 112 Z" fill="#3fcf9e"/>
    <path d="M30 90 C30 50 50 30 80 24" stroke="#fff8" stroke-width="9" fill="none" stroke-linecap="round"/>
    <g fill="#ffffff40"><circle cx="70" cy="70" r="9"/><circle cx="120" cy="50" r="8"/><circle cx="150" cy="86" r="10"/><circle cx="100" cy="92" r="7"/></g>
    <rect x="0" y="104" width="200" height="16" rx="8" fill="#25a77b"/>
  </svg>`;
}
const cloudSVG = () => `<svg viewBox="0 0 200 120"><g fill="#fff"><circle cx="60" cy="70" r="36"/><circle cx="105" cy="52" r="44"/><circle cx="148" cy="72" r="32"/><rect x="40" y="70" width="130" height="38" rx="19"/></g><g fill="#2a1f3d"><circle cx="88" cy="74" r="4"/><circle cx="120" cy="74" r="4"/></g><path d="M96 86 q8 7 16 0" stroke="#2a1f3d" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;

const ART = {
  look: `<svg viewBox="0 0 120 90"><rect x="28" y="8" width="64" height="64" rx="16" fill="#fff" transform="rotate(-8 60 40)"/><g fill="#ff7a6b" transform="rotate(-8 60 40)"><circle cx="44" cy="24" r="7"/><circle cx="76" cy="24" r="7"/><circle cx="60" cy="40" r="7"/><circle cx="44" cy="56" r="7"/><circle cx="76" cy="56" r="7"/></g></svg>`,
  split: `<svg viewBox="0 0 120 90"><ellipse cx="32" cy="60" rx="27" ry="13" fill="#fff"/><ellipse cx="32" cy="58" rx="20" ry="8" fill="#ffe1dc"/><ellipse cx="88" cy="60" rx="27" ry="13" fill="#fff"/><ellipse cx="88" cy="58" rx="20" ry="8" fill="#dcebff"/><g fill="#ff7a6b"><circle cx="24" cy="48" r="7"/><circle cx="40" cy="48" r="7"/></g><g fill="#4fa3ff"><circle cx="78" cy="48" r="7"/><circle cx="92" cy="48" r="7"/><circle cx="85" cy="36" r="7"/></g><text x="60" y="24" font-size="22" font-weight="900" fill="#fff" text-anchor="middle">5</text></svg>`,
  cup: `<svg viewBox="0 0 120 90"><text x="22" y="72" font-size="26">🍓</text><text x="44" y="72" font-size="26">🍓</text><path d="M66 78 C66 40 76 26 92 26 C108 26 116 40 116 78Z" fill="#fff"/><rect x="62" y="74" width="58" height="8" rx="4" fill="#d9f6ec"/><text x="91" y="62" font-size="24" font-weight="900" fill="#25a77b" text-anchor="middle">?</text></svg>`,
  house: `<svg viewBox="0 0 120 90"><path d="M60 4 L104 34 H16Z" fill="#fff"/><text x="60" y="30" font-size="17" font-weight="900" fill="#7656e0" text-anchor="middle">6</text><rect x="26" y="34" width="68" height="52" rx="6" fill="#fff" opacity=".9"/><rect x="31" y="40" width="27" height="19" rx="5" fill="#ffe1dc"/><rect x="62" y="40" width="27" height="19" rx="5" fill="#dcebff"/><text x="44" y="55" font-size="14" font-weight="900" fill="#e0584a" text-anchor="middle">4</text><text x="75" y="55" font-size="14" font-weight="900" fill="#2f80db" text-anchor="middle">2</text><rect x="31" y="63" width="27" height="19" rx="5" fill="#ffe1dc"/><rect x="62" y="63" width="27" height="19" rx="5" fill="#f1edf9"/><text x="44" y="78" font-size="14" font-weight="900" fill="#e0584a" text-anchor="middle">5</text><text x="75" y="78" font-size="14" font-weight="900" fill="#9a8fb8" text-anchor="middle">?</text></svg>`,
  add: `<svg viewBox="0 0 120 90"><text x="4" y="60" font-size="28">🐠</text><text x="34" y="60" font-size="28">🐠</text><text x="64" y="54" font-size="24" font-weight="900" fill="#fff">+</text><text x="82" y="44" font-size="28" transform="rotate(-12 96 36)">🐠</text></svg>`,
  sub: `<svg viewBox="0 0 120 90"><g transform="translate(62 6) scale(.52)">${monsterSVG().replace(/<\/?svg[^>]*>/g, '')}</g><text x="4" y="70" font-size="24">🍪</text><text x="30" y="70" font-size="24">🍪</text><text x="18" y="46" font-size="24" opacity=".35">🍪</text></svg>`,
  ten: `<svg viewBox="0 0 120 90"><rect x="8" y="18" width="104" height="48" rx="10" fill="#fff"/>${Array.from({ length: 10 }, (_, i) => `<circle cx="${20 + (i % 5) * 20}" cy="${31 + Math.floor(i / 5) * 22}" r="7.5" fill="${i < 7 ? '#ff7a6b' : '#e9e2f5'}"/>`).join('')}</svg>`,
};

/* ---------------- games catalog ---------------- */
// levels: tham số độ khó; range: khoảng cấp cho từng bé; start: cấp bắt đầu
const GAMES = [
  { id: 'look', name: 'Nhìn nhanh', sub: 'Thấy là biết, khỏi đếm', col: 'sun',
    levels: [[1, 3], [2, 4], [2, 5], [3, 6], [4, 8], [5, 10]], range: { minh: [0, 2], pony: [1, 5] }, start: { minh: 0, pony: 2 } },
  { id: 'split', name: 'Chia 2 đĩa', sub: 'Tách số bằng tay', col: 'coral',
    levels: [3, 4, 5, 6, 7, 8, 9, 10], range: { minh: [0, 1], pony: [1, 7] }, start: { minh: 0, pony: 2 } },
  { id: 'cup', name: 'Trốn trong chén', sub: 'Mấy cái đang trốn?', col: 'mint',
    levels: [2, 3, 4, 5, 6, 7, 8, 9, 10], range: { minh: [0, 2], pony: [2, 8] }, start: { minh: 0, pony: 3 } },
  { id: 'house', name: 'Ngôi nhà số', sub: 'Sơ đồ tách số', col: 'grape',
    levels: [3, 4, 5, 6, 7, 8, 9, 10], range: { pony: [0, 7] }, start: { pony: 2 } },
  { id: 'ten', name: 'Khung 10 ô', sub: 'Thêm mấy cho đủ?', col: 'teal',
    levels: [{ c: 5, m: 'fill' }, { c: 5, m: 'guess' }, { c: 10, m: 'fill' }, { c: 10, m: 'guess' }], range: { minh: [0, 1], pony: [1, 3] }, start: { minh: 0, pony: 2 } },
  { id: 'add', name: 'Thêm vào', sub: 'Phép cộng', col: 'blue',
    levels: [3, 4, 5, 6, 7, 8, 10], range: { minh: [0, 2], pony: [1, 6] }, start: { minh: 0, pony: 2 } },
  { id: 'sub', name: 'Bớt đi', sub: 'Phép trừ', col: 'pink',
    levels: [3, 4, 5, 6, 7, 8, 10], range: { minh: [0, 1], pony: [1, 6] }, start: { minh: 0, pony: 2 } },
];
const GBY = Object.fromEntries(GAMES.map(g => [g.id, g]));
const gamesFor = k => GAMES.filter(g => g.range[k]);
function lvState(g, k = S.kid) {
  const K = S.kids[k];
  const [lo, hi] = g.range[k];
  const st = K.lv[g.id] || (K.lv[g.id] = { lv: g.start[k], s: 0 });
  st.lv = Math.max(lo, Math.min(hi, st.lv));
  return st;
}
const lvLabel = (g, k = S.kid) => { const [lo, hi] = g.range[k]; return { n: lvState(g, k).lv - lo + 1, of: hi - lo + 1 }; };

const ITEMS = [
  { e: '🍓', n: 'quả dâu' }, { e: '🍪', n: 'cái bánh' }, { e: '🍬', n: 'viên kẹo' }, { e: '🍊', n: 'quả cam' },
  { e: '🐞', n: 'con bọ rùa' }, { e: '⭐', n: 'ngôi sao' }, { e: '🧁', n: 'cái bánh kem' }, { e: '🍎', n: 'quả táo' },
];
const FOODS = [{ e: '🍪', n: 'cái bánh' }, { e: '🍓', n: 'quả dâu' }, { e: '🍩', n: 'cái bánh vòng' }, { e: '🍭', n: 'cây kẹo' }, { e: '🍌', n: 'quả chuối' }];
const SCENES = [
  { e: '🐦', n: 'con chim', v: 'bay tới', bg: 'sky' }, { e: '🐠', n: 'con cá', v: 'bơi tới', bg: 'pond' },
  { e: '🦆', n: 'con vịt', v: 'bơi tới', bg: 'pond' }, { e: '🐝', n: 'con ong', v: 'bay tới', bg: 'meadow' },
  { e: '🐰', n: 'chú thỏ', v: 'nhảy tới', bg: 'meadow' }, { e: '🐌', n: 'con ốc sên', v: 'bò tới', bg: 'meadow' },
];
const FLOWERS = ['🌷', '🌻', '🌼', '🌸', '🌺', '🪻', '🌹', '🍄', '🌵', '🌳', '🦋', '🐞', '🐝', '🐌', '🍓', '🐛', '🌴', '🐿️', '🦔', '🐸'];
const DICE = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/* ---------------- tokens & helpers ---------------- */
function tokEl(kind, c = 'a') {
  const t = el('span', 'tok in');
  if (kind === 'dot') t.classList.add('dot', 'c-' + c); else { t.classList.add('emo'); t.textContent = kind; }
  t.addEventListener('animationend', () => t.classList.remove('in', 'fly'), { once: true });
  return t;
}
function addToks(parent, n, kind, c, { delay = 70, fly = false } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = tokEl(kind, c);
    if (fly) t.classList.add('fly');
    t.style.animationDelay = (i * delay) + 'ms';
    parent.appendChild(t); out.push(t);
  }
  return out;
}
function fitTok(perRow, rows = 1, { max = 92, min = 34, pad = 60, wFrac = 1, hFrac = 0.8 } = {}) {
  const st = $('#stage');
  const s = Math.max(min, Math.min(max, (st.clientWidth * wFrac - pad) / (perRow * 1.22), st.clientHeight * hFrac / (rows * 1.3)));
  st.style.setProperty('--tok', Math.floor(s) + 'px');
  return s;
}
// FLIP: đo vị trí cũ → đổi DOM → trượt từ chỗ cũ tới chỗ mới
function flip(mutate, scope = $('#stage'), fixed = null) {
  const els = $$('.tok', scope);
  const rs = new Map(els.map(e => [e, fixed && fixed.el === e ? fixed.rect : e.getBoundingClientRect()]));
  mutate();
  els.forEach(e => {
    if (!e.isConnected) return;
    const a = rs.get(e), b = e.getBoundingClientRect();
    const dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'translate(0,0)' }], { duration: 420, easing: 'cubic-bezier(.34,1.36,.64,1)' });
  });
}
function badge(e, n) {
  let b = e.querySelector('.badge');
  if (!b) { b = el('span', 'badge'); e.appendChild(b); }
  b.textContent = n; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
}
const clearBadges = (scope = $('#stage')) => $$('.badge', scope).forEach(b => b.remove());
function countAlong(els, { from = 1, gap = small() ? 820 : 680 } = {}) {
  return new Promise(res => {
    if (!els.length) return res();
    els.forEach((e, i) => later(() => {
      e.classList.remove('counted'); void e.offsetWidth; e.classList.add('counted');
      badge(e, from + i); sfx.tick(from + i); say(W(from + i), 1);
      if (i === els.length - 1) later(res, gap + 200);
    }, i * gap));
  });
}
function numChoices(ans, lo, hi, count = 3) {
  const s = new Set([ans]);
  const deltas = shuffle([-1, 1, -2, 2, 3, -3]);
  for (const d of deltas) { if (s.size >= count) break; const n = ans + d; if (n >= lo && n <= hi) s.add(n); }
  for (let n = lo; s.size < count && n <= hi; n++) s.add(n);
  return [...s].sort((a, b) => a - b);
}
const miniDots = (n, c = 'ink') => `<span class="mdots">${`<i class="m-${c}"></i>`.repeat(n)}</span>`;
function bondHTML(w, a, b, cls = '') {
  return `<div class="bond ${cls}"><svg viewBox="0 0 100 92"><line x1="50" y1="26" x2="24" y2="66"/><line x1="50" y1="26" x2="76" y2="66"/></svg>
    <span class="bw">${w}</span><span class="ba">${a}</span><span class="bb">${b}</span></div>`;
}

/* ---------------- shell ---------------- */
let pendingReload = false;
function screen(html, { cls = '' } = {}) {
  clearTimers();
  stopSay();
  fx.querySelectorAll('.overlay').forEach(o => o.remove());
  document.body.className = (S.kid ? 'kid-' + S.kid : 'picker') + ' ' + cls;
  app.innerHTML = html;
  return app;
}
function renderScenery() {
  $('#scenery').innerHTML = `<svg viewBox="0 0 1000 640" preserveAspectRatio="xMidYMax slice">
    <circle cx="880" cy="96" r="78" fill="#fff4bf" opacity=".6"/><circle cx="880" cy="96" r="48" fill="#ffe27a"/>
    <g class="cl c1" fill="#fff"><ellipse cx="150" cy="120" rx="70" ry="26"/><ellipse cx="190" cy="104" rx="44" ry="30"/><ellipse cx="120" cy="108" rx="34" ry="22"/></g>
    <g class="cl c2" fill="#fff" opacity=".85"><ellipse cx="560" cy="70" rx="56" ry="20"/><ellipse cx="590" cy="58" rx="34" ry="24"/></g>
    <path d="M0 540 Q200 460 420 515 T1000 490 V640 H0Z" fill="#cdeeb4"/>
    <path d="M0 585 Q300 525 620 572 T1000 560 V640 H0Z" fill="#b4e298"/>
    <g fill="#fff" opacity=".9"><circle cx="90" cy="600" r="5"/><circle cx="300" cy="612" r="4"/><circle cx="760" cy="606" r="5"/><circle cx="920" cy="596" r="4"/></g>
  </svg>`;
}

/* ---------------- picker ---------------- */
function renderPicker() {
  if (pendingReload) { S.kid = null; save(); return location.reload(); }
  S.kid = null; save();
  screen(`
    <div class="picker-wrap">
      <div class="brand-row"><div class="bong big idle">${bongSVG()}</div>
        <div><h1 class="brand">Toán Vui</h1><p class="sub">Cùng gà Bông chơi với những con số</p></div></div>
      <div class="kids">
        ${['minh', 'pony'].map(k => `
          <button class="kid-card kc-${k}" data-k="${k}">
            <span class="kid-ava">${S.kids[k].av}</span>
            <b>${esc(S.kids[k].name)}</b><small>${esc(S.kids[k].age)} · 🌼 ${S.kids[k].garden.length}</small>
          </button>`).join('')}
      </div>
      <button class="parent-btn" id="parentBtn">⚙️ <small>Phụ huynh · giữ 1 giây</small></button>
    </div>`, { cls: 'scroll' });
  $$('.kid-card').forEach(b => b.onclick = () => {
    S.kid = b.dataset.k; save(); sfx.pop();
    renderHome(true);
  });
  holdToOpen($('#parentBtn'), renderParent);
}

/* ---------------- home ---------------- */
function suggestion() {
  const k = kid(); const gs = gamesFor(S.kid);
  return gs.reduce((m, g) => ((k.plays[g.id] || 0) < (k.plays[m.id] || 0) ? g : m), gs[0]).id;
}
function renderHome(greet) {
  if (pendingReload) return location.reload();
  const k = kid(); const sug = suggestion();
  screen(`
    <header class="top">
      <button class="kid-chip" id="switchBtn"><span>${k.av}</span>${esc(k.name)} <em>đổi</em></button>
      <h1 class="htitle">Toán Vui</h1>
      <button class="pill" id="gardenBtn">🌼 ${k.garden.length}</button>
    </header>
    <div class="hello"><button class="bong idle" id="bong">${bongSVG()}</button><div class="bubble" id="bubble"></div></div>
    <div class="grid">${gamesFor(S.kid).map((g, i) => { const L = lvLabel(g); return `
      <button class="card col-${g.col}" data-g="${g.id}" style="animation-delay:${i * 45}ms">
        ${g.id === sug ? '<em class="sug">Gợi ý</em>' : ''}
        <span class="art">${ART[g.id]}</span>
        <b>${g.name}</b><small>${g.sub}</small>
        <span class="lv">${Array.from({ length: L.of }, (_, j) => `<i class="${j < L.n ? 'on' : ''}"></i>`).join('')}</span>
      </button>`; }).join('')}</div>`, { cls: 'scroll home' });
  const hi = `Chào ${k.name}! Hôm nay mình chơi gì nè?`;
  $('#bubble').textContent = hi;
  if (greet) say(hi);
  $('#bong').onclick = () => say($('#bubble').textContent);
  $('#switchBtn').onclick = renderPicker;
  $('#gardenBtn').onclick = () => renderGarden(renderHome);
  $$('.card').forEach(b => b.onclick = () => { sfx.pop(); startGame(b.dataset.g); });
}

/* ---------------- game engine ---------------- */
let G = null;
function startGame(id) {
  const g = GBY[id];
  G = { g, set: 0 };
  screen(`
    <header class="top">
      <button class="btn-round" id="backBtn" aria-label="Về nhà">←</button>
      <h1 class="gtitle col-${g.col}">${g.name}</h1>
      <div class="setdots" id="setdots"></div>
      <button class="pill" id="gardenBtn">🌼 ${kid().garden.length}</button>
    </header>
    <main class="stage" id="stage"></main>
    <div class="eq" id="eq"></div>
    <footer class="bar">
      <div class="ask"><button class="bong" id="bong">${bongSVG()}</button><div class="bubble" id="bubble"></div></div>
      <div class="choices" id="choices"></div>
    </footer>`, { cls: 'game g-' + id });
  $('#backBtn').onclick = exitGame;
  $('#gardenBtn').onclick = () => { clearTimers(); renderGarden(() => startGame(id)); };
  $('#bong').onclick = () => { sfx.pop(); say($('#bubble').textContent); };
  renderSetDots();
  nextRound();
}
function exitGame() { clearTimers(); G = null; renderHome(); }
function renderSetDots() {
  $('#setdots').innerHTML = Array.from({ length: SET }, (_, i) => `<i class="${i < G.set ? 'on' : ''}"></i>`).join('');
}
function nextRound() {
  clearTimers();
  Object.assign(G, { miss: 0, won: false, locked: false, hinted: false });
  const st = $('#stage'); st.innerHTML = ''; st.style.removeProperty('--tok');
  $('#eq').innerHTML = ''; $('#choices').innerHTML = '';
  setBong('');
  const s = lvState(G.g);
  PLAY[G.g.id](G.g.levels[s.lv], s.lv);
}
function ask(text) { const b = $('#bubble'); if (!b) return; b.textContent = text; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); say(text); }
function setBong(mode) { const b = $('#bong'); if (b) b.className = 'bong ' + (mode || 'idle'); }
function eq(parts) {
  $('#eq').innerHTML = parts.map(p => typeof p === 'string'
    ? `<span class="eqt op">${p}</span>`
    : `<span class="eqt c-${p.c || 'w'}">${p.t}</span>`).join('');
}
function offer(nums, ans, { onRight, hint, dots = small() } = {}) {
  const box = $('#choices'); box.innerHTML = '';
  nums.forEach((n, i) => {
    const b = el('button', 'num-btn in', `<b>${n}</b>${dots ? miniDots(n) : ''}`);
    b.style.animationDelay = (i * 60) + 'ms';
    b.onclick = () => {
      if (G.locked) return;
      if (n === ans) {
        G.locked = true; b.classList.add('right'); sfx.good();
        $$('.num-btn', box).forEach(x => x !== b && x.classList.add('fade'));
        onRight && onRight();
      } else {
        G.miss++; sfx.oops(); b.classList.add('wrong'); b.disabled = true;
        setBong('think');
        if (G.miss >= 2 && hint && !G.hinted) { G.hinted = true; ask('Mình cùng đếm nhé!'); later(hint, 1300); }
        else ask(pick(['Chưa đúng rồi, thử lại nhé!', 'Gần đúng rồi, con thử số khác xem!', 'Nhìn kỹ lại nè!']));
      }
    };
    box.appendChild(b);
  });
}
function adapt(good) {
  const s = lvState(G.g); const [lo, hi] = G.g.range[S.kid];
  if (good) {
    s.s++;
    if (s.s >= 3 && s.lv < hi) { s.lv++; s.s = 0; later(() => toast('⬆️ Lên cấp! Khó hơn chút nè'), 900); }
  } else {
    s.s = 0;
    if (G.miss >= 3 && s.lv > lo) s.lv--;
  }
}
function win(msg, wait) {
  if (G.won) return;
  G.won = true; G.locked = true;
  sfx.win(); confetti(26); setBong('happy');
  if (msg) ask(msg);
  adapt(G.miss <= (G.g.id === 'house' ? 1 : 0));
  const k = kid(); k.stars++; G.set++; save(); renderSetDots();
  later(() => (G.set >= SET ? setDone() : nextRound()), wait || Math.max(2600, (msg || '').length * 75 + 1000));
}
function setDone() {
  const k = kid();
  const pool = FLOWERS.filter(f => !k.garden.includes(f));
  const f = pick(pool.length ? pool : FLOWERS);
  k.garden.push(f); k.plays[G.g.id] = (k.plays[G.g.id] || 0) + 1; save();
  sfx.win(); confetti(70);
  const id = G.g.id;
  const ov = el('div', 'overlay', `<div class="ov-card">
      <div class="bigflower">${f}</div>
      <h2>Giỏi quá, ${esc(k.name)}!</h2>
      <p>Con được thêm 1 bông hoa cho khu vườn · 🌼 ${k.garden.length}</p>
      <div class="ov-btns"><button class="btn primary" id="again">Chơi tiếp ▶</button><button class="btn" id="garden">🌼 Xem vườn</button><button class="btn" id="home">🏠 Về nhà</button></div>
    </div>`);
  fx.appendChild(ov);
  say(`Giỏi quá ${k.name}! Con được thêm một bông hoa.`);
  $('#again', ov).onclick = () => { ov.remove(); startGame(id); };
  $('#garden', ov).onclick = () => { ov.remove(); renderGarden(renderHome, f); };
  $('#home', ov).onclick = () => { ov.remove(); exitGame(); };
}

/* ================= THE GAMES ================= */
const PLAY = {};

/* 1. Nhìn nhanh — subitizing: thấy chấm trong 2 giây, không đếm từng cái */
PLAY.look = ([lo, hi], lvi) => {
  let n; do n = rint(lo, hi); while (n === G.last && hi > lo); G.last = n;
  const st = $('#stage');
  const card = el('div', 'dotcard in ' + (n <= 6 ? 'dice' : 'frame'));
  const cells = n <= 6 ? 9 : 10;
  for (let i = 0; i < cells; i++) {
    const c = el('span', 'cell');
    const on = n <= 6 ? DICE[n].includes(i) : i < n;
    if (on) c.appendChild(tokEl('dot', n <= 6 ? 'a' : (i < 5 ? 'a' : 'b')));
    card.appendChild(c);
  }
  const cover = el('div', 'cloud', cloudSVG()); card.appendChild(cover);
  const wrap = el('div', 'lookwrap'); wrap.appendChild(card);
  const peek = el('button', 'chip', '👀 Xem lại'); peek.hidden = true; wrap.appendChild(peek);
  st.appendChild(wrap);
  ask(small() ? 'Nhìn nè! Có mấy chấm?' : 'Nhìn thật nhanh nhé!');
  const T = small() ? 3400 : Math.max(1300, 2500 - lvi * 220);
  const coverIt = () => { if (!G.locked) card.classList.add('covered'); };
  later(() => {
    coverIt(); peek.hidden = false;
    ask('Có mấy chấm?');
    offer(numChoices(n, 1, Math.max(hi, n + 1)), n, {
      onRight: () => {
        card.classList.remove('covered'); peek.hidden = true;
        if (n > 6) eq([{ t: 5, c: 'a' }, '+', { t: n - 5, c: 'b' }, '=', { t: n }]);
        win(n > 6 ? `${pick(PRAISE)} ${cap(W(5))} với ${W(n - 5)} là ${W(n)}.` : `${pick(PRAISE)} ${cap(W(n))} chấm.`);
      },
      hint: () => { card.classList.remove('covered'); countAlong($$('.dot', card)).then(() => ask('Vậy có mấy chấm?')); },
    });
  }, T);
  peek.onclick = () => { sfx.pop(); card.classList.remove('covered'); later(coverIt, 1300); };
};

/* 2. Chia 2 đĩa — tách số bằng tay, tìm nhiều cách tách */
PLAY.split = (N) => {
  const it = pick(ITEMS);
  const target = Math.min(3, Math.floor(N / 2));
  const found = [];
  const st = $('#stage');
  st.innerHTML = `<div class="split">
      <div class="pile" id="pile"></div>
      <div class="plates">
        <div class="plate c-a" data-p="a"><div class="pin"></div><b class="pc">0</b></div>
        <div class="plate c-b" data-p="b"><div class="pin"></div><b class="pc">0</b></div>
      </div></div>`;
  const s = Math.min(84, (st.clientWidth / 2 - 50) / (5 * 1.22), st.clientHeight / (Math.ceil(N / 5) * 2 * 1.3 + 2.4));
  st.style.setProperty('--tok', Math.max(34, Math.floor(s)) + 'px');
  const pile = $('#pile'), pa = $('.plate.c-a .pin', st), pb = $('.plate.c-b .pin', st);
  addToks(pile, N, it.e);
  const box = $('#choices');
  box.innerHTML = `<div class="found">${Array.from({ length: target }, () => `<div class="slot">${bondHTML(N, '', '', 'empty')}</div>`).join('')}</div>`;
  let busy = false, lastTok = 0;
  const counts = () => [pa.children.length, pb.children.length];
  const update = () => {
    const [a, b] = counts();
    $('.plate.c-a .pc', st).textContent = a; $('.plate.c-b .pc', st).textContent = b;
    eq([{ t: a, c: 'a' }, '+', { t: b, c: 'b' }, '=', { t: N }]);
    pile.classList.toggle('empty', !pile.children.length);
  };
  const resetPile = () => { flip(() => [...pa.children, ...pb.children].forEach(t => pile.appendChild(t))); update(); busy = false; };
  const check = () => {
    if (pile.children.length) return;
    const [a, b] = counts();
    if (!a || !b) { ask(`Đĩa nào cũng phải có ${it.n} nhé! Chuyển bớt qua đĩa kia đi.`); return; }
    busy = true;
    const key = Math.min(a, b) + '-' + Math.max(a, b);
    const same = found.find(f => f.key === key);
    if (same) {
      sfx.oops();
      ask(same.a === a ? `Cách này con tìm rồi! Thử chia kiểu khác nhé.` : `${cap(W(a))} với ${W(b)} cũng giống ${W(b)} với ${W(a)} đó! Thử kiểu khác nhé.`);
      later(resetPile, 2600);
      return;
    }
    found.push({ key, a, b }); sfx.good(); confetti(10);
    const slot = $$('.slot', box)[found.length - 1];
    slot.innerHTML = bondHTML(N, a, b, 'in'); slot.classList.add('done');
    if (found.length >= target) {
      win(target > 1 ? `Giỏi quá! ${cap(W(a))} với ${W(b)} là ${W(N)}. Con tìm được ${W(target)} cách tách số ${W(N)} rồi!` : `Giỏi quá! ${cap(W(a))} với ${W(b)} là ${W(N)}!`, 4800);
    } else {
      ask(`${pick(PRAISE)} ${cap(W(a))} với ${W(b)} là ${W(N)}!`);
      later(() => { ask('Còn cách chia nào khác nữa không?'); resetPile(); }, 2800);
    }
  };
  const moveTo = (t, dest, rect) => { if (t.parentElement === dest) return; flip(() => dest.appendChild(t), st, rect ? { el: t, rect } : null); sfx.pop(); update(); check(); };
  const redo = el('button', 'chip redo', '↺ Làm lại');
  redo.onclick = () => { if (!busy && !G.locked) { sfx.pop(); resetPile(); } };
  st.appendChild(redo);
  // chạm vào đĩa → bỏ thêm 1 cái từ rổ
  $$('.plate', st).forEach(p => p.addEventListener('click', e => {
    if (busy || G.locked || Date.now() - lastTok < 450) return;
    const t = pile.lastElementChild; if (!t) return;
    moveTo(t, $('.pin', p));
  }));
  // kéo thả, hoặc chạm vào 1 cái trên đĩa → trả về rổ
  st.addEventListener('pointerdown', e => {
    const t = e.target.closest('.split .tok'); if (!t || busy || G.locked) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY; let moved = false;
    t.setPointerCapture && t.setPointerCapture(e.pointerId);
    const mv = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) > 10) { moved = true; t.classList.add('dragging'); }
      if (moved) t.style.transform = `translate(${dx}px,${dy}px) scale(1.15)`;
    };
    const up = ev => {
      t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up);
      t.classList.remove('dragging'); lastTok = Date.now();
      const rect = t.getBoundingClientRect();
      t.style.visibility = 'hidden';
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      t.style.visibility = ''; t.style.transform = '';
      if (moved) {
        const dz = under && under.closest('.plate, .pile');
        const dest = dz ? (dz.classList.contains('pile') ? pile : $('.pin', dz)) : t.parentElement;
        if (dest === t.parentElement) flip(() => {}, st, { el: t, rect }); else moveTo(t, dest, rect);
      } else if (t.parentElement === pile) {
        moveTo(t, pa.children.length <= pb.children.length ? pa : pb);
      } else if (pile.lastElementChild) moveTo(pile.lastElementChild, t.parentElement); // chạm vào đĩa = bỏ thêm
    };
    t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
  });
  update();
  ask(`Bông có ${W(N)} ${it.n}. Con chia ra hai đĩa nhé!`);
};

/* 3. Trốn trong chén — tìm phần còn thiếu: N = k + ? */
PLAY.cup = (N, lvi) => {
  if (lvi > 0 && Math.random() < 0.3) N = GBY.cup.levels[lvi - 1];
  let m; do m = rint(1, N - 1); while (N > 2 && m === G.last); G.last = m;
  const k = N - m; const it = pick(ITEMS);
  const st = $('#stage');
  st.innerHTML = `<div class="cupscene"><div class="row"><div class="grp ga"></div><div class="grp gb"><div class="cup">${cupSVG()}</div></div></div><div class="mat"></div></div>`;
  fitTok(N + 0.6, 1, { max: 96 });
  const ga = $('.ga', st), gb = $('.gb', st), cup = $('.cup', st);
  const A = addToks(ga, k, it.e), B = addToks(gb, m, it.e, 'a', { delay: 70 });
  B.forEach((t, i) => (t.style.animationDelay = ((k + i) * 70) + 'ms'));
  const all = [...A, ...B];
  const total = el('span', 'total', N);
  const cover = () => {
    clearBadges(); total.remove();
    cup.classList.add('down'); sfx.whoosh();
    later(() => {
      const visQ = small() ? `Còn ${W(k)} ${it.n} ở ngoài. Có mấy ${it.n} trốn trong chén?` : `Ngoài này còn ${W(k)}. Mấy ${it.n} đang trốn?`;
      ask(visQ);
      if (!small()) eq([{ t: N }, '=', { t: k, c: 'a' }, '+', { t: '?', c: 'q' }]);
      offer(numChoices(m, 1, N), m, {
        onRight: () => {
          cup.classList.remove('down', 'peek'); cup.classList.add('up');
          B.forEach(t => t.classList.add('gbglow'));
          if (!small()) eq([{ t: N }, '=', { t: k, c: 'a' }, '+', { t: m, c: 'b' }]);
          win(`${pick(PRAISE)} Có ${W(m)} ${it.n} trốn trong chén. ${cap(W(k))} với ${W(m)} là ${W(N)}.`);
        },
        hint: () => { cup.classList.add('peek'); countAlong(B).then(() => ask(`Có mấy ${it.n} trốn?`)); },
      });
    }, 900);
  };
  ask(`Có ${W(N)} ${it.n}.${small() || lvi < 4 ? ' Mình cùng đếm nhé!' : ''}`);
  if (small() || lvi < 4) later(() => countAlong(all).then(cover), 1900);
  else { later(() => { st.querySelector('.row').appendChild(total); sfx.pop(); }, 900); later(cover, 2600); }
};

/* 4. Ngôi nhà số — sơ đồ tách số dạng "nhà": mái = tổng, mỗi tầng = 1 cặp */
PLAY.house = (N, lvi) => {
  let pairs = []; for (let a = 1; a <= Math.floor(N / 2); a++) pairs.push([a, N - a]);
  if (pairs.length > 4) pairs = shuffle(pairs).slice(0, 4).sort((x, y) => x[0] - y[0]);
  const floors = pairs.map(([a, b]) => { const p = Math.random() < 0.5 ? [a, b] : [b, a]; return { a: p[0], b: p[1], miss: rnd(2) }; });
  const roofHint = lvi <= 3;
  const st = $('#stage');
  st.innerHTML = `<div class="house">
      <div class="roof"><svg viewBox="0 0 400 150" preserveAspectRatio="none"><path d="M200 6 L394 144 H6Z" fill="#9a7bff"/><path d="M200 26 L360 140 H40Z" fill="#b39cff"/></svg>
        <div class="chim"></div><b class="rn">${N}</b><span class="rdots">${'<i></i>'.repeat(N)}</span></div>
      <div class="hbody">${floors.map((f, i) => `<div class="floor" data-i="${i}">
        <div class="win wa">${f.miss === 0 ? '<b class="q">?</b>' : `<b>${f.a}</b>${miniDots(f.a, 'a')}`}</div>
        <div class="win wb">${f.miss === 1 ? '<b class="q">?</b>' : `<b>${f.b}</b>${miniDots(f.b, 'b')}`}</div></div>`).join('')}
        <div class="door"></div></div></div>`;
  const rd = $$('.rdots i', st);
  const paintRoof = (a, b, showA, showB) => rd.forEach((d, i) => { d.className = i < a ? (showA ? 'm-a' : '') : (showB ? 'm-b' : ''); });
  let fi = 0;
  const doFloor = () => {
    G.hinted = false;
    const f = floors[fi], fl = $$('.floor', st)[fi];
    $$('.floor', st).forEach(x => x.classList.toggle('active', x === fl));
    const known = f.miss === 0 ? f.b : f.a, ans = f.miss === 0 ? f.a : f.b;
    if (roofHint) paintRoof(f.a, f.b, f.miss !== 0, f.miss !== 1); else paintRoof(0, 0);
    eq(f.miss === 0 ? [{ t: '?', c: 'q' }, '+', { t: f.b, c: 'b' }, '=', { t: N }] : [{ t: f.a, c: 'a' }, '+', { t: '?', c: 'q' }, '=', { t: N }]);
    ask(f.miss === 0 ? `Mấy với ${W(f.b)} là ${W(N)}?` : `${cap(W(f.a))} với mấy là ${W(N)}?`);
    offer(numChoices(ans, 0, N, small() ? 3 : 4), ans, {
      onRight: () => {
        const w = $(f.miss === 0 ? '.wa' : '.wb', fl);
        w.innerHTML = `<b>${ans}</b>${miniDots(ans, f.miss === 0 ? 'a' : 'b')}`; w.classList.add('filled');
        paintRoof(f.a, f.b, true, true);
        eq([{ t: f.a, c: 'a' }, '+', { t: f.b, c: 'b' }, '=', { t: N }]);
        fl.classList.add('lit');
        fi++;
        if (fi >= floors.length) {
          st.querySelector('.house').classList.add('done');
          win(`${cap(W(f.a))} với ${W(f.b)} là ${W(N)}. Nhà số ${W(N)} sáng đèn hết rồi!`, 4400);
        } else {
          sfx.good(); setBong('happy');
          ask(`${pick(PRAISE)} ${cap(W(f.a))} với ${W(f.b)} là ${W(N)}.`);
          later(() => { G.locked = false; setBong(''); doFloor(); }, 2800);
        }
      },
      hint: () => {
        paintRoof(f.a, f.b, f.miss !== 0, f.miss !== 1);
        const grey = rd.filter(d => !d.className);
        countAlong(grey).then(() => ask(f.miss === 0 ? `Mấy với ${W(f.b)} là ${W(N)}?` : `${cap(W(f.a))} với mấy là ${W(N)}?`));
      },
    });
  };
  ask(`Đây là nhà số ${W(N)}.`);
  later(doFloor, 1800);
};

/* 5. Khung 10 ô — làm đầy 5 / 10 */
PLAY.ten = ({ c, m }) => {
  let k; do k = rint(1, c - 1); while (k === G.last && c > 2); G.last = k;
  const need = c - k;
  const st = $('#stage');
  const fr = el('div', 'tframe' + (c === 5 ? ' five' : ''));
  const cells = [];
  for (let i = 0; i < c; i++) { const cell = el('button', 'tcell'); if (i < k) { cell.appendChild(tokEl('dot', 'a')); cell.classList.add('full', 'pre'); } fr.appendChild(cell); cells.push(cell); }
  st.appendChild(fr);
  const empties = cells.slice(k);
  let added = 0;
  const fillOne = cell => { const t = tokEl('dot', 'b'); cell.appendChild(t); cell.classList.add('full'); added++; badge(t, added); sfx.tick(k + added); };
  const finish = () => win(`${pick(PRAISE)} ${cap(W(k))} thêm ${W(need)} là ${W(c)}. Đầy khung rồi!`);
  if (m === 'fill') {
    eq([{ t: k, c: 'a' }, '+', { t: '?', c: 'q' }, '=', { t: c }]);
    ask(`Có ${W(k)} chấm đỏ. Chạm vào ô trống cho đầy khung nhé!`);
    empties.forEach(cell => cell.onclick = () => {
      if (G.locked || cell.classList.contains('full')) return;
      fillOne(cell); say(W(added), 1);
      eq([{ t: k, c: 'a' }, '+', { t: added, c: 'b' }, '=', { t: c }]);
      if (added === need) { G.locked = true; later(finish, 700); }
    });
  } else {
    eq([{ t: k, c: 'a' }, '+', { t: '?', c: 'q' }, '=', { t: c }]);
    ask(`Có ${W(k)} chấm. Cần thêm mấy chấm cho đủ ${W(c)}?`);
    offer(numChoices(need, 1, c - 1, small() ? 3 : 4), need, {
      onRight: () => {
        eq([{ t: k, c: 'a' }, '+', { t: need, c: 'b' }, '=', { t: c }]);
        empties.forEach((cell, i) => later(() => { fillOne(cell); say(W(i + 1), 1); }, i * 520));
        later(finish, need * 520 + 500);
      },
      hint: () => { empties.forEach(cell => cell.classList.add('ghosty')); countAlong(empties).then(() => ask(`Cần thêm mấy chấm?`)); },
    });
  }
};

/* 6. Thêm vào — phép cộng có câu chuyện, tập đếm tiếp */
PLAY.add = (max) => {
  const sc = pick(SCENES);
  let a, b; do { a = rint(1, max - 1); b = rint(1, max - a); } while (G.last === a + '+' + b);
  if (!small() && b > a && Math.random() < 0.7) [a, b] = [b, a];
  G.last = a + '+' + b;
  const st = $('#stage');
  st.innerHTML = `<div class="scene bg-${sc.bg}"><div class="row"><div class="grp ga"></div><div class="grp gb"></div></div></div>`;
  fitTok(a + b + 0.8, 1, { max: 96 });
  const ga = $('.ga', st), gb = $('.gb', st);
  const A = addToks(ga, a, sc.e, 'a', { delay: 110 });
  let B = [];
  eq([{ t: a, c: 'a' }]);
  ask(`Có ${W(a)} ${sc.n}.`);
  later(() => {
    B = addToks(gb, b, sc.e, 'b', { delay: 160, fly: true }); sfx.whoosh();
    eq([{ t: a, c: 'a' }, '+', { t: b, c: 'b' }]);
    ask(`${cap(sc.v)} thêm ${W(b)} ${sc.n} nữa.`);
  }, 2100);
  later(() => {
    eq([{ t: a, c: 'a' }, '+', { t: b, c: 'b' }, '=', { t: '?', c: 'q' }]);
    ask(`Có tất cả mấy ${sc.n}?`);
    const countOn = () => {
      if (small() || a === 1) return countAlong([...A, ...B]).then(() => ask(`Có tất cả mấy ${sc.n}?`));
      // đếm tiếp: nói số của nhóm đầu, rồi đếm thêm nhóm sau
      A.forEach(t => t.classList.add('counted')); badge(A[A.length - 1], a); say(W(a) + '...', 0.85);
      later(() => countAlong(B, { from: a + 1 }).then(() => ask(`Đếm tiếp từ ${W(a)} nhanh hơn nè! Có tất cả mấy ${sc.n}?`)), 1100);
    };
    offer(numChoices(a + b, 1, Math.max(max, a + b + 1)), a + b, {
      onRight: () => {
        eq([{ t: a, c: 'a' }, '+', { t: b, c: 'b' }, '=', { t: a + b }]);
        win(`${pick(PRAISE)} ${cap(W(a))} thêm ${W(b)} là ${W(a + b)}.`);
      },
      hint: countOn,
    });
  }, 4300);
};

/* 7. Bớt đi — cho quái vật Măm ăn, còn lại mấy */
PLAY.sub = (max) => {
  const food = pick(FOODS);
  let N, m; do { N = rint(2, max); m = rint(1, N - 1); } while (G.last === N + '-' + m);
  G.last = N + '-' + m;
  const st = $('#stage');
  st.innerHTML = `<div class="subscene"><div class="bigplate"><div class="pin"></div></div><div class="monster" id="mon">${monsterSVG()}<span class="belly"></span></div></div>`;
  const s = Math.min(84, (st.clientWidth * 0.62 - 60) / (5 * 1.22), st.clientHeight * 0.7 / (Math.ceil(N / 5) * 1.35));
  st.style.setProperty('--tok', Math.max(36, Math.floor(s)) + 'px');
  const pin = $('.pin', st), mon = $('#mon');
  const T = addToks(pin, N, food.e);
  let eaten = 0;
  eq([{ t: N }, '−', { t: m, c: 'b' }]);
  ask(`Có ${W(N)} ${food.n}. Bạn Măm đói bụng! Con cho Măm ăn ${W(m)} ${food.n} nhé.`);
  const askLeft = () => {
    mon.classList.add('full');
    const left = T.filter(t => !t.classList.contains('ghost'));
    left.forEach(t => t.classList.add('gaglow'));
    eq([{ t: N }, '−', { t: m, c: 'b' }, '=', { t: '?', c: 'q' }]);
    ask(`Măm măm, no rồi! Trên đĩa còn mấy ${food.n}?`);
    offer(numChoices(N - m, 0, N), N - m, {
      onRight: () => {
        eq([{ t: N }, '−', { t: m, c: 'b' }, '=', { t: N - m, c: 'a' }]);
        win(`${pick(PRAISE)} ${cap(W(N))} bớt ${W(m)} còn ${W(N - m)}.`);
      },
      hint: () => countAlong(left).then(() => ask(`Còn mấy ${food.n}?`)),
    });
  };
  T.forEach(t => t.onclick = () => {
    if (G.locked || t.classList.contains('ghost')) return;
    if (eaten >= m) { mon.classList.remove('nope'); void mon.offsetWidth; mon.classList.add('nope'); say('Măm no rồi!'); return; }
    eaten++;
    const r = t.getBoundingClientRect(), mr = $('.mouth', mon).getBoundingClientRect();
    const c = t.cloneNode(true); c.classList.remove('in');
    Object.assign(c.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, zIndex: 50 });
    fx.appendChild(c);
    t.classList.add('ghost');
    const dx = mr.left + mr.width / 2 - (r.left + r.width / 2), dy = mr.top + mr.height / 2 - (r.top + r.height / 2);
    c.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * 0.6}px,${dy - 80}px) scale(.9)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(.25)`, opacity: 0.4 }], { duration: 560, easing: 'ease-in' })
      .onfinish = () => { c.remove(); mon.classList.remove('chomp'); void mon.offsetWidth; mon.classList.add('chomp'); sfx.chomp(); $('.belly', mon).textContent = eaten; say(W(eaten), 1); };
    if (eaten === m) { G.locked = true; later(() => { G.locked = false; askLeft(); }, 1500); }
  });
};

/* ---------------- garden ---------------- */
function renderGarden(back, fresh) {
  const k = kid();
  // vị trí cố định theo thứ tự → vườn không nhảy lung tung mỗi lần mở
  const pos = i => { const x = (i * 37 + 11) % 88 + 4; const row = Math.floor(i / 8); return { x, y: 18 + (row % 4) * 18 + ((i * 13) % 7) }; };
  screen(`
    <header class="top"><button class="btn-round" id="backBtn">←</button><h1 class="htitle">Vườn của ${esc(k.name)}</h1><span class="pill">🌼 ${k.garden.length}</span></header>
    <div class="garden">${k.garden.length ? k.garden.map((f, i) => { const p = pos(i); return `<button class="fl ${fresh && i === k.garden.length - 1 ? 'new' : ''}" style="left:${p.x}%;bottom:${p.y}%;animation-delay:${i * 30}ms">${f}</button>`; }).join('')
      : '<p class="empty-g">Chơi xong 5 lượt là được 1 bông hoa nè! 🌱</p>'}</div>`, { cls: 'gardenpage' });
  $('#backBtn').onclick = back;
  $$('.fl').forEach(b => b.onclick = () => { b.classList.remove('wig'); void b.offsetWidth; b.classList.add('wig'); sfx.pop(); });
  say(k.garden.length ? `Vườn của ${k.name} có ${k.garden.length} bông hoa.` : 'Chơi xong năm lượt là được một bông hoa nè!');
}

/* ---------------- parent ---------------- */
function holdToOpen(btn, fn) {
  let t;
  const start = e => { e.preventDefault(); btn.classList.add('holding'); t = setTimeout(() => { btn.classList.remove('holding'); fn(); }, 1000); };
  const end = () => { clearTimeout(t); btn.classList.remove('holding'); };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, end));
}
function renderParent() {
  const lvRows = k => gamesFor(k).map(g => { const L = lvLabel(g, k); return `<div class="lvrow"><span>${g.name}</span>
      <button class="btn-mini" data-k="${k}" data-g="${g.id}" data-d="-1">−</button><b>${L.n}/${L.of}</b><button class="btn-mini" data-k="${k}" data-g="${g.id}" data-d="1">+</button></div>`; }).join('');
  screen(`
    <div class="parent">
      <h2>⚙️ Phụ huynh</h2>
      <section><h3>Tên các bé</h3>
        <label>${S.kids.minh.av} <input id="nMinh" value="${esc(S.kids.minh.name)}"> <input id="aMinh" class="short" value="${esc(S.kids.minh.age)}"></label>
        <label>${S.kids.pony.av} <input id="nPony" value="${esc(S.kids.pony.name)}"> <input id="aPony" class="short" value="${esc(S.kids.pony.age)}"></label>
      </section>
      <section><h3>Cấp độ (tự lên khi bé đúng 3 lần liền, tự xuống khi sai nhiều)</h3>
        <div class="lvcols"><div><h4>${S.kids.minh.av} ${esc(S.kids.minh.name)}</h4>${lvRows('minh')}</div><div><h4>${S.kids.pony.av} ${esc(S.kids.pony.name)}</h4>${lvRows('pony')}</div></div>
      </section>
      <section><h3>Giọng đọc tiếng Việt</h3>
        <select id="voiceSel"></select> <button class="btn" id="testVoice">🔊 Thử</button>
        <p class="note" id="voiceName"></p>
        <div class="seg" id="rate">${[[0.8, 'Chậm'], [1, 'Vừa'], [1.15, 'Nhanh']].map(([v, l]) => `<button data-v="${v}" class="${S.rate === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="note">Giọng cô giáo thu sẵn dùng cho mọi câu trong app. Giọng iPad ở trên chỉ dùng dự phòng khi câu nào chưa thu. Nếu giọng iPad nghe lạ: iPad → Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → Tiếng Việt → tải "Linh (Nâng cao)".</p>
      </section>
      <section class="tips"><h3>💡 Chơi cùng con ngoài đời (5–10 phút/ngày)</h3>
        <ul>
          <li><b>Hai bàn tay:</b> đưa con 6 viên kẹo, chia ra 2 tay. "Tay này mấy, tay kia mấy, gộp lại vẫn là 6!"</li>
          <li><b>Trốn dưới chén:</b> úp chén lên vài viên. "Ngoài này còn 4, mấy viên đang trốn?" Rồi mở ra kiểm tra.</li>
          <li><b>Khung 10 ô:</b> cắt hộp trứng còn 2 hàng × 5 ô, bỏ đồ vào. Con sẽ thấy "5 với thêm mấy".</li>
          <li><b>Kể chuyện:</b> "3 con chim, bay tới 2 con nữa". Cho con dùng đồ chơi diễn lại.</li>
          <li><b>Hỏi:</b> "Sao con biết?", "Còn cách nào khác?". Hỏi cách nghĩ, đừng chỉ hỏi đáp án.</li>
          <li>Khi con chuyển từ đếm lại từ 1 sang <b>đếm tiếp</b> ("4… 5, 6") là con đang tiến bộ, nhớ khen con nhé.</li>
        </ul>
      </section>
      <section><h3>Xoá dữ liệu</h3><button class="btn" id="reset">Xoá vườn hoa & cấp độ của 2 bé</button></section>
      <button class="btn primary wide" id="done">✓ Xong</button>
    </div>`, { cls: 'scroll' });
  $$('.btn-mini').forEach(b => b.onclick = () => {
    const g = GBY[b.dataset.g], k = b.dataset.k, s = lvState(g, k);
    s.lv += +b.dataset.d; s.s = 0; lvState(g, k); save();
    b.parentElement.querySelector('b').textContent = `${lvLabel(g, k).n}/${lvLabel(g, k).of}`;
  });
  const fillVoices = () => {
    loadVoice();
    const tag = v => voiceScore(v) >= 100 ? ' ⭐ Cao cấp' : voiceScore(v) >= 60 ? ' ✨ Nâng cao' : '';
    $('#voiceSel').innerHTML = viVoices.map(v => `<option value="${esc(v.voiceURI)}" ${viVoice === v ? 'selected' : ''}>${esc(v.name)} (${v.lang})${tag(v)}</option>`).join('') || '<option>(chưa có giọng tiếng Việt)</option>';
    $('#voiceName').textContent = viVoices.length ? `${viVoices.length} giọng tiếng Việt trên máy` : 'Chưa thấy giọng tiếng Việt nào trên máy.';
  };
  if ('speechSynthesis' in window) { fillVoices(); speechSynthesis.onvoiceschanged = fillVoices; }
  $('#voiceSel').onchange = e => { S.voice = e.target.value; save(); loadVoice(); say('Ba với hai là năm.'); };
  $$('#rate button').forEach(b => b.onclick = () => { S.rate = +b.dataset.v; save(); $$('#rate button').forEach(x => x.classList.toggle('on', x === b)); say('Một, hai, ba, bốn, năm.'); });
  $('#testVoice').onclick = () => say('Sáu là bốn với hai. Con giỏi quá!');
  $('#reset').onclick = () => {
    if (!confirm('Xoá hết vườn hoa và cấp độ của 2 bé?')) return;
    ['minh', 'pony'].forEach(k => Object.assign(S.kids[k], { lv: {}, plays: {}, stars: 0, garden: [] })); save(); renderParent();
  };
  $('#done').onclick = () => {
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = loadVoice;
    S.kids.minh.name = $('#nMinh').value.trim() || 'Minh'; S.kids.minh.age = $('#aMinh').value.trim();
    S.kids.pony.name = $('#nPony').value.trim() || 'Pony'; S.kids.pony.age = $('#aPony').value.trim();
    save(); renderPicker();
  };
}

/* ---------------- boot ---------------- */
document.addEventListener('gesturestart', e => e.preventDefault());
renderScenery();
if (S.kid && S.kids[S.kid]) renderHome(); else renderPicker();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(reg => setInterval(() => reg.update(), 60000)).catch(() => {});
  let had = !!navigator.serviceWorker.controller;
  // bản mới: chỉ reload khi bé về màn chọn, không cắt ngang trò chơi
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) pendingReload = true; had = true; });
}
