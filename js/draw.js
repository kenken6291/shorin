// 表紙・背表紙・看板・木目などを Canvas で描く
export const SERIF = '"Shippori Mincho","Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",serif';
export const SANS = '"Zen Kaku Gothic New","Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

export function rng(seed) {
  let s = 2166136261;
  for (const ch of String(seed)) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const PALETTE = [['#33527a', '#f6eedb', '#d9a24a'], ['#8f2f2a', '#fbf3e2', '#e9c79a'], ['#25463f', '#f1ead6', '#dfc27a'], ['#e8c65a', '#3a2a1c', '#8a4a2a'],
  ['#a9c8d6', '#25404e', '#ffffff'], ['#7a4a78', '#f8ecdf', '#eab6a0'], ['#d9643a', '#fff6e6', '#f6cf7a'], ['#ded0b2', '#33291f', '#7a5a3a']];
const MOTIFS = ['stars', 'waves', 'moon', 'leaves', 'grid', 'road', 'circle', 'stripes', 'hill', 'petals', 'window', 'tree'];

function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; }

// 会員が登録した本には、色と図柄を自動で割り当てる
export function dress(b) {
  const r = rng(b.id + b.title);
  const p = PALETTE[Math.floor(r() * PALETTE.length)];
  const color = b.color || p[0];
  return Object.assign({}, b, {
    color, ink: b.ink || (lum(color) > 0.58 ? '#33271d' : '#fbf3e2'), accent: b.accent || p[2],
    motif: b.motif || MOTIFS[Math.floor(r() * MOTIFS.length)]
  });
}

const ROTATE = 'ー―—–-~〜～…‥「」『』（）()［］【】〈〉《》=＝:：;；→←';
const SMALL = 'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ';

