/* Staemmeguessr (Name Dennis 20.12.2026 03:00): Oberfläche. Rechenkern staemmeguessr-core.js, Lobby staemmeguessr-live.js.
   Für den PC gebaut: Tipp per Mausklick auf die Weltkarte, Mausrad vergrößert, Ziehen verschiebt (Dennis 20.12.2026 02:04).
   Die Dörfer sind eigene Zeichnungen nach dem Aufbau der Kartensymbole, keine Grafiken des Spiels. Gebaut und geprüft wird
   für dieses Spiel nur das klassische Design (Dennis 20.12.2026 03:14). */
(function () {
"use strict";
const K = window.StaemmeguessrCore, L = window.StaemmeguessrLive;

const MODI = {
  klassik: {name: "Klassik", text: "Fünf Gebiete, alle Namen sichtbar.", runden: 5},
  aufdecken: {name: "Aufdecken", text: "Erst nur Dorfnamen. Jeder Hinweis kostet Punkte.", runden: 5},
  erkunden: {name: "Erkunden", text: "Sieh dich um: Der Ausschnitt lässt sich verschieben.", runden: 5},
  staemme: {name: "Stämme", text: "Nur Stammesfarben, keine Spielernamen.", runden: 5},
  wer: {name: "Wer wohnt hier?", text: "Ein Spieler ist markiert. Welcher von vieren?", runden: 10},
  tag: {name: "Tagesrunde", text: "Jeden Tag dieselben fünf Gebiete für alle.", runden: 5},
  lobby: {name: "Lobby", text: "Bis zu 20 Spieler gleichzeitig. Wer sammelt die meisten Punkte?", runden: 5},
};
const BILD = {
  klassik: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  aufdecken: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
  erkunden: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  staemme: '<path d="M12 3l7 2.5V11c0 4.5-3 8-7 10-4-2-7-5.5-7-10V5.5z"/><path d="M12 3v18M5 11h14"/>',
  wer: '<circle cx="10" cy="8" r="3.4"/><path d="M3.5 20c.6-3.6 3.2-5.6 6.5-5.6 1.2 0 2.3.3 3.2.8"/><path d="M16.5 14.2c.2-1.4 1.2-2.2 2.4-2.2 1.3 0 2.3.9 2.3 2.1 0 1.8-2.3 1.9-2.3 3.6M18.9 20.5v.1"/>',
  tag: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  lobby: '<circle cx="8" cy="9" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M2.5 20c.5-3.4 2.6-5.2 5.5-5.2s5 1.8 5.5 5.2M14.5 15.2c.8-.4 1.6-.6 2.5-.6 2.3 0 4 1.5 4.5 4.4"/>',
};
const ZEITNAME = {0: "Ohne", 20: "20 s", 40: "40 s", 60: "60 s", 90: "90 s"};
const GEBIETNAME = {welt: "Ganze Welt", front: "Fronten", rand: "Weltrand", stamm: "Ein Stamm"};
const KARTENNAME = {mono: "Nur Dörfer", staemme: "Stammesfarben"};
/* Darstellung der Dörfer im Ausschnitt (Wunsch Dennis 20.12.2026 03:11): reine Ansichtssache, deshalb nicht im Link und nicht im Raum der Lobby. */
const DORFNAME = {bild: "Dorfbilder", kachel: "Kacheln"};
const STUFENNAME = {leicht: "Leicht", mittel: "Mittel", schwer: "Schwer"};
const SPIELERFARBEN = ["#f6f1df", "#1f3f99", "#f0c02a", "#b3261e", "#6a1b9a", "#1b1b1b", "#ef7d1a", "#19a39c",
                       "#e06aa8", "#7a4a1e", "#8fd3ff", "#b9b9b9"];
const STAMMFARBEN = ["#c62828", "#1e4fa8", "#e6a100", "#d81b7a", "#111111", "#6a1b9a", "#00838f", "#e65100", "#5d4037", "#455a64"];
const STAMM_REST = ["#8f7f58", "#7d8f86", "#94809c", "#7f8ea0", "#a08c6a"];
const PALETTEN = {
  classic: {gras: ["#7c9a4e", "#76944a", "#82a054"], halm: "rgba(38,66,18,.34)", gitter: "rgba(0,0,0,.15)", boden: "#c8ab72", wald: "#2f5a2a", wald2: "#3f7436", stamm: "#5e3f1a", wasser: "#5b8fb0", ufer: "#3d6a86", welle: "rgba(255,255,255,.6)", huegel: "#9a9461", huegel2: "#857f50",
            dach: "#b08a4a", ziegel: "#a8452c", holz: "#8a6230", holz2: "#5e3f1a", stein: "#c9c3b2", stein2: "#8f897a", schein: "rgba(255,232,130,.85)",
            wand: "#f3e6c4", umriss: "rgba(35,22,6,.88)", neutral: "#a4472c", barbar: "#8d9482", blass: "#b5a987", gold: "#f2c230",
            pergament: "#e8d6a6", fleck: "rgba(120,84,30,.055)", tinte: "#4a3418", gitterWelt: "rgba(74,52,24,.4)",
            schrift: "rgba(60,40,14,.78)", pin: "#b3261e", gegner: "#1f3f99", ziel: "#1b1408", hell: "#fffbe8"},
  futuristic: {gras: ["#0b1a26", "#0a1823", "#0c1c29"], halm: "rgba(72,214,246,.10)", gitter: "rgba(72,214,246,.13)", boden: "#16293a", wald: "#12384a", wald2: "#1a4d63", stamm: "#0d2836", wasser: "#1f6f8f", ufer: "#48d6f6", welle: "rgba(255,255,255,.4)", huegel: "#27465a", huegel2: "#1e3a4c",
            dach: "#3d6478", ziegel: "#2f7f96", holz: "#4d6b7a", holz2: "#2c4c5c", stein: "#8fb0c0", stein2: "#56788a", schein: "rgba(72,214,246,.6)",
            wand: "#cfe9f5", umriss: "rgba(0,0,0,.9)", neutral: "#c0392b", barbar: "#5f7d92", blass: "#44586c", gold: "#ff9f1c",
            pergament: "#071018", fleck: "rgba(72,214,246,.03)", tinte: "#7fd9f2", gitterWelt: "rgba(72,214,246,.3)",
            schrift: "rgba(150,225,250,.75)", pin: "#ff6b81", gegner: "#34e5b0", ziel: "#eafcff", hell: "#eafcff"},
};
const PAL = () => PALETTEN[document.documentElement.dataset.theme] || PALETTEN.classic;
const MAX_ZOOM = 3.2, UMSEHEN = 15;

let W = null, MB = null, AG_MIN = 35, G = null, EBENEN = {}, LAND = null;
const S = {modus: "klassik", zeit: 0, gebiet: "welt", stamm: 0, karte: "mono", dorf: "bild", werStufe: "mittel", phase: "start", fenster: [], erg: [], r: 0,
           stufe: 0, sicht: null, pin: null, andere: [], hover: -1, farben: new Map(), wer: null, antwort: null,
           timer: null, ende: 0, rest: null, einladung: null, tag: null};
const AUS = {cv: null, g: null, px: 0, css: 0, dpr: 1};
const WELT = {cv: null, g: null, px: 0, css: 0, dpr: 1, z: 1, mx: 500, my: 500, zieh: null, animBis: 0, laeuft: false};
const LV = {raum: null, ich: null, n: 0, aufgeloest: 0, aufgeloestUm: 0, frist: 0, herz: null, wache: null, tabelle: null, zuletzt: {}, gesehen: {}};

/* ---------- Kleinkram ---------- */
function merken(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* Speicher gesperrt */ } }
function lesen(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
function zeige(id) { ["lade", "start", "lobby", "spiel", "ende"].forEach(s => { $(s).hidden = s !== id; }); window.scrollTo(0, 0); }
function knopf(text, cls, fn) { const b = el("button", "tw " + (cls || ""), text); b.type = "button"; b.addEventListener("click", fn); return b; }
function hinweis(text) { return el("p", "kr-hinweis", text); }
function doerfer(n) { return n === 1 ? "1 Dorf" : n + " Dörfer"; }
function datumDe(tag) { const p = tag.split("-"); return p[2] + "." + p[1] + "." + p[0]; }
async function kopieren(text, ziel) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const t = el("textarea"); t.value = text; t.style.position = "absolute"; t.style.left = "-9999px"; document.body.appendChild(t); t.select();
    try { ok = document.execCommand("copy"); } catch (f) { ok = false; }
    t.remove();
  }
  if (ziel) ziel.textContent = ok ? "Kopiert." : "Kopieren nicht möglich. Bitte von Hand markieren.";
  return ok;
}
function h2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
function stammFarbe(id) {
  if (!id) return "#cfc7ae";
  const r = W.top.indexOf(id);
  return r >= 0 && r < STAMMFARBEN.length ? STAMMFARBEN[r] : STAMM_REST[id % STAMM_REST.length];
}
function spielerFarbe(p) {
  if (!S.farben.has(p)) S.farben.set(p, S.farben.size % SPIELERFARBEN.length);
  return SPIELERFARBEN[S.farben.get(p)];
}
function effektiv() {
  if (S.modus === "tag") return {zeit: 0, gebiet: "welt", stamm: 0, karte: "mono", stufe: "mittel"};
  return {zeit: S.modus === "lobby" && !S.zeit ? 40 : S.zeit, gebiet: S.gebiet, stamm: S.gebiet === "stamm" ? S.stamm : 0, karte: S.karte, stufe: S.werStufe};
}
function einstText(e) {
  return "Zeitlimit: " + ZEITNAME[e.zeit] + " · Gebiet: " + (e.gebiet === "stamm" && W.stamm.get(e.stamm) ? W.stamm.get(e.stamm).tag : GEBIETNAME[e.gebiet]) +
         (e.modus === "wer" ? " · Schwierigkeit: " + STUFENNAME[e.stufe] : " · Weltkarte: " + KARTENNAME[e.karte]);
}

/* ---------- Schmuck: Symbole, Zähler, Bewegung (Wunsch Dennis 20.12.2026 03:53) ----------
   Alle Zeichnungen sind eigene. Wer im Betriebssystem „Bewegung reduzieren“ eingestellt hat, bekommt keine Animationen. */
const RUHIG = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const ZEICHEN = {
  flagge: '<path d="M6 21V4"/><path d="M6 5h11l-2.5 3.5L17 12H6"/>',
  pfeil: '<path d="M5 12h13M13 6l6 6-6 6"/>',
  krone: '<path d="M4 19h16"/><path d="M4.5 16L3 7l5 4 4-7 4 7 5-4-1.5 9z"/>',
  leute: '<circle cx="8" cy="9" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M2.5 20c.5-3.4 2.6-5.2 5.5-5.2s5 1.8 5.5 5.2M14.5 15.2c.8-.4 1.6-.6 2.5-.6 2.3 0 4 1.5 4.5 4.4"/>',
  haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  kreuz: '<path d="M6 6l12 12M18 6L6 18"/>',
  rolle: '<path d="M8 4h10a2 2 0 012 2v1H10"/><path d="M8 4a2 2 0 00-2 2v12a2 2 0 002 2h9a2 2 0 002-2V7"/><path d="M10 11h5M10 15h5"/>',
  kette: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  nochmal: '<path d="M4 12a8 8 0 0113.7-5.7L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 01-13.7 5.7L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  haus: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-6h4v6"/>',
  wegweiser: '<path d="M12 21V4"/><path d="M12 5h6l2.5 2.5L18 10h-6"/><path d="M12 12H6l-2.5 2.5L6 17h6"/>',
  stiefel: '<path d="M9 3v9l-4 3.2V19h14v-2.6c0-1.6-1-2.4-2.6-2.8L14 12.5V3z"/><path d="M5 19h14"/>',
  auge: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
  kompass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
};
const RANGZEICHEN = ["wegweiser", "stiefel", "auge", "kompass", "krone"];
const MEDFARBE = ["", "#b87333", "#b9bec6", "#e0b021"], MEDNAME = ["", "Bronze", "Silber", "Gold"];
/* 20 gut unterscheidbare Farben für die Spieler einer Lobby */
const LOBBYFARBEN = ["#b3261e", "#1f3f99", "#f0c02a", "#19a39c", "#6a1b9a", "#ef7d1a", "#2e7d32", "#e06aa8", "#7a4a1e", "#8fd3ff",
                     "#1b1b1b", "#b9b9b9", "#9acd32", "#ff7f6e", "#4b0082", "#00695c", "#c2185b", "#827717", "#5c6bc0", "#f6f1df"];
