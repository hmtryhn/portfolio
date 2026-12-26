import { Stage, Loupe, calm, touch, wake } from "./sahne.js";
// sections that live on the older page now: links given out earlier keep working
if (/^#(about|process|motion|tools|brands|experience|gallery)$/.test(location.hash)) location.replace("portfolio/" + location.hash);
// the German and Turkish pages carry their texts in <script id="dil">; the English page has none
const L = JSON.parse(document.getElementById("dil")?.textContent || "null"), t = (s, v) => (L?.t[s] ?? s).replace(/%(\w)/g, (m, k) => v?.[k] ?? m), num = (x) => (L ? String(x).replace(".", ",") : String(x)); window.__t = t;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

// measured on the CAD models, in mm. frame = width of the picture frame, volume in cm3 (metal only)
const PIECES = {
  dragon: { name: "Dragon Ring", frame: 34.56, w: 22.3, h: 28.8, d: 16.4, vol: .614, rest: [.585, .272], eye: [.40, .27], restT: [.72, .40] },
  cushion: { name: "Cushion Ring", frame: 33.94, w: 24.4, h: 29.8, d: 10.9, vol: .444, rest: [.36, .24], restT: [.70, .44], round: true },
  saat: { name: "Concept Watch", frame: 68.67, w: 42.2, h: 60.7, d: 51.4, home: 91, rest: [.44, .43], restT: [.40, .60] },
  adi: { name: "Adi Shakti Brooch", frame: 53.72, w: 49.3, h: 50.0, d: 11.2, rest: [.5, .5] },
  hac: { name: "Cross Earring", frame: 32.63, w: 12.7, h: 29.0, d: 13.6, vol: .198, home: 94, rest: [.5, .6] },
};
for (const p of Object.values(PIECES)) { p.name = t(p.name); p.eye ||= p.rest; if (touch && p.restT) p.rest = p.restT; }
const stages = $$(".stage").map((el) => new Stage(el, PIECES[el.dataset.piece]));
$$(".flip").forEach((b) => b.addEventListener("click", () => stages.find((s) => s.el.closest("section") === b.closest("section")).flip()));

// loupe: outlines of the big words come from the font file itself
const words = fetch("harf.json").then((r) => r.json());
const start = async () => {
  const w = await words; await document.fonts.ready; const l = new Loupe($("#loupe"), stages, w), h = stages[0];
  if (calm) return l.arrive(h);
  h.intro(() => l.arrive(h));
};
document.readyState === "complete" ? start() : addEventListener("load", start);

// top bar
let ly = 0; const bar = $("#bar"); addEventListener("scroll", () => { const y = scrollY; bar.classList.toggle("on", y > innerHeight * .8); bar.classList.toggle("up", y > ly && y > innerHeight * .8); ly = y; }, { passive: true });

/* ---------- actual size ---------- */
{
  const root = $("#actual-size"), row = $("#row"), ruler = $("#ruler"), tray = $("#tray"), fit = $("#fit"), zoom = $("#zoom"), METAL = [["Silver 925", 10.4], ["14k gold", 13.1], ["18k gold", 15.5], ["Platinum 950", 21]].map(([n, d]) => [t(n), d]);
  let mm = 0, z = 1, cur = "dragon", al = 2; try { mm = +localStorage.getItem("mm"); } catch {}
  if (!(mm > 2 && mm < 12)) mm = touch && Math.min(screen.width, screen.height) < 600 ? 6 : 3.78;
  row.innerHTML = Object.entries(PIECES).map(([k, p]) => `<button type="button" data-k="${k}" style="--f:${p.frame}" aria-label="${p.name}"><img src="k/${k}/a00.webp" width="900" height="900" loading="lazy" alt=""></button>`).join("");
  const set = () => { root.style.setProperty("--mm", mm + "px"); root.style.setProperty("--z", z); $("#zv").textContent = num(z < 9.95 ? z.toFixed(1).replace(".0", "") : 10) + "x"; ruler.style.width = "0"; const w = Math.max(tray.clientWidth, row.scrollWidth); ruler.style.width = w + "px"; const n = Math.floor(w / (mm * z * 10)); ruler.innerHTML = Array.from({ length: n }, (_, i) => `<span style="--n:${(i + 1) * 10}">${i + 1}${i ? "" : " cm"}</span>`).join(""); };
  const info = () => { const p = PIECES[cur]; $$("button", row).forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === cur)); $("#mm").innerHTML = `<b>${p.name}</b>` + t("%w mm wide, %h mm high, %d mm deep", { w: num(p.w), h: num(p.h.toFixed(1)), d: num(p.d) }); $("#alloy").hidden = !p.vol; if (p.vol) $("#gr").textContent = t("About %g g of metal, estimated from the volume of the CAD model. The finished weight will differ.", { g: num((p.vol * METAL[al][1]).toFixed(1)) }); };
  $("#alloy > div").innerHTML = METAL.map(([n], i) => `<label><input type="radio" name="al" value="${i}" ${i === al ? "checked" : ""}><span>${n}</span></label>`).join("");
  $("#alloy").addEventListener("change", (e) => { al = +e.target.value; info(); });
  const centre = () => { const b = $(`[data-k=${cur}]`, row); const [ex, ey] = z > 1.6 ? PIECES[cur].eye : [.5, .5]; tray.scrollLeft = b.offsetLeft + b.offsetWidth * ex - tray.clientWidth / 2; tray.scrollTop = b.offsetTop + b.offsetHeight * ey - tray.clientHeight / 2; };
  row.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; cur = b.dataset.k; info(); if (!calm && z < 1.6) tray.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - tray.clientWidth / 2, behavior: "smooth" }); else centre(); });
  zoom.addEventListener("input", () => { z = +zoom.value; if (z > 2.4) $$("img", row).forEach((m) => { const k = m.parentNode.dataset.k; if (!m.dataset.hd) { m.dataset.hd = 1; const n = new Image(); n.src = `k/${k}/ah00.webp`; n.decode().then(() => { m.src = n.src; }).catch(() => {}); } }); set(); centre(); });
  fit.value = mm; fit.addEventListener("input", () => { mm = +fit.value; set(); }); $("#fitted").addEventListener("click", () => { try { localStorage.setItem("mm", mm); } catch {} $(".match").open = false; $(".match summary").textContent = t("Screen matched. Match again"); set(); });
  addEventListener("resize", set); set(); info(); if (tray.scrollWidth > tray.clientWidth) { cur = "cushion"; info(); centre(); }
}

