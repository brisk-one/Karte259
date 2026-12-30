/* Reiter „AG-Planer“ (Dennis 18.12.2026 04:52): Ziele und Truppenübersicht einfügen, AGs einzeln oder als 2er-/4er-Train,
   Export für DS-Ultimate nach Abschickzeit. Gerechnet wird in ag-core.js. Aufbau wie der Deffplaner (deff-seite.js),
   ag.html lädt es erst nach dem Freischalten. */
const K = window.Angriff, So = window.Sortieren, A = window.AG;
const SPEICHER = "k259-ag";
const EINHEIT = {spear: "Speer", sword: "Schwert", axe: "Axt", archer: "Bogen", spy: "Späher", light: "LKav", marcher: "BBogen",
                 heavy: "SKav", ram: "Ramme", catapult: "Katapult", knight: "Paladin", snob: "AG"};
const MODI = [["einzeln", "Einzeln", "jedes AG eines Dorfs auf ein anderes Ziel"], ["zug2", "2er-Train", "je 2 AGs eines Dorfs zusammen"],
              ["zug4", "4er-Train", "je 4 AGs eines Dorfs zusammen"], ["laufzeit", "Nach Laufzeit", "bei kurzer Laufzeit als Train, darüber einzeln"]];
/* Versandart je Spieler (Dennis 30.12.2026 15:09), leer: wie in Abschnitt 1 */
const VERSAND = [["", "wie in Abschnitt 1"], ["einzeln", "einzeln"], ["zug2", "als 2er-Trains"], ["zug4", "als 4er-Trains"], ["laufzeit", "nach Laufzeit"]];
/* Einstellungen mit sichtbarer Erklärung (Dennis 30.12.2026 17:24 „ich benötige immer den Kontext zu den jeweiligen Optionen“):
   [Name, [[Schlüssel, Einheit], …], Erklärung]; Schlüssel mit „?“ am Ende ist ein Häkchen. */
const CFG = [
  ["Alle AGs verplanen", [["alle?", ""]], () => "Hat Vorrang vor den Grenzen der Versandart. Was nicht hineinpasst, geht mit längeren 4er-Trains auf freie Ziele, im Abschickplan markiert. AGs, die kein Ziel mehr voll machen können, bleiben im Dorf und stehen mit Grund über dem Plan."],
  ["AGs je Ziel", [["agsJeZiel", "AGs"]], () => "Genau so viele AGs laufen am Ende auf jedes geplante Dorf, bereits laufende zählen mit. Mehr werden es nur mit AG-Spam. Alle kommen vom selben Spieler."],
  ["Begleitschutz je AG", [["begleitAxt", "Äxte"]], () => "Höchstens so viele Äxte gehen mit, ersatzweise halb so viele LKav oder SKav. Reicht das nicht, etwa in Deff-Dörfern, folgen Schwert, Bogen und im Notfall Katapulte. Ist auch das zu wenig, bekommen alle AGs des Dorfs gleich viel."],
  ["Warnung unter", [["begleitMin", "Äxten"]], () => "Hat ein AG weniger Begleitschutz, wird es im Abschickplan markiert. Gegen ein leeres Dorf mit Wall 0 genügen rechnerisch 3 Äxte."],
  ["AG nach der letzten Off", [["nachOffMs", "ms"]], () => "So lange nach der letzten laufenden Off kommt das erste AG an."],
  ["Abstand zwischen AGs", [["abstandMs", "ms"]], () => "Abstand der Ankunft, wenn AGs aus verschiedenen Dörfern auf dasselbe Ziel laufen. Innerhalb eines Trains gibt das Spiel " + (W && W.attack_gap_ms || 200) + " ms vor."],
  ["Abschick frühestens in", [["vorlaufMin", "Minuten"]], () => "Zeit nach dem Berechnen, die zum Exportieren bleibt. AGs, die früher losmüssten, werden nicht verplant."],
  ["Pause beim Abschicken", [["versatzS", "Sekunden"]], () => "Mindestabstand zwischen zwei Befehlen desselben Spielers, damit nie zwei in derselben Sekunde losmüssen. Ein Train zählt als ein Befehl."],
  ["Vergessene AGs höchstens", [["nachSpaetMin", "Minuten"]], () => "So lange nach der letzten Off darf ein nachgeplantes AG höchstens ankommen (Vorschläge in Abschnitt 7). Je später, desto eher steht wieder Deff im Dorf."],
  ["Off mit den AGs schicken", [["offSplit?", ""]], () => "Verteilt die gesamten Off-Truppen eines Dorfs gleichmäßig auf seine AGs, statt nur Begleitschutz mitzugeben. Aus Deff-Dörfern geht die SKav mit, fehlender Begleitschutz wird aufgefüllt."],
  ["AG-Spam", [["spam?", "bis"], ["spamMax", "AGs je Ziel"]], () => "Bleiben AGs übrig, gehen sie zusätzlich auf Ziele, die ihre volle Zahl schon haben, höchstens bis zu dieser Zahl."]];
const CFG_CLEAN = [
  ["Wall im Zieldorf", [["wall", ""]], () => "Wallstufe, bevor die erste Off ankommt."],
  ["Volle Deff", [["deffSpeer", "Speer"], ["deffSchwert", "Schwert"]], () => "Diese Truppen nimmt der Planer an, wenn er prüft, ob ein Dorf auch mit voller Deff leer wird."],
  ["Angriff gilt als Off ab", [["offAb", "BH"]], () => "Bauernhofplätze der Off-Truppen im Angriff. Was darunter liegt, gilt als Fake; in Abschnitt 2 ist das je Angriff umstellbar."]];
const NUR = [["alle", "alle Dörfer"], ["off", "mindestens bei einer Off im Dorf clean"], ["deff", "auch bei voller Deff clean"]];
/** Eine Einstellung als Zeile: Name, Felder, Erklärung. */
function optZeile(name, felder, text, extra) {
  const z = el("div", "ag-opt"), f = el("span", "ag-opt-feld"), t = el("span", "ap-note", text);
  f.append(...felder); if (extra) t.append(" ", el("b", null, extra));
  z.append(el("b", null, name), f, t); return z;
}
const leererPlan = () => ({fremd: [], bereich: {}, dorfseiten: [], befehle: "", ziele: "", ankunft: "", seiten: "", keinOff: [], dochOff: [], tr: [], fest: {}, nach: {}});
/* Friedenszeit Silvester 2026 laut Ankündigung im Spiel (Dennis 30.12.2026 18:17): Frieden ab 31.12. 10:00, Ende zufällig zwischen 01.01.
   17:30 und 18:30, hier das späteste; vom 31.12. 16:00 bis 01.01. 16:00 lassen sich keine Angriffe schicken. */
const VORGABE = {modus: "zug4", alle: true, ohneNacht: true, schutzVon: "31.12.2026 10:00", schutzBis: "01.01.2027 18:30", sendeVon: "31.12.2026 16:00", sendeBis: "01.01.2027 16:00"};
let S = Object.assign(leererPlan(), {sortierung: "x", cfg: Object.assign({}, VORGABE)});
let P = null, pIdx = {}, V = null, IDS = null, W = null, SPALTEN, WELT = "de259", JOIN = null;
const byXY = new Map();
let ERG = null;

function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (d && typeof d === "object") S = Object.assign(S, d, {cfg: Object.assign({}, VORGABE, d.cfg, d.cfg && d.cfg.schutzBis === "02.01.2027 00:00" ? {schutzBis: VORGABE.schutzBis} : {})});
  } catch (e) { /* Speicher gesperrt oder kaputt: leer */ }
  if (typeof S.seiten !== "string") S.seiten = "";
  if (typeof S.befehle !== "string") S.befehle = "";
  if (!Array.isArray(S.dorfseiten)) S.dorfseiten = [];
  if (!S.bereich || typeof S.bereich !== "object") S.bereich = {};
  if (!Array.isArray(S.fremd)) S.fremd = [];
  if (S.seiten.trim()) {          // altes Dorfseiten-Feld übernehmen; stand dort die Befehlsübersicht, kommt sie ins Befehlsfeld
    const alt = A.leseDorfseiten(S.seiten);
    if (alt.length) dorfDazu(alt); else if (!S.befehle.trim()) S.befehle = S.seiten;
    S.seiten = "";
  }
  if (!Array.isArray(S.keinOff)) S.keinOff = [];
  if (!Array.isArray(S.dochOff)) S.dochOff = [];
  if (!Array.isArray(S.tr)) S.tr = [];
  if (!S.fest || typeof S.fest !== "object") S.fest = {};
  if (!S.nach || typeof S.nach !== "object") S.nach = {};
  S.tr = S.tr.filter(t => t && typeof t.text === "string").map(t => ({name: String(t.name || ""), text: t.text, ags: t.ags && typeof t.ags === "object" ? t.ags : {},
    versand: t.versand && typeof t.versand === "object" ? t.versand : {}}));
  // bis 30.12.2026 gab es nur eine Truppenübersicht; der Name kommt mit den Weltdaten dazu (namenErgaenzen)
  if (typeof S.truppen === "string" && S.truppen.trim() && !S.tr.length) S.tr = [{name: "", text: S.truppen, ags: {}, versand: {}}];
  delete S.truppen;
}
/** Gelesene Dorfseiten übernehmen; eine neue Seite zum selben Ziel ersetzt die alte. */
function dorfDazu(seiten) {
  const neu = new Set(seiten.map(x => koord(x.t)));
  S.dorfseiten = S.dorfseiten.filter(x => !neu.has(koord(x.t))).concat(seiten);
}
function speichern() { try { localStorage.setItem(SPEICHER, JSON.stringify(S)); } catch (e) { /* ohne Speicher */ } }
const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
const koord = d => d.x + "|" + d.y;
const zeit = ms => { const t = K.fmtZeit(ms, true); return t.slice(0, 6) + " " + t.slice(11); };
const spielerName = p => p >= 0 && P && P.rows[p] ? P.rows[p][pIdx.name] : "Barbaren";
/** Besitzer eines Dorfs: {name, points, days}, null bei Barbaren, undefined wenn das Dorf in den Weltdaten fehlt. */
function wer(x, y) {
  const i = byXY.get(x * 1000 + y);
  if (i == null || !P) return undefined;
  const p = V.rows[i][1];
  return p >= 0 && P.rows[p] ? {name: P.rows[p][pIdx.name], points: P.rows[p][pIdx.points], days: JOIN ? JOIN[p] : null} : null;
}
/** Spieler, dem die meisten dieser Dörfer gehören, sonst null. */
function besitzer(orte) {
  const m = new Map();
  orte.forEach(o => { const w = wer(o.x, o.y); if (w) { if (!m.has(w.name)) m.set(w.name, {w, n: 0}); m.get(w.name).n++; } });
  return [...m.values()].sort((a, b) => b.n - a.n).map(e => e.w)[0] || null;
}
/** Truppenübersicht lesen, je Text nur einmal. */
const GELESEN = new Map();
function lies(text) {
  if (!GELESEN.has(text)) { if (GELESEN.size > 30) GELESEN.clear(); GELESEN.set(text, A.leseTruppen(text, SPALTEN, (x, y) => { const i = byXY.get(x * 1000 + y); return i != null ? V.rows[i][2] : null; })); }
  return GELESEN.get(text);
}
/** Alle eingelesenen Befehle (Angriffe, Rückkehrer, Unterstützungen) aller Spieler, je Stand der Eingaben nur einmal gelesen. */
let BEFEHLE = {key: null, liste: []};
function alleBefehle() {
  const key = [S.befehle, ...S.fremd.map(f => f.text)].join("\u0000");
  if (BEFEHLE.key !== key) BEFEHLE = {key, liste: key.split("\u0000").flatMap(t => t.trim() ? K.parseBefehleAlle(t, Date.now(), SPALTEN).befehle : [])};
  return BEFEHLE.liste;
}
/** Truppen eines Spielers zum Verplanen: wie gelesen, bei der Stammesübersicht ohne das, was laut Befehlen unterwegs ist. */
function standVon(t) {
  const g = lies(t.text);
  if (!g.stamm) return g;
  const abzug = A.ohneUnterwegs(g.villages, alleBefehle(), g.stand);
  return Object.assign({}, g, {villages: abzug.villages, abzug});
}
const zielText = t => { const i = byXY.get(t.x * 1000 + t.y); return koord(t) + (i != null ? " (" + spielerName(V.rows[i][1]) + ")" : ""); };
const idVon = (x, y) => { const i = byXY.get(x * 1000 + y); return i != null && IDS ? IDS[i] : null; };
const truppen = u => K.UNITS.filter(x => x !== "snob" && u[x] > 0).map(x => nf.format(u[x]) + " " + EINHEIT[x]).join(", ");

