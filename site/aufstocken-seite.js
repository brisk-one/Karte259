/* Reiter „DS Ultimate Config“ (bis 14.11.2026 „Fakes aufstocken“; Dennis 13.11.2026 12:26, 1a und 2b): einen Angriffsplan aus DS-Ultimate einlesen, getrennt in
   den Off- und AG-Plan und den Fake-Plan, beide getrennt exportieren und die Fakes je Spieler aufstocken. Gerechnet wird in
   angriff-core.js (parsePlan, fakesNachImport). Lesbar im Repo, aufstocken.html lädt es erst nach dem Freischalten. */
const K = window.Angriff;
const SPEICHER = "k259-aufstocken";

/* ---------- Zustand ---------- */
const neuerSpieler = () => ({uebersicht: "", fenster: "", soll: "", rammenMax: ""});
// texte: eingefügte Pläne (Dennis 13.11.2026 15:40: mehrere); befehle: Befehlsübersichten; zeiten: angeglichene oder
// gestaffelte Ankünfte je Befehl (Schlüssel aus Herkunft, Ziel, eingelesener Ankunft und Symbol)
// begleit: aufgestockter AG-Begleitschutz je Befehl (Schlüssel wie zeiten, Wert {Einheit: Zahl}); begleitMin: Mindestwerte
let S = {texte: [""], namen: [""], befehle: "", zeiten: {}, begleit: {}, begleitMin: {sword: 60, axe: 50, light: 30}, staffel: {min: 5, max: 15}, spieler: {}, dazu: [], ank: "", ankPlan: "",
         arten: {ag: true, off: true, fake: true}, cfg: {fakes_max_je_dorf: 4, fake_extra_pop: 5, min_send_gap_s: 3}, expFmt: "dsu", seed: 1, aktiv: false};
/** Gespeicherter Stand des Angriffsplaners in diesem Browser ({v: 1, S}), sonst null. */
function planerStand() {
  try {
    const a = JSON.parse(localStorage.getItem("k259-angriff") || "null");
    return a && a.v === 1 && a.S && typeof a.S === "object" ? a.S : null;
  } catch (e) { return null; }
}
function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (d && typeof d === "object") S = Object.assign(S, d, {cfg: Object.assign({}, S.cfg, d.cfg), arten: Object.assign({}, S.arten, d.arten)});
  } catch (e) { /* Speicher gesperrt oder kaputt: Standard */ }
  if (typeof S.text === "string") { if (S.text.trim()) S.texte = [S.text]; delete S.text; }   // Stand vor mehreren Plänen
  if (!Array.isArray(S.texte) || !S.texte.length) S.texte = [""];
  if (!Array.isArray(S.namen)) S.namen = [];
  while (S.namen.length < S.texte.length) S.namen.push("");
  S.namen.length = S.texte.length;
  if (!S.zeiten || typeof S.zeiten !== "object") S.zeiten = {};
  if (!S.begleit || typeof S.begleit !== "object") S.begleit = {};
  if (!Array.isArray(S.papierkorb)) S.papierkorb = [];
  S.papierkorb = S.papierkorb.filter(e => e && Array.isArray(e.plaene) && e.plaene.every(p => p && typeof p.text === "string"));
  S.begleitMin = Object.assign({sword: 60, axe: 50, light: 30}, S.begleitMin);
  S.staffel = Object.assign({min: 5, max: 15}, S.staffel);
  // AG-Train so viele ms hinter der letzten Off (Dennis 03.12.2026 20:13: im Schnitt 100 ms; bis dahin fest 200)
  if (!(S.agHinterMs >= 0)) S.agHinterMs = 100;
  if (typeof S.befehle !== "string") S.befehle = "";            // bisheriges gemeinsames Feld (vor 14.11.2026 02:00)
  if (!S.befehleJe || typeof S.befehleJe !== "object") S.befehleJe = {};
  // weitere freie Felder, unabhängig von den Spielern im Plan (Dennis 14.11.2026 07:10, 1a)
  if (!Array.isArray(S.befehleFrei)) S.befehleFrei = [];
  S.befehleFrei = S.befehleFrei.map(t => typeof t === "string" ? t : "");
  // einmal: Fake-Einstellungen aus dem Angriffsplaner dieses Browsers übernehmen (Dennis 13.11.2026 14:36: stand auf 4 statt 3)
  if (!S.cfgAusPlaner) {
    const a = planerStand();
    if (a && a.cfg) ["fakes_max_je_dorf", "fake_extra_pop", "min_send_gap_s"].forEach(k => { if (a.cfg[k] != null && a.cfg[k] !== "" && !isNaN(+a.cfg[k])) S.cfg[k] = +a.cfg[k]; });
    S.cfgAusPlaner = true;
  }
  // einmal: Spanne „Offs vor dem AG staffeln“ aus dem Angriffsplaner
  if (!S.staffelAusPlaner) {
    const a = planerStand();
    if (a && a.cfg && a.cfg.off_staffel_max != null && !isNaN(+a.cfg.off_staffel_max)) S.staffel = {min: +a.cfg.off_staffel_min || 0, max: +a.cfg.off_staffel_max};
    S.staffelAusPlaner = true;
  }
}
/** Truppenübersichten und Abschickzeiträume aus dem Angriffsplaner dieses Browsers, je Spieler (Besitzer der meisten Dörfer
    der Übersicht laut Weltdaten). Zeiträume: die eigenen des Angreifers, wenn „je Angreifer“ an ist, sonst die gemeinsamen. */
function planerDaten() {
  const out = new Map(), a = planerStand();
  if (!a || !Array.isArray(a.atts)) return out;
  const gemeinsam = Array.isArray(a.fen) ? K.fensterAusZeilen(a.fen).fenster : [];
  a.atts.forEach(at => {
    if (!at || typeof at.text !== "string" || !at.text.trim()) return;
    const o = K.parseOverview(at.text, SPALTEN, punkteVon), n = new Map();
    o.villages.forEach(v => { const i = byXY.get(v.x * 1000 + v.y); if (i != null && V.rows[i][1] >= 0) n.set(V.rows[i][1], (n.get(V.rows[i][1]) || 0) + 1); });
    let p = -1, best = 0;
    n.forEach((c, q) => { if (c > best) { best = c; p = q; } });
    if (p < 0) return;
    const eigen = a.fenJe && Array.isArray(at.fen) ? K.fensterAusZeilen(at.fen).fenster : [];
    const f = eigen.length ? eigen : gemeinsam;
    out.set(spielerName(p), {text: at.text, fenster: f.map(([x, y]) => K.fmtZeit(x).slice(0, 16) + " bis " + K.fmtZeit(y).slice(0, 16)).join("\n")});
  });
  return out;
}
function speichern() {
  // Speicher voll: zuerst die ältesten entfernten Pläne opfern, damit der Stand selbst gespeichert bleibt
  for (;;) {
    try { localStorage.setItem(SPEICHER, JSON.stringify(S)); return; }
    catch (e) { if (S.papierkorb && S.papierkorb.length) S.papierkorb.pop(); else return; /* gesperrt: nur für diese Sitzung */ }
  }
}
const sp = name => S.spieler[name] || (S.spieler[name] = neuerSpieler());

/* ---------- Weltdaten ---------- */
let P = null, pIdx = {}, V = null, IDS = null, W = null, WELT = "de259", SPALTEN = undefined;
const byXY = new Map(), byId = new Map();
// Dorfpunkte laut Weltdaten: erkennt Zeilen der Stammes-Truppenübersicht ohne Kopfzeile (Dennis 14.11.2026)
const punkteVon = (x, y) => { const i = byXY.get(x * 1000 + y); return i != null && V ? V.rows[i][2] : null; };
const spielerName = p => p >= 0 && P && P.rows[p] ? P.rows[p][pIdx.name] : "Barbaren";
const dorf = i => { const r = V.rows[i]; return {id: IDS[i], x: Math.floor(r[0] / 1000), y: r[0] % 1000, owner: r[1], pts: r[2], name: r[4]}; };
const koord = d => d.x + "|" + d.y;

/* ---------- Plan einlesen ---------- */
let PLAN = null;           // {items, fehler, meta, je: [{n, fehler}] je eingefügtem Plan}
let BEF = null;            // gelesene Befehlsübersichten und Abgleich
let AENDERUNG = null;      // letzte Zeitänderung (Knöpfe in Abschnitt 3)
let NEU = null;            // Ergebnis von fakesNachImport
let BEGLEIT = null;        // letztes Aufstocken des Begleitschutzes (Knöpfe in Abschnitt 3)
const UEB = new Map();     // Spieler → gelesene Truppenübersicht
function uebersichtLesen(name) {
  const text = sp(name).uebersicht;
  if (!text.trim()) return null;
  const o = K.parseOverview(text, SPALTEN, punkteVon);
  o.villages.forEach(v => {
    const i = byXY.get(v.x * 1000 + v.y);
    const d = i != null && IDS ? dorf(i) : null;
    v.id = d ? d.id : null; v.pts = d ? d.pts : 0; v.owner = d ? d.owner : null;
  });
  return o;
}
function einlesen() {
  NEU = null; BEF = null;
  // alle eingefügten Pläne zusammen; Fehler mit der Nummer des Plans
  const teile = S.texte.map(t => t.trim() ? K.parsePlan(t) : null);
  // Pläne bleiben getrennt (Dennis 13.11.2026 17:20): jeder Befehl merkt sich seinen Plan; nur Angleichen, Staffeln und
  // die Fakezahl je Ziel schauen über alle Pläne
  PLAN = teile.some(Boolean) ? {items: [], fehler: [], meta: {}, je: teile.map(p => p ? {n: p.items.length, fehler: p.fehler, meta: p.meta || {}} : null)} : null;
  teile.forEach((p, i) => {
    if (!p) return;
    p.items.forEach(it => { it.plan = i; PLAN.items.push(it); });
    p.fehler.forEach(f => PLAN.fehler.push((teile.filter(Boolean).length > 1 ? "Plan " + (i + 1) + ": " : "") + f));
    if (!PLAN.meta.world && p.meta && p.meta.world) PLAN.meta = p.meta;
  });
  if (!PLAN || !IDS) return;
  // Spieler des Plans ohne eigene Übersicht: Übersicht und Abschickzeiträume aus dem Angriffsplaner dieses Browsers
  // (Dennis 13.11.2026 14:36: Aufstocken ohne Übersicht brachte nichts, ohne Hinweis)
  const namen = new Set(S.dazu);
  PLAN.items.forEach(it => { const a = byId.get(it.source); if (a != null && V.rows[a][1] >= 0) namen.add(spielerName(V.rows[a][1])); });
  const pl = planerDaten();
  let neuGeholt = false;
  namen.forEach(n => {
    const d = pl.get(n);
    if (!d) return;
    const s = sp(n);
    if (!s.uebersicht.trim()) { s.uebersicht = d.text; s.ausPlaner = true; neuGeholt = true; }
    if (!s.fenster.trim() && d.fenster) { s.fenster = d.fenster; s.fensterAusPlaner = true; neuGeholt = true; }
  });
  if (neuGeholt) speichern();
  // Truppenübersichten: Befehle aus Dörfern einer Übersicht gehören diesem Spieler, auch wenn das Dorf laut Weltdaten
  // inzwischen jemand anderem gehört; sonst zählt der Besitzer laut Weltdaten
  UEB.clear();
  const ovVon = new Map();
  Object.keys(S.spieler).forEach(n => {
    const o = uebersichtLesen(n);
    if (!o) return;
    UEB.set(n, o);
    o.villages.forEach(v => { if (v.id != null && !ovVon.has(v.id)) ovVon.set(v.id, n); });
  });
  PLAN.items.forEach(it => {
    const a = byId.get(it.source), b = byId.get(it.destination);
    it.v = a != null ? dorf(a) : null; it.t = b != null ? dorf(b) : null;
    it.spieler = ovVon.get(it.source) || (it.v ? spielerName(it.v.owner) : "Dorf " + it.source);
    it.art = K.importArt(it);
    it.sendMs = it.v && it.t ? it.arrivalMs - K.travelS(W, it.slow || "ram", K.dist(it.v, it.t)) * 1000 : null;
    // angeglichene oder gestaffelte Ankunft (Abschnitt 3) wieder anwenden
    it.arrivalOrig = it.arrivalMs;
    it.key = it.source + ">" + it.destination + "@" + it.arrivalMs + "#" + it.type;
    const z = S.zeiten[it.key];
    if (z != null && it.sendMs != null) { it.sendMs += z - it.arrivalMs; it.arrivalMs = z; }
  });
  // Befehlsübersichten: was schon unterwegs ist (fest, mit echter Ankunft)
  // je Spieler ein Feld (Dennis 14.11.2026 01:59); jedes Feld für sich gelesen (eigene Zeile „Serverzeit“), abgeglichen
  // gemeinsam (eine Herkunft gehört ohnehin zu einem Spieler). Das bisherige gemeinsame Feld zählt mit, solange es gefüllt ist.
  const felder = befehlsFelder().filter(f => f.text.trim());
  if (felder.length) {
    const alle = [], fehler = [], je = new Map();
    felder.forEach(f => {
      const b = K.parseBefehle(f.text, Date.now(), SPALTEN);
      b.befehle.forEach(x => alle.push(x));
      b.fehler.forEach(e => fehler.push((f.name ? feldName(f) + ": " : "") + e));
      // Befehle aus Dörfern eines anderen Spielers: wohl ins falsche Feld eingefügt (nicht bei freien Feldern)
      const eigene = new Set(PLAN.items.filter(it => it.spieler === f.name && it.v).map(it => koord(it.v)));
      const fremd = f.name && f.frei == null ? b.befehle.filter(x => {
        if (eigene.has(koord(x.von))) return false;
        const i = byXY.get(x.von.x * 1000 + x.von.y);
        return i != null && spielerName(V.rows[i][1]) !== f.name;
      }).length : 0;
      // freie Felder: Spieler an den Herkunftsdörfern erkennen (der häufigste Besitzer)
      const besitzer = new Map();
      b.befehle.forEach(x => { const i = byXY.get(x.von.x * 1000 + x.von.y); if (i != null) { const n = spielerName(V.rows[i][1]); besitzer.set(n, (besitzer.get(n) || 0) + 1); } });
      const erkannt = [...besitzer.entries()].sort((a, c) => c[1] - a[1]).map(x => x[0]);
      je.set(f.name, {befehle: b.befehle, fehler: b.fehler, fremd, erkannt, serverzeit: f.text.includes("Serverzeit"), serverMs: b.serverMs || Date.now()});
    });
    BEF = Object.assign({befehle: alle, fehler, je}, K.befehleAbgleichen(PLAN.items, alle));
    // Spieler mit eingefügter Befehlsübersicht (Name des Felds und Besitzer der Herkunftsdörfer): ihre Offs aus dem Plan, die
    // dort nicht stehen, sind noch nicht abgeschickt (Dennis 14.11.2026 03:25, K.agsAngleichen)
    BEF.mitUebersicht = new Set();
    // Stand der Übersicht je Spieler (Zeile „Serverzeit“, sonst Einfügezeit): Offs mit späterer Abschickzeit sind noch nicht
    // abgeschickt und fehlen nicht (Dennis 04.12.2026 02:13); bei mehreren Feldern zählt das jüngste
    BEF.standJe = new Map();
    const standSetzen = (n, ms) => { if (!BEF.standJe.has(n) || BEF.standJe.get(n) < ms) BEF.standJe.set(n, ms); };
    je.forEach((j, name) => {
      if (!j.befehle.length) return;
      if (name && !name.startsWith("frei:")) { BEF.mitUebersicht.add(name); standSetzen(name, j.serverMs); }
      j.befehle.forEach(x => { const i = byXY.get(x.von.x * 1000 + x.von.y); if (i != null && V.rows[i][1] >= 0) { const n = spielerName(V.rows[i][1]); BEF.mitUebersicht.add(n); standSetzen(n, j.serverMs); } });
    });
    const ohne = new Set(BEF.ohnePlan);
    // warum nicht zugeordnet (Dennis 14.11.2026 02:27): Herkunft nicht im Plan, Herkunft da, aber Ziel nicht, oder Paar da,
    // aber Art (AG oder Off) passt nicht oder der Plan-Befehl ist schon vergeben
    const herk = new Set(PLAN.items.filter(it => it.v).map(it => koord(it.v)));
    const paare = new Set(PLAN.items.filter(it => it.v && it.t).map(it => koord(it.v) + ">" + koord(it.t)));
    je.forEach(j => {
      const o = j.befehle.filter(x => ohne.has(x));
      j.ohnePlan = o.length; j.zugeordnet = j.befehle.length - o.length;
      j.grund = {herkunft: 0, ziel: 0, art: 0};
      o.forEach(x => { const h = koord(x.von); if (!herk.has(h)) j.grund.herkunft++; else if (!paare.has(h + ">" + koord(x.nach))) j.grund.ziel++; else j.grund.art++; });
      j.beispiel = o.find(x => !herk.has(koord(x.von))) || o[0] || null;
    });
  }
  // aufgestockter AG-Begleitschutz (Abschnitt 3) wieder anwenden, nicht auf schon abgeschickte Befehle
  PLAN.items.forEach(it => {
    const z = S.begleit[it.key];
    if (!z || it.gesendet != null) return;
    it.begleitAlt = {}; it.begleit = {};
    Object.keys(z).forEach(u => { if (u in it.units) { it.begleitAlt[u] = it.units[u]; it.units[u] = z[u]; it.begleit[u] = z[u]; } });
  });
  // Ankunft der neuen Fakes: Standard der Zeitraum des Plans; neuer Plan, neuer Standard
  const arr = PLAN.items.map(it => it.arrivalOrig);
  if (arr.length) {
    const sig = Math.min(...arr) + ":" + Math.max(...arr);
    if (S.ankPlan !== sig || !S.ank.trim()) { S.ankPlan = sig; S.ank = K.fmtZeit(Math.min(...arr)) + " bis " + K.fmtZeit(Math.max(...arr)); }
  }
}
/** Spieler des Plans, die mit den meisten Befehlen zuerst, dahinter von Hand dazugenommene. */
function spielerListe() {
  const n = new Map();
  (PLAN ? PLAN.items : []).forEach(it => n.set(it.spieler, (n.get(it.spieler) || 0) + 1));
  const liste = [...n.keys()].sort((a, b) => n.get(b) - n.get(a));
  S.dazu.forEach(x => { if (!liste.includes(x)) liste.push(x); });
  return liste;
}

