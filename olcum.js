// Visit statistics (Google Analytics). In Europe and Türkiye nothing is loaded before the visitor says yes.
(() => {
  const ID = "G-JCZCBH4P5E", KEY = "stat", mem = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, v); } catch {} } };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "", ask = !tz || /^(Europe|Atlantic|Arctic)\/|^(Asia\/(Istanbul|Nicosia|Famagusta)|Turkey|GB|Eire|Iceland|Poland|Portugal|UTC|Etc\/UTC|GMT)$/.test(tz);
  window.dataLayer = window.dataLayer || []; function gtag() { dataLayer.push(arguments); }
  const T = { de: ["Darf ich Ihren Besuch mit Google Analytics zählen? Dabei wird ein Cookie gesetzt.", "Ja", "Nein", "Besucherstatistik"], tr: ["Ziyaretinizi Google Analytics ile sayabilir miyim? Bir çerez kaydeder.", "Evet", "Hayır", "Ziyaret istatistiği"] }[document.documentElement.lang] || ["May I count your visit with Google Analytics? It sets a cookie.", "Yes", "No", "Visit statistics"];
  let on = false;
  const load = () => {
    if (on || !/(^|\.)hamitreyhani\.com$/.test(location.hostname)) return; on = true; window["ga-disable-" + ID] = false;
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
    gtag("js", new Date()); gtag("config", ID, { allow_google_signals: false });
    const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID; document.head.append(s);
  };
  const stop = () => { window["ga-disable-" + ID] = true; on = false; for (const c of document.cookie.split(";")) { const n = c.split("=")[0].trim(); if (/^_ga/.test(n)) for (const d of ["", "; domain=" + location.hostname, "; domain=.hamitreyhani.com"]) document.cookie = n + "=; max-age=0; path=/" + d; } };
  // someone pressing WhatsApp or email is the number that matters
  addEventListener("click", (e) => { const a = e.target.closest?.('a[href^="mailto:"],a[href*="wa.me/"]'); if (a && on) gtag("event", "generate_lead", { method: a.href.startsWith("mailto:") ? "email" : "whatsapp", page: location.pathname }); }, true);
  const box = () => {
    if (document.getElementById("statq")) return;
    const d = document.createElement("div"); d.id = "statq"; d.setAttribute("role", "region"); d.setAttribute("aria-label", T[3]);
    d.style.cssText = "position:fixed;left:1rem;right:1rem;bottom:1rem;z-index:50;max-width:34rem;background:#f4f1ea;color:#121619;padding:1rem 1.2rem;font:400 1rem/1.45 Geo,Jost,system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:.7rem 1rem;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.3)";
    d.innerHTML = '<span style="flex:1 1 15rem">' + T[0] + '</span><span style="display:flex;gap:.6rem"></span>';
    for (const [t, v] of [[T[1], "yes"], [T[2], "no"]]) { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.style.cssText = "font:inherit;font-weight:560;padding:.6rem 1.3rem;border:1.5px solid #121619;background:none;color:inherit;cursor:pointer"; b.onclick = () => { mem.set(v); d.remove(); v === "yes" ? load() : stop(); }; d.lastChild.append(b); }
    document.body.append(d);
  };
  const v = mem.get(); if (v === "yes" || (!v && !ask)) load(); else if (!v) box();
  document.querySelectorAll("[data-stat]").forEach((b) => b.addEventListener("click", box));
})();