async function kopieren(text, btn, n) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
    ta.remove();
  }
  const m = el("span", "ap-done", ok ? " kopiert (" + plural(n, "Befehl", "Befehle") + ")" : " Kopieren nicht möglich");
  btn.after(m);
  setTimeout(() => m.remove(), 2500);
}
function herunterladen(text, name) {
  const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  const a = el("a"); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function tabelle(kopf, zeilen) {
  const t = el("table", "df-tab"), th = el("tr"), tb = el("tbody");
  kopf.forEach(k => th.append(el("th", null, k)));
  zeilen.forEach(({zellen, cls}) => {
    const tr = el("tr", cls || null);
    zellen.forEach(c => { const td = el("td"); if (c instanceof Node) td.append(c); else td.textContent = c; tr.append(td); });
    tb.append(tr);
  });
  const kp = el("thead"); kp.append(th); t.append(kp, tb);
  const d = el("div", "ap-scroll"); d.append(t);
  return d;
}

/* ---------- Bereich und Sortierung (Dennis 18.12.2026 05:44) ----------
   Grenzen für X und Y (von/bis, leer = offen): nur Ziele im Bereich kommen aus den laufenden Befehlen in den Plan. */
const GRENZE = [["xMin", "X von"], ["xMax", "bis"], ["yMin", "Y von"], ["yMax", "bis"]];
const grenze = k => { const v = S.bereich[k]; return v === "" || v == null || !Number.isFinite(+v) ? null : +v; };
const imBereich = s => {
  const [a, b, c, d] = ["xMin", "xMax", "yMin", "yMax"].map(grenze);
  return (a == null || s.t.x >= a) && (b == null || s.t.x <= b) && (c == null || s.t.y >= c) && (d == null || s.t.y <= d);
};
const letzte = s => s.befehle.length ? s.befehle[s.befehle.length - 1].arrivalMs : 0;
const SORT = {x: (a, b) => a.t.x - b.t.x || a.t.y - b.t.y, y: (a, b) => a.t.y - b.t.y || a.t.x - b.t.x,
              offs: (a, b) => b.befehle.length - a.befehle.length || a.t.x - b.t.x, zeit: (a, b) => letzte(a) - letzte(b)};
function bereichFelder() {
  const box = $("bereich");
  box.replaceChildren(el("b", null, "Bereich"), ...GRENZE.map(([k, lab]) => {
    const l = el("label", null, lab + " "), i = el("input", "df-in");
    i.type = "number"; i.min = 0; i.max = 999; i.placeholder = "offen"; i.style.width = "5.5em"; i.value = S.bereich[k] != null ? S.bereich[k] : "";
    i.addEventListener("input", () => { S.bereich[k] = i.value; speichern(); spaeter(() => { rechnen(); zeigen(); }); });
    l.append(i); return l;
  }));
  const l = el("label", null, "Sortierung "), sel = el("select");
  [["x", "nach X"], ["y", "nach Y"], ["offs", "meiste Offs zuerst"], ["zeit", "nach letzter Off"]].forEach(([v, t]) => sel.append(new Option(t, v)));
  sel.value = SORT[S.sortierung] ? S.sortierung : "x";
  sel.addEventListener("change", () => { S.sortierung = sel.value; speichern(); rechnen(); zeigen(); });
  l.append(sel);
  const w = el("button", "tw", "Bereich leeren"); w.type = "button";
  w.addEventListener("click", () => { S.bereich = {}; speichern(); bereichFelder(); rechnen(); zeigen(); });
  box.append(l, w, el("span", "ap-note", "", ));
  box.lastChild.id = "bereich-note";
}

/* ---------- Rechnen ---------- */
/* Der Plan ändert sich nur mit „Neu berechnen“ (Dennis 30.12.2026 16:08 und 20:41). rechnen() liest die Eingaben für Abschnitt 2 bis 4 neu
   und behält den letzten Plan; rechnen(true) plant neu. jetzt: Zeitpunkt, nur beim Wiederherstellen nach dem Laden. */
function rechnen(neu, jetzt) {
  const now = jetzt || Date.now(), ank = A.parseZeit(S.ankunft, now);
  const z = A.leseZiele(S.ziele, ank, now), bef = S.befehle.trim() ? K.parseBefehle(S.befehle, now, SPALTEN) : {befehle: [], fehler: []};
  // andere Spieler (Dennis 18.12.2026 05:50): ihre Befehlsübersichten zählen wie die eigene
  const fremd = S.fremd.map(f => K.parseBefehle(f.text, now, SPALTEN).befehle.map(b => Object.assign({}, b, {von: Object.assign({}, b.von, {name: f.name})})));
  const alle = A.seitenZusammen(A.seitenAusBefehle(bef.befehle), ...fremd.map(A.seitenAusBefehle), A.leseDorfseiten(S.befehle, now), S.dorfseiten);
  const seiten = alle.filter(imBereich).sort(SORT[S.sortierung] || SORT.x);
  // Offs, die im Angriffsschutz ankommen, zählen nicht: weder für die Ankunft des AGs noch für die Prognose
  const seitenPlan = seiten.map(s => Object.assign({}, s, {befehle: A.ohneSchutz(s.t, s.befehle, S.cfg, wahl())}));
  z.ziele = A.zieleMitOffs(z.ziele, seitenPlan, S.keinOff, S.cfg, S.dochOff);
  // Clean-Prognose je Ziel mit laufenden Angriffen; auf Dorfseiten fehlt die Herkunft, dort gilt der eigene Spieler als Angreifer
  const alleSp = S.tr.map(t => Object.assign({name: t.name, ags: t.ags, versand: t.versand}, standVon(t)));
  const spieler = alleSp.filter(x => !istFest(x.name)), fest = festZuege();          // feste Pläne werden nicht neu gerechnet
  const ich = besitzer(bef.befehle.map(b => b.von)) || (alleSp.length ? besitzer(alleSp[0].villages) : null);
  const je = new Map(seitenPlan.map(x => [koord(x.t), x])), w = wahl();
  z.ziele.forEach(x => { const i = byXY.get(x.t.x * 1000 + x.t.y); x.punkte = i != null ? V.rows[i][2] : null; });
  z.ziele.forEach(x => { const st = je.get(koord(x.t)); if (st && st.befehle.length) x.prognose = A.prognose(x.t, st.befehle, S.cfg, {wer, ich, wahl: w, world: W}); });
  const eigene = alleSp.flatMap(x => x.villages), mitZiel = z.ziele.some(x => x.ankunft != null);
  // Ziele nach dem neuesten Stand ohne Verteilung, für die Vorschläge zu vergessenen AGs
  const frisch = mitZiel ? A.planen({ziele: z.ziele, spieler: [], world: W, now: Date.now(), cfg: S.cfg, wer, eigene}).ziele : [];
  const basis = {ank, z, seiten, alle, bef, fremd, frisch, gelesen: now};
  if (!neu) { ERG = Object.assign({now: null, spieler: [], plan: null, eingabe: null, varianten: {}, stand: null}, ERG || {}, basis); return; }
  const eingabe = {ziele: z.ziele, spieler, world: W, now, cfg: S.cfg, wer, fest, eigene}, plan = mitZiel ? A.planen(eingabe) : null;
  ERG = Object.assign(basis, {now, spieler, plan, eingabe, varianten: {}, stand: kennung()});
}
const wahl = () => ({keinOff: new Set(S.keinOff), dochOff: new Set(S.dochOff)});

/* ---------- Truppenübersichten je Spieler (Dennis 30.12.2026 13:46) ---------- */
/** Übersicht übernehmen: neuer Spieler oder neuer Stand eines vorhandenen. Ergebnis {name, neu, villages} oder {fehler}. */
function truppenDazu(text) {
  const g = lies(text);
  if (!g.villages.length) return {fehler: g.errors.length ? g.errors[0] : "keine Dörfer erkannt (Übersichten › Truppen, Ansicht „Alle“, oder Stamm › Mitglieder › Truppen, Strg+A)"};
  const w = besitzer(g.villages), alt = w ? S.tr.find(t => t.name === w.name) : null;
  if (alt) {
    const laufend = [S.befehle, ...S.fremd.map(f => f.text)].flatMap(t => t.trim() ? K.parseBefehle(t, Date.now(), SPALTEN).befehle : []).filter(b => b.units.snob > 0).map(b => b.von.x * 1000 + b.von.y);
    const vorher = standVon(alt).villages;
    alt.text = text;
    alt.ags = A.agsNachUpdate(alt.ags, vorher, standVon(alt).villages, laufend);
    return {name: alt.name, neu: false, villages: g.villages};
  }
  let name = w ? w.name : "";
  for (let i = S.tr.length + 1; P && !name; i++) if (!S.tr.some(t => t.name === "Spieler " + i)) name = "Spieler " + i;
  S.tr.push({name, text, ags: {}, versand: {}});
  return {name, neu: true, villages: g.villages};
}
/** Übersicht aus der alten Fassung ohne Namen: Spieler nachtragen, sobald die Weltdaten da sind. */
function namenErgaenzen() {
  S.tr.forEach((t, i) => { if (!t.name) { const w = besitzer(lies(t.text).villages); t.name = w ? w.name : "Spieler " + (i + 1); } });
}
/** Felder zu „nach Laufzeit“ für o (S.cfg oder die Versandart eines Spielers): Traingröße, Grenze, darüber. */
function laufzeitFelder(o, neu) {
  const c = A.einstellungen(S.cfg), z = el("span", "ag-lz");
  const wahl = (k, liste, wert) => {
    const s = el("select"); liste.forEach(([v, t]) => s.append(new Option(t, v)));
    s.value = o[k] || wert; s.addEventListener("change", () => { o[k] = s.value; neu(); }); return s;
  };
  const i = el("input", "df-in"); i.type = "number"; i.min = 0; i.max = A.GRENZEN.grenzeH[1]; i.step = 0.5; i.value = o.grenzeH != null && o.grenzeH !== "" ? o.grenzeH : c.grenzeH;
  i.setAttribute("aria-label", "Grenze der Laufzeit in Stunden");
  i.addEventListener("change", () => { o.grenzeH = i.value; neu(ZAHL); });
  const t = el("input", "df-in"); t.type = "number"; t.min = 0; t.max = A.GRENZEN.toleranzMin[1]; t.step = 5; t.value = o.toleranzMin != null && o.toleranzMin !== "" ? o.toleranzMin : c.toleranzMin;
  t.setAttribute("aria-label", "Minuten, die ein voller Train länger laufen darf");
  t.addEventListener("change", () => { o.toleranzMin = t.value; neu(ZAHL); });
  const zl = el("label"), zi = el("input"); zi.type = "checkbox"; zi.checked = o.zweier != null ? !!o.zweier : c.zweier;
  zi.addEventListener("change", () => { o.zweier = zi.checked; neu(); });
  const zh = el("input", "df-in"); zh.type = "number"; zh.min = 0; zh.max = A.GRENZEN.zweierH[1]; zh.step = 0.5; zh.value = o.zweierH != null && o.zweierH !== "" ? o.zweierH : c.zweierH;
  zh.setAttribute("aria-label", "Längste Laufzeit für 2er-Trains als Ausnahme in Stunden");
  zh.addEventListener("change", () => { o.zweierH = zh.value; neu(ZAHL); });
  zl.append(zi, " 2er-Trains als letzte Möglichkeit, höchstens bis"); const ze = el("span", null, " Stunden Laufzeit");
  z.append(wahl("nah", [["zug4", "4er-Trains"], ["zug2", "2er-Trains"]], c.nah), " bis ", i, " Stunden Laufzeit, in Ausnahmefällen bis ", t, " Minuten länger, darüber ", wahl("fern", [["einzeln", "einzeln"], ["zug2", "2er-Trains"]], c.fern), zl, zh, ze);
  return z;
}
const TRAIN = {1: "einzeln", 2: "2er-Trains", 4: "4er-Trains"};
const versandText = v => v.grenze === Infinity ? TRAIN[v.nah] : TRAIN[v.nah] + " bis " + nf1.format(v.grenze / 3600000) + " h Laufzeit" + (v.weit > v.grenze ? " (volle notfalls " + Math.round((v.weit - v.grenze) / 60000) + " min länger)" : "") + ", darüber " + TRAIN[v.fern] + (v.zweier && v.fern === 1 && v.nah === 4 && v.zweierMax > 0 ? ", zur Not 2er-Trains bis " + nf1.format(v.zweierMax / 3600000) + " h" : "");
/** Zeile „AGs schicken“ in der Karte eines Spielers. */
function versandZeile(t) {
  const row = el("div", "ap-row"), l = el("label", null, "AGs schicken "), s = el("select"), extra = el("span");
  const neu = anstossen;
  VERSAND.forEach(([v, x]) => s.append(new Option(x, v)));
  s.value = t.versand.modus || "";
  const zeig = () => extra.replaceChildren(...(s.value === "laufzeit" ? [laufzeitFelder(t.versand, neu)] : []));
  s.addEventListener("change", () => { t.versand.modus = s.value; zeig(); neu(); });
  zeig(); l.append(s); row.append(l, extra);
  return row;
}
/** Karten je Spieler: Kopfzeile, Versandart, Tabelle mit der AG-Zahl je Dorf. */
const TR_OFFEN = new Map();
let TR_GEZEIGT = "";
/** Alle Eingaben, die den Plan ändern; feste Pläne und Vorschläge gehören nicht dazu. */
const kennung = () => JSON.stringify(Object.assign({}, S, {fest: 0, nach: 0, sortierung: 0, cfg: A.einstellungen(S.cfg)}));
const PLANSPEICHER = "k259-ag-plan";
/** Neu berechnen: angekreuzte feste Pläne aufheben, planen, Stand für das nächste Laden merken. */
function neuPlanen() {
  Object.values(S.fest).forEach(f => { if (f.neu) { f.aktiv = false; delete f.neu; } });
  rechnen(true); speichern();
  try { localStorage.setItem(PLANSPEICHER, JSON.stringify({now: ERG.now, S, zuege: planZuege()})); } catch (e) { try { localStorage.removeItem(PLANSPEICHER); } catch (e2) { /* ohne Speicher */ } }
}
/** Der gerechnete Plan je Spieler als Züge. */
const planZuege = () => Object.fromEntries((ERG.plan ? ERG.plan.spieler : []).filter(sp => sp.befehle.length).map(sp => [sp.name, alsZuege(sp.name, A.alsTrains(sp.befehle))]));
/** Nach dem Laden: den letzten Plan mit seinen damaligen Eingaben und seiner Uhrzeit wiederherstellen, dann die heutigen Eingaben lesen. */
function planZurueck() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(PLANSPEICHER) || "null"); } catch (e) { d = null; }
  if (d && d.now && d.S && Array.isArray(d.S.tr)) {
    const heute = S;
    try { S = d.S; rechnen(true, d.now); } catch (e) { ERG = null; } finally { S = heute; }
    // Weltdaten (Punkte, Besitzer) ändern sich stündlich: Kommt dadurch etwas anderes heraus, gelten die gespeicherten Befehle
    const jetzt = ERG ? planZuege() : {}, text = l => JSON.stringify((l || []).map(g => [g.id, g.n, g.units]).sort());
    Object.entries(d.zuege || {}).forEach(([name, zuege]) => { if (!istFest(name) && text(zuege) !== text(jetzt[name])) S.fest[name] = {stand: d.now, aktiv: true, neu: true, zuege, loeschen: []}; });
  }
  rechnen();
}
/** Kennung der Dorf- und AG-Zahlen aus den Übersichten: ändern neue Befehle den Abzug, baut zeigen() die Karten neu auf. */
const trKennung = () => S.tr.map(t => { const g = standVon(t); return g.stamm ? t.name + ":" + g.abzug.befehle + ":" + g.villages.map(v => v.eigene.snob).join(",") : ""; }).join("|");
function truppenListe() {
  TR_GEZEIGT = trKennung();
  $("tr-liste").replaceChildren(...S.tr.map(t => {
    const g = standVon(t), box = el("div", "ag-sp"), kopf = el("div", "ag-sp-kopf"), info = el("span", "ap-note");
    const weg = el("button", "tw", "Entfernen"); weg.type = "button";
    weg.addEventListener("click", () => { S.tr = S.tr.filter(x => x !== t); speichern(); truppenListe(); rechnen(); zeigen(); });
    const kopfText = () => {
      const q = A.agDoerfer(g.villages, t.ags), bauen = q.reduce((n, d) => n + Math.max(0, d.ags - d.da), 0);
      info.textContent = plural(g.villages.length, "Dorf", "Dörfer") + ", " + plural(q.length, "Dorf", "Dörfer") + " mit zusammen " + plural(q.reduce((n, d) => n + d.ags, 0), "AG", "AGs") + (bauen ? ", davon " + bauen + " noch zu bauen" : "");
    };
    kopf.append(el("b", null, t.name), info, weg);
    let stamm = null;
    if (g.stamm) {
      const a = g.abzug, wann = g.stand != null ? " vom " + K.fmtZeit(g.stand).slice(0, 6) + " " + hmf.format(new Date(g.stand)) + " Uhr" : "";
      stamm = el("p", a.befehle ? "ap-note" : "ap-warn", a.befehle ? "Stammesübersicht" + wann + ": zählt auch Truppen unterwegs. Abgezogen ist, was laut " + plural(a.befehle, "laufendem Befehl", "laufenden Befehlen") + " unterwegs ist, darunter " + plural(a.ags, "AG", "AGs") + "."
        : "Stammesübersicht" + wann + ": zählt auch Truppen unterwegs. Sind gerade AGs von " + t.name + " unterwegs, bitte die Befehlsübersicht dieses Spielers in Abschnitt 2 einfügen, sonst werden sie doppelt verplant.");
      stamm.style.margin = 0;
    }
    const geaendert = () => { kopfText(); anstossen(ZAHL); };
    const zeilen = g.villages.map(v => {
      const xy = v.x * 1000 + v.y, da = (v.eigene && v.eigene.snob) || 0, zelle = el("span", "ag-zahl"), i = el("input"), hin = el("span", "ap-note");
      i.type = "number"; i.min = 0; i.max = 99; i.value = t.ags[xy] != null ? t.ags[xy] : da;
      i.setAttribute("aria-label", "AGs in " + v.name + " " + koord(v)); i.title = "AGs, die bis zum Abschicken im Dorf stehen";
      const stand = () => {
        const n = t.ags[xy], h = n != null && n !== da, td = i.closest("td");
        i.classList.toggle("hand", h); hin.replaceChildren();
        if (td) td.dataset.v = n != null ? n : da;
        if (!h) return;
        const z = el("button", "tw", "zurücksetzen"); z.type = "button";
        z.addEventListener("click", () => { delete t.ags[xy]; i.value = da; stand(); geaendert(); });
        hin.append(n > da ? "noch " + (n - da) + " bauen " : (da - n) + " bleiben im Dorf ", z);
      };
      i.addEventListener("input", () => {
        const n = parseInt(i.value, 10);
        if (isNaN(n) || n === da) delete t.ags[xy]; else t.ags[xy] = Math.min(99, Math.max(0, n));
        stand(); geaendert();
      });
      zelle.append(i, hin); stand();
      const art = So.einordnen(v.units || v.eigene, null, K.POP).art;
      return [[v.name], [koord(v), "num", xy], [art === "off" ? "Off" : art === "deff" ? "Deff" : "offen"], [String(da), "num", da, v.unterwegs && v.unterwegs.snob ? (v.units.snob + " laut Übersicht, " + v.unterwegs.snob + " unterwegs") : null], [zelle, null, t.ags[xy] != null ? t.ags[xy] : da]];
    });
    const det = el("details", "ag-mehr"), sc = el("div", "ap-scroll");
    sc.style.maxHeight = "420px";
    sc.append(table([["Dorf", null, "text"], ["Koord.", "num", true], ["Art", null, "text"], [g.stamm ? "AGs im Dorf" : "AGs laut Übersicht", "num", true], ["AGs im Plan", null, true]], zeilen, {sort: 0, dir: "asc"}));
    det.append(el("summary", null, "AG-Anzahl je Dorf anpassen"), el("p", "ap-note", "Die Zahl ist, was bis zum Abschicken im Dorf steht. Höher als die Übersicht: die fehlenden AGs müssen vorher gebaut sein, im Abschickplan sind sie markiert. 0 lässt die AGs des Dorfs aus dem Plan."), sc);
    det.open = TR_OFFEN.has(t.name) ? TR_OFFEN.get(t.name) : true;
    det.addEventListener("toggle", () => TR_OFFEN.set(t.name, det.open));
    kopfText();
    box.append(kopf, ...(stamm ? [stamm] : []), versandZeile(t), det);
    return box;
  }));
}

