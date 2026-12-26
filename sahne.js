// Turntables and the loupe. No library: frames are pre-rendered, drawn on 2D canvases only when something changes.
const N = 96;                                   // frames in a full turn
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad = (i) => String(i).padStart(2, "0");
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const touch = matchMedia("(pointer: coarse)").matches;
const dpr = () => Math.min(devicePixelRatio || 1, 2);

/* ---------- frame store: compressed files stay in memory, decoded bitmaps are few ---------- */
const LIMIT = touch ? 14 : 30;
class Store {
  constructor(dir) { this.dir = dir; this.blob = new Map(); this.bmp = new Map(); this.busy = new Map(); this.asked = new Set(); }
  has(k) { return this.blob.has(k); }
  load(k, pri = "low") {
    if (this.blob.has(k)) return Promise.resolve(true);
    if (this.busy.has("f" + k)) return this.busy.get("f" + k);
    const p = fetch(`${this.dir}/${k}.webp`, { priority: pri }).then((r) => { if (!r.ok) throw 0; return r.blob(); })
      .then((b) => { this.blob.set(k, b); return true; }).catch(() => false).finally(() => this.busy.delete("f" + k));
    this.busy.set("f" + k, p); return p;
  }
  get(k, done) {                                // decoded frame if ready, otherwise decode and call back
    const b = this.bmp.get(k);
    if (b) { this.bmp.delete(k); this.bmp.set(k, b); return b; }
    if (this.blob.has(k) && !this.busy.has("d" + k)) {
      this.busy.set("d" + k, createImageBitmap(this.blob.get(k)).then((x) => {
        this.bmp.set(k, x);
        for (const [o, y] of this.bmp) { if (this.bmp.size <= LIMIT) break; if (o !== k) { this.bmp.delete(o); y.close(); } }
        done && done();
      }).catch(() => {}).finally(() => this.busy.delete("d" + k)));
    }
    return null;
  }
  free() { for (const b of this.bmp.values()) b.close(); this.bmp.clear(); }
}

/* ---------- one drawing loop for the page; it sleeps when nothing moves ---------- */
const live = new Set(); let raf = 0, last = 0;
export function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
export function onFrame(fn) { live.add(fn); }
function loop(t) {
  const dt = clamp(t - last, 1, 48); last = t; let more = false;
  for (const fn of live) more = fn(dt, t) || more;
  raf = more ? requestAnimationFrame(loop) : 0;
}