export function vertical(g, text, x, top, height, max, font, weight = 700) {
  const cs = [...String(text)];
  const size = Math.min(max, height / (cs.length * 1.06));
  g.save(); g.font = `${weight} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let y = top + size / 2;
  for (const c of cs) {
    g.save(); g.translate(x, y);
    if (ROTATE.includes(c)) { g.rotate(Math.PI / 2); if (c === 'ー') g.scale(1, -1); g.fillText(c, 0, 0); }
    else if ('、。，．'.includes(c)) g.fillText(c, size * 0.62, -size * 0.6);
    else if (SMALL.includes(c)) g.fillText(c, size * 0.1, -size * 0.1);
    else g.fillText(c, 0, 0);
    g.restore(); y += size * 1.06;
  }
  g.restore();
  return size;
}

// 縦書きで長い書名を2列に分ける
function splitTitle(t) {
  const cs = [...t];
  if (cs.length <= 8) return [t];
  let cut = Math.ceil(cs.length / 2), best = 99;
  cs.forEach((c, i) => { if ('のとはをにで・、 　'.includes(c) && i > 1 && i < cs.length - 2) { const d = Math.abs(i + 1 - cs.length / 2); if (d < best && d < cs.length / 4) { best = d; cut = i + 1; } } });
  return [cs.slice(0, cut).join(''), cs.slice(cut).join('')];
}

function paper(g, w, h, a = 0.05) {
  const r = rng(w + 'p' + h);
  for (let i = 0; i < w * h / 260; i++) { g.fillStyle = r() > .5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * .7})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1); }
}

const TAU = Math.PI * 2;
// 図柄は表紙の下側、おおよそ 1×1 の枠に描く
const ART = {
  stars(g, r, a, k) { for (let i = 0; i < 70; i++) { g.globalAlpha = .3 + r() * .7; dot(g, r(), r(), r() * .009 + .002, i % 5 ? k : a); } g.globalAlpha = 1; g.strokeStyle = a; g.lineWidth = .012; g.beginPath(); g.moveTo(-.1, .92); g.bezierCurveTo(.35, .9, .45, .45, 1.1, .3); g.stroke(); for (let i = 0; i < 5; i++) { g.save(); const t = .3 + i * .1; g.translate(t, .84 - Math.pow(t, 2) * .62); g.rotate(-.55); g.fillStyle = k; g.fillRect(-.035, -.05, .075, .045); g.restore(); } },
  circle(g, r, a, k) { dot(g, .5, .5, .3, a); g.strokeStyle = k; g.lineWidth = .008; ring(g, .5, .5, .38); dot(g, .64, .4, .05, k); },
  cat(g, r, a, k) { g.fillStyle = k; g.beginPath(); g.ellipse(.48, .72, .2, .24, 0, 0, TAU); g.fill(); dot(g, .48, .42, .13, k); tri(g, .37, .36, .38, .2, .47, .31); tri(g, .59, .36, .58, .2, .49, .31); g.strokeStyle = k; g.lineWidth = .045; g.lineCap = 'round'; g.beginPath(); g.moveTo(.62, .9); g.quadraticCurveTo(.92, .88, .82, .6); g.stroke(); dot(g, .43, .42, .017, a); dot(g, .53, .42, .017, a); },
  gate(g, r, a, k) { g.fillStyle = a; g.beginPath(); g.moveTo(.02, .4); g.quadraticCurveTo(.2, .36, .28, .22); g.lineTo(.72, .22); g.quadraticCurveTo(.8, .36, .98, .4); g.closePath(); g.fill(); g.fillRect(.16, .46, .68, .05); [.2, .42, .55, .76].forEach(x => g.fillRect(x, .5, .045, .42)); g.fillStyle = k; g.fillRect(.08, .92, .84, .015); },
  road(g, r, a, k) { dot(g, .7, .3, .13, a); g.fillStyle = k; g.globalAlpha = .9; g.beginPath(); g.moveTo(.1, 1); g.bezierCurveTo(.9, .82, .1, .68, .5, .5); g.bezierCurveTo(.3, .7, 1.1, .8, .55, 1); g.fill(); g.globalAlpha = 1; g.fillRect(0, .495, 1, .008); },
  moon(g, r, a, k) { dot(g, .5, .4, .24, a); g.fillStyle = k; g.globalAlpha = .85; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(.2 + i * .22, .66 + (i % 2) * .1, .3, .016, 0, 0, TAU); g.fill(); } g.globalAlpha = 1; },
  lemon(g, r, a, k) { g.save(); g.translate(.5, .55); g.rotate(-.35); g.fillStyle = a; g.beginPath(); g.ellipse(0, 0, .3, .21, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(.3, 0, .07, .05, 0, 0, TAU); g.fill(); g.globalAlpha = .35; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-.08, -.08, .12, .045, -.2, 0, TAU); g.fill(); g.restore(); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.ellipse(.5, .84, .3, .025, 0, 0, TAU); g.fill(); },
  petals(g, r, a, k) { for (let i = 0; i < 34; i++) { g.save(); g.translate(r(), r()); g.rotate(r() * TAU); g.globalAlpha = .5 + r() * .5; g.fillStyle = i % 6 ? a : k; g.beginPath(); g.ellipse(0, 0, .036, .02, 0, 0, TAU); g.fill(); g.restore(); } },
  hill(g, r, a, k) { [[.5, .35, a], [.66, .6, k], [.82, 1, a]].forEach(([y, o, c], i) => { g.globalAlpha = o; g.fillStyle = c; g.beginPath(); g.moveTo(-.1, 1.1); g.lineTo(-.1, y); g.bezierCurveTo(.25, y - .24 + i * .1, .5, y + .16, 1.1, y - .12); g.lineTo(1.1, 1.1); g.fill(); }); g.globalAlpha = 1; },
  fork(g, r, a, k) { dot(g, .5, .55, .32, k); g.strokeStyle = a; g.lineWidth = .012; ring(g, .5, .55, .24); g.fillStyle = a; g.fillRect(.36, .3, .025, .5); [.33, .365, .4].forEach(x => g.fillRect(x, .26, .014, .16)); g.beginPath(); g.ellipse(.62, .37, .035, .11, 0, 0, TAU); g.fill(); g.fillRect(.608, .44, .025, .36); },
  waves(g, r, a, k) { g.lineWidth = .014; for (let j = 0; j < 9; j++) { g.strokeStyle = j % 3 ? k : a; g.globalAlpha = .35 + j * .07; g.beginPath(); for (let x = -.1; x <= 1.1; x += .02) g.lineTo(x, .3 + j * .08 + Math.sin(x * 11 + j * 1.3) * .022); g.stroke(); } g.globalAlpha = 1; },
  lantern(g, r, a, k) { [[.28, .4, .13], [.7, .55, .17]].forEach(([x, y, s]) => { g.fillStyle = a; g.beginPath(); g.ellipse(x, y, s, s * 1.3, 0, 0, TAU); g.fill(); g.fillStyle = k; g.fillRect(x - s * .5, y - s * 1.4, s, s * .2); g.fillRect(x - s * .5, y + s * 1.2, s, s * .2); g.fillRect(x - .004, 0, .008, y - s * 1.35); g.strokeStyle = k; g.lineWidth = .005; for (let i = -2; i < 3; i++) { g.beginPath(); g.ellipse(x, y + i * s * .42, s * Math.sqrt(1 - Math.pow(i * .42 / 1.3, 2)), .012, 0, 0, Math.PI); g.stroke(); } }); },
  leaves(g, r, a, k) { for (let i = 0; i < 16; i++) { g.save(); g.translate(r(), .15 + r() * .8); g.rotate(r() * TAU); leaf(g, .09, i % 3 ? a : k); g.restore(); } },
  window(g, r, a, k) { g.fillStyle = a; for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { g.globalAlpha = .95 - (x + y) * .13; g.fillRect(.17 + x * .23, .12 + y * .2, .2, .175); } g.globalAlpha = 1; },
  bowl(g, r, a, k) { g.fillStyle = k; g.beginPath(); g.moveTo(.2, .5); g.bezierCurveTo(.22, .86, .4, .84, .4, .86); g.lineTo(.6, .86); g.bezierCurveTo(.6, .84, .78, .86, .8, .5); g.fill(); g.fillStyle = a; g.beginPath(); g.ellipse(.5, .5, .3, .05, 0, 0, TAU); g.fill(); g.strokeStyle = k; g.lineWidth = .01; [.42, .56].forEach(x => { g.beginPath(); g.moveTo(x, .4); g.bezierCurveTo(x + .07, .32, x - .07, .26, x, .16); g.stroke(); }); },
  grid(g, r, a, k) { for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { g.fillStyle = r() > .45 ? a : k; g.globalAlpha = .55 + r() * .45; const s = .13, X = .13 + x * .155, Y = .13 + y * .155; if (r() > .5) dot(g, X + s / 2, Y + s / 2, s / 2, g.fillStyle); else g.fillRect(X, Y, s, s); } g.globalAlpha = 1; },
  weave(g, r, a, k) { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? a : k; g.globalAlpha = (x + y) % 2 ? .9 : .55; (x + y) % 2 ? g.fillRect(.1 + x * .1, .125 + y * .1, .1, .05) : g.fillRect(.125 + x * .1, .1 + y * .1, .05, .1); } g.globalAlpha = 1; },
  stripes(g, r, a, k) { let x = 0; while (x < 1) { const w = .008 + r() * .05; g.fillStyle = r() > .5 ? a : k; g.globalAlpha = .75; g.fillRect(x, .1, w, 1); x += w + .02 + r() * .05; } g.globalAlpha = 1; },
  house(g, r, a, k) { g.fillStyle = k; tri(g, .5, .28, .16, .56, .84, .56); g.fillStyle = a; g.fillRect(.27, .57, .46, .29); g.fillStyle = k; g.fillRect(.44, .64, .13, .22); g.fillRect(.1, .86, .8, .012); },
  fan(g, r, a, k) { for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? a : k; g.beginPath(); const s = Math.PI * 1.12 + i * Math.PI * .085; g.moveTo(.5, .85); g.arc(.5, .85, .55, s, s + Math.PI * .085); g.fill(); } },
  abacus(g, r, a, k) { g.strokeStyle = a; g.lineWidth = .028; g.strokeRect(.1, .28, .8, .5); g.fillStyle = a; g.fillRect(.1, .42, .8, .018); for (let i = 0; i < 7; i++) { const x = .17 + i * .11; g.fillStyle = k; g.fillRect(x - .003, .28, .006, .5); [.36, .52 + (i % 3) * .03, .585 + (i % 3) * .03, .68, .735].forEach(y => { g.beginPath(); g.ellipse(x, y, .044, .024, 0, 0, TAU); g.fill(); }); } },
  brush(g, r, a, k) { g.strokeStyle = a; g.lineCap = 'round'; for (let i = 0; i < 22; i++) { g.lineWidth = .012; g.globalAlpha = .5 + r() * .5; g.beginPath(); const d = (i - 11) * .008; g.moveTo(.16 + d, .72 + d + r() * .03); g.bezierCurveTo(.3, .3 + d, .6, .3 + d, .84 - d + r() * .04, .6 + d); g.stroke(); } g.globalAlpha = 1; },
  ship(g, r, a, k) { ART.waves(g, r, a, k); g.fillStyle = k; tri(g, .5, .08, .5, .5, .78, .5); g.fillStyle = a; tri(g, .47, .16, .47, .5, .26, .5); g.fillStyle = k; g.beginPath(); g.moveTo(.2, .54); g.lineTo(.84, .54); g.lineTo(.72, .67); g.lineTo(.3, .67); g.fill(); },
  bolt(g, r, a, k) { dot(g, .5, .5, .34, a); g.fillStyle = k; g.beginPath(); [[.56, .16], [.34, .55], [.49, .55], [.42, .86], [.68, .43], [.53, .43]].forEach(p => g.lineTo(...p)); g.fill(); },
  coins(g, r, a, k) { [[.28, 3], [.5, 6], [.72, 4]].forEach(([x, n]) => { for (let i = 0; i < n; i++) { const y = .84 - i * .075; g.fillStyle = k; g.beginPath(); g.ellipse(x, y + .02, .1, .036, 0, 0, TAU); g.fill(); g.fillStyle = a; g.beginPath(); g.ellipse(x, y, .1, .036, 0, 0, TAU); g.fill(); } }); },
  stairs(g, r, a, k) { for (let i = 0; i < 7; i++) { g.fillStyle = i === 6 ? k : a; g.globalAlpha = i === 6 ? 1 : .4 + i * .1; g.fillRect(.1 + i * .115, .85 - i * .1, .115, .1 + i * .1); } g.globalAlpha = 1; },
  tree(g, r, a, k) { g.fillStyle = k; g.fillRect(.485, .45, .03, .43); for (let i = 0; i < 26; i++) { const t = r() * TAU, d = Math.sqrt(r()) * .24; g.globalAlpha = .7; dot(g, .5 + Math.cos(t) * d, .38 + Math.sin(t) * d * .95, .055, i % 4 ? a : k); } g.globalAlpha = 1; g.fillStyle = k; g.fillRect(.2, .88, .6, .01); },
  flag(g, r, a, k) { [.24, .5, .76].forEach((x, i) => { g.fillStyle = k; g.fillRect(x - .1, .12 + i * .05, .01, .78); g.fillStyle = a; g.fillRect(x - .09, .14 + i * .05, .14, .42); dot(g, x - .02, .3 + i * .05, .04, k); }); },
  wheel(g, r, a, k) { g.strokeStyle = a; g.lineWidth = .04; ring(g, .5, .52, .32); g.lineWidth = .016; for (let i = 0; i < 6; i++) { const t = i * Math.PI / 6; g.beginPath(); g.moveTo(.5 - Math.cos(t) * .3, .52 - Math.sin(t) * .3); g.lineTo(.5 + Math.cos(t) * .3, .52 + Math.sin(t) * .3); g.stroke(); } dot(g, .5, .52, .06, k); },
  compass(g, r, a, k) { g.strokeStyle = k; g.lineWidth = .01; ring(g, .5, .5, .36); ring(g, .5, .5, .3); for (let i = 0; i < 4; i++) { g.save(); g.translate(.5, .5); g.rotate(i * Math.PI / 2); g.fillStyle = i ? k : a; tri(g, 0, -.33, -.06, 0, .06, 0); g.restore(); } dot(g, .5, .5, .03, a); },
  steps(g, r, a, k) { for (let i = 0; i < 5; i++) { g.save(); g.translate(.2 + i * .15, .82 - i * .15); g.rotate(.7 + (i % 2 ? .15 : -.15)); g.fillStyle = i % 2 ? k : a; g.beginPath(); g.ellipse(i % 2 ? .05 : -.05, 0, .034, .062, 0, 0, TAU); g.fill(); g.fillRect((i % 2 ? .05 : -.05) - .025, .072, .05, .03); g.restore(); } }
};
function dot(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function ring(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
function tri(g, a, b, c, d, e, f) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineTo(e, f); g.fill(); }
function leaf(g, s, c) { g.fillStyle = c; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * .7, 0, 0, s); g.quadraticCurveTo(-s * .7, 0, 0, -s); g.fill(); }

export function cover(b0, w = 512, img = null) {
  const b = dress(b0), h = Math.round(w * 1.42), c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = b.color; g.fillRect(0, 0, w, h);
  if (img) {
    const s = Math.min(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
    g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    return c;
  }
  paper(g, w, h);
  const cols = splitTitle(b.title), one = cols.length === 1;
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const s = w * (one ? .74 : .66); g.translate(w * .02, h - s * 1.12); g.scale(s, s);
  (ART[b.motif] || ART.circle)(g, rng(b.id), b.accent, b.ink); g.restore();
  g.fillStyle = b.ink;
  const max = w * (one ? .165 : .13);
  const sz = Math.min(...cols.map(t => Math.min(max, h * .72 / ([...t].length * 1.06))));
  cols.forEach((t, i) => vertical(g, t, w * .86 - i * sz * 1.3, h * (.07 + i * .05), sz * [...t].length * 1.06 + 1, sz, SERIF, 800));
  vertical(g, b.author, w * .86 - cols.length * sz * 1.3 + sz * .15, h * .09, h * .36, w * .052, SERIF, 600);
  g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(w * .988, 0, w * .012, h); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(w * .964, 0, w * .006, h);
  return c;
}

export function spine(b0, w = 96, h = 576) {
  const b = dress(b0), c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = b.color; g.fillRect(0, 0, w, h); paper(g, w, h, .04);
  g.fillStyle = b.accent; g.fillRect(0, h * .795, w, h * .205);
  g.fillStyle = b.ink; vertical(g, b.title, w / 2, h * .05, h * .7, w * .62, SERIF, 800);
  g.fillStyle = lum(b.accent) > .58 ? '#33271d' : '#fff8ea'; vertical(g, b.author, w / 2, h * .815, h * .16, w * .3, SERIF, 700);
  const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,.22)'); s.addColorStop(.18, 'rgba(255,255,255,.12)'); s.addColorStop(.8, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.24)');
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  return c;
}

export function backCover(b0) {
  const b = dress(b0), c = canvas(360, 511), g = c.getContext('2d');
  g.fillStyle = b.color; g.fillRect(0, 0, 360, 511); paper(g, 360, 511);
  g.fillStyle = b.accent; g.fillRect(0, 406, 360, 105); g.fillStyle = b.ink; vertical(g, '書林', 320, 40, 80, 28, SERIF, 700);
  return c;
}

// 飾りの本の背（1枚を全冊で使い回し、色は掛け合わせで変える）
export function fillerSpine() {
  const c = canvas(64, 384), g = c.getContext('2d'), r = rng('filler');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 384); g.fillStyle = 'rgba(40,28,20,.5)';
  let y = 26; while (y < 230) { const n = 3 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const v = r() > .5; g.fillRect(v ? 20 + r() * 20 : 18, y + r() * 15, v ? 3 : 27, v ? 15 : 3); } y += 26; }
  g.fillStyle = 'rgba(40,28,20,.18)'; g.fillRect(0, 300, 64, 84); g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 4; i++) g.fillRect(24, 318 + i * 13, 16, 6);
  const s = g.createLinearGradient(0, 0, 64, 0); s.addColorStop(0, 'rgba(0,0,0,.28)'); s.addColorStop(.2, 'rgba(0,0,0,0)'); s.addColorStop(.8, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = s; g.fillRect(0, 0, 64, 384);
  return c;
}

export function wood() {
  const c = canvas(512, 512), g = c.getContext('2d'), r = rng('wood');
  g.fillStyle = '#ebcfa8'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    const x = r() * 512, a = 2 + r() * 5, f = 1, p = r() * 6;
    g.strokeStyle = r() > .45 ? `rgba(150,98,46,${.02 + r() * .06})` : `rgba(255,240,215,${.04 + r() * .09})`; g.lineWidth = .6 + r() * 2.6;
    for (const o of [-512, 0, 512]) { g.beginPath(); for (let y = 0; y <= 512; y += 16) g.lineTo(x + o + Math.sin(y / 512 * TAU * f + p) * a, y); g.stroke(); }
  }
  return c;
}

export function floor(rects, W, H) {
  const k = 150, c = canvas(W * k, H * k), g = c.getContext('2d'), r = rng('floor');
  const pw = .16 * k;
  for (let x = 0, i = 0; x < c.width; x += pw, i++) {
    let y = -r() * 2 * k;
    while (y < c.height) {
      const l = (1.2 + r() * 1.2) * k, t = r();
      g.fillStyle = `hsl(${31 + t * 4},${42 + t * 8}%,${72 + t * 6}%)`; g.fillRect(x, y, pw, l);
      for (let j = 0; j < 9; j++) { g.strokeStyle = `rgba(130,80,36,${.04 + r() * .08})`; g.lineWidth = 1; const q = x + r() * pw; g.beginPath(); g.moveTo(q, y); g.bezierCurveTo(q + r() * 5, y + l / 3, q - r() * 5, y + l * .7, q + 1, y + l); g.stroke(); }
      g.fillStyle = 'rgba(96,58,26,.38)'; g.fillRect(x, y, pw, 1.5); y += l;
    }
    g.fillStyle = 'rgba(96,58,26,.3)'; g.fillRect(x, 0, 1.3, c.height);
  }
  // 家具の足もとの影
  g.filter = 'blur(14px)';
  rects.forEach(([cx, cz, w, d]) => { g.fillStyle = 'rgba(70,42,20,.5)'; g.fillRect((cx - w / 2 + W / 2) * k - 6, (cz - d / 2 + H / 2) * k - 6, w * k + 12, d * k + 12); });
  g.filter = 'none';
  return c;
}

export function sign(text, w = 640, h = 176, o = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = o.bg || '#2c2723'; g.fillRect(0, 0, w, h);
  g.strokeStyle = o.line || '#b99a62'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14);
  g.fillStyle = o.ink || '#f7eedb'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = h * .5; g.font = `700 ${s}px ${SERIF}`; const m = g.measureText(text).width; if (m > w * .84) { s *= w * .84 / m; g.font = `700 ${s}px ${SERIF}`; }
  g.fillText(text, w / 2, h / 2 + s * .03);
  return c;
}

export function popCard(lines) {
  const c = canvas(640, 420), g = c.getContext('2d');
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 640, 420); paper(g, 640, 420, .03);
  g.fillStyle = '#b3402f'; g.font = `600 30px ${SANS}`; g.fillText('ただいまの特集', 54, 82);
  g.fillStyle = '#33271d'; lines.forEach((t, i) => { let s = 82; g.font = `700 ${s}px ${SERIF}`; g.fillText(t, 50, 192 + i * 104); });
  g.strokeStyle = '#d7a13c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(54, 344); g.bezierCurveTo(200, 332, 330, 356, 470, 340); g.stroke();
  return c;
}

export function eventPoster(b0, img = null) {
  if (img) return cover(b0, 420, img);
  const b = dress(b0), c = canvas(420, 596), g = c.getContext('2d');
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 420, 596); g.fillStyle = b.color; g.fillRect(0, 0, 420, 250);
  g.save(); g.beginPath(); g.rect(0, 0, 420, 250); g.clip(); g.translate(95, 10); g.scale(230, 230); (ART[b.motif] || ART.circle)(g, rng(b.id), b.accent, b.ink); g.restore();
  g.fillStyle = '#33271d'; g.textBaseline = 'top'; let y = 274;
  y = wrap(g, b.title, 30, y, 360, 40, 3, `700 34px ${SERIF}`); y += 12;
  const day = b.eventDate ? b.eventDate.replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1月$2日') : '';
  g.fillStyle = '#b3402f'; y = wrap(g, [day, b.eventTime].filter(Boolean).join(' '), 30, y, 360, 32, 2, `700 25px ${SANS}`);
  g.fillStyle = '#5a4a3c'; wrap(g, b.place || '', 30, y + 8, 360, 28, 2, `500 21px ${SANS}`);
  return c;
}

function wrap(g, t, x, y, w, lh, max, font) {
  g.font = font; let line = '', n = 0;
  for (const ch of String(t)) { if (g.measureText(line + ch).width > w) { g.fillText(line, x, y); y += lh; line = ''; if (++n >= max) return y; } line += ch; }
  if (line) { g.fillText(line, x, y); y += lh; }
  return y;
}

// 壁の絵（書林オリジナル: 積み重ねた本と湯気の立つ茶碗）
export function painting() {
  const c = canvas(720, 520), g = c.getContext('2d');
  g.fillStyle = '#efe3cd'; g.fillRect(0, 0, 720, 520); g.fillStyle = '#c9d3bd'; g.fillRect(70, 70, 580, 380);
  g.fillStyle = '#b98a5a'; g.fillRect(70, 366, 580, 84);
  [['#7a4a3a', 190, 330, 260], ['#e3b75c', 206, 296, 228], ['#4d6f78', 182, 260, 250]].forEach(([k, x, y, w]) => { g.fillStyle = k; g.fillRect(x, y, w, 36); g.fillStyle = '#f7efdd'; g.fillRect(x + w - 18, y + 6, 14, 24); });
  g.save(); g.translate(235, 118); g.scale(170, 170); ART.bowl(g, rng('x'), '#8a9a5a', '#fbf4e4'); g.restore();
  g.fillStyle = '#6f8a5a'; for (let i = 0; i < 7; i++) { g.save(); g.translate(540 + (i % 2 ? 24 : -24), 340 - i * 32); g.rotate(i % 2 ? .9 : -.9); leaf(g, 30, '#6f8a5a'); g.restore(); } g.fillRect(537, 130, 5, 240);
  paper(g, 720, 520, .05);
  return c;
}

export function outside() {
  const c = canvas(1024, 512), g = c.getContext('2d'), r = rng('green');
  const s = g.createLinearGradient(0, 0, 0, 512); s.addColorStop(0, '#f3fbf4'); s.addColorStop(.5, '#dcefcf'); s.addColorStop(1, '#b9d79c'); g.fillStyle = s; g.fillRect(0, 0, 1024, 512);
  g.filter = 'blur(16px)';
  for (let i = 0; i < 90; i++) { g.globalAlpha = .25 + r() * .4; const y = r() * 512; dot(g, r() * 1024, y, 18 + r() * 60, ['#9cc97a', '#7fb35d', '#c5e3a4', '#eaf6dc', '#6d9f56'][Math.floor(r() * 5)]); }
  g.filter = 'none'; g.globalAlpha = 1;
  return c;
}

export function arrow() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 11; ring(g, 128, 128, 108); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill();
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = 15; g.beginPath(); g.moveTo(128, 186); g.lineTo(128, 74); g.moveTo(82, 118); g.lineTo(128, 72); g.lineTo(174, 118); g.stroke();
  return c;
}

// 会員の本棚の看板（番号＋名前）
export function shelfSign(no, name, color = '#2c2723', w = 900, h = 190) {
  const c = canvas(w, h), g = c.getContext('2d'), light = lum(color) > .58, ink = light ? '#33271d' : '#f7eedb';
  g.fillStyle = color; g.fillRect(0, 0, w, h); g.strokeStyle = light ? '#b99a62' : '#c9ab74'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 52px ${SERIF}`; g.fillText(no, 88, h / 2 + 2);
  g.globalAlpha = .5; g.fillRect(150, 40, 3, h - 80); g.globalAlpha = 1;
  let s = 84; g.font = `700 ${s}px ${SERIF}`; const m = g.measureText(name).width; if (m > w - 210) { s *= (w - 210) / m; g.font = `700 ${s}px ${SERIF}`; }
  g.fillText(name, 150 + (w - 165) / 2, h / 2 + 3); return c;
}
// ジャンルの看板。長い名前は「・」で2行に分ける
export function genreSign(text, w = 900, h = 190) {
  const c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = '#2c2723'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b99a62'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  const cs = [...text]; let lines = [text];
  if (cs.length > 11) { let cut = 0, best = 99; cs.forEach((q, i) => { const at = q === '・' ? i + 1 : q === '（' ? i : 0, d = Math.abs(at - cs.length / 2); if (at && d < best) { best = d; cut = at; } }); if (cut) lines = [cs.slice(0, cut).join('').replace(/・$/, ''), cs.slice(cut).join('')]; }
  g.fillStyle = '#f7eedb'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = lines.length > 1 ? 66 : 88; g.font = `700 ${s}px ${SERIF}`;
  const m = Math.max(...lines.map(t => g.measureText(t).width)); if (m > w - 70) { s *= (w - 70) / m; g.font = `700 ${s}px ${SERIF}`; }
  lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + 3 + (lines.length > 1 ? (i ? 39 : -39) : 0))); return c;
}
export function card(a, b) {
  const c = canvas(560, 300), g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 560, 300); paper(g, 560, 300, .03);
  g.strokeStyle = '#d7a13c'; g.lineWidth = 5; g.strokeRect(16, 16, 528, 268); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#33271d'; g.font = `700 62px ${SERIF}`; g.fillText(a, 280, 112); g.fillStyle = '#a8322a'; g.font = `700 35px ${SANS}`; const bw = g.measureText(b).width; if (bw > 500) g.font = `700 ${35 * 500 / bw}px ${SANS}`; g.fillText(b, 280, 206); return c;
}
