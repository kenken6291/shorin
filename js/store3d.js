// 3D店内。棚・本・光・移動・本を手に取る動き
import * as THREE from '../vendor/three.module.min.js';
import * as D from './draw.js?v=1.4.0';
import { SHELVES, FEATURE } from './books.js?v=1.4.0';

const W = 10, H = 9, TOP = 3.2, PI = Math.PI;
const BOOK_H = .3, BOOK_W = .211, V3 = THREE.Vector3;

// 立ち位置: p=場所 t=見る先
export const NODES = {
  entrance: { name: '入口', p: [.9, 1.55, 4.1], t: [-.1, 1.22, -2], tall: { p: [.5, 1.55, 4.2], t: [-1.1, 1.12, -1.4] } },
  center:   { name: '店内中央', p: [1.5, 1.5, .5], t: [.7, 1.35, -4.5] },
  feature:  { name: '特集台', p: [-1.7, 1.72, 3.35], t: [-1.7, .72, 1.95] },
  back:     { name: '奥の棚', p: [-2.75, 1.42, -2.2], t: [-3.1, 1.35, -4.3] },
  island:   { name: '中央の棚', p: [-.59, 1.28, 1.05], t: [-.59, .84, -.7] },
  right:    { name: '右の棚', p: [2.5, 1.45, -.3], t: [4.7, 1.3, -.8] },
  event:    { name: 'イベント', p: [3.05, 1.5, -2.5], t: [3.05, 1.55, -4.5] },
  window:   { name: '窓辺', p: [-2.75, 1.4, .3], t: [-5, 1.25, -.5] }
};

// 棚は12台。1台が1ジャンル（みんなの棚では会員1人分）
const BAYS = [
  ...['travel', 'society', 'novel'].map((shelf, i) => ({ shelf, x: -4.36 + i * 1.22, z: -4.33, ry: 0 })),
  ...['science', 'study', 'business', 'comic', 'life'].map((shelf, i) => ({ shelf, x: 4.83, z: -3.24 + i * 1.22, ry: -PI / 2 })),
  ...['art', 'kids'].map((shelf, i) => ({ shelf, x: -1.2 + i * 1.22, z: -.72, ry: 0, low: 1 })),
  ...['magazine', 'other'].map((shelf, i) => ({ shelf, x: -1.2 + i * 1.22, z: -1.06, ry: PI, low: 1 }))
];
// 会員の棚は、1台ずつ正面に立てる位置を用意する
export const BAY_COUNT = BAYS.length;
BAYS.forEach((b, i) => {
  const at = d => { const k = .17 + d, x = b.x + Math.sin(b.ry) * k, z = b.z + Math.cos(b.ry) * k; return [Math.max(x, -4.05), b.low ? 1.12 : 1.4, z]; }, t = [b.x, b.low ? .84 : 1.4, b.z];
  NODES['bay' + i] = { name: '', p: at(b.low ? 1.7 : 1.85), t, bay: true, tall: { p: at(b.low ? 1.65 : 2), t } };
});
const FILL = ['#fbf7ee', '#f6f0e2', '#fffdf7', '#efe6d4', '#fbf7ee', '#fffdf7', '#f4ecdb', '#fbf7ee', '#f3ead8', '#24365e', '#c8372d', '#e7b63c', '#2f6b52', '#a9d0dc', '#e3a3a8', '#6b4a35', '#55606b', '#d9763a', '#cbbfe0', '#34343a'];

// 木部をまとめて1つの形にする（描画を軽くするため）
class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  box(w, h, d, m, color = '#ffffff') {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, base = this.p.length / 3;
    const v = new V3(), nm = new THREE.Matrix3().getNormalMatrix(m), c = new THREE.Color(color), off = (Math.abs(Math.sin(base * 12.9)) * 7) % 1;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, k).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      const f = Math.floor(k / 4), [a, b] = f < 2 ? [d, h] : f < 4 ? [w, d] : [w, h];
      const s = uv.getX(k) * a, t = uv.getY(k) * b; // 木目は長い辺に沿わせる
      a > b ? this.u.push(t * .9 + off, s * .55 + off) : this.u.push(s * .9 + off, t * .55 + off);
      this.c.push(c.r, c.g, c.b);
    }
    for (const k of g.index.array) this.i.push(k + base);
    g.dispose();
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
}

function bookGeometry() { // 面の組: 0=正面 1=左右 2=天地と奥
  const g = new THREE.BoxGeometry(1, 1, 1), a = [...g.index.array], q = i => a.slice(i * 6, i * 6 + 6);
  g.setIndex([...q(4), ...q(0), ...q(1), ...q(2), ...q(3), ...q(5)]); g.clearGroups();
  g.addGroup(0, 6, 0); g.addGroup(6, 12, 1); g.addGroup(18, 18, 2); return g;
}
const tex = (c, aniso = 4) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const mat4 = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);

