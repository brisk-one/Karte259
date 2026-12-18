/* Reiter „AG-Lieferungen“ (Dennis 18.12.2026 16:12): Produktionsübersicht einfügen, Zieldörfer auf der Karte oder in der
   Liste markieren, je Ziel Anzahl AGs oder „bis Speicher voll“, daraus Marktplatz-Lieferungen mit Link ins Spiel.
   Gerechnet wird in liefer-core.js, liefer.html lädt beides erst nach dem Freischalten. */
const L = window.Liefer;
const SPEICHER = "k259-liefer";
const RES_NAME = {wood: "Holz", stone: "Lehm", iron: "Eisen"};
const CFG = [["restPct", "Rest im Lieferdorf (% Speicher)"], ["maxMin", "Höchstlaufzeit (Minuten)"],
             ["pufferPct", "Puffer im Ziel (% Speicher)"], ["minMenge", "Mindestmenge je Lieferung"]];
let S = {prod: "", standMs: null, ziele: {}, cfg: {}, kosten: {}, laufend: [], filter: ""};
let D = [], ERG = null, IDS = null, WELT = "de259";

function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (d && typeof d === "object") S = Object.assign(S, d);
  } catch (e) { /* Speicher gesperrt oder kaputt */ }
  if (!S.ziele || typeof S.ziele !== "object") S.ziele = {};
  if (!Array.isArray(S.laufend)) S.laufend = [];
  // angekommene Lieferungen nach einem Tag vergessen
  S.laufend = S.laufend.filter(l => l.arrMs > Date.now() - 86400000);
}
function speichern() { try { localStorage.setItem(SPEICHER, JSON.stringify(S)); } catch (e) { /* ohne Speicher */ } }
const koord = d => d.x + "|" + d.y;
const dauer = min => { const s = Math.round(min * 60), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h + ":" + String(m).padStart(2, "0") + ":" + String(x).padStart(2, "0"); };
const uhr = ms => new Intl.DateTimeFormat("de-DE", {timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"}).format(new Date(ms));
/** Zelle anhängen und Inhalt hineinlegen (append gibt nichts zurück). */
function zelle(tr, cls, inhalt) { const td = el("td", cls); td.append(inhalt); tr.append(td); return td; }
const lid = l => koord(l.von) + ">" + koord(l.nach) + "@" + l.wood + "/" + l.stone + "/" + l.iron;

/* ---------- Dorf-IDs für die Links (wie im Prägerechner) ---------- */
async function idsLaden() {
  try {
    const [v, ids, meta] = await Promise.all([loadData("villages"), loadData("dorf_ids"), loadData("meta")]);
    const m = new Map();
    v.rows.forEach((r, q) => { if (ids.ids[q]) m.set(r[0], ids.ids[q]); });
    IDS = m; WELT = meta.world || "de259";
  } catch (e) { IDS = new Map(); IDS.fehler = true; }
  zeichneListe();
}
const dorfId = d => IDS ? IDS.get(d.x * 1000 + d.y) : null;
function marktLink(l) {
  if (!IDS) return el("span", "ap-note", "lädt …");
  const von = dorfId(l.von), nach = dorfId(l.nach);
  if (!von) return el("span", "ap-note", IDS.fehler ? "ohne Weltdaten" : "Dorf nicht gefunden");
  const a = el("a", "tw lf-markt", "Markt öffnen");
  a.href = "https://" + WELT + ".die-staemme.de/game.php?village=" + von + "&screen=market&mode=send" + (nach ? "&target=" + nach : "");
  a.target = "_blank"; a.rel = "noreferrer noopener"; a.referrerPolicy = "no-referrer";
  return a;
}

/* ---------- Eingabe ---------- */
function einlesen() {
  const t = $("prod").value;
  D = L.leseProduktion(t).doerfer;
  if (t !== S.prod) { S.prod = t; S.standMs = Date.now(); }
  // Ziele, die es nicht mehr gibt, verwerfen
  const da = new Set(D.map(koord));
  Object.keys(S.ziele).forEach(k => { if (!da.has(k)) delete S.ziele[k]; });
  $("prod-note").textContent = D.length ? D.length + " Dörfer gelesen, Stand " + uhr(S.standMs) + "." :
    (t.trim() ? "Keine Dörfer erkannt. Bitte die ganze Seite Übersichten › Produktion mit Strg+A kopieren." : "");
  speichern();
  rechnen();
}
function zielUmschalten(d) {
  const k = koord(d);
  if (S.ziele[k]) delete S.ziele[k]; else S.ziele[k] = {modus: "ags", ags: 1};
  speichern(); rechnen();
}

/* ---------- Karte: nur die eigenen Dörfer, Ziele hervorgehoben, Lieferwege als Linien ---------- */
function zeichneKarte() {
  const box = $("karte");
  box.textContent = "";
  if (!D.length) { box.append(el("p", "empty", "Erst die Produktionsübersicht einfügen.")); return; }
  const xs = D.map(d => d.x), ys = D.map(d => d.y);
  // mindestens 30 Felder Ausschnitt, damit wenige Dörfer nicht riesig wirken
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const w = Math.max(30, Math.max(...xs) - Math.min(...xs) + 6), h = Math.max(20, Math.max(...ys) - Math.min(...ys) + 6);
  const x0 = mx - w / 2, x1 = mx + w / 2, y0 = my - h / 2, y1 = my + h / 2;
  const svg = svgEl("svg", {viewBox: x0 + " " + y0 + " " + w + " " + h, class: "lf-svg", role: "img", "aria-label": "Karte der eigenen Dörfer"});
  const r = Math.max(0.45, Math.min(w, h) / 70);
  svg.append(svgEl("rect", {x: x0, y: y0, width: w, height: h, class: "lf-grund"}));
  // Kontinentgrenzen
  for (let g = Math.ceil(x0 / 100) * 100; g < x1; g += 100) svg.append(svgEl("line", {x1: g, y1: y0, x2: g, y2: y1, class: "lf-k", "vector-effect": "non-scaling-stroke"}));
  for (let g = Math.ceil(y0 / 100) * 100; g < y1; g += 100) svg.append(svgEl("line", {x1: x0, y1: g, x2: x1, y2: g, class: "lf-k", "vector-effect": "non-scaling-stroke"}));
  if (ERG) ERG.lieferungen.forEach(l => svg.append(svgEl("line", {x1: l.von.x, y1: l.von.y, x2: l.nach.x, y2: l.nach.y, class: "lf-weg", "vector-effect": "non-scaling-stroke"})));
  D.forEach(d => {
    const ziel = !!S.ziele[koord(d)];
    const fuell = (d.wood + d.stone + d.iron) / (3 * d.storage);
    const g = svgEl("g", {class: "lf-dorf" + (ziel ? " ziel" : ""), tabindex: 0});
    const c = svgEl("circle", {cx: d.x, cy: d.y, r: ziel ? r * 1.6 : r, "fill-opacity": ziel ? 1 : (0.25 + 0.75 * fuell).toFixed(2)});
    const t = svgEl("title", {});
    t.textContent = d.name + " (" + koord(d) + ")\nHolz " + nf.format(d.wood) + ", Lehm " + nf.format(d.stone) + ", Eisen " + nf.format(d.iron) +
      "\nSpeicher " + nf.format(d.storage) + (d.frei != null ? ", Händler " + d.frei + "/" + d.gesamt : "") + (ziel ? "\nZiel, Klick hebt auf" : "\nKlick: als Ziel markieren");
    g.append(c, t);
    g.addEventListener("click", () => zielUmschalten(d));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zielUmschalten(d); } });
    svg.append(g);
  });
  box.append(svg);
}

