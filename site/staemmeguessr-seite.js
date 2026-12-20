/* Staemmeguessr (Name Dennis 20.12.2026 03:00): Oberfläche. Rechenkern staemmeguessr-core.js, Live-Duell staemmeguessr-live.js.
   Für den PC gebaut: Tipp per Mausklick auf die Weltkarte, Mausrad vergrößert, Ziehen verschiebt (Dennis 20.12.2026 02:04).
   Die Dörfer sind eigene Zeichnungen, keine Grafiken des Spiels. */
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
  duell: {name: "Duell", text: "Zwei Spieler, dieselben Gebiete, Lebenspunkte.", runden: 5},
};
const BILD = {
  klassik: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  aufdecken: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
  erkunden: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  staemme: '<path d="M12 3l7 2.5V11c0 4.5-3 8-7 10-4-2-7-5.5-7-10V5.5z"/><path d="M12 3v18M5 11h14"/>',
  wer: '<circle cx="10" cy="8" r="3.4"/><path d="M3.5 20c.6-3.6 3.2-5.6 6.5-5.6 1.2 0 2.3.3 3.2.8"/><path d="M16.5 14.2c.2-1.4 1.2-2.2 2.4-2.2 1.3 0 2.3.9 2.3 2.1 0 1.8-2.3 1.9-2.3 3.6M18.9 20.5v.1"/>',
  tag: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  duell: '<path d="M4 4l10.5 10.5M20 4L9.5 14.5"/><path d="M12.5 16.5l4-4M11.5 16.5l-4-4"/><path d="M16.5 16.5l3 3M7.5 16.5l-3 3"/>',
};
const ZEITNAME = {0: "Ohne", 20: "20 s", 40: "40 s", 60: "60 s", 90: "90 s"};
const GEBIETNAME = {welt: "Ganze Welt", front: "Fronten", rand: "Weltrand", stamm: "Ein Stamm"};
const KARTENNAME = {mono: "Nur Dörfer", staemme: "Stammesfarben"};
/* Darstellung der Dörfer im Ausschnitt (Wunsch Dennis 20.12.2026 03:11): reine Ansichtssache, deshalb nicht im Link und nicht im Duell-Raum. */
const DORFNAME = {bild: "Dorfbilder", kachel: "Kacheln"};
const STUFENNAME = {leicht: "Leicht", mittel: "Mittel", schwer: "Schwer"};
const SPIELERFARBEN = ["#f6f1df", "#1f3f99", "#f0c02a", "#b3261e", "#6a1b9a", "#1b1b1b", "#ef7d1a", "#19a39c",
                       "#e06aa8", "#7a4a1e", "#8fd3ff", "#b9b9b9"];
const STAMMFARBEN = ["#c62828", "#1e4fa8", "#e6a100", "#d81b7a", "#111111", "#6a1b9a", "#00838f", "#e65100", "#5d4037", "#455a64"];
const STAMM_REST = ["#8f7f58", "#7d8f86", "#94809c", "#7f8ea0", "#a08c6a"];
const PALETTEN = {
  classic: {gras: ["#7c9a4e", "#76944a", "#82a054"], halm: "rgba(38,66,18,.34)", gitter: "rgba(0,0,0,.15)", boden: "#c8ab72",
            wand: "#f3e6c4", umriss: "rgba(35,22,6,.88)", neutral: "#a4472c", barbar: "#8d9482", blass: "#b5a987", gold: "#f2c230",
            pergament: "#e8d6a6", fleck: "rgba(120,84,30,.055)", tinte: "#4a3418", gitterWelt: "rgba(74,52,24,.4)",
            schrift: "rgba(60,40,14,.78)", pin: "#b3261e", gegner: "#1f3f99", ziel: "#1b1408", hell: "#fffbe8"},
  futuristic: {gras: ["#0b1a26", "#0a1823", "#0c1c29"], halm: "rgba(72,214,246,.10)", gitter: "rgba(72,214,246,.13)", boden: "#16293a",
            wand: "#cfe9f5", umriss: "rgba(0,0,0,.9)", neutral: "#c0392b", barbar: "#5f7d92", blass: "#44586c", gold: "#ff9f1c",
            pergament: "#071018", fleck: "rgba(72,214,246,.03)", tinte: "#7fd9f2", gitterWelt: "rgba(72,214,246,.3)",
            schrift: "rgba(150,225,250,.75)", pin: "#ff6b81", gegner: "#34e5b0", ziel: "#eafcff", hell: "#eafcff"},
};
const PAL = () => PALETTEN[document.documentElement.dataset.theme] || PALETTEN.classic;
const MAX_ZOOM = 3.2, UMSEHEN = 15;

let W = null, MB = null, AG_MIN = 35, G = null, EBENEN = {};
const S = {modus: "klassik", zeit: 0, gebiet: "welt", stamm: 0, karte: "mono", dorf: "bild", stufe: "mittel", phase: "start", fenster: [], erg: [], r: 0,
           stufe: 0, sicht: null, pin: null, gegnerPin: null, hover: -1, farben: new Map(), wer: null, antwort: null,
           timer: null, ende: 0, rest: null, einladung: null, tag: null};