function zeichen(name, cls) {
  const s = el("span", "kr-zeichen " + (cls || ""));
  s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ZEICHEN[name] + "</svg>";
  return s;
}
function knopfMit(name, text, cls, fn) { const b = knopf(text, cls, fn); b.prepend(zeichen(name)); return b; }
function medaille(stufe) {
  const s = el("span", "kr-med");
  if (!stufe) return s;
  s.title = MEDNAME[stufe];
  s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 2h3.6l2 6.5H9.6zM16.5 2h-3.6l-2 6.5h3.5z" fill="#8e1f12" stroke="rgba(35,22,6,.7)" stroke-width=".8"/>' +
    '<circle cx="12" cy="15" r="6.6" fill="' + MEDFARBE[stufe] + '" stroke="rgba(35,22,6,.8)" stroke-width="1.2"/><circle cx="12" cy="15" r="4" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1"/></svg>';
  return s;
}
function schild(farbe, name, cls) {
  const s = el("span", "kr-schild " + (cls || "")), c = rgb(farbe), hell = (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 > 150;
  s.innerHTML = '<svg viewBox="0 0 24 26" aria-hidden="true"><path d="M12 1.5l9 3v8.2c0 5.6-3.8 9.6-9 11.8-5.2-2.2-9-6.2-9-11.8V4.5z" fill="' + farbe +
    '" stroke="rgba(35,22,6,.85)" stroke-width="1.4"/><path d="M12 1.5l9 3v8.2c0 5.6-3.8 9.6-9 11.8z" fill="rgba(0,0,0,.13)"/>' +
    '<text x="12" y="16.4" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="10.5" fill="' + (hell ? "#2b1d06" : "#fffbe8") + '"></text></svg>';
  s.querySelector("text").textContent = (String(name || "?").trim()[0] || "?").toUpperCase();
  return s;
}
/* Zahl hochzählen lassen, etwa die Punkte nach einem Tipp. */
function zaehlen(ziel, von, bis, ms, fmt) {
  fmt = fmt || K.zahl;
  if (RUHIG || !ms || von === bis) { ziel.textContent = fmt(bis); return; }
  const t0 = performance.now();
  const schritt = t => {
    const a = Math.max(0, Math.min(1, (t - t0) / ms)), w = 1 - Math.pow(1 - a, 3);
    ziel.textContent = fmt(von + (bis - von) * w);
    if (a < 1 && ziel.isConnected) requestAnimationFrame(schritt);
  };
  ziel.textContent = fmt(von); requestAnimationFrame(schritt);
  setTimeout(() => { if (ziel.isConnected) ziel.textContent = fmt(bis); }, ms + 400);      // falls der Browser im Hintergrund keine Bilder zeichnet
}
/* Die Weltkarte für eine Weile fortlaufend neu zeichnen (fallender Tipp, wachsende Linie). */
function weltAnim(ms) {
  if (RUHIG) { weltZeichnen(); return; }
  WELT.animBis = Math.max(WELT.animBis || 0, performance.now() + ms);
  if (WELT.laeuft) return;
  WELT.laeuft = true;
  const schritt = () => {
    weltZeichnen();
    if (performance.now() < WELT.animBis && !$("spiel").hidden) requestAnimationFrame(schritt);
    else { WELT.laeuft = false; weltZeichnen(); }
  };
  requestAnimationFrame(schritt);
}
function blende(text) {
  const b = $("blende");
  b.textContent = text; b.classList.remove("an");
  if (RUHIG) return;
  void b.offsetWidth; b.classList.add("an");
}
function namensfeld() {
  const name = el("input");
  name.type = "text"; name.maxLength = 20; name.placeholder = "Dein Name"; name.setAttribute("aria-label", "Dein Name"); name.value = lesen("k259-staemmeguessr-name") || "";
  name.addEventListener("input", () => merken("k259-staemmeguessr-name", name.value.trim().slice(0, 20)));
  return name;
}

/* ---------- Start ---------- */
const SEGS = [];
function seg(id, liste, holen, setzen) {
  const box = $(id);
  liste.forEach(([wert, text]) => {
    const b = knopf(text, "", () => { setzen(wert); startAktualisieren(); });
    b.dataset.wert = wert;
    box.appendChild(b);
  });
  SEGS.push([box, holen]);
}
function startBauen() {
  const box = $("modi");
  Object.keys(MODI).forEach(id => {
    const b = el("button", "kr-modus");
    b.type = "button"; b.setAttribute("role", "radio"); b.dataset.modus = id;
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + BILD[id] + "</svg>";
    b.append(el("b", null, MODI[id].name), el("span", null, MODI[id].text));
    b.addEventListener("click", () => { S.modus = id; startAktualisieren(); });
    box.appendChild(b);
  });
  seg("f-zeit", K.ZEITEN.map(z => [z, ZEITNAME[z]]), () => S.zeit, v => { S.zeit = v; });
  seg("f-gebiet", K.GEBIETE.map(g => [g, GEBIETNAME[g]]), () => S.gebiet, v => { S.gebiet = v; });
  const sel = el("select"); sel.id = "stammwahl"; sel.setAttribute("aria-label", "Stamm");
  sel.appendChild(new Option("Stamm wählen", "0"));
  W.top.slice(0, 40).forEach(id => { const s = W.stamm.get(id); sel.appendChild(new Option(s.tag + " (" + doerfer(s.doerfer) + ")", String(id))); });
  sel.addEventListener("change", () => { S.stamm = +sel.value; startAktualisieren(); });
  $("f-gebiet").appendChild(sel);
  seg("f-karte", K.KARTEN.map(k => [k, KARTENNAME[k]]), () => S.karte, v => { S.karte = v; });
  seg("f-stufe", K.WER_STUFEN.map(k => [k, STUFENNAME[k]]), () => S.werStufe, v => { S.werStufe = v; });
  seg("f-dorf", Object.keys(DORFNAME).map(k => [k, DORFNAME[k]]), () => S.dorf, v => { S.dorf = v; });
}
function startAktualisieren() {
  merken("k259-staemmeguessr-einst", {modus: S.modus, zeit: S.zeit, gebiet: S.gebiet, stamm: S.stamm, karte: S.karte, dorf: S.dorf, stufe: S.werStufe});
  document.querySelectorAll(".kr-modus").forEach(b => b.setAttribute("aria-checked", String(b.dataset.modus === S.modus)));
  const fest = S.modus === "tag", e = effektiv();
  SEGS.forEach(([box, holen]) => box.querySelectorAll("button").forEach(b => {
    if (box.id === "f-stufe") { box.hidden = S.modus !== "wer"; b.setAttribute("aria-pressed", String(S.werStufe === b.dataset.wert)); b.disabled = false; return; }
    if (box.id === "f-dorf") { b.setAttribute("aria-pressed", String(S.dorf === b.dataset.wert)); b.disabled = false; return; }
    const wert = box.id === "f-zeit" ? e.zeit : box.id === "f-gebiet" ? e.gebiet : e.karte;
    b.setAttribute("aria-pressed", String(String(wert) === b.dataset.wert));
    b.disabled = fest || (box.id === "f-karte" && S.modus === "wer") || (box.id === "f-zeit" && S.modus === "lobby" && b.dataset.wert === "0");
  }));
  const sel = $("stammwahl");
  sel.hidden = fest || S.gebiet !== "stamm"; sel.value = String(S.stamm || 0);
  const zeile = $("startzeile");
  zeile.replaceChildren();
  const fehltStamm = !fest && S.gebiet === "stamm" && !S.stamm;
  if (S.modus === "tag") {
    const heute = K.tagBerlin(), alt = lesen("k259-staemmeguessr-tag");
    if (alt && alt.tag === heute) {
      zeile.append(knopf("Ergebnis von heute ansehen", "kr-haupt", () => tagZeigen(alt)),
                   hinweis("Die Tagesrunde vom " + datumDe(heute) + " hast du schon gespielt. Morgen wartet eine neue."));
    } else {
      zeile.append(knopfMit("flagge", "Tagesrunde beginnen", "kr-haupt", () => spielBeginnen()),
                   hinweis("Runde vom " + datumDe(heute) + ". Fünf Gebiete, ohne Zeitlimit, für alle gleich."));
    }
  } else if (S.modus === "lobby") {
    if (L.verfuegbar()) {
      const auf = knopfMit("leute", "Lobby eröffnen", "kr-haupt", lobbyEroeffnen);
      auf.disabled = fehltStamm;
      zeile.append(namensfeld(), auf, hinweis("Du bekommst einen Link, über den bis zu " + K.LOBBY_MAX + " Spieler beitreten. Alle tippen gleichzeitig."));
    } else zeile.append(hinweis("Die Lobby ist gerade nicht erreichbar."));
  } else {
    const los = knopfMit("flagge", "Spiel beginnen", "kr-haupt", () => spielBeginnen());
    los.disabled = fehltStamm;
    zeile.append(los);
    if (fehltStamm) zeile.append(hinweis("Wähle zuerst einen Stamm."));
  }
  if (fehltStamm && S.modus === "lobby") zeile.append(hinweis("Wähle zuerst einen Stamm."));
}
function einladungZeigen(l) {
  const box = $("einladung-body");
  box.replaceChildren();
  $("einladung").hidden = false;
  if (l.live) {
    box.append(hinweis("Du wurdest in eine Lobby eingeladen."), knopfMit("leute", "Einladung ansehen", "kr-haupt", () => lobbyGast(l.live)));
    return;
  }
  box.append(hinweis("Jemand fordert dich heraus: " + MODI[l.modus].name + ", " + MODI[l.modus].runden + " Runden. " + einstText(l) + "."),
             knopf("Herausforderung annehmen", "kr-haupt", () => {
               S.modus = l.modus; S.zeit = l.zeit; S.gebiet = l.gebiet; S.stamm = l.stamm; S.karte = l.karte; S.werStufe = l.stufe;
               spielBeginnen(l.startwert);
             }));
}

/* ---------- Spielablauf ---------- */
function spielBeginnen(startwert) {
  const e = effektiv(), m = MODI[S.modus];
  S.tag = S.modus === "tag" ? K.tagBerlin() : null;
  if (S.tag) startwert = null;                                    // die Tagesrunde kommt immer aus dem Datum
  G = {modus: S.modus, startwert: startwert || (S.tag ? K.tagesStartwert(S.tag) : K.neuerStartwert()), zeit: e.zeit, gebiet: e.gebiet,
       stamm: e.stamm, karte: e.karte, stufe: e.stufe, runden: m.runden, D: W.D, live: false, ausLink: !!startwert};
  G.minPunkte = G.modus === "wer" ? K.werGrenze(W, G.stufe) : 0;
  S.fenster = K.runden(G.startwert, W, {gebiet: G.gebiet, stamm: G.stamm, minEigene: G.modus === "wer" ? 3 : 0, minPunkte: G.minPunkte, stufe: G.modus === "wer" ? G.stufe : ""}, m.runden).filter(Boolean);
  if (!S.fenster.length) return;
  S.erg = []; S.r = 0;
  zeige("spiel"); groesse(); rundeBeginnen();
}
function sichtArt() {
  if (S.phase !== "runde") return "spieler";                      // nach dem Tipp liegt alles offen
  if (G.modus === "staemme") return "staemme";
  if (G.modus === "wer") return "wer";
  if (G.modus === "aufdecken") return S.stufe === 0 ? "neutral" : S.stufe === 1 ? "staemme" : "spieler";
  return "spieler";
}
function rundeBeginnen() {
  const f = S.fenster[S.r];
  S.phase = "runde"; S.stufe = 0; S.pin = null; S.andere = []; S.meinTipp = null; S.hover = -1; S.antwort = null; S.farben = new Map();
  S.sicht = {x0: f.x0, y0: f.y0, gr: f.gr};
  S.wer = G.modus === "wer" ? K.werFrage(K.zufall(G.startwert + "|wer|" + S.r), W, f, G.minPunkte) : null;
  WELT.z = 1; WELT.mx = MB.x0 + MB.seite / 2; WELT.my = MB.y0 + MB.seite / 2;
  $("koord").hidden = true; $("tip").hidden = true;
  $("aus-titel").textContent = G.modus === "wer" ? "Wer wohnt hier?" : "Wo liegt dieses Gebiet?";
  AUS.cv.classList.toggle("zieh", G.modus === "erkunden");
  zeitStarten(); kopf(); legende(); stammLegende(); aktionen(); ausZeichnen(); weltZeichnen();
  blende("Runde " + (S.r + 1));
}
function zeitStarten() {
  zeitStoppen();
  S.rest = null;
  if (!G.zeit) return;
  S.dauer = G.zeit * 1000;
  S.ende = Date.now() + S.dauer;
  S.timer = setInterval(tick, 200);
  $("lunte").hidden = false;
  tick(); zeitBild();
}
function zeitStoppen() {
  if (S.timer) clearInterval(S.timer);
  S.timer = null;
  $("lunte").hidden = true; $("lunte").classList.remove("knapp"); $("buehne").classList.remove("knapp");
}
/* Die Lunte brennt gleichmäßig ab, der Ring der Uhr leert sich: So sieht man die Zeit laufen (Wunsch Dennis 20.12.2026 03:53). */
function zeitBild() {
  if (!S.timer) return;
  const a = Math.max(0, Math.min(1, (S.ende - Date.now()) / S.dauer));
  $("lunte-rest").style.width = (a * 100) + "%";
  const ring = document.querySelector("#kr-zeit .ring");
  if (ring) ring.style.strokeDashoffset = String(100 - a * 100);
  requestAnimationFrame(zeitBild);
}
function tick() {
  S.rest = Math.max(0, Math.ceil((S.ende - Date.now()) / 1000));
  const z = $("kr-zeit"), knapp = S.rest <= 10;
  if (z) {
    z.querySelector("b").textContent = S.rest >= 60 ? Math.floor(S.rest / 60) + ":" + String(S.rest % 60).padStart(2, "0") : String(S.rest);
    z.classList.toggle("knapp", knapp);
  }
  $("lunte").classList.toggle("knapp", knapp); $("buehne").classList.toggle("knapp", knapp && S.rest > 0);
  if (Date.now() >= S.ende) { zeitStoppen(); if (G.modus === "wer") werAntwort(-1); else tippAbgeben(); }
}
function tippAbgeben() {
  if (S.phase !== "runde" || G.modus === "wer") return;
  zeitStoppen();
  const f = S.fenster[S.r], max = G.modus === "aufdecken" ? K.AUFDECK_STUFEN[S.stufe] : K.MAX_PUNKTE;
  const d = S.pin ? K.abstand(S.pin.x, S.pin.y, f) : null, p = K.punkte(d, G.D, max);
  if (G.live) { liveTipp(p); return; }
  S.erg[S.r] = {f, d, p, max, pin: S.pin};
  aufloesen();
}
function werAntwort(p) {
  if (S.phase !== "runde") return;
  zeitStoppen();
  S.antwort = p;
  S.erg[S.r] = {f: S.fenster[S.r], p: p === S.wer.ziel ? 1 : 0, ziel: S.wer.ziel, wahl: p};
  aufloesen();
}
function aufloesen() {
  const f = S.fenster[S.r];
  const vorher = S.erg.reduce((sum, e, i) => sum + (e && i !== S.r ? e.p : 0), 0);
  S.phase = "aufloesung"; S.farben = new Map(); S.aufZeit = performance.now(); S.frisch = true;
  S.sicht = {x0: f.x0, y0: f.y0, gr: f.gr};
  const k = $("koord");
  k.textContent = K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + " · " + f.x0 + "|" + f.y0 + " bis " + (f.x0 + f.gr - 1) + "|" + (f.y0 + f.gr - 1);
  k.hidden = false; $("tip").hidden = true;
  AUS.cv.classList.remove("zieh");
  // Karte so legen, dass Tipp und Ziel beide zu sehen sind
  const zx = f.x0 + f.gr / 2, zy = f.y0 + f.gr / 2, pins = [S.pin].concat(S.andere).filter(Boolean);
  let weit = 30, sx = zx, sy = zy;
  pins.forEach(p => { weit = Math.max(weit, Math.abs(p.x - zx) * 2 + 30, Math.abs(p.y - zy) * 2 + 30); });
  if (pins.length === 1) { sx = (zx + pins[0].x) / 2; sy = (zy + pins[0].y) / 2; weit = Math.max(40, Math.abs(pins[0].x - zx) * 1.5 + 30, Math.abs(pins[0].y - zy) * 1.5 + 30); }
  WELT.z = Math.max(1, Math.min(MAX_ZOOM, MB.seite / weit));
  WELT.mx = sx; WELT.my = sy; weltKlemmen();
  kopf(); legende(); aktionen(); ausZeichnen(); weltAnim(1000);
  const sb = document.querySelector("#kr-summe b");
  if (sb && S.erg[S.r] && G.modus !== "wer") zaehlen(sb, vorher, vorher + S.erg[S.r].p, 900);
  S.frisch = false;
}
function weiter() {
  if (S.phase !== "aufloesung") return;
  if (G.live) { if (LV.n >= K.LOBBY_RUNDEN) lobbyEnde(); else lobbyNaechste(); return; }
  if (S.r + 1 < S.fenster.length) { S.r++; rundeBeginnen(); } else ende();
}

/* ---------- Kopfzeile, Legenden, Aktionen ---------- */
function wert(label, text, cls, id) {
  const s = el("span", "wert " + (cls || ""));
  if (id) s.id = id;
  s.append(label + " ", el("b", null, text));
  return s;
}
/* Ein Punkt je Runde, gefärbt wie die Medaille der Runde. */
function pips() {
  const box = el("span", "kr-pips"), n = G.live ? K.LOBBY_RUNDEN : S.fenster.length;
  for (let i = 0; i < n; i++) {
    const e = S.erg[i], p = el("i");
    if (e) p.className = G.modus === "wer" ? (e.p ? "m3" : "m0") : "m" + K.medaille(e.p, e.max || K.MAX_PUNKTE);
    else if (i === S.r) p.className = "jetzt";
    box.appendChild(p);
  }
  return box;
}
function kopf() {
  const box = $("kopf"), summe = S.erg.reduce((s, e) => s + (e ? e.p : 0), 0);
  box.replaceChildren(el("span", "name", MODI[G.modus].name));
  box.append(wert("Runde", (S.r + 1) + " von " + (G.live ? K.LOBBY_RUNDEN : S.fenster.length)), pips(),
             G.modus === "wer" ? wert("Richtig", String(summe)) : wert("Punkte", K.zahl(summe), "", "kr-summe"));
  if (G.live && LV.tabelle && LV.tabelle.length) {
    const ich = LV.tabelle.find(z => z.k === LV.ich);
    if (ich) box.append(wert("Platz", ich.platz + " von " + LV.tabelle.length));
  }
  if (S.phase === "runde" && S.timer) {
    const u = el("span", "kr-uhr");
    u.id = "kr-zeit";
    u.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="bahn" cx="20" cy="20" r="16"/><circle class="ring" cx="20" cy="20" r="16" pathLength="100"/></svg>';
    u.appendChild(el("b"));
    box.append(u);
  }
  const r = el("span", "rechts");
  r.appendChild(knopf("Zum Start", "", zumStart));
  box.appendChild(r);
  if (S.timer) tick();
}
function legendenZeile(farbe, fett, neben, anzahl) {
  const z = el("div", "kr-leg"), i = el("i");
  i.style.background = farbe;
  z.append(i, el("b", null, fett));
  if (neben) z.appendChild(el("span", null, neben));
  z.appendChild(el("em", null, anzahl));
  return z;
}
function legende() {
  const box = $("legende"), art = sichtArt(), v = S.sicht;
  box.replaceChildren();
  if (art === "neutral") { box.appendChild(hinweis("Noch sind keine Namen aufgedeckt. Fahre mit der Maus über ein Dorf, um seinen Namen zu lesen.")); return; }
  if (art === "wer") { box.appendChild(hinweis("Gesucht ist der Spieler mit den goldenen Dörfern. Fahre mit der Maus über ein Dorf, um seinen Namen zu lesen.")); return; }
  const gruppen = new Map();
  K.fenster(W, Math.round(v.x0), Math.round(v.y0), v.gr).forEach(i => {
    const d = K.dorf(W, i), key = d.p < 0 ? "b" : art === "staemme" ? "s" + d.stammId : "p" + d.p;
    if (!gruppen.has(key)) gruppen.set(key, {d, n: 0});
    gruppen.get(key).n++;
  });
  [...gruppen.values()].sort((a, b) => b.n - a.n || (a.d.p - b.d.p)).forEach(({d, n}) => {
    if (d.p < 0) box.appendChild(legendenZeile(PAL().barbar, "Barbarendörfer", "", doerfer(n)));
    else if (art === "staemme") box.appendChild(legendenZeile(stammFarbe(d.stammId), d.tag || "Ohne Stamm", d.stamm, doerfer(n)));
    else box.appendChild(legendenZeile(spielerFarbe(d.p), d.spieler, d.tag ? "[" + d.tag + "]" : "", doerfer(n)));
  });
}
function stammLegende() {
  const box = $("stammlegende");
  box.replaceChildren();
  box.hidden = G.karte !== "staemme";
  if (box.hidden) return;
  W.top.slice(0, STAMMFARBEN.length).forEach((id, i) => {
    const z = el("div", "kr-leg"), f = el("i");
    f.style.background = STAMMFARBEN[i];
    z.append(f, el("b", null, W.stamm.get(id).tag));
    box.appendChild(z);
  });
}
function aktionen() {
  const a = $("aktion-aus"), w = $("aktion-welt");
  a.replaceChildren(); w.replaceChildren();
  const f = S.fenster[S.r];
  if (S.phase === "runde") {
    if (G.modus === "aufdecken") {
      const naechste = ["Stammesfarben", "Spielernamen", "größerer Ausschnitt"][S.stufe];
      if (naechste) {
        a.append(knopf("Hinweis aufdecken", "kr-gross", aufdecken),
                 hinweis("Als Nächstes: " + naechste + ". Danach gibt es höchstens " + K.zahl(K.AUFDECK_STUFEN[S.stufe + 1]) + " Punkte."));
      } else a.appendChild(hinweis("Alle Hinweise sind aufgedeckt. Höchstens " + K.zahl(K.AUFDECK_STUFEN[S.stufe]) + " Punkte."));
    } else if (G.modus === "erkunden") {
      a.append(knopf("Zurück zum Ausgangspunkt", "kr-gross", () => { S.sicht = {x0: f.x0, y0: f.y0, gr: f.gr}; legende(); ausZeichnen(); }),
               hinweis("Ziehe den Ausschnitt mit der Maus. Gesucht ist der Ausgangspunkt."));
    } else if (G.modus === "staemme") a.appendChild(hinweis("Fahre mit der Maus über ein Dorf, um seinen Stamm zu sehen."));
    else if (G.modus !== "wer") a.appendChild(hinweis("Fahre mit der Maus über ein Dorf, um mehr zu erfahren."));
    if (G.modus === "wer") {
      const box = el("div", "kr-antworten");
      S.wer.optionen.forEach(p => box.appendChild(knopf(W.spieler[p][1], "", () => werAntwort(p))));
      w.appendChild(box);
    } else {
      const b = knopfMit("flagge", "Tipp abgeben", "kr-haupt", tippAbgeben);
      b.id = "tipp"; b.disabled = !S.pin;
      w.append(hinweis(S.pin ? "Tipp gesetzt. Ein weiterer Klick versetzt ihn." : "Klicke auf die Karte, um deinen Tipp zu setzen. Das Mausrad vergrößert."), b);
    }
    return;
  }
  if (S.phase === "warten") {
    const gt = lobbyGetippt();
    w.appendChild(el("p", "kr-hinweis kr-wartet", "Dein Tipp ist abgegeben. " + gt.da + " von " + gt.alle + " haben getippt"));
    return;
  }
  const e = S.erg[S.r], erg = el("div", "kr-ergebnis");
  if (G.modus === "wer") {
    const box = el("div", "kr-antworten");
    S.wer.optionen.forEach(p => {
      const b = knopf(W.spieler[p][1], p === e.ziel ? "richtig" : p === e.wahl ? "falsch" : "", () => {});
      if (p === e.ziel) b.prepend(zeichen("haken")); else if (p === e.wahl) b.prepend(zeichen("kreuz"));
      b.disabled = true;
      box.appendChild(b);
    });
    erg.append(el("b", e.p ? "gut" : "schlecht", e.p ? "Richtig." : e.wahl < 0 ? "Die Zeit ist um." : "Leider falsch."),
               "Hier wohnt " + W.spieler[e.ziel][1] + ". Das Gebiet liegt in " + K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + ".");
    w.append(box, erg);
  } else {
    const kz = el("b", e.p >= e.max * 0.6 ? "gut" : e.p < e.max * 0.2 ? "schlecht" : null), zahl = el("span", "zaehler");
    kz.append(e.d == null ? "Kein Tipp: " : e.d === 0 ? "Volltreffer: " : (e.d < 1 ? "Knapp" : K.zahl(Math.round(e.d)) + (Math.round(e.d) === 1 ? " Feld" : " Felder")) + " daneben: ", zahl, " Punkte");
    if (S.frisch) zaehlen(zahl, 0, e.p, 900); else zahl.textContent = K.zahl(e.p);
    const m = medaille(K.medaille(e.p, e.max));
    if (S.frisch) m.classList.add("neu");
    kz.appendChild(m);
    erg.appendChild(kz);
    let text = "Das Gebiet liegt in " + K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + ".";
    if (e.d >= 1) text += " Ein Adelsgeschlecht wäre " + K.laufzeit(e.d, AG_MIN) + " Stunden unterwegs.";
    if (e.max < K.MAX_PUNKTE) text += " Möglich waren höchstens " + K.zahl(e.max) + " Punkte.";
    erg.append(text);
    w.appendChild(erg);
  }
  if (G.live) {
    if (LV.n >= K.LOBBY_RUNDEN) w.appendChild(knopfMit("krone", "Zur Siegerehrung", "kr-haupt", lobbyEnde));
    else if (lobbyLeiter()) w.appendChild(knopfMit("pfeil", "Nächste Runde", "kr-haupt", weiter));
    else w.appendChild(el("p", "kr-hinweis kr-wartet", "Der Gastgeber startet die nächste Runde"));
  } else w.appendChild(knopfMit(S.r + 1 < S.fenster.length ? "pfeil" : "krone", S.r + 1 < S.fenster.length ? "Nächste Runde" : "Zur Auswertung", "kr-haupt", weiter));
}
function aufdecken() {
  if (S.phase !== "runde" || S.stufe >= 3) return;
  S.stufe++;
  const f = S.fenster[S.r];
  S.sicht = S.stufe === 3 ? {x0: f.x0 - 5, y0: f.y0 - 5, gr: 20} : {x0: f.x0, y0: f.y0, gr: f.gr};
  S.farben = new Map();
  legende(); aktionen(); ausZeichnen();
}
function zumStart() {
  zeitStoppen(); liveSchliessen();
  S.phase = "start"; G = null;
  zeige("start"); startAktualisieren();
}

/* ---------- Ausschnitt zeichnen ---------- */
function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
/* Dorfbild: eine kleine Siedlung in Schrägsicht, sechs Ausbaustufen nach Punkten wie auf der Karte im Spiel (unter 300,
   1.000, 3.000, 9.000, 11.000, darüber): Hütten, Zaun, Palisade, Steinmauer mit Türmen. Besitzerfarbe als Punkt oben links
   und als Ring am Boden, Bonusdörfer mit Schein. Eigene Zeichnung in eigenem Stil, bewusst kein Nachbau der Grafiken des
   Spiels (Dennis 20.12.2026 03:56 und 04:17, Entscheidung Claude zum Nachbau). */
function dorfStufe(p) { return p < 300 ? 1 : p < 1000 ? 2 : p < 3000 ? 3 : p < 9000 ? 4 : p < 11000 ? 5 : 6; }
const HUETTEN = [
  [[-0.32, 0.1], [0.3, -0.05]],
  [[-0.42, 0.05], [0.36, 0.2], [0.02, -0.38]],
  [[-0.46, -0.08], [0.44, 0.02], [0, -0.5], [-0.05, 0.42]],
  [[-0.54, -0.1], [0.54, -0.02], [-0.12, -0.56], [0.3, 0.42], [-0.38, 0.4]],
  [[-0.6, -0.1], [0.6, -0.04], [-0.3, -0.56], [0.28, -0.52], [-0.4, 0.4], [0.4, 0.42]],
  [[-0.64, -0.08], [0.64, -0.04], [-0.34, -0.58], [0.32, -0.56], [-0.46, 0.38], [0.46, 0.4], [0, 0.56]],
];
/* Ein Haus von schräg vorn: Wand, Giebeldach, kleine Tür. */
function huette(g, x, y, s, pal, lw, dach) {
  const w = s, h = s * 0.5, d = s * 0.62;
  g.lineWidth = lw; g.strokeStyle = pal.umriss; g.lineJoin = "round";
  g.fillStyle = pal.wand; g.beginPath(); g.rect(x - w / 2, y - h, w, h); g.fill(); g.stroke();
  g.fillStyle = dach; g.beginPath(); g.moveTo(x - w * 0.64, y - h + lw * 0.3); g.lineTo(x - w * 0.22, y - h - d); g.lineTo(x + w * 0.22, y - h - d); g.lineTo(x + w * 0.64, y - h + lw * 0.3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = pal.umriss; g.fillRect(x - w * 0.09, y - h * 0.62, w * 0.18, h * 0.62);
}
function wachturm(g, x, y, s, pal, lw, dach) {
  g.lineWidth = lw; g.strokeStyle = pal.umriss; g.lineJoin = "round";
  g.fillStyle = pal.stein; g.beginPath(); g.rect(x - s * 0.5, y - s * 1.5, s, s * 1.5); g.fill(); g.stroke();
  g.fillStyle = pal.stein2; g.fillRect(x + s * 0.08, y - s * 1.5 + lw / 2, s * 0.42 - lw / 2, s * 1.5 - lw);
  g.fillStyle = dach; g.beginPath(); g.moveTo(x - s * 0.72, y - s * 1.45); g.lineTo(x, y - s * 2.45); g.lineTo(x + s * 0.72, y - s * 1.45); g.closePath(); g.fill(); g.stroke();
}
/* Mauerform je Ausbaustufe (Dennis 20.12.2026 04:26: die Form ist das wichtigste Erkennungszeichen): rund bis Stufe 3, dann
   Sechseck, Siebeneck, Achteck, mit wachsender Zahl an Türmchen. Zuordnung der Stufen ist eine Annahme, bis Dennis sie bestätigt. */
const MAUER_ECKEN = [0, 0, 0, 6, 7, 8], MAUER_TUERME = [0, 0, 0, 3, 7, 8];
function mauerEcken(mx, my, rx, ry, n) {
  const out = [];
  for (let k = 0; k < n; k++) { const a = Math.PI / 2 + Math.PI / n + 2 * Math.PI * k / n; out.push([mx + Math.cos(a) * rx, my + Math.sin(a) * ry]); }
  return out;
}
function mauerPfad(g, mx, my, rx, ry, n) {
  g.beginPath();
  if (!n) { g.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2); return; }
  mauerEcken(mx, my, rx, ry, n).forEach((p, k) => g[k ? "lineTo" : "moveTo"](p[0], p[1]));
  g.closePath();
}
function dorfZeichnen(g, sx, sy, c, farbe, d, pal, stark) {
  const st = dorfStufe(d.punkte), mx = sx + c * 0.53, my = sy + c * 0.6, lw = Math.max(1, c * 0.022), n = MAUER_ECKEN[st - 1];
  const rx = c * [0.2, 0.26, 0.3, 0.34, 0.37, 0.39][st - 1], ry = rx * 0.62, hoch = c * [0, 0.02, 0.07, 0.085, 0.1, 0.115][st - 1];
  const stein = st >= 4, wandf = stein ? pal.stein : pal.holz, wandd = stein ? pal.stein2 : pal.holz2;
  g.lineJoin = "round";
  if (d.bonus) {                                                    // Bonusdorf: heller Schein
    const s = g.createRadialGradient(mx, my, rx * 0.5, mx, my, rx * 1.7);
    s.addColorStop(0, pal.schein); s.addColorStop(1, "rgba(255,236,150,0)");
    g.fillStyle = s; ell(g, mx, my, rx * 1.7, ry * 2.2); g.fill();
  }
  g.fillStyle = "rgba(0,0,0,.26)"; mauerPfad(g, mx + c * 0.03, my + c * 0.06, rx * 1.14, ry * 1.2, n); g.fill();
  // Ring am Boden in der Farbe des Besitzers
  g.fillStyle = farbe; mauerPfad(g, mx, my + c * 0.012, rx * 1.17, ry * 1.22, n); g.fill();
  g.lineWidth = lw; g.strokeStyle = pal.umriss; g.stroke();
  if (stark) { g.lineWidth = Math.max(2, c * 0.055); g.strokeStyle = pal.hell; mauerPfad(g, mx, my + c * 0.012, rx * 1.17 + c * 0.05, ry * 1.22 + c * 0.05, n); g.stroke(); }
  // Mauer als Körper: Außenwand unten, Hof oben eingesetzt
  if (st >= 3) {
    g.fillStyle = wandd; mauerPfad(g, mx, my, rx, ry, n); g.fill(); g.lineWidth = lw; g.strokeStyle = pal.umriss; g.stroke();
    g.fillStyle = wandf; mauerPfad(g, mx, my - hoch, rx, ry, n); g.fill(); g.stroke();
    g.fillStyle = pal.boden; mauerPfad(g, mx, my - hoch, rx - c * 0.05, ry - c * 0.042, n); g.fill(); g.stroke();
    g.strokeStyle = pal.umriss; g.lineWidth = Math.max(1, lw * 0.8); g.beginPath();
    if (n) mauerEcken(mx, my, rx, ry, n).forEach(p => { if (p[1] > my - ry * 0.2) { g.moveTo(p[0], p[1] - hoch); g.lineTo(p[0], p[1]); } });       // Kanten der Vorderseite
    else for (let k = 1; k < 12; k++) { const a = Math.PI * k / 12, px = mx + Math.cos(a) * rx, py = my + Math.sin(a) * ry; g.moveTo(px, py - hoch + lw); g.lineTo(px, py - lw * 0.5); }
    g.stroke();
    g.fillStyle = pal.umriss; g.beginPath(); g.rect(mx - c * 0.035, my + ry * (n ? Math.cos(Math.PI / n) : 1) - hoch * 0.78, c * 0.07, hoch * 0.78); g.fill();          // Tor
  } else {
    g.fillStyle = pal.boden; ell(g, mx, my, rx, ry); g.fill(); g.lineWidth = lw; g.strokeStyle = pal.umriss; g.stroke();
    if (st === 2) { g.setLineDash([c * 0.035, c * 0.03]); g.lineWidth = Math.max(1.5, c * 0.03); g.strokeStyle = pal.holz2; ell(g, mx, my, rx * 0.9, ry * 0.9); g.stroke(); g.setLineDash([]); }
  }
  // Gebäude und Türmchen von hinten nach vorn
  const hs = c * [0.17, 0.155, 0.14, 0.125, 0.115, 0.112][st - 1], dach = st >= 4 ? pal.ziegel : pal.dach, cy = my - hoch, bau = [];
  HUETTEN[st - 1].forEach(o => { const hy = cy + o[1] * (ry - c * 0.05) + hs * 0.3; bau.push({y: hy, f: () => huette(g, mx + o[0] * (rx - c * 0.07), hy, hs, pal, lw, dach)}); });
  if (st >= 4) bau.push({y: cy + hs * 0.35, f: () => {
    const s = hs * (st >= 5 ? 1.4 : 1.2), by = cy + hs * 0.35;
    huette(g, mx, by, s, pal, lw, pal.ziegel);
    if (st >= 5) {                                                  // Fahne in der Farbe des Besitzers
      g.lineWidth = lw; g.strokeStyle = pal.umriss; g.beginPath(); g.moveTo(mx, by - s * 1.1); g.lineTo(mx, by - s * 1.75); g.stroke();
      g.fillStyle = farbe; g.beginPath(); g.moveTo(mx, by - s * 1.75); g.lineTo(mx + s * 0.5, by - s * 1.58); g.lineTo(mx, by - s * 1.4); g.closePath(); g.fill(); g.stroke();
    }
  }});
  if (n) {
    const ecken = mauerEcken(mx, my, rx, ry, n), jede = MAUER_TUERME[st - 1] >= n ? 1 : 2, ts = c * (st === 6 ? 0.07 : 0.064);
    ecken.forEach((p, k) => { if (k % jede === 0) bau.push({y: p[1] + (p[1] > my ? 2 : -c), f: () => wachturm(g, p[0], p[1] + ts * 0.2, ts, pal, lw, pal.ziegel)}); });
  }
  bau.sort((a, b) => a.y - b.y).forEach(b => b.f());
  // Punkt des Besitzers oben links
  g.fillStyle = farbe; g.strokeStyle = pal.umriss; g.lineWidth = Math.max(1, c * 0.03);
  ell(g, sx + c * 0.14, sy + c * 0.16, c * 0.085, c * 0.085); g.fill(); g.stroke();
}
/* Schlichte Kachel in der Farbe des Besitzers, Bonusdorf mit Punkt in der Ecke. */
function kachelZeichnen(g, sx, sy, c, farbe, d, pal, stark) {
  const r = c * 0.13, a = c - 2 * r, lw = Math.max(1, c * 0.03);
  const form = (x, y, w, rad) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, w, rad); else g.rect(x, y, w, w); };
  g.fillStyle = "rgba(0,0,0,.22)"; form(sx + r + c * 0.03, sy + r + c * 0.05, a, c * 0.09); g.fill();
  g.fillStyle = farbe; form(sx + r, sy + r, a, c * 0.09); g.fill();
  g.lineWidth = lw; g.strokeStyle = pal.umriss; g.stroke();
  if (stark) { g.lineWidth = Math.max(2, c * 0.06); g.strokeStyle = pal.hell; form(sx + r - c * 0.05, sy + r - c * 0.05, a + c * 0.1, c * 0.12); g.stroke(); }
  if (d.bonus) { g.beginPath(); g.arc(sx + c - r, sy + r, c * 0.09, 0, Math.PI * 2); g.fillStyle = pal.gold; g.fill(); g.lineWidth = lw; g.strokeStyle = pal.umriss; g.stroke(); }
}
/* Landschaft der Karte (Dennis 20.12.2026 04:03 bis 04:45): Wälder, Seen und Hügel an ihren echten Stellen, aus
   data/landschaft.json (0 Gras, 1 Wald, 2 See, 3 Hügel je Feld, in Abschnitten von 20 x 20). Der Sammler holt die Abschnitte
   nach und nach, was fehlt, bleibt Gras. Die Symbole sind eigene Zeichnungen. */