/* ---------- films: a loop downloads and plays only while it is on screen ---------- */
{
  const io = new IntersectionObserver((es) => es.forEach(({ target: v, isIntersecting: on }) => { if (on && !calm) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); }), { threshold: .3 }); $$(".reel video").forEach((v) => io.observe(v));
}
const box = $("#box"), inn = $(".in", box); const open = (html) => { inn.innerHTML = html; box.showModal(); };
box.addEventListener("close", () => { inn.innerHTML = ""; }); $(".x", box).addEventListener("click", () => box.close()); box.addEventListener("click", (e) => { if (e.target === box || e.target === inn) box.close(); });
$$("[data-full]").forEach((b) => b.addEventListener("click", () => { open(`<video src="${b.dataset.full}" controls autoplay playsinline></video>`); }));

/* ---------- parcel ---------- */
{
  const L = [["r-sun1", "Sunflower Cocktail Ring", 1.5], ["m-compass", "Compass World Signet", 1.42], ["as-r-pin", "Adi Shakti brooch, from above", 1.45], ["r-cushion", "Cushion Bezel Ring", 1.3], ["p-chakra", "Chakra Winged Pendant", 1.32], ["e-flame", "Flame Earrings", 1.12], ["r-lotus", "Lotus Ring", 1.16], ["m-sapphire", "Sapphire Pavé Ring", 1.1], ["r-ruby", "Ruby Halo Bypass Ring", 1.18], ["r-kite", "Kite Stone Floral Ring", 1.05], ["m-red", "Gold Bands, Red Stone", 1], ["r-deco", "Deco Baguette Ring", 1.05], ["m-build2", "Engraved Building Signet", 1], ["r-pear1", "Pear Bypass Ring", .98], ["e-drop", "Emerald Drop Earring", .95], ["pr-signet", "Sun-Ray Signet Ring", .9], ["r-bag", "Baguette Five-Stone Ring", .92], ["m-onyx", "Black Stone Signet", .86], ["r-9gem", "Baguette Band", .84], ["e-shaker", "Cocktail Shaker Studs", .72]].map(([f, n, r]) => [f, t(n), r]);
  const el = $("#stones"); el.innerHTML = L.map(([f, n]) => `<button type="button" data-f="${f}" aria-label="${n}"><img src="i/t-${f}.webp" loading="lazy" alt="" width="420" height="420"></button>`).join(""); const B = [...el.children];
  // each circle takes the free spot nearest the middle, touching two others
  const pack = (asp) => {
    const gap = .035, C = [], cost = (x, y) => (x * x) / asp + y * y * asp, free = (x, y, r) => C.every((c) => (c.x - x) ** 2 + (c.y - y) ** 2 >= (c.r + r + gap) ** 2 - 1e-6);
    for (const [, , r] of L) {
      if (!C.length) { C.push({ x: 0, y: 0, r }); continue; } let best = null; const tryAt = (x, y) => { if (free(x, y, r)) { const k = cost(x, y); if (!best || k < best.k) best = { x, y, r, k }; } };
      if (C.length === 1) for (let a = 0; a < 6.28; a += .1) tryAt(Math.cos(a) * (C[0].r + r + gap), Math.sin(a) * (C[0].r + r + gap));
      for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const a = C[i], b = C[j], R1 = a.r + r + gap, R2 = b.r + r + gap, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > R1 + R2) continue; const u = (R1 * R1 - R2 * R2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, R1 * R1 - u * u)); for (const s of [1, -1]) tryAt(a.x + (u * dx - s * h * dy) / d, a.y + (u * dy + s * h * dx) / d); }
      C.push(best);
    } return C;
  };
  const lay = () => {
    const W = el.clientWidth, asp = W < 600 ? .56 : W < 1000 ? 1 : 1.75, C = pack(asp), x0 = Math.min(...C.map((c) => c.x - c.r)), x1 = Math.max(...C.map((c) => c.x + c.r)), y0 = Math.min(...C.map((c) => c.y - c.r)), y1 = Math.max(...C.map((c) => c.y + c.r)), k = W / (x1 - x0), H = (y1 - y0) * k; el.style.height = H + "px";
    C.forEach((c, i) => { const s = B[i].style, x = (c.x - x0) * k, y = (c.y - y0) * k; s.setProperty("--x", x + "px"); s.setProperty("--y", y + "px"); s.setProperty("--r", 2 * c.r * k + "px"); s.setProperty("--ox", (W / 2 - x) * .8 + "px"); s.setProperty("--oy", (H / 2 - y) * .8 + "px"); s.setProperty("--t", i * .022 + "s"); });
  };
  lay(); let lw = innerWidth; addEventListener("resize", () => { if (innerWidth !== lw) { lw = innerWidth; lay(); } });
  new IntersectionObserver((e, io) => { if (e[0].isIntersecting) { el.classList.add("open"); setTimeout(() => el.classList.add("done"), 1400); io.disconnect(); } }, { rootMargin: "0px 0px -22%" }).observe(el);
  el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) open(`<img src="i/${b.dataset.f}.webp" alt="${b.ariaLabel}"><p>${b.ariaLabel}</p>`); });
}