const AUS = {cv: null, g: null, px: 0, css: 0, dpr: 1};
const WELT = {cv: null, g: null, px: 0, css: 0, dpr: 1, z: 1, mx: 500, my: 500, zieh: null};
const LV = {raum: null, rolle: null, n: 0, aufgeloest: 0, gegnerZeit: false, herz: null, leben: null, duell: null, weiter: null};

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
  return {zeit: S.modus === "duell" && !S.zeit ? 40 : S.zeit, gebiet: S.gebiet, stamm: S.gebiet === "stamm" ? S.stamm : 0, karte: S.karte, stufe: S.stufe};
}
function einstText(e) {
  return "Zeitlimit: " + ZEITNAME[e.zeit] + " · Gebiet: " + (e.gebiet === "stamm" && W.stamm.get(e.stamm) ? W.stamm.get(e.stamm).tag : GEBIETNAME[e.gebiet]) +
         (e.modus === "wer" ? " · Schwierigkeit: " + STUFENNAME[e.stufe] : " · Weltkarte: " + KARTENNAME[e.karte]);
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
  seg("f-stufe", K.WER_STUFEN.map(k => [k, STUFENNAME[k]]), () => S.stufe, v => { S.stufe = v; });
  seg("f-dorf", Object.keys(DORFNAME).map(k => [k, DORFNAME[k]]), () => S.dorf, v => { S.dorf = v; });
}
function startAktualisieren() {
  merken("k259-staemmeguessr-einst", {modus: S.modus, zeit: S.zeit, gebiet: S.gebiet, stamm: S.stamm, karte: S.karte, dorf: S.dorf, stufe: S.stufe});
  document.querySelectorAll(".kr-modus").forEach(b => b.setAttribute("aria-checked", String(b.dataset.modus === S.modus)));
  const fest = S.modus === "tag", e = effektiv();
  SEGS.forEach(([box, holen]) => box.querySelectorAll("button").forEach(b => {
    if (box.id === "f-stufe") { box.hidden = S.modus !== "wer"; b.setAttribute("aria-pressed", String(S.stufe === b.dataset.wert)); b.disabled = false; return; }
    if (box.id === "f-dorf") { b.setAttribute("aria-pressed", String(S.dorf === b.dataset.wert)); b.disabled = false; return; }
    const wert = box.id === "f-zeit" ? e.zeit : box.id === "f-gebiet" ? e.gebiet : e.karte;
    b.setAttribute("aria-pressed", String(String(wert) === b.dataset.wert));
    b.disabled = fest || (box.id === "f-karte" && S.modus === "wer") || (box.id === "f-zeit" && S.modus === "duell" && b.dataset.wert === "0");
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
      zeile.append(knopf("Tagesrunde beginnen", "kr-haupt", () => spielBeginnen()),
                   hinweis("Runde vom " + datumDe(heute) + ". Fünf Gebiete, ohne Zeitlimit, für alle gleich."));
    }
  } else if (S.modus === "duell") {
    const name = el("input"); name.type = "text"; name.id = "duellname"; name.maxLength = 20; name.placeholder = "Dein Name im Duell";
    name.setAttribute("aria-label", "Dein Name im Duell"); name.value = lesen("k259-staemmeguessr-name") || "";
    name.addEventListener("input", () => merken("k259-staemmeguessr-name", name.value.trim().slice(0, 20)));
    if (L.verfuegbar()) {
      const live = knopf("Live-Duell eröffnen", "kr-haupt", liveEroeffnen);
      live.disabled = fehltStamm;
      zeile.append(name, live);
    }
    const link = knopf("Duell per Link beginnen", L.verfuegbar() ? "kr-gross" : "kr-haupt", () => spielBeginnen());
    link.disabled = fehltStamm;
    zeile.append(link, hinweis(L.verfuegbar()
      ? "Live: Beide spielen gleichzeitig. Per Link: Jeder spielt für sich, danach vergleicht ihr eure Ergebniscodes."
      : "Du spielst fünf Gebiete auf Zeit und schickst deinem Gegner danach den Link und deinen Ergebniscode."));
  } else {
    const los = knopf("Spiel beginnen", "kr-haupt", () => spielBeginnen());
    los.disabled = fehltStamm;
    zeile.append(los);
    if (fehltStamm) zeile.append(hinweis("Wähle zuerst einen Stamm."));
  }
  if (fehltStamm && S.modus === "duell") zeile.append(hinweis("Wähle zuerst einen Stamm."));
}
function einladungZeigen(l) {
  const box = $("einladung-body");
  box.replaceChildren();
  $("einladung").hidden = false;
  if (l.live) {
    box.append(hinweis("Du wurdest zu einem Live-Duell eingeladen."), knopf("Einladung ansehen", "kr-haupt", () => liveLobbyGast(l.live)));
    return;
  }
  box.append(hinweis("Jemand fordert dich heraus: " + MODI[l.modus].name + ", " + MODI[l.modus].runden + " Runden. " + einstText(l) + "."),
             knopf("Herausforderung annehmen", "kr-haupt", () => {
               S.modus = l.modus; S.zeit = l.zeit; S.gebiet = l.gebiet; S.stamm = l.stamm; S.karte = l.karte; S.stufe = l.stufe;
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
  S.phase = "runde"; S.stufe = 0; S.pin = null; S.gegnerPin = null; S.hover = -1; S.antwort = null; S.farben = new Map();
  S.sicht = {x0: f.x0, y0: f.y0, gr: f.gr};
  S.wer = G.modus === "wer" ? K.werFrage(K.zufall(G.startwert + "|wer|" + S.r), W, f, G.minPunkte) : null;
  WELT.z = 1; WELT.mx = MB.x0 + MB.seite / 2; WELT.my = MB.y0 + MB.seite / 2;
  $("koord").hidden = true; $("tip").hidden = true;
  $("aus-titel").textContent = G.modus === "wer" ? "Wer wohnt hier?" : "Wo liegt dieses Gebiet?";
  AUS.cv.classList.toggle("zieh", G.modus === "erkunden");
  zeitStarten(); kopf(); legende(); stammLegende(); aktionen(); ausZeichnen(); weltZeichnen();
}
function zeitStarten() {
  zeitStoppen();
  S.rest = null;
  if (!G.zeit) return;
  S.ende = Date.now() + G.zeit * 1000;
  S.timer = setInterval(tick, 200);
  tick();
}
function zeitStoppen() { if (S.timer) clearInterval(S.timer); S.timer = null; }
function tick() {
  S.rest = Math.max(0, Math.ceil((S.ende - Date.now()) / 1000));
  const z = $("kr-zeit");
  if (z) { z.querySelector("b").textContent = Math.floor(S.rest / 60) + ":" + String(S.rest % 60).padStart(2, "0"); z.classList.toggle("knapp", S.rest <= 5); }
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
  S.phase = "aufloesung"; S.farben = new Map();
  S.sicht = {x0: f.x0, y0: f.y0, gr: f.gr};
  const k = $("koord");
  k.textContent = K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + " · " + f.x0 + "|" + f.y0 + " bis " + (f.x0 + f.gr - 1) + "|" + (f.y0 + f.gr - 1);
  k.hidden = false; $("tip").hidden = true;
  AUS.cv.classList.remove("zieh");
  // Karte so legen, dass Tipp und Ziel beide zu sehen sind
  const zx = f.x0 + f.gr / 2, zy = f.y0 + f.gr / 2, pins = [S.pin, S.gegnerPin].filter(Boolean);
  let weit = 30, sx = zx, sy = zy;
  pins.forEach(p => { weit = Math.max(weit, Math.abs(p.x - zx) * 2 + 30, Math.abs(p.y - zy) * 2 + 30); });
  if (pins.length === 1) { sx = (zx + pins[0].x) / 2; sy = (zy + pins[0].y) / 2; weit = Math.max(40, Math.abs(pins[0].x - zx) * 1.5 + 30, Math.abs(pins[0].y - zy) * 1.5 + 30); }
  WELT.z = Math.max(1, Math.min(MAX_ZOOM, MB.seite / weit));
  WELT.mx = sx; WELT.my = sy; weltKlemmen();
  kopf(); legende(); aktionen(); ausZeichnen(); weltZeichnen();
}
function weiter() {
  if (S.phase !== "aufloesung") return;
  if (G.live) { if (LV.rolle === "host") liveNaechste(); return; }
  if (S.r + 1 < S.fenster.length) { S.r++; rundeBeginnen(); } else ende();
}

/* ---------- Kopfzeile, Legenden, Aktionen ---------- */
function wert(label, text, cls, id) {
  const s = el("span", "wert " + (cls || ""));
  if (id) s.id = id;
  s.append(label + " ", el("b", null, text));
  return s;
}
function lebenZeile(name, leben) {
  const z = el("span", "kr-leben"), b = el("span", "balken"), i = el("i");
  i.style.width = Math.max(0, Math.min(100, leben / K.LEBEN * 100)) + "%";
  b.appendChild(i);
  z.append(el("span", "wer", name), b, el("span", "zahl", K.zahl(leben)));
  return z;
}
function kopf() {
  const box = $("kopf");
  box.replaceChildren(el("span", "name", G.live ? "Live-Duell" : MODI[G.modus].name));
  if (G.live) {
    const d = LV.raum.daten || {}, er = LV.rolle === "host" ? "gast" : "host", lb = LV.leben || {host: K.LEBEN, gast: K.LEBEN};
    box.append(wert("Runde", String(LV.n)), lebenZeile("Du", lb[LV.rolle]), lebenZeile((d[er] && d[er].name) || "Gegner", lb[er]));
    if (LV.stumm) box.append(el("span", "wert", "Dein Gegner antwortet nicht."));
  } else {
    const summe = S.erg.reduce((s, e) => s + (e ? e.p : 0), 0);
    box.append(wert("Runde", (S.r + 1) + " von " + S.fenster.length),
               G.modus === "wer" ? wert("Richtig", String(summe)) : wert("Punkte", K.zahl(summe)));
  }
  if (S.phase === "runde" && (G.zeit || S.timer)) box.append(wert("Zeit", "", "zeit", "kr-zeit"));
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
      const b = knopf("Tipp abgeben", "kr-haupt", tippAbgeben);
      b.id = "tipp"; b.disabled = !S.pin;
      w.append(hinweis(G.live && LV.gegnerZeit ? "Dein Gegner hat getippt. Dir bleiben 15 Sekunden."
                       : S.pin ? "Tipp gesetzt. Ein weiterer Klick versetzt ihn." : "Klicke auf die Karte, um deinen Tipp zu setzen. Das Mausrad vergrößert."), b);
    }
    return;
  }
  if (S.phase === "warten") {
    w.appendChild(hinweis("Dein Tipp ist abgegeben. Warte auf deinen Gegner."));
    return;
  }
  const e = S.erg[S.r], erg = el("div", "kr-ergebnis");
  if (G.modus === "wer") {
    const box = el("div", "kr-antworten");
    S.wer.optionen.forEach(p => {
      const b = knopf(W.spieler[p][1], p === e.ziel ? "richtig" : p === e.wahl ? "falsch" : "", () => {});
      b.disabled = true;
      box.appendChild(b);
    });
    erg.append(el("b", e.p ? "gut" : "schlecht", e.p ? "Richtig." : e.wahl < 0 ? "Die Zeit ist um." : "Leider falsch."),
               "Hier wohnt " + W.spieler[e.ziel][1] + ". Das Gebiet liegt in " + K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + ".");
    w.append(box, erg);
  } else {
    let kopfzeile;
    if (e.d == null) kopfzeile = "Kein Tipp: 0 Punkte";
    else if (e.d === 0) kopfzeile = "Volltreffer: " + K.zahl(e.p) + " Punkte";
    else kopfzeile = (e.d < 1 ? "Knapp" : K.zahl(Math.round(e.d)) + (Math.round(e.d) === 1 ? " Feld" : " Felder")) + " daneben: " + K.zahl(e.p) + " Punkte";
    erg.appendChild(el("b", e.p >= e.max * 0.6 ? "gut" : e.p < e.max * 0.2 ? "schlecht" : null, kopfzeile));
    let text = "Das Gebiet liegt in " + K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + ".";
    if (e.d >= 1) text += " Ein Adelsgeschlecht wäre " + K.laufzeit(e.d, AG_MIN) + " Stunden unterwegs.";
    if (e.max < K.MAX_PUNKTE) text += " Möglich waren höchstens " + K.zahl(e.max) + " Punkte.";
    erg.append(text);
    if (G.live && LV.duell) {
      const v = LV.duell.verlauf[LV.n - 1], er = LV.rolle === "host" ? "gast" : "host", ich = LV.rolle === "host" ? "a" : "b";
      const name = ((LV.raum.daten || {})[er] || {}).name || "Dein Gegner";
      if (v) erg.append(el("br"), !v.an ? "Gleichstand, niemand verliert Lebenspunkte." :
        (v.an === ich ? "Du verlierst " : name + " verliert ") + K.zahl(v.schaden) + " Lebenspunkte" + (v.faktor > 1 ? " (Schaden mal " + String(v.faktor).replace(".", ",") + ")." : "."));
    }
    w.appendChild(erg);
  }
  if (G.live) {
    const aus = LV.leben && (LV.leben.host <= 0 || LV.leben.gast <= 0);
    if (aus) w.appendChild(knopf("Zur Auswertung", "kr-haupt", liveEnde));
    else if (LV.rolle === "host") w.appendChild(knopf("Nächste Runde", "kr-haupt", weiter));
    else w.appendChild(hinweis("Der Gastgeber startet die nächste Runde."));
  } else w.appendChild(knopf(S.r + 1 < S.fenster.length ? "Nächste Runde" : "Zur Auswertung", "kr-haupt", weiter));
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
function haus(g, x, y, s, farbe, pal, lw) {
  g.fillStyle = pal.wand; g.strokeStyle = pal.umriss; g.lineWidth = lw;
  g.beginPath(); g.rect(x - s / 2, y - s * 0.55, s, s * 0.55); g.fill(); g.stroke();
  g.fillStyle = farbe;
  g.beginPath(); g.moveTo(x - s * 0.68, y - s * 0.5); g.lineTo(x, y - s * 1.14); g.lineTo(x + s * 0.68, y - s * 0.5); g.closePath(); g.fill(); g.stroke();
}
function turm(g, x, y, s, farbe, pal, lw) {
  const b = s * 0.6, h = s * 1.2;
  g.fillStyle = pal.wand; g.strokeStyle = pal.umriss; g.lineWidth = lw;
  g.beginPath(); g.rect(x - b / 2, y - h * 0.6, b, h * 0.78); g.fill(); g.stroke();
  g.beginPath(); g.rect(x - b * 0.7, y - h * 0.78, b * 1.4, h * 0.2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(x, y - h * 0.78); g.lineTo(x, y - h * 1.42); g.stroke();
  g.fillStyle = farbe;
  g.beginPath(); g.moveTo(x, y - h * 1.42); g.lineTo(x + s * 0.62, y - h * 1.25); g.lineTo(x, y - h * 1.08); g.closePath(); g.fill(); g.stroke();
}
function stern(g, x, y, r, pal, lw) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const w = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    g[i ? "lineTo" : "moveTo"](x + Math.cos(w) * rr, y + Math.sin(w) * rr);
  }
  g.closePath(); g.fillStyle = pal.gold; g.fill(); g.strokeStyle = pal.umriss; g.lineWidth = lw; g.stroke();
}
function dorfZeichnen(g, sx, sy, c, farbe, d, pal, stark) {
  const mx = sx + c / 2, my = sy + c * 0.56, rx = c * 0.37, ry = rx * 0.8, lw = Math.max(1, c * 0.028), ring = Math.max(2, c * 0.08);
  g.fillStyle = "rgba(0,0,0,.22)"; ell(g, mx + c * 0.03, my + c * 0.07, rx * 1.04, ry * 1.04); g.fill();
  g.fillStyle = pal.boden; ell(g, mx, my, rx, ry); g.fill();
  g.globalAlpha = 0.4; g.fillStyle = farbe; g.fill(); g.globalAlpha = 1;
  g.lineWidth = ring; g.strokeStyle = farbe; g.stroke();
  g.lineWidth = lw; g.strokeStyle = pal.umriss; ell(g, mx, my, rx + ring / 2, ry + ring / 2); g.stroke();
  if (stark) { g.lineWidth = Math.max(2, c * 0.06); g.strokeStyle = pal.hell; ell(g, mx, my, rx + ring, ry + ring); g.stroke(); }
  const n = d.punkte < 1000 ? 1 : d.punkte < 3000 ? 2 : d.punkte < 7000 ? 3 : 4;
  const orte = [[[0, 0.06]], [[-0.13, 0.08], [0.13, 0.02]], [[0, -0.07], [-0.17, 0.1], [0.16, 0.09]],
                [[-0.12, -0.06], [0.12, -0.06], [-0.19, 0.11], [0.19, 0.11]]][n - 1];
  const s = c * (n === 1 ? 0.25 : 0.19);
  if (d.punkte >= 9000) turm(g, mx, my - c * 0.02, c * 0.21, farbe, pal, lw);
  orte.forEach(o => haus(g, mx + o[0] * c, my + o[1] * c + s * 0.3, s, farbe, pal, lw));
  if (d.bonus) stern(g, sx + c * 0.84, sy + c * 0.17, c * 0.12, pal, lw);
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
function pinZeichnen(g, x, y, farbe, pal, dpr) {
  g.lineWidth = 1.5 * dpr; g.strokeStyle = pal.umriss;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20 * dpr); g.stroke();
  g.fillStyle = farbe;
  g.beginPath(); g.moveTo(x, y - 20 * dpr); g.lineTo(x + 13 * dpr, y - 15.5 * dpr); g.lineTo(x, y - 11 * dpr); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = pal.hell; ell(g, x, y, 4.5 * dpr, 4.5 * dpr); g.fill(); g.stroke();
  g.fillStyle = farbe; ell(g, x, y, 2.4 * dpr, 2.4 * dpr); g.fill();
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
  // Auflösung: Ziel, Linien, Tipps
  const f = S.fenster[S.r], offen = G && S.phase !== "runde" && S.phase !== "warten" && f;
  if (offen) {
    const zx = X(f.x0 + f.gr / 2), zy = Y(f.y0 + f.gr / 2);
    [[S.gegnerPin, pal.gegner], [S.pin, pal.pin]].forEach(([p, farbe]) => {
      if (!p) return;
      g.setLineDash([6 * dpr, 5 * dpr]); g.lineWidth = 2 * dpr; g.strokeStyle = farbe;
      g.beginPath(); g.moveTo(X(p.x), Y(p.y)); g.lineTo(zx, zy); g.stroke(); g.setLineDash([]);
    });
    const b = Math.max(f.gr * ppf, 9 * dpr);
    g.lineWidth = 4 * dpr; g.strokeStyle = pal.hell; g.strokeRect(zx - b / 2, zy - b / 2, b, b);
    g.lineWidth = 2 * dpr; g.strokeStyle = pal.ziel; g.strokeRect(zx - b / 2, zy - b / 2, b, b);
  }
  if (S.gegnerPin && offen) pinZeichnen(g, X(S.gegnerPin.x), Y(S.gegnerPin.y), pal.gegner, pal, dpr);
  if (S.pin) pinZeichnen(g, X(S.pin.x), Y(S.pin.y), pal.pin, pal, dpr);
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
    aktionen(); weltZeichnen();
  });
  cv.addEventListener("pointercancel", () => { WELT.zieh = null; });
  cv.addEventListener("wheel", ev => { ev.preventDefault(); zoomen(ev.deltaY < 0 ? 1.25 : 0.8, ev); }, {passive: false});
  $("zoom-rein").addEventListener("click", () => zoomen(1.4));
  $("zoom-raus").addEventListener("click", () => zoomen(1 / 1.4));
  $("zoom-0").addEventListener("click", () => { WELT.z = 1; weltKlemmen(); weltZeichnen(); });
}
function groesse() {
  if ($("spiel").hidden) return;
  const spalte = $("tafel-aus").clientWidth;
  const seite = Math.max(300, Math.min(spalte - 36, Math.max(380, window.innerHeight - 322), 780));
  $("buehne").style.setProperty("--kr-seite", seite + "px");
  [AUS, WELT].forEach(c => {
    c.dpr = Math.min(window.devicePixelRatio || 1, 2); c.css = seite; c.px = Math.round(seite * c.dpr);
    if (c.cv.width !== c.px) c.cv.width = c.cv.height = c.px;
  });
  ausZeichnen(); weltZeichnen();
}