function landKlasse(x, y) {
  if (!LAND || x < 0 || y < 0) return 0;
  const n = LAND.n, a = LAND.abschnitte[Math.floor(x / n) + "_" + Math.floor(y / n)];
  return a ? a.charCodeAt((y % n) * n + (x % n)) - 48 : 0;
}
function baum(g, x, y, s, pal, lw) {
  g.lineWidth = lw; g.strokeStyle = pal.umriss; g.lineJoin = "round";
  g.fillStyle = pal.stamm; g.fillRect(x - s * 0.07, y - s * 0.16, s * 0.14, s * 0.18);
  g.fillStyle = pal.wald; g.beginPath(); g.moveTo(x - s * 0.36, y - s * 0.12); g.lineTo(x, y - s * 0.72); g.lineTo(x + s * 0.36, y - s * 0.12); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = pal.wald2; g.beginPath(); g.moveTo(x - s * 0.27, y - s * 0.48); g.lineTo(x, y - s); g.lineTo(x + s * 0.27, y - s * 0.48); g.closePath(); g.fill(); g.stroke();
}
function landZeichnen(g, sx, sy, c, kl, h, pal, nachbar) {
  const lw = Math.max(1, c * 0.02), r = k => ((h >>> k) % 1000) / 1000;
  if (kl === 1) {                                                   // Wald: Nadelbäume, von hinten nach vorn
    const orte = [[0.22, 0.42], [0.62, 0.36], [0.86, 0.56], [0.4, 0.68], [0.12, 0.86], [0.7, 0.92]];
    orte.forEach((o, i) => baum(g, sx + (o[0] + (r(i * 3) - 0.5) * 0.14) * c, sy + (o[1] + (r(i * 3 + 7) - 0.5) * 0.1) * c, c * (0.36 + r(i * 5 + 2) * 0.1), pal, lw));
  } else if (kl === 2) {                                            // See
    g.fillStyle = pal.wasser; g.strokeStyle = pal.ufer; g.lineWidth = Math.max(1.5, c * 0.045);
    g.beginPath(); g.ellipse(sx + c * 0.5, sy + c * 0.54, c * (nachbar.l || nachbar.r ? 0.5 : 0.42), c * 0.3, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = pal.welle; g.lineWidth = lw; g.beginPath();
    [[0.34, 0.48], [0.56, 0.6], [0.48, 0.42]].forEach(o => { g.moveTo(sx + o[0] * c, sy + o[1] * c); g.quadraticCurveTo(sx + (o[0] + 0.05) * c, sy + (o[1] - 0.04) * c, sx + (o[0] + 0.11) * c, sy + o[1] * c); });
    g.stroke();
  } else if (kl === 3) {                                            // Hügel
    g.lineWidth = lw; g.strokeStyle = pal.umriss; g.lineJoin = "round";
    [[0.36, 0.7, 0.34, 0.36], [0.66, 0.8, 0.3, 0.3]].forEach((o, i) => {
      g.fillStyle = i ? pal.huegel2 : pal.huegel;
      g.beginPath(); g.moveTo(sx + (o[0] - o[2]) * c, sy + o[1] * c); g.quadraticCurveTo(sx + o[0] * c, sy + (o[1] - o[3] * 2) * c, sx + (o[0] + o[2]) * c, sy + o[1] * c); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(sx + (o[0] - 0.05) * c, sy + (o[1] - o[3] * 0.72) * c); g.lineTo(sx + (o[0] + 0.02) * c, sy + (o[1] - o[3] * 0.4) * c); g.stroke();
    });
  }
}
function dorfFarbe(d, art) {
  if (d.p < 0) return PAL().barbar;
  if (art === "neutral") return PAL().neutral;
  if (art === "staemme") return stammFarbe(d.stammId);
  if (art === "wer") return d.p === S.wer.ziel ? PAL().gold : PAL().blass;
  return spielerFarbe(d.p);
}
function ausZeichnen() {
  const g = AUS.g, n = AUS.px;
  if (!g || !n || !S.sicht || !G) return;
  const v = S.sicht, c = n / v.gr, pal = PAL(), art = sichtArt(), fx0 = Math.floor(v.x0), fy0 = Math.floor(v.y0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, n, n);
  for (let fy = fy0; fy <= fy0 + v.gr; fy++) {
    for (let fx = fx0; fx <= fx0 + v.gr; fx++) {
      const sx = (fx - v.x0) * c, sy = (fy - v.y0) * c, h = h2(fx, fy);
      g.fillStyle = pal.gras[h % 3];
      g.fillRect(Math.floor(sx), Math.floor(sy), Math.ceil(c) + 1, Math.ceil(c) + 1);
      g.strokeStyle = pal.halm; g.lineWidth = Math.max(1, c * 0.025);
      for (let k = 0; k < 3; k++) {
        const hx = sx + ((h >>> (k * 5 + 2)) % 97) / 97 * c, hy = sy + ((h >>> (k * 7 + 4)) % 89) / 89 * c;
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + c * 0.03, hy - c * 0.09); g.moveTo(hx + c * 0.05, hy); g.lineTo(hx + c * 0.07, hy - c * 0.07); g.stroke();
      }
    }
  }
  g.strokeStyle = pal.gitter; g.lineWidth = Math.max(1, AUS.dpr);
  g.beginPath();
  for (let i = 0; i <= v.gr + 1; i++) {
    const p = Math.round((fx0 + i - v.x0) * c) + 0.5, q = Math.round((fy0 + i - v.y0) * c) + 0.5;
    g.moveTo(p, 0); g.lineTo(p, n); g.moveTo(0, q); g.lineTo(n, q);
  }
  g.stroke();
  if (LAND) for (let fy = fy0; fy <= fy0 + v.gr; fy++) for (let fx = fx0; fx <= fx0 + v.gr; fx++) {
    const kl = landKlasse(fx, fy);
    if (kl && W.gitter[fy * 1000 + fx] < 0) landZeichnen(g, (fx - v.x0) * c, (fy - v.y0) * c, c, kl, h2(fx, fy), pal, {l: landKlasse(fx - 1, fy) === kl, r: landKlasse(fx + 1, fy) === kl});
  }
  K.fenster(W, fx0, fy0, v.gr + 1).forEach(i => {
    const d = K.dorf(W, i);
    (S.dorf === "kachel" ? kachelZeichnen : dorfZeichnen)(g, (d.x - v.x0) * c, (d.y - v.y0) * c, c, dorfFarbe(d, art), d, pal, i === S.hover);
  });
  const f = S.fenster[S.r];
  if (f && (v.gr !== f.gr || G.modus === "erkunden") && S.phase === "runde") {      // der gesuchte Ausgangspunkt
    g.setLineDash([c * 0.3, c * 0.2]); g.lineWidth = Math.max(2, AUS.dpr * 2); g.strokeStyle = pal.hell;
    g.strokeRect((f.x0 - v.x0) * c, (f.y0 - v.y0) * c, f.gr * c, f.gr * c);
    g.setLineDash([]);
  }
}
function tipInhalt(d) {
  const art = sichtArt();
  if (d.p < 0) return ["Barbarendorf", [["Punkte", K.zahl(d.punkte)]]];
  if (G.modus === "staemme" && art === "staemme") return [d.tag || "Ohne Stamm", d.stamm ? [["Stamm", d.stamm]] : []];
  const verdeckt = G.modus === "aufdecken" && S.phase === "runde" && S.stufe < 2, z = [];
  if (art === "spieler") z.push(["Spieler", d.spieler]);
  if (art === "spieler" || art === "staemme") z.push(["Stamm", d.tag || "ohne"]);
  z.push(["Punkte", K.zahl(d.punkte)]);
  if (d.bonus) z.push(["Bonusdorf", "ja"]);
  if (S.phase !== "runde") z.push(["Koordinaten", d.x + "|" + d.y]);
  return [verdeckt ? K.ziffernVerdecken(d.name) : d.name, z];
}
function ausMaus(ev) {
  if (!G || !S.sicht || AUS.zieh) return;
  const r = AUS.cv.getBoundingClientRect(), v = S.sicht, c = r.width / v.gr;
  const fx = Math.floor(v.x0 + (ev.clientX - r.left) / c), fy = Math.floor(v.y0 + (ev.clientY - r.top) / c);
  const i = fx >= 0 && fx < 1000 && fy >= 0 && fy < 1000 ? W.gitter[fy * 1000 + fx] : -1, tip = $("tip");
  if (i !== S.hover) { S.hover = i; ausZeichnen(); }
  if (i < 0) { tip.hidden = true; return; }
  const [kopfzeile, zeilen] = tipInhalt(K.dorf(W, i));
  tip.replaceChildren(el("b", null, kopfzeile));
  zeilen.forEach(([k, w]) => { const z = el("div"); z.append(el("span", null, k + ": "), w); tip.appendChild(z); });
  tip.hidden = false;
  const tx = ev.clientX - r.left + 16, ty = ev.clientY - r.top + 14;
  tip.style.left = Math.max(4, tx + tip.offsetWidth > r.width ? ev.clientX - r.left - tip.offsetWidth - 12 : tx) + "px";
  tip.style.top = Math.max(4, ty + tip.offsetHeight > r.height ? ev.clientY - r.top - tip.offsetHeight - 10 : ty) + "px";
}
function ausZiehen() {
  const cv = AUS.cv;
  cv.addEventListener("mousemove", ausMaus);
  cv.addEventListener("mouseleave", () => { $("tip").hidden = true; if (S.hover !== -1) { S.hover = -1; ausZeichnen(); } });
  cv.addEventListener("pointerdown", ev => {
    if (!G || G.modus !== "erkunden" || S.phase !== "runde") return;
    AUS.zieh = {x: ev.clientX, y: ev.clientY, x0: S.sicht.x0, y0: S.sicht.y0};
    cv.setPointerCapture(ev.pointerId); cv.classList.add("aktiv"); $("tip").hidden = true;
  });
  cv.addEventListener("pointermove", ev => {
    if (!AUS.zieh) return;
    const f = S.fenster[S.r], c = cv.getBoundingClientRect().width / S.sicht.gr;
    S.sicht.x0 = Math.max(f.x0 - UMSEHEN, Math.min(f.x0 + UMSEHEN, AUS.zieh.x0 - (ev.clientX - AUS.zieh.x) / c));
    S.sicht.y0 = Math.max(f.y0 - UMSEHEN, Math.min(f.y0 + UMSEHEN, AUS.zieh.y0 - (ev.clientY - AUS.zieh.y) / c));
    ausZeichnen();
  });
  const los = () => { if (!AUS.zieh) return; AUS.zieh = null; cv.classList.remove("aktiv"); legende(); ausZeichnen(); };
  cv.addEventListener("pointerup", los);
  cv.addEventListener("pointercancel", los);
}