/* ---------- Anzeige ---------- */
function zeigen(neu) {
  const e = ERG, c = A.einstellungen(S.cfg);
  $("modi").querySelectorAll(".ag-modus").forEach(b => b.classList.toggle("an", b.dataset.m === c.modus));
  if ($("modi-lz").hidden !== (c.modus !== "laufzeit") || (c.modus === "laufzeit" && !$("modi-lz").childNodes.length)) {
    $("modi-lz").hidden = c.modus !== "laufzeit";
    $("modi-lz").replaceChildren(...(c.modus === "laufzeit" ? [laufzeitFelder(S.cfg, anstossen)] : []));
  }
  const zn = $("ziele-note"), ohne = e.z.ziele.filter(x => x.ankunft == null).length;
  zn.className = e.z.fehler.length || ohne || (S.ankunft.trim() && e.ank == null) ? "ap-warn" : "ap-note";
  zn.textContent = (S.ankunft.trim() && e.ank == null ? "Ankunft nicht erkannt (Format 20.12.2026 20:00:00:000). " : "") +
    (S.ziele.trim() ? plural(e.z.ziele.length, "Ziel", "Ziele") + " gelesen" + (ohne ? ", " + ohne + " ohne Ankunft" : "") +
    (e.z.fehler.length ? "; nicht gelesen: " + e.z.fehler.join(", ") : "") + "." : "");
  const bn = $("bef-note");
  bn.className = S.befehle.trim() && !e.alle.length ? "ap-warn" : "ap-note";
  bn.textContent = S.befehle.trim() ? plural(e.alle.reduce((n, x) => n + x.befehle.length, 0), "laufender Angriff", "laufende Angriffe") + " gelesen, " + plural(e.alle.length, "Ziel", "Ziele") +
    " (Offs unten abwählbar)" + (e.bef.fehler.length && !A.leseDorfseiten(S.befehle, e.now).length ? ". " + plural(e.bef.fehler.length, "Zeile", "Zeilen") + " nicht gelesen (" + e.bef.fehler[0] + ")" : "") + "." : "";
  const raus = e.alle.length - e.seiten.length;
  $("bereich-note").textContent = e.alle.length ? e.seiten.length + " von " + plural(e.alle.length, "Ziel", "Zielen") + " im Bereich" + (raus ? ", " + raus + " ausgeblendet und nicht im Plan" : "") + "." : "";
  const wer = $("upd-wer"), vorher = wer.value;          // Auswahl „Befehlsübersicht von“: ich, andere Spieler, neuer Spieler
  wer.replaceChildren(new Option("mir", ""), ...S.fremd.map(f => new Option(f.name, f.name)), new Option("neuer Spieler …", "\u0000neu"));
  wer.value = [...wer.options].some(o => o.value === vorher) ? vorher : "";
  $("upd-name-l").hidden = wer.value !== "\u0000neu";
  $("fremd-liste").replaceChildren(...S.fremd.map((f, i) => {
    const c = el("span", "df-chip an"), w = el("button", "tw", "entfernen"); w.type = "button";
    w.addEventListener("click", () => { S.fremd.splice(i, 1); speichern(); rechnen(); zeigen(); });
    c.append(el("span", null, f.name + ": " + plural(e.fremd[i].length, "Angriff", "Angriffe")), w);
    return c;
  }));
  zeigenSeiten();
  if (S.tr.length && trKennung() !== TR_GEZEIGT) truppenListe();
  $("cfg-note").textContent = "Welche Dörfer AGs bekommen, legt Abschnitt 6 fest. Wie die AGs losgehen, steht in Abschnitt 1 und je Spieler in Abschnitt 4.";
  if (neu || !e.plan) zeigenClean();          // sonst stünden in den Feldern wieder die Werte des letzten Plans
  zeigenPlan();
  zeigenStand();
}
/* ---------- Neu berechnen (Dennis 30.12.2026 16:08) ----------
   Gerechnet wird bei jeder Änderung von selbst; hier steht sichtbar, wann zuletzt und womit. */