export class Store {
  constructor(el, heroEl, cb) {
    this.el = el; this.heroEl = heroEl; this.cb = cb;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.r = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.17;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#efe2ca');
    this.cam = new THREE.PerspectiveCamera(55, 1, .05, 40); this.cam.rotation.order = 'YXZ';
    this.pick = []; this.arrows = []; this.anims = []; this.zoom = 1; this.node = 'entrance'; this.dirty = true;
    this.geo = bookGeometry(); this.page = new THREE.MeshLambertMaterial({ color: '#f4ead6' });
    this.build(); this.lights(); this.heroSetup(); this.place('entrance'); this.input(); this.resize();
    addEventListener('resize', () => this.resize());
    const loop = t => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop);
  }

  /* ---------- 店をつくる ---------- */
  build() {
    const S = this.scene, wt = tex(D.wood(), 8); wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    const wood = this.wood = new THREE.MeshLambertMaterial({ map: wt, vertexColors: true });
    const wall = new THREE.MeshLambertMaterial({ color: '#f8efdf' }), black = new THREE.MeshLambertMaterial({ color: '#2a2826' });
    const B = new Batch(), blocks = this.blocks = [];
    const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; S.add(o); blocks.push(o); return o; };

    // 床・壁・天井
    const rects = [...BAYS.map(b => [b.x, b.z, b.ry && b.ry !== PI ? .36 : 1.22, b.ry && b.ry !== PI ? 1.22 : .36]), [-1.7, 1.95, 1.5, .95], [-4.78, -.2, .4, 6.3], [1.35, -3.75, .42, .42]];
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: tex(D.floor(rects, W, H), 8) }));
    this.floor.rotation.x = -PI / 2; this.floor.receiveShadow = true; S.add(this.floor);
    box(W, .1, H, 0, TOP + .05, 0, new THREE.MeshLambertMaterial({ color: '#fbf5ea' }));
    box(W, TOP, .1, 0, TOP / 2, -H / 2 - .05, wall); box(W, TOP, .1, 0, TOP / 2, H / 2 + .05, wall); box(.1, TOP, H, W / 2 + .05, TOP / 2, 0, wall);
    // 左の壁と大きな窓
    const z0 = -3.35, z1 = 2.95, y0 = .72, y1 = 2.95, zc = (z0 + z1) / 2, x = -W / 2 - .05;
    box(.1, y0, H, x, y0 / 2, 0, wall); box(.1, TOP - y1, H, x, (TOP + y1) / 2, 0, wall);
    box(.1, y1 - y0, z0 + H / 2, x, (y0 + y1) / 2, (z0 - H / 2) / 2, wall); box(.1, y1 - y0, H / 2 - z1, x, (y0 + y1) / 2, (z1 + H / 2) / 2, wall);
    for (let i = 0; i <= 5; i++) box(.07, y1 - y0, .06, x, (y0 + y1) / 2, z0 + (z1 - z0) * i / 5, black);
    [y0, 2.28, y1].forEach(y => box(.07, .06, z1 - z0, x, y, zc, black));
    this.view = new THREE.Mesh(new THREE.PlaneGeometry(15, 7.5), new THREE.MeshBasicMaterial({ map: tex(D.outside()), toneMapped: false }));
    this.view.rotation.y = PI / 2; this.view.position.set(-8.4, 1.9, -.6); S.add(this.view);

    // 棚
    this.rows = []; const filler = [];
    for (const b of BAYS) this.bay(B, b, filler);
    this.sill(B, filler);
    // 特集台
    const T = [-1.7, 1.95];
    B.box(1.5, .05, .95, mat4(T[0], .72, T[1])); B.box(1.38, .09, .83, mat4(T[0], .65, T[1]), '#e8d6b8'); B.box(1.3, .04, .75, mat4(T[0], .18, T[1]));
    [[-.68, -.4], [.68, -.4], [-.68, .4], [.68, .4]].forEach(([a, c]) => B.box(.06, .7, .06, mat4(T[0] + a, .35, T[1] + c)));
    // イベント掲示板
    const cork = box(1.62, 1.18, .03, 3.05, 1.5, -4.47, new THREE.MeshLambertMaterial({ color: '#c79a63' })); cork.castShadow = false;
    [[0, .61, 1.7, .05], [0, -.61, 1.7, .05], [-.83, 0, .05, 1.26], [.83, 0, .05, 1.26]].forEach(([a, c, w, h]) => B.box(w, h, .06, mat4(3.05 + a, 1.5 + c, -4.46)));
    this.woodMesh = B.mesh(wood); S.add(this.woodMesh); blocks.push(this.woodMesh);
    this.fillers(filler);

    // 看板（押すとその棚へ）
    BAYS.forEach((b, i) => {
      const p = new V3(0, b.low ? 1.51 : 2.045, b.low ? .1 : .2).applyMatrix4(mat4(b.x, 0, b.z, b.ry));
      this.board('', .84, p, b.ry, 'bay' + i, false, { h: .177, c: D.genreSign(SHELVES.find(q => q.id === b.shelf).name) });
    });
    this.board('イベント', .6, new V3(3.05, 2.3, -4.44), 0, 'event');
    this.board('ビジネス・経済', 1.02, new V3(3.55, 2.62, -1.6), 0, 'business', true);

    // 絵・植物・照明
    B.i = []; const fr = new Batch(); fr.box(1.02, .76, .04, mat4(.55, 1.78, -4.48)); S.add(fr.mesh(wood));
    const art = new THREE.Mesh(new THREE.PlaneGeometry(.94, .68), new THREE.MeshLambertMaterial({ map: tex(D.painting()) })); art.position.set(.55, 1.78, -4.455); art.receiveShadow = true; S.add(art);
    this.plant(1.35, 0, -3.75, 1, 'p1'); this.plant(-4.72, .74, 2.35, .42, 'p2'); this.outsideLeaves();
    this.pendant(-3.3, 2.32, .9); this.pendant(-3.3, 2.32, -1.5);
    const rail = [.4, 2.6]; rail.forEach(rx => { box(.03, .03, 6, rx, TOP - .03, -.8, black).castShadow = false; [-2.8, -1, .8].forEach(z => this.spot(rx, z, black)); });
    this.feature = T;

    // 床の移動マーク
    const at = tex(D.arrow());
    for (const [id, n] of Object.entries(NODES)) {
      if (n.bay) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.46, .46), new THREE.MeshBasicMaterial({ map: at, transparent: true, depthWrite: false, toneMapped: false, opacity: .95 }));
      m.rotation.order = 'YXZ'; m.position.set(n.p[0], .012, n.p[2]); m.userData = { go: id }; S.add(m); this.arrows.push(m);
    }
  }

  bay(B, b, filler) {
    const w = 1.2, d = .34, h = b.low ? 1.4 : 2.56, M = (x, y, z) => mat4(b.x, 0, b.z, b.ry).multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    const dark = '#d2b48a', soft = '#f1dfc2';
    B.box(.035, h, d, M(-w / 2, h / 2, 0)); B.box(.035, h, d, M(w / 2, h / 2, 0)); B.box(w, h, .02, M(0, h / 2, -d / 2 + .01), dark);
    B.box(w + .035, .035, d + .01, M(0, h, 0));
    const ys = b.low ? [.12, .54, .96] : [.76, 1.16, 1.56];
    ys.forEach(y => B.box(w, .03, d, M(0, y - .015, 0)));
    if (b.low) B.box(w, .1, d - .03, M(0, .05, 0), soft);
    else {
      [-.292, .292].forEach(x => B.box(.575, .66, .02, M(x, .39, d / 2 - .012))); B.box(w, .06, d - .04, M(0, .03, 0), soft);
      [-.04, .04].forEach(x => B.box(.012, .06, .02, M(x, .52, d / 2 + .004), '#7d6243'));
      B.box(w, .19, .02, M(0, 2.045, d / 2 - .012)); B.box(w, .03, d, M(0, 1.945, 0)); B.box(w, .03, d, M(0, 2.155, 0));
      this.fillRow(filler, b, 2.17, -.57, .57, d);
    }
    ys.forEach((y, i) => this.rows.push({ b, y, d, i, rank: [1, 0, 2].indexOf(i) }));
  }

  // 窓の下の低い棚
  sill(B, filler) {
    const b = { x: -4.8, z: -.2, ry: PI / 2 };
    const M = (x, y, z) => mat4(b.x, 0, b.z, b.ry).multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    B.box(6.3, .04, .4, M(0, .7, 0)); B.box(6.3, .7, .02, M(0, .35, -.18), '#d2b48a'); B.box(6.3, .05, .36, M(0, .2, 0));
    for (let i = 0; i <= 5; i++) B.box(.035, .7, .38, M(-3.13 + i * 1.252, .35, 0));
    for (let i = 0; i < 5; i++) this.fillRow(filler, b, .227, -3.09 + i * 1.252, -1.92 + i * 1.252, .36);
  }

  fillRow(out, b, y, x0, x1, d) {
    const r = D.rng(b.x + '/' + b.z + '/' + y.toFixed(2) + '/' + x0.toFixed(2)); let x = x0;
    while (x < x1 - .022) { const w = Math.min(.022 + r() * .024, x1 - x), h = .225 + r() * .085; out.push({ b, x: x + w / 2, y: y + h / 2, z: d / 2 - .13 - r() * .012, w: w * .96, h, c: FILL[Math.floor(r() * FILL.length)] }); x += w; }
  }

  fillers(list) {
    const side = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const m = new THREE.InstancedMesh(this.geo, [new THREE.MeshLambertMaterial({ map: tex(D.fillerSpine()) }), side, side], list.length);
    const c = new THREE.Color(), s = new THREE.Matrix4();
    list.forEach((f, i) => { m.setMatrixAt(i, mat4(f.b.x, 0, f.b.z, f.b.ry).multiply(new THREE.Matrix4().makeTranslation(f.x, f.y, f.z)).multiply(s.makeScale(f.w, f.h, .2))); m.setColorAt(i, c.set(f.c)); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.wall = true; this.scene.add(m); return m;
  }

  board(text, w, p, ry, shelf, hang, own) {
    const h = own ? own.h : w * .275, black = new THREE.MeshLambertMaterial({ color: '#2c2723' }), face = new THREE.MeshLambertMaterial({ map: tex(own ? own.c : D.sign(text), 8), emissive: '#ffffff', emissiveIntensity: .12 }); face.emissiveMap = face.map;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .025), [black, black, black, black, face, hang ? face : black]); m.position.copy(p); m.rotation.y = ry; m.castShadow = true; m.userData = { go: shelf }; if (own && own.g) { m.userData.shelfNo = own.no; own.g.add(m); if (hang) [-.42, .42].forEach(k => { const l = TOP - p.y - h / 2, o = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, l), black); o.position.set(p.x + k * w, TOP - l / 2, p.z); own.g.add(o); }); return m; } this.scene.add(m); (this.genreSigns = this.genreSigns || []).push(m); this.signs = this.genreSigns;
    if (hang) [-.42, .42].forEach(k => { const l = TOP - p.y - h / 2, o = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, l), black); o.position.set(p.x + k * w, TOP - l / 2, p.z); m.attach(o); });
  }

  leafGeo() {
    if (this._lg) return this._lg;
    const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(.34, .42, 0, 1); s.quadraticCurveTo(-.34, .42, 0, 0);
    const g = new THREE.ShapeGeometry(s, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getY(i), 2) * .22 - Math.abs(p.getX(i)) * .45); g.computeVertexNormals(); return this._lg = g;
  }

  plant(x, y, z, s, seed) {
    const r = D.rng(seed), G = new THREE.Group(), pot = [[0, 0], [.13, 0], [.19, .08], [.205, .2], [.18, .32], [.165, .33], [.155, .29], [0, .28]].map(a => new THREE.Vector2(...a));
    const pm = new THREE.Mesh(new THREE.LatheGeometry(pot, 28), new THREE.MeshLambertMaterial({ color: '#efe9dd', side: 2 })); G.add(pm);
    const leaves = [], stem = new THREE.MeshLambertMaterial({ color: '#7a5a3c' });
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * PI * 2 + r(), l = .26 + r() * .3, top = 1.05 + r() * .62;
      const c = new THREE.CatmullRomCurve3([new V3(Math.cos(a) * .04, .28, Math.sin(a) * .04), new V3(Math.cos(a) * l * .35, top * .55, Math.sin(a) * l * .35), new V3(Math.cos(a) * l, top, Math.sin(a) * l)]);
      G.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, .008, 5), stem));
      for (let k = 0; k < 28; k++) { const t = .26 + k / 28 * .74, p = c.getPoint(t), e = new THREE.Euler(.55 + r() * .7, k * 2.4 + r(), 0, 'YXZ'); leaves.push([p, e, .13 + r() * .09, r()]); }
    }
    G.position.set(x, y, z); G.scale.setScalar(s); G.updateMatrixWorld(true); this.scene.add(G);
    this.leaves(leaves.map(([p, e, k, q]) => [p.applyMatrix4(G.matrixWorld), e, k * s, q])); G.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  }

  leaves(list) {
    const m = new THREE.InstancedMesh(this.leafGeo(), new THREE.MeshLambertMaterial({ side: 2 }), list.length), c = new THREE.Color(), q = new THREE.Quaternion(), M = new THREE.Matrix4();
    list.forEach(([p, e, k, t], i) => { m.setMatrixAt(i, M.compose(p, q.setFromEuler(e), new V3(k, k, k))); m.setColorAt(i, c.setHSL(.27 + t * .06, .34 + t * .12, .25 + t * .16)); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
  }

  outsideLeaves() { // 窓の外の枝。床に葉の影を落とす
    const r = D.rng('branch'), out = [];
    for (let i = 0; i < 9; i++) { const z = -4 + i * .95 + r() * .4, len = .7 + r() * 1.2, x = -5.6 - r() * .7; for (let k = 0; k < 20; k++) out.push([new V3(x + Math.sin(k) * .05, 3.4 - k / 20 * len, z + Math.sin(k * .35 + i) * .1), new THREE.Euler(PI * .72 + r() * .6, r() * 6, 0, 'YXZ'), .13 + r() * .08, r()]); }
    this.leaves(out);
  }

  pendant(x, y, z) {
    const g = new THREE.LatheGeometry([[.02, .2], [.045, .19], [.07, .13], [.2, .03], [.205, 0]].map(a => new THREE.Vector2(...a)), 32);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#2f6b4d', roughness: .35, side: 2 })); m.position.set(x, y, z); m.castShadow = true;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, TOP - y - .2), new THREE.MeshBasicMaterial({ color: '#2a2826' })); c.position.set(x, (TOP + y + .2) / 2, z);
    const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff3cf' })); b.position.set(x, y + .045, z); this.scene.add(m, c, b);
  }
  spot(x, z, mat) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.042, .05, .15, 16), mat); m.position.set(x, TOP - .15, z); m.rotation.set(.35, 0, x > 1 ? -.7 : .5); this.scene.add(m); }

  lights() {
    this.scene.add(new THREE.HemisphereLight('#fff7ea', '#ecd6b4', 1.8)); this.scene.add(new THREE.AmbientLight('#ffeed6', .35));
    const s = new THREE.DirectionalLight('#ffe2ad', 4.1); s.position.set(-9.5, 6.4, 3.4); s.target.position.set(.4, 0, -.9); s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -6.5, right: 6.5, top: 5.5, bottom: -5.5, near: 1, far: 22 }); s.shadow.bias = -.0006; s.shadow.normalBias = .02; s.shadow.radius = 3; this.scene.add(s, s.target);
    const f = new THREE.DirectionalLight('#fff1da', .55); f.position.set(2, 3, 6); this.scene.add(f);
    const g = new THREE.DirectionalLight('#fff1da', .5); g.position.set(-3, 2, -1); this.scene.add(g);
  }

  /* ---------- 本を並べる ---------- */
  setBooks(list, view = { mode: 'genre' }) {
    const member = this.member = view.mode === 'member';
    if (this.shelfGroup) { this.scene.remove(this.shelfGroup); this.shelfGroup.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m !== this.page && !m.userData.keep) { m.map && m.map.dispose(); m.dispose(); } }); if (o.isInstancedMesh) o.dispose(); }); }
    const G = this.shelfGroup = new THREE.Group(); this.scene.add(G); this.pick = []; this.meshOf = {};
    const filler = []; this.genreSigns.forEach(m => { m.visible = !member || m.userData.go === 'event'; }); this.signs = this.genreSigns.filter(m => m.visible);
    if (member) this.memberBays(G, list, view); else for (const s of BAYS.map(b => b.shelf)) {
      const books = list.filter(b => b.shelf === s && b.type !== 'event').sort((a, b) => (a.sample ? 1 : 0) - (b.sample ? 1 : 0));
      const rows = this.rows.filter(r => r.b.shelf === s).sort((a, b) => a.rank - b.rank), pack = books.length > 18; // 多いときは飾りの本をやめて詰めて並べる
      const show = books.slice(0, 60), use = Math.min(3, Math.max(1, Math.ceil(show.length / 6))); let k = 0;
      rows.forEach((row, i) => { const n = i < use ? Math.ceil((show.length - k) / (use - i)) : 0; this.fillShelf(G, pack ? null : filler, row, show.slice(k, k + n)); k += n; });
    }
    // 特集台（平積み）
    const by = id => list.find(b => b.id === id), feat = FEATURE.ids.map(by).filter(Boolean), [tx, tz] = this.feature;
    const fresh = member ? list.filter(b => !b.sample && b.type !== 'event' && b.shelfNo).slice(-6).reverse() : [];
    const flat = fresh.length ? fresh : feat.length ? feat : list.filter(b => b.type !== 'event').slice(0, 6);
    flat.forEach((b, i) => {
      const cx = tx - .32 + (i % 3) * .34, cz = tz - .13 + Math.floor(i / 3) * .36, n = 2 + (i * 7) % 4, r = D.rng(b.id);
      for (let j = 0; j < n; j++) { const top = j === n - 1, m = this.book(b, top ? 'cover' : 'plain', BOOK_W, BOOK_H, .034); m.rotation.set(-PI / 2, 0, (r() - .5) * (top ? .14 : .08)); m.position.set(cx, .745 + .017 + j * .034, cz); G.add(m); }
    });
    const pop = new THREE.Mesh(new THREE.BoxGeometry(.42, .275, .008), [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshLambertMaterial(i === 4 ? { map: tex(D.popCard(fresh.length ? ['新しく', '並んだ本'] : FEATURE.title)) } : { color: '#fffaf0' })));
    pop.position.set(tx - .44, .9, tz - .4); pop.rotation.set(-.16, .1, 0); pop.castShadow = true; pop.userData = { go: 'feature' }; G.add(pop); this.pick.push(pop);
    // 窓辺（面陳列）: 会員が登録した本を優先
    const face = [...list.filter(b => !b.sample && b.type !== 'event'), ...list.filter(b => b.sample && b.face)].slice(0, 7);
    face.forEach((b, i) => { const m = this.book(b, 'cover', BOOK_W, BOOK_H, .03); m.rotation.set(0, PI / 2, 0, 'YXZ'); m.rotation.x = -.24; m.position.set(-4.76, .885, -2.75 + i * .56 + (i > 3 ? .5 : 0)); G.add(m); });
    // イベント掲示板
    const ev = list.filter(b => b.type === 'event').slice(0, 6);
    if (!ev.length) ev.push({ id: '', title: 'イベントのチラシを貼れます', place: '写真を撮るだけで登録できます', color: '#5d7f86', accent: '#e8d49a', motif: 'leaves', empty: true });
    ev.forEach((b, i) => {
      const n = ev.length, col = Math.min(n, 3), big = n <= 3, h = big ? .72 : .5, w = h * .705, cx = (i % 3 - (Math.min(n - Math.floor(i / 3) * 3, 3) - 1) / 2) * (big ? .53 : .46), cy = big ? 0 : (i < 3 ? .28 : -.28);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex(D.eventPoster(b), 8) })); m.position.set(3.05 + cx, 1.5 + cy, -4.445); m.rotation.z = (i % 2 ? .012 : -.014);
      m.userData = b.empty ? { act: 'addEvent' } : { book: b, kind: 'cover' }; m.receiveShadow = true; G.add(m); this.pick.push(m); if (!b.empty) { this.meshOf[b.id] = m; this.applyCover(b, m, true); }
      const pin = new THREE.Mesh(this._pin || (this._pin = new THREE.SphereGeometry(.013, 10, 8)), this._pinM || (this._pinM = Object.assign(new THREE.MeshLambertMaterial({ color: '#b3402f' }), { userData: { keep: true } }))); pin.position.set(3.05 + cx, 1.5 + cy + h / 2 - .03, -4.436); G.add(pin);
    });
    if (filler.length) G.add(this.fillers(filler));
    this.r.shadowMap.needsUpdate = true; this.dirty = true;
  }

  // 会員の棚: BAYS の1台が1人分。view.shelves は 番号→棚
  memberBays(G, list, view) {
    const base = view.page * BAYS.length, rs = this.board('', 1.02, new V3(3.55, 2.62, -1.6), 0, '', true, { h: .2805, g: G, c: D.sign('第' + (view.page + 1) + '室') });
    rs.userData = { act: 'roomList' }; this.signs = this.signs.concat(rs);
    BAYS.forEach((b, i) => {
      const no = base + i + 1; if (no > view.max) return;
      const s = view.shelves.get(no), o = mat4(b.x, 0, b.z, b.ry), at = (x, y, z) => new V3(x, y, z).applyMatrix4(o);
      const sg = this.board('', .84, at(0, b.low ? 1.51 : 2.045, b.low ? .1 : .2), b.ry, 'bay' + i, false, { h: .177, no, g: G, c: D.shelfSign(no, s ? s.open ? s.name : '準備中' : '空き棚', s ? s.open ? s.color || undefined : '#8a7862' : '#d9c39c') });
      this.signs = this.signs.concat(sg);
      const rows = this.rows.filter(r => r.b === b).sort((p, q) => q.y - p.y), books = s ? list.filter(k => k.shelfNo === no && k.type !== 'event') : [];
      const say = !s ? no === view.wish ? ['申請中です', '承認をお待ちください', 'myShelf'] : ['空いています', view.me ? '押すと、利用を申請できます' : '会員になると申請できます', 'claim'] : s.open && s.closed && !books.length && !s.mine ? ['ただいま時間外', s.state === 'soon' ? s.next : s.when, 'shelfInfo'] : s.mine && !books.length ? ['ようこそ', '押すと、本を置けます', 'add'] : null;
      if (say) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(.5, .268, .01), [0, 1, 2, 3, 4, 5].map(k => new THREE.MeshLambertMaterial(k === 4 ? { map: tex(D.card(say[0], say[1]), 8) } : { color: '#fffaf0' })));
        m.position.copy(at(0, rows[1].y + .14, .08)); m.rotation.set(-.12, b.ry, 0, 'YXZ'); m.castShadow = true; m.userData = { act: say[2], no }; G.add(m); this.pick.push(m);
      }
      if (!books.length) return;
      // 上の段から順に。表紙を見せる本が多くて入りきらないときは、背表紙に替える
      const use = Math.min(3, Math.max(1, Math.ceil(books.length / 5))); let k = 0;
      rows.slice(use < 3 && !b.low ? 1 : 0).slice(0, use).forEach((row, j) => { const n = Math.ceil((books.length - k) / (use - j)); this.fillShelf(G, null, row, books.slice(k, k + n)); k += n; });
    });
  }

  fillShelf(G, filler, row, books) {
    const { b, y, d } = row, seed = D.rng(b.x + y + b.z), L = -.57, R = .57, items = []; let need = 0;
    const thin = k => .046 + D.rng(k.id)() * .014, wide = BOOK_W + .012, room = R - L;
    if (!filler) { // 会員の棚は、必ず全冊並べる
      need = books.reduce((t, k) => t + thin(k), 0); let left = room - need;
      for (const k of books) { const f = k.face && left >= wide - thin(k); if (f) left -= wide - thin(k); items.push([k, f, f ? wide : thin(k)]); }
      const sum = items.reduce((t, q) => t + q[2], 0); if (sum > room) items.forEach(q => { q[2] *= room / sum; }); need = Math.min(sum, room);
    } else for (const k of books) { const f = k.face, w = f ? wide : thin(k); if (need + w > room) break; need += w; items.push([k, f, w]); }
    if (!items.length) return filler && this.fillRow(filler, b, y, L, R, d);
    let x = filler ? L + (R - L - need) * (.3 + seed() * .4) : L; if (filler) this.fillRow(filler, b, y, L, x, d);
    for (const [k, f, w] of items) {
      const h = f ? BOOK_H : .272 + D.rng(k.id + 'h')() * .03, m = this.book(k, f ? 'cover' : 'spine', f ? BOOK_W : w - .002, h, f ? .03 : BOOK_W);
      const o = new V3(x + w / 2, y + h / 2, f ? d / 2 - .02 : d / 2 - BOOK_W / 2 - .008); m.position.copy(o.applyMatrix4(mat4(b.x, 0, b.z, b.ry))); m.rotation.set(0, b.ry, 0, 'YXZ'); if (f) m.rotation.x = -.05; G.add(m); x += w;
    }
    if (filler) this.fillRow(filler, b, y, x, R, d);
  }

  // 正面(+z)に、表紙または背表紙が来る箱
  book(b, kind, w, h, t) {
    const v = D.dress(b), side = new THREE.MeshLambertMaterial({ color: v.color });
    const front = kind === 'plain' ? side : new THREE.MeshLambertMaterial({ map: tex(kind === 'cover' ? D.cover(b, this.touch ? 300 : 400) : D.spine(b), 8) });
    const m = new THREE.Mesh(this.geo, [front, side, this.page]); m.scale.set(w, h, t); m.castShadow = m.receiveShadow = true; m.userData = { book: b, kind: kind === 'spine' ? 'spine' : 'cover', w, h, t }; this.pick.push(m);
    if (kind !== 'plain' && (!this.meshOf[b.id] || kind === 'spine')) this.meshOf[b.id] = m;
    if (kind === 'cover') this.applyCover(b, m); return m;
  }

  applyCover(b, m, poster) {
    if (!b.hasCover) return;
    this.cb.getCover(b).then(img => { if (!img || !m.parent) return; const mt = poster ? m.material : m.material[0]; mt.map.dispose(); mt.map = tex(D.cover(b, this.touch ? 300 : 400, img), 8); this.dirty = true; }).catch(() => {});
  }

  setView(video) { const t = new THREE.VideoTexture(video); t.colorSpace = THREE.SRGBColorSpace; this.view.material.map = t; this.view.material.needsUpdate = true; this.video = video; }

  /* ---------- 移動と視点 ---------- */
  aim(id) { const b = NODES[id], n = innerWidth / innerHeight < .8 && b.tall || b, d = new V3(...n.t).sub(new V3(...n.p)); return { p: new V3(...n.p), yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; }
  place(id) { const a = this.aim(id); this.node = id; this.cam.position.copy(a.p); this.yaw = a.yaw; this.pitch = a.pitch; this.look(); }
  look() { this.cam.rotation.set(this.pitch, this.yaw, 0); this.updateArrows(); this.dirty = true; }
  updateArrows() {
    for (const a of this.arrows) { const dx = a.position.x - this.cam.position.x, dz = a.position.z - this.cam.position.z, l = Math.hypot(dx, dz); a.visible = a.userData.go !== this.node && l > .7 && l < 5.4; a.rotation.set(-PI / 2, Math.atan2(-dx, -dz), 0); }
  }
  goTo(id) {
    const g = BAYS.findIndex(b => b.shelf === id); if (g >= 0) id = 'bay' + g; // ジャンル名でも呼べる
    if (!NODES[id] || this.hero) return Promise.resolve();
    const a = this.aim(id), p0 = this.cam.position.clone(), y0 = this.yaw, q0 = this.pitch, z0 = this.zoom; let dy = a.yaw - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.node = id; this.cb.onMove && this.cb.onMove(id);
    return this.anim(this.calm ? 1 : 700 + p0.distanceTo(a.p) * 170, t => { const e = ease(t); this.cam.position.lerpVectors(p0, a.p, e); this.yaw = y0 + dy * e; this.pitch = q0 + (a.pitch - q0) * e; this.zoom = z0 + (1 - z0) * e; this.fov(); this.look(); }, 'move');
  }
  anim(ms, fn, key) { this.anims = this.anims.filter(a => a.key !== key || !key); return new Promise(ok => this.anims.push({ t0: performance.now(), ms, fn, ok, key })); }

  fov() { const p = this.cam.aspect < .8; this.cam.fov = (p ? 72 : 52) / this.zoom; this.cam.updateProjectionMatrix(); }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.touch ? 2 : 1.75);
    for (const r of [this.r, this.hr]) { r.setPixelRatio(d); r.setSize(w, h, false); }
    this.cam.aspect = this.hcam.aspect = w / h; this.fov(); this.dirty = this.hdirty = true; if (this.hero && this.hero.open) this.settle();
  }

  input() {
    const e = this.el, pts = new Map(); let moved = 0, pinch = 0, hover = null;
    const ndc = (x, y) => new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2);
    const ray = new THREE.Raycaster();
    const hit = (x, y) => { ray.setFromCamera(ndc(x, y), this.cam); const l = [...this.pick, ...this.signs, ...this.arrows.filter(a => a.visible), ...this.blocks, this.floor]; return ray.intersectObjects(l, false)[0]; };
    const find = (x, y) => { const good = h => h && (h.object.userData.book || h.object.userData.go || h.object.userData.act); let h = hit(x, y); if (good(h) || !this.touch) return h; for (const [a, b] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) { const k = hit(x + a, y + b); if (good(k)) return k; } return h; };
    e.addEventListener('pointerdown', v => { try { e.setPointerCapture(v.pointerId); } catch (_) {} pts.set(v.pointerId, [v.clientX, v.clientY]); if (pts.size === 1) moved = 0; else { moved = 99; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    e.addEventListener('pointermove', v => {
      const o = pts.get(v.pointerId);
      if (!o) { if (v.pointerType === 'mouse' && !this.hero) { const h = find(v.clientX, v.clientY), u = h && h.object.userData, m = u && u.book && u.kind === 'spine' ? h.object : null; e.style.cursor = u && (u.book || u.go || u.act) ? 'pointer' : 'grab'; if (m !== hover) { this.nudge(hover, 0); this.nudge(m, 1); hover = m; } this.cb.onHover(u && u.book ? u.book : null, v.clientX, v.clientY); } return; }
      const dx = v.clientX - o[0], dy = v.clientY - o[1]; pts.set(v.pointerId, [v.clientX, v.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoomBy(q / pinch); pinch = q; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; e.style.cursor = 'grabbing';
      const k = this.cam.fov * PI / 180 / innerHeight; this.yaw += dx * k; this.pitch = Math.max(-1.1, Math.min(.8, this.pitch + dy * k)); this.look();
    });
    const up = v => { if (!pts.delete(v.pointerId)) return; e.style.cursor = 'grab'; if (v.type !== 'pointerup' || moved >= 7 || pts.size) return; const h = find(v.clientX, v.clientY); if (!h) return; const u = h.object.userData; this.cb.onHover(null); if (u.book) this.cb.onBook(u.book, h.object); else if (u.act) this.cb.onAct(u.act, u.no); else if (u.shelfNo && u.go === this.node) this.cb.onShelf(u.shelfNo); else if (u.go) this.goTo(u.go); else if (h.object === this.woodMesh) { let best = -1, bd = .8; BAYS.forEach((b, i) => { const q = Math.hypot(b.x - h.point.x, b.z - h.point.z); if (q < bd) { bd = q; best = i; } }); if (best >= 0 && this.node !== 'bay' + best) this.goTo('bay' + best); } else if (h.object === this.floor) { let best, bd = 1.1; for (const [id, n] of Object.entries(NODES)) { const q = Math.hypot(n.p[0] - h.point.x, n.p[2] - h.point.z); if (q < bd && id !== this.node) { bd = q; best = id; } } if (best) this.goTo(best); } };
    e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('pointerleave', () => this.cb.onHover(null));
    e.addEventListener('wheel', v => { v.preventDefault(); this.zoomBy(Math.exp(-v.deltaY * .0012)); }, { passive: false });
    e.addEventListener('keydown', v => { const s = .12, k = { ArrowLeft: () => this.yaw += s, ArrowRight: () => this.yaw -= s, ArrowUp: () => this.pitch = Math.min(.8, this.pitch + s * .6), ArrowDown: () => this.pitch = Math.max(-1.1, this.pitch - s * .6), '+': () => this.zoomBy(1.1), '-': () => this.zoomBy(.9) }[v.key]; if (k) { v.preventDefault(); k(); this.look(); } });
    // 手に取った本を指で回す
    let hp = null; const he = this.heroEl;
    he.addEventListener('pointerdown', v => { hp = [v.clientX, v.clientY]; he.setPointerCapture(v.pointerId); });
    he.addEventListener('pointermove', v => { if (!hp || !this.hero || !this.hero.open) return; this.hero.ry += (v.clientX - hp[0]) * .009; this.hero.rx = Math.max(-.7, Math.min(.7, this.hero.rx + (v.clientY - hp[1]) * .006)); hp = [v.clientX, v.clientY]; this.settle(); });
    ['pointerup', 'pointercancel'].forEach(t => he.addEventListener(t, () => hp = null));
  }
  zoomBy(k) { this.zoom = Math.max(.85, Math.min(2.6, this.zoom * k)); this.fov(); this.dirty = true; }
  nudge(m, on) { if (!m || !m.parent) return; if (!m.userData.home) m.userData.home = m.position.clone(); const a = m.position.clone(), to = m.userData.home.clone().add(new V3(0, 0, on ? .05 : 0).applyQuaternion(m.quaternion)); this.anim(140, t => { m.position.lerpVectors(a, to, t); this.dirty = true; }, m.uuid); }

  /* ---------- 本を手に取る ---------- */
  heroSetup() {
    this.hr = new THREE.WebGLRenderer({ canvas: this.heroEl, antialias: true, alpha: true }); this.hr.toneMapping = THREE.NeutralToneMapping; this.hr.toneMappingExposure = 1.12;
    this.hs = new THREE.Scene(); this.hcam = new THREE.PerspectiveCamera(50, 1, .05, 40); this.hs.add(new THREE.HemisphereLight('#fffaf0', '#cdb18a', 2.4)); const l = this.hl = new THREE.DirectionalLight('#fff0d2', 1.7); this.hs.add(l, l.target);
  }
  target() { // 手に取ったときの位置（横長=左、縦長=上）
    const c = this.cam, tall = c.aspect < .8, hh = Math.tan(c.fov * PI / 360), frac = tall ? .33 : .68, wide = tall ? 1 : Math.min(1, (c.aspect * .56) / (frac * .85));
    const dist = BOOK_H / (2 * hh * frac * wide), x = tall ? 0 : -.36, y = tall ? .5 : -.02;
    return new V3(x * dist * hh * c.aspect, y * dist * hh, -dist).applyQuaternion(c.quaternion).add(c.position);
  }
  settle() { const h = this.hero; h.g.position.copy(this.target()); h.g.quaternion.copy(this.cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rx, h.ry, 0))); this.hdirty = true; }
  async open(b, mesh) {
    if (this.hero) return; mesh = mesh || this.meshOf[b.id] || null;
    this.anims = this.anims.filter(a => a.key !== 'move'); this.fov();
    const u = mesh ? mesh.userData : { kind: 'cover' }, th = .034, mk = c => new THREE.MeshLambertMaterial({ map: tex(c, 8) }), page = new THREE.MeshLambertMaterial({ color: '#f4ead6' });
    const cv = b.type === 'event' ? D.eventPoster(b) : D.cover(b, 720), mats = b.type === 'event' ? [page, page, page, page, mk(cv), page] : [mk(D.spine(b)), page, page, page, mk(cv), mk(D.backCover(b))]; // 右とじ: 背は表紙の右側
    const g = new THREE.Mesh(new THREE.BoxGeometry(BOOK_W, BOOK_H, b.type === 'event' ? .002 : th), mats); this.hs.add(g);
    if (b.hasCover) this.cb.getCover(b).then(img => { if (img && this.hero && this.hero.g === g) { mats[4].map.dispose(); mats[4].map = tex(D.cover(b, 720, img), 8); this.hdirty = true; } }).catch(() => {});
    const p0 = new V3(), q0 = new THREE.Quaternion(), n = new V3(0, 0, 1);
    if (mesh) { mesh.getWorldPosition(p0); mesh.getWorldQuaternion(q0); n.applyQuaternion(q0); if (u.kind === 'spine') q0.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -PI / 2)); mesh.visible = false; }
    else { p0.copy(this.target()).add(new V3(0, -.5, 0)); q0.copy(this.cam.quaternion); }
    Object.assign(this.hcam, { fov: this.cam.fov }); this.hcam.position.copy(this.cam.position); this.hcam.quaternion.copy(this.cam.quaternion); this.hcam.updateProjectionMatrix();
    this.hl.position.copy(this.cam.position).add(new V3(-1.2, 1.4, .8).applyQuaternion(this.cam.quaternion)); this.hl.target.position.copy(this.target());
    this.hero = { g, mesh, p0, q0, n, mats, rx: .03, ry: b.type === 'event' ? -.12 : -.42, open: false }; this.dirty = true;
    await this.fly(0, 1); if (this.hero && this.hero.g === g) { this.hero.open = true; this.settle(); }
  }
  fly(a, b) {
    const h = this.hero, mid = h.p0.clone().addScaledVector(h.n, h.mesh ? .32 : 0), q = new THREE.Quaternion(), A = new V3(), B = new V3();
    return this.anim(this.calm ? 1 : 950, t => { const e = ease(a + (b - a) * t), T = this.target(); A.lerpVectors(h.p0, mid, e); B.lerpVectors(mid, T, e); h.g.position.lerpVectors(A, B, e); q.copy(this.cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rx, h.ry, 0))); h.g.quaternion.slerpQuaternions(h.q0, q, Math.min(1, Math.max(0, (e - .12) / .8))); this.hdirty = true; }, 'hero');
  }
  async close() {
    const h = this.hero; if (!h || h.closing) return; h.closing = true; h.open = false; h.ry = Math.atan2(Math.sin(h.ry), Math.cos(h.ry)); await this.fly(1, 0);
    if (h.mesh) h.mesh.visible = true; this.hs.remove(h.g); h.mats.forEach(m => { m.map && m.map.dispose(); m.dispose(); }); h.g.geometry.dispose(); this.hero = null; this.dirty = this.hdirty = true;
  }

  tick(now) {
    for (const a of [...this.anims]) { const t = Math.min(1, (now - a.t0) / a.ms); a.fn(Math.max(0, t)); if (t >= 1) { this.anims.splice(this.anims.indexOf(a), 1); a.ok(); } }
    if (this.video && !this.video.paused && !this.hero) this.dirty = true;
    if (document.hidden) return;
    if (this.dirty) { this.dirty = false; this.r.render(this.scene, this.cam); }
    if (this.hdirty) { this.hdirty = false; this.hr.render(this.hs, this.hcam); }
  }
}