/* ---------- a turning piece ---------- */
export class Stage {
  constructor(el, info) {
    this.el = el; this.id = el.dataset.piece; this.info = info; this.cv = el.querySelector("canvas"); this.cx = this.cv.getContext("2d");
    this.poster = el.querySelector("img.poster"); this.a = new Store(`k/${this.id}`);
    this.h = info.home || 0; this.i = this.h; this.v = 0; this.anim = null; this.swing = null; this.dirty = true; this.near = false; this.full = false;
    this.lastKey = null; this.texts = [...(el.closest("section").querySelectorAll("[data-word]"))];
    this.measure(); new ResizeObserver(() => { this.measure(); this.dirty = true; wake(); }).observe(this.cv);
    new IntersectionObserver((e) => { this.near = e.at(-1).isIntersecting; if (this.near) this.prime(); else { this.v = 0; this.a.free(); this.lastKey = null; } this.dirty = true; wake(); }, { rootMargin: "60% 0px" }).observe(this.cv);
    this.drag(); onFrame((dt, t) => this.step(dt, t));
  }
  measure() {
    const r = this.cv.getBoundingClientRect(); this.s = r.width || 1; const p = Math.round(this.s * dpr());
    if (this.cv.width !== p) { this.cv.width = this.cv.height = p; }
    this.pxmm = this.s / this.info.frame; const b = this.el.closest("section").querySelector(".scale"); if (b) scaleBar(b, this.pxmm);
  }
  rect() { const r = this.cv.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, s: r.width }; }
  async prime() {
    if (this.primed) return; this.primed = true;
    const hd = this.s * dpr() > 1000;
    const h = pad(this.h); await this.a.load("a" + h, "high"); if (hd) this.a.load("ah" + h).then(() => { this.dirty = true; wake(); });
    this.a.load("c" + h).then(() => { this.a.load("ch" + h).then(() => { loupe && (loupe.dirty = true); wake(); }); loupe && (loupe.dirty = true); wake(); });
    this.dirty = true; wake();
  }
  // the rest of the turn is fetched only when somebody turns the piece
  async fill(around = this.i) {
    if (this.filling) return; this.filling = true;
    const light = navigator.connection && navigator.connection.saveData, steps = light ? [16, 8] : touch ? [16, 8, 4, 2] : [16, 8, 4, 2, 1], c = Math.round(around);
    const bk = pad(mod(this.h + 48, N)); this.a.load("ah" + bk); this.a.load("ch" + bk);
    for (const st of steps) {
      const todo = []; for (let k = 0; k < N; k += st) { todo.push(k); }
      todo.sort((p, q) => Math.abs(mod(p - c + N / 2, N) - N / 2) - Math.abs(mod(q - c + N / 2, N) - N / 2));
      const run = todo.flatMap((k) => ["a" + pad(k), "c" + pad(k)]).filter((k) => !this.a.has(k)); let n = 0;
      await Promise.all(Array.from({ length: 8 }, async () => { while (n < run.length) { await this.a.load(run[n++]); if (this.moving()) this.dirty = true; } }));
      this.dirty = true; wake();
    }
    this.full = true;
  }
  moving() { return !!(this.anim || this.swing || this.grab || Math.abs(this.v) > 0.0005); }
  // nearest frame that has arrived
  pick(kind) {
    const w = mod(Math.round(this.i), N), k0 = kind + pad(w);
    if (this.a.has(k0)) return k0;
    for (let d = 1; d <= N / 2; d++) for (const s of [w + d, w - d]) { const k = kind + pad(mod(s, N)); if (this.a.has(k)) return k; }
    return null;
  }
  still(kind) {                                  // sharp still for the two resting angles
    const w = mod(Math.round(this.i), N); if (this.moving() || (w !== this.h && w !== mod(this.h + 48, N))) return null;
    const k = kind + "h" + pad(w); return this.a.has(k) ? k : null;
  }
  frame(kind) {
    const again = () => { this.dirty = true; if (kind === "c" && loupe) loupe.dirty = true; wake(); };
    const h = this.still(kind); if (h) { const b = this.a.get(h, again); if (b) return b; }
    const k = this.pick(kind); return k ? this.a.get(k, again) : null;
  }
  step(dt, t) {
    let more = false;
    if (this.anim) {
      const q = clamp((t - this.anim.t0) / this.anim.ms, 0, 1), e = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
      this.i = this.anim.from + (this.anim.to - this.anim.from) * e; this.dirty = true; more = true;
      if (q >= 1) { this.i = mod(this.anim.to, N); const d = this.anim.done; this.anim = null; d && d(); }
    } else if (!this.grab && Math.abs(this.v) > 0.0005) {
      this.i = mod(this.i + this.v * dt, N); this.v *= Math.pow(.9965, dt); if (Math.abs(this.v) < .002) { this.v = 0; this.i = mod(Math.round(this.i), N); } this.dirty = more = true;
    }
    if (this.swing) { more = true; this.dirty = true; }
    if (!this.dirty || !this.near) return more;
    this.dirty = false; let b = null;
    if (this.swing) {
      const q = clamp((t - this.swing.t0) / this.swing.ms, 0, 1), deg = 23 * Math.pow(Math.sin(Math.PI * q), 2);
      const k = "s" + pad(clamp(24 - Math.round(deg), 1, 23)); b = deg < .5 ? this.a.get("a00") : this.a.get(k, () => { this.dirty = true; });
      if (q >= 1) { const d = this.swing.done; this.swing = null; this.dirty = true; d && d(); }
    } else b = this.frame("a");
    if (b) {
      const c = this.cx, w = this.cv.width; c.clearRect(0, 0, w, w); c.imageSmoothingQuality = "high"; c.drawImage(b, 0, 0, w, w);
      if (this.poster) { this.poster.remove(); this.poster = null; }
    }
    if (loupe && loupe.stage === this) loupe.dirty = true;
    return more || this.dirty;
  }
  async intro(done) {                            // a 23 degree swing out and back, once
    const ks = Array.from({ length: 23 }, (_, i) => "s" + pad(i + 1)).filter((_, i) => !touch || i % 2 === 0 || i > 20);
    const ok = await Promise.all([this.a.load("a00"), ...ks.map((k) => this.a.load(k))]);
    if (this.used || !ok.every(Boolean) || !this.near) return done();
    if (touch) for (let i = 1; i < 24; i++) if (!this.a.has("s" + pad(i))) { const f = this.a.blob.get("s" + pad(i + 1)) || this.a.blob.get("s" + pad(i - 1)); f && this.a.blob.set("s" + pad(i), f); }
    this.swing = { t0: performance.now() + 60, ms: 2900, done }; wake();
  }
  stopIntro() { this.used = true; if (this.swing) { const d = this.swing.done; this.swing = null; this.dirty = true; d(); } }
  flip() {
    if (this.info.round) return this.around();
    this.stopIntro(); this.v = 0; const c = Math.round(this.i), rel = mod(c - this.h, N), back = rel < 24 || rel >= 72, to = mod(this.h + (back ? 48 : 0), N); let d = mod(to - c, N); if (d === 0) d = 48;
    this.el.closest("section").classList.toggle("back", back);
    const go = () => { if (calm) { this.i = to; this.dirty = true; wake(); } else { this.anim = { from: c, to: c + d, ms: 1500, t0: performance.now() }; wake(); } };
    if (this.full || this.filling) return go();
    this.fill(c); const want = Array.from({ length: 13 }, (_, k) => this.a.load("a" + pad(mod(Math.round((c + (d * k) / 12) / 4) * 4, N)), "high")); Promise.race([Promise.all(want), new Promise((r) => setTimeout(r, 1400))]).then(go);
  }
  around() {                                     // the same from both sides, so it goes all the way round
    this.stopIntro(); this.v = 0; if (this.anim) return; const c = Math.round(this.i), go = () => { if (calm) { this.i = mod(c + 24, N); this.dirty = true; } else this.anim = { from: c, to: c + N, ms: 3400, t0: performance.now() }; wake(); };
    if (this.full || this.filling) return go(); this.fill(c); Promise.race([Promise.all(Array.from({ length: 12 }, (_, k) => this.a.load("a" + pad(k * 8), "high"))), new Promise((r) => setTimeout(r, 1400))]).then(go);
  }
  turn(k) { this.stopIntro(); this.fill(); this.anim = null; this.v = 0; this.i = mod(Math.round(this.i) + k, N); this.dirty = true; wake(); }
  drag() {
    const el = this.cv; let x0 = 0, i0 = 0, lx = 0, lt = 0;
    el.addEventListener("pointerdown", (e) => { if (e.button) return; this.stopIntro(); this.grab = true; this.anim = null; this.v = 0; x0 = lx = e.clientX; i0 = this.i; lt = e.timeStamp; el.setPointerCapture(e.pointerId); el.classList.add("grab"); this.fill(); });
    el.addEventListener("pointermove", (e) => {
      if (!this.grab) return; const k = 58 / this.s; this.i = i0 + (e.clientX - x0) * k; const d = Math.max(1, e.timeStamp - lt); this.v = .6 * this.v + .4 * ((e.clientX - lx) * k) / d; lx = e.clientX; lt = e.timeStamp; this.dirty = true; wake();
    });
    const up = (e) => { if (!this.grab) return; this.grab = false; el.classList.remove("grab"); if (e.timeStamp - lt > 90 || calm) this.v = 0; this.v = clamp(this.v, -.09, .09); if (Math.abs(this.v) < .002) { this.v = 0; this.i = mod(Math.round(this.i), N); } this.dirty = true; if (Math.abs(e.clientX - x0) < 6 && touch && loupe) loupe.snap(this, e.clientX + scrollX, e.clientY + scrollY); wake(); };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", (e) => { const d = { ArrowRight: 2, ArrowLeft: -2 }[e.key]; if (d) { e.preventDefault(); this.turn(d); } });
  }
}