/* ---------- Aufstocken ---------- */
function aufstocken() {
  if (!PLAN) return;
  const ank = K.parseAnkunft(S.ank);
  const spieler = spielerListe().map(name => {
    const s = sp(name), o = UEB.get(name);
    return {key: name, name, soll: parseInt(s.soll, 10) || 0, rammenMax: s.rammenMax === "" ? null : Math.max(0, parseInt(s.rammenMax, 10) || 0),
            fenster: K.parseFenster(s.fenster).fenster, villages: o ? o.villages : []};
  });
  // laufende Angriffe aus den Befehlsübersichten, die in keinem Plan stehen: zählen auf ihrem Ziel mit (Dennis 13.11.2026
  // 17:20: ein Dorf, auf das schon 5 Fakes laufen, nicht weiter auffüllen) und sperren das Paar Herkunft und Ziel
  const id = k => { const i = byXY.get(k.x * 1000 + k.y); return i != null && IDS ? IDS[i] : null; };
  const laufend = BEF ? BEF.ohnePlan.map(b => ({source: id(b.von), destination: id(b.nach)})).filter(b => b.source != null && b.destination != null) : [];
  NEU = ank.fehler ? {fehler: ank.fehler} : K.fakesNachImport({world: W, cfg: S.cfg, now: Date.now(), seed: S.seed, ankunft: ank,
    zielArten: S.arten, items: PLAN.items, spieler, laufend});
  // neue Fakes gehören in den Plan, in dem der Spieler die meisten Befehle hat; ohne Befehle: eigene Gruppe (-1)
  if (NEU.neu) NEU.neu.forEach(f => { f.plan = hauptPlan(f.spieler); f.art = "fake"; });
}
function hauptPlan(name) {
  const n = new Map();
  PLAN.items.forEach(it => { if (it.spieler === name) n.set(it.plan, (n.get(it.plan) || 0) + 1); });
  let best = -1, c = 0;
  n.forEach((v, k) => { if (v > c) { c = v; best = k; } });
  return best;
}
/** Überschrift eines Plans: Nummer, Name (Feld oder Titel aus DS-Ultimate) und seine Spieler. */
function planLabel(i) {
  if (i < 0) return "Neue Fakes von Spielern ohne Befehle in den Plänen";
  const meta = PLAN.je[i] && PLAN.je[i].meta || {}, name = S.namen[i] || meta.title || "";
  const sp = [...new Set(PLAN.items.filter(x => x.plan === i).map(x => x.spieler))];
  return "Plan " + (i + 1) + (name ? ": " + name : "") + (sp.length ? " (" + (sp.length > 3 ? sp.slice(0, 3).join(", ") + " …" : sp.join(", ")) + ")" : "");
}
const planMeta = i => i >= 0 && PLAN.je[i] ? PLAN.je[i].meta : {};
const dateiPlan = i => (i < 0 ? "neue_spieler" : "plan" + (i + 1) + (S.namen[i] ? "_" + dateiTeil(S.namen[i]) : ""));

/* ---------- Anzeige ---------- */
const KURZ = {spear: "Speer", sword: "Schwert", axe: "Axt", archer: "Bogen", spy: "Späher", light: "LKav", marcher: "BB", heavy: "SKav",
              ram: "Ramme", catapult: "Kata", knight: "Pala", snob: "AG"};
const ART = {off: "Off", ag: "AG", fake: "Fake"};
// Einheiten als Text (Standard-Off „all“, Dennis 14.11.2026) als „alle Axt“
const einheitenText = (u, text) => K.UNITS.filter(x => u[x] > 0 || (text && text[x]))
  .map(x => (text && text[x] ? (text[x] === K.VORLAGE_ALLE ? "alle" : text[x]) : nf.format(u[x])) + " " + KURZ[x]).join(", ") || "–";
const zeitKurz = (ms, mitMs) => { const t = K.fmtZeit(ms, mitMs); return t.slice(0, 6) + t.slice(10); };
const dauer = ms => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h + ":" + String(m).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
/** Ankunft eines Befehls; eingelesene, noch nicht abgeschickte Befehle als Feld zum Ändern von Hand (Dennis 14.11.2026
    01:08). Die neue Zeit landet wie Angleichen und Staffeln in S.zeiten, die Laufzeit bleibt, die Abschickzeit rückt mit. */