const uhr = new Intl.DateTimeFormat("de-DE", {timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit"});
/** Felder mit eingefügtem Text, der erst nach einem Knopf in den Plan kommt: [Feld, wo, Knopf]. */
const OFFEN = [["upd-bef", "Plan aktualisieren", "Aktualisieren"], ["upd-tr", "Plan aktualisieren", "Aktualisieren"], ["fremd", "Abschnitt 2", "Hinzufügen"], ["dorf", "Abschnitt 2", "Hinzufügen"], ["tr", "Abschnitt 4", null]];
function zeigenStand(zusatz) {
  neuWer();
  const e = ERG, n = $("neu-stand"), p = e.plan, c = p ? p.c : A.einstellungen(S.cfg), liegt = OFFEN.filter(([id]) => $(id).value.trim());
  $("neu-los").disabled = false;
  const nie = e.stand == null, aktuell = !nie && e.stand === kennung(), leiste = $("neu-leiste"), leer = !S.befehle.trim() && !S.tr.length && !S.ziele.trim();
  leiste.hidden = aktuell || leer; $("neu-leiste-text").textContent = nie ? "Noch nicht berechnet." : "Eingaben geändert. Es gilt weiter der Plan von " + uhr.format(new Date(e.now)) + " Uhr.";
  n.className = liegt.length || !aktuell ? "ap-warn" : "ap-done";
  n.textContent = (aktuell ? "Berechnet um " + uhr.format(new Date(e.now)) + " Uhr" + (liegt.length ? "." : " mit allen Eingaben.") : nie ? "Noch nicht berechnet." : "Eingaben geändert. Es gilt weiter der Plan von " + uhr.format(new Date(e.now)) + " Uhr, bis du neu berechnest.") + (zusatz ? " " + zusatz : "") +
    liegt.map(([, wo, knopf]) => " Nicht enthalten: eingefügter Text bei „" + wo + "“" + (knopf ? ", dort fehlt noch „" + knopf + "“." : ", er wurde nicht erkannt.")).filter((x, i, a) => a.indexOf(x) === i).join("");
  const hand = S.tr.reduce((s, t) => s + Object.keys(t.ags).length, 0), quellen = p ? p.doerfer.reduce((s, d) => s + d.ags, 0) : 0, vor = VORRANG.find(v => v[0] === c.vorrang)[1];
  $("neu-inhalt").textContent = p && p.spieler.length ? "Enthalten: " + plural(p.spieler.length, "Spieler", "Spieler") + " mit zusammen " + plural(quellen, "AG", "AGs") + (hand ? " (AG-Zahl in " + plural(hand, "Dorf", "Dörfern") + " von Hand)" : "") + ", " + plural(p.ziele.length, "Ziel", "Ziele") +
    ", Vorrang „" + vor + "“" + (c.schutz ? ", keine Ankunft ab " + zeit(c.schutz.von).slice(0, 12).trim() + " Uhr (Angriffsschutz)" : "") + (c.maxLaufH ? ", Laufzeit höchstens " + nf1.format(c.maxLaufH) + " Stunden" : "") + (c.minOffs > 1 ? ", mindestens " + c.minOffs + " Offs" : "") + (c.minVoll ? ", Stärke mindestens " + nf1.format(c.minVoll) + " volle Offs" : "") + (c.minPunkte ? ", nur Dörfer ab " + nf.format(c.minPunkte) + " Punkten" : "") + ", " + plural(c.agsJeZiel, "AG", "AGs") + " je Ziel" + (c.spam ? ", AG-Spam bis " + c.spamMax : "") + "." : "";
}
/** Zahl der AGs, die anders sind als vorher; k: woran verglichen wird. */
function andersAls(alt, neu, k) {
  const m = new Map();
  alt.forEach(b => m.set(k(b), (m.get(k(b)) || 0) + 1));
  return neu.filter(b => { const n = m.get(k(b)) || 0; if (n) m.set(k(b), n - 1); return !n; }).length + Math.max(0, alt.length - neu.length);
}
/** Laufende Angriffe je Ziel als Häkchen „Off“; Angriffe mit wenig Off-Truppen sind als Fake vorbelegt. Ziele, auf die nur Fakes
    laufen, stehen eingeklappt darunter und bekommen keine AGs. */
/** Einklappbare Liste: der Zustand bleibt je Liste im Browser gemerkt (Dennis 30.12.2026 20:07). */
const ZU = (() => { try { return JSON.parse(localStorage.getItem("k259-ag-zu")) || {}; } catch (e) { return {}; } })();
function klapp(id, titel, ...inhalt) {
  const d = el("details", "ag-klapp"), g = el("div", "ag-klapp-in");
  d.dataset.id = id; d.open = !ZU[id]; g.append(...inhalt); d.append(el("summary", null, titel), g);
  d.addEventListener("toggle", () => { if (d.open) delete ZU[id]; else ZU[id] = 1; try { localStorage.setItem("k259-ag-zu", JSON.stringify(ZU)); } catch (e) { /* ohne Speicher nur für diese Sitzung */ } });
  return d;
}
/** Laufende Angriffe: eine schmale Zeile je Dorf, die einzelnen Angriffe zum Umstellen je Dorf aufklappbar (Dennis 30.12.2026 20:07). */
const LAUF = {filter: "echt", suche: "", col: 0, dir: "asc", offen: new Set()};
function zeigenSeiten() {
  const e = ERG, c = A.einstellungen(S.cfg), w = wahl(), box = $("seiten-liste"), jetzt = Date.now();
  if (!e.seiten.length) { box.replaceChildren(); return; }
  const alt = box.querySelector(".cp-tab"), scroll = alt ? [alt.scrollTop, alt.scrollLeft] : [0, 0];
  const daten = e.seiten.map(s => {
    const ist = b => b.ag > 0 || A.istOff(s.t, b, c, w), offs = s.befehle.filter(b => !b.ag && ist(b)), gilt = A.ohneSchutz(s.t, s.befehle, S.cfg, w).filter(ist);
    const letzte = gilt.length ? Math.max(...gilt.map(b => b.arrivalMs)) : null;
    return {s, offs, ags: s.befehle.reduce((n, b) => n + (b.ag || 0), 0), fakes: s.befehle.filter(b => !ist(b)).length, letzte, ab: letzte == null ? null : letzte + c.nachOffMs,
      ds: S.dorfseiten.find(x => koord(x.t) === koord(s.t)), name: spielerZuZiel(s.t) || "unbekannt", von: s.befehle.map(b => (b.von || "")).join(" ").toLowerCase()};
  });
  const schutz = d => c.schutz && d.ab != null && d.ab >= c.schutz.von - 60000 && d.ab < c.schutz.bis;
  const filter = [["echt", "mit Offs oder AGs", d => d.offs.length > 0 || d.ags > 0], ["ag", "mit laufenden AGs", d => d.ags > 0], ["schutz", "im Angriffsschutz", schutz],
    ["vorbei", "schon eingeschlagen", d => d.ab != null && d.ab < jetzt], ["fake", "nur Fakes (keine AGs)", d => d.s.befehle.length > 0 && !d.offs.length && !d.ags]];
  const kopf = el("div", "ap-row"), zahl = el("span", "ap-note"), platz = el("div", "ap-scroll cp-tab ag-lauf"), such = el("input", "df-in");
  const knoepfe = filter.map(([k, t, f]) => {
    const b = el("button", "tw", daten.filter(f).length + " " + t); b.type = "button"; b.dataset.k = k; b.disabled = !daten.some(f) && LAUF.filter !== k;
    b.addEventListener("click", () => { LAUF.filter = LAUF.filter === k ? "" : k; bauen(); });
    return b;
  });
  such.type = "search"; such.placeholder = "Spieler oder Koordinate"; such.style.width = "15em"; such.value = LAUF.suche; such.setAttribute("aria-label", "Angegriffene Dörfer nach Spieler, Angreifer oder Koordinate suchen");
  such.addEventListener("input", () => { LAUF.suche = such.value; bauen(); });
  const alleKnopf = el("button", "tw"); alleKnopf.type = "button";
  kopf.append(...knoepfe, such, alleKnopf, zahl);
  const chips = d => {
    const s = d.s, l = el("div", "df-chips");
    s.befehle.forEach(b => {
      if (b.ag) {          // laufendes AG: zählt fürs Ziel, keine Off
        const ch = el("span", "df-chip an"); ch.append(el("span", null, "AG ×" + b.ag + " " + zeit(b.arrivalMs)), el("small", null, b.von || ""));
        l.append(ch); return;
      }
      const k = A.befehlKey(s.t, b), an = A.istOff(s.t, b, c, w), klein = !A.istOff(s.t, b, c, null), ch = el("label", "df-chip" + (an ? " an" : "")), i = el("input");
      i.type = "checkbox"; i.checked = an;
      ch.title = b.units ? truppen(b.units) || "keine Truppen" : "Truppen unbekannt, gerechnet als volle Off";
      i.addEventListener("change", () => {
        const kein = new Set(S.keinOff), doch = new Set(S.dochOff);
        kein.delete(k); doch.delete(k);
        if (i.checked && klein) doch.add(k);
        if (!i.checked && !klein) kein.add(k);
        S.keinOff = [...kein]; S.dochOff = [...doch]; anstossen(ZAHL);
      });
      ch.append(i, el("span", null, (an ? "Off " : klein ? "Fake " : "keine Off ") + zeit(b.arrivalMs)), el("small", null, (b.units ? nf.format(A.offBH(b)) + " BH " : "") + (b.von || "")));
      l.append(ch);
    });
    if (d.ds) {
      const x = el("button", "tw", "Dorfseite entfernen"); x.type = "button";
      x.addEventListener("click", () => { S.dorfseiten = S.dorfseiten.filter(y => y !== d.ds); speichern(); rechnen(); zeigen(); });
      l.append(x);
    }
    return l;
  };
  const zelle = d => {          // Angriffe: Knopf, aufgeklappt mit den einzelnen Angriffen
    const k = koord(d.s.t), z = el("div", "ag-lauf-z"), b = el("button", "tw"), n = d.s.befehle.length;
    if (!n && !d.ds) return el("span", "ap-note", "keine");
    b.type = "button";
    const zeichne = () => { const auf = LAUF.offen.has(k); b.textContent = auf ? "zuklappen" : plural(n, "Angriff", "Angriffe"); b.setAttribute("aria-expanded", auf ? "true" : "false"); b.setAttribute("aria-label", "Angriffe auf " + k + (auf ? " zuklappen" : " zeigen")); z.replaceChildren(b, ...(auf ? [chips(d)] : [])); };
    b.addEventListener("click", () => { if (!LAUF.offen.delete(k)) LAUF.offen.add(k); zeichne(); b.focus(); });
    zeichne(); return z;
  };
  const ohneMs = ms => zeit(ms).slice(0, -4);
  const zeile = d => [[koord(d.s.t), "num cp-ziel", d.s.t.x * 1000 + d.s.t.y, d.ds ? "mit Dorfseite" : null], [d.name, "l"], [String(d.offs.length), "num", d.offs.length], [String(d.fakes), "num", d.fakes], [String(d.ags), "num", d.ags],
    [d.offs.length ? ohneMs(Math.min(...d.offs.map(b => b.arrivalMs))) : "–", "num", d.offs.length ? Math.min(...d.offs.map(b => b.arrivalMs)) : null], [d.offs.length ? ohneMs(Math.max(...d.offs.map(b => b.arrivalMs))) : "–", "num", d.offs.length ? Math.max(...d.offs.map(b => b.arrivalMs)) : null],
    d.ab == null ? ["keine Off", "num ap-note", null] : schutz(d) ? ["Angriffsschutz", "num cp-knapp", d.ab, "Alle Offs kommen im Angriffsschutz an, kein AG"] : d.ab < jetzt ? ["vorbei", "num ap-note", d.ab, (d.offs.some(b => b.arrivalMs > d.letzte) ? "Letzte Off vor dem Angriffsschutz" : "Letzte Off") + " schon eingeschlagen: " + zeit(d.letzte)] : [zeit(d.ab), "num", d.ab, "Frühestes AG, " + c.nachOffMs + " ms nach der letzten Off"],
    [zelle(d), "l"]];
  const spalten = [["Ziel", "num", true], ["Spieler", "l", "text"], ["Offs", "num", true], ["Fakes", "num", true], ["AGs", "num", true], ["Erste Off", "num", true], ["Letzte Off", "num", true], ["AG ab", "num", true], ["Angriffe", "l"]];
  let liste = [];
  function bauen() {
    const f = filter.find(x => x[0] === LAUF.filter), q = LAUF.suche.trim().toLowerCase();
    liste = daten.filter(d => (!f || f[2](d)) && (!q || koord(d.s.t).includes(q) || d.name.toLowerCase().includes(q) || d.von.includes(q)));
    knoepfe.forEach(b => b.setAttribute("aria-pressed", b.dataset.k === LAUF.filter ? "true" : "false"));
    zahl.textContent = liste.length === daten.length ? plural(liste.length, "Dorf", "Dörfer") : liste.length + " von " + plural(daten.length, "Dorf", "Dörfern");
    const auf = liste.length > 0 && liste.every(d => LAUF.offen.has(koord(d.s.t)));
    alleKnopf.textContent = auf ? "Alle Angriffe zuklappen" : "Alle Angriffe zeigen"; alleKnopf.disabled = !liste.length;
    alleKnopf.onclick = () => { liste.forEach(d => { if (auf) LAUF.offen.delete(koord(d.s.t)); else LAUF.offen.add(koord(d.s.t)); }); bauen(); };
    if (!liste.length) { platz.replaceChildren(el("p", "empty", "Kein Dorf passt zu Filter und Suche.")); return; }
    const tab = table(spalten, liste.map(zeile), {sort: LAUF.col, dir: LAUF.dir});
    const merken = () => setTimeout(() => {
      const ths = [...tab.tHead.rows[0].cells], i = ths.findIndex(x => x.hasAttribute("aria-sort"));
      if (i >= 0) { LAUF.col = i; LAUF.dir = ths[i].getAttribute("aria-sort") === "ascending" ? "asc" : "desc"; }
    }, 0);
    tab.tHead.addEventListener("click", merken); tab.tHead.addEventListener("keydown", merken);
    platz.replaceChildren(tab);
  }
  bauen();
  box.replaceChildren(klapp("lauf", "Angegriffene Dörfer (" + daten.length + ")", kopf, el("p", "ap-note", "Eine Zeile je Dorf. Unter „Angriffe“ stehen die einzelnen Angriffe: Häkchen an heißt, der Angriff zählt als Off, aus heißt Fake oder keine Off."), platz));
  platz.scrollTop = scroll[0]; platz.scrollLeft = scroll[1];
}

/* ---------- Clean-Prognose (Dennis 30.12.2026 13:46) ---------- */
const prozent = x => Math.round(x * 100) + " %";
const dauer = ms => { const s = Math.round(ms / 1000); return Math.floor(s / 3600) + ":" + String(Math.floor(s / 60) % 60).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
/* Tabelle mit einer schmalen Zeile je Ziel (Dennis 30.12.2026 14:43: sehr viele Dörfer, möglichst wenig Platz je Dorf). Einzelheiten
   je Off stehen im Hinweis beim Darüberfahren; Filter, Suche und Sortierung bleiben beim Neurechnen erhalten. */
const CLEAN = {filter: "", suche: "", col: 0, dir: "asc"};
const LAGEN = [["deff", "clean bei voller Deff", x => x.deff.status === 2], ["knapp", "knapp bei voller Deff", x => x.deff.status === 1],
               ["off", "nur bei Off im Dorf clean", x => !x.deff.status && x.off.status > 0], ["nein", "nicht clean", x => !x.deff.status && !x.off.status]];
/** Eine Lage (volle Deff oder Off im Dorf) in Kurzform: Balken, Text, Hinweis und Sortierwert (besser = größer). */
function lageKurz(titel, f, offs) {
  const balken = el("span", "cp-balken"), rest = f.startBH ? f.restBH / f.startBH : 0, zeichen = ["✗", "±", "✓"][f.status];
  f.schritte.forEach(x => {
    const anteil = f.startBH ? (x.vorBH - x.nachBH) / f.startBH : 0;
    if (anteil <= 0) return;
    const t = el("i"); t.style.width = (anteil * 100).toFixed(2) + "%"; balken.append(t);
  });
  if (rest > 0) { const t = el("i", "cp-rest"); t.style.width = Math.max(2, rest * 100).toFixed(2) + "%"; balken.append(t); }
  const text = zeichen + (f.status === 2 ? " nach " + f.nachOff : f.clean ? " knapp" : " " + Math.max(1, Math.round(rest * 100)) + " % übrig");
  const hinweis = [titel + ": " + (f.status === 2 ? "clean nach Angriff " + f.nachOff + ", auch mit 10 % Pech" : f.clean ? "knapp clean, mit 10 % Pech nicht" : (f.status ? "nur mit Glück clean, sonst " : "nicht clean, ") + nf.format(f.restBH) + " von " + nf.format(f.startBH) + " BH übrig")]
    .concat(f.schritte.map((x, i) => {
      const o = offs[i];
      return (i + 1) + ". " + zeit(o.b.arrivalMs) + (o.angreifer ? " " + o.angreifer.name : "") + ", Moral " + (o.moralWert == null ? "unbekannt" : prozent(o.moralWert)) + (o.nacht ? ", Nachtbonus" : "") + (o.angenommen ? ", Truppen unbekannt" : "") +
        ": räumt " + nf.format(x.vorBH - x.nachBH) + " BH weg, Wall danach " + x.wall;
    })).concat(f.restBH > 0 && truppen(f.rest) ? ["Übrig: " + truppen(f.rest)] : []).join("\n");
  return {balken, text, hinweis, art: ["nein", "knapp", "gut"][f.status], wert: f.status * 100000 + Math.round(10000 * (1 - rest)) + (f.status === 2 ? 1000 - f.nachOff : 0)};
}
/* Vorrang der Laufzeit (Dennis 30.12.2026 15:00): vier Stufen mit Vergleich, ein Klick übernimmt; dazu eine feste Obergrenze. Die nicht
   gewählten Stufen rechnen nach der Anzeige nacheinander im Hintergrund. */
const VORRANG = [["rang", "Cleanste zuerst", "Die Dörfer mit dem besten Clean-Rang bekommen zuerst AGs. Die Laufzeit zählt erst bei etwa gleich cleanen Dörfern."],
                 ["ausgewogen", "Ausgewogen", "Clean-Rang und Laufzeit zählen beide. Ein deutlich cleaneres Dorf darf bis etwa 6 Stunden mehr Laufzeit kosten."],
                 ["kurz", "Kurze Laufzeit", "Wie „Ausgewogen“, ein deutlich cleaneres Dorf darf aber nur etwa 2 Stunden mehr Laufzeit kosten."],
                 ["kuerzeste", "Kürzeste Laufzeit", "Nur die Laufzeit zählt. Wie clean ein Dorf ist, spielt keine Rolle."]];
let variantenLauf = 0;
function vorrangTabelle() {
  const e = ERG, box = el("div", "cp-vorrang"), leer = "…";
  const std = ms => ms == null ? "–" : dauer(ms).replace(/:\d\d$/, "") + " h";
  const tab = el("table"), kopf = el("tr"), tb = el("tbody"), hd = el("thead");
  const kopf0 = el("tr"), breit = (t, n, c) => { const x = el("th", c || null, t); x.colSpan = n; return x; };
  kopf0.append(breit("Vorrang", 2, "l"), breit("Verplant", 3, "m"), breit("Dörfer mit AGs, Prognose bei voller Deff", 4, "m"));
  [["Auswahl", "l"], ["Bedeutung", "l"], ["AGs", ""], ["Ø Laufzeit", ""], ["längste", ""], ["clean", ""], ["knapp", ""], ["nur bei Off im Dorf clean", ""], ["nicht clean", ""]].forEach(([t, c]) => kopf.append(el("th", c || null, t)));
  const fuellen = (tr, v) => [v.ags, std(v.schnitt), std(v.laengste), v.deff, v.knapp, v.off, v.nein].forEach((x, i) => { tr.cells[i + 2].textContent = String(x); });
  const reihen = VORRANG.map(([k, t, tip]) => {
    const tr = el("tr", e.plan.c.vorrang === k ? "an" : null), b = el("button", "tw", t), td = el("td", "l"); b.type = "button";
    b.setAttribute("aria-pressed", e.plan.c.vorrang === k ? "true" : "false");
    b.addEventListener("click", () => { S.cfg.vorrang = k; reihen.forEach(([x, z]) => { z.classList.toggle("an", x === k); z.querySelector("button").setAttribute("aria-pressed", x === k ? "true" : "false"); }); anstossen(); });
    td.append(b); tr.append(td, el("td", "l cp-tip", tip), ...Array.from({length: 7}, () => el("td", null, leer))); tb.append(tr);
    if (e.plan.c.vorrang === k) e.varianten[k] = A.kennzahlen(e.plan);
    if (e.varianten[k]) fuellen(tr, e.varianten[k]);
    return [k, tr];
  });
  hd.append(kopf0, kopf); tab.append(hd, tb);
  // Welche Dörfer in Frage kommen: Laufzeit, Mindestwerte (Dennis 30.12.2026 16:14) und Prognose, je Zeile mit Erklärung (17:24)
  const seite = el("div", "cp-grenze"), c = e.plan.c, weg = k => { const n = e.plan.ziele.filter(z => z.gesperrt === k).length; return n ? plural(n, "Dorf fällt", "Dörfer fallen") + " dadurch weg." : ""; };
  const feld = (k, name, vor, nach, schritt, leerBei, text, extra) => {
    const x = el("label", null, vor ? vor + " " : ""), j = el("input", "df-in");
    j.type = "number"; j.min = A.GRENZEN[k][0]; j.max = A.GRENZEN[k][1]; j.step = schritt; j.placeholder = "egal"; j.value = c[k] === leerBei ? "" : c[k]; j.setAttribute("aria-label", name + ", " + vor + " " + nach);
    j.addEventListener("change", () => { S.cfg[k] = j.value; anstossen(ZAHL); });
    x.append(j, " " + nach); return optZeile(name, [x], text, extra);
  };
  const nur = el("select"); NUR.forEach(([v, t]) => nur.append(new Option(t, v))); nur.value = c.nur; nur.setAttribute("aria-label", "Clean-Prognose");
  nur.addEventListener("change", () => { S.cfg.nur = nur.value; anstossen(); });
  const voll = A.VOLLE_OFF;
  const zeitraum = (name, schluessel) => schluessel.map((k, n) => {
    const x = el("label", null, n ? "bis " : "von "), j = el("input", "df-in cp-zeit");
    j.value = S.cfg[k] || ""; j.placeholder = n ? "offen" : "aus"; j.setAttribute("aria-label", name + " " + (n ? "bis" : "von"));
    if (S.cfg[k] && A.parseZeit(S.cfg[k]) == null) { j.style.borderColor = "var(--bad)"; j.title = "Zeit nicht lesbar, etwa 31.12.2026 10:00"; }
    j.addEventListener("change", () => { S.cfg[k] = j.value.trim(); const gut = !S.cfg[k] || A.parseZeit(S.cfg[k]) != null; j.style.borderColor = gut ? "" : "var(--bad)"; j.title = gut ? "" : "Zeit nicht lesbar, etwa 31.12.2026 10:00"; anstossen(); });
    x.append(j); return x;
  });
  seite.append(el("b", null, "Welche Dörfer kommen für AGs in Frage?"),
    optZeile("Angriffsschutz", zeitraum("Angriffsschutz", ["schutzVon", "schutzBis"]), "In dieser Zeit kommt kein AG an, auch nicht hinter laufenden Offs. Offs, die dann ankommen, zählen nicht mit; läuft vorher schon eine andere Off, plant der Planer das AG hinter diese. Das Ende ist im Spiel zufällig zwischen 17:30 und 18:30 Uhr, eingetragen ist das späteste.", weg("schutz")),
    optZeile("Abschicksperre", zeitraum("Abschicksperre", ["sendeVon", "sendeBis"]), "In dieser Zeit lassen sich keine neuen Angriffe schicken, der Planer legt keinen Abschick hinein. Ein leerer Beginn schaltet die jeweilige Sperre aus."),
    optZeile("Nachtbonus", [(() => { const x = el("label"), j = el("input"); j.type = "checkbox"; j.checked = !S.cfg.ohneNacht; j.setAttribute("aria-label", "Ankunft im Nachtbonus erlauben"); j.addEventListener("change", () => { S.cfg.ohneNacht = !j.checked; anstossen(); }); x.append(j, " Ankunft erlauben"); return x; })()],
      (W && W.night && W.night.active ? "Auf dieser Welt von " + W.night.start_hour + " bis " + W.night.end_hour + " Uhr. " : "") + "Ohne Häkchen kommt kein AG in dieser Zeit an, auch nicht hinter einer Off, die nachts landet.", weg("nacht")),
    feld("maxLaufH", "Laufzeit der AGs", "höchstens", "Stunden", 0.5, 0, "Längere Wege vom eigenen Dorf zum Ziel werden nicht verplant."),
    feld("minOffs", "Anzahl der Offs", "mindestens", "Offs", 1, null, "So viele Offs müssen schon auf das Dorf laufen, unabhängig von ihrer Stärke. Fakes zählen nicht.", weg("offs")),
    feld("minVoll", "Stärke der Offs", "mindestens", "volle Offs", 0.1, 0, "Dieselben Offs nach Kampfkraft zusammengerechnet. 1 volle Off: " + nf.format(voll.axe) + " Axt, " + nf.format(voll.light) + " LKav, " + voll.ram + " Rammen bei 100 % Moral. Eine halbe Off zählt 0,5, eine volle bei 50 % Moral ebenfalls 0,5.", weg("voll")),
    feld("minPunkte", "Punkte des Dorfs", "mindestens", "Punkte", 500, 0, "Kleinere Dörfer bekommen keine AGs.", weg("punkte")),
    optZeile("Clean-Prognose", [nur], "Schränkt auf Dörfer ein, die nach der Prognose leer werden.", weg("clean")),
    el("span", "ap-note", "Ein leeres Feld bedeutet: keine Einschränkung. Die drei Mindestwerte gelten nicht für Ziele aus Abschnitt 3 und für Dörfer, auf die schon AGs laufen. AGs ohne passendes Ziel bleiben im Dorf."));
  const links = el("div", "cp-links"), rang = el("p", "ap-note");
  rang.append(el("b", null, "Clean-Rang: "), "Reihenfolge der Dörfer danach, wie sicher sie nach den laufenden Offs leer sind. Platz 1 ist am sichersten clean. Zuerst kommen Dörfer, die auch bei voller Deff clean wären, dann Dörfer, die nur clean wären, wenn eine Off darin steht, dann alle übrigen. Bei gleicher Prognose zählt, wie viel die Offs wegräumen, danach die kürzere Laufzeit.");
  links.append(el("b", null, "Welche Dörfer bekommen zuerst AGs?"), rang, tab);
  box.append(links, seite);
  const lauf = ++variantenLauf, offen = reihen.filter(([k]) => !e.varianten[k]);
  const weiter = () => {
    if (lauf !== variantenLauf || ERG !== e || !offen.length) return;
    const [k, tr] = offen.shift();
    e.varianten[k] = A.kennzahlen(A.planen(Object.assign({}, e.eingabe, {cfg: Object.assign({}, e.eingabe.cfg, {vorrang: k})})));
    fuellen(tr, e.varianten[k]); setTimeout(weiter, 0);
  };
  if (offen.length) setTimeout(weiter, 900);          // erst, wenn der Plan steht und kurz nichts geändert wird
  return box;
}
/** Warum ein Ziel keine neuen AGs bekommt: [kurz, ausführlich]. */
function ohneAG(z, c) {
  if (z.festVon && z.festVon.length) return ["fester Plan", "Geht nach dem festen Plan an " + z.festVon.join(", ")];
  if (z.laufend >= c.agsJeZiel) return ["laufen schon", plural(z.laufend, "AG läuft", "AGs laufen") + " schon, keine weiteren nötig"];
  if (z.gesperrt === "eigen") return ["eigenes Dorf", "Das Dorf steht in einer der Truppenübersichten, gehört also schon einem der Spieler"];
  if (z.gesperrt === "schutz") return ["Angriffsschutz", "Das AG käme am " + zeit(z.ankunft).slice(0, -4) + " an, im Angriffsschutz"];
  if (z.gesperrt === "nacht") return ["Nachtbonus", "Das AG käme am " + zeit(z.ankunft).slice(0, -4) + " an, im Nachtbonus"];
  if (z.gesperrt === "offs") return ["unter " + c.minOffs + " Offs", "Nur " + plural(z.offs, "Off läuft", "Offs laufen") + ", eingestellt sind mindestens " + c.minOffs];
  if (z.gesperrt === "voll") return ["unter " + nf1.format(c.minVoll) + " volle Offs", "Nach Truppen und Moral gerechnet nur " + nf1.format(z.prognose ? z.prognose.eff : z.offs) + " volle Offs, eingestellt sind mindestens " + nf1.format(c.minVoll)];
  if (z.gesperrt === "punkte") return ["unter " + nf.format(c.minPunkte) + " Punkten", "Das Dorf hat " + nf.format(z.punkte) + " Punkte, eingestellt sind mindestens " + nf.format(c.minPunkte)];
  if (z.gesperrt) return ["nicht clean", "Voraussichtlich nicht clean, durch die Einstellung „AGs auf“ ausgeschlossen"];
  if (!z.kandidaten.length) return ["nicht erreichbar", "Kein Dorf mit AGs erreicht es rechtzeitig" + (c.maxLaufH ? " oder innerhalb von " + nf1.format(c.maxLaufH) + " Stunden Laufzeit" : "") + (W && W.snob_max_dist ? " (Reichweite " + W.snob_max_dist + " Felder)" : "")];
  return ["keine AGs frei", "Kein Spieler hat hier noch genug freie AGs in Reichweite, " + (c.vorrang === "rang" ? "Dörfer mit besserem Clean-Rang gehen vor" : "andere Ziele gehen nach dem gewählten Vorrang vor")];
}
/** Laufzeit in der Übersicht, farbig bei einem vollen Train über der Grenze. */
function laufZelle(z, lang, p) {
  const plus = Math.max(0, ...z.zuege.map(zg => ueberGrenze(zg[0], p.spieler[z.spieler])));
  if (!plus) return dauer(lang);
  const x = el("b", "cp-knapp", dauer(lang)); x.title = "Voller Train, " + plus + " min über der Grenze"; return x;
}
function zeigenClean() {
  const box = $("clean"), p = ERG.plan;
  if (!p || !p.rang.length) { box.replaceChildren(el("p", "empty", ERG.stand == null && ERG.frisch.length ? "Noch nicht berechnet: auf „Neu berechnen“ klicken." : "Erst laufende Befehle einfügen (Abschnitt 2).")); return; }
  const c = p.c, mitTr = S.tr.length > 0, mehrere = p.spieler.length > 1, hat = z => z.prognose && z.prognose.offs.length > 0;
  const alt = box.querySelector(".cp-tab"), scroll = alt ? [alt.scrollTop, alt.scrollLeft] : [0, 0];
  // Filterzeile: die Zahlen sind Knöpfe, ein zweiter Klick zeigt wieder alles
  const filter = LAGEN.map(([k, t, f]) => [k, t, z => hat(z) && f(z.prognose)]).concat(mitTr ? [["mit", "mit AGs", z => z.ags > 0], ["ohne", "ohne neue AGs", z => !z.ags]] : []);
  if (!filter.some(f => f[0] === CLEAN.filter)) CLEAN.filter = "";
  const kopf = el("div", "ap-row"), zahl = el("span", "ap-note"), platz = el("div", "ap-scroll cp-tab"), such = el("input", "df-in");
  const knoepfe = filter.map(([k, t, f]) => {
    const b = el("button", "tw"); b.type = "button"; b.dataset.k = k;
    const n = p.rang.filter(f).length;
    b.append(n + " " + t); b.disabled = !n && CLEAN.filter !== k;
    b.addEventListener("click", () => { CLEAN.filter = CLEAN.filter === k ? "" : k; bauen(); });
    return b;
  });
  such.type = "search"; such.placeholder = "Spieler oder Koordinate"; such.style.width = "15em"; such.value = CLEAN.suche; such.setAttribute("aria-label", "Ziele nach Spieler oder Koordinate suchen");
  such.addEventListener("input", () => { CLEAN.suche = such.value; bauen(); });
  kopf.append(...knoepfe, such, zahl);
  const zeile = z => {
    const pr = z.prognose, w = wer(z.t.x, z.t.y), name = w ? w.name : w === null ? "Barbaren" : "unbekannt";
    const kurz = (t, n) => { const x = el("span", "cp-kurz", t); x.style.maxWidth = n + "em"; return x; };
    const r = [[String(z.rang), "rank", z.rang], [koord(z.t), "num cp-ziel", z.t.x * 1000 + z.t.y], [kurz(name, 15), "l", null, w ? w.name + ", " + nf.format(w.points) + " Punkte" : name], [z.punkte != null ? nf.format(z.punkte) : "–", "num", z.punkte]];
    if (hat(z)) {
      const offs = pr.offs.filter(x => x.off), ms = (offs.length ? offs : pr.offs).map(x => x.moralWert).filter(m => m != null).map(m => Math.round(m * 100)), a = Math.min(...ms), b = Math.max(...ms);
      const d = lageKurz("Volle Deff im Dorf", pr.deff, pr.offs), o = lageKurz("Off im Dorf", pr.off, pr.offs), lage = el("span", "cp-lage");
      lage.append(d.balken, el("span", "cp-text cp-" + d.art, d.text));
      r.push([String(offs.length), "num", offs.length], [nf1.format(pr.eff), "num", Math.round(pr.eff * 100)],
        [!ms.length ? "?" : a === b ? a + " %" : a + " bis " + b + " %", "num", ms.length ? a * 1000 + b : null, ms.length ? null : "Moral unbekannt, gerechnet mit 100 %"],
        [lage, "l", d.wert, d.hinweis], [el("span", "cp-text cp-" + o.art, o.text), "l", o.wert, o.hinweis]);
    } else r.push(["0", "num", 0], ["–", "num", null], ["–", "num", null], ["keine laufenden Offs bekannt", "l ap-note", null], ["–", "l", null]);
    if (!mitTr) return r;
    if (!z.ags) { const [k, lang] = ohneAG(z, c); return r.concat([[z.laufend ? "0 + " + z.laufend : "0", "num", 0, z.laufend ? z.laufend + " laufend" : null]], mehrere ? [["–", "l", ""]] : [], [[k, "l ap-note", "", lang], ["–", "num", null], ["–", "num", null]]); }
    const quellen = z.zuege.map(zg => koord(zg[0].von) + " " + (zg[0].von.name || "") + (zg.length > 1 || z.zuege.length > 1 ? " (" + plural(zg.length, "AG", "AGs") + ")" : "") + ", Laufzeit " + dauer(zg[0].laufMs)).join("\n");
    const erster = Math.min(...z.zuege.map(zg => zg[0].sendMs)), lang = Math.max(...z.zuege.map(zg => zg[0].laufMs)), aus = z.zuege.length === 1 ? koord(z.zuege[0][0].von) + " " + (z.zuege[0][0].von.name || "") : z.zuege.map(zg => koord(zg[0].von)).join(", ");
    return r.concat([[z.ags + (z.laufend ? " + " + z.laufend : ""), "num", z.ags, z.laufend ? z.ags + " neu, " + z.laufend + " laufend" : null]], mehrere ? [[kurz(p.spieler[z.spieler].name, 11), "l", null, p.spieler[z.spieler].name]] : [],
      [[kurz(aus, 21), "l", null, quellen], [laufZelle(z, lang, p), "num", Math.round(lang / 1000)], [zeit(erster).slice(0, -4), "num", Math.round(erster / 1000)]]);
  };
  const spalten = [["Clean-Rang", "rank", true], ["Ziel", "num", true], ["Spieler", "l", "text"], ["Punkte", "num", true], ["Anzahl Offs", "num", true], ["Stärke (volle Offs)", "num", true], ["Moral", "num", true], ["Volle Deff im Dorf", "l", true], ["Off im Dorf", "l", true]]
    .concat(mitTr ? [["AGs", "num", true]].concat(mehrere ? [["Von", "l", "text"]] : [], [["Aus", "l", "text"], ["Laufzeit", "num", true], ["Abschick", "num", true]]) : []);
  function bauen() {
    const f = filter.find(x => x[0] === CLEAN.filter), q = CLEAN.suche.trim().toLowerCase();
    const liste = p.rang.filter(z => (!f || f[2](z)) && (!q || koord(z.t).includes(q) || spielerZuZiel(z.t).toLowerCase().includes(q)));
    knoepfe.forEach(b => b.setAttribute("aria-pressed", b.dataset.k === CLEAN.filter ? "true" : "false"));
    zahl.textContent = liste.length === p.rang.length ? plural(liste.length, "Ziel", "Ziele") : liste.length + " von " + plural(p.rang.length, "Ziel", "Zielen");
    if (!liste.length) { platz.replaceChildren(el("p", "empty", "Kein Ziel passt zu Filter und Suche.")); return; }
    const col = CLEAN.col < spalten.length ? CLEAN.col : 0, tab = table(spalten, liste.map(zeile), {sort: col, dir: col === CLEAN.col ? CLEAN.dir : "asc"});
    const merken = () => setTimeout(() => {
      const ths = [...tab.tHead.rows[0].cells], i = ths.findIndex(x => x.hasAttribute("aria-sort"));
      if (i >= 0) { CLEAN.col = i; CLEAN.dir = ths[i].getAttribute("aria-sort") === "ascending" ? "asc" : "desc"; }
    }, 0);
    tab.tHead.addEventListener("click", merken); tab.tHead.addEventListener("keydown", merken);
    tab.tHead.rows[0].cells[3].title = "Punkte des Dorfs"; tab.tHead.rows[0].cells[0].title = "1 = am sichersten clean"; tab.tHead.rows[0].cells[4].title = "Laufende Offs auf das Dorf, ohne Fakes"; tab.tHead.rows[0].cells[5].title = "Dieselben Offs nach Kampfkraft: 1 = volle Off bei 100 % Moral, im Nachtbonus zählt eine Off halb";
    platz.replaceChildren(tab);
  }
  bauen();
  const legende = el("p", "ap-note cp-legende"), muster = k => { const x = el("span", "cp-balken cp-muster"); x.append(el("i", k)); return x; };
  legende.append(el("b", null, "Volle Deff im Dorf, Off im Dorf: "), "Wird das Dorf leer, wenn volle Deff oder eine volle Off darin steht? „✓ nach 2“ heißt: leer nach der zweiten Off, auch mit 10 % Pech. ± knapp, hängt vom Glück ab. ✗ nicht clean. ", muster(""), " weggeräumt, je Stück eine Off, ", muster("cp-rest"), " übrig. Einzelheiten beim Darüberfahren.");
  const annahme = el("details", "ag-mehr");
  annahme.append(el("summary", null, "Annahmen der Rechnung"), el("p", "ap-note", "Wall " + c.wall + ", volle Deff aus " + nf.format(c.deffSpeer) + " Speerträgern und " + nf.format(c.deffSchwert) + " Schwertkämpfern (Abschnitt 5), volle Off aus " + truppen(A.VOLLE_OFF) +
    ", Truppen der Angriffe aus der Befehlsübersicht. Verstärkung, Flaggen und Boni kennt der Planer nicht."));
  box.replaceChildren(...(mitTr ? [vorrangTabelle()] : []), ...(mitTr ? [] : [el("p", "ap-note", "Noch ohne AGs: Truppenübersicht fehlt (Abschnitt 4).")]), klapp("clean", "Alle Ziele mit Prognose (" + p.rang.length + ")", kopf, legende, platz), annahme);
  platz.scrollTop = scroll[0]; platz.scrollLeft = scroll[1];
}
const spielerZuZiel = t => { const w = wer(t.x, t.y); return w ? w.name : w === null ? "Barbaren" : ""; };
/** Voller Train, der länger läuft als die Grenze der Versandart: Minuten darüber, sonst 0. */
const ueberGrenze = (b, sp) => sp.versand.grenze < Infinity && sp.versand.nah > sp.versand.fern && b.zugN === sp.versand.nah && b.laufMs > sp.versand.grenze ? Math.max(1, Math.round((b.laufMs - sp.versand.grenze) / 60000)) : 0;
/** 2er-Train als Ausnahme (sonst einzeln oder 4er)? */
const ausnahme = (b, sp) => b.zugN === 2 && sp.versand.nah === 4 && !b.fehlten;
/** Kleiner als der volle Train, den die Versandart bei dieser Laufzeit vorsieht? */
const klein = (b, sp) => !b.spam && b.zugN < (b.laufMs <= sp.versand.grenze ? sp.versand.nah : sp.versand.fern);
/** AGs, die im Dorf bleiben, mit Grund und Abhilfe, über dem Abschickplan (Dennis 30.12.2026 17:46). */
function bleiben(t, p, i) {
  const rest = p.doerfer.filter(d => d.spieler === i && d.uebrig > 0);
  if (!rest.length) return;
  const n = l => l.reduce((k, d) => k + d.uebrig, 0), liste = l => l.map(d => koord(d) + " " + d.name + " (" + d.uebrig + ")").join(", ");
  const nah = d => p.ziele.filter(z => z.gesperrt !== "eigen" && z.kandidaten.includes(d)), frei = d => nah(d).filter(z => !z.gesperrt).length, zu = d => nah(d).filter(z => z.gesperrt && z.gesperrt !== "schutz" && z.gesperrt !== "nacht").length;
  const leer = d => nah(d).some(z => !z.gesperrt && !z.ags && z.laufend < p.c.agsJeZiel && (!z.nurSpieler || z.nurSpieler.has(i)));
  // genug AGs für ein freies Ziel übrig, wenn ein Dorf zwei zusammen schicken dürfte?
  const v = p.spieler[i].versand, zweier = v.nah === 4 && v.fern === 1 && p.ziele.some(z => !z.gesperrt && !z.ags && z.laufend < p.c.agsJeZiel && (!z.nurSpieler || z.nurSpieler.has(i)) &&
    z.kandidaten.reduce((k, d) => k + (d.spieler === i ? Math.min(2, d.uebrig) : 0), 0) >= p.c.agsJeZiel - z.laufend);
  const gruppen = [["Kein Ziel ist rechtzeitig erreichbar", rest.filter(d => !nah(d).length)],
    ["Erreichbare Ziele liegen im Angriffsschutz oder im Nachtbonus", rest.filter(d => nah(d).length && !frei(d) && !zu(d))],
    ["Erreichbar sind nur Ziele, die in Abschnitt 6 ausgeschlossen sind", rest.filter(d => !frei(d) && zu(d))],
    ["Alle erreichbaren Ziele haben schon " + plural(p.c.agsJeZiel, "AG", "AGs"), rest.filter(d => frei(d) && !leer(d))],
    [!p.c.alle ? "Kein weiteres Ziel passt zu Versandart und Grenzen" : zweier ? "Reicht für ein freies Ziel nur mit einem 2er-Train über deiner Grenze von " + nf1.format(v.zweierMax / 3600000) + " h" : "Zu wenige AGs übrig, um ein freies Ziel voll zu machen", rest.filter(d => frei(d) && leer(d))]].filter(g => g[1].length);
  const w = el("div", "ag-bleibt"), mehr = rest.some(d => zu(d));
  w.append(el("p", "ap-warn", plural(n(rest), "AG bleibt", "AGs bleiben") + " im Dorf:"));
  gruppen.forEach(([grund, l]) => { const z = el("p", "ap-note"); z.append(el("b", null, grund + ": "), liste(l) + "."); w.append(z); });
  w.append(el("p", "ap-note", "Abhilfe: " + (p.c.alle && zweier ? "bei der Versandart " + (v.zweier ? "die 2er-Grenze anheben, " : "2er-Trains erlauben, ") : "") + (mehr ? "in Abschnitt 6 die Mindestwerte senken" + (p.c.maxLaufH ? " oder die Laufzeit verlängern" : "") + ", " : p.c.maxLaufH ? "in Abschnitt 6 die Laufzeit verlängern, " : "") + "in Abschnitt 3 weitere Ziele eintragen" + (p.c.alle ? "." : " oder in Abschnitt 5 „Alle AGs verplanen“ einschalten.")));
  t.append(w);
}
/** Spalte „Versand“: Art des Trains, Abweichungen von der Versandart farbig (Dennis 30.12.2026 16:51: gut sichtbar). */
function versandZelle(zg, sp, bau) {
  const b = zg[0], z = el("span"), plus = ueberGrenze(b, sp), warn = (t, tip) => { const x = el("b", "cp-knapp", " " + t); x.title = tip; z.append(x); };
  z.append(zg.length > 1 ? zg.length + "er-Train" : "einzeln");
  if (b.spam) z.append(" (AG-Spam)"); else if (b.fehlten && zg.length < sp.versand.nah) z.append(" (" + b.fehlten + ")");
  if (plus) warn("+" + plus + " min über der Grenze", "Voller Train mit längerer Laufzeit als eingestellt");
  if (ausnahme(b, sp)) warn("Ausnahme", "Ohne diesen 2er-Train blieben AGs im Dorf");
  if (zg.length === 1 && !b.spam && !b.fehlten && klein(b, sp)) z.append(" (Rest im Dorf)");
  if (bau) z.append(zg.length > 1 ? " (" + bau + " AG" + (bau > 1 ? "s" : "") + " noch bauen)" : " (noch bauen)");
  return z;
}
function zeigenPlan() {
  const box = $("plan"), e = ERG, p = e.plan; 
  const feste = festeTeile();
  if (!p || !p.spieler.some(sp => !istFest(sp.name))) {
    if (festeNamen().length) { box.replaceChildren(...feste); return; }
    box.replaceChildren(...(W ? feste : []), el("p", "empty", e.stand == null && S.tr.length && S.befehle.trim() ? "Noch nicht berechnet: auf „Neu berechnen“ klicken." : !e.z.ziele.length ? "Erst laufende Befehle (Abschnitt 2) oder Ziele mit Ankunft (Abschnitt 3) eintragen." : !p ? "Erst eine Ankunft eintragen (Abschnitt 3)." : "Erst eine Truppenübersicht einfügen (Abschnitt 4)."));
    return;
  }
  const teile = [...feste], sum = el("div", "df-sum"), knapp = p.ziele.filter(z => !z.erreicht).length, nacht = p.befehle.filter(b => b.nacht).length;
  [[p.ziele.length, "Ziele"], [p.befehle.length, "AG-Befehle"], [p.ziele.filter(z => z.erreicht).length + " von " + p.ziele.length, "voll belegt"]]
    .forEach(([n, t]) => { const d = el("div"); d.append(el("b", null, String(n)), " " + t); sum.append(d); });
  teile.push(sum);
  if (knapp) teile.push(el("p", "ap-warn", plural(knapp, "Ziel bleibt", "Ziele bleiben") + " ohne volle Zahl AGs, der Grund steht je Ziel in Abschnitt 6."));
  if (nacht) teile.push(el("p", "ap-warn", plural(nacht, "AG kommt", "AGs kommen") + " im Nachtbonus an, weil die letzte Off dort landet."));
  teile.push(el("p", "ap-note", "In DS-Ultimate einen Angriffsplan für Welt 259 öffnen, „Import DS-Ultimate“ (JSON) oder „Import Workbench“ (Zeilen) wählen, einfügen. Ein Train ist dort ein einziger Befehl mit allen AGs und dem gesamten Begleitschutz, etwa 200 Axt und 4 AGs. Symbol: AG. Abschickzeiten, die schon vorbei sind (durchgestrichen), kommen nicht mit."));
  p.spieler.forEach((sp, i) => {
    if (istFest(sp.name)) return;
    const b0 = sp.befehle, t = el("div", "ag-plan-sp"), trains = b0.filter(b => b.nr === 1).length, bauen = b0.filter(b => b.bauen).length;
    const alleAGs = p.doerfer.filter(d => d.spieler === i).reduce((k, d) => k + d.ags, 0);
    t.append(el("h3", null, sp.name + ": " + (b0.length < alleAGs ? b0.length + " von " + plural(alleAGs, "AG", "AGs") : (alleAGs > 1 ? "alle " : "") + plural(alleAGs, "AG", "AGs")) + " verplant" + (trains && trains < b0.length ? " in " + plural(trains, "Abschickvorgang", "Abschickvorgängen") : "")));
    bleiben(t, p, i);
    t.append(el("p", "ap-note", "Versandart: " + versandText(sp.versand) + (sp.versand.nah > 1 && b0.some(b => klein(b, sp)) ? sp.versand.nah === sp.versand.fern ? "; Dörfer mit weniger AGs schicken kleinere Trains" : "; Dörfer mit weniger als " + sp.versand.nah + " übrigen AGs schicken sie " + TRAIN[sp.versand.fern] : "") + "."));
    if (!b0.length) { t.append(el("p", "ap-note", "Keine AGs verplant. " + (p.doerfer.some(d => d.spieler === i) ? "Kein Ziel ist rechtzeitig erreichbar oder alle sind schon belegt." : "In dieser Übersicht steht kein Dorf mit AGs, die Zahl lässt sich in Abschnitt 4 anpassen."))); teile.push(t); return; }
    const wenig = b0.filter(b => b.knapp).length;
    if (wenig) t.append(el("p", "ap-warn", plural(wenig, "AG hat", "AGs haben") + " weniger als " + plural(Math.min(p.c.begleitMin, p.c.begleitAxt), "Axt", "Äxte") + " Begleitschutz, unten markiert."));
    const ersatz = b0.filter(b => b.units.sword > 0 || b.units.archer > 0 || (b.units.catapult > 0 && !b.split)).length;
    if (ersatz) t.append(el("p", "ap-note", plural(ersatz, "AG geht", "AGs gehen") + " mit Schwert, Bogen oder Katapulten als Begleitschutz, weil Axt, LKav und SKav im Dorf nicht reichen."));
    // Stammesübersicht: ob Deff-Truppen im Dorf liegen oder auswärts stehen, zeigt sie nicht (Dennis 30.12.2026 18:00)
    const unklar = e.spieler[i] && e.spieler[i].stamm ? [...new Set(b0.filter(b => b.units.sword > 0 || b.units.archer > 0 || (b.units.heavy > 0 && !b.units.axe)).map(b => koord(b.von) + " " + (b.von.name || "")))] : [];
    if (unklar.length) t.append(el("p", "ap-note cp-knapp", "Vor dem Abschicken prüfen, ob der Begleitschutz im Dorf liegt: Die Stammesübersicht zählt auch Truppen mit, die als Unterstützung auswärts stehen. Betrifft " + unklar.join(", ") + ". Mit der eigenen Übersicht dieses Spielers (Truppen, Ansicht „Alle“) plant der Planer nur Truppen ein, die im Dorf liegen."));
    if (bauen) t.append(el("p", "ap-warn", plural(bauen, "AG ist", "AGs sind") + " bis zum Abschicken noch zu bauen, unten markiert."));
    t.append(exportZeile(sp));
    // eine Zeile je Abschickvorgang (Dennis 30.12.2026 16:29): ein Train wird im Spiel mit einem Klick geschickt
    p.ziele.filter(z => z.spieler === i && z.laufend).forEach(z => z.zuege.forEach(zg => { zg[0].fehlten = plural(z.laufend, "AG läuft", "AGs laufen") + " schon"; }));
    const zuege = p.ziele.filter(z => z.spieler === i).flatMap(z => z.zuege).sort((x, y) => x[0].sendMs - y[0].sendMs);
    const schutz = zg => {
      const m = new Map();
      zg.forEach(b => { const x = truppen(b.units) || "ohne"; m.set(x, (m.get(x) || 0) + 1); });
      return (zg.length === 1 ? [...m.keys()][0] : m.size === 1 ? "je " + [...m.keys()][0] : [...m].map(([x, k]) => k + " × " + x).join("; ")) + (zg[0].split ? " (Off geteilt)" : "") + (zg.some(b => b.knapp) ? " (zu wenig Begleitschutz)" : "");
    };
    const lang = zuege.filter(zg => ueberGrenze(zg[0], sp)), zwei = zuege.filter(zg => ausnahme(zg[0], sp));
    if (lang.length) t.append(el("p", "ag-hinweis cp-knapp", plural(lang.length, "voller Train läuft", "volle Trains laufen") + " länger als die Grenze von " + nf1.format(sp.versand.grenze / 3600000) + " h, weil ihre AGs sonst im Dorf blieben, höchstens " + dauer(Math.max(...lang.map(zg => zg[0].laufMs))) + ". In der Tabelle markiert."));
    if (zwei.length) t.append(el("p", "ag-hinweis cp-knapp", plural(zwei.length, "2er-Train", "2er-Trains") + " als Ausnahme bis höchstens " + nf1.format(sp.versand.zweierMax / 3600000) + " h Laufzeit, weil sonst AGs im Dorf blieben. In der Tabelle markiert."));
    // Jede Angabe in Klammern hinter der Versandart ist über der Tabelle erklärt (Dennis 30.12.2026 17:42)
    const spam = zuege.filter(zg => zg[0].spam).reduce((k, zg) => k + zg.length, 0), nochBauen = zuege.some(zg => zg.some(b => b.bauen));
    const rest1 = zuege.some(zg => zg.length === 1 && !zg[0].spam && !zg[0].fehlten && klein(zg[0], sp)), fehlt = zuege.some(zg => zg[0].fehlten && !zg[0].spam && zg.length < sp.versand.nah);
    [[spam, "AG-Spam", plural(spam, "AG geht", "AGs gehen") + " zusätzlich mit, das Ziel hat seine " + p.c.agsJeZiel + " AGs schon. Ohne AG-Spam blieben sie im Dorf. Abschaltbar in Abschnitt 5."],
     [rest1, "Rest im Dorf", "Das Dorf hat nicht mehr genug AGs für einen vollen Train, deshalb einzeln trotz kurzer Laufzeit."],
     [fehlt, "AGs laufen schon", "Auf das Ziel laufen bereits AGs, es gehen nur so viele mit, wie noch fehlen."],
     [nochBauen, "noch bauen", "Diese AGs stehen laut Übersicht noch nicht im Dorf und müssen bis zum Abschicken gebaut sein."]]
      .filter(x => x[0]).forEach(([, name, text]) => { const h = el("p", "ap-note"); h.append(el("b", null, "„" + name + "“: "), text); t.append(h); });
    t.append(klapp("plan-" + sp.name, "Abschickliste (" + zuege.length + ")", tabelle(["Abschick", "Herkunft", "Ziel", "Versand", "Laufzeit", "Begleitschutz", "Ankunft"], zuege.map(zg => {
      const b = zg[0], letztes = zg[zg.length - 1], bau = zg.filter(x => x.bauen).length;
      return {cls: b.sendMs < Date.now() ? "vorbei" : null, zellen: [zeit(b.sendMs), koord(b.von) + " " + (b.von.name || ""), zielText(b.nach),
        versandZelle(zg, sp, bau), dauer(b.laufMs), schutz(zg),
        zeit(b.arrivalMs) + (zg.length > 1 ? " bis " + zeit(letztes.arrivalMs).slice(7) : "") + (b.versatzMs >= 1000 ? " (+" + nf1.format(b.versatzMs / 1000) + " s)" : "")]};
    }))));
    if (zuege.some(zg => zg[0].versatzMs >= 1000)) t.append(el("p", "ap-note", "„+ s“ hinter der Ankunft: so viel später als das früheste AG hinter der letzten Off, damit zwischen zwei Abschickvorgängen Zeit bleibt."));
    teile.push(t);
  });
  box.replaceChildren(...teile);
}
/* ---------- Feste Pläne und vergessene AGs (Dennis 30.12.2026 20:36 und 20:39) ----------
   S.fest: {Spieler: {stand, aktiv, zuege, loeschen, vorher}}. Jeder Export merkt den Plan; nach „Aktualisieren“ oder dem Einlesen aus
   DS-Ultimate gilt er als fest und wird nicht neu gerechnet. S.nach: {Zug-id: Vorschlag} von Hand gewählt. */
const istFest = name => !!(S.fest[name] && S.fest[name].aktiv && S.fest[name].zuege.length);
const festeNamen = () => Object.keys(S.fest).filter(istFest);
const festZuege = () => festeNamen().flatMap(n => S.fest[n].zuege);
const zugId = g => koord(g.von) + ">" + (g.nach ? koord(g.nach) : "") + "@" + (g.arrivalMs ? Math.round(g.arrivalMs / 1000) : g.nr || 0);
const ort = (x, y) => { const i = byXY.get(x * 1000 + y); return {x, y, name: i != null ? V.rows[i][4] || "" : ""}; };
/** Plan eines Spielers als fest merken, nach dem Export oder beim Abwählen neben „Neu berechnen“. befehle: aus alsTrains. */
function festMerken(name, befehle) {
  S.fest[name] = {stand: ERG.now, aktiv: true, zuege: alsZuege(name, befehle), loeschen: []};
  speichern(); neuWer();
}
const alsZuege = (name, befehle) => befehle.map(b => ({von: {x: b.von.x, y: b.von.y, name: b.von.name || ""}, nach: {x: b.nach.x, y: b.nach.y}, n: b.units.snob, sendMs: b.sendMs, arrivalMs: b.arrivalMs, units: b.units, spieler: name})).map(g => Object.assign(g, {id: zugId(g)}));
/** Auswahl neben „Neu berechnen“: wer neu gerechnet wird, wer seinen Plan behält (Dennis 30.12.2026 20:39). */
function neuWer() {
  const namen = [...new Set(S.tr.map(t => t.name).concat(festeNamen()))].filter(Boolean), box = $("neu-wer");
  box.replaceChildren();
  if (!namen.length) return;
  box.append(el("b", null, "Neu berechnen für:"));
  namen.forEach(name => {
    const f = S.fest[name], l = el("label"), i = el("input"), live = ERG && ERG.plan ? ERG.plan.spieler.find(sp => sp.name === name) : null, mitTr = S.tr.some(t => t.name === name);
    i.type = "checkbox"; i.checked = mitTr && (!istFest(name) || !!f.neu); i.disabled = !mitTr || (!istFest(name) && !(live && live.befehle.length));
    i.addEventListener("change", () => {
      if (istFest(name)) { if (i.checked) S.fest[name].neu = true; else delete S.fest[name].neu; speichern(); }
      else if (!i.checked) { festMerken(name, A.alsTrains(live.befehle)); zeigenPlan(); }
      neuWer();
    });
    l.append(i, " " + name, el("span", "ap-note", istFest(name) ? f.neu ? " (fester Plan wird ersetzt)" : " (Plan von " + uhr.format(new Date(f.stand)) + " Uhr bleibt)" : "")); box.append(l);
  });
}
/** Plan aus DS-Ultimate oder Workbench-Zeilen einlesen: nur AGs, je Spieler nach dem Herkunftsdorf. Ergebnis: Meldung. */
function festEinlesen(text) {
  const plan = K.parsePlan(text), byId = new Map((IDS || []).map((id, i) => [id, i])), m = new Map();
  let fremd = 0;
  plan.items.filter(it => K.importArt(it) === "ag").forEach(it => {
    const a = byId.get(it.source), b = byId.get(it.destination);
    if (a == null || b == null) { fremd++; return; }
    const xy = i => [Math.floor(V.rows[i][0] / 1000), V.rows[i][0] % 1000], von = ort(...xy(a)), z = ort(...xy(b)), nach = {x: z.x, y: z.y}, w = wer(von.x, von.y), name = w ? w.name : "Unbekannt";
    const l = K.travelS(W, "snob", K.dist(von, nach)) * 1000, liste = m.get(name) || m.set(name, []).get(name), n = Math.max(1, it.units.snob || 0);
    const da = liste.find(g => koord(g.von) === koord(von) && koord(g.nach) === koord(nach) && Math.abs(g.arrivalMs - it.arrivalMs) < 5000);
    if (da) { da.n += n; K.UNITS.forEach(u => { da.units[u] = (da.units[u] || 0) + (it.units[u] || 0); }); da.units.snob = da.n; return; }          // einzeln eingetragene AGs eines Trains
    liste.push({von, nach, n, sendMs: it.arrivalMs - l, arrivalMs: it.arrivalMs, units: Object.assign({}, it.units, {snob: n}), spieler: name});
  });
  // mehrere Pläne desselben Spielers nacheinander: ergänzen, gleiche Befehle nur einmal
  m.forEach((zuege, name) => {
    const alt = istFest(name) && S.fest[name].gelesen ? S.fest[name].zuege : [], da = new Set(alt.map(g => g.id));
    S.fest[name] = {stand: Date.now(), aktiv: true, gelesen: true, zuege: alt.concat(zuege.map(g => Object.assign(g, {id: zugId(g)})).filter(g => !da.has(g.id))), loeschen: []};
  });
  const n = [...m.values()].reduce((k, l) => k + l.length, 0);
  return {n, text: n ? plural(n, "AG-Befehl", "AG-Befehle") + " eingelesen: " + [...m].map(([k, l]) => k + " " + l.length).join(", ") + (fremd ? "; " + fremd + " ohne bekanntes Dorf" : "") + "." : plan.fehler[0] || "Keine AG-Befehle darin gefunden."};
}
let NACH_ERG = null;
/** Vorschläge für alle vergessenen Züge: die übrigen festen Züge und der gerechnete Plan der anderen bleiben. */
function nachRechnen() {
  const alle = festZuege(), verpasst = alle.filter(g => g.verpasst), p = ERG.plan;
  if (!verpasst.length) return NACH_ERG = null;
  const live = p ? p.spieler.filter(sp => !istFest(sp.name)).flatMap(sp => A.alsTrains(sp.befehle).map(b => ({id: "", von: b.von, nach: b.nach, n: b.units.snob, sendMs: b.sendMs, arrivalMs: b.arrivalMs, units: b.units, spieler: sp.name}))) : [];
  const ziele = ERG.frisch.map(z => ({t: z.t, ankunft: z.ankunft, laufendeAGs: z.laufend, agHer: z.agHer, prognose: z.prognose, gesperrt: z.gesperrt}));
  const ein = {verpasst, bleibt: alle.filter(g => !g.verpasst).concat(live), ziele, world: W, now: Date.now(), cfg: S.cfg};
  const beste = new Map(A.nachplanen(ein).map(r => [r.zug.id, r.wahl ? r.wahl.key : "-"]));
  const hand = Object.fromEntries(Object.entries(S.nach).filter(([id]) => beste.has(id)));
  return NACH_ERG = {r: A.nachplanen(Object.assign({gewaehlt: hand}, ein)), beste};
}
/** Neue und zu löschende Befehle der aktuellen Auswahl eines Spielers. */
function nachAuswahl(name) {
  const r = NACH_ERG ? NACH_ERG.r.filter(x => x.zug.spieler === name && x.wahl) : [];
  return {r, neu: r.flatMap(x => x.wahl.neu), weg: r.map(x => x.zug).concat(r.flatMap(x => x.wahl.ersetzt))};
}
const zugText = g => koord(g.von) + (g.nach ? " auf " + koord(g.nach) + ", Ankunft " + zeit(g.arrivalMs) : "");
function nachUebernehmen(name) {
  const f = S.fest[name], {neu, weg, r} = nachAuswahl(name), raus = new Set(weg.map(g => g.id));
  const vorher = JSON.stringify({zuege: f.zuege, loeschen: f.loeschen || []}), frisch = neu.map(g => Object.assign({}, g, {verpasst: false, neu: true})).map(g => Object.assign(g, {id: zugId(g)}));
  f.zuege = f.zuege.filter(g => !raus.has(g.id)).concat(frisch); f.vorher = vorher; f.loeschen = weg.filter(g => g.nach).map(zugText);
  r.forEach(x => { delete S.nach[x.zug.id]; });
  speichern();
}
const FREI = {};          // je Spieler: eingefügter Text und Meldung unter „Freie AGs verplanen“
const LAGE_ZUG = {frei: ["frei laut Truppenübersicht", "cp-knapp"], laeuft: ["läuft", "cp-gut"], offen: ["noch offen", ""], fehlt: ["Zeit vorbei, nicht unter den laufenden Befehlen", "cp-nein"], vorbei: ["Zeit vorbei", "cp-knapp"], da: ["angekommen", ""]};
/** Je Spieler mit festem Plan ein Block: vergessene Befehle ankreuzen, Vorschläge, Liste. */
function festeTeile() {
  const e = ERG, now = Date.now(), namen = festeNamen();
  const einlesen = el("details", "ag-mehr"), ta = el("textarea", "ap-ta"), los = el("button", "tw", "Als festen Plan einlesen"), note = el("span", FEST_NOTE[0], FEST_NOTE[1]), zeile = el("div", "ap-row");
  einlesen.append(el("summary", null, "Bestehenden Plan aus DS-Ultimate einlesen"), el("p", "ap-note", "Den Angriffsplan in DS-Ultimate exportieren (JSON oder Workbench-Zeilen) und hier einfügen, nacheinander auch die Pläne der Mitangreifer. Eingelesene Pläne sind fest: Sie werden nicht neu berechnet, und ihre Ziele bekommt kein anderer."), ta, zeile);
  ta.spellcheck = false; ta.style.minHeight = "60px"; ta.setAttribute("aria-label", "Plan aus DS-Ultimate"); los.type = "button"; zeile.append(los, note); einlesen.open = FEST_NOTE[2] == null ? !festeNamen().length : FEST_NOTE[2];
  einlesen.querySelector("summary").addEventListener("click", () => { FEST_NOTE[2] = !einlesen.open; });
  los.addEventListener("click", () => { const r = festEinlesen(ta.value); FEST_NOTE[0] = r.n ? "ap-done" : "ap-warn"; FEST_NOTE[1] = r.text; if (r.n) { FEST_NOTE[2] = true; speichern(); zeigenPlan(); zeigenStand(); } else { note.className = "ap-warn"; note.textContent = r.text; } });
  const aus = [einlesen];
  if (!namen.length) { NACH_ERG = null; return aus; }
  const befehle = e.bef.befehle.concat(...e.fremd), laufend = new Set(befehle.filter(b => b.units && b.units.snob > 0 && b.von && b.nach).map(b => koord(b.von) + ">" + koord(b.nach)));
  const mitBefehlen = new Set(befehle.filter(b => b.von).map(b => (wer(b.von.x, b.von.y) || {}).name));
  const lage = g => g.frei ? "frei" : laufend.has(koord(g.von) + ">" + (g.nach ? koord(g.nach) : "")) ? "laeuft" : g.sendMs > now ? "offen" : g.arrivalMs < now && !mitBefehlen.has(g.spieler) ? "da" : mitBefehlen.has(g.spieler) && g.arrivalMs > now ? "fehlt" : "vorbei";
  nachRechnen();
  namen.forEach(name => {
    const f = S.fest[name], t = el("div", "ag-plan-sp"), knoepfe = el("div", "ap-row"), knopf = (text, fn, tip) => { const b = el("button", "tw", text); b.type = "button"; if (tip) b.title = tip; b.addEventListener("click", () => fn(b)); return b; };
    const neuRechnen = () => { speichern(); zeigenPlan(); neuWer(); }, verpasst = f.zuege.filter(g => g.verpasst), fehlen = f.zuege.filter(g => !g.verpasst && lage(g) === "fehlt");
    t.append(el("h3", null, name + ": fester Plan mit " + plural(f.zuege.length, "Befehl", "Befehlen")),
      el("p", "ap-note", "Stand " + uhr.format(new Date(f.stand)) + " Uhr. Er bleibt, bis " + name + " oben bei „Neu berechnen für“ angekreuzt ist. Hast du einen Befehl nicht abgeschickt, füg deine aktuelle Truppenübersicht ein oder kreuz ihn unten in der Liste an, dann erscheinen Vorschläge für diese AGs."));
    if (fehlen.length) knoepfe.append(knopf(plural(fehlen.length, "fehlenden Befehl", "fehlende Befehle") + " ankreuzen", () => { fehlen.forEach(g => { g.verpasst = true; }); delete f.neu; neuRechnen(); }, "Abschickzeit vorbei, aber nicht unter den laufenden Befehlen"));
    const offene = () => f.zuege.filter(g => !g.verpasst && g.nach && g.sendMs > Date.now());
    if (offene().length) knoepfe.append(knopf("Für DS-Ultimate kopieren (" + offene().length + ")", b => { const ex = A.exportDSU(offene().map(x => Object.assign({slow: "snob"}, x)), idVon, {title: "AGs " + name, world: WELT}); kopieren(ex.text, b, ex.n); delete f.neu; speichern(); neuWer(); }, "Alle noch offenen Befehle dieses festen Plans"));
    knoepfe.append(knopf("Festen Plan entfernen", () => { delete S.fest[name]; neuRechnen(); }, "Danach gilt für diesen Spieler wieder der gerechnete Plan"));
    if (f.vorher) knoepfe.append(knopf("Letzte Änderung zurücknehmen", () => { const v = JSON.parse(f.vorher); f.zuege = v.zuege; f.loeschen = v.loeschen; delete f.vorher; neuRechnen(); }));
    t.append(knoepfe);
    // aktuelle Truppenübersicht einfügen, freie AGs daraus verplanen (Dennis 30.12.2026 20:56)
    const st = FREI[name] || (FREI[name] = {text: "", note: "", cls: "ap-note"}), feld = el("textarea", "ap-ta"), fz = el("div", "ap-row"), hatTr = S.tr.some(x => x.name === name);
    feld.value = st.text; feld.spellcheck = false; feld.style.minHeight = "44px"; feld.placeholder = "Aktuelle Truppenübersicht von " + name + " (Übersichten › Truppen, Ansicht „Alle“, Strg+A) hier einfügen" + (hatTr ? "; leer: die letzte aus Abschnitt 4" : ""); feld.setAttribute("aria-label", "Aktuelle Truppenübersicht von " + name);
    feld.addEventListener("input", () => { st.text = feld.value; });
    fz.append(knopf("Freie AGs verplanen", () => {
      const fertig = (cls, text) => { st.cls = cls; st.note = text; zeigenPlan(); };
      if (st.text.trim()) {
        const w = besitzer(lies(st.text).villages);
        if (!w) return fertig("ap-warn", "Truppenübersicht nicht erkannt (Übersichten › Truppen, Ansicht „Alle“, Strg+A).");
        if (w.name !== name) return fertig("ap-warn", "Diese Übersicht gehört " + w.name + ", nicht " + name + ".");
        truppenDazu(st.text); st.text = ""; truppenListe(); rechnen();
      }
      const tr = S.tr.find(x => x.name === name);
      if (!tr) return fertig("ap-warn", "Erst die aktuelle Truppenübersicht von " + name + " einfügen.");
      f.zuege = f.zuege.filter(g => !g.frei);
      const x = A.freieZuege({villages: standVon(tr).villages, zuege: f.zuege, laeuft: g => lage(g) === "laeuft", now: Date.now(), groesse: A.versand(tr.versand, A.einstellungen(S.cfg)).nah, cfg: S.cfg, spieler: name}), ids = new Set(x.vergessen);
      f.zuege.forEach(g => { g.verpasst = ids.has(g.id); }); f.zuege.push(...x.neu); delete f.neu; S.nach = {};
      speichern(); zeigenStand();
      fertig(x.fehlen.length ? "ap-warn" : "ap-done", (x.frei ? plural(x.frei, "AG ist", "AGs sind") + " frei" + (x.vergessen.length ? ", davon " + plural(x.vergessen.length, "vergessener Befehl", "vergessene Befehle") : "") + ". Vorschläge stehen darunter." : "Keine freien AGs: Alles, was im Dorf steht, ist für noch offene Befehle verplant.") +
        (x.fehlen.length ? " Für offene Befehle fehlen noch AGs: " + x.fehlen.map(d => koord(d.von) + " " + d.von.name + " (" + d.n + ")").join(", ") + "." : ""));
    }), el("span", st.cls, st.note));
    t.append(feld, fz);
    const wahl = nachAuswahl(name);
    if (verpasst.length) {
      t.append(el("p", "ap-note", "Vorschläge gerechnet für " + uhr.format(new Date(now)) + " Uhr, Abschick frühestens " + A.einstellungen(S.cfg).vorlaufMin + " Minuten später (Abschnitt 5). „Nach der letzten Off“: je länger, desto eher steht wieder Deff im Dorf."));
      verpasst.forEach(g => t.append(vorschlagKasten(g)));
      const senden = (text, fn) => knopf(text, b => { const neu = nachAuswahl(name).neu; fn(neu, b); nachUebernehmen(name); setTimeout(neuRechnen, 900); });
      const r = el("div", "ap-row"), n = wahl.neu.length;
      if (n) r.append(senden("Übernehmen und für DS-Ultimate kopieren (" + n + ")", (neu, b) => { const ex = A.exportDSU(neu.map(x => Object.assign({slow: "snob"}, x)), idVon, {title: "AGs " + name + " Nachtrag", world: WELT}); kopieren(ex.text, b, ex.n); }),
        senden("Übernehmen und als Workbench-Zeilen kopieren", (neu, b) => { const ex = A.exportWB(neu.map(x => Object.assign({slow: "snob"}, x)), idVon); kopieren(ex.text, b, ex.n); }));
      if (wahl.weg.some(g => g.nach)) t.append(el("p", "ap-note", "Dafür in DS-Ultimate löschen: " + wahl.weg.filter(g => g.nach).map(zugText).join("; ") + "."));
      t.append(r);
    } else if (f.loeschen && f.loeschen.length) t.append(el("p", "ag-hinweis cp-knapp", "Übernommen. In DS-Ultimate noch löschen: " + f.loeschen.join("; ") + "."));
    const rang = {frei: 0, fehlt: 0, vorbei: 1, offen: 2, laeuft: 3, da: 4}, liste = f.zuege.slice().sort((a, b) => a.sendMs - b.sendMs);
    const tab = table([["Nicht geschickt", "l"], ["Abschick", "num", true], ["Herkunft", "l", "text"], ["Ziel", "l", "text"], ["AGs", "num", true], ["Laufzeit", "num", true], ["Ankunft", "num", true], ["Stand", "l", true]], liste.map(g => {
      const l = el("label"), i = el("input"), s = LAGE_ZUG[lage(g)]; i.type = "checkbox"; i.checked = !!g.verpasst; i.setAttribute("aria-label", "Nicht geschickt: " + zugText(g));
      i.addEventListener("change", () => { if (g.frei) f.zuege = f.zuege.filter(x => x !== g); g.verpasst = i.checked; if (!i.checked) delete S.nach[g.id]; delete f.neu; neuRechnen(); });
      l.append(i, g.verpasst ? " vergessen" : ""); l.className = "ag-lauf-z";
      return [[l, "l"], [g.nach ? zeit(g.sendMs) : "–", "num", g.sendMs], [koord(g.von) + " " + (g.von.name || ""), "l"], [g.nach ? zielText(g.nach) : "–", "l"], [String(g.n), "num", g.n], [g.nach ? dauer(g.arrivalMs - g.sendMs) : "–", "num", g.nach ? g.arrivalMs - g.sendMs : 0],
        [g.nach ? zeit(g.arrivalMs) : "–", "num", g.arrivalMs || 0], [el("span", s[1], (g.neu ? "neu, " : "") + s[0]), "l", rang[lage(g)]]];
    }), {sort: 1, dir: "asc"}), platz = el("div", "ap-scroll cp-tab ag-lauf"); platz.append(tab);
    t.append(klapp("fest-" + name, "Befehle im festen Plan (" + f.zuege.length + ")", platz));
    aus.push(t);
  });
  return aus;
}
const FEST_NOTE = ["ap-note", "", null];          // Klasse und Text der Meldung, Kasten offen (null: offen, solange es keinen festen Plan gibt)
const VORSCHLAG = {spaeter: "gleiches Ziel, später", ziel: "anderes Ziel", tausch: "Tausch"};
/** Vorschläge für einen vergessenen Zug, zum Auswählen. */
function vorschlagKasten(g) {
  const r = NACH_ERG.r.find(x => x.zug.id === g.id), box = el("div", "ag-nach"), gewaehlt = r.wahl ? r.wahl.key : "-", beste = NACH_ERG.beste.get(g.id);
  box.append(el("b", null, koord(g.von) + " " + (g.von.name || "") + ": " + plural(g.n, "AG", "AGs") + (g.nach ? ", geplant auf " + zielText(g.nach) + " um " + zeit(g.sendMs).slice(7, 15) : ", frei laut Truppenübersicht")));
  if (!r.vorschlaege.length) { box.append(el("p", "ap-warn", "Kein Vorschlag: Kein Dorf, dem genau " + plural(g.n, "AG fehlt", "AGs fehlen") + ", ist höchstens " + A.einstellungen(S.cfg).nachSpaetMin + " Minuten nach seiner letzten Off" + (S.cfg.ohneNacht ? " und außerhalb des Nachtbonus" : "") + " erreichbar. Die AGs bleiben im Dorf.")); return box; }
  const liste = r.vorschlaege.slice(0, 6), gleich = r.vorschlaege.find(v => v.art === "spaeter"); if (gleich && !liste.includes(gleich)) liste.push(gleich); if (r.wahl && !liste.some(v => v.key === gewaehlt)) liste.push(r.wahl);
  const waehlen = key => { if (key === beste) delete S.nach[g.id]; else S.nach[g.id] = key; speichern(); zeigenPlan(); };
  const radio = key => { const i = el("input"); i.type = "radio"; i.name = "nach-" + g.id; i.checked = key === gewaehlt; i.setAttribute("aria-label", key === "-" ? "Im Dorf lassen" : "Vorschlag wählen"); i.addEventListener("change", () => waehlen(key)); return i; };
  const spaet = ms => ms < 60000 ? "pünktlich" : ms < 3600000 ? Math.round(ms / 60000) + " min später" : dauer(ms).slice(0, -3) + " h später";
  const zeilen = liste.map(v => {
    const x = v.neu[0], y = v.neu[1], pr = v.z.prognose, art = el("span"), d = pr && pr.offs.length ? lageKurz("Volle Deff im Dorf", pr.deff, pr.offs) : null;
    art.append(VORSCHLAG[v.art] + (v.art === "tausch" ? " mit " + koord(y.von) + ": " + koord(y.von) + " übernimmt " + koord(y.nach) + ", Abschick " + zeit(y.sendMs).slice(7, 15) + ", " + spaet(y.arrivalMs - zielAnkunft(y)) : ""));
    if (v.key === beste) art.append(" ", el("b", "cp-gut", "empfohlen"));
    return [[radio(v.key), "l"], [art, "l"], [zielText(x.nach), "l"], [zeit(x.sendMs), "num"], [dauer(x.laufMs), "num"], [zeit(x.arrivalMs), "num"], [spaet(x.arrivalMs - zielAnkunft(x)), "l " + (x.arrivalMs - zielAnkunft(x) < 60000 ? "cp-gut" : "cp-knapp")],
      [d ? el("span", "cp-text cp-" + d.art, d.text) : "unbekannt", "l", null, d ? d.hinweis : null]];
  }).concat([[[radio("-"), "l"], ["im Dorf lassen", "l"], ["–", "l"], ["–", "num"], ["–", "num"], ["–", "num"], ["–", "l"], ["–", "l"]]]);
  const platz = el("div", "ap-scroll cp-tab"); platz.append(table([["", "l"], ["Vorschlag", "l"], ["Ziel", "l"], ["Abschick", "num"], ["Laufzeit", "num"], ["Ankunft", "num"], ["Nach der letzten Off", "l"], ["Clean bei voller Deff", "l"]], zeilen));
  box.append(platz); return box;
}
/** Früheste Ankunft am Ziel hinter der letzten Off; Ziele ohne laufende Befehle: die Ankunft aus dem festen Plan. */
function zielAnkunft(g) {
  const z = ERG.frisch.find(x => koord(x.t) === koord(g.nach));
  if (z) return z.ankunft;
  const alt = festZuege().find(x => x.nach && koord(x.nach) === koord(g.nach) && x.id); return alt ? alt.arrivalMs : g.arrivalMs;
}
setInterval(() => { if (ERG && NACH_ERG && !document.hidden && !$("plan").contains(document.activeElement)) zeigenPlan(); }, 30000);          // Abschickzeiten der Vorschläge laufen mit
function exportZeile(p) {          // p: Abschickplan eines Spielers {name, befehle}
  const alle = A.alsTrains(p.befehle), offen = () => alle.filter(b => b.sendMs > Date.now());
  const meta = () => ({title: "AGs " + p.name + " " + K.fmtZeit(ERG.now).slice(0, 6), world: WELT});
  const row = el("div", "ap-row"), n = offen().length;
  const knopf = (t, f) => { const b = el("button", "tw", t); b.type = "button"; b.addEventListener("click", () => f(b)); row.append(b); };
  knopf("Für DS-Ultimate kopieren (" + n + ")", b => { const ex = A.exportDSU(offen(), idVon, meta()); kopieren(ex.text, b, ex.n); festMerken(p.name, alle); });
  knopf("als Workbench-Zeilen kopieren", b => { const ex = A.exportWB(offen(), idVon); kopieren(ex.text, b, ex.n); festMerken(p.name, alle); });
  knopf("als Datei", () => { festMerken(p.name, alle); herunterladen(A.exportDSU(offen(), idVon, meta()).text, "ags_" + p.name.replace(/[^\p{L}\p{N}_-]+/gu, "_") + "_" + K.fmtZeit(ERG.now).slice(0, 5).replace(".", "-") + ".json"); });
  const weg = alle.length - n, fehlt = A.exportDSU(offen(), idVon, {}).fehlt.length;
  if (weg || fehlt) row.append(el("span", "ap-note", (weg ? plural(weg, "Abschickzeit", "Abschickzeiten") + " schon vorbei, nicht im Export" : "") +
    (weg && fehlt ? "; " : "") + (fehlt ? plural(fehlt, "Befehl", "Befehle") + " ohne Dorf-ID in den Weltdaten" : "") + "."));
  return row;
}

/* ---------- Bedienung ---------- */
let timer = null;
function spaeter(f, ms = 250) { clearTimeout(timer); timer = setTimeout(f, ms); }
/** Eingabe geändert: erst rechnen, wenn kurz nichts mehr kommt (Dennis 30.12.2026 17:50, jeder Pfeilklick rechnete neu). ms: ZAHL für
    Zahlenfelder, sonst nur so viel, dass Häkchen und Auswahl sofort sichtbar umspringen. Der Plan selbst wartet auf „Neu berechnen“. */
const ZAHL = 600;
function anstossen(ms = 30) {
  speichern(); zeigenStand();
  spaeter(() => { rechnen(); zeigen(); }, ms);
}
function felder() {
  $("bef").value = S.befehle;
  bereichFelder(); $("ziele").value = S.ziele; $("ankunft").value = S.ankunft;
  // Felder, deren Inhalt schon übernommen ist: leer, auch wenn der Browser beim Neuladen alten Text wiederherstellt
  ["tr", "upd-bef", "upd-tr", "upd-name", "fremd", "fremd-name", "dorf"].forEach(id => { $(id).value = ""; });
  $("modi-lz").replaceChildren(); $("modi-lz").hidden = true;          // baut zeigen() neu auf
  $("modi").replaceChildren(...MODI.map(([m, t, s]) => {
    const b = el("button", "ag-modus"); b.type = "button"; b.dataset.m = m;
    b.append(el("b", null, t), el("small", null, s));
    b.addEventListener("click", () => { S.cfg.modus = m; anstossen(); });
    return b;
  }));
  const c = A.einstellungen(S.cfg);
  const zeilen = liste => liste.map(([name, felder, text]) => optZeile(name, felder.map(([k, einheit]) => {
    const l = el("label"), i = el("input"), an = k.endsWith("?"), key = an ? k.slice(0, -1) : k;
    if (an) { i.type = "checkbox"; i.checked = !!S.cfg[key]; } else { i.className = "df-in"; i.type = "number"; i.min = A.GRENZEN[key][0]; i.max = A.GRENZEN[key][1]; i.value = c[key]; }
    i.setAttribute("aria-label", name + (einheit ? ", " + einheit : ""));
    i.addEventListener("change", () => { S.cfg[key] = an ? i.checked : i.value; anstossen(an ? 30 : ZAHL); });
    l.append(i, " " + einheit); return l;
  }), text()));
  $("cfg").replaceChildren(...zeilen(CFG));
  $("cfg-clean").replaceChildren(...zeilen(CFG_CLEAN));
}
[["bef", "befehle"], ["ziele", "ziele"], ["ankunft", "ankunft"]].forEach(([id, k]) => $(id).addEventListener("input", () => {
  S[k] = $(id).value; speichern(); spaeter(() => { rechnen(); zeigen(); });
}));
$("tr").addEventListener("input", () => {          // eingefügte Übersicht sofort übernehmen, Feld frei für den nächsten Spieler
  const text = $("tr").value, n = $("tr-note");
  if (!text.trim()) { if (n.className === "ap-warn") n.textContent = ""; return; }
  const x = truppenDazu(text);
  n.className = x.fehler ? "ap-warn" : "ap-done";
  if (x.fehler) { n.textContent = "Nicht übernommen: " + x.fehler; return; }
  $("tr").value = ""; speichern(); truppenListe(); rechnen(); zeigen();
  n.textContent = x.name + ": " + plural(x.villages.length, "Dorf", "Dörfer") + (x.neu ? " übernommen." : ", alter Stand ersetzt.") + " Weitere Übersichten können jetzt hier eingefügt werden.";
});
/* Plan leeren (Dennis 30.12.2026 13:46): alles außer Modus und Einstellungen; der alte Stand bleibt bis zum Neuladen für „rückgängig“. */
let VORHER = null, VORHER_PLAN = null;
function allesNeu(zurueck) { clearTimeout(timer); speichern(); felder(); truppenListe(); ["tr-note", "upd-note", "fremd-note", "dorf-note"].forEach(id => { $(id).textContent = ""; }); if (zurueck) planZurueck(); else rechnen(); zeigen(true); }
$("leeren").addEventListener("click", () => { $("leeren-frage").hidden = !$("leeren-frage").hidden; $("leeren-note").hidden = true; });
$("leeren-nein").addEventListener("click", () => { $("leeren-frage").hidden = true; });
$("leeren-ja").addEventListener("click", () => {
  VORHER = JSON.stringify(S); try { VORHER_PLAN = localStorage.getItem(PLANSPEICHER); localStorage.removeItem(PLANSPEICHER); } catch (e) { VORHER_PLAN = null; }
  ERG = null;
  S = Object.assign(leererPlan(), {sortierung: S.sortierung, cfg: S.cfg});
  $("leeren-frage").hidden = true;
  allesNeu();
  const n = $("leeren-note"), z = el("button", "tw", "Rückgängig"); z.type = "button";
  z.addEventListener("click", () => { S = JSON.parse(VORHER); n.hidden = true; try { if (VORHER_PLAN) localStorage.setItem(PLANSPEICHER, VORHER_PLAN); } catch (e) { /* ohne Speicher */ } allesNeu(true); });
  n.replaceChildren("Der Plan ist leer. ", z); n.hidden = false;
});
$("upd-wer").addEventListener("change", () => { $("upd-name-l").hidden = $("upd-wer").value !== "\u0000neu"; });
$("upd-los").addEventListener("click", () => {          // Plan aktualisieren (Dennis 18.12.2026 07:18): neue Stände ersetzen die alten
  const b = $("upd-bef").value, t = $("upd-tr").value, n = $("upd-note");
  const warnen = x => { n.className = "ap-warn"; n.textContent = x; };
  if (!b.trim() && !t.trim()) return warnen("Erst Befehls- oder Truppenübersicht einfügen.");
  const w = $("upd-wer").value, name = w === "\u0000neu" ? $("upd-name").value.trim() || spielerDerBefehle(b) : w;
  if (b.trim() && w === "\u0000neu" && !name) return warnen("Für einen neuen Spieler einen Namen eintragen.");
  if (t.trim() && !lies(t).villages.length) return warnen("Truppenübersicht nicht erkannt (Übersichten › Truppen, Ansicht „Alle“, oder Stamm › Mitglieder › Truppen, Strg+A). Nichts geändert.");
  const vorher = JSON.stringify(S);          // für „Rückgängig“ (Dennis 30.12.2026 20:44)
  if (b.trim()) {
    if (w === "") S.befehle = b;
    else S.fremd = S.fremd.filter(f => f.name !== name).concat({name, text: b});   // anderer Spieler: seine Übersicht ersetzen oder neu
  }
  const x = t.trim() ? truppenDazu(t) : null;
  speichern(); $("upd-bef").value = ""; $("upd-tr").value = ""; $("bef").value = S.befehle;
  $("upd-name").value = "";
  if (x) truppenListe();
  rechnen(); zeigen();
  const p = ERG.plan;
  n.className = "ap-done";
  n.textContent = "Aktualisiert " + hmf.format(new Date()) + " Uhr: " + [b.trim() && (w === "" ? "deine Befehle" : "Befehle von " + name), x && "Truppen von " + x.name].filter(Boolean).join(" und ") + (x && x.neu ? " übernommen" : " ersetzt") +
    "; " + plural(ERG.frisch.reduce((m, z) => m + z.laufend, 0), "AG läuft", "AGs laufen") + ". " + (p || festeNamen().length ? "Der Plan ist unverändert. Zum Anpassen „Neu berechnen“, vergessene AGs in Abschnitt 7 ankreuzen." : "Jetzt „Neu berechnen“.");
  const zk = el("button", "tw", "Rückgängig"); zk.type = "button"; zk.title = "Übersichten von vor dem Aktualisieren wiederherstellen";
  zk.addEventListener("click", () => { const fest = S.fest, nach = S.nach; S = Object.assign(JSON.parse(vorher), {fest, nach}); speichern(); felder(); truppenListe(); rechnen(); zeigen(); n.className = "ap-note"; n.textContent = "Übersichten von vorher wiederhergestellt."; });
  n.append(" ", zk);
});
/** Spieler, aus dessen Dörfern die meisten Befehle einer Übersicht kommen. */
function spielerDerBefehle(text) { const w = besitzer(K.parseBefehle(text, Date.now(), SPALTEN).befehle.map(b => b.von)); return w ? w.name : ""; }
$("fremd-dazu").addEventListener("click", () => {
  const text = $("fremd").value, name = $("fremd-name").value.trim() || spielerDerBefehle(text) || "Spieler " + (S.fremd.length + 1), n = $("fremd-note");
  const anz = text.trim() ? K.parseBefehle(text, Date.now(), SPALTEN).befehle.length : 0;
  n.className = anz ? "ap-done" : "ap-warn";
  if (!anz) { n.textContent = "Keine laufenden Angriffe erkannt."; return; }
  S.fremd = S.fremd.filter(f => f.name !== name).concat({name, text});   // gleicher Name: ersetzt die alte Übersicht
  speichern(); $("fremd").value = ""; $("fremd-name").value = "";
  rechnen(); zeigen();
  n.textContent = name + ": " + plural(anz, "Angriff", "Angriffe") + " übernommen, Plan neu gerechnet.";
});
$("dorf-dazu").addEventListener("click", () => {
  const seiten = A.leseDorfseiten($("dorf").value), n = $("dorf-note");
  n.className = seiten.length ? "ap-done" : "ap-warn";
  if (!seiten.length) { n.textContent = "Keine Dorfseite erkannt (Zeile „Koordinaten:“ fehlt)."; return; }
  dorfDazu(seiten); speichern(); $("dorf").value = "";
  rechnen(); zeigen();
  n.textContent = seiten.map(x => koord(x.t) + ": " + plural(x.befehle.length, "laufender Angriff", "laufende Angriffe")).join("; ") + ", Plan neu gerechnet.";
});
$("neu-los").addEventListener("mousedown", () => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });   // Feld, in dem noch getippt wird, übernehmen
$("neu-leiste-los").addEventListener("click", () => { if (document.activeElement) document.activeElement.blur(); $("neu-los").click(); });
$("neu-los").addEventListener("click", () => {
  clearTimeout(timer); neuPlanen(); zeigen(true);
  // Vergleich mit dem Plan beim letzten Klick
  const neu = ERG.plan ? ERG.plan.befehle : [], weg = b => koord(b.von) + ">" + koord(b.nach), n = andersAls(VERGLEICH.befehle, neu, weg);
  const m = n ? 0 : andersAls(VERGLEICH.befehle, neu, b => weg(b) + "@" + b.sendMs + JSON.stringify(b.units));
  zeigenStand("Seit " + VERGLEICH.seit + (n ? (n === 1 ? " ist 1 AG" : " sind " + n + " AGs") + " anders verplant." : m ? " haben " + plural(m, "AG", "AGs") + " eine andere Zeit oder anderen Begleitschutz." : " hat sich am Plan nichts geändert."));
  VERGLEICH = {befehle: neu, seit: "dem letzten Klick"};
});
let VERGLEICH = {befehle: [], seit: "dem Öffnen der Seite"};
$("neu-laden").addEventListener("click", () => { speichern(); location.replace(location.pathname + "?neu=" + Date.now()); });   // Seite und Skripte frisch, Eingaben bleiben im Browser
/* Während in einem Feld getippt wird, das erst beim Verlassen rechnet, gilt der Stand nicht mehr als vollständig */
$("seite").addEventListener("input", ev => {
  if (!ERG || ev.target.closest("#clean .ap-row") || ev.target.type === "checkbox" || ev.target.tagName === "SELECT") return;
  setTimeout(() => { if (OFFEN.some(([id]) => id === ev.target.id)) return zeigenStand(); $("neu-stand").className = "ap-warn"; $("neu-stand").textContent = "Eingabe geändert, wird übernommen, sobald du das Feld verlässt oder „Neu berechnen“ klickst."; }, 0);
});
$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });

/* ---------- Start ---------- */
(async function () {
  laden();
  felder();
  $("plan").replaceChildren(el("p", "empty", "Lade Weltdaten …"));
  const lade = n => loadData(n).catch(() => null);
  const [players, villages, ids, units, angriff, moral] = await Promise.all(["players", "villages", "dorf_ids", "units", "angriff", "moral"].map(lade));
  if (!players || !villages) { $("plan").replaceChildren(el("p", "ap-warn", "Weltdaten nicht verfügbar.")); return; }
  P = players; V = villages;
  pIdx = Object.fromEntries(P.fields.map((f, i) => [f, i]));
  IDS = ids && ids.ids && ids.ids.length === V.rows.length ? ids.ids : null;
  V.rows.forEach((r, i) => byXY.set(r[0], i));
  W = K.makeWorld(units, angriff);
  SPALTEN = units && units.units ? units.units.map(u => u.id).concat(["militia"]) : undefined;
  if (angriff && angriff.world) WELT = angriff.world;
  GELESEN.clear();
  JOIN = moral && moral.join_days ? moral.join_days : null;
  namenErgaenzen();
  speichern();
  truppenListe();
  planZurueck();
  if (ERG.plan) VERGLEICH = {befehle: ERG.plan.befehle, seit: "dem letzten Klick"};
  zeigen(true);
})();
