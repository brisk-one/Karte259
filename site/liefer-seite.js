/* Reiter „AG-Lieferungen“ (Dennis 18.12.2026 16:12): Produktionsübersicht einfügen, Zieldörfer auf der Karte oder in der
   Liste markieren, je Ziel Anzahl AGs oder „bis Speicher voll“, daraus Marktplatz-Lieferungen mit Link ins Spiel.
   Gerechnet wird in liefer-core.js, liefer.html lädt beides erst nach dem Freischalten. */
const L = window.Liefer;
const SPEICHER = "k259-liefer";
const RES_NAME = {wood: "Holz", stone: "Lehm", iron: "Eisen"};
const CFG = [["restPct", "Rest im Lieferdorf (% Speicher)"], ["maxMin", "Höchstlaufzeit (Minuten)"],
             ["pufferPct", "Puffer im Ziel (% Speicher)"], ["minMenge", "Mindestmenge je Haken"]];
let S = {prod: "", standMs: null, ziele: {}, cfg: {}, laufend: [], filter: "", gegner: "Nice, Nice?!, CB, LYRAN, Schade, KI"};
let D = [], ERG = null, IDS = null, WELT = "de259";

function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (d && typeof d === "object") S = Object.assign(S, d);
  } catch (e) { /* Speicher gesperrt oder kaputt */ }
  if (!S.ziele || typeof S.ziele !== "object") S.ziele = {};
  if (!Array.isArray(S.laufend)) S.laufend = [];
  delete S.kosten;             // AG-Kosten sind fest (Dennis 18.12.2026 16:31)
  if (!S.standard || typeof S.standard !== "object") S.standard = {modus: "ags", ags: 1};
  if (typeof S.gegner !== "string") S.gegner = "Nice, Nice?!, CB, LYRAN, Schade, KI";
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
function anfordernLink(d) {
  if (!IDS) return el("span", "ap-note", "lädt …");
  const id = dorfId(d);
  if (!id) return el("span", "ap-note", IDS.fehler ? "ohne Weltdaten" : "Dorf nicht gefunden");
  const a = el("a", "tw lf-markt", "Anfordern öffnen");
  a.href = "https://" + WELT + ".die-staemme.de/game.php?village=" + id + "&screen=market&mode=call";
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
  if (S.ziele[k]) delete S.ziele[k]; else S.ziele[k] = neuesZiel();
  speichern(); rechnen();
}

/* ---------- Karte: Reiter „Karte“ im iframe (Wunsch Dennis 18.12.2026 16:30) ----------
   karte.html?auswahl=liefer meldet „bereit“ und jede Auswahl; diese Seite schickt eigene Dörfer, Ziele, Lieferwege
   und Gegner-Stämme. Gleiche Herkunft, Nachrichten von anderswo werden verworfen. */
const neuesZiel = () => Object.assign({}, S.standard || {modus: "ags", ags: 1});
const xyKey = d => d.x * 1000 + d.y;
let KARTE_BEREIT = false;
function senden() {
  const f = $("karte-frame");
  if (!KARTE_BEREIT || !f || !f.contentWindow) return;
  f.contentWindow.postMessage({typ: "k259-liefer", eigene: D.map(xyKey),
    ziele: D.filter(d => S.ziele[koord(d)]).map(xyKey),
    wege: ERG ? ERG.lieferungen.map(l => [xyKey(l.von), xyKey(l.nach)]) : [],
    gegner: S.gegner.split(",").map(t => t.trim()).filter(Boolean)}, location.origin);
}
window.addEventListener("message", e => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.typ === "k259-liefer-bereit") { KARTE_BEREIT = true; senden(); }
  if (e.data.typ === "k259-liefer-auswahl" && Array.isArray(e.data.keys)) {
    const neu = new Set(e.data.keys);
    D.forEach(d => {
      const k = koord(d), an = neu.has(xyKey(d));
      if (an && !S.ziele[k]) S.ziele[k] = neuesZiel();
      if (!an && S.ziele[k]) delete S.ziele[k];
    });
    speichern(); rechnen();
  }
});