/* ---------- Weltkarte ---------- */
function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
/* Die Weltkarte zeigt die Dichte der Dörfer als Tusche auf Pergament, in Blöcken von 2 x 2 Feldern und weich
   vergrößert. Einzelne Dörfer sind so nicht abzählbar: Die Karte soll zum Schätzen einladen, nicht zum Absuchen. */
function ebene(art, scharf) {
  const key = art + "|" + (scharf ? "scharf|" : "") + (document.documentElement.dataset.theme || "classic");
  if (EBENEN[key]) return EBENEN[key];
  const pal = PAL(), B = 2, m = MB.seite / B, zahl = new Uint8Array(m * m), stimmen = art === "staemme" ? new Map() : null;
  for (let i = 0; i < W.rows.length; i++) {
    const r = W.rows[i], bx = ((((r[0] / 1000) | 0) - MB.x0) / B) | 0, by = ((r[0] % 1000 - MB.y0) / B) | 0;
    if (bx < 0 || by < 0 || bx >= m || by >= m) continue;
    const k = by * m + bx;
    zahl[k]++;
    if (stimmen) {
      const sp = r[1] >= 0 ? W.spieler[r[1]] : null, farbe = sp ? stammFarbe(sp[2]) : pal.barbar;
      if (!stimmen.has(k)) stimmen.set(k, {});
      stimmen.get(k)[farbe] = (stimmen.get(k)[farbe] || 0) + 1;
    }
  }
  const klein = document.createElement("canvas"), kg = klein.getContext("2d");
  klein.width = klein.height = m;
  const bild = kg.createImageData(m, m), tinte = rgb(pal.tinte), deck = stimmen ? [0, 135, 188, 224, 244] : [0, 96, 150, 196, 232];
  for (let k = 0; k < m * m; k++) {
    if (!zahl[k]) continue;
    let f = tinte;
    if (stimmen) { const st = stimmen.get(k); f = rgb(Object.keys(st).sort((x, y) => st[y] - st[x])[0]); }
    bild.data[k * 4] = f[0]; bild.data[k * 4 + 1] = f[1]; bild.data[k * 4 + 2] = f[2]; bild.data[k * 4 + 3] = deck[Math.min(4, zahl[k])];
  }
  kg.putImageData(bild, 0, 0);
  const n = MB.seite * 2, cv = document.createElement("canvas"), g = cv.getContext("2d");
  cv.width = cv.height = n;
  g.fillStyle = pal.pergament; g.fillRect(0, 0, n, n);
  const rand = K.zufall("pergament");
  for (let i = 0; i < 260; i++) {                                   // Flecken, damit das Pergament nicht glatt wirkt
    g.fillStyle = pal.fleck;
    ell(g, rand() * n, rand() * n, 20 + rand() * 90, 14 + rand() * 60); g.fill();
  }
  g.imageSmoothingEnabled = !scharf; g.imageSmoothingQuality = "high";
  g.drawImage(klein, 0, 0, m, m, 0, 0, n, n);
  EBENEN[key] = cv;
  return cv;
}
function weltKlemmen() {
  WELT.z = Math.max(1, Math.min(MAX_ZOOM, WELT.z));
  const halb = MB.seite / WELT.z / 2;
  WELT.mx = Math.max(MB.x0 + halb, Math.min(MB.x0 + MB.seite - halb, WELT.mx));
  WELT.my = Math.max(MB.y0 + halb, Math.min(MB.y0 + MB.seite - halb, WELT.my));
}
function pinZeichnen(g, x, y, farbe, pal, dpr, k) {
  k = (k || 1) * dpr;
  g.lineWidth = 1.5 * k; g.strokeStyle = pal.umriss;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20 * k); g.stroke();
  g.fillStyle = farbe;
  g.beginPath(); g.moveTo(x, y - 20 * k); g.lineTo(x + 13 * k, y - 15.5 * k); g.lineTo(x, y - 11 * k); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = pal.hell; ell(g, x, y, 4.5 * k, 4.5 * k); g.fill(); g.stroke();
  g.fillStyle = farbe; ell(g, x, y, 2.4 * k, 2.4 * k); g.fill();
}
function weltZeichnen() {
  const g = WELT.g, n = WELT.px;
  if (!g || !n || !MB) return;
  const pal = PAL(), dpr = WELT.dpr, ppf = n / (MB.seite / WELT.z), links = WELT.mx - n / 2 / ppf, oben = WELT.my - n / 2 / ppf;
  const X = fx => (fx - links) * ppf, Y = fy => (fy - oben) * ppf;
  g.setTransform(1, 0, 0, 1, 0, 0);
  /* Nah herangezoomt werden die Blöcke scharf gezeichnet, sonst verschwimmt die Karte (Rückmeldung Dennis 20.12.2026 03:32). */
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(ebene(G && G.karte === "staemme" ? "staemme" : "mono", WELT.z >= 1.6), (links - MB.x0) * 2, (oben - MB.y0) * 2, n / ppf * 2, n / ppf * 2, 0, 0, n, n);
  // Kontinente
  g.strokeStyle = pal.gitterWelt; g.lineWidth = dpr; g.fillStyle = pal.schrift;
  g.font = "700 " + Math.round(12.5 * dpr) + "px Georgia, 'Palatino Linotype', serif"; g.textBaseline = "top";
  g.beginPath();
  for (let k = 0; k <= 1000; k += 100) {
    if (X(k) >= 0 && X(k) <= n) { g.moveTo(Math.round(X(k)) + 0.5, 0); g.lineTo(Math.round(X(k)) + 0.5, n); }
    if (Y(k) >= 0 && Y(k) <= n) { g.moveTo(0, Math.round(Y(k)) + 0.5); g.lineTo(n, Math.round(Y(k)) + 0.5); }
  }
  g.stroke();
  for (let ky = 0; ky < 10; ky++) for (let kx = 0; kx < 10; kx++) {
    const x = X(kx * 100), y = Y(ky * 100);
    if (!(x > -ppf * 60 && x < n - 30 * dpr && y > -ppf * 60 && y < n - 16 * dpr && x + ppf * 100 > 34 * dpr && y + ppf * 100 > 18 * dpr)) continue;
    const lx = Math.max(x, 0) + 5 * dpr, ly = Math.max(y, 0) + 4 * dpr;
    if (ly > n - 62 * dpr && (lx < 64 * dpr || lx > n - 150 * dpr)) continue;        // Platz für Windrose und Maßstab
    g.lineWidth = 3.5 * dpr; g.lineJoin = "round"; g.strokeStyle = pal.pergament; g.strokeText("K" + ky + kx, lx, ly);
    g.fillText("K" + ky + kx, lx, ly);
  }
  // Auflösung: Linien wachsen vom Tipp zum Ziel, dann erscheint das Ziel mit einem Ring (Wunsch Dennis 20.12.2026 03:53)
  const f = S.fenster[S.r], offen = G && S.phase !== "runde" && S.phase !== "warten" && f, jetzt = performance.now();
  if (offen) {
    const a = RUHIG ? 1 : Math.max(0, Math.min(1, (jetzt - (S.aufZeit || 0)) / 850)), w = 1 - Math.pow(1 - Math.min(1, a / 0.7), 3);
    const zx = X(f.x0 + f.gr / 2), zy = Y(f.y0 + f.gr / 2);
    const linie = (p, farbe, breite) => {
      const px = X(p.x), py = Y(p.y);
      g.setLineDash([6 * dpr, 5 * dpr]); g.lineWidth = breite * dpr; g.strokeStyle = farbe;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + (zx - px) * w, py + (zy - py) * w); g.stroke(); g.setLineDash([]);
    };
    S.andere.forEach(p => linie(p, p.farbe, 1.4));
    if (S.pin) linie(S.pin, pal.pin, 2.2);
    if (a > 0.6) {
      const t = (a - 0.6) / 0.4, b = Math.max(f.gr * ppf, 9 * dpr);
      g.globalAlpha = t;
      g.lineWidth = 4 * dpr; g.strokeStyle = pal.hell; g.strokeRect(zx - b / 2, zy - b / 2, b, b);
      g.lineWidth = 2 * dpr; g.strokeStyle = pal.ziel; g.strokeRect(zx - b / 2, zy - b / 2, b, b);
      if (t < 1) { g.globalAlpha = 1 - t; g.lineWidth = 3 * dpr; g.strokeStyle = pal.gold; ell(g, zx, zy, b / 2 + t * 34 * dpr, b / 2 + t * 34 * dpr); g.stroke(); }
      g.globalAlpha = 1;
    }
    S.andere.forEach(p => pinZeichnen(g, X(p.x), Y(p.y), p.farbe, pal, dpr, 0.78));
  }
  if (S.pin) {
    const t = jetzt - (S.pinZeit || 0), px = X(S.pin.x), py = Y(S.pin.y);
    let dy = 0;
    if (!RUHIG && t < 240) { const q = t / 240; dy = -(1 - q * q) * 24 * dpr; }
    if (!RUHIG && t >= 180 && t < 640) {                              // der Tipp landet: ein Ring läuft aus
      const q = (t - 180) / 460;
      g.globalAlpha = 1 - q; g.lineWidth = 2 * dpr; g.strokeStyle = pal.pin; ell(g, px, py, 4 * dpr + q * 18 * dpr, (4 * dpr + q * 18 * dpr) * 0.6); g.stroke(); g.globalAlpha = 1;
    }
    pinZeichnen(g, px, py + dy, pal.pin, pal, dpr);
  }
  // Windrose und Maßstab
  const rx = 30 * dpr, ry = n - 30 * dpr, rr = 17 * dpr;
  const mass = [100, 50, 20, 10].find(m => m * ppf <= n * 0.3) || 10, mx = n - 14 * dpr, my = n - 16 * dpr;
  g.globalAlpha = 0.86; g.fillStyle = pal.pergament;
  ell(g, rx, ry, rr * 1.5, rr * 1.5); g.fill();
  g.fillRect(mx - mass * ppf - 8 * dpr, my - 24 * dpr, mass * ppf + 16 * dpr, 32 * dpr);
  g.globalAlpha = 1;
  g.fillStyle = pal.schrift; g.strokeStyle = pal.schrift; g.lineWidth = dpr;
  ell(g, rx, ry, rr, rr); g.stroke();
  g.beginPath(); g.moveTo(rx, ry - rr * 1.25); g.lineTo(rx + rr * 0.28, ry); g.lineTo(rx, ry + rr * 0.9); g.lineTo(rx - rr * 0.28, ry); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(rx - rr * 0.9, ry); g.lineTo(rx, ry - rr * 0.28); g.lineTo(rx + rr * 0.9, ry); g.lineTo(rx, ry + rr * 0.28); g.closePath(); g.stroke();
  g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(mx - mass * ppf, my - 4 * dpr); g.lineTo(mx - mass * ppf, my); g.lineTo(mx, my); g.lineTo(mx, my - 4 * dpr); g.stroke();
  g.font = "700 " + Math.round(11 * dpr) + "px Georgia, 'Palatino Linotype', serif"; g.textAlign = "right"; g.textBaseline = "bottom";
  g.fillText(mass + " Felder", mx, my - 6 * dpr); g.textAlign = "left";
}
function weltFeld(ev) {
  const r = WELT.cv.getBoundingClientRect(), ppf = r.width / (MB.seite / WELT.z);
  return {x: WELT.mx + (ev.clientX - r.left - r.width / 2) / ppf, y: WELT.my + (ev.clientY - r.top - r.height / 2) / ppf, ppf};
}
function zoomen(faktor, ev) {
  const vor = ev ? weltFeld(ev) : null;
  WELT.z *= faktor; weltKlemmen();
  if (vor) { const nach = weltFeld(ev); WELT.mx += vor.x - nach.x; WELT.my += vor.y - nach.y; weltKlemmen(); }
  weltZeichnen();
}
function weltBedienen() {
  const cv = WELT.cv;
  cv.addEventListener("pointerdown", ev => { WELT.zieh = {x: ev.clientX, y: ev.clientY, mx: WELT.mx, my: WELT.my, bewegt: false}; cv.setPointerCapture(ev.pointerId); });
  cv.addEventListener("pointermove", ev => {
    const z = WELT.zieh;
    if (!z) return;
    const dx = ev.clientX - z.x, dy = ev.clientY - z.y;
    if (!z.bewegt && Math.abs(dx) + Math.abs(dy) < 5) return;
    z.bewegt = true;
    const ppf = cv.getBoundingClientRect().width / (MB.seite / WELT.z);
    WELT.mx = z.mx - dx / ppf; WELT.my = z.my - dy / ppf; weltKlemmen(); weltZeichnen();
  });
  cv.addEventListener("pointerup", ev => {
    const z = WELT.zieh;
    WELT.zieh = null;
    if (!z || z.bewegt || !G || S.phase !== "runde" || G.modus === "wer") return;
    const p = weltFeld(ev);
    S.pin = {x: Math.max(MB.x0, Math.min(MB.x0 + MB.seite, p.x)), y: Math.max(MB.y0, Math.min(MB.y0 + MB.seite, p.y))};
    S.pinZeit = performance.now();
    aktionen(); weltAnim(700);
  });
  cv.addEventListener("pointercancel", () => { WELT.zieh = null; });
  cv.addEventListener("wheel", ev => { ev.preventDefault(); zoomen(ev.deltaY < 0 ? 1.25 : 0.8, ev); }, {passive: false});
  $("zoom-rein").addEventListener("click", () => zoomen(1.4));
  $("zoom-raus").addEventListener("click", () => zoomen(1 / 1.4));
  $("zoom-0").addEventListener("click", () => { WELT.z = 1; weltKlemmen(); weltZeichnen(); });
}
function groesse() {
  if ($("spiel").hidden) return;
  /* So groß, dass Karte und eine kurze Legende ohne Scrollen ins Fenster passen: gemessen wird, wo der Rahmen wirklich beginnt
     (die Kopfleiste der Seite ist je nach Fensterbreite ein- bis dreizeilig). */
  const spalte = $("tafel-aus").clientWidth, oben = $("rahmen-welt").getBoundingClientRect().top + window.scrollY;
  const seite = Math.max(300, Math.min(spalte - 36, window.innerHeight - oben - 96, 780));
  $("buehne").style.setProperty("--kr-seite", seite + "px");
  [AUS, WELT].forEach(c => {
    c.dpr = Math.min(window.devicePixelRatio || 1, 2); c.css = seite; c.px = Math.round(seite * c.dpr);
    if (c.cv.width !== c.px) c.cv.width = c.cv.height = c.px;
  });
  ausZeichnen(); weltZeichnen();
}