function ankunftZelle(it) {
  if (it.gesendet != null || it.neu || it.key == null) return el("span", null, zeitKurz(it.gesendet != null ? it.gesendet : it.arrivalMs, true));
  const z = el("span", "au-ank");
  const inp = eingabe("zt", zeitKurz(it.arrivalMs, true), v => {
    const r = K.ankunftEingabe(v, it.arrivalMs);
    if (r.fehler) { inp.classList.add("falsch"); inp.title = r.fehler; return; }
    ankunftVonHand(it, r.ms);
  }, {"data-k": "ank:" + it.key, title: "Ankunft ändern, etwa 17.11. 01:00:09:000 (Tag, Uhrzeit, Millisekunden); Enter oder Feld verlassen übernimmt",
      "aria-label": "Ankunft " + (it.v ? koord(it.v) : it.source) + " nach " + (it.t ? koord(it.t) : it.destination)});
  inp.spellcheck = false;
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { inp.value = zeitKurz(it.arrivalMs, true); inp.classList.remove("falsch"); inp.blur(); } });
  z.append(inp);
  const jetzt = Date.now();
  if (it.sendMs != null && it.sendMs < jetzt) z.append(el("span", "au-alt warn", "Abschickzeit vorbei"));
  else if (W && K.istNacht(W, it.arrivalMs)) z.append(el("span", "au-alt warn", "im Nachtbonus"));
  return z;
}
function ankunftVonHand(it, ms) {
  if (ms === it.arrivalMs) { spaeter(zeigen); return; }
  const alt = it.arrivalMs;
  if (it.sendMs != null) it.sendMs += ms - it.arrivalMs;
  it.arrivalMs = ms;
  if (it.arrivalMs === it.arrivalOrig) delete S.zeiten[it.key]; else S.zeiten[it.key] = it.arrivalMs;
  AENDERUNG = {art: "hand", geaendert: [{it, alt}], zeit: Date.now()};
  speichern();
  if (S.aktiv) aufstocken();
  spaeter(zeigen);
}
/** Truppen eines Befehls; aufgestockter Begleitschutz mit der eingelesenen Zahl darunter. */
function truppenZelle(it) {
  const z = el("span", "ap-units", einheitenText(it.units, it.text));
  if (it.begleit) z.append(el("span", "au-alt", "Begleitschutz aufgestockt, eingelesen " +
    Object.keys(it.begleit).map(u => nf.format(it.begleitAlt[u] || 0) + " " + KURZ[u]).join(", ")));
  return z;
}
function befehlsTabelle(items) {
  const cols = [["#", "num"], ["Spieler", null, "text"], ["Herkunft", null, "text"], ["Ziel", null, "text"], ["Zielspieler", null, "text"],
                ["Art", null, "text"], ["Truppen"], ["Abschick", "num", true], ["Ankunft", "num", true], ["Laufzeit", "num", true]];
  const rows = items.map(it => {
    const art = el("span", "ap-kind k-" + it.art, ART[it.art]);
    if (it.neu) art.append(el("span", "au-neu", "neu"));
    if (it.gesendet != null) art.append(el("span", "au-weg", "unterwegs"));
    else if ((it.arrivalOrig != null && it.arrivalMs !== it.arrivalOrig) || it.begleit) art.append(el("span", "au-geaendert", "geändert"));
    const ank = ankunftZelle(it);
    if (it.gesendet != null && Math.abs(it.gesendet - it.arrivalMs) >= 1000) ank.append(el("span", "au-alt", "geplant " + zeitKurz(it.arrivalMs, true)));
    else if (it.gesendet == null && it.arrivalOrig != null && it.arrivalMs !== it.arrivalOrig) ank.append(el("span", "au-alt", "eingelesen " + zeitKurz(it.arrivalOrig, true)));
    return [["", "num"], [it.spieler], [it.v ? it.v.name + " (" + koord(it.v) + ")" : "Dorf-ID " + it.source + " (unbekannt)", null, it.v ? koord(it.v) : ""],
            [it.t ? koord(it.t) : "Dorf-ID " + it.destination + " (unbekannt)"], [it.t ? spielerName(it.t.owner) : "–"],
            [art, null, ART[it.art] + (it.neu ? " neu" : "") + (it.gesendet != null ? " unterwegs" : "")], [truppenZelle(it)],
            [it.sendMs != null ? zeitKurz(it.sendMs) : "–", "num", it.sendMs], [ank, "num", it.gesendet != null ? it.gesendet : it.arrivalMs],
            [it.sendMs != null ? dauer(it.arrivalMs - it.sendMs) : "–", "num", it.sendMs != null ? it.arrivalMs - it.sendMs : null]];
  });
  const t = table(cols, rows, {counter: 0, sort: 7, dir: "asc"});
  [...t.tBodies[0].rows].forEach((tr, i) => {
    const it = items[i];
    if (it && it.neu) tr.classList.add("neu");
    else if (it && it.gesendet == null && ((it.arrivalOrig != null && it.arrivalMs !== it.arrivalOrig) || it.begleit)) tr.classList.add("geaendert");
  });
  const box = el("div", "ap-scroll"); box.append(t);
  return box;
}
async function kopieren(text, btn, n) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
    ta.remove();
  }
  const m = el("span", "ap-done", ok ? " kopiert (" + n + " Befehle)" : " Kopieren nicht möglich");
  btn.after(m);
  setTimeout(() => m.remove(), 2500);
}
function herunterladen(text, name, typ) {
  const url = URL.createObjectURL(new Blob([text], {type: typ}));
  const a = el("a"); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const HINW = {dsu: "In DS-Ultimate einen Angriffsplan für Welt 259 öffnen (für den getrennten Fake-Plan am besten einen neuen), „Import DS-Ultimate“, einfügen. Große Pläne teilt DS-Ultimate selbst in Blöcke zu 200 Befehlen.",
              wb: "In DS Workbench im Angriffsplaner die Tabelle des Plans öffnen, Rechtsklick „Aus Zwischenablage einfügen“ (Strg+V). DS-Ultimate liest dasselbe als WB-Import."};
/** Exportzeilen: je Auswahl ein Knopf zum Kopieren und einer für die Datei; bei mehreren Spielern auch je Spieler. */
/** Exportformat (DS-Ultimate oder DS Workbench), einmal je Abschnitt; gilt für alle Exportknöpfe. */
function formatZeile(name) {
  const box = el("div", "au-teil"), wahl = el("div", "ap-row");
  wahl.append(el("span", "ap-note", "Exportformat:"));
  [["dsu", "DS-Ultimate"], ["wb", "DS Workbench"]].forEach(([w, t]) => {
    const l = el("label"), r0 = document.createElement("input");
    r0.type = "radio"; r0.name = "fmt-" + name; r0.value = w; r0.checked = (S.expFmt === "wb" ? "wb" : "dsu") === w;
    r0.addEventListener("change", () => { S.expFmt = w; speichern(); zeigen(); });
    l.append(r0, document.createTextNode(" " + t));
    wahl.append(l);
  });
  box.append(wahl, el("p", "ap-note", HINW[S.expFmt === "wb" ? "wb" : "dsu"]));
  return box;
}
/** Exportknöpfe: je Zeile ein Knopf zum Kopieren und einer für die Datei. meta: Kopf des eingelesenen Plans. */
function exportBox(auswahl, meta) {
  const box = el("div", "au-teil");
  const text = its => S.expFmt === "wb" ? K.importWB(its) : JSON.stringify(K.importDSU(its, Object.assign({world: WELT, twWorld: WELT}, meta || {})));
  auswahl.forEach(([wer, knoepfe]) => {
    const z = el("div", "ap-exp");
    z.append(el("span", "wer", wer));
    knoepfe.forEach(([t, its, name]) => {
      const b = el("button", "tw", t + " (" + its.length + ")");
      b.type = "button"; b.disabled = !its.length;
      b.addEventListener("click", () => kopieren(text(its), b, its.length));
      const d = el("button", "tw", "Datei"); d.type = "button"; d.disabled = !its.length; d.title = "als Datei herunterladen";
      d.addEventListener("click", () => herunterladen(text(its), name + (S.expFmt === "wb" ? ".txt" : ".json"), S.expFmt === "wb" ? "text/plain" : "application/json"));
      z.append(b, d);
    });
    box.append(z);
  });
  return box;
}
/** Export mit Auswahl (Dennis 07.12.2026 11:59): alle Offs, AGs und Fakes; noch nicht abgeschickte Offs, AGs und Fakes;
    noch nicht abgeschickte Offs und AGs. „Noch nicht abgeschickt“: nicht unterwegs und Abschickzeit nicht vorbei. Darunter je
    Zeile (ganzer Plan, je Spieler) „Kopieren“ und „Datei“. auswahl: [[wer, {alle, offen_fakes, offen}, dateiname]]. */
const EXPORT_WAHL = [["offen_fakes", "noch nicht abgeschickte Offs, AGs und Fakes"], ["offen", "noch nicht abgeschickte Offs und AGs"], ["alle", "alle Offs, AGs und Fakes"]];
function exportWahlBox(auswahl, meta, k) {
  const box = el("div", "au-teil");
  if (!EXPORT_WAHL.some(([w]) => w === S.expWahl)) S.expWahl = "offen_fakes";
  const text = its => S.expFmt === "wb" ? K.importWB(its) : JSON.stringify(K.importDSU(its, Object.assign({world: WELT, twWorld: WELT}, meta || {})));
  const wahl = el("div", "au-expwahl");
  EXPORT_WAHL.forEach(([w, lab]) => {
    const l = el("label"), r = el("input");
    r.type = "radio"; r.name = "expwahl-" + k; r.value = w; r.checked = S.expWahl === w; r.setAttribute("data-k", "expwahl:" + k + ":" + w);
    r.addEventListener("change", () => { S.expWahl = w; speichern(); spaeter(zeigenKern); });
    l.append(r, document.createTextNode(" " + lab + " (" + auswahl[0][1][w].length + ")"));
    wahl.append(l);
  });
  box.append(wahl);
  auswahl.forEach(([wer, mengen, name]) => {
    const its = mengen[S.expWahl], z = el("div", "ap-exp");
    z.append(el("span", "wer", wer + (auswahl.length > 1 ? " (" + its.length + ")" : "")));
    const b = el("button", "tw", "Kopieren"); b.type = "button"; b.disabled = !its.length;
    b.addEventListener("click", () => kopieren(text(its), b, its.length));
    const d = el("button", "tw", "Datei"); d.type = "button"; d.disabled = !its.length; d.title = "als Datei herunterladen";
    d.addEventListener("click", () => herunterladen(text(its), name + "_" + S.expWahl + (S.expFmt === "wb" ? ".txt" : ".json"), S.expFmt === "wb" ? "text/plain" : "application/json"));
    z.append(b, d);
    box.append(z);
  });
  return box;
}
const dateiTeil = s => s.replace(/[^A-Za-z0-9äöüÄÖÜß_-]+/g, "_");
/** Abschicksitzungen eines Spielers aus allen seinen Befehlen (alte und neue), mit Zahlen je Art. */
function sitzungen(its) {
  const s = its.filter(it => it.sendMs != null).slice().sort((a, b) => a.sendMs - b.sendMs);
  const out = [];
  s.forEach(it => {
    const l = out[out.length - 1];
    if (!l || it.sendMs - l.bis > K.SITZUNG_PAUSE_MS) out.push({von: it.sendMs, bis: it.sendMs, off: 0, ag: 0, fake: 0, neu: 0});
    const z = out[out.length - 1];
    z.bis = it.sendMs; z[it.art]++; if (it.neu) z.neu++;
  });
  return out;
}
const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
/** Auffälligkeiten im eingelesenen Plan, als Liste (leer: nichts auffällig). */
function pruefListe(its, mitFakes) {
  const p = K.planPruefen(its, S.cfg.fakes_max_je_dorf), ul = el("ul", "ap-list");
  const ort = id => { const i = byId.get(id); return i != null ? koord(dorf(i)) : "Dorf-ID " + id; };
  if (p.doppelt) ul.append(el("li", "warn", plural(p.doppelt, "Befehl steht", "Befehle stehen") + " doppelt im Plan (gleiche Herkunft, gleiches Ziel, gleiche Ankunft): wohl zweimal importiert."));
  if (mitFakes && p.zielDoppelt) ul.append(el("li", "warn", plural(p.zielDoppelt, "Dorf schickt", "Dörfer schicken") + " mehr als einen Fake auf dasselbe Ziel."));
  if (mitFakes && p.ueber.length) ul.append(el("li", "warn", plural(p.ueber.length, "Dorf schickt", "Dörfer schicken") + " mehr als " + S.cfg.fakes_max_je_dorf + " Fakes („Fakes aus einem Dorf höchstens“): " +
    p.ueber.slice(0, 12).map(x => ort(x.source) + " (" + x.n + ")").join(", ") + (p.ueber.length > 12 ? " …" : "")));
  return ul.childElementCount ? ul : null;
}

/** Felder der Befehlsübersicht: je Spieler der Pläne eins, weitere freie Felder (Name „frei:N“, Dennis 14.11.2026 07:10)
    und das bisherige gemeinsame Feld (Name ""), solange es Text hat. */
function befehlsFelder() {
  const out = PLAN ? spielerListe().map(name => ({name, text: S.befehleJe[name] || ""})) : [];
  if (PLAN) S.befehleFrei.forEach((text, i) => out.push({name: "frei:" + i, frei: i, text}));
  if (S.befehle.trim()) out.push({name: "", text: S.befehle});
  return out;
}
const feldName = f => f.frei != null ? "Weitere Übersicht " + (f.frei + 1) : f.name || "Bisheriges Feld (alle Spieler zusammen)";
const feldText = name => name.startsWith("frei:") ? S.befehleFrei[+name.slice(5)] || "" : name ? S.befehleJe[name] || "" : S.befehle;
let befehlsSig = null;
/** Eingabefelder der Befehlsübersicht; neu gebaut nur, wenn sich die Spieler ändern, sonst bleibt der Fokus. */
function befehleFelderBauen() {
  const felder = befehlsFelder(), sig = felder.map(f => f.name).join("\n");
  if (sig === befehlsSig) return;
  befehlsSig = sig;
  const box = $("befehle");
  if (!PLAN && !felder.length) { box.replaceChildren(el("p", "empty", "Erst einen Plan einlesen (Abschnitt 1), dann gibt es hier je Spieler ein Feld und Platz für weitere Übersichten.")); return; }
  const teile = felder.map(f => {
    const d = el("div", "au-plan au-bef"), kopf = el("div", "kopf");
    kopf.append(el("strong", null, feldName(f)), el("span", "bef-note ap-note", ""));
    if (!f.name) kopf.append(el("span", "ap-note", "Bitte auf die Felder der Spieler verteilen und hier leeren."));
    if (f.frei != null) {
      const x = el("button", "tw", "entfernen"); x.type = "button";
      x.addEventListener("click", () => { S.befehleFrei.splice(f.frei, 1); befehleNeu(); });
      kopf.append(x);
    }
    const ta = el("textarea", "ap-ta klein"); ta.spellcheck = false; ta.value = f.text; ta.dataset.k = "bef:" + f.name;
    ta.placeholder = f.frei != null ? "Befehlsübersicht eines weiteren Spielers oder Accounts: Übersichten › Befehle, Strg+A, kopieren, hier einfügen"
      : f.name ? "Befehlsübersicht von " + f.name + ": Übersichten › Befehle, Strg+A, kopieren, hier einfügen" : "";
    ta.setAttribute("aria-label", "Befehlsübersicht " + (f.name ? feldName(f) : "alle Spieler"));
    const neu = () => {
      const alt = feldText(f.name);
      if (ta.value === alt) return;
      if (f.frei != null) S.befehleFrei[f.frei] = ta.value;
      else if (f.name) { if (ta.value.trim()) S.befehleJe[f.name] = ta.value; else delete S.befehleJe[f.name]; } else S.befehle = ta.value;
      befehleNeu();
    };
    ta.addEventListener("change", neu);
    ta.addEventListener("paste", () => setTimeout(neu, 0));
    d.append(kopf, ta);
    d.dataset.name = f.name;
    return d;
  });
  if (PLAN) {
    const b = el("button", "tw", "+ weiteres Feld"); b.type = "button"; b.id = "bef-plus";
    b.title = "Für die Befehlsübersicht eines Spielers oder Accounts, der nicht im Plan steht; der Spieler wird an den Herkunftsdörfern erkannt";
    b.addEventListener("click", () => {
      S.befehleFrei.push(""); speichern(); befehleFelderBauen(); befehleNotizen();
      const t = $("befehle").querySelector('textarea[data-k="bef:frei:' + (S.befehleFrei.length - 1) + '"]');
      if (t) t.focus();
    });
    const z = el("div", "ap-row"); z.append(b, el("span", "ap-note", "für die Übersicht eines Mitspielers oder eines weiteren Accounts, der nicht im Plan steht"));
    teile.push(z);
  }
  box.replaceChildren(...teile);
}
/** Meldung je Feld: gelesen, im Plan gefunden, ohne passenden Befehl, aus fremden Dörfern. */
function befehleNotizen() {
  [...$("befehle").querySelectorAll(".au-bef")].forEach(d => {
    // fester Klassenname: ap-note und ap-warn wechseln je nach Meldung
    const n = d.querySelector(".kopf .bef-note"), name = d.dataset.name, text = feldText(name);
    const j = BEF && BEF.je ? BEF.je.get(name) : null;
    if (!n) return;
    if (!text.trim()) { n.textContent = ""; n.className = "bef-note ap-note"; return; }
    if (!j) { n.textContent = "Noch kein Plan eingelesen."; n.className = "bef-note ap-note"; return; }
    const g = j.grund || {}, gr = [[g.herkunft, "Herkunft nicht im Plan"], [g.ziel, "Herkunft im Plan, aber anderes Ziel"], [g.art, "AG oder Off passt nicht oder schon vergeben"]].filter(x => x[0]);
    n.className = "bef-note " + (j.fehler.length || j.fremd || (j.befehle.length && !j.zugeordnet) ? "ap-warn" : "ap-note");
    n.textContent = (name.startsWith("frei:") && j.erkannt.length ? "Dörfer von " + j.erkannt.slice(0, 2).join(" und ") + (j.erkannt.length > 2 ? " u. a." : "") + ": " : "") +
      plural(j.befehle.length, "Angriff", "Angriffe") + " gelesen, " + j.zugeordnet + " im Plan gefunden" +
      (j.ohnePlan ? ", " + j.ohnePlan + " ohne passenden Befehl im Plan (" + gr.map(x => x[0] + " " + x[1]).join(", ") + ")" +
        (j.beispiel ? ", etwa " + koord(j.beispiel.von) + " → " + koord(j.beispiel.nach) + " (Zeile " + j.beispiel.zeile + ")" : "") : "") +
      (j.fremd ? "; " + plural(j.fremd, "Angriff", "Angriffe") + " aus Dörfern eines anderen Spielers, falsches Feld?" : "") +
      (j.fehler.length ? "; " + plural(j.fehler.length, "Zeile", "Zeilen") + " nicht gelesen (" + j.fehler[0] + (j.fehler.length > 1 ? " …" : "") + ")" : "") +
      (j.befehle.length && !j.serverzeit ? ". Ohne Zeile „Serverzeit“ gelten „heute“ und „morgen“ ab dem heutigen Tag." : "");
  });
}
/* Entfernte Pläne wiederherstellen (Dennis 16.11.2026 21:54): „entfernen“ und „Alle leeren“ legen die Pläne mit Namen,
   Platz und den dabei verworfenen Zeitänderungen und dem Begleitschutz in den Papierkorb (höchstens 5, mit dem Stand
   gespeichert). „Wiederherstellen“ setzt sie an ihren Platz zurück; neuere Änderungen gehen vor. */
const PAPIERKORB_MAX = 5;
// Befehlsübersichten gehören zum Plan, mit dem sie eingelesen wurden (Dennis 07.12.2026 11:14 und 12:10)
const befehleStand = () => ({gemeinsam: S.befehle, je: Object.assign({}, S.befehleJe), frei: S.befehleFrei.slice()});
const befehleDa = () => !!(S.befehle.trim() || Object.values(S.befehleJe).some(t => (t || "").trim()) || S.befehleFrei.some(t => t.trim()));
function befehleLeeren() { S.befehle = ""; S.befehleJe = {}; S.befehleFrei = []; befehlsSig = null; }
/** Wird der letzte Plan geleert oder durch einen anderen ersetzt (Feld leeren, neu einfügen, entfernen), kommen die
 *  Befehlsübersichten mit dem alten Plan in den Papierkorb; „Wiederherstellen“ bringt beide zurück. Bei mehreren Plänen
 *  bleiben sie, solange ein anderer Plan steht. Ergebnis: true, wenn geleert. */
function befehleMitPlanWeg(i) {
  const alt = S.texte[i] || "";
  if (!alt.trim() || !befehleDa() || S.texte.some((x, j) => j !== i && x.trim())) return false;
  inPapierkorb([{text: alt, name: S.namen[i] || "", pos: i}], befehleStand());
  befehleLeeren();
  return true;
}
function inPapierkorb(plaene, befehle) {
  const echte = plaene.filter(p => p.text.trim());
  if (!echte.length) return;
  S.papierkorb.unshift(Object.assign({plaene: echte, zeiten: S.zeiten, begleit: S.begleit, t: Date.now()}, befehle ? {befehle} : {}));
  if (S.papierkorb.length > PAPIERKORB_MAX) S.papierkorb.length = PAPIERKORB_MAX;
}
function wiederherstellen(k) {
  const e = S.papierkorb.splice(k, 1)[0];
  if (!e) return;
  if (S.texte.length === 1 && !S.texte[0].trim() && !S.namen[0]) { S.texte = []; S.namen = []; }   // leeres Feld ersetzen
  e.plaene.slice().sort((a, b) => a.pos - b.pos).forEach(p => {
    const pos = Math.max(0, Math.min(p.pos, S.texte.length));
    S.texte.splice(pos, 0, p.text); S.namen.splice(pos, 0, p.name || "");
  });
  S.zeiten = Object.assign({}, e.zeiten || {}, S.zeiten);
  S.begleit = Object.assign({}, e.begleit || {}, S.begleit);
  // Befehlsübersichten von „Alle leeren“ (07.12.2026) zurück, wo das Feld jetzt leer ist
  if (e.befehle) {
    if (!S.befehle.trim()) S.befehle = e.befehle.gemeinsam || "";
    Object.entries(e.befehle.je || {}).forEach(([n, t]) => { if (!(S.befehleJe[n] || "").trim()) S.befehleJe[n] = t; });
    if (!S.befehleFrei.some(t => t.trim())) S.befehleFrei = (e.befehle.frei || []).slice();
    befehlsSig = null;
  }
  planGeaendert(); planFelder();
}
const befehlZahl = t => { try { return K.parsePlan(t).items.length; } catch (e) { return 0; } };
// eingeklappt (Dennis 07.12.2026 11:57: übersichtlicher), bleibt beim Neuaufbau offen, wenn er geöffnet wurde
let KORB_OFFEN = false;
function papierkorbZeile() {
  if (!S.papierkorb.length) return null;
  const aussen = el("details", "au-korb-d");
  aussen.open = KORB_OFFEN;
  aussen.addEventListener("toggle", () => { KORB_OFFEN = aussen.open; });
  aussen.append(el("summary", null, "Entfernte Pläne wiederherstellen (" + S.papierkorb.length + ")"));
  const korb = el("div", "au-korb");
  aussen.append(korb);
  S.papierkorb.forEach((e, k) => {
    const z = el("span", "au-korb-z"), p0 = e.plaene[0];
    const n = e.plaene.reduce((s0, p) => s0 + befehlZahl(p.text), 0);
    const titel = e.plaene.length === 1 ? "Plan " + (p0.pos + 1) + (p0.name ? " „" + p0.name + "“" : "") : e.plaene.length + " Pläne (Alle leeren)";
    const um = new Date(e.t).toLocaleTimeString("de-DE", {hour: "2-digit", minute: "2-digit"});
    z.append(el("span", null, titel + " · " + plural(n, "Befehl", "Befehle") + " · " + um + " Uhr"));
    const w = el("button", "tw", "Wiederherstellen"); w.type = "button";
    w.title = "Wieder an seinen Platz, mit den beim Entfernen verworfenen Zeitänderungen und dem Begleitschutz";
    w.addEventListener("click", () => wiederherstellen(k));
    const x = el("button", "tw", "×"); x.type = "button"; x.title = "Endgültig verwerfen"; x.setAttribute("aria-label", titel + " endgültig verwerfen");
    x.addEventListener("click", () => { S.papierkorb.splice(k, 1); speichern(); planFelder(); });
    z.append(w, x);
    korb.append(z);
  });
  return aussen;
}
/** Eingabefelder für die Pläne; neu gebaut nur beim Hinzufügen und Entfernen, sonst bleibt der Fokus. */
function planFelder() {
  const box = $("plaene");
  box.replaceChildren(...S.texte.map((t, i) => {
    const d = el("div", "au-plan"), kopf = el("div", "kopf");
    const name = eingabe("", S.namen[i] || "", v => { S.namen[i] = v.trim(); speichern(); spaeter(zeigen); }, {placeholder: "Name, z. B. Spieler oder Op", "data-k": "pname:" + i});
    name.style.width = "18em";
    kopf.append(el("strong", null, "Plan " + (i + 1)), name, el("span", "ap-note", ""));
    if (S.texte.length > 1) {
      const x = el("button", "tw", "entfernen"); x.type = "button";
      x.addEventListener("click", () => {
        if (!befehleMitPlanWeg(i)) inPapierkorb([{text: S.texte[i], name: S.namen[i] || "", pos: i}]);
        S.texte.splice(i, 1); S.namen.splice(i, 1); S.zeiten = {}; S.begleit = {}; planGeaendert(); planFelder();
      });
      kopf.append(x);
    }
    const ta = el("textarea", "ap-ta" + (S.texte.length > 1 ? " klein" : "")); ta.spellcheck = false; ta.value = t;
    ta.placeholder = '{"title":null,"uvMode":0,"world":"de259","items":[…]}';
    const neu = () => {
      if (S.texte[i] === ta.value) return;
      const weg = befehleMitPlanWeg(i);
      S.texte[i] = ta.value; planGeaendert();
      if (weg) { planFelder(); const t = $("plaene").querySelectorAll("textarea")[i]; if (t) t.focus(); }
    };
    ta.addEventListener("change", neu);
    ta.addEventListener("paste", () => setTimeout(neu, 0));
    d.append(kopf, ta);
    return d;
  }));
  const korb = papierkorbZeile();
  if (korb) box.append(korb);
}
function planGeaendert() { S.aktiv = false; AENDERUNG = null; BEGLEIT = null; speichern(); spaeter(() => { einlesen(); zeigen(); }); }
function zeigenPlan() {
  const note = $("plan-note");
  [...$("plaene").querySelectorAll(".au-plan")].forEach((d, i) => {
    const j = PLAN && PLAN.je ? PLAN.je[i] : null, n = d.querySelector(".kopf .ap-note");
    if (n) { n.textContent = j ? plural(j.n, "Befehl", "Befehle") + (j.fehler.length ? ", " + j.fehler.length + " nicht gelesen" : "") : ""; n.className = j && j.fehler.length ? "ap-warn" : "ap-note"; }
  });
  befehleFelderBauen();
  befehleNotizen();
  const bn = $("befehle-note");
  bn.className = "ap-note";
  bn.textContent = BEF ? "Zusammen " + plural(BEF.befehle.length, "Angriff", "Angriffe") + " aus " + plural(BEF.je.size, "Feld", "Feldern") + ", " +
    BEF.zugeordnet + " davon im Plan gefunden (unterwegs, bleiben fest)" + (BEF.ohnePlan.length ? ", " + BEF.ohnePlan.length + " ohne passenden Befehl im Plan (zählen bei der Fakezahl je Ziel mit" +
    (laufendAufAG().length ? "; " + plural(laufendAufAG().length, "Off", "Offs") + " davon auf AG-Ziele, zählen beim Angleichen der AGs mit" : "") + ")" : "") + "." : "";
  abweichungenZeigen();
  if (!IDS) { note.textContent = "Dorf-IDs fehlen in den Weltdaten, Einlesen nicht möglich."; note.className = "ap-warn"; return; }
  if (!PLAN) { note.textContent = ""; return; }
  const it = PLAN.items, n = a => it.filter(x => x.art === a).length, unb = it.filter(x => !x.v || !x.t).length;
  const arr = it.map(x => x.arrivalMs);
  note.className = PLAN.fehler.length || unb ? "ap-warn" : "ap-note";
  note.textContent = !it.length ? (PLAN.fehler[0] || "Kein Befehl erkannt.")
    : plural(it.length, "Befehl", "Befehle") + ": " + n("off") + " Offs, " + n("ag") + " AGs, " + n("fake") + " Fakes, " + plural(spielerListe().length, "Spieler", "Spieler") +
      ", Ankunft " + zeitKurz(Math.min(...arr)) + " bis " + zeitKurz(Math.max(...arr)) +
      (unb ? "; " + unb + " mit Dorf, das nicht in den Weltdaten steht (Laufzeit unbekannt, für das Aufstocken ohne Wirkung)" : "") +
      (PLAN.fehler.length ? "; " + PLAN.fehler.length + " nicht gelesen: " + PLAN.fehler.slice(0, 3).join("; ") : "");
}
/** Zeiten der Offs und AGs anpassen (Dennis 13.11.2026 15:40): AGs an abgeschickte Offs angleichen, Offs vor dem AG
    staffeln oder wieder in eine Sekunde legen, alles zurück. Änderungen bleiben im Browser (S.zeiten). */
function zeitenAendern(was, auto) {
  if (!PLAN) return;
  const vorher = new Map(PLAN.items.map(it => [it, it.arrivalMs]));
  let info;
  if (was === "zurueck") {
    S.zeiten = {};
    PLAN.items.forEach(it => { if (it.arrivalOrig != null && it.sendMs != null) { it.sendMs += it.arrivalOrig - it.arrivalMs; it.arrivalMs = it.arrivalOrig; } });
    info = {art: "zurueck"};
  } else if (was === "angleichen") {
    // zuletzt ankommende laufende Off (Dennis 14.11.2026 03:25), laufende Angriffe ohne Plan-Befehl zählen mit (02:38);
    // Auswahl der Offs in K.agsAngleichen
    info = {art: "angleichen", liste: K.agsAngleichen(PLAN.items, {now: Date.now(), laufend: BEF ? BEF.ohnePlan : [], mitUebersicht: BEF ? [...BEF.mitUebersicht] : [],
      standJe: BEF && BEF.standJe ? BEF.standJe : null, world: W || undefined, gapMs: S.agHinterMs}), lage: angleichLage()};
  } else {
    const rng = K.mulberry32((Date.now() & 0x7fffffff) || 1);
    info = Object.assign({art: was}, K.offsZeitenNeu(PLAN.items, {art: was, minMin: S.staffel.min, maxMin: S.staffel.max, now: Date.now(), world: W,
      minGapMs: (S.cfg.min_send_gap_s || 0) * 1000, rng}));
  }
  const geaendert = PLAN.items.filter(it => it.arrivalMs !== vorher.get(it));
  PLAN.items.forEach(it => { if (it.key == null) return; if (it.arrivalMs === it.arrivalOrig) delete S.zeiten[it.key]; else S.zeiten[it.key] = it.arrivalMs; });
  AENDERUNG = Object.assign(info, {geaendert: geaendert.map(it => ({it, alt: vorher.get(it)})), zeit: Date.now(), auto: !!auto});
  speichern();
  if (S.aktiv) aufstocken();
  zeigen();
}
/** Laufende Offs aus den Befehlsübersichten ohne passenden Plan-Befehl auf ein AG-Ziel des Plans (Dennis 14.11.2026 02:38:
    zählen beim Angleichen mit, egal ob sie zum Plan passen). Off oder ohne Truppenzahlen, keine Fakes und AGs (K.laufArt). */
function laufendAufAG() {
  if (!BEF || !PLAN) return [];
  const agZ = new Set(PLAN.items.filter(it => !it.fake && it.t && (it.art === "ag" || it.units.snob > 0)).map(it => koord(it.t)));
  return BEF.ohnePlan.filter(b => agZ.has(koord(b.nach)) && ["off", "unbekannt"].includes(K.laufArt(b.units, W && W.pop)));
}
/** Wie viele AG-Ziele es gibt und auf wie vielen schon eine Off unterwegs ist (laut Befehlsübersicht in Abschnitt 2, mit oder
    ohne Plan-Befehl). Ohne laufende Off richtet sich der Train nach den geplanten Zeiten, das Angleichen ändert dann nichts. */
function angleichLage() {
  const ziele = new Map();
  PLAN.items.forEach(it => {
    if (it.fake || !it.t) return;
    const z = ziele.get(koord(it.t)) || {ag: false, unterwegs: false};
    if (it.art === "ag" || it.units.snob > 0) z.ag = true; else if (it.gesendet != null) z.unterwegs = true;
    ziele.set(koord(it.t), z);
  });
  const fremd = laufendAufAG();
  fremd.forEach(b => { ziele.get(koord(b.nach)).unterwegs = true; });
  const ag = [...ziele.values()].filter(z => z.ag);
  return {agZiele: ag.length, mitOff: ag.filter(z => z.unterwegs).length, fremd: fremd.length,
          unterwegs: PLAN.items.filter(it => !it.fake && it.gesendet != null).length + fremd.length};
}
/** Abweichungen der Befehlsübersichten vom Plan (Dennis 14.11.2026 03:35: gut sichtbar, mit den einzelnen Dörfern).
    Zählen nur Offs (ab 1000 BH Off-Truppen) und AGs laut Übersicht, keine Fakes und Befehle ohne Truppenzahlen.
    anderesZiel: aus einem Dorf des Plans auf ein Ziel, das der Plan für dieses Dorf nicht vorsieht.
    andereHerkunft: je Ziel des Plans, was aus einem Dorf läuft, das der Plan für dieses Ziel nicht vorsieht, mit den
    geplanten Offs auf das Ziel und ihrem Stand (Ziele ohne Off im Plan nur bei fremden AGs). fehlen: Offs des Plans, die in der Übersicht ihres Spielers fehlen, ohne
    Ersatz auf ihrem Ziel. */
const dorfTextA = k => { const i = byXY.get(k.x * 1000 + k.y); return koord(k) + (i != null ? " " + V.rows[i][4] : ""); };
const zielTextA = k => { const i = byXY.get(k.x * 1000 + k.y); return koord(k) + (i != null ? " (" + spielerName(V.rows[i][1]) + ")" : ""); };
function tabelleKurz(kopf, zeilen) {
  const t = el("table"), th = el("tr"), tb = el("tbody"), kp = el("thead");
  kopf.forEach(k => th.append(el("th", null, k)));
  zeilen.forEach(z => { const tr = el("tr"); z.forEach(c => tr.append(el("td", null, c))); tb.append(tr); });
  kp.append(th); t.append(kp, tb);
  const d = el("div", "ap-scroll"); d.append(t);
  return d;
}
/** Abschickzeit liegt nach dem Stand der Übersicht des Spielers (1 min Luft): noch nicht abgeschickt, fehlt also nicht. */
const nochOffen = it => it.sendMs != null && BEF && BEF.standJe && BEF.standJe.has(it.spieler) && it.sendMs > BEF.standJe.get(it.spieler) - 60000;
function abweichungen() {
  if (!BEF || !PLAN) return null;
  const echt = b => ["off", "ag"].includes(K.laufArt(b.units, W && W.pop));
  const plan = PLAN.items.filter(it => it.v && it.t && !it.fake && (it.art === "off" || it.art === "ag"));
  const vonDorf = new Map(), aufZiel = new Map();
  plan.forEach(it => {
    const v = koord(it.v), t = koord(it.t);
    if (!vonDorf.has(v)) vonDorf.set(v, []);
    vonDorf.get(v).push(it);
    if (!aufZiel.has(t)) aufZiel.set(t, []);
    aufZiel.get(t).push(it);
  });
  const laufend = BEF.ohnePlan.filter(echt).sort((a, b) => a.arrivalMs - b.arrivalMs);
  const anderesZiel = laufend.filter(b => vonDorf.has(koord(b.von)) && !vonDorf.get(koord(b.von)).some(it => koord(it.t) === koord(b.nach)))
    .map(b => ({b, geplant: vonDorf.get(koord(b.von))}));
  const schon = new Set(anderesZiel.map(x => x.b));     // nicht zweimal: steht schon unter „anderes Ziel“
  const stand = it => it.gesendet != null ? "unterwegs" : !BEF.mitUebersicht.has(it.spieler) ? "ohne Übersicht des Spielers"
      : nochOffen(it) ? "noch nicht abgeschickt, Abschickzeit " + zeitKurz(it.sendMs, true) : "fehlt in der Übersicht";
  const andereHerkunft = [];
  aufZiel.forEach((its, t) => {
    // ohne Off im Plan (nur AGs) ist eine Off aus einem beliebigen Dorf keine Abweichung, ein fremdes AG schon
    const geplant = its.filter(it => it.art === "off");
    const l = laufend.filter(b => koord(b.nach) === t && !schon.has(b) && !its.some(it => koord(it.v) === koord(b.von)) && (geplant.length || b.units.snob > 0));
    if (l.length) andereHerkunft.push({t: its[0].t, ag: its.some(it => it.art === "ag"), laufend: l, geplant, stand});
  });
  const ersetzt = new Set(andereHerkunft.map(x => koord(x.t)));
  const offen = plan.filter(it => it.art === "off" && it.gesendet == null && BEF.mitUebersicht.has(it.spieler) && !ersetzt.has(koord(it.t)));
  const fehlen = offen.filter(it => !nochOffen(it)).sort((a, b) => a.arrivalMs - b.arrivalMs);
  const kommen = offen.filter(nochOffen).sort((a, b) => a.sendMs - b.sendMs);
  return {anderesZiel, andereHerkunft, fehlen, kommen, n: anderesZiel.length + andereHerkunft.length + fehlen.length};
}
function abweichungenZeigen() {
  const box = $("befehle-abw");
  if (!box) return;
  const a = abweichungen();
  if (!a) { box.replaceChildren(); return; }
  // noch nicht abgeschickt: eigene, neutrale Liste unter den Abweichungen (Dennis 04.12.2026 02:13: „fehlen interpretiert man anders“)
  const kommenBox = () => {
    if (!a.kommen.length) return [];
    const d = el("details", "au-kommen"), st = [...new Set(a.kommen.map(it => BEF.standJe.get(it.spieler)))].sort((x, y) => x - y);
    d.append(el("summary", null, plural(a.kommen.length, "Off aus dem Plan ist", "Offs aus dem Plan sind") + " noch nicht abgeschickt: Abschickzeit nach dem Stand der Übersicht (" +
      st.map(x => zeitKurz(x, true)).join(", ") + "), die nächste " + zeitKurz(a.kommen[0].sendMs, true)));
    d.append(tabelleKurz(["Spieler", "Herkunft", "Ziel", "Abschickzeit", "Geplante Ankunft"], a.kommen.map(it => [it.spieler, dorfTextA(it.v), zielTextA(it.t), zeitKurz(it.sendMs, true), zeitKurz(it.arrivalMs, true)])));
    return [d];
  };
  if (!a.n) { box.replaceChildren(el("p", "au-abw-ok", "Keine Abweichung vom Plan: Alle Offs und AGs der Befehlsübersichten aus Dörfern des Plans laufen auf ihre geplanten Ziele, auf die Ziele des Plans läuft nichts aus anderen Dörfern."), ...kommenBox()); return; }
  const dorfText = k => { const i = byXY.get(k.x * 1000 + k.y); return koord(k) + (i != null ? " " + V.rows[i][4] : ""); };
  const zielText = k => { const i = byXY.get(k.x * 1000 + k.y); return koord(k) + (i != null ? " (" + spielerName(V.rows[i][1]) + ")" : ""); };
  const art = b => el("span", "ap-kind " + (b.units.snob > 0 ? "k-ag" : "k-off"), b.units.snob > 0 ? "AG" : "Off");
  // mehrere Einträge untereinander statt in einer langen Zeile (Dennis 07.12.2026 11:57: kein Scrollbalken)
  const liste = l => { const d = el("div", "au-liste"); l.forEach(x => d.append(el("div", null, x))); return d; };
  const tabelle = (kopf, zeilen) => {
    const t = el("table"), th = el("tr");
    kopf.forEach(k => th.append(el("th", null, k)));
    const tb = el("tbody");
    zeilen.forEach(z => { const tr = el("tr"); z.forEach(c => { const td = el("td"); if (c instanceof Node) td.append(c); else td.textContent = c; tr.append(td); }); tb.append(tr); });
    const kp = el("thead"); kp.append(th); t.append(kp, tb);
    const d = el("div", "ap-scroll au-umbruch"); d.append(t);
    return d;
  };
  const teile = [el("h3", null, "Abweichungen vom Plan laut Befehlsübersicht")];
  const zahl = [];
  if (a.anderesZiel.length) zahl.push(plural(a.anderesZiel.length, "Angriff", "Angriffe") + " auf ein anderes Ziel als im Plan");
  if (a.andereHerkunft.length) zahl.push(plural(a.andereHerkunft.length, "Ziel bekommt", "Ziele bekommen") + " eine Off oder ein AG aus einem anderen Dorf als im Plan");
  if (a.fehlen.length) zahl.push(plural(a.fehlen.length, "Off aus dem Plan fehlt", "Offs aus dem Plan fehlen") + " in der Übersicht, ohne Ersatz, obwohl die Abschickzeit vor ihrem Stand liegt");
  zahl.forEach(z => teile.push(el("p", "zahl", z)));
  if (a.anderesZiel.length) {
    teile.push(el("h4", null, "Auf ein anderes Ziel als im Plan"),
      tabelle(["Art", "Herkunft", "Geschickt auf", "Ankunft", "Laut Plan auf"], a.anderesZiel.map(({b, geplant}) =>
        [art(b), dorfText(b.von), zielText(b.nach), zeitKurz(b.arrivalMs, true), [...new Set(geplant.map(it => ART[it.art] + " " + zielText(it.t)))].join(", ")])));
  }
  if (a.andereHerkunft.length) {
    teile.push(el("h4", null, "Aus einem anderen Dorf als im Plan"),
      tabelle(["Ziel", "Art", "Läuft aus", "Ankunft", "Laut Plan Off aus"], a.andereHerkunft.flatMap(x => x.laufend.map((b, i) =>
        [i ? "" : zielText(x.t) + (x.ag ? ", AG-Ziel" : ""), art(b), dorfText(b.von), zeitKurz(b.arrivalMs, true),
         i ? "" : (x.geplant.length ? liste(x.geplant.map(it => koord(it.v) + " (" + x.stand(it) + ")")) : "keine Off im Plan")]))));
  }
  if (a.fehlen.length) {
    teile.push(el("h4", null, "Offs aus dem Plan, die in der Übersicht ihres Spielers fehlen (Abschickzeit vorbei)"),
      tabelle(["Spieler", "Herkunft", "Ziel", "Abschickzeit", "Geplante Ankunft"], a.fehlen.map(it => [it.spieler, dorfText(it.v), zielText(it.t), it.sendMs != null ? zeitKurz(it.sendMs, true) : "", zeitKurz(it.arrivalMs, true)])));
  }
  const d = el("div", "au-abw");
  d.append(...teile);
  box.replaceChildren(d, ...kommenBox());
}
function zeitenBox(its) {
  const box = el("div", "au-box");
  const agZiele = new Set(its.filter(x => x.art === "ag" && x.t).map(x => x.t.id));
  box.append(el("h3", null, "Zeiten anpassen"),
    el("p", "ap-note", "„AGs angleichen“: Jeder AG-Train landet " + S.agHinterMs + " ms hinter der zuletzt ankommenden Off, die auf sein Ziel läuft, aber nur dort, wo die laut Plan letzte Off schon läuft; sonst bleibt er, bis sie läuft (Dennis 04.12.2026). Ginge diese Off laut Plan erst nach dem AG los, wartet er nicht, sondern richtet sich nach dem, was schon läuft. Noch nicht abgeschickte Offs des Ziels rücken mit dem Train mit; landen sie mit oder nach ihm (oder in seiner Sekunde, aber erst nach dem AG abgeschickt), kommen sie vor die laufenden Offs und den Train, 1 Minute davor, weitere je 31,5 Sekunden (Dennis 05.12.2026). Was läuft, steht in den Befehlsübersichten (Abschnitt 2), mit oder ohne passenden Befehl im Plan: Offs ab 1000 BH Off-Truppen, ohne gelesene Truppenzahlen auch, Fakes und AGs nicht. Offs aus dem Plan, die in der eingefügten Übersicht ihres Spielers fehlen, gelten als noch nicht abgeschickt und zählen nur, solange auf das Ziel noch nichts läuft; landen sie nach dem Train, stehen sie unten. Offs von Spielern ohne Übersicht zählen mit der geplanten Zeit. Das passiert beim Einfügen einer Befehlsübersicht automatisch. „Offs staffeln“: Auf jedes AG-Ziel landet nur die Off, die als letzte abgeschickt wird, in der Sekunde des AG-Trains, die anderen zufällig " +
      S.staffel.min + " bis " + S.staffel.max + " Minuten vorher (untereinander mehr Rammen zuerst), nie im Nachtbonus. „Offs auf die Sekunde“: alle Offs wieder direkt vor dem Train, je 200 ms. Unverändert bleiben Befehle, die schon unterwegs sind oder dafür vor jetzt plus einer Minute losmüssten, und der Mindestabstand zwischen den Abschickzeiten eines Spielers. Einzelne Ankunftszeiten lassen sich unten in den Tabellen von Hand ändern (Feld in der Spalte Ankunft, Enter übernimmt, Esc verwirft); die Knöpfe hier rechnen von den aktuellen Zeiten aus."));
  const zahl = (k, lab) => eingabe("n", S.staffel[k], v => { const n = parseFloat(String(v).replace(",", ".")); if (!isNaN(n)) S.staffel[k] = Math.min(60, Math.max(0, n)); if (S.staffel.max < S.staffel.min) S.staffel.max = S.staffel.min; speichern(); spaeter(zeigenKern); }, {type: "number", min: 0, max: 60, "data-k": "staffel:" + k, title: lab});
  const r1 = el("div", "ap-row");
  r1.append(el("span", "ap-note", "Offs staffeln von"), zahl("min", "Minuten vorher, mindestens"), el("span", "ap-note", "bis"), zahl("max", "Minuten vorher, höchstens"), el("span", "ap-note", "Minuten vor dem AG"));
  // Abstand AG hinter der letzten Off (Dennis 03.12.2026 20:13), Standard 100 ms
  const r0 = el("div", "ap-row"), hinter = eingabe("n", S.agHinterMs, v => { const n = parseInt(v, 10); if (!isNaN(n)) S.agHinterMs = Math.min(999, Math.max(0, n)); speichern(); spaeter(zeigenKern); },
    {type: "number", min: 0, max: 999, step: 50, title: "ms hinter der letzten Off"});
  r0.append(el("span", "ap-note", "AG-Train landet"), hinter, el("span", "ap-note", "ms hinter der letzten Off (liegt er schon bis 1 s dahinter, bleibt er)"));
  box.append(r0);
  const r2 = el("div", "ap-row");
  [["angleichen", "AGs an abgeschickte Offs angleichen"], ["staffeln", "Offs staffeln"], ["sekunde", "Offs auf die Sekunde"], ["zurueck", "Zurücksetzen: Zeiten wie eingelesen"]].forEach(([w, t]) => {
    const b = el("button", "tw", t); b.type = "button";
    if (w === "zurueck") b.disabled = !Object.keys(S.zeiten).length;
    if (w !== "zurueck") b.disabled = !agZiele.size;
    b.addEventListener("click", () => zeitenAendern(w));
    r2.append(b);
  });
  box.append(r1, r2);
  if (!agZiele.size) box.append(el("p", "ap-note", "Keine AGs im Plan: nichts anzugleichen oder zu staffeln."));
  if (AENDERUNG) {
    const a = AENDERUNG, ul = el("ul", "ap-list"), um = hmf.format(new Date(a.zeit)) + " Uhr" + (a.auto ? " (nach dem Einlesen der Befehlsübersicht)" : "") + ": ";
    const min = ms => ms >= 60000 ? (Math.round(ms / 6000) / 10).toLocaleString("de-DE") + " min" : (Math.round(ms / 100) / 10).toLocaleString("de-DE") + " s";
    if (a.art === "zurueck") ul.append(el("li", null, um + "alle Zeiten wie eingelesen."));
    else if (a.art === "hand") {
      const x = a.geaendert[0];
      ul.append(el("li", null, um + "Ankunft von Hand geändert: " + x.it.spieler + " " + ART[x.it.art] + " " + (x.it.v ? koord(x.it.v) : x.it.source) + " → " + (x.it.t ? koord(x.it.t) : x.it.destination) +
        ", " + zeitKurz(x.alt, true) + " → " + zeitKurz(x.it.arrivalMs, true) + (x.it.sendMs != null ? ", Abschick jetzt " + zeitKurz(x.it.sendMs) : "") + "."));
    }
    else if (a.art === "angleichen") {
      const l = a.lage || {agZiele: 0, mitOff: 0, unterwegs: 0};
      // Dennis 14.11.2026 02:27: „alle liegen schon richtig“ stand da, obwohl keine abgeschickte Off erkannt war
      if (!l.unterwegs) ul.append(el("li", "warn", um + "keine abgeschickte Off erkannt: In Abschnitt 2 ist weder ein Befehl einem Befehl des Plans zugeordnet noch läuft laut Befehlsübersicht eine Off auf ein AG-Ziel (Meldungen dort je Spieler). Ohne abgeschickte Offs richten sich die AG-Trains nach den geplanten Zeiten, angeglichen wurde nichts."));
      else {
        if (!a.liste.some(x => x.art !== "nachTrain" && x.art !== "wartet" && x.art !== "offsVor")) {
          // Dennis 09.12.2026 10:08: las sich, als stimmten die Zeiten im DS-Ultimate-Plan schon; sie sind hier früher angeglichen worden
          const nAG = Object.keys(S.zeiten).filter(k => /#11$/.test(k)).length;
          ul.append(el("li", null, um + "kein AG-Train weiter verschoben: wo die laut Plan letzte Off schon läuft, liegt der Train schon direkt hinter der zuletzt ankommenden Off." +
            (nAG ? " " + plural(nAG, "AG-Train ist", "AG-Trains sind") + " hier schon früher angeglichen worden und " + (nAG === 1 ? "weicht" : "weichen") + " vom eingelesenen DS-Ultimate-Plan ab (Tabellen unten, Spalte Ankunft). Damit DS-Ultimate die neuen Zeiten hat: oben „Neuer Plan für DS-Ultimate“ übernehmen." : "")));
        }
        if (l.fremd) ul.append(el("li", null, um + plural(l.fremd, "laufende Off", "laufende Offs") + " aus den Befehlsübersichten ohne Befehl im Plan " + (l.fremd === 1 ? "zählt" : "zählen") + " auf " + (l.fremd === 1 ? "ihrem AG-Ziel" : "ihren AG-Zielen") + " mit."));
        if (l.mitOff < l.agZiele) ul.append(el("li", null, um + "auf " + (l.agZiele - l.mitOff) + " von " + plural(l.agZiele, "AG-Ziel", "AG-Zielen") + " ist laut Befehlsübersicht noch keine Off unterwegs; dort bleibt der Train wie geplant."));
      }
      // Anker mit Herkunft, Stand und Ankunft, damit sich die Rechnung gegen die Befehlsübersicht prüfen lässt
      const off = x => "der zuletzt ankommenden Off (" + (x.anker.von ? "aus " + koord(x.anker.von) + ", " : "") +
        (x.anker.unterwegs ? (x.anker.imPlan ? "unterwegs" : "läuft, nicht im Plan") : "geplant") + ", Ankunft " + zeitKurz(x.anker.arrivalMs, true) + ")";
      const mit = x => x.hinterGeplante ? "wieder direkt hinter der laut Plan letzten Off (" + (x.anker.von ? "aus " + koord(x.anker.von) + ", " : "") + "noch nicht abgeschickt, Ankunft " +
        zeitKurz(x.anker.arrivalMs, true) + "); nach ihrem Abschick Befehlsübersicht neu einfügen." : "jetzt direkt hinter " + off(x) + ".";
      const danach = x => {
        const n = x.nachTrain || x.n || 0, g = x.nachGeplant || 0;
        if (!n) return "";
        const ohne = " (laut Befehlsübersicht nicht abgeschickt, obwohl ihre Abschickzeit vorbei ist)";
        if (g === n) return " " + plural(n, "Off aus dem Plan landet", "Offs aus dem Plan landen") + " erst nach dem Train" + ohne + ".";
        return " " + plural(n, "Off landet", "Offs landen") + " erst nach dem Train" + (g ? ", " + g + " davon aus dem Plan" + ohne : "") + ".";
      };
      // mitgenommene Offs (Dennis 05.12.2026 02:07): rücken mit dem Train oder kommen vor die laufenden Offs und den Train
      const offsText = x => (x.offsMit ? " " + plural(x.offsMit, "noch nicht abgeschickte Off rückt", "noch nicht abgeschickte Offs rücken") + " mit (neue Abschickzeit in der Tabelle)." : "") +
        (x.offsVor ? " " + plural(x.offsVor, "noch nicht abgeschickte Off kommt", "noch nicht abgeschickte Offs kommen") + " jetzt vor die laufenden Offs und den Train." : "");
      const zuSpaet = x => x.offsZuSpaet ? " " + plural(x.offsZuSpaet, "Off schafft", "Offs schaffen") + " es nicht mehr vor den Train (Abschickzeit wäre schon vorbei)." : "";
      const agZ = x => x.agZuerst ? " Die laut Plan letzte Off ginge erst nach dem AG los, deshalb richtet sich der Train nach dem, was schon läuft." : "";
      a.liste.forEach(x => {
        const z = koord(x.t) + " (" + spielerName(x.t.owner) + "): ";
        if (x.art === "spaeter") ul.append(el("li", x.offsZuSpaet ? "warn" : null, um + z + plural(x.ags, "AG", "AGs") + " " + min(x.ms) + " später, " + mit(x) + danach(x) + agZ(x) + offsText(x) + zuSpaet(x)));
        else if (x.art === "frueher") ul.append(el("li", x.offsZuSpaet ? "warn" : null, um + z + plural(x.ags, "AG", "AGs") + " " + min(x.ms) + " früher, " + mit(x) + danach(x) + agZ(x) + offsText(x) + zuSpaet(x)));
        else if (x.art === "offsVor") ul.append(el("li", x.offsZuSpaet ? "warn" : null, um + z + "Train bleibt." + agZ(x) + offsText(x) + zuSpaet(x)));
        else if (x.art === "frueherNichtMoeglich") ul.append(el("li", "warn", um + z + "AG-Train landet " + min(x.ms) + " nach " + off(x) + "; früher abschicken geht nicht mehr, er bleibt." + danach(x)));
        else if (x.art === "zuSpaet") ul.append(el("li", "warn", um + z + "AG schon unterwegs und landet vor " + off(x) + "." + offsText(x) + zuSpaet(x)));
        else if (x.art === "nachTrain") ul.append(el("li", "warn", um + z + "Train liegt schon direkt hinter " + off(x) + ";" + danach(x) + offsText(x) + zuSpaet(x)));
        // letzte Off laut Plan läuft noch nicht (Dennis 04.12.2026 02:27): Train bleibt; rot nur, wenn schon eine laufende danach landet
        else if (x.art === "wartet" && x.nachTrain) ul.append(el("li", "warn", um + z + "Train bleibt, bis die laut Plan letzte Off läuft (aus " + koord(x.letzte.von) + ", Abschick " + zeitKurz(x.letzte.sendMs) +
          "); " + plural(x.nachTrain, "laufende Off landet", "laufende Offs landen") + " schon nach dem Train: Off früher abschicken oder nach ihrem Abschick neu angleichen."));
      });
      const warten = a.liste.filter(x => x.art === "wartet");
      if (warten.length) {
        const n = warten.slice().sort((p, q) => p.letzte.sendMs - q.letzte.sendMs)[0];
        ul.append(el("li", null, um + "auf " + plural(warten.length, "AG-Ziel", "AG-Zielen") + " läuft die laut Plan letzte Off noch nicht; dort bleibt der Train, bis sie läuft " +
          "(danach Befehlsübersicht neu einfügen). Die nächste geht " + zeitKurz(n.letzte.sendMs) + " los (aus " + koord(n.letzte.von) + " auf " + koord(n.t) + ")."));
      }
    } else ul.append(el("li", null, um + (a.offs ? plural(a.offs, "Off", "Offs") + " auf " + plural(a.ziele, "Ziel", "Zielen") + (a.art === "staffeln" ? " gestaffelt." : " wieder direkt vor den Train gelegt.") : "nichts zu ändern (Offs schon so, unterwegs oder zu knapp vor jetzt).")));
    box.append(ul);
    if (a.geaendert.length) {
      const d = el("details", "au-det");
      d.append(el("summary", null, plural(a.geaendert.length, "Befehl", "Befehle") + " geändert"));
      const ul2 = el("ul", "au-sitz");
      a.geaendert.slice().sort((p, q) => p.it.sendMs - q.it.sendMs).forEach(({it, alt}) => ul2.append(el("li", null, it.spieler + ": " + ART[it.art] + " " + (it.v ? koord(it.v) : it.source) + " → " + (it.t ? koord(it.t) : it.destination) +
        ", Abschick " + zeitKurz(it.sendMs - (it.arrivalMs - alt)) + " → " + zeitKurz(it.sendMs) + ", Ankunft " + zeitKurz(alt, true) + " → " + zeitKurz(it.arrivalMs, true))));
      d.append(ul2);
      box.append(d);
    }
  }
  return box;
}
/** AG-Begleitschutz aufstocken (Dennis 14.11.2026 00:52): AGs mit nur Schwert oder nur Axt unter dem Mindestwert auf den
    Mindestwert (Rechnung K.begleitAufstocken), oder alles wie eingelesen. Bleibt im Browser (S.begleit), Export mit den neuen
    Zahlen. Jedes Drücken rechnet vom eingelesenen Stand aus neu, damit geänderte Mindestwerte ganz gelten. */
function begleitAendern(was) {
  if (!PLAN) return;
  PLAN.items.forEach(it => { if (it.begleitAlt) Object.assign(it.units, it.begleitAlt); delete it.begleitAlt; delete it.begleit; });
  S.begleit = {};
  let info = {art: "zurueck"};
  if (was === "auf") {
    const doerfer = new Map();
    UEB.forEach(o => o.villages.forEach(v => { if (v.id != null && !doerfer.has(v.id)) doerfer.set(v.id, v.units); }));
    const r = K.begleitAufstocken(PLAN.items, S.begleitMin, doerfer);
    r.aenderungen.forEach(a => {
      const it = a.it;
      it.begleitAlt = Object.assign(it.begleitAlt || {}, {[a.u]: a.alt});
      it.begleit = Object.assign(it.begleit || {}, {[a.u]: a.neu});
      it.units[a.u] = a.neu;
      S.begleit[it.key] = it.begleit;
    });
    const ungeprueft = new Set(r.aenderungen.filter(a => !doerfer.has(a.it.source)).map(a => a.it.source));
    info = Object.assign({art: "auf", ungeprueft: ungeprueft.size}, r);
  }
  BEGLEIT = Object.assign(info, {zeit: Date.now()});
  speichern();
  if (S.aktiv) aufstocken();
  zeigen();
}
function begleitBox(its) {
  const box = el("div", "au-box");
  const ags = its.filter(x => x.art === "ag"), ort = it => it.v ? koord(it.v) : "Dorf-ID " + it.source;
  box.append(el("h3", null, "Begleitschutz der AGs"),
    el("p", "ap-note", "„Begleitschutz aufstocken“: Ein AG, das Schwert, Axt oder LKav als Begleitschutz trägt und unter dem Mindestwert liegt, wird auf den Mindestwert aufgestockt; mit mehreren davon die, von der am meisten dabei ist. Ein AG ganz ohne bekommt laut Truppenübersicht seines Dorfs 50 Axt (mehr Axt als Schwert im Dorf) oder 60 Schwert, reicht das Freie nicht, 30 LKav; ohne Übersicht oder ohne genug Freies bleibt es und steht unten. Unverändert bleiben Befehle, die schon unterwegs sind, AGs, die den Mindestwert schon haben (etwa das AG mit der ganzen Off), und „alle“. Mindestwert 0 schaltet die Einheit ab. Danach die betroffenen Spieler neu nach DS-Ultimate importieren (unten „noch nicht abgeschickte Offs, AGs und Fakes“)."));
  const zahl = (u, lab) => eingabe("n", S.begleitMin[u], v => { const n = parseInt(v, 10); if (!isNaN(n)) S.begleitMin[u] = Math.min(100000, Math.max(0, n)); speichern(); spaeter(zeigenKern); },
    {type: "number", min: 0, max: 100000, "data-k": "begleit:" + u, title: lab});
  const r1 = el("div", "ap-row");
  r1.append(el("span", "ap-note", "Schwert mindestens"), zahl("sword", "Schwertkämpfer je AG mindestens"), el("span", "ap-note", "Axt mindestens"), zahl("axe", "Axtkämpfer je AG mindestens"),
    el("span", "ap-note", "LKav mindestens"), zahl("light", "Leichte Kavallerie je AG mindestens"));
  [["auf", "Begleitschutz aufstocken"], ["zurueck", "Zurücksetzen: Begleitschutz wie eingelesen"]].forEach(([w, t]) => {
    const b = el("button", "tw", t); b.type = "button";
    b.disabled = w === "zurueck" ? !Object.keys(S.begleit).length : !ags.length;
    b.addEventListener("click", () => begleitAendern(w));
    r1.append(b);
  });
  box.append(r1);
  if (!ags.length) { box.append(el("p", "ap-note", "Keine AGs im Plan.")); return box; }
  const n = its.filter(x => x.begleit).length;
  const a = BEGLEIT, ul = el("ul", "ap-list");
  if (!a) {
    if (n) ul.append(el("li", null, plural(n, "AG trägt", "AGs tragen") + " aufgestockten Begleitschutz (gespeichert in diesem Browser)."));
  } else if (a.art === "zurueck") ul.append(el("li", null, hmf.format(new Date(a.zeit)) + " Uhr: Begleitschutz wie eingelesen."));
  else {
    const um = hmf.format(new Date(a.zeit)) + " Uhr: ", je = u => a.aenderungen.filter(x => x.u === u).length, grund = g => a.aenderungen.filter(x => x.grund === g).length;
    ul.append(el("li", null, um + (a.aenderungen.length ? plural(a.aenderungen.length, "AG", "AGs") + " aufgestockt" +
      [["sword", "Schwert"], ["axe", "Axt"], ["light", "LKav"]].filter(([u]) => je(u)).map(([u, t]) => ", " + je(u) + " auf " + nf.format(S.begleitMin[u]) + " " + t).join("") + "." +
      (grund("dorf") ? " Davon " + grund("dorf") + " ohne Begleitschutz, nach dem Dorf." : "") + (grund("mehr") ? " " + plural(grund("mehr"), "AG", "AGs") + " mit mehreren Schutz-Einheiten: die größte aufgestockt." : "")
      : "nichts aufzustocken, alle AGs haben genug Begleitschutz.")));
    const ortId = id => { const i = byId.get(id); return i != null ? koord(dorf(i)) : "Dorf-ID " + id; };
    a.knapp.forEach(k => ul.append(el("li", "warn", "Laut Truppenübersicht zu wenig im Dorf " + ortId(k.source) + ": " +
      "das Aufstocken braucht " + nf.format(k.braucht) + " " + KURZ[k.u] + " mehr, frei sind " + nf.format(k.frei) + (k.alle ? " (ein Befehl aus dem Dorf nimmt alle " + KURZ[k.u] + ")" : "") + ".")));
    if (a.ungeprueft) ul.append(el("li", null, plural(a.ungeprueft, "Dorf", "Dörfer") + " ohne Truppenübersicht (Abschnitt 4), dort nicht geprüft, ob genug da ist."));
    const liste = xs => xs.slice(0, 12).map(o => o.it.spieler + " " + ort(o.it)).join(", ") + (xs.length > 12 ? " …" : "");
    const ohneUeb = a.ohne.filter(o => o.grund === "ohneUebersicht"), zuWenig = a.ohne.filter(o => o.grund === "zuWenig");
    if (ohneUeb.length) ul.append(el("li", "warn", plural(ohneUeb.length, "AG", "AGs") + " ohne Begleitschutz und ohne Truppenübersicht des Dorfs (Abschnitt 4), unverändert: " + liste(ohneUeb)));
    if (zuWenig.length) ul.append(el("li", "warn", plural(zuWenig.length, "AG", "AGs") + " ohne Begleitschutz, im Dorf laut Übersicht nicht genug Axt, Schwert oder LKav frei, unverändert: " + liste(zuWenig)));
  }
  if (ul.childElementCount) box.append(ul);
  if (a && a.art === "auf" && a.aenderungen.length) {
    const d = el("details", "au-det");
    d.append(el("summary", null, plural(a.aenderungen.length, "Befehl", "Befehle") + " geändert"));
    const ul2 = el("ul", "au-sitz");
    a.aenderungen.slice().sort((p, q) => (p.it.sendMs || 0) - (q.it.sendMs || 0)).forEach(x => ul2.append(el("li", null, x.it.spieler + ": AG " + ort(x.it) + " → " +
      (x.it.t ? koord(x.it.t) : x.it.destination) + ", " + nf.format(x.alt) + " → " + nf.format(x.neu) + " " + KURZ[x.u] + (x.grund === "dorf" ? " (ohne Begleitschutz, nach dem Dorf)" : ""))));
    d.append(ul2);
    box.append(d);
  }
  return box;
}
/** Neuer Plan für DS-Ultimate (Dennis 04.12.2026 02:19): alle noch offenen Befehle der eingelesenen Pläne (Offs, AGs und
    Fakes) mit den Zeiten von hier, nach Angleichen, Staffeln und Begleitschutz. Abgeschickte (laut Befehlsübersicht) und
    solche, deren Abschickzeit schon vorbei ist, fehlen; neue Fakes aus „Fakes aufstocken“ auf Wunsch dazu. */
function neuerPlanBox() {
  const jetzt = Date.now();
  const offen = x => x.gesendet == null && (x.sendMs == null || x.sendMs >= jetzt);
  const alt = PLAN.items.filter(offen), neu = (NEU && NEU.neu ? NEU.neu : []).filter(offen);
  const vorbei = PLAN.items.filter(x => x.gesendet == null && x.sendMs != null && x.sendMs < jetzt).length;
  const zahl = a => ["off", "ag", "fake"].map(k => [k, a.filter(x => x.art === k).length]).filter(x => x[1]).map(([k, n]) => n + " " + (k === "off" ? (n === 1 ? "Off" : "Offs") : k === "ag" ? (n === 1 ? "AG" : "AGs") : (n === 1 ? "Fake" : "Fakes"))).join(", ");
  const box = el("div", "au-box au-neuplan"); box.id = "neuplan";
  box.append(el("h3", null, "Neuer Plan für DS-Ultimate: alle noch offenen Befehle"),
    el("p", "ap-note", "Alle noch nicht abgeschickten Befehle der eingelesenen Pläne (" + (zahl(alt) || "keine") + ") mit den Zeiten von hier, also nach Angleichen, Staffeln " +
      "und Begleitschutz. In DS-Ultimate einen neuen Angriffsplan anlegen, „Import DS-Ultimate“, einfügen; die schon abgeschickten Befehle stehen nicht drin." +
      (vorbei ? " " + plural(vorbei, "Befehl fehlt", "Befehle fehlen") + ", weil die Abschickzeit vorbei ist und die Befehlsübersicht ihn nicht als abgeschickt zeigt." : "") +
      (neu.length ? " Mit „und neue Fakes“ kommen die " + neu.length + " Fakes aus „Fakes aufstocken“ dazu." : "")));
  const namen = spielerListe();
  const knoepfe = (a, b, name) => [["Alle offenen Befehle", a, name]].concat(b.length ? [["und neue Fakes", a.concat(b), name + "_mit_neuen_fakes"]] : []);
  const ausw = [[namen.length > 1 ? "Alle Spieler" : (namen[0] || "Plan"), knoepfe(alt, neu, "neuer_plan_offen")]];
  if (namen.length > 1) namen.forEach(n => ausw.push([n, knoepfe(alt.filter(x => x.spieler === n), neu.filter(x => x.spieler === n), "neuer_plan_offen_" + dateiTeil(n))]));
  box.append(exportBox(ausw, PLAN.je.length === 1 ? planMeta(0) : {}));
  return box;
}
function zeigenKern() {
  const box = $("kern");
  if (!PLAN || !PLAN.items.length) { box.replaceChildren(el("p", "empty", "Noch kein Plan eingelesen.")); $("kern-hint").textContent = ""; return; }
  const its = PLAN.items.filter(x => x.art !== "fake");
  const nG = its.filter(x => x.gesendet == null && x.arrivalOrig != null && x.arrivalMs !== x.arrivalOrig).length, nW = its.filter(x => x.gesendet != null).length;
  const nB = its.filter(x => x.begleit).length;
  $("kern-hint").textContent = its.length + " Befehle" + (nW ? ", " + nW + " davon unterwegs" : "") + (nG ? ", " + nG + " mit geänderter Zeit" : ", Zeiten wie eingelesen") +
    (nB ? ", " + nB + " mit aufgestocktem Begleitschutz" : "") + ".";
  if (!its.length) { box.replaceChildren(el("p", "empty", "Keine Offs oder AGs in den Plänen.")); return; }
  const offen = x => x.gesendet == null, geaendert = x => offen(x) && ((x.arrivalOrig != null && x.arrivalMs !== x.arrivalOrig) || !!x.begleit);
  // dazu je Plan „noch nicht abgeschickt mit Fakes“ (Dennis 04.12.2026 02:59): Offs, AGs und Fakes mit den Zeiten von hier,
  // ohne abgeschickte und ohne solche, deren Abschickzeit vorbei ist (wie „Neuer Plan für DS-Ultimate“)
  const jetzt = Date.now(), offenJetzt = x => x.gesendet == null && (x.sendMs == null || x.sendMs >= jetzt);
  // Export je Plan aufgeräumt (Dennis 07.12.2026 11:59): eine Auswahl mit drei Möglichkeiten, dann „Kopieren“ und „Datei“
  const wahlen = (a, f) => ({alle: a.concat(f || []), offen_fakes: a.filter(offenJetzt).concat((f || []).filter(offenJetzt)), offen: a.filter(offenJetzt)});
  const teile = [neuerPlanBox(), zeitenBox(its), begleitBox(its), formatZeile("kern")];
  const abw = abweichungen();
  if (abw && abw.n) {
    const p = el("p", "au-abw-kurz", "Abweichungen vom Plan: " + [
      abw.anderesZiel.length ? plural(abw.anderesZiel.length, "Angriff", "Angriffe") + " auf ein anderes Ziel" : "",
      abw.andereHerkunft.length ? plural(abw.andereHerkunft.length, "Ziel", "Ziele") + " mit Off oder AG aus einem anderen Dorf" : "",
      abw.fehlen.length ? plural(abw.fehlen.length, "Off fehlt", "Offs fehlen") + " in der Übersicht (Abschickzeit vorbei)" : ""].filter(Boolean).join(", ") + ". ");
    const l = el("a", null, "Liste in Abschnitt 2"); l.href = "#befehle-abw";
    p.append(l);
    teile.unshift(p);
  }
  if (its.some(geaendert)) teile.push(el("p", "ap-warn", "Geänderte Befehle (Zeit oder Begleitschutz): Die betroffenen Spieler brauchen ihren Plan neu. In DS-Ultimate einen neuen Plan anlegen (oder die alten Befehle löschen) und „noch nicht abgeschickte Offs, AGs und Fakes“ importieren."));
  // je eingelesenem Plan getrennt (Dennis 13.11.2026 17:20)
  PLAN.je.forEach((j, i) => {
    const a = its.filter(x => x.plan === i);
    if (!j || !a.length) return;
    const namen = spielerListe().filter(n => a.some(x => x.spieler === n));
    const d = el("details", "au-det au-planblock"); d.open = true;
    const nW = a.filter(x => x.gesendet != null).length, nG = a.filter(geaendert).length;
    // Fakes dieses Plans stehen in Abschnitt 4; ohne Hinweis passten die Zahlen nicht zu „81 Befehle, 33 abgeschickt“ (Dennis 04.12.2026 02:47)
    const fk = PLAN.items.filter(x => x.plan === i && x.art === "fake"), fkW = fk.filter(x => x.gesendet != null).length;
    d.append(el("summary", null, planLabel(i) + ": " + a.filter(x => x.art === "off").length + " Offs, " + a.filter(x => x.art === "ag").length + " AGs" +
      (nW ? ", " + nW + " unterwegs" : "") + (nG ? ", " + nG + " geändert" : "") +
      (fk.length ? " · dazu " + plural(fk.length, "Fake", "Fakes") + (fkW ? " (" + fkW + " unterwegs)" : "") + " in Abschnitt 4; alle offenen Befehle zusammen oben unter „Neuer Plan für DS-Ultimate“" : "")));
    const ausw = [[namen.length > 1 ? "Ganzer Plan" : (namen[0] || "Plan"), wahlen(a, fk), dateiPlan(i)]];
    if (namen.length > 1) namen.forEach(n => ausw.push([n, wahlen(a.filter(x => x.spieler === n), fk.filter(x => x.spieler === n)), dateiPlan(i) + "_" + dateiTeil(n)]));
    d.append(...[pruefListe(a, false), exportWahlBox(ausw, planMeta(i), "plan" + i), befehlsTabelle(a)].filter(Boolean));
    teile.push(d);
  });
  box.replaceChildren(...teile.filter(Boolean));
}
function feld(lab, ctl, extra) {
  const f = el("label", "au-f");
  f.append(el("span", "lab", lab), ctl);
  if (extra) f.append(extra);
  return f;
}
/** Neu zeichnen erst nach dem Fokuswechsel und den Fokus auf das gleiche Feld zurück: sonst ersetzt das Neuzeichnen beim
    Verlassen eines Felds das Feld, in das gerade geklickt wurde, und der Klick geht verloren. Felder tragen data-k. */
let zeichnenTimer = 0, gedrueckt = false, nachLoslassen = null;
document.addEventListener("pointerdown", () => { gedrueckt = true; }, true);
const losgelassen = () => { gedrueckt = false; if (nachLoslassen) { const f = nachLoslassen; nachLoslassen = null; setTimeout(f, 0); } };
document.addEventListener("pointerup", losgelassen, true);
document.addEventListener("pointercancel", losgelassen, true);
function spaeter(fn) {
  clearTimeout(zeichnenTimer);
  // Maustaste noch unten (Klick auf einen Knopf hat das Feld verlassen): erst nach dem Klick neu zeichnen, sonst ersetzt das
  // Neuzeichnen den Knopf zwischen Drücken und Loslassen und der Klick geht verloren
  if (gedrueckt) { nachLoslassen = () => spaeter(fn); return; }
  zeichnenTimer = setTimeout(() => {
    const a = document.activeElement, k = a && a.dataset ? a.dataset.k : null;
    let sel = null;
    try { sel = k && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null; } catch (e) { sel = null; }
    fn();
    const n = k ? [...document.querySelectorAll("[data-k]")].find(x => x.dataset.k === k) : null;
    if (n && n !== a) { n.focus({preventScroll: true}); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) { /* Feld ohne Auswahl */ } }
  }, 0);
}
function eingabe(cls, wert, beiAenderung, attrs) {
  const i = el("input", "au-in " + cls);
  Object.entries(attrs || {}).forEach(([k, v]) => { if (k === "data-k") i.dataset.k = v; else i[k] = v; });
  i.value = wert == null ? "" : wert;
  i.addEventListener("change", () => beiAenderung(i.value, i));
  return i;
}
function zeigenFake() {
  // neue Fakes ändern den „neuen Plan“ in Abschnitt 3
  const np = document.getElementById("neuplan");
  if (np && PLAN && PLAN.items.length) np.replaceWith(neuerPlanBox());
  const box = $("fake");
  if (!PLAN || !PLAN.items.length) { box.replaceChildren(el("p", "empty", "Noch kein Plan eingelesen.")); $("fake-hint").textContent = ""; return; }
  const alt = PLAN.items.filter(x => x.art === "fake"), neu = NEU && NEU.neu ? NEU.neu : [];
  const alle = alt.concat(neu);
  $("fake-hint").textContent = alt.length + " Fakes aus " + plural(PLAN.je.filter(Boolean).length, "Plan", "Plänen") + (neu.length ? ", " + neu.length + " neu" : "") + "; die Zahl der Fakes je Ziel zählt über alle Pläne und laufende Angriffe aus den Befehlsübersichten.";
  const namen = spielerListe();

  /* Aufstocken */
  const au = el("div", "au-box");
  au.append(el("h3", null, "Fakes aufstocken"),
    el("p", "ap-note", "Je Spieler die gewünschte Gesamtzahl eintragen und seine Truppenübersicht einfügen (wie im Angriffsplaner). Die neuen Fakes gehen aus seinen Dörfern, deren Truppen nach Abzug seiner Befehle im Plan reichen (Katapulte oder eine Ramme, mindestens ein Späher, Fakelimit), auf die Ziele der Pläne, die mit den wenigsten Fakes zuerst (gezählt über alle Pläne und laufende Angriffe aus den Befehlsübersichten), nie zweimal dasselbe Ziel aus einem Dorf. Die neuen Fakes kommen in den Plan, in dem der Spieler die meisten Befehle hat. Abgeschickt werden sie in seinen Abschicksitzungen aus dem Plan (10 Minuten Rand); reichen die nicht, bis zu zwei zusätzliche reine Fake-Sitzungen von je einer Stunde in seinen Abschickzeiträumen, jede nur mit mindestens 10 Fakes. Die Befehle des Plans bleiben unverändert."));
  // gemeinsame Einstellungen
  const ank = K.parseAnkunft(S.ank);
  const ankIn = eingabe("zr", S.ank, v => { S.ank = v; speichern(); spaeter(zeigenFake); }, {spellcheck: false});
  ankIn.dataset.k = "ank";
  if (ank.fehler) ankIn.classList.add("falsch");
  const zz = new Map();
  if (PLAN) {
    const m = new Map();
    PLAN.items.forEach(it => { if (!it.t) return; const z = m.get(it.t.id) || {ag: 0, off: 0}; if (it.art === "ag") z.ag++; else if (it.art === "off") z.off++; m.set(it.t.id, z); });
    m.forEach(z => { const a = z.ag ? "ag" : z.off ? "off" : "fake"; zz.set(a, (zz.get(a) || 0) + 1); });
  }
  const arten = el("div", "ap-row");
  [["ag", "AG-Ziele"], ["off", "Off-Ziele"], ["fake", "Fakeziele"]].forEach(([a, t]) => {
    const l = el("label"), c = document.createElement("input");
    c.type = "checkbox"; c.checked = !!S.arten[a]; c.dataset.k = "art:" + a;
    c.addEventListener("change", () => { S.arten[a] = c.checked; speichern(); });
    l.append(c, document.createTextNode(" " + t + " (" + (zz.get(a) || 0) + ")"));
    arten.append(l);
  });
  const zahl = (k, min, max) => eingabe("n", S.cfg[k], v => { const n = parseFloat(String(v).replace(",", ".")); S.cfg[k] = isNaN(n) ? S.cfg[k] : Math.min(max, Math.max(min, n)); speichern(); if (k === "fakes_max_je_dorf") spaeter(zeigenFake); }, {type: "number", min, max, "data-k": k});
  const gemeinsam = el("div", "au-felder");
  gemeinsam.append(
    feld("Ankunft der neuen Fakes", ankIn, el("span", ank.fehler ? "ap-warn" : "ap-note", ank.fehler || "Standard: Zeitraum des Plans. Nie im Nachtbonus.")),
    feld("Ziele aus dem Plan", arten, el("span", "ap-note", "Art nach dem stärksten Befehl auf das Dorf.")),
    feld("Fakes aus einem Dorf höchstens", zahl("fakes_max_je_dorf", 1, 20), el("span", "ap-note", "Wird je Spieler so weit angehoben, wie seine Zahl es braucht.")),
    feld("Zuschlag Fakelimit (BH)", zahl("fake_extra_pop", 0, 500)),
    feld("Mindestabstand Abschickvorgänge (s)", zahl("min_send_gap_s", 0, 600)));
  au.append(gemeinsam);
  // je Spieler
  const ergebnis = new Map((NEU && NEU.spieler || []).map(r => [r.key, r]));
  namen.forEach(name => {
    const s = sp(name), o = UEB.get(name), eig = PLAN.items.filter(x => x.spieler === name), r = ergebnis.get(name);
    const k = el("div", "au-sp"), kopf = el("div", "kopf");
    kopf.append(el("strong", null, name), el("span", "ap-note", eig.filter(x => x.art === "off").length + " Offs, " + eig.filter(x => x.art === "ag").length + " AGs, " +
      eig.filter(x => x.art === "fake").length + " Fakes im Plan, " + plural(sitzungen(eig).length, "Abschicksitzung", "Abschicksitzungen")));
    if (S.dazu.includes(name)) {
      const x = el("button", "tw", "entfernen"); x.type = "button";
      x.addEventListener("click", () => { S.dazu = S.dazu.filter(n => n !== name); speichern(); einlesen(); zeigen(); });
      kopf.append(x);
    }
    k.append(kopf);
    const f = el("div", "au-felder");
    const ta = el("textarea", "ap-ta klein"); ta.spellcheck = false; ta.value = s.uebersicht;
    ta.placeholder = "Truppenübersicht von " + name + " (Übersichten › Truppen, „Alle“ oder „Eigene“; oder Stamm › Mitglieder › Truppen)";
    ta.dataset.k = "ov:" + name;
    ta.addEventListener("change", () => { if (s.uebersicht === ta.value) return; s.uebersicht = ta.value; s.ausPlaner = false; speichern(); spaeter(() => { einlesen(); zeigen(); }); });
    let ovNote = "";
    if (o) {
      const fremd = o.villages.filter(v => v.id != null && spielerName(v.owner) !== name).length, ohne = o.villages.filter(v => v.id == null).length;
      ovNote = plural(o.villages.length, "Dorf", "Dörfer") + " gelesen" + (ohne ? ", " + ohne + " nicht in den Weltdaten" : "") +
        (fremd ? ", " + fremd + " gehören laut Weltdaten jemand anderem" : "") + (o.errors.length ? "; " + o.errors[0] : "") +
        (s.ausPlaner ? ". Aus dem Angriffsplaner übernommen: haben sich seine Truppen seitdem geändert, die aktuelle Übersicht einfügen." : "");
    }
    const fen = K.parseFenster(s.fenster);
    const fta = el("textarea", "ap-ta klein"); fta.spellcheck = false; fta.value = s.fenster;
    fta.placeholder = "14.11.2026 06:00 bis 09:00\n13.11.2026 18:00 bis 23:00";
    if (fen.fehler.length) fta.classList.add("falsch");
    fta.dataset.k = "fen:" + name;
    fta.addEventListener("change", () => { if (s.fenster === fta.value) return; s.fenster = fta.value; s.fensterAusPlaner = false; speichern(); spaeter(zeigenFake); });
    const soll = eingabe("n", s.soll, v => { s.soll = v; speichern(); }, {type: "number", min: 0, max: 100000, placeholder: String(eig.filter(x => x.art === "fake").length), "data-k": "soll:" + name});
    soll.setAttribute("aria-label", "Fakes insgesamt für " + name);
    const rm = eingabe("n", s.rammenMax, v => { s.rammenMax = v; speichern(); }, {type: "number", min: 0, max: 50, placeholder: "1", "data-k": "rm:" + name});
    const ovWarn = o ? o.errors.length || ovNote.includes("jemand") : parseInt(s.soll, 10) > 0;
    f.append(feld("Truppenübersicht", ta, el("span", ovWarn ? "ap-warn" : "ap-note", ovNote || "Ohne Übersicht keine neuen Fakes für diesen Spieler: hier einfügen (Übersichten › Truppen) oder vorher im Angriffsplaner.")),
      feld("Abschickzeiträume (für zusätzliche Fake-Sitzungen)", fta, el("span", fen.fehler.length ? "ap-warn" : "ap-note", fen.fehler[0] || (s.fensterAusPlaner ? "Aus dem Angriffsplaner übernommen. " : "") + "Je Zeile ein Zeitraum. Leer: nur in seinen Sitzungen aus dem Plan.")),
      feld("Fakes insgesamt (alte und neue)", soll, el("span", "ap-note", "Leer: nicht aufstocken.")),
      feld("Rammen je Fake höchstens", rm, el("span", "ap-note", "Katapulte gehen vor; leer: 1.")));
    k.append(f);
    if (r) {
      const ul = el("ul", "ap-list");
      if (r.soll) {
        const li = el("li", r.ist < r.soll ? "warn" : null, r.vorher + " Fakes im Plan, jetzt " + r.ist + " von " + r.soll + " gewünscht" + (r.ist > r.vorher ? " (" + (r.ist - r.vorher) + " neu)" : ""));
        ul.append(li);
        const g = r.grund;
        if (g && g.keineDoerfer) ul.append(el("li", "warn", r.doerfer.gesamt ? "Kein Dorf seiner Übersicht steht mit Punkten in den Weltdaten, deshalb keine neuen Fakes." : "Keine Truppenübersicht, deshalb keine neuen Fakes. Übersicht oben einfügen und noch einmal aufstocken."));
        else if (g) ul.append(el("li", "warn", "Grenze: " + [g.truppen && plural(g.truppen, "Dorf", "Dörfer") + " ohne Katapulte oder Rammen mit Spähern für einen weiteren Fake",
          g.sitzungen && plural(g.sitzungen, "Dorf", "Dörfer") + " ohne Ziel, das zeitlich in seine Sitzungen passt" + (s.fenster.trim() ? "" : " (Abschickzeiträume eintragen für zusätzliche Fake-Sitzungen)"),
          g.ziele && plural(g.ziele, "Dorf hat", "Dörfer haben") + " schon alle Ziele"].filter(Boolean).join(", ")));
        if (r.extra.length) ul.append(el("li", null, "Zusätzliche Fake-Sitzungen: " + r.extra.map(e => zeitKurz(e.von).slice(0, 12) + " bis " + zeitKurz(e.bis).slice(7, 12) + " (" + e.n + " Fakes)").join(", ")));
      }
      const d = r.doerfer;
      if (d.gesamt) ul.append(el("li", null, "Dörfer laut Übersicht: " + d.gesamt + ", davon " + d.faehig + " können noch faken" +
        [d.belagerung && d.belagerung + " ohne Katapult oder Ramme", d.spaeher && d.spaeher + " ohne Späher", d.limit && d.limit + " unter dem Fakelimit",
         d.punkte && d.punkte + " ohne Dorfpunkte", d.unbekannt && d.unbekannt + " nicht in den Weltdaten"].filter(Boolean).map(x => ", " + x).join("")));
      k.append(ul);
    }
    au.append(k);
  });
  // weiteren Spieler dazunehmen (ohne Befehle im Plan: nur zusätzliche Fake-Sitzungen in seinen Zeiträumen)
  const dz = el("div", "ap-row"), dIn = eingabe("", "", () => {}, {type: "search", placeholder: "Name", autocomplete: "off"});
  dIn.setAttribute("list", "au-spieler"); dIn.style.width = "16em";
  const dl = el("datalist"); dl.id = "au-spieler";
  if (P) P.rows.slice().sort((a, b) => b[pIdx.points] - a[pIdx.points]).slice(0, 3000).forEach(r => { const o = el("option"); o.value = r[pIdx.name]; dl.append(o); });
  const dB = el("button", "tw", "Spieler dazunehmen"); dB.type = "button";
  dB.addEventListener("click", () => {
    const n = dIn.value.trim();
    if (!n || !P || !P.rows.some(r => r[pIdx.name] === n) || namen.includes(n)) return;
    S.dazu.push(n); sp(n); speichern(); zeigenFake();
  });
  dz.append(el("span", "ap-note", "Weiterer Spieler ohne Befehle im Plan (bekommt nur zusätzliche Fake-Sitzungen in seinen Zeiträumen):"), dIn, dl, dB);
  au.append(dz);
  const los = el("div", "ap-row");
  const b = el("button", "tw", "Fakes aufstocken"); b.type = "button";
  b.addEventListener("click", () => {
    if (!namen.some(n => parseInt(sp(n).soll, 10) > 0)) { meld.textContent = "Bei mindestens einem Spieler „Fakes insgesamt“ eintragen."; meld.className = "ap-warn"; return; }
    S.aktiv = true; speichern(); rechnen();
  });
  const zurueck = el("button", "tw", "Zurücksetzen: ohne neue Fakes"); zurueck.type = "button"; zurueck.disabled = !NEU;
  zurueck.addEventListener("click", () => { S.aktiv = false; NEU = null; speichern(); zeigenFake(); });
  const wuerfel = el("button", "tw", "Neu würfeln"); wuerfel.type = "button"; wuerfel.disabled = !NEU || !!NEU.fehler;
  wuerfel.title = "Gleichwertige Verteilung neu auslosen";
  wuerfel.addEventListener("click", () => { S.seed = (S.seed % 100000) + 1; speichern(); rechnen(); });
  const meld = el("span", "ap-note");
  if (NEU && NEU.fehler) { meld.textContent = NEU.fehler; meld.className = "ap-warn"; }
  else if (NEU) {
    const ohne = namen.filter(n => parseInt(sp(n).soll, 10) > 0 && !UEB.get(n));
    meld.textContent = "Berechnet " + hmf.format(new Date()) + " Uhr; die Abschickzeiten beginnen frühestens eine Minute nach dem Berechnen." +
      (ohne.length ? " Ohne Truppenübersicht: " + ohne.join(", ") + "." : "");
    if (ohne.length) meld.className = "ap-warn";
  }
  los.append(b, zurueck, wuerfel, meld);
  au.append(los);
  if (NEU && NEU.warnings && NEU.warnings.length) { const ul = el("ul", "ap-list"); NEU.warnings.forEach(w => ul.append(el("li", "warn", w.text))); au.append(ul); }

  /* Sitzungen je Spieler (alte und neue Befehle) */
  const sitz = el("details", "au-det");
  sitz.append(el("summary", null, "Abschicksitzungen je Spieler (Offs, AGs und Fakes, alte und neue)"));
  namen.forEach(n => {
    const ss = sitzungen(PLAN.items.filter(x => x.spieler === n).concat(neu.filter(x => x.spieler === n)));
    if (!ss.length) return;
    const ul = el("ul", "au-sitz");
    ss.forEach(z => ul.append(el("li", null, zeitKurz(z.von).slice(0, 12) + " bis " + zeitKurz(z.bis).slice(7, 12) + ": " +
      [z.off && plural(z.off, "Off", "Offs"), z.ag && plural(z.ag, "AG", "AGs"), z.fake && plural(z.fake, "Fake", "Fakes") + (z.neu ? " (davon " + z.neu + " neu)" : "")].filter(Boolean).join(", "))));
    sitz.append(el("strong", null, n), ul);
  });

  /* je Plan getrennt: Export und Tabelle (Dennis 13.11.2026 17:20); neue Fakes im Plan ihres Spielers */
  const bloecke = [];
  PLAN.je.map((j, i) => i).concat(neu.some(f => f.plan < 0) ? [-1] : []).forEach(i => {
    if (i >= 0 && !PLAN.je[i]) return;
    const a = alle.filter(x => x.plan === i), n = neu.filter(x => x.plan === i);
    if (!a.length) return;
    const pn = [...new Set(a.map(x => x.spieler))];
    const d = el("details", "au-det au-planblock"); d.open = true;
    d.append(el("summary", null, planLabel(i) + ": " + (a.length - n.length) + " Fakes" + (n.length ? ", " + n.length + " neu" : "")));
    const ausw = [[pn.length > 1 ? "Ganzer Plan" : (pn[0] || "Plan"), [["Alle Fakes", a, dateiPlan(i) + "_fakes"], ["nur neue", n, dateiPlan(i) + "_fakes_neu"]]]];
    if (pn.length > 1) pn.forEach(s0 => ausw.push([s0, [["Fakes", a.filter(x => x.spieler === s0), dateiPlan(i) + "_fakes_" + dateiTeil(s0)], ["nur neue", n.filter(x => x.spieler === s0), dateiPlan(i) + "_fakes_neu_" + dateiTeil(s0)]]]));
    d.append(exportBox(ausw, planMeta(i)), befehlsTabelle(a));
    bloecke.push(d);
  });
  if (!bloecke.length) bloecke.push(el("p", "empty", "Keine Fakes in den Plänen."));
  box.replaceChildren(...[pruefListe(alle, true), au, sitz, formatZeile("fake")].concat(bloecke).filter(Boolean));
}
function zeigen() { zeigenPlan(); zeigenKern(); zeigenFake(); }
function rechnen() {
  const b = $("fake");
  b.prepend(el("p", "ap-note", "Rechne …"));
  setTimeout(() => { aufstocken(); zeigen(); }, 20);
}

/* ---------- Bedienung ---------- */
$("plan-dazu").addEventListener("click", () => { S.texte.push(""); S.namen.push(""); speichern(); planFelder(); zeigenPlan(); const t = $("plaene").querySelectorAll("textarea"); t[t.length - 1].focus(); });
$("plan-leeren").addEventListener("click", () => {
  // „Alle leeren“ leert auch die Befehlsübersichten (Dennis 07.12.2026 11:14: sonst blieb eine alte zum neuen Plan stehen);
  // „Wiederherstellen“ bringt sie mit dem Plan zurück
  inPapierkorb(S.texte.map((t, i) => ({text: t, name: S.namen[i] || "", pos: i})), befehleStand());
  S.texte = [""]; S.namen = [""]; S.zeiten = {}; S.begleit = {};
  befehleLeeren();
  planGeaendert(); planFelder();
});
/* Stand als Datei (Dennis 07.12.2026 11:57, wie „Planung speichern“ im Planer): Pläne mit Namen, Befehlsübersichten,
   angepasste Zeiten, Begleitschutz, Einstellungen. Laden ersetzt den Stand; der bisherige liegt dann unter „Entfernt“. */
const STAND_ART = "karte259-dsu-config";
$("stand-speichern").addEventListener("click", () => {
  const t = new Date(), z = n => String(n).padStart(2, "0");
  const name = "dsu_config_" + WELT + "_" + t.getFullYear() + "-" + z(t.getMonth() + 1) + "-" + z(t.getDate()) + "_" + z(t.getHours()) + z(t.getMinutes()) + ".json";
  const S2 = Object.assign({}, S, {papierkorb: []});
  const url = URL.createObjectURL(new Blob([JSON.stringify({art: STAND_ART, v: 1, welt: WELT, gespeichert: t.toISOString(), S: S2})], {type: "application/json"}));
  const a = el("a"); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  const n = S.texte.filter(x => x.trim()).length;
  $("plan-note").textContent = "Gespeichert als " + name + ": " + plural(n, "Plan", "Pläne") + (PLAN ? " mit " + plural(PLAN.items.length, "Befehl", "Befehlen") : "") + ", Befehlsübersichten, Zeiten und Begleitschutz.";
});
$("stand-laden").addEventListener("click", () => $("stand-datei").click());
$("stand-datei").addEventListener("change", e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!f) return;
  f.text().then(txt => {
    let d = null;
    try { d = JSON.parse(txt); } catch (err) { d = null; }
    if (!d || d.art !== STAND_ART || d.v !== 1 || !d.S || typeof d.S !== "object" || !Array.isArray(d.S.texte)) { $("plan-note").textContent = "Keine gespeicherte DS Ultimate Config: " + f.name; return; }
    inPapierkorb(S.texte.map((t, i) => ({text: t, name: S.namen[i] || "", pos: i})),
      {gemeinsam: S.befehle, je: Object.assign({}, S.befehleJe), frei: S.befehleFrei.slice()});
    const neu = Object.assign({}, d.S, {papierkorb: S.papierkorb});
    try { localStorage.setItem(SPEICHER, JSON.stringify(neu)); } catch (err) { $("plan-note").textContent = "Speicher des Browsers voll oder gesperrt"; return; }
    location.reload();
  }).catch(() => { $("plan-note").textContent = "Datei nicht lesbar: " + f.name; });
});
$("plan-datei-knopf").addEventListener("click", () => $("plan-datei").click());
$("plan-datei").addEventListener("change", e => {
  const files = [...(e.target.files || [])];
  e.target.value = "";
  if (!files.length) return;
  Promise.all(files.map(f => f.text())).then(texte => {
    // leere Felder zuerst füllen, dann anhängen; Dateiname als Name des Plans
    texte.forEach((t, j) => {
      let i = S.texte.findIndex(x => !x.trim());
      if (i < 0) { S.texte.push(""); S.namen.push(""); i = S.texte.length - 1; }
      S.texte[i] = String(t || ""); if (!S.namen[i]) S.namen[i] = files[j].name.replace(/\.(json|txt)$/i, "");
    });
    planGeaendert(); planFelder();
  });
});
// neue Befehlsübersicht: AGs gleich an die zuletzt ankommenden laufenden Offs angleichen (Dennis 13.11.2026 19:56, Regel seit
// 14.11.2026 03:25), auch wenn nur laufende Offs ohne Plan-Befehl auf AG-Ziele drin sind (02:38)
function befehleNeu() {
  speichern();
  spaeter(() => { einlesen(); if (BEF && (BEF.zugeordnet || laufendAufAG().length)) zeitenAendern("angleichen", true); else { if (S.aktiv) aufstocken(); zeigen(); } });
}
$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });

/* ---------- Start ---------- */
(async function () {
  laden();
  planFelder();
  $("kern").replaceChildren(el("p", "empty", "Lade Weltdaten …"));
  const lade = n => loadData(n).catch(() => null);
  const [players, villages, ids, units, angriff] = await Promise.all(["players", "villages", "dorf_ids", "units", "angriff"].map(lade));
  if (!players || !villages) { $("kern").replaceChildren(el("p", "ap-warn", "Weltdaten nicht verfügbar.")); return; }
  P = players; V = villages;
  pIdx = Object.fromEntries(P.fields.map((f, i) => [f, i]));
  IDS = ids && ids.ids && ids.ids.length === V.rows.length ? ids.ids : null;
  V.rows.forEach((r, i) => { byXY.set(r[0], i); if (IDS) byId.set(IDS[i], i); });
  W = K.makeWorld(units, angriff);
  SPALTEN = units && units.units ? units.units.map(u => u.id).concat(["militia"]) : undefined;
  if (angriff && angriff.world) WELT = angriff.world;
  einlesen();
  if (S.aktiv && PLAN) aufstocken();
  zeigen();
  // aus dem Angriffsplaner „AGs nachjustieren“ (03.12.2026): nach dem Aufbau zum Abschnitt springen
  if (location.hash) { const z = document.getElementById(location.hash.slice(1)); if (z) z.scrollIntoView(); }
})();