/* ---------- Zieldörfer ---------- */
function zeichneZiele() {
  const box = $("ziele");
  box.textContent = "";
  const ziele = D.filter(d => S.ziele[koord(d)]);
  if (!ziele.length) { box.append(el("p", "empty", "Noch kein Ziel. Eigenes Dorf auf der Karte oder in der Liste unten anklicken.")); return; }
  // Bedarf für alle Ziele auf einmal (Wunsch Dennis 18.12.2026 16:46); gilt auch für neu gewählte Ziele
  const alle = el("div", "ap-row lf-alle"), sel = el("select"), n = el("input", "df-in"), ok = el("button", "tw", "Für alle übernehmen");
  [["ags", "AGs"], ["voll", "Speicher voll"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; o.selected = S.standard.modus === v; sel.append(o); });
  n.type = "number"; n.min = 1; n.max = 50; n.value = S.standard.ags; n.hidden = S.standard.modus === "voll"; n.setAttribute("aria-label", "Anzahl AGs für alle");
  sel.addEventListener("change", () => { n.hidden = sel.value === "voll"; });
  ok.type = "button";
  ok.addEventListener("click", () => {
    S.standard = {modus: sel.value === "voll" ? "voll" : "ags", ags: Math.max(1, Math.min(50, n.value | 0))};
    Object.keys(S.ziele).forEach(k => { S.ziele[k] = Object.assign({}, S.standard); });
    speichern(); rechnen();
  });
  alle.append(el("b", null, "Bedarf für alle Ziele"), sel, n, ok);
  box.append(alle);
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
  const lab = el("label", null, "Gegner-Stämme (Tag oder Name, mit Komma) "), inp = el("input", "df-in");
  inp.style.width = "22em"; inp.value = S.gegner;
  inp.addEventListener("change", () => { S.gegner = inp.value; speichern(); senden(); });
  lab.append(inp); $("kosten").append(lab);
}

/* ---------- Ergebnis ---------- */
function rechnen() {
  ERG = D.length ? L.planen({doerfer: D, ziele: S.ziele, cfg: S.cfg, laufend: S.laufend, standMs: S.standMs, now: Date.now()}) : null;
  senden(); zeichneZiele(); zeichneListe(); zeichneGruppe(); zeichneErgebnis(); zeichneLaufend();
}

/* ---------- Gruppe „No AG Bau“ (Wunsch Dennis 18.12.2026 16:59) ----------
   Alle eigenen Dörfer außer den Zielen, sortiert nach Name (so stehen sie auch im Spiel). „Ist im Spiel so“ merkt sich den
   Stand; ändern sich danach die Ziele, zeigt die Seite nur noch, was hinzu- oder herauszunehmen ist. */