/* ---------- brief ---------- */
{
  const O = { what: ["Ring", "Pendant", "Earrings", "Brooch or pin", "Something else"], have: ["Only the idea", "A sketch", "Reference pictures", "A CAD file"], need: ["A CAD model", "Renders", "The finished piece", "All of it"], metal: ["Yellow gold", "White gold", "Silver", "Platinum", "Not sure yet"] }, S = {};
  if (L) for (const k in L.f) O[k] = L.f[k].map((x) => x[0]);
  $$(".opts").forEach((d) => { const k = d.dataset.k; d.innerHTML = O[k].map((v) => `<label><input type="radio" name="b-${k}" value="${v}"><span>${v}</span></label>`).join(""); });
  const low = (s) => s.replace(/^(A |An )/, (m) => m.toLowerCase()).replace(/^./, (m, i, a) => (/^CAD/.test(a) ? m : m.toLowerCase()));
  const text = () => {
    if (L) return [t("Hello Hamit."), ...["what", "metal", "have", "need"].filter((k) => S[k]).map((k) => L.f[k].find((x) => x[0] === S[k])[1])].join(" ");
    const t2 = ["Hello Hamit."]; const W = { Ring: "a ring", Pendant: "a pendant", Earrings: "a pair of earrings", "Brooch or pin": "a brooch or a pin", "Something else": "a piece" }[S.what]; if (W) t2.push(`I would like ${W} made${S.metal && S.metal !== "Not sure yet" ? ` in ${S.metal.toLowerCase()}` : ""}.`); else if (S.metal && S.metal !== "Not sure yet") t2.push(`I am thinking of ${S.metal.toLowerCase()}.`);
    if (S.metal === "Not sure yet") t2.push("I am not sure about the metal yet."); if (S.have) t2.push(S.have === "Only the idea" ? "For now I only have the idea." : `I have ${low(S.have)}.`); if (S.need) t2.push(S.need === "All of it" ? "I need the CAD model, the renders and the finished piece." : `I need ${low(S.need)}.`); return t2.join(" ");
  };
  const show = () => { const n = Object.keys(S).length, m = text(); $("#msg").textContent = n ? m : t("Pick an answer in each group. Your message is written here as you go."); const q = encodeURIComponent(n ? m : t("Hello Hamit.")); $("#s-wa").href = `https://wa.me/905533094419?text=${q}`; $("#s-em").href = `mailto:426487@gmail.com?subject=${encodeURIComponent(t("A piece I have in mind"))}&body=${q}`; };
  $("#brief").addEventListener("change", (e) => { S[e.target.name.slice(2)] = e.target.value; show(); }); $("#brief").addEventListener("submit", (e) => e.preventDefault()); show();
}

/* ---------- try-on: its code, the 3D models and the hand tracker load on demand ---------- */
{
  const val = () => $("input[name=tp]:checked").value, go = async (mode, file) => { const b = $("#t-cam"); b.disabled = true; try { const m = await import("./dene/dene.js"); await m.open({ piece: val(), mode, file }); } catch (e) { console.error(e); open(`<p>${t("The try-on could not start on this device.")}</p>`); } b.disabled = false; };
  $("#t-cam").addEventListener("click", () => go("camera")); $("#t-pic").addEventListener("click", () => $("#t-file").click()); $("#t-file").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) go("photo", f); });
  $$("input[name=tp]").forEach((i) => i.addEventListener("change", () => { $("#handimg").src = `dene/ornek-${val()}.webp`; $("#handimg").alt = t("%p shown on a hand", { p: PIECES[val()].name }); $("#handimg").parentNode.classList.toggle("w", val() === "saat"); }));
}
window.__s = stages;