/* ---------- Auswertung ---------- */
function ort(f) { return K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + " · " + f.x0 + "|" + f.y0; }
/* Kleine Weltkarte mit allen Zielen und Tipps eines Spiels. */
function miniKarte(erg) {
  const fig = el("figure", "kr-mini"), cv = el("canvas"), dpr = Math.min(window.devicePixelRatio || 1, 2), css = 300, n = Math.round(css * dpr);
  cv.width = cv.height = n;
  const g = cv.getContext("2d"), pal = PAL(), ppf = n / MB.seite, X = x => (x - MB.x0) * ppf, Y = y => (y - MB.y0) * ppf;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(ebene("mono", false), 0, 0, n, n);
  g.strokeStyle = pal.gitterWelt; g.lineWidth = dpr * 0.8; g.beginPath();
  for (let k = 0; k <= 1000; k += 100) { g.moveTo(X(k), 0); g.lineTo(X(k), n); g.moveTo(0, Y(k)); g.lineTo(n, Y(k)); }
  g.stroke();
  erg.forEach(e => {
    if (!e || !e.pin) return;
    g.setLineDash([4 * dpr, 3 * dpr]); g.lineWidth = 1.6 * dpr; g.strokeStyle = pal.pin;
    g.beginPath(); g.moveTo(X(e.pin.x), Y(e.pin.y)); g.lineTo(X(e.f.x0 + e.f.gr / 2), Y(e.f.y0 + e.f.gr / 2)); g.stroke(); g.setLineDash([]);
    g.fillStyle = pal.pin; g.strokeStyle = pal.hell; g.lineWidth = dpr; ell(g, X(e.pin.x), Y(e.pin.y), 3.4 * dpr, 3.4 * dpr); g.fill(); g.stroke();
  });
  g.font = "700 " + Math.round(10.5 * dpr) + "px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
  erg.forEach((e, i) => {
    if (!e) return;
    const x = X(e.f.x0 + e.f.gr / 2), y = Y(e.f.y0 + e.f.gr / 2);
    g.fillStyle = pal.ziel; g.strokeStyle = pal.hell; g.lineWidth = 1.5 * dpr; ell(g, x, y, 8.5 * dpr, 8.5 * dpr); g.fill(); g.stroke();
    g.fillStyle = pal.hell; g.fillText(String(i + 1), x, y + 0.5 * dpr);
  });
  fig.append(cv, el("figcaption", null, erg.some(e => e && e.pin) ? "Nummern: die gesuchten Gebiete. Rote Punkte: deine Tipps." : "Nummern: die gesuchten Gebiete."));
  return fig;
}
function rangLeiter(stufe) {
  const box = el("div", "kr-leiter");
  K.RAENGE.forEach((r, i) => {
    const s = el("span", "sprosse" + (i < stufe ? " war" : i === stufe ? " ist" : ""));
    s.title = r.name;
    s.appendChild(zeichen(RANGZEICHEN[i]));
    box.appendChild(s);
  });
  return box;
}
/* Kopf der Urkunde: Siegel mit Stempel, Rang mit Zeichen, Leiter der Ränge. */
function urkunde(titel, siegel, ueberschrift, text, rangStufe, fehlt) {
  const p = el("section", "panel kr-urkunde"), b = el("div", "body"), k = el("div", "kr-urkopf"), s = el("div", "kr-siegel"), u = el("div", "kr-urtext");
  const zahl = el("b");
  if (siegel.zahl != null) zaehlen(zahl, 0, siegel.zahl, 1100); else zahl.textContent = siegel.text;
  s.append(zahl, el("span", null, siegel.unter));
  const zeile = el("div", "kr-rangzeile");
  if (rangStufe != null) zeile.appendChild(zeichen(RANGZEICHEN[rangStufe], "gross"));
  zeile.appendChild(el("h3", null, ueberschrift));
  u.append(zeile, el("p", null, text));
  if (rangStufe != null) { u.appendChild(rangLeiter(rangStufe)); if (fehlt) u.appendChild(el("p", "kr-fehlt", fehlt)); }
  k.append(s, u); b.appendChild(k);
  p.append(el("h2", null, titel), b);
  $("ende").replaceChildren(p);
  return b;
}
function rundenZeile(i, links, mitte, anteil, med, rechts, gut) {
  const z = el("div", "kr-rz"), bal = el("span", "balken"), fuell = el("i");
  z.style.animationDelay = (0.25 + i * 0.12) + "s";
  bal.appendChild(fuell);
  if (gut != null) fuell.className = gut ? "gut" : "schlecht";
  setTimeout(() => { fuell.style.width = Math.max(0, Math.min(100, anteil * 100)) + "%"; }, RUHIG ? 0 : 420 + i * 120);
  z.append(el("span", "nr", String(i + 1)), el("span", "ort", links), el("span", "dist", mitte), bal, med, el("b", "pkt", rechts));
  return z;
}
function ende() {
  zeitStoppen();
  S.phase = "ende";
  const wer = G.modus === "wer", pl = S.erg.map(e => e.p), summe = pl.reduce((s, p) => s + p, 0), n = S.erg.length;
  const max = wer ? n : n * K.MAX_PUNKTE, e = {modus: G.modus, startwert: G.startwert, zeit: G.zeit, gebiet: G.gebiet, stamm: G.stamm, karte: G.karte, stufe: G.stufe};
  if (S.tag && (lesen("k259-staemmeguessr-tag") || {}).tag !== S.tag)
    merken("k259-staemmeguessr-tag", {tag: S.tag, erg: S.erg.map(x => ({x0: x.f.x0, y0: x.f.y0, d: x.d, p: x.p, px: x.pin ? Math.round(x.pin.x) : null, py: x.pin ? Math.round(x.pin.y) : null}))});
  const r = K.rang(summe, max);
  const b = urkunde("Auswertung · " + MODI[G.modus].name + (S.tag ? " vom " + datumDe(S.tag) : ""),
                    wer ? {text: summe + " / " + n, unter: "richtig"} : {zahl: summe, unter: "Punkte"}, r.name,
                    wer ? "Du hast " + summe + " von " + n + " Spielern erkannt." : K.zahl(summe) + " von " + K.zahl(max) + " Punkten. " + einstText(e) + ".",
                    r.stufe, r.fehlt ? "Noch " + (wer ? r.fehlt + (r.fehlt === 1 ? " Treffer" : " Treffer") : K.zahl(r.fehlt) + " Punkte") + " bis zum Rang „" + r.naechster + "“." : "Höher geht es nicht.");
  const block = el("div", "kr-rundenblock"), liste = el("div", "kr-runden");
  S.erg.forEach((x, i) => {
    if (wer) {
      const ok = !!x.p, m = el("span", "kr-med " + (ok ? "ja" : "nein"));
      m.appendChild(zeichen(ok ? "haken" : "kreuz"));
      liste.appendChild(rundenZeile(i, W.spieler[x.ziel][1], x.wahl < 0 ? "keine Antwort" : ok ? ort(x.f) : "getippt: " + W.spieler[x.wahl][1], 1, m, ok ? "richtig" : "falsch", ok));
    } else {
      liste.appendChild(rundenZeile(i, ort(x.f), x.d == null ? "kein Tipp" : x.d < 1 ? "getroffen" : K.zahl(Math.round(x.d)) + (Math.round(x.d) === 1 ? " Feld" : " Felder"),
                                    x.p / (x.max || K.MAX_PUNKTE), medaille(K.medaille(x.p, x.max || K.MAX_PUNKTE)), K.zahl(x.p)));
    }
  });
  block.append(liste, miniKarte(S.erg));
  b.appendChild(block);
  const kn = el("div", "kr-knoepfe"), meld = el("span", "kr-meldung");
  const titel = "Stämmeguessr Welt 259 · " + MODI[G.modus].name + (S.tag ? " vom " + datumDe(S.tag) : "");
  const text = wer ? titel + "\n" + S.erg.map(x => x.p ? "🟩" : "🟥").join("") + " " + summe + " von " + n + " richtig" : K.teilenText(titel, pl, K.MAX_PUNKTE);
  kn.append(S.tag ? knopfMit("haus", "Zum Start", "kr-haupt", zumStart) : knopfMit("nochmal", "Noch eine Runde", "kr-haupt", () => { S.modus = G.modus; spielBeginnen(); }),
            knopfMit("rolle", "Ergebnis kopieren", "kr-gross", () => kopieren(text, meld)));
  const link = location.origin + location.pathname + "#" + K.linkBauen(e);
  if (!S.tag) kn.append(knopfMit("kette", "Link zu dieser Runde kopieren", "kr-gross", () => kopieren(link, meld)), knopfMit("haus", "Zum Start", "kr-gross", zumStart));
  kn.appendChild(meld);
  b.appendChild(kn);
  if (!wer) b.appendChild(vergleichBauen(e, pl, meld));
  zeige("ende");
}
function vergleichBauen(e, pl, meld) {
  const v = el("div", "kr-vergleich"), code = K.codeErzeugen(e, pl), feld = el("input"), aus = el("div", "kr-vergleichbild");
  feld.type = "text"; feld.className = "kr-linkfeld"; feld.placeholder = "Ergebniscode deines Freundes einfügen"; feld.setAttribute("aria-label", "Ergebniscode deines Freundes");
  const kopfz = el("b");
  kopfz.append(zeichen("leute"), "Mit einem Freund vergleichen");
  v.append(kopfz, knopf("Meinen Ergebniscode kopieren", "kr-gross", () => kopieren(code, meld)), feld,
           knopf("Vergleichen", "kr-gross", () => {
             const c = K.codeLesen(feld.value);
             aus.replaceChildren();
             if (!c) { aus.appendChild(hinweis("Dieser Code ist nicht lesbar. Bitte vollständig einfügen.")); return; }
             if (c.startwert !== e.startwert || c.modus !== e.modus) { aus.appendChild(hinweis("Dieser Code gehört zu einer anderen Runde. Für den Vergleich müsst ihr denselben Link spielen.")); return; }
             const summe = pl.reduce((s, p) => s + p, 0), gross = Math.max(summe, c.summe, 1);
             [["Du", summe, LOBBYFARBEN[0]], ["Dein Freund", c.summe, LOBBYFARBEN[1]]].forEach(([name, s, farbe]) => {
               const z = el("div", "kr-vz"), bal = el("span", "balken"), fu = el("i");
               fu.style.background = farbe; bal.appendChild(fu);
               setTimeout(() => { fu.style.width = (s / gross * 100) + "%"; }, 30);
               z.append(schild(farbe, name), el("span", "wer", name), bal, el("b", null, K.zahl(s)));
               aus.appendChild(z);
             });
             aus.appendChild(hinweis((summe > c.summe ? "Du liegst vorn." : summe < c.summe ? "Dein Freund liegt vorn." : "Gleichstand.") + " Runden: " +
                                     pl.map((p, i) => K.zahl(p) + " zu " + K.zahl(c.punkte[i] || 0)).join(" · ")));
           }), aus);
  return v;
}
function tagZeigen(alt) {
  S.modus = "tag"; S.tag = alt.tag;
  G = {modus: "tag", startwert: K.tagesStartwert(alt.tag), zeit: 0, gebiet: "welt", stamm: 0, karte: "mono", runden: 5, D: W.D, live: false};
  S.erg = alt.erg.map(x => ({f: {x0: x.x0, y0: x.y0, gr: 10}, d: x.d, p: x.p, max: K.MAX_PUNKTE, pin: x.px != null ? {x: x.px, y: x.py} : null}));
  S.fenster = S.erg.map(x => x.f);
  ende();
}