/* ---------- Zieldörfer ---------- */
function zeichneZiele() {
  const box = $("ziele");
  box.textContent = "";
  const ziele = D.filter(d => S.ziele[koord(d)]);
  if (!ziele.length) { box.append(el("p", "empty", "Noch kein Ziel. Dorf auf der Karte oder in der Liste unten anklicken.")); return; }
  const tab = el("table", "lf-tab"), kopf = el("tr");
  ["Ziel", "Holz", "Lehm", "Eisen", "Speicher", "Bedarf", ""].forEach(t => kopf.append(el("th", null, t)));
  const th = el("thead"); th.append(kopf); tab.append(th);
  const tb = el("tbody");
  ziele.forEach(d => {
    const z = S.ziele[koord(d)], tr = el("tr");
    tr.append(el("td", "lf-name", d.name + " (" + koord(d) + ")"));
    L.RES.forEach(r => tr.append(el("td", "r", nf.format(d[r]))));
    tr.append(el("td", "r", nf.format(d.storage)));
    const td = el("td", "lf-bedarf");
    const sel = el("select");
    [["ags", "AGs"], ["voll", "Speicher voll"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; o.selected = z.modus === v; sel.append(o); });
    const n = el("input", "df-in"); n.type = "number"; n.min = 1; n.max = 50; n.value = z.ags || 1; n.hidden = z.modus === "voll";
    n.setAttribute("aria-label", "Anzahl AGs");
    sel.addEventListener("change", () => { z.modus = sel.value; n.hidden = z.modus === "voll"; speichern(); rechnen(); });
    n.addEventListener("change", () => { z.ags = Math.max(1, Math.min(50, n.value | 0)); n.value = z.ags; speichern(); rechnen(); });
    td.append(sel, n);
    tr.append(td);
    const weg = el("button", "tw", "Entfernen"); weg.type = "button";
    weg.addEventListener("click", () => zielUmschalten(d));
    zelle(tr, null, weg);
    tb.append(tr);
  });
  tab.append(tb);
  const sc = el("div", "lf-breit"); sc.append(tab); box.append(sc);
}