async function kopieren(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
  const m = el("span", ok ? "ap-note" : "ap-warn", ok ? " kopiert" : " Kopieren nicht möglich");
  btn.after(m); setTimeout(() => m.remove(), 2000);
}
function zeichneGruppe() {
  const box = $("gruppe");
  if (!box) return;
  box.textContent = "";
  if (!D.length) { box.append(el("p", "empty", "Erst die Produktionsübersicht einfügen.")); return; }
  const soll = D.filter(d => !S.ziele[koord(d)]).sort((a, b) => a.name.localeCompare(b.name, "de", {numeric: true}));
  const zeile = d => d.name + " (" + koord(d) + ")";
  const ist = Array.isArray(S.gruppeIst) ? new Set(S.gruppeIst) : null;
  const kopf = el("div", "ap-row");
  kopf.append(el("b", null, soll.length + (soll.length === 1 ? " Dorf" : " Dörfer")));
  // Kopieren nur als Koordinaten x|y: so nimmt sie „Koordinaten hinzufügen“ der Gruppenverwaltung an (Dennis 17:05)
  const koords = ds => ds.map(koord).join(" ");      // mit Leerzeichen getrennt, wie im Beispiel des Spiels „123|456 234|567“
  const knopf = (text, ds) => { const b = el("button", "tw", text); b.type = "button"; b.addEventListener("click", () => kopieren(koords(ds), b)); return b; };
  const alle = knopf("Koordinaten kopieren", soll);
  const fertig = el("button", "tw", "Ist im Spiel so"); fertig.type = "button";
  fertig.title = "Merkt sich diesen Stand; danach zeigt die Seite nur noch Änderungen";
  fertig.addEventListener("click", () => { S.gruppeIst = soll.map(koord); speichern(); zeichneGruppe(); });
  kopf.append(alle, fertig);
  box.append(kopf);
  if (ist) {
    const sollK = new Set(soll.map(koord));
    const dazu = soll.filter(d => !ist.has(koord(d))), weg = D.filter(d => ist.has(koord(d)) && !sollK.has(koord(d)));
    if (!dazu.length && !weg.length) box.append(el("p", "ap-note", "Die Gruppe im Spiel ist aktuell, nichts zu ändern."));
    else {
      if (dazu.length) { const r = el("div", "ap-row"); r.append(el("span", "lf-plus", "Hinzufügen (" + dazu.length + ")"), knopf("Koordinaten kopieren", dazu)); box.append(r, el("pre", "lf-gr", dazu.map(zeile).join("\n"))); }
      if (weg.length) { const r = el("div", "ap-row"); r.append(el("span", "lf-minus", "Herausnehmen, jetzt Ziel (" + weg.length + ")"), knopf("Koordinaten kopieren", weg)); box.append(r, el("pre", "lf-gr", weg.map(zeile).join("\n"))); }
      box.append(el("p", "ap-note", "Danach „Ist im Spiel so“ klicken."));
    }
  }
  const d = el("details"); d.open = !ist;
  d.append(el("summary", "ap-note", "Ganze Liste"), el("pre", "lf-gr", soll.map(zeile).join("\n")));
  box.append(d);
}
function zeichneErgebnis() {
  const box = $("plan");
  box.textContent = "";
  if (!ERG || !ERG.ziele.length) { box.append(el("p", "empty", "Erst Produktionsübersicht einfügen und Ziele markieren.")); return; }
  const angefordert = new Set(S.laufend.map(l => l.ziel).filter(Boolean));
  ERG.ziele.forEach(z => {
    const sek = el("div", "lf-ziel");
    const kopf = el("div", "lf-kopf");
    kopf.append(el("b", null, z.d.name + " (" + koord(z.d) + ")"));
    const was = z.ziel.modus === "voll" ? "bis Speicher voll" : z.ziel.ags + (z.ziel.ags === 1 ? " AG" : " AGs");
    kopf.append(el("span", "ap-note", was + ", " + z.n + (z.n === 1 ? " Haken" : " Haken") +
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
    const schon = angefordert.has(koord(z.d));
    if (!ls.length && !schon) { sek.append(el("p", "ap-note", "Nichts anzufordern: kein Lieferdorf in Reichweite mit genug Überschuss und freien Händlern, oder der Speicher ist schon voll.")); box.append(sek); return; }
    // Anfordern im Spiel: Marktplatz des Zieldorfs, Seite „Rohstoffe anfordern“; danach als angefordert abhaken
    const zeile = el("div", "ap-row");
    if (ls.length) zeile.append(anfordernLink(z.d));
    const lab = el("label", null, " Angefordert"), cb = el("input");
    cb.type = "checkbox"; cb.checked = angefordert.has(koord(z.d));
    cb.addEventListener("change", () => {
      const k = koord(z.d), t = Date.now();
      S.laufend = S.laufend.filter(x => x.ziel !== k);
      if (cb.checked) ls.forEach(l => S.laufend.push({ziel: k, von: koord(l.von), nach: k, wood: l.wood, stone: l.stone, iron: l.iron,
        haendler: l.haendler, sendMs: t, arrMs: t + Math.round(l.min * 60000)}));
      speichern(); rechnen();
    });
    lab.prepend(cb); zeile.append(lab);
    sek.append(zeile);
    if (ls.length && z.res.length < 3)
      sek.append(el("p", "lf-hinweis", "Im Spiel in der Kopfzeile nur " + z.res.map(r => RES_NAME[r]).join(" und ") + " angehakt lassen, " +
        L.RES.filter(r => !z.res.includes(r)).map(r => RES_NAME[r]).join(" und ") + " abwählen."));
    if (!ls.length) { sek.append(el("p", "ap-note", "Angefordert, die Rohstoffe sind unterwegs.")); box.append(sek); return; }
    const tab = el("table", "lf-tab"), k = el("tr");
    ["Haken setzen bei", "Laufzeit", "Holz", "Lehm", "Eisen", "Händler"].forEach(t => k.append(el("th", null, t)));
    const th = el("thead"); th.append(k); tab.append(th);
    const tb = el("tbody");
    ls.slice().sort((a, b) => a.min - b.min).forEach(l => {
      const tr = el("tr");
      tr.append(el("td", "lf-name", l.von.name + " (" + koord(l.von) + ")"), el("td", "r", dauer(l.min)));
      L.RES.forEach(r => tr.append(el("td", "r", "≈ " + nf.format(l[r]))));
      tr.append(el("td", "r", String(l.haendler)));
      tb.append(tr);
    });
    tab.append(tb);
    const sc = el("div", "ap-scroll"); sc.append(tab); sek.append(sc);
    box.append(sek);
  });
  $("plan-hint").textContent = ERG.ziele.filter(z => z.n).length + " Ziele, " + ERG.lieferungen.length + " Lieferdörfer";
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