/* ---------- Lobby: bis zu 20 Spieler, Rangliste nach Punkten (Dennis 20.12.2026 03:53) ---------- */
function meinName() { return (lesen("k259-staemmeguessr-name") || "").trim().slice(0, 20) || "Spieler"; }
function lobbyIds(d) { return Object.keys((d && d.spieler) || {}).sort(); }
function lobbyFarbe(d, k) { const i = lobbyIds(d).indexOf(k); return LOBBYFARBEN[(i < 0 ? 0 : i) % LOBBYFARBEN.length]; }
function lobbyLebt(k) { return k === LV.ich || Date.now() - (LV.zuletzt[k] || 0) < 50000; }
/* Wer das Spiel leitet: der Gastgeber, solange er sich meldet, sonst der erste Spieler, der noch da ist. */
function lobbyLeiter() {
  const d = LV.raum && LV.raum.daten;
  if (!d) return false;
  if (d.host && d.spieler && d.spieler[d.host] && lobbyLebt(d.host)) return d.host === LV.ich;
  return lobbyIds(d).find(lobbyLebt) === LV.ich;
}
function liveSchliessen(bleiben) {
  if (LV.herz) clearInterval(LV.herz);
  if (LV.wache) clearInterval(LV.wache);
  if (LV.raum) {
    if (!bleiben && LV.ich && !LV.n) LV.raum.loeschen("spieler/" + LV.ich);       // wer vor dem Start geht, räumt seinen Platz
    LV.raum.schliessen();
  }
  LV.raum = null; LV.herz = null; LV.wache = null; LV.ich = null; LV.n = 0; LV.aufgeloest = 0; LV.tabelle = null; LV.zuletzt = {}; LV.gesehen = {};
  $("rangliste").hidden = true;
}
function liveFehler(text) {
  liveSchliessen(true);
  zeitStoppen();
  const p = el("section", "panel kr-lobby"), b = el("div", "body");
  b.append(hinweis(text), knopfMit("haus", "Zum Start", "kr-haupt", zumStart));
  p.append(el("h2", null, "Lobby"), b);
  $("lobby").replaceChildren(p);
  zeige("lobby");
}
async function lobbyEroeffnen() {
  liveSchliessen();
  const e = effektiv(), raum = new L.Raum(L.neueId()), ich = L.neueKennung(), spieler = {};
  spieler[ich] = {name: meinName(), seen: Date.now()};
  try {
    await raum.schreiben("", {v: 2, erstellt: Date.now(), D: W.D, cfg: {z: e.zeit, g: e.gebiet, a: e.stamm, k: e.karte}, host: ich, spieler});
    await raum.verbinden();
  } catch (f) { liveFehler("Die Lobby ist gerade nicht erreichbar. Bitte versuche es später noch einmal."); return; }
  lobbyStarten(raum, ich);
}
async function lobbyGast(id) {
  liveSchliessen();
  if (!L.verfuegbar()) { liveFehler("Die Lobby ist gerade nicht erreichbar."); return; }
  const raum = new L.Raum(id);
  let d;
  try { d = await raum.verbinden(); } catch (f) { liveFehler("Die Lobby ist gerade nicht erreichbar."); return; }
  if (!d || d.v !== 2 || d.ende) { raum.schliessen(); liveFehler("Diese Lobby gibt es nicht mehr."); return; }
  if (d.runde) { raum.schliessen(); liveFehler("Dieses Spiel hat schon begonnen."); return; }
  if (lobbyIds(d).length >= K.LOBBY_MAX) { raum.schliessen(); liveFehler("Diese Lobby ist voll."); return; }
  const p = el("section", "panel kr-lobby"), b = el("div", "body"), z = el("div", "zeile"), name = namensfeld();
  const gastgeber = (d.spieler && d.spieler[d.host] && d.spieler[d.host].name) || "Jemand";
  z.append(name, knopfMit("leute", "Beitreten", "kr-haupt", async () => {
    const ich = L.neueKennung();
    try { await raum.ergaenzen("spieler/" + ich, {name: meinName(), seen: Date.now()}); } catch (f) { raum.schliessen(); liveFehler("Der Beitritt hat nicht geklappt."); return; }
    lobbyStarten(raum, ich);
  }), knopf("Ablehnen", "kr-gross", () => { raum.schliessen(); zumStart(); }));
  b.append(lobbyKopf(gastgeber + " lädt dich in eine Lobby ein.", d), schildReihe(d, null), z);
  p.append(el("h2", null, "Lobby"), b);
  $("lobby").replaceChildren(p);
  zeige("lobby");
}
function lobbyStarten(raum, ich) {
  LV.raum = raum; LV.ich = ich; LV.n = 0; LV.aufgeloest = 0; LV.tabelle = null; LV.zuletzt = {}; LV.gesehen = {};
  raum.bei(lobbyStand);
  LV.herz = setInterval(() => { raum.ergaenzen("spieler/" + ich, {seen: Date.now()}).catch(() => {}); }, 20000);
  LV.wache = setInterval(lobbyWache, 1000);
  zeige("lobby");
  lobbyStand(raum.daten);
}
function lobbyKopf(text, d) {
  const k = el("div", "kr-lobbykopf"), t = el("div");
  t.append(el("b", null, text), hinweis(einstText({zeit: d.cfg.z, gebiet: d.cfg.g, stamm: d.cfg.a, karte: d.cfg.k}) + " · " + K.LOBBY_RUNDEN + " Runden. Wer am Ende die meisten Punkte hat, gewinnt."));
  k.append(zeichen("leute", "gross"), t);
  return k;
}
function schildReihe(d, ich) {
  const box = el("div", "kr-schilde"), ids = lobbyIds(d);
  ids.forEach(k => {
    const s = el("div", "kr-mitspieler" + (k === ich ? " ich" : ""));
    s.append(schild(lobbyFarbe(d, k), d.spieler[k].name), el("b", null, d.spieler[k].name || "Spieler"));
    if (k === d.host) { const kr = zeichen("krone", "krone"); kr.title = "Gastgeber"; s.appendChild(kr); }
    box.appendChild(s);
  });
  box.appendChild(el("span", "kr-anzahl", ids.length + " von " + K.LOBBY_MAX + " Spielern"));
  return box;
}
function lobbyZeichnen(d) {
  const p = el("section", "panel kr-lobby"), b = el("div", "body"), meld = el("span", "kr-meldung"), n = lobbyIds(d).length;
  const link = location.origin + location.pathname + "#lobby=" + LV.raum.id;
  b.append(lobbyKopf("Wartesaal", d), schildReihe(d, LV.ich));
  const z = el("div", "zeile"), feld = el("input");
  feld.type = "text"; feld.readOnly = true; feld.className = "kr-linkfeld"; feld.value = link; feld.setAttribute("aria-label", "Einladungslink");
  z.append(feld, knopfMit("kette", "Link kopieren", "kr-gross", () => kopieren(link, meld)), meld);
  b.append(hinweis("Über diesen Link treten deine Mitspieler bei."), z);
  const unten = el("div", "zeile");
  if (lobbyLeiter()) {
    const los = knopfMit("flagge", "Spiel beginnen", "kr-haupt", lobbyNaechste);
    los.disabled = n < 2;
    unten.append(los, hinweis(n < 2 ? "Sobald ein Mitspieler da ist, kannst du beginnen." : "Wer später kommt, kann nicht mehr einsteigen."));
  } else { const w = el("p", "kr-hinweis kr-wartet", "Du bist dabei. Der Gastgeber beginnt das Spiel"); unten.appendChild(w); }
  unten.appendChild(knopf("Lobby verlassen", "kr-gross", zumStart));
  b.appendChild(unten);
  p.append(el("h2", null, "Lobby"), b);
  $("lobby").replaceChildren(p);
}
function lobbyStand(d) {
  if (!LV.raum) return;
  if (!d) { liveFehler("Diese Lobby wurde geschlossen."); return; }
  lobbyIds(d).forEach(k => { const s = d.spieler[k].seen; if (LV.gesehen[k] !== s) { LV.gesehen[k] = s; LV.zuletzt[k] = Date.now(); } });
  if (!d.runde) { if (S.phase !== "ende") lobbyZeichnen(d); return; }
  const n = d.runde.n;
  if (n > LV.n) {                                                   // neue Runde
    LV.n = n;
    G = {modus: "lobby", startwert: LV.raum.id, zeit: d.cfg.z || 40, gebiet: d.cfg.g, stamm: d.cfg.a, karte: d.cfg.k, runden: K.LOBBY_RUNDEN, D: d.D || W.D, live: true};
    if (n === 1) { S.erg = []; S.fenster = []; }
    S.r = n - 1; S.fenster[S.r] = {x0: d.runde.x0, y0: d.runde.y0, gr: 10};
    LV.frist = Date.now() + G.zeit * 1000 + 6000;
    $("rangliste").hidden = true;
    zeige("spiel"); groesse(); rundeBeginnen();
    return;
  }
  if (S.phase === "warten") aktionen();
  if (LV.aufgeloest === n && S.phase === "aufloesung") { LV.tabelle = K.rangliste(d.spieler, d.tipps, n); ranglisteZeichnen(d); }   // ein später Tipp kam noch an
  lobbyPruefen();
}
function lobbyGetippt() {
  const d = LV.raum.daten || {}, t = (d.tipps && d.tipps[LV.n]) || {}, ids = lobbyIds(d);
  return {da: ids.filter(k => t[k]).length, alle: ids.length};
}
/* Aufgelöst wird, sobald alle getippt haben, spätestens sechs Sekunden nach Ablauf der Zeit (für Spieler, die weg sind). */
function lobbyPruefen() {
  if (!LV.raum || !LV.n || LV.aufgeloest >= LV.n || S.phase !== "warten") return;
  const g = lobbyGetippt();
  if (g.da >= g.alle || Date.now() > LV.frist) { LV.aufgeloest = LV.n; lobbyAufloesen(LV.raum.daten); }
}
function lobbyWache() {
  if (!LV.raum) return;
  lobbyPruefen();
  if (S.phase === "aufloesung" && LV.aufgeloest === LV.n && LV.n < K.LOBBY_RUNDEN && lobbyLeiter() && Date.now() > LV.aufgeloestUm + 20000) lobbyNaechste();
  if (S.phase === "aufloesung" && !$("aktion-welt").querySelector("button") && LV.n < K.LOBBY_RUNDEN && lobbyLeiter()) aktionen();   // die Leitung ist auf mich übergegangen
}
function liveTipp(p) {
  S.phase = "warten";
  const tipp = {x: S.pin ? Math.round(S.pin.x * 100) / 100 : -1, y: S.pin ? Math.round(S.pin.y * 100) / 100 : -1, p};
  S.meinTipp = tipp;
  LV.raum.schreiben("tipps/" + LV.n + "/" + LV.ich, tipp).then(lobbyPruefen).catch(() => liveFehler("Die Verbindung zur Lobby ist abgerissen."));
  kopf(); aktionen(); legende(); ausZeichnen(); weltZeichnen();
}
function lobbyAufloesen(d) {
  zeitStoppen();
  const n = LV.n, t = (d.tipps && d.tipps[n]) || {}, f = S.fenster[S.r], meins = t[LV.ich] || S.meinTipp || {x: -1, y: -1, p: 0};
  S.pin = meins.x >= 0 ? {x: meins.x, y: meins.y} : null;
  S.andere = lobbyIds(d).filter(k => k !== LV.ich && t[k] && t[k].x >= 0).map(k => ({x: t[k].x, y: t[k].y, farbe: lobbyFarbe(d, k)}));
  S.erg[S.r] = {f, d: S.pin ? K.abstand(S.pin.x, S.pin.y, f) : null, p: meins.p, max: K.MAX_PUNKTE, pin: S.pin};
  LV.tabelle = K.rangliste(d.spieler, d.tipps, n);
  LV.aufgeloestUm = Date.now();
  aufloesen();
  ranglisteZeichnen(d);
}
function ranglisteZeichnen(d) {
  const box = $("rangliste"), b = el("div", "body kr-rangbody"), n = LV.n, t = (d.tipps && d.tipps[n]) || {}, f = S.fenster[n - 1];
  const beste = Math.max(1, ...LV.tabelle.map(z => z.summe));
  LV.tabelle.forEach((z, i) => {
    const r = el("div", "kr-rang" + (z.k === LV.ich ? " ich" : "")), bal = el("span", "balken"), fu = el("i"), tp = t[z.k];
    r.style.animationDelay = (i * 0.05) + "s";
    fu.style.background = lobbyFarbe(d, z.k); fu.style.width = (z.summe / beste * 100) + "%"; bal.appendChild(fu);
    const dist = !tp ? "kein Tipp" : tp.x < 0 ? "kein Tipp" : (() => { const a = K.abstand(tp.x, tp.y, f); return a < 1 ? "getroffen" : K.zahl(Math.round(a)) + (Math.round(a) === 1 ? " Feld" : " Felder"); })();
    r.append(el("span", "platz p" + Math.min(z.platz, 4), String(z.platz)), schild(lobbyFarbe(d, z.k), z.name), el("b", "wer", z.name + (z.k === LV.ich ? " (du)" : "")),
             el("span", "dist", dist), el("span", "plus", "+" + K.zahl(z.letzte)), bal, el("b", "summe", K.zahl(z.summe)));
    b.appendChild(r);
  });
  box.replaceChildren(el("h2", null, "Rangliste nach Runde " + n + " von " + K.LOBBY_RUNDEN), b);
  box.hidden = false;
  kopf();
}
function lobbyNaechste() {
  if (!LV.raum || !lobbyLeiter()) return;
  const d = LV.raum.daten, n = LV.n;
  if (n >= K.LOBBY_RUNDEN) return;
  if (!n && lobbyIds(d).length < 2) return;
  const f = K.rundeNr(LV.raum.id, W, {gebiet: d.cfg.g, stamm: d.cfg.a}, n);
  if (!f) return;
  LV.raum.schreiben("runde", {n: n + 1, x0: f.x0, y0: f.y0}).catch(() => liveFehler("Die Verbindung zur Lobby ist abgerissen."));
}
function lobbyEnde() {
  if (S.phase === "ende" || !LV.raum) return;
  zeitStoppen();
  S.phase = "ende";
  const d = LV.raum.daten || {}, tab = K.rangliste(d.spieler, d.tipps, LV.n), ich = tab.find(z => z.k === LV.ich) || {platz: tab.length, summe: 0, name: "Du"};
  if (lobbyLeiter()) LV.raum.ergaenzen("", {ende: true}).catch(() => {});
  const sieger = tab.filter(z => z.platz === 1).map(z => z.name);
  const b = urkunde("Siegerehrung · Lobby", {text: ich.platz + ".", unter: "Platz"}, ich.platz === 1 ? (sieger.length > 1 ? "Geteilter Sieg" : "Sieg") : ich.platz + ". Platz",
                    ich.platz === 1 ? "Du gewinnst mit " + K.zahl(ich.summe) + " Punkten" + (tab[1] && tab[1].platz > 1 ? ", " + K.zahl(ich.summe - tab[1].summe) + " vor " + tab[1].name + "." : ".")
                      : sieger.join(" und ") + (sieger.length > 1 ? " gewinnen" : " gewinnt") + " mit " + K.zahl(tab[0] ? tab[0].summe : 0) + " Punkten. Du hast " + K.zahl(ich.summe) + " Punkte gesammelt.");
  if (ich.platz === 1 && !RUHIG) { const reg = el("div", "kr-regen"); for (let i = 0; i < 26; i++) { const s = el("i"); s.style.left = (i * 3.9 + (i % 3)) + "%"; s.style.animationDelay = ((i * 7) % 13) / 10 + "s"; s.style.background = LOBBYFARBEN[(i * 2) % 6]; reg.appendChild(s); } b.parentNode.appendChild(reg); }
  const tr = el("div", "kr-treppchen");
  [1, 0, 2].forEach(i => {
    const z = tab[i], s = el("div", "stufe s" + (i + 1));
    if (z) { const kopfz = el("div", "wer"); kopfz.append(schild(lobbyFarbe(d, z.k), z.name, "gross"), el("b", null, z.name), el("span", null, K.zahl(z.summe))); s.appendChild(kopfz); }
    const sockel = el("div", "sockel");
    sockel.append(i === 0 ? zeichen("krone") : el("span"), el("b", null, z ? z.platz + "." : ""));
    s.appendChild(sockel);
    tr.appendChild(s);
  });
  b.appendChild(tr);
  const liste = el("div", "kr-runden kr-endliste"), beste = Math.max(1, tab[0] ? tab[0].summe : 1);
  tab.forEach((z, i) => {
    const r = el("div", "kr-rang" + (z.k === LV.ich ? " ich" : "")), bal = el("span", "balken"), fu = el("i");
    r.style.animationDelay = (0.3 + i * 0.06) + "s";
    fu.style.background = lobbyFarbe(d, z.k); bal.appendChild(fu);
    setTimeout(() => { fu.style.width = (z.summe / beste * 100) + "%"; }, RUHIG ? 0 : 500 + i * 60);
    r.append(el("span", "platz p" + Math.min(z.platz, 4), String(z.platz)), schild(lobbyFarbe(d, z.k), z.name), el("b", "wer", z.name + (z.k === LV.ich ? " (du)" : "")),
             el("span", "dist", z.runden.map(p => K.zahl(p)).join(" · ")), bal, el("b", "summe", K.zahl(z.summe)));
    liste.appendChild(r);
  });
  b.appendChild(liste);
  const kn = el("div", "kr-knoepfe");
  kn.appendChild(knopfMit("haus", "Zum Start", "kr-haupt", zumStart));
  b.appendChild(kn);
  liveSchliessen(true);
  zeige("ende");
}