/* ---------- Auswertung ---------- */
function tabelle(kopfzeile, zeilen, fuss) {
  const t = el("table"), th = el("thead"), tb = el("tbody"), hr = el("tr");
  kopfzeile.forEach((k, i) => hr.appendChild(el("th", i === 1 ? "l" : null, k)));
  th.appendChild(hr); t.append(th, tb);
  zeilen.forEach(z => { const tr = el("tr"); z.forEach((c, i) => tr.appendChild(el("td", i === 1 ? "l" : null, c))); tb.appendChild(tr); });
  if (fuss) { const tf = el("tfoot"), tr = el("tr"); fuss.forEach((c, i) => tr.appendChild(el("td", i === 1 ? "l" : null, c))); tf.appendChild(tr); t.appendChild(tf); }
  return t;
}
function ort(f) { return K.kontinent(f.x0 + f.gr / 2, f.y0 + f.gr / 2) + " · " + f.x0 + "|" + f.y0; }
function urkunde(titel, siegelZahl, siegelText, ueberschrift, text) {
  const p = el("section", "panel kr-urkunde"), b = el("div", "body"), k = el("div", "kr-urkopf"), s = el("div", "kr-siegel"), u = el("div", "kr-urtext");
  s.append(el("b", null, siegelZahl), el("span", null, siegelText));
  u.append(el("h3", null, ueberschrift), el("p", null, text));
  k.append(s, u); b.appendChild(k);
  p.append(el("h2", null, titel), b);
  $("ende").replaceChildren(p);
  return b;
}
function ende() {
  zeitStoppen();
  S.phase = "ende";
  const wer = G.modus === "wer", pl = S.erg.map(e => e.p), summe = pl.reduce((s, p) => s + p, 0), n = S.erg.length;
  const max = wer ? n : n * K.MAX_PUNKTE, e = {modus: G.modus, startwert: G.startwert, zeit: G.zeit, gebiet: G.gebiet, stamm: G.stamm, karte: G.karte, stufe: G.stufe};
  if (S.tag && (lesen("k259-staemmeguessr-tag") || {}).tag !== S.tag)
    merken("k259-staemmeguessr-tag", {tag: S.tag, erg: S.erg.map(x => ({x0: x.f.x0, y0: x.f.y0, d: x.d, p: x.p}))});
  const b = urkunde("Auswertung · " + MODI[G.modus].name + (S.tag ? " vom " + datumDe(S.tag) : ""),
                    wer ? summe + " / " + n : K.zahl(summe), wer ? "richtig" : "Punkte", K.rangTitel(summe, max),
                    wer ? "Du hast " + summe + " von " + n + " Spielern erkannt." : K.zahl(summe) + " von " + K.zahl(max) + " Punkten. " + einstText(e) + ".");
  b.appendChild(wer
    ? tabelle(["Runde", "Gebiet", "Gesucht", "Deine Antwort"], S.erg.map((x, i) => [String(i + 1), ort(x.f), W.spieler[x.ziel][1], x.wahl < 0 ? "keine" : W.spieler[x.wahl][1]]))
    : tabelle(["Runde", "Gebiet", "Daneben", "Punkte"], S.erg.map((x, i) => [String(i + 1), ort(x.f), x.d == null ? "kein Tipp" : K.zahl(Math.round(x.d)) + " Felder", K.zahl(x.p)]),
              ["", "Summe", "", K.zahl(summe)]));
  const kn = el("div", "kr-knoepfe"), meld = el("span", "kr-meldung");
  const titel = "Stämmeguessr Welt 259 · " + MODI[G.modus].name + (S.tag ? " vom " + datumDe(S.tag) : "");
  const text = wer ? titel + "\n" + S.erg.map(x => x.p ? "🟩" : "🟥").join("") + " " + summe + " von " + n + " richtig" : K.teilenText(titel, pl, K.MAX_PUNKTE);
  kn.append(knopf(S.tag ? "Zum Start" : "Noch eine Runde", "kr-haupt", () => { if (S.tag) zumStart(); else { S.modus = G.modus; spielBeginnen(); } }),
            knopf("Ergebnis kopieren", "kr-gross", () => kopieren(text, meld)));
  const link = location.origin + location.pathname + "#" + K.linkBauen(e);
  if (!S.tag) kn.append(knopf("Link zu dieser Runde kopieren", "kr-gross", () => kopieren(link, meld)));
  if (!S.tag) kn.appendChild(knopf("Zum Start", "kr-gross", zumStart));
  kn.appendChild(meld);
  b.appendChild(kn);
  if (!wer) b.appendChild(vergleichBauen(e, pl, meld));
  zeige("ende");
}
function vergleichBauen(e, pl, meld) {
  const v = el("div", "kr-vergleich"), code = K.codeErzeugen(e, pl), feld = el("input"), aus = el("div", "kr-duellbild");
  feld.type = "text"; feld.className = "kr-linkfeld"; feld.placeholder = "Ergebniscode deines Gegners einfügen"; feld.setAttribute("aria-label", "Ergebniscode deines Gegners");
  v.append(el("b", null, G.modus === "duell" ? "Duell auswerten" : "Mit einem Freund vergleichen"),
           knopf("Meinen Ergebniscode kopieren", "kr-gross", () => kopieren(code, meld)), feld,
           knopf("Vergleichen", "kr-gross", () => {
             const c = K.codeLesen(feld.value);
             aus.replaceChildren();
             if (!c) { aus.appendChild(hinweis("Dieser Code ist nicht lesbar. Bitte vollständig einfügen.")); return; }
             if (c.startwert !== e.startwert || c.modus !== e.modus) { aus.appendChild(hinweis("Dieser Code gehört zu einer anderen Runde. Für den Vergleich müsst ihr denselben Link spielen.")); return; }
             const d = K.duell(pl, c.punkte), summe = pl.reduce((s, p) => s + p, 0);
             if (G.modus === "duell") {
               aus.append(lebenZeile("Du", d.ha), lebenZeile("Gegner", d.hb),
                          hinweis(d.sieger === "a" ? "Du gewinnst das Duell." : d.sieger === "b" ? "Dein Gegner gewinnt das Duell." : "Das Duell endet unentschieden."));
             } else aus.appendChild(hinweis("Du: " + K.zahl(summe) + " Punkte. Dein Freund: " + K.zahl(c.summe) + " Punkte. " +
                                            (summe > c.summe ? "Du liegst vorn." : summe < c.summe ? "Dein Freund liegt vorn." : "Gleichstand.")));
             aus.appendChild(tabelle(["Runde", "", "Du", "Gegner"], pl.map((p, i) => [String(i + 1), "", K.zahl(p), K.zahl(c.punkte[i] || 0)])));
           }), aus);
  return v;
}
function tagZeigen(alt) {
  S.modus = "tag"; S.tag = alt.tag;
  G = {modus: "tag", startwert: K.tagesStartwert(alt.tag), zeit: 0, gebiet: "welt", stamm: 0, karte: "mono", runden: 5, D: W.D, live: false};
  S.erg = alt.erg.map(x => ({f: {x0: x.x0, y0: x.y0, gr: 10}, d: x.d, p: x.p, max: K.MAX_PUNKTE}));
  ende();
}