/* ---------- scale bar, like the one on a map ---------- */
export function scaleBar(b, pxmm) {
  const max = 170, mm = [50, 20, 10, 5, 2, 1, .5].find((m) => m * pxmm <= max) || .5; b.style.setProperty("--w", (mm * pxmm).toFixed(1) + "px"); b.querySelector("b").textContent = mm + " mm";
}

/* ---------- the loupe ---------- */
let loupe = null;
export class Loupe {
  constructor(el, stages, words) {
    loupe = this; this.el = el; this.stages = stages; this.words = words; this.cv = el.querySelector("canvas"); this.cx = this.cv.getContext("2d"); this.frameEl = el.querySelector(".rim"); this.grip = el.querySelector(".grip");
    this.off = document.createElement("canvas"); this.ox = this.off.getContext("2d"); this.paths = new Map();
    this.x = this.tx = 0; this.y = this.ty = 0; this.show = 0; this.want = 0; this.rot = 0; this.vr = 0; this.zoom = touch ? 1.75 : 2.05; this.size(); addEventListener("resize", () => this.size());
    onFrame((dt) => this.step(dt)); touch ? this.byFinger() : this.byPointer();
  }
  size() { this.d = this.el.offsetWidth || 200; const p = Math.round(this.d * dpr()); this.cv.width = this.cv.height = p; this.off.width = this.off.height = Math.ceil(p * 1.42); this.dirty = true; wake(); }
  at(x, y) { for (const s of this.stages) { if (!s.near) continue; const r = s.el.closest("section").getBoundingClientRect(); if (y - scrollY >= r.top && y - scrollY <= r.bottom) return s; } return null; }
  goto(x, y, jump) { this.tx = x; this.ty = y; if (jump) { this.x = x; this.y = y; } this.dirty = true; wake(); }
  byPointer() {
    let cx = 0, cy = 0;
    const upd = () => { const s = this.at(cx + scrollX, cy + scrollY); if (s) { this.stage = s; if (this.want < .5 && this.show < .05) this.goto(cx + scrollX, cy + scrollY, true); this.want = this.over ? 0 : 1; this.goto(cx + scrollX, cy + scrollY); } else { this.want = 0; wake(); } };
    addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; cx = e.clientX; cy = e.clientY; this.moved = true; this.over = !!e.target.closest("a,button,input,label,dialog"); upd(); }, { passive: true });
    addEventListener("scroll", () => { if (this.moved) upd(); }, { passive: true }); document.documentElement.addEventListener("pointerleave", () => { this.want = 0; wake(); });
  }
  byFinger() {
    this.el.classList.add("touch"); let id = null, dx = 0, dy = 0;
    this.grip.addEventListener("pointerdown", (e) => { id = e.pointerId; this.grip.setPointerCapture(id); dx = this.x - (e.clientX + scrollX); dy = this.y - (e.clientY + scrollY); e.preventDefault(); });
    this.grip.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; this.held = true; const x = clamp(e.clientX + scrollX + dx, 20, innerWidth - 20), y = e.clientY + scrollY + dy; const s = this.at(x, y); if (s) this.stage = s; this.goto(x, y); });
    const up = () => { id = null; }; this.grip.addEventListener("pointerup", up); this.grip.addEventListener("pointercancel", up);
    // it waits at the next piece when that piece fills the screen
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && this.ready) { const s = this.stages.find((q) => q.cv === e.target); if (s && s !== this.stage) this.rest(s); } }, { threshold: .62 }); this.stages.forEach((s) => io.observe(s.cv));
  }
  // where it waits on a piece, clear of the menu on low screens
  spot(s) { const r = s.rect(), p = s.info.rest, top = s.el.closest("section").getBoundingClientRect().top + scrollY; return [r.x + r.s * p[0], Math.max(r.y + r.s * p[1], top + this.d * .6 + 56)]; }
  rest(s, jump) { const [x, y] = this.spot(s); this.stage = s; if (this.show < .05 || jump) this.goto(innerWidth + this.d, y + 60, true); this.want = 1; this.goto(x, y); }
  snap(s, x, y) { this.stage = s; this.want = 1; this.goto(clamp(x, 40, innerWidth - 40), y); }
  // slides in by itself once, so nobody has to guess that it is there
  arrive(s) { this.ready = true; if (this.moved || this.stage) return; if (calm) { this.stage = s; this.want = this.show = 1; this.goto(...this.spot(s), true); } else this.rest(s, true); }
  step(dt) {
    const f = 1 - Math.pow(touch || !this.moved ? .9925 : .985, dt), px = this.x; this.x += (this.tx - this.x) * f; this.y += (this.ty - this.y) * f; this.show += (this.want - this.show) * (1 - Math.pow(.988, dt));
    const vx = (this.x - px) / dt; this.vr += (-this.rot * .00014 - vx * .0016) * dt * 1; this.vr *= Math.pow(.992, dt); this.rot = calm ? 0 : clamp(this.rot + this.vr * dt * .35, -16, 16);
    const mov = Math.abs(this.tx - this.x) + Math.abs(this.ty - this.y) > .15 || Math.abs(this.want - this.show) > .004 || Math.abs(this.rot) > .05 || Math.abs(this.vr) > .002;
    if (!mov) { this.x = this.tx; this.y = this.ty; this.show = this.want; this.rot = 0; }
    if (!mov && !this.dirty) return false; this.dirty = false;
    const k = .55 + .45 * this.show; this.el.style.transform = `translate3d(${(this.x - this.d / 2).toFixed(2)}px,${(this.y - this.d / 2).toFixed(2)}px,0) scale(${k.toFixed(3)})`; this.el.style.opacity = this.show.toFixed(3); this.el.style.visibility = this.show < .01 ? "hidden" : "visible"; this.frameEl.style.transform = `rotate(${this.rot.toFixed(2)}deg)`;
    if (this.show > .01 && this.stage) this.draw(); return mov;
  }
  word(w) { let p = this.paths.get(w); if (!p) { const g = this.words.k[w]; if (!g) return null; p = { p: new Path2D(g.d), n: g.n }; this.paths.set(w, p); } return p; }
  draw() {
    const s = this.stage, o = this.ox, W = this.cv.width, F = this.off.width, D = this.d, q = W / D, Z = this.zoom * q, r = s.rect();
    o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = "#0b0d10"; o.fillRect(0, 0, F, F);
    // page point under the glass centre is drawn at the middle, enlarged
    o.setTransform(Z, 0, 0, Z, F / 2 - this.x * Z, F / 2 - this.y * Z);
    const half = (D * .71) / this.zoom;
    for (const t of s.texts) {
      const p = this.word(t.dataset.word); if (!p) continue; const b = t.getBoundingClientRect(), fs = parseFloat(getComputedStyle(t).fontSize), x = b.left + scrollX, y = b.top + scrollY + (b.height * this.words.asc) / (this.words.asc + this.words.desc);
      if (x > this.x + half || x + b.width < this.x - half || b.top + scrollY > this.y + half || b.bottom + scrollY < this.y - half) continue;
      o.save(); o.translate(x, y); o.scale(fs, fs); o.lineWidth = 1.25 / fs / this.zoom; o.strokeStyle = "#59c98a"; o.stroke(p.p); o.fillStyle = "#e9fff3"; const a = 2.1 / fs / this.zoom; for (let i = 0; i < p.n.length; i += 2) o.fillRect(p.n[i] - a, p.n[i + 1] - a, 2 * a, 2 * a); o.restore();
    }
    const c = s.frame("c"); if (c) { o.imageSmoothingQuality = "high"; o.drawImage(c, r.x, r.y, r.s, r.s); }
    // the glass: rings from the edge inwards, a little less enlarged at the rim
    const g = this.cx, R = W / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip(); g.imageSmoothingQuality = "medium";
    for (let k = 9; k >= 0; k--) { const u = .72 + .28 * (k / 9), z = 1 - .26 * Math.pow((u - .72) / .28, 2); g.save(); if (k < 9) { g.beginPath(); g.arc(R, R, R * (u + .016), 0, 7); g.clip(); } g.translate(R, R); g.scale(z, z); g.drawImage(this.off, -F / 2, -F / 2); g.restore(); }
    g.restore();
  }
}