/* ---------- Start der Seite ---------- */
buildAppbar("staemmeguessr", "Stämmeguessr");
AUS.cv = $("cv-aus"); AUS.g = AUS.cv.getContext("2d");
WELT.cv = $("cv-welt"); WELT.g = WELT.cv.getContext("2d");
Promise.all([loadData("villages"), loadData("players"), loadData("allies"), loadData("units").catch(() => null),
             fetch("staemmeguessr-live.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : {}).catch(() => ({}))])
  .then(([v, p, a, u, live]) => {
    W = K.welt(v, p, a);
    let seite = Math.ceil(Math.max(W.box.x1 - W.box.x0, W.box.y1 - W.box.y0)) + 26;
    seite += seite % 2;
    MB = {x0: Math.round(W.cx - seite / 2), y0: Math.round(W.cy - seite / 2), seite};
    const snob = u && (u.units || []).find(x => x.id === "snob");
    if (snob && snob.min_per_field > 0) AG_MIN = snob.min_per_field;
    L.setzeDb(live && live.db);
    const alt = lesen("k259-staemmeguessr-einst") || {};
    if (MODI[alt.modus]) S.modus = alt.modus;
    const e = K.einstellungen({modus: S.modus, startwert: "xxxx", zeit: alt.zeit, gebiet: alt.gebiet, stamm: alt.stamm, karte: alt.karte});
    S.zeit = e.zeit; S.gebiet = e.gebiet; S.karte = e.karte; if (DORFNAME[alt.dorf]) S.dorf = alt.dorf; if (STUFENNAME[alt.stufe]) S.werStufe = alt.stufe; S.stamm = W.stamm.has(e.stamm) ? e.stamm : 0;
    startBauen(); ausZiehen(); weltBedienen();
    loadData("landschaft").then(d => { if (d && d.abschnitte && d.n) { LAND = d; ausZeichnen(); } }).catch(() => {});
    const l = K.linkLesen(location.hash);
    if (l) einladungZeigen(l);
    zeige("start"); startAktualisieren();
    window.addEventListener("resize", groesse);
    window.addEventListener("pagehide", () => { if (LV.raum && LV.ich && !LV.n) LV.raum.loeschen("spieler/" + LV.ich); });
    document.addEventListener("themechange", () => { ausZeichnen(); weltZeichnen(); });
    document.addEventListener("keydown", ev => {
      if (!G || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(ev.target.tagName) || (ev.key !== "Enter" && ev.key !== " ")) return;
      if (S.phase === "runde" && S.pin) { ev.preventDefault(); tippAbgeben(); }
      else if (S.phase === "aufloesung") { ev.preventDefault(); weiter(); }
    });
  })
  .catch(() => { $("lade").textContent = "Die Karte konnte nicht geladen werden. Bitte lade die Seite neu."; });
})();