/* ---------- Live-Duell ---------- */
function meinName() { return (lesen("k259-staemmeguessr-name") || "").trim().slice(0, 20) || (LV.rolle === "gast" ? "Gast" : "Gastgeber"); }
function liveSchliessen() {
  if (LV.herz) clearInterval(LV.herz);
  if (LV.weiter) clearTimeout(LV.weiter);
  if (LV.raum) LV.raum.schliessen();
  LV.raum = null; LV.herz = null; LV.weiter = null; LV.rolle = null; LV.n = 0; LV.aufgeloest = 0; LV.leben = null; LV.duell = null;
}
function liveFehler(text) {
  liveSchliessen();
  const p = el("section", "panel kr-lobby"), b = el("div", "body");
  b.append(hinweis(text), knopf("Zum Start", "kr-haupt", zumStart));
  p.append(el("h2", null, "Live-Duell"), b);
  $("lobby").replaceChildren(p);
  zeige("lobby");
}
async function liveEroeffnen() {
  liveSchliessen();
  LV.rolle = "host";
  const e = effektiv(), raum = new L.Raum(L.neueId());
  try {
    await raum.schreiben("", {v: 1, erstellt: Date.now(), D: W.D, cfg: {z: e.zeit, g: e.gebiet, a: e.stamm, k: e.karte}, host: {name: meinName(), seen: Date.now()}});
    await raum.verbinden();
  } catch (f) { liveFehler("Das Live-Duell ist gerade nicht erreichbar. Das Duell per Link funktioniert trotzdem."); return; }
  liveStarten(raum, "host");
}
async function liveLobbyGast(id) {
  liveSchliessen();
  LV.rolle = "gast";
  if (!L.verfuegbar()) { liveFehler("Das Live-Duell ist gerade nicht erreichbar."); return; }
  const raum = new L.Raum(id);
  let d;
  try { d = await raum.verbinden(); } catch (f) { liveFehler("Das Live-Duell ist gerade nicht erreichbar."); return; }
  if (!d || d.v !== 1 || d.ende) { raum.schliessen(); liveFehler("Dieses Duell gibt es nicht mehr."); return; }
  if (d.gast || d.runde) { raum.schliessen(); liveFehler("Dieses Duell hat schon begonnen."); return; }
  const p = el("section", "panel kr-lobby"), b = el("div", "body"), z = el("div", "zeile"), name = el("input");
  name.type = "text"; name.maxLength = 20; name.placeholder = "Dein Name im Duell"; name.setAttribute("aria-label", "Dein Name im Duell"); name.value = lesen("k259-staemmeguessr-name") || "";
  z.append(name, knopf("Beitreten", "kr-haupt", async () => {
    merken("k259-staemmeguessr-name", name.value.trim().slice(0, 20));
    try { await raum.ergaenzen("gast", {name: meinName(), seen: Date.now()}); } catch (f) { liveFehler("Der Beitritt hat nicht geklappt."); return; }
    liveStarten(raum, "gast");
  }), knopf("Ablehnen", "kr-gross", () => { raum.schliessen(); zumStart(); }));
  b.append(hinweis(((d.host && d.host.name) || "Jemand") + " lädt dich zu einem Live-Duell ein. " +
                   einstText({zeit: d.cfg.z, gebiet: d.cfg.g, stamm: d.cfg.a, karte: d.cfg.k}) + "."), z);
  p.append(el("h2", null, "Live-Duell"), b);
  $("lobby").replaceChildren(p);
  zeige("lobby");
}
function liveStarten(raum, rolle) {
  LV.raum = raum; LV.rolle = rolle; LV.n = 0; LV.aufgeloest = 0; LV.leben = {host: K.LEBEN, gast: K.LEBEN}; LV.duell = null;
  raum.bei(liveStand);
  LV.gesehen = null; LV.gesehenUm = Date.now(); LV.stumm = false;
  LV.herz = setInterval(() => {
    raum.ergaenzen(rolle, {seen: Date.now()}).catch(() => {});
    if (!LV.stumm && raum.daten && raum.daten.gast && Date.now() - LV.gesehenUm > 50000) { LV.stumm = true; if (!$("spiel").hidden) kopf(); }
  }, 15000);
  zeige("lobby");
  liveStand(raum.daten);
}
function lobbyZeichnen(d) {
  const p = el("section", "panel kr-lobby"), b = el("div", "body"), sp = el("div", "spieler"), meld = el("span", "kr-meldung");
  const link = location.origin + location.pathname + "#duell=" + LV.raum.id;
  sp.append(el("span", null, "Gastgeber: "), el("b", null, (d.host && d.host.name) || "Gastgeber"),
            el("span", null, "Gegner: "), el("b", null, d.gast ? d.gast.name || "Gast" : "noch nicht da"));
  b.append(hinweis(einstText({zeit: d.cfg.z, gebiet: d.cfg.g, stamm: d.cfg.a, karte: d.cfg.k}) + ". Jeder beginnt mit " + K.zahl(K.LEBEN) + " Lebenspunkten."), sp);
  if (LV.rolle === "host") {
    const z = el("div", "zeile"), feld = el("input"), los = knopf("Duell beginnen", "kr-haupt", liveNaechste);
    feld.type = "text"; feld.readOnly = true; feld.className = "kr-linkfeld"; feld.value = link; feld.setAttribute("aria-label", "Einladungslink");
    los.disabled = !d.gast;
    z.append(feld, knopf("Link kopieren", "kr-gross", () => kopieren(link, meld)), meld);
    b.append(hinweis("Schicke deinem Gegner diesen Link. Sobald er beigetreten ist, kannst du beginnen."), z, los);
  } else b.appendChild(hinweis("Du bist dabei. Der Gastgeber beginnt das Duell."));
  b.appendChild(knopf("Abbrechen", "kr-gross", zumStart));
  p.append(el("h2", null, "Live-Duell"), b);
  $("lobby").replaceChildren(p);
}
function liveStand(d) {
  if (!d || !LV.raum) return;
  const ich = LV.rolle, er = ich === "host" ? "gast" : "host", gesehen = d[er] && d[er].seen;
  if (gesehen !== LV.gesehen) { LV.gesehen = gesehen; LV.gesehenUm = Date.now(); if (LV.stumm) { LV.stumm = false; if (!$("spiel").hidden) kopf(); } }
  if (!d.runde) { if (S.phase !== "ende") lobbyZeichnen(d); return; }
  const n = d.runde.n;
  if (n > LV.n) {                                                   // neue Runde
    LV.n = n; LV.gegnerZeit = false;
    if (LV.weiter) { clearTimeout(LV.weiter); LV.weiter = null; }
    G = {modus: "duell", startwert: LV.raum.id, zeit: d.cfg.z, gebiet: d.cfg.g, stamm: d.cfg.a, karte: d.cfg.k, runden: 0, D: d.D || W.D, live: true};
    if (n === 1) { S.erg = []; S.fenster = []; }
    S.r = n - 1; S.fenster[S.r] = {x0: d.runde.x0, y0: d.runde.y0, gr: 10};
    zeige("spiel"); groesse(); rundeBeginnen();
    return;
  }
  const t = (d.tipps && d.tipps[n]) || {};
  if (S.phase === "runde" && t[er] && !t[ich] && !LV.gegnerZeit) {    // der Gegner war schneller: noch 15 Sekunden
    LV.gegnerZeit = true;
    S.ende = Math.min(S.timer ? S.ende : Infinity, Date.now() + 15000);
    if (!S.timer) S.timer = setInterval(tick, 200);
    kopf(); aktionen();
  }
  if (t.host && t.gast && LV.aufgeloest < n) { LV.aufgeloest = n; liveAufloesen(d); }
}
function liveTipp(p) {
  S.phase = "warten";
  const tipp = {x: S.pin ? Math.round(S.pin.x * 100) / 100 : -1, y: S.pin ? Math.round(S.pin.y * 100) / 100 : -1, p};
  LV.raum.schreiben("tipps/" + LV.n + "/" + LV.rolle, tipp).catch(() => liveFehler("Die Verbindung zum Duell ist abgerissen."));
  kopf(); aktionen(); legende(); ausZeichnen(); weltZeichnen();
}
function liveAufloesen(d) {
  zeitStoppen();
  const a = [], b = [], er = LV.rolle === "host" ? "gast" : "host";
  for (let i = 1; i <= LV.n; i++) { const t = (d.tipps && d.tipps[i]) || {}; a.push(t.host ? t.host.p : 0); b.push(t.gast ? t.gast.p : 0); }
  LV.duell = K.duell(a, b);
  LV.leben = {host: LV.duell.ha, gast: LV.duell.hb};
  const t = d.tipps[LV.n], f = S.fenster[S.r], meins = t[LV.rolle], seins = t[er];
  S.pin = meins.x >= 0 ? {x: meins.x, y: meins.y} : null;
  S.gegnerPin = seins.x >= 0 ? {x: seins.x, y: seins.y} : null;
  S.erg[S.r] = {f, d: S.pin ? K.abstand(S.pin.x, S.pin.y, f) : null, p: meins.p, max: K.MAX_PUNKTE, pin: S.pin, gegner: seins.p};
  aufloesen();
  if (LV.leben.host <= 0 || LV.leben.gast <= 0) { if (LV.rolle === "host") LV.raum.ergaenzen("", {ende: true}).catch(() => {}); }
  else if (LV.rolle === "host") LV.weiter = setTimeout(() => { if (S.phase === "aufloesung") liveNaechste(); }, 12000);
}
function liveNaechste() {
  if (!LV.raum || LV.rolle !== "host") return;
  if (LV.weiter) { clearTimeout(LV.weiter); LV.weiter = null; }
  const d = LV.raum.daten, n = LV.n, f = K.rundeNr(LV.raum.id, W, {gebiet: d.cfg.g, stamm: d.cfg.a}, n);
  if (!f) return;
  LV.raum.schreiben("runde", {n: n + 1, x0: f.x0, y0: f.y0}).catch(() => liveFehler("Die Verbindung zum Duell ist abgerissen."));
}
function liveEnde() {
  if (S.phase === "ende") return;
  zeitStoppen();
  S.phase = "ende";
  const d = LV.raum ? LV.raum.daten || {} : {}, er = LV.rolle === "host" ? "gast" : "host", ich = LV.rolle === "host" ? "a" : "b";
  const du = LV.duell || K.duell([], []), sieg = du.sieger === ich, name = (d[er] && d[er].name) || "Gegner";
  const b = urkunde("Auswertung · Live-Duell", K.zahl(LV.leben[LV.rolle]), "Leben", du.sieger ? (sieg ? "Sieg" : "Niederlage") : "Unentschieden",
                    sieg ? "Du hast " + name + " nach " + du.verlauf.length + " Runden bezwungen." : du.sieger ? name + " hat dich nach " + du.verlauf.length + " Runden bezwungen." : "Niemand konnte sich durchsetzen.");
  const bild = el("div", "kr-duellbild");
  bild.append(lebenZeile("Du", LV.leben[LV.rolle]), lebenZeile(name, LV.leben[er]));
  b.append(bild, tabelle(["Runde", "", "Du", name, "Schaden"], du.verlauf.map(v => [String(v.runde), "", K.zahl(ich === "a" ? v.a : v.b), K.zahl(ich === "a" ? v.b : v.a),
           !v.an ? "keiner" : K.zahl(v.schaden) + (v.an === ich ? " an dich" : " an " + name)])));
  const kn = el("div", "kr-knoepfe");
  kn.appendChild(knopf("Zum Start", "kr-haupt", zumStart));
  b.appendChild(kn);
  liveSchliessen();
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
    S.zeit = e.zeit; S.gebiet = e.gebiet; S.karte = e.karte; if (DORFNAME[alt.dorf]) S.dorf = alt.dorf; if (STUFENNAME[alt.stufe]) S.stufe = alt.stufe; S.stamm = W.stamm.has(e.stamm) ? e.stamm : 0;
    startBauen(); ausZiehen(); weltBedienen();
    const l = K.linkLesen(location.hash);
    if (l) einladungZeigen(l);
    zeige("start"); startAktualisieren();
    window.addEventListener("resize", groesse);
    document.addEventListener("themechange", () => { ausZeichnen(); weltZeichnen(); });
    document.addEventListener("keydown", ev => {
      if (!G || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(ev.target.tagName) || (ev.key !== "Enter" && ev.key !== " ")) return;
      if (S.phase === "runde" && S.pin) { ev.preventDefault(); tippAbgeben(); }
      else if (S.phase === "aufloesung") { ev.preventDefault(); weiter(); }
    });
  })
  .catch(() => { $("lade").textContent = "Die Karte konnte nicht geladen werden. Bitte lade die Seite neu."; });
})();