/* ---------- Dorfliste zum Markieren ---------- */
function zeichneListe() {
  const box = $("liste");
  if (!box) return;
  box.textContent = "";
  if (!D.length) return;
  const f = (S.filter || "").toLowerCase();
  const tab = el("table", "lf-tab"), kopf = el("tr");
  ["Ziel", "Dorf", "Holz", "Lehm", "Eisen", "Speicher", "Händler"].forEach(t => kopf.append(el("th", null, t)));
  const th = el("thead"); th.append(kopf); tab.append(th);
  const tb = el("tbody");
  D.filter(d => !f || (d.name + " " + koord(d)).toLowerCase().includes(f)).forEach(d => {
    const tr = el("tr"), cb = el("input");
    cb.type = "checkbox"; cb.checked = !!S.ziele[koord(d)];
    cb.setAttribute("aria-label", "Als Ziel markieren");
    cb.addEventListener("change", () => zielUmschalten(d));
    zelle(tr, null, cb);
    tr.append(el("td", "lf-name", d.name + " (" + koord(d) + ")"));
    L.RES.forEach(r => { const td = el("td", "r", nf.format(d[r])); if (d[r] >= d.storage * 0.9) td.classList.add("lf-voll"); tr.append(td); });
    tr.append(el("td", "r", nf.format(d.storage)));
    tr.append(el("td", "r", d.frei != null ? d.frei + "/" + d.gesamt : "?"));
    tb.append(tr);
  });
  tab.append(tb);
  box.append(tab);
}

/* ---------- Einstellungen ---------- */
function zeichneCfg() {
  const box = $("cfg");
  box.textContent = "";
  CFG.forEach(([k, t]) => {
    const lab = el("label", null, t + " "), inp = el("input", "df-in");
    inp.type = "number"; inp.min = L.GRENZEN[k][0]; inp.max = L.GRENZEN[k][1];
    inp.value = S.cfg[k] != null ? S.cfg[k] : L.STANDARD[k];
    inp.addEventListener("change", () => { S.cfg[k] = +inp.value; speichern(); rechnen(); });
    lab.append(inp); box.append(lab);
  });
  const k2 = $("kosten");
  k2.textContent = "";
  L.RES.forEach(r => {
    const lab = el("label", null, RES_NAME[r] + " je AG "), inp = el("input", "df-in");
    inp.type = "number"; inp.min = 0; inp.step = 1000;
    inp.value = S.kosten[r] != null ? S.kosten[r] : L.AG_KOSTEN[r];
    inp.addEventListener("change", () => { S.kosten[r] = Math.max(0, +inp.value || 0); speichern(); rechnen(); });
    lab.append(inp); k2.append(lab);
  });
}

/* ---------- Ergebnis ---------- */
async function kopieren(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
  btn.classList.add(ok ? "lf-ok" : "lf-nein");
  setTimeout(() => btn.classList.remove("lf-ok", "lf-nein"), 900);
}
function zahl(n) {
  const b = el("button", "lf-zahl", nf.format(n)); b.type = "button"; b.title = "Klick kopiert die Zahl";
  b.addEventListener("click", () => kopieren(String(n), b));
  return b;
}
function rechnen() {
  ERG = D.length ? L.planen({doerfer: D, ziele: S.ziele, cfg: S.cfg, kosten: S.kosten, laufend: S.laufend, standMs: S.standMs, now: Date.now()}) : null;
  zeichneKarte(); zeichneZiele(); zeichneListe(); zeichneErgebnis(); zeichneLaufend();
}
function zeichneErgebnis() {
  const box = $("plan");
  box.textContent = "";
  if (!ERG || !ERG.ziele.length) { box.append(el("p", "empty", "Erst Produktionsübersicht einfügen und Ziele markieren.")); return; }
  const gesendet = new Set(S.laufend.map(l => l.id));
  ERG.ziele.forEach(z => {
    const sek = el("div", "lf-ziel");
    const kopf = el("div", "lf-kopf");
    kopf.append(el("b", null, z.d.name + " (" + koord(z.d) + ")"));
    const was = z.ziel.modus === "voll" ? "bis Speicher voll" : z.ziel.ags + (z.ziel.ags === 1 ? " AG" : " AGs");
    kopf.append(el("span", "ap-note", was + ", " + z.n + (z.n === 1 ? " Lieferung" : " Lieferungen") +
      (z.ziel.modus !== "voll" ? ", danach Rohstoffe für " + z.agsDanach + (z.agsDanach === 1 ? " AG" : " AGs") : "")));
    sek.append(kopf);
    const info = el("div", "df-sum");
    L.RES.forEach(r => {
      const x = el("div");
      x.append(el("span", null, RES_NAME[r] + " "), el("b", null, "+" + nf.format(z.geliefert[r])));
      if (z.unterwegs[r]) x.append(el("span", "ap-note", " (unterwegs " + nf.format(z.unterwegs[r]) + ")"));
      if (z.ziel.modus !== "voll" && z.fehlt[r] > 0) x.append(el("span", "ap-warn", " fehlt " + nf.format(z.fehlt[r])));
      info.append(x);
    });
    sek.append(info);
    if (z.bed.zuKlein) sek.append(el("p", "ap-warn", "Der Speicher ist kleiner als die Kosten eines AGs. Erst den Speicher ausbauen."));
    else if (z.ziel.modus !== "voll" && z.bed.runden > 1)
      sek.append(el("p", "ap-note", "Passt nicht auf einmal in den Speicher: rund " + z.bed.runden + " Runden. Nach dem Bau neu einlesen und erneut rechnen."));
    const ls = ERG.lieferungen.filter(l => l.nach === z.d);
    if (!ls.length) sek.append(el("p", "ap-note", "Keine Lieferung: kein Lieferdorf in Reichweite mit genug Überschuss und freien Händlern, oder der Speicher ist schon voll."));
    else {
      const tab = el("table", "lf-tab"), k = el("tr");
      ["Von", "Holz", "Lehm", "Eisen", "Händler", "Laufzeit", "Ankunft", "", "Abgeschickt"].forEach(t => k.append(el("th", null, t)));
      const th = el("thead"); th.append(k); tab.append(th);
      const tb = el("tbody");
      ls.forEach(l => {
        const id = lid(l), tr = el("tr");
        if (gesendet.has(id)) tr.classList.add("lf-weg-ok");
        tr.append(el("td", "lf-name", l.von.name + " (" + koord(l.von) + ")"));
        L.RES.forEach(r => zelle(tr, "r", l[r] ? zahl(l[r]) : el("span", "ap-note", "0")));
        tr.append(el("td", "r", String(l.haendler)), el("td", "r", dauer(l.min)), el("td", null, uhr(l.arrMs)));
        zelle(tr, null, marktLink(l));
        const cb = el("input"); cb.type = "checkbox"; cb.checked = gesendet.has(id);
        cb.setAttribute("aria-label", "Abgeschickt");
        cb.addEventListener("change", () => {
          if (cb.checked) {
            const t = Date.now();
            S.laufend.push({id, von: koord(l.von), nach: koord(l.nach), wood: l.wood, stone: l.stone, iron: l.iron, haendler: l.haendler,
                            sendMs: t, arrMs: t + Math.round(l.min * 60000)});
          } else S.laufend = S.laufend.filter(x => x.id !== id);
          speichern(); rechnen();
        });
        zelle(tr, null, cb);
        tb.append(tr);
      });
      tab.append(tb);
      const sc = el("div", "ap-scroll"); sc.append(tab); sek.append(sc);
    }
    box.append(sek);
  });
  $("plan-hint").textContent = ERG.lieferungen.length + (ERG.lieferungen.length === 1 ? " Lieferung" : " Lieferungen") +
    ", " + nf.format(ERG.lieferungen.reduce((s, l) => s + l.haendler, 0)) + " Händler";
}
function zeichneLaufend() {
  const box = $("laufend");
  box.textContent = "";
  const jetzt = Date.now(), offen = S.laufend.filter(l => l.arrMs > jetzt);
  if (!S.laufend.length) { box.append(el("p", "ap-note", "Keine. Abgehakte Lieferungen erscheinen hier und zählen beim nächsten Rechnen mit.")); return; }
  const ul = el("ul", "lf-lauf");
  S.laufend.slice().sort((a, b) => a.arrMs - b.arrMs).forEach(l => {
    const li = el("li", l.arrMs > jetzt ? null : "ap-note",
      l.von + " → " + l.nach + ": " + L.RES.map(r => nf.format(l[r]) + " " + RES_NAME[r]).join(", ") + ", Ankunft " + uhr(l.arrMs) + (l.arrMs > jetzt ? "" : " (angekommen)"));
    ul.append(li);
  });
  const leer = el("button", "tw", "Liste leeren"); leer.type = "button";
  leer.addEventListener("click", () => { S.laufend = []; speichern(); rechnen(); });
  box.append(el("p", "ap-note", offen.length + " unterwegs."), ul, leer);
}

/* ---------- Start ---------- */
laden();
$("prod").value = S.prod || "";
$("filter").value = S.filter || "";
$("prod").addEventListener("input", () => { clearTimeout(window.__lfT); window.__lfT = setTimeout(einlesen, 300); });
$("filter").addEventListener("input", () => { S.filter = $("filter").value; speichern(); zeichneListe(); });
$("neu").addEventListener("click", rechnen);
$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });
zeichneCfg();
einlesen();
idsLaden();
setInterval(() => { if (ERG) zeichneLaufend(); }, 60000);
