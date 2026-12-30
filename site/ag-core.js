/* AG-Planer (Wunsch Dennis 18.12.2026 04:52): AGs aus den eigenen Dörfern auf Ziele planen, nach dem Vorbild des Deffplaners,
   Export für DS-Ultimate.

   Eingaben: Ziele (Koordinaten, je Zeile optional eine eigene Ankunft) und Truppenübersicht, Ansicht „Alle“.
   Modus (Dennis): die AGs eines Dorfs
   - einzeln: jedes AG des Dorfs geht auf ein anderes Ziel, ein Ziel bekommt seine AGs aus mehreren Dörfern,
   - als 2er-Train: je zwei AGs eines Dorfs zusammen auf ein Ziel,
   - als 4er-Train: je vier AGs eines Dorfs zusammen auf ein Ziel.
   - nach Laufzeit (Dennis 30.12.2026 15:09): bis grenzeH Stunden Laufzeit als Train (nah), darüber einzeln (fern).
   Der Modus gilt allgemein (cfg) und je Spieler abweichend (spieler[].versand). Er ist eine Obergrenze je Dorf und Ziel (16:29).
   Umsetzung (Claude, Code-Ebene):
   - Ein Zug = n AG-Befehle aus einem Dorf auf ein Ziel (n = 1, 2 oder 4). Ein Dorf mit a AGs stellt floor(a / n) Züge.
   - Alle AGs verplanen (Dennis 30.12.2026 14:18): was nach den Zügen übrig ist (Dörfer mit weniger als n AGs, Züge ohne passendes
     Ziel), geht aus mehreren Dörfern eines Spielers in kleineren Trains auf die Ziele, die noch keine AGs haben, wieder nach Rang
     und mit kurzer Laufzeit, je Dorf und Ziel nie mehr, als der Modus erlaubt. Ein Ziel wird auch dabei nur ganz belegt. Was dann noch übrig ist, bleibt im Dorf und wird
     gemeldet oder geht mit AG-Spam auf belegte Ziele.
   - Je Ziel agsJeZiel AGs, also ceil(agsJeZiel / n) Züge aus verschiedenen Dörfern. Ankunft der AGs eines Ziels nacheinander im
     Abstand abstandMs ab der Zielankunft; innerhalb eines Trains gibt das Spiel den Abstand vor (attack_gap_ms, 200 ms, Dennis
     30.12.2026 16:29). Die Züge eines Ziels laufen in der Reihenfolge ihres Abschicks ein.
   - Verteilung (Dennis 18.12.2026 05:26, neu 30.12.2026 13:46): welche Ziele AGs bekommen, entscheidet der Rang: zuerst Ziele, die
     nach der Clean-Prognose auch gegen eine volle Deff leer sind, dann die, die nur gegen eine Off im Dorf leer sind, dann der
     Rest. Ist eine volle Deff nicht zu schaffen, zählt darin, wie viel von ihr die Offs wegräumen, sonst die Offs, gewichtet mit
     Truppenzahl und Moral; bei etwa gleichem Wert geht die kürzere Laufzeit vor. Für die so gewählten
     Ziele hat die Verteilung über alle Dörfer die kleinste Summe der Laufzeiten (Belegung). Ein Ziel wird nur ganz belegt, sonst
     gar nicht, damit keine AGs in halben Trains stecken. Erreichbar heißt Abschick frühestens jetzt plus vorlaufMin und
     höchstens snob_max_dist Felder.
   - Vorrang (Dennis 30.12.2026 15:00: kurze Laufzeiten höher gewichten): „rang“ wie oben. Sonst werden Ziele und Dörfer zusammen
     gewählt: so viele Trains wie möglich, darunter die kleinste Summe aus Laufzeit und Aufschlag. Der Aufschlag ist für ein
     Ziel umso größer, je schlechter seine Prognose ist, höchstens rund UMWEG Stunden („ausgewogen“ 6, „kurz“ 2, „kuerzeste“ 0).
     maxLaufH: AGs laufen nie länger, 0 = keine Grenze.
   - Mehrere Spieler (30.12.2026): je Spieler eine Truppenübersicht; ein Ziel bekommt seine AGs immer von einem Spieler, sonst ist
     offen, wer das Dorf bekommt. AG-Zahl je Dorf von Hand (ags), Fehlende sind als „bauen“ markiert.
   - Versatz (30.12.2026): zwischen zwei Trains desselben Spielers liegen beim Abschicken mindestens versatzS Sekunden; dafür kommt
     ein Train wenn nötig etwas später an, nie früher.
   - Begleitschutz je AG (Dennis 18.12.2026 05:55): Äxte, LKav oder SKav, nie Speer (daran stirbt das AG); reicht es nicht, seit 30.12.2026 auch Schwert, Bogen, Katapult. Standard
     begleitAxt = 100 Äxte, ersatzweise LKav, sonst SKav, je 1 für 2 Äxte (also 50 LKav oder 50 SKav); aus der Zeile „eigene“ des Dorfs.
     Reicht es nicht für alle AGs des Dorfs, bekommen alle gleich viel (Dennis 30.12.2026 15:30: der Wall ist bei Ankunft der AGs
     in der Regel 0, sie brauchen nur sehr wenig). Knapp ist ein AG erst unter begleitMin Äxten. Gerechnet mit ag-kampf.js, 25 % Pech:
     leeres Dorf mit Wall 0 braucht 1 (100 % Moral) bis 3 Äxte (30 % Moral), 20 reichen auch bei Wall 1 oder einzelnen Speeren.
   - Option offSplit (Dennis 18.12.2026 05:59): die Off-Truppen des Dorfs (Axt, LKav, BBogen, SKav, Ramme, Katapult; Zeile
     „eigene“) gehen gleichmäßig verteilt mit allen AGs, die das Dorf im Plan schickt, Rest auf die ersten AGs. Deff-Dörfer
     (Einordnung wie „Dörfer sortieren“) geben nur ihre SKav mit. Ersetzt den Begleitschutz; reicht es nicht für begleitMin,
     steht das AG als knapp in der Liste.
   - Option spam (AG-Spam, Dennis 18.12.2026 06:10): nach dem Vollbelegen alle übrigen AGs so früh wie möglich hinter die letzte
     Off, bis spamMax AGs je Ziel, für möglichst viele Timing-Versuche. Am Ende laufen auf jedes Ziel mindestens
     agsJeZiel AGs, sonst keine (Dennis 30.12.2026 16:17 und 16:19: weniger als 4 adeln nicht). Neue Ziele, die ein Spieler mit
     übrigen AGs noch voll bekommt, sind da schon belegt; der Rest geht zusätzlich auf voll belegte.
   - Mindestens minOffs laufende Offs und minVoll volle Offs (mit Moral gerechnet, eff der Prognose) je Ziel (Dennis 30.12.2026
     16:14) und Dörfer ab minPunkte Punkten (16:16), sonst keine AGs. Ausgenommen sind Ziele von Hand (Abschnitt 3) und Ziele, auf die schon AGs laufen.
   Ohne DOM, im Browser window.AG (braucht window.Angriff, window.Sortieren und window.AGKampf), in Node module.exports. */
(function (root) {
"use strict";
const node = typeof module !== "undefined" && module.exports;
const K = node ? require("./angriff-core.js") : root.Angriff;
const So = node ? require("./sortieren.js") : root.Sortieren;
const Ka = node ? require("./ag-kampf.js") : root.AGKampf;

const MODI = {einzeln: 1, zug2: 2, zug4: 4};
/** Ein Train hat 4, 2 oder 1 AG, nie 3 (Dennis 30.12.2026 16:51). */
const ganz = m => m >= 4 ? 4 : m >= 2 ? 2 : m;
/** Wie AGs losgehen: {nah, fern: AGs je Train, grenze: Laufzeit in ms, bis zu der nah gilt, weit: so weit dürfen volle Trains über die
    Grenze hinaus (toleranzMin), zweier: 2er-Trains als Ausnahme, wenn sonst AGs im Dorf bleiben, höchstens zweierMax ms lang}. o (Spieler) geht vor c (allgemein). */
function versand(o, c) {
  const v = o && (MODI[o.modus] || o.modus === "laufzeit") ? o : c;
  if (v.modus !== "laufzeit") return {nah: MODI[v.modus], fern: MODI[v.modus], grenze: Infinity, weit: Infinity, zweier: false, zweierMax: 0};
  const zahl = k => { const x = v[k] != null && v[k] !== "" ? +String(v[k]).replace(",", ".") : NaN; return Number.isFinite(x) ? Math.min(GRENZEN[k][1], Math.max(0, x)) : c[k]; };
  const grenze = zahl("grenzeH") * 3600000;
  return {nah: MODI[v.nah] || MODI[c.nah], fern: MODI[v.fern] || MODI[c.fern], grenze, weit: grenze + zahl("toleranzMin") * 60000, zweier: v.zweier != null ? !!v.zweier : c.zweier, zweierMax: zahl("zweierH") * 3600000};
}
const STANDARD = {spamMax: 6, agsJeZiel: 4, begleitAxt: 100, begleitMin: 20, vorlaufMin: 5, abstandMs: 50, nachOffMs: 100, versatzS: 5,
                  wall: 20, deffSpeer: 8000, deffSchwert: 8000, offAb: 3000, maxLaufH: 0, grenzeH: 2, toleranzMin: 30, zweierH: 2, nachSpaetMin: 60, minOffs: 1, minVoll: 0, minPunkte: 0};
const GRENZEN = {spamMax: [1, 40], agsJeZiel: [1, 20], begleitAxt: [0, 5000], begleitMin: [0, 5000], vorlaufMin: [0, 600], abstandMs: [0, 999], nachOffMs: [0, 600000], versatzS: [0, 300],
                 wall: [0, 20], deffSpeer: [0, 100000], deffSchwert: [0, 100000], offAb: [0, 20000], maxLaufH: [0, 200], grenzeH: [0, 48], toleranzMin: [0, 600], zweierH: [0, 48], nachSpaetMin: [0, 1440], minOffs: [1, 20], minVoll: [0, 20], minPunkte: [0, 15000]};
/** Vorrang: so viele Stunden längere Laufzeit darf ein Ziel mit bester gegenüber einem mit schlechter Prognose kosten; rang: Rang entscheidet allein. */
const UMWEG = {rang: Infinity, ausgewogen: 6, kurz: 2, kuerzeste: 0};
/** Welche Ziele AGs bekommen dürfen: alle, mindestens gegen eine Off im Dorf clean, nur gegen eine volle Deff clean. */
const NUR = ["alle", "off", "deff"];
/** Volle Off: Annahme für Angriffe ohne bekannte Truppen und für die Off, die im Zieldorf stehen kann. */
const VOLLE_OFF = {axe: 6000, light: 2500, ram: 250};
/** Glück, zwischen dem die Prognose als sicher (auch mit Pech) oder knapp (nur mit Glück) gilt. */
const GLUECK = 0.1;
/** DS-Ultimate-Symbol AG (wie im Angriffsplaner, DSU_TYPE.ag). */
const DSU_AG = 11;
/** Off-Einheiten, die mit offSplit auf die AGs verteilt werden. */
const OFF_SPLIT = ["axe", "light", "marcher", "heavy", "ram", "catapult"];
const koord = d => d.x + "|" + d.y;

function einstellungen(cfg) {
  const c = Object.assign({}, STANDARD, {modus: cfg && (MODI[cfg.modus] || cfg.modus === "laufzeit") ? cfg.modus : "einzeln", nah: cfg && cfg.nah === "zug2" ? "zug2" : "zug4", fern: cfg && cfg.fern === "zug2" ? "zug2" : "einzeln", zweier: !(cfg && cfg.zweier === false), alle: !!(cfg && cfg.alle), ohneNacht: !!(cfg && cfg.ohneNacht), offSplit: !!(cfg && cfg.offSplit), spam: !!(cfg && cfg.spam),
                                         nur: cfg && NUR.includes(cfg.nur) ? cfg.nur : "alle",
                                         vorrang: cfg && UMWEG[cfg.vorrang] != null ? cfg.vorrang : "rang"});
  // Angriffsschutz (Dennis 30.12.2026 18:15): {von, bis} in ms, bis Infinity ohne Ende, null ohne lesbaren Beginn
  const von = cfg && cfg.schutzVon ? parseZeit(cfg.schutzVon) : null, bis = cfg && cfg.schutzBis ? parseZeit(cfg.schutzBis) : null;
  c.schutz = von != null && (bis == null || bis > von) ? {von, bis: bis == null ? Infinity : bis} : null;
  // Abschicksperre (Ankündigung im Spiel, 18:17): in dieser Zeit lassen sich keine neuen Angriffe schicken
  const sv = cfg && cfg.sendeVon ? parseZeit(cfg.sendeVon) : null, sb = cfg && cfg.sendeBis ? parseZeit(cfg.sendeBis) : null;
  c.sendesperre = sv != null && (sb == null || sb > sv) ? {von: sv, bis: sb == null ? Infinity : sb} : null;
  Object.keys(STANDARD).forEach(k => {
    const v = cfg && cfg[k] != null && cfg[k] !== "" ? +String(cfg[k]).replace(",", ".") : NaN;
    const r = ["maxLaufH", "grenzeH", "minVoll"].includes(k) ? 100 : 1;             // mit Nachkommastellen, sonst ganze Zahlen
    if (Number.isFinite(v)) c[k] = Math.min(GRENZEN[k][1], Math.max(GRENZEN[k][0], Math.round(v * r) / r));
  });
  return c;
}

const ZEIT = /(\d{1,2})\.(\d{1,2})\.(\d{2,4})?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[:.,](\d{1,3}))?/;
/** Ankunft „18.12.2026 20:00:00:000“ (Jahr, Sekunden, ms optional) → UTC ms, sonst null. */
function parseZeit(text, now) {
  const m = ZEIT.exec(String(text || ""));
  if (!m) return null;
  const j = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : K.berlinParts(now != null ? now : Date.now()).y;
  return K.berlinToUtc(j, +m[2], +m[1], +m[4], +m[5], +(m[6] || 0), m[7] ? +m[7].padEnd(3, "0") : 0);
}
/** Ziele: je Zeile Koordinaten (mehrere erlaubt) und optional eine eigene Ankunft; sonst gilt die allgemeine. Doppelte zählen einmal. */
function leseZiele(text, ankunft, now) {
  const ziele = [], fehler = [], da = new Set();
  String(text || "").split(/\r?\n/).forEach(z => {
    if (!z.trim()) return;
    const ks = [...z.matchAll(/(\d{1,3})\|(\d{1,3})/g)];
    if (!ks.length) { fehler.push(z.trim().slice(0, 40)); return; }
    const eigen = parseZeit(z.replace(/\d{1,3}\|\d{1,3}/g, " "), now);
    ks.forEach(k => {
      const t = {x: +k[1], y: +k[2]};
      if (da.has(koord(t))) return;
      da.add(koord(t));
      ziele.push({t, ankunft: eigen != null ? eigen : ankunft, eigen: eigen != null, vonHand: true});
    });
  });
  return {ziele, fehler};
}
const xyVon = d => d.x * 1000 + d.y;
/** Liegt eine Ankunft im Angriffsschutz? puffer in ms vor dem Beginn: Platz für die weiteren AGs desselben Ziels. */
const imSchutz = (c, ms, puffer) => !!c.schutz && ms != null && ms >= c.schutz.von - (puffer || 0) && ms < c.schutz.bis;
/** Befehle eines Ziels ohne die, die im Angriffsschutz ankommen: das AG kommt dann hinter die letzte Off davor. Bleibt keine Off übrig,
    unverändert, das Ziel ist dann gesperrt („schutz“). */
function ohneSchutz(t, befehle, cfg, wahl) {
  const c = einstellungen(cfg), r = c.schutz ? befehle.filter(b => !imSchutz(c, b.arrivalMs)) : befehle;
  return r.length < befehle.length && r.some(b => istOff(t, b, c, wahl)) ? r : befehle;
}
/** Truppenübersicht eines Spielers, Ansicht „Alle“ (sortieren.js) oder Stammes-Truppenübersicht (Stamm › Mitglieder › Truppen, Dennis
    30.12.2026 15:25). Die zweite zählt auch Truppen unterwegs mit: stamm ist dann true, stand die Serverzeit der Übersicht und
    eigene vorerst alles; was unterwegs ist, zieht ohneUnterwegs ab. punkteVon(x, y): Dorfpunkte, für Zeilen ohne Kopfzeile. */
function leseTruppen(text, spalten, punkteVon) {
  const r = So.leseDorfTruppen(text, spalten);
  if (r.villages.length) return Object.assign(r, {stamm: false, stand: null});
  const s = K.parseOverview(text, spalten, punkteVon);
  if (!s.stamm || !s.villages.length) return Object.assign(r, {stamm: false, stand: null});
  const z = /Serverzeit:\s*(\d{1,2}):(\d{2}):(\d{2})\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text);
  return {villages: s.villages.map(v => Object.assign({}, v, {fremd: 0, eigene: Object.assign({}, v.units)})), errors: s.errors,
          warnings: s.warnings.filter(w => !/^Stammes-Truppenübersicht: zählt auch/.test(w)), stamm: true, stand: z ? K.berlinToUtc(+z[6], +z[5], +z[4], +z[1], +z[2], +z[3], 0) : null};
}
/** Stammes-Truppenübersicht: je Dorf abziehen, was laut Befehlen (K.parseBefehleAlle) unterwegs ist: Angriffe, Rückkehrer und
    Unterstützungen, die nach stand ankommen. Frühere sind beim Stand der Übersicht schon gelandet. Ergebnis {villages, befehle: Zahl
    der Befehle aus diesen Dörfern, ags: abgezogene AGs}. */
function ohneUnterwegs(villages, befehle, stand) {
  const je = new Map(), da = new Set(villages.map(xyVon));
  let n = 0, ags = 0;
  (befehle || []).forEach(b => {
    if (!b.von || !da.has(xyVon(b.von)) || (stand != null && b.arrivalMs <= stand)) return;
    n++;
    if (!b.units) return;
    const u = je.get(xyVon(b.von)) || {};
    K.UNITS.forEach(x => { u[x] = (u[x] || 0) + (b.units[x] || 0); });
    je.set(xyVon(b.von), u);
  });
  return {villages: villages.map(v => {
    const u = je.get(xyVon(v));
    if (!u) return v;
    const eigene = Object.fromEntries(K.UNITS.map(x => [x, Math.max(0, (v.units[x] || 0) - (u[x] || 0))]));
    ags += (v.units.snob || 0) - eigene.snob;
    return Object.assign({}, v, {eigene, unterwegs: u});
  }), befehle: n, ags};
}
/** AG-Dörfer aus der Truppenübersicht (Zeile „eigene“): Dörfer mit mindestens einem AG. ags {xy: Zahl}: von Hand gesetzte AG-Zahl
    je Dorf (Dennis 30.12.2026), da: AGs laut Übersicht. */
function agDoerfer(villages, ags) {
  return (villages || []).filter(v => v.eigene).map(v => {
    const da = v.eigene.snob || 0, hand = ags ? ags[xyVon(v)] : null;
    return {x: v.x, y: v.y, name: v.name, ags: hand != null && Number.isFinite(+hand) ? Math.max(0, Math.round(+hand)) : da, da,
            truppen: Object.assign({}, v.eigene), deff: So.einordnen(v.units || v.eigene, null, K.POP).art === "deff"};
  }).filter(d => d.ags > 0);
}
/** AG-Zahlen von Hand nach einer neuen Truppenübersicht: bleiben nur, wo sie noch über der Übersicht liegen, dort seitdem kein AG
    verschwunden ist und aus dem Dorf keins läuft. Sonst würden abgeschickte AGs ein zweites Mal verplant. */
function agsNachUpdate(ags, alt, neu, laufendVon) {
  const zahl = vs => new Map((vs || []).map(v => [xyVon(v), (v.eigene && v.eigene.snob) || 0])), a = zahl(alt), n = zahl(neu), weg = new Set(laufendVon || []), aus = {};
  Object.keys(ags || {}).forEach(k => {
    const xy = +k;
    if (!n.has(xy) || weg.has(xy) || n.get(xy) < (a.has(xy) ? a.get(xy) : 0) || ags[k] <= n.get(xy)) return;
    aus[k] = ags[k];
  });
  return aus;
}

/* Angriffsübersicht je Dorf (Dennis 18.12.2026 05:11): Dorfseite eines Ziels mit Strg+A kopiert, mehrere hintereinander möglich
   (je Seite bis „Serverzeit“). Gelesen werden Koordinaten, Spieler und die Zeilen unter „Eigene Befehle“ (Herkunft, Ankunft).
   Ob ein Befehl eine Off ist, steht dort nicht: standardmäßig gelten alle als volle Off, abwählbar je Befehl (Schlüssel befehlKey). */
const SZ = /Serverzeit:\s*\d{1,2}:\d{2}:\d{2}\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/;
const ANK = /(heute|morgen|am\s+(\d{1,2})\.(\d{1,2})\.(\d{2,4})?)\s+um\s+(\d{1,2}):(\d{2}):(\d{2})(?::(\d{1,3}))?/;
function leseDorfseiten(text, now) {
  const seiten = [];
  let akt = [];
  String(text || "").split(/\r?\n/).forEach(z => { akt.push(z); if (SZ.test(z)) { seiten.push(akt); akt = []; } });
  if (akt.some(z => /Koordinaten:/.test(z))) seiten.push(akt);
  const heute = K.berlinParts(now != null ? now : Date.now());
  return seiten.map(zs => {
    const km = zs.map(z => /Koordinaten:\s*(\d{1,3})\|(\d{1,3})/.exec(z)).find(Boolean);
    if (!km) return null;
    const sz = zs.map(z => SZ.exec(z)).find(Boolean);
    const tag = sz ? {y: +sz[3], mo: +sz[2], d: +sz[1]} : heute;
    const sp = zs.find(z => /^\s*Spieler:/.test(z));
    const t = {x: +km[1], y: +km[2]}, befehle = [];
    const ab = zs.findIndex(z => /Eigene Befehle/.test(z));
    (ab >= 0 ? zs.slice(ab + 1) : []).forEach(z => {
      const m = ANK.exec(z);
      if (!m) return;
      let ms;
      if (m[2]) ms = K.berlinToUtc(m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : tag.y, +m[3], +m[2], +m[5], +m[6], +m[7], 0);
      else ms = K.berlinToUtc(tag.y, tag.mo, tag.d, +m[5], +m[6], +m[7], 0) + (m[1] === "morgen" ? 86400000 : 0);
      ms += m[8] ? +m[8].padEnd(3, "0") : 0;
      befehle.push({von: z.slice(0, m.index).trim(), arrivalMs: ms});
    });
    befehle.sort((a, b) => a.arrivalMs - b.arrivalMs);
    return {t, spieler: sp ? sp.replace(/^\s*Spieler:\s*/, "").trim() : "", befehle};
  }).filter(Boolean);
}
/** Laufende Angriffe aus der Befehlsübersicht (K.parseBefehle) je Ziel im Format der Dorfseiten. */
function seitenAusBefehle(befehle) {
  const m = new Map();
  (befehle || []).filter(b => b && b.nach && b.arrivalMs).forEach(b => {
    const k = koord(b.nach);
    if (!m.has(k)) m.set(k, {t: {x: b.nach.x, y: b.nach.y}, spieler: "", befehle: []});
    const u = b.units && K.UNITS.some(x => b.units[x] > 0) ? b.units : null;         // ohne Truppenzahlen: unbekannt, gilt als volle Off
    m.get(k).befehle.push({von: b.von ? (b.von.name ? b.von.name + " " : "") + koord(b.von) : "", arrivalMs: b.arrivalMs, ag: (u && u.snob) || 0,
                           units: u, her: b.von ? {x: b.von.x, y: b.von.y} : null});
  });
  return [...m.values()].map(s => Object.assign(s, {befehle: s.befehle.sort((a, b) => a.arrivalMs - b.arrivalMs)}));
}
/** Dorfseiten und Befehlsübersicht zusammenführen; derselbe Befehl (Ziel und Ankunft auf die ms) zählt einmal. */
function seitenZusammen(...listen) {
  const m = new Map();
  listen.flat().forEach(s => {
    const k = koord(s.t);
    if (!m.has(k)) { m.set(k, {t: s.t, spieler: s.spieler, befehle: s.befehle.slice()}); return; }
    const z = m.get(k), da = new Set(z.befehle.map(b => b.arrivalMs));
    s.befehle.forEach(b => { if (!da.has(b.arrivalMs)) z.befehle.push(b); });
    z.befehle.sort((a, b) => a.arrivalMs - b.arrivalMs);
  });
  return [...m.values()];
}
const befehlKey = (t, b) => koord(t) + "@" + b.arrivalMs;
/** Off-Truppen eines Befehls in Bauernhofplätzen, null ohne Truppenzahlen. */
const offBH = b => b.units ? OFF_SPLIT.reduce((s, u) => s + (b.units[u] || 0) * K.POP[u], 0) : null;
/** Zählt ein laufender Angriff als Off? Von Hand gesetzt gilt; sonst alles außer AGs und Angriffen mit weniger als offAb BH
    Off-Truppen (Fakes, 30.12.2026). wahl {keinOff, dochOff}: Schlüssel befehlKey. */
function istOff(t, b, c, wahl) {
  if (b.ag > 0) return false;
  const k = befehlKey(t, b);
  if (wahl && wahl.keinOff && wahl.keinOff.has(k)) return false;
  if (wahl && wahl.dochOff && wahl.dochOff.has(k)) return true;
  return b.units ? offBH(b) >= c.offAb : true;
}
/** Ersatz, wenn Axt, LKav und SKav nicht reichen, etwa in Deff-Dörfern (Dennis 30.12.2026 17:56): Schwert, Bogen, im Notfall Katapulte;
    [Einheit, so viele Äxte zählt eine]. Schwert wie bei „Fakes aufstocken“ 60 für 50 Äxte, Bogen und Katapult nach Angriffskraft
    gerundet (Claude). Kein Speer (Dennis 18.12.2026). */
const ERSATZ = [["sword", 5 / 6], ["archer", 0.5], ["catapult", 2.5]];
/** Begleitschutz in Äxten gerechnet: LKav, SKav und BBogen zählen je 2, dazu der Ersatz. */
const inAxt = u => (u.axe || 0) + 2 * (u.light || 0) + 2 * (u.heavy || 0) + 2 * (u.marcher || 0) + ERSATZ.reduce((s, [x, w]) => s + w * (u[x] || 0), 0);
/** Truppen eines Dorfs auf n AGs verteilen: je AG soll Äxte (begleit), reicht es nicht, für alle gleich viel. hat: was jedes AG schon
    dabeihat, dann wird nur aufgefüllt. */
function begleitJe(truppen, n, soll, hat) {
  const da = hat || Array.from({length: n}, () => ({})), vorhanden = Object.assign({}, truppen, {marcher: 0});
  for (let je = Math.min(soll, Math.ceil(Math.min(...da.map(inAxt)) + inAxt(vorhanden))); ; je--) {
    const av = Object.assign({}, truppen), l = da.map(h => begleit(av, Math.max(0, je - inAxt(h))));
    if (je <= 0 || l.every((e, i) => inAxt(e) + inAxt(da[i]) >= je - 1e-9)) return l;
  }
}
/**
 * Clean-Prognose eines Ziels (Dennis 30.12.2026 13:46): alle laufenden Offs in der Reihenfolge ihrer Ankunft gegen eine volle Deff
 * (deffSpeer, deffSchwert) und gegen eine volle Off im Dorf, jeweils mit angenommenem Wall. Truppen aus der Befehlsübersicht, ohne
 * Zahlen eine volle Off. o {wer, ich, wahl, world}: wer(x, y) liefert {name, points, days} des Besitzers, null bei Barbaren,
 * undefined wenn unbekannt; ich: Angreifer, wenn die Herkunft fehlt (Dorfseite).
 * Ergebnis {offs: [{b, units, moral, nacht, angreifer, angenommen}], ziel, deff, off (folge plus status), eff, stufe}.
 * status 2: clean, auch mit 10 % Pech, 1: knapp, vom Glück abhängig, 0: nicht clean. eff: Offs, umgerechnet auf volle Offs mit
 * 100 % Moral. stufe 0 bis 8: erst die Deff, dann die Off im Dorf.
 */
function prognose(t, befehle, cfg, o) {
  const c = einstellungen(cfg), world = o.world || K.WORLD_DEFAULT, wer = o.wer || (() => undefined), ziel = wer(t.x, t.y);
  const offs = befehle.filter(b => b.ag > 0 || istOff(t, b, c, o.wahl) || (b.units && !(o.wahl && o.wahl.keinOff && o.wahl.keinOff.has(befehlKey(t, b)))))
    .slice().sort((a, b) => a.arrivalMs - b.arrivalMs).map(b => {
      const angreifer = b.her ? wer(b.her.x, b.her.y) : o.ich;
      const moral = ziel === null ? 1 : ziel && angreifer && angreifer.points > 0 ? K.moral(world.moral, angreifer.points, ziel.points, ziel.days) : null;
      return {b, off: istOff(t, b, c, o.wahl), units: b.units || VOLLE_OFF, angenommen: !b.units, angreifer, moralWert: moral, moral: moral == null ? 1 : moral, nacht: K.istNacht(world, b.arrivalMs)};
    });
  const pop = world.pop || K.POP;
  const gegen = def => {
    const [pech, mitte, glueck] = [-GLUECK, 0, GLUECK].map(g => Ka.folge(offs, def, {wall: c.wall, glueck: g, pop}));
    return Object.assign(mitte, {status: pech.clean ? 2 : mitte.clean || glueck.clean ? 1 : 0});
  };
  const deff = gegen({spear: c.deffSpeer, sword: c.deffSchwert}), off = gegen(VOLLE_OFF);
  const eff = offs.reduce((s, x) => s + Ka.staerke(x.units) * x.moral / (x.nacht ? 2 : 1), 0) / Ka.staerke(VOLLE_OFF);
  return {offs, ziel, deff, off, eff, stufe: offs.length ? deff.status * 3 + off.status : 0};
}
/** Ziele um die laufenden Befehle ergänzen: hat ein Ziel Offs, kommt das erste AG nachOffMs nach der letzten an (vor jeder
    anderen Ankunftsangabe). keinOff: Schlüssel der Befehle, die keine Off sind; dochOff: kleine Angriffe, die doch eine sind.
    Ziele, auf die nur Fakes laufen, kommen nicht dazu. */
function zieleMitOffs(ziele, seiten, keinOff, cfg, dochOff) {
  const c = einstellungen(cfg), wahl = {keinOff: new Set(keinOff || []), dochOff: new Set(dochOff || [])}, m = new Map((ziele || []).map(z => [koord(z.t), Object.assign({}, z)]));
  (seiten || []).forEach(s => {
    // Laufende AGs (Befehle mit AG, nur aus der Befehlsübersicht erkennbar; Dennis 18.12.2026 07:18) zählen fürs Ziel mit und sind
    // keine Off. Neue AGs kommen hinter den letzten laufenden Befehl (Off oder AG).
    const ags = s.befehle.filter(b => b.ag > 0), offs = s.befehle.filter(b => istOff(s.t, b, c, wahl));
    if (!ags.length && !offs.length && !m.has(koord(s.t))) return;
    const z = m.get(koord(s.t)) || {t: s.t, ankunft: null};
    const zeiten = offs.concat(ags).map(b => b.arrivalMs);
    if (zeiten.length) Object.assign(z, {ankunft: Math.max(...zeiten) + c.nachOffMs, ausOffs: offs.length, laufendeAGs: ags.reduce((n, b) => n + b.ag, 0),
                                          agHer: ags.map(b => b.her).filter(Boolean)});
    m.set(koord(s.t), z);
  });
  return [...m.values()];
}

/** Begleitschutz eines AG: n Äxte, fehlende Äxte durch LKav ersetzt, dann durch SKav (je 1 für 2 Äxte, also 50 LKav oder 50 SKav
    für 100 Äxte; Verhältnis SKav von Claude angenommen, wie LKav), zuletzt durch den ERSATZ; zieht die Einheiten von av ab. */
function begleit(av, n) {
  const e = {axe: 0, light: 0, heavy: 0, sword: 0, archer: 0, catapult: 0};
  let fehlt = n;
  [["axe", 1], ["light", 2], ["heavy", 2], ...ERSATZ].forEach(([u, w]) => {
    if (fehlt < 1e-9) return;
    e[u] = Math.min(av[u] || 0, Math.ceil(fehlt / w - 1e-9)); av[u] = (av[u] || 0) - e[u]; fehlt -= e[u] * w;
  });
  return e;
}

/* ---------- Verteilung mit kleinster Summe der Laufzeiten ----------
   Je Spieler eine Belegung: Ziele brauchen b Trains aus verschiedenen Dörfern, Dörfer haben eine Zahl freier Trains. Jedes neue
   Ziel kommt über den kürzesten Verbesserungsweg dazu (Bellman-Ford über die Dörfer): bisherige Ziele bleiben voll belegt und
   wechseln höchstens das Dorf, die Summe der Laufzeiten bleibt dabei die kleinstmögliche. */
class Belegung {
  /** kosten(z): Laufzeiten aller Dörfer zu z (Float64Array), Infinity = nicht erreichbar. */
  constructor(doerfer, kosten) { this.d = doerfer; this.kosten = kosten; this.frei = doerfer.map(x => x.zuege); this.zu = new Map(); }
  kopie() { const k = new Belegung(this.d, this.kosten); k.frei = this.frei.slice(); this.zu.forEach((l, z) => k.zu.set(z, l.slice())); return k; }
  summe(z) { const k = this.kosten(z); return (this.zu.get(z) || []).reduce((s, i) => s + k[i], 0); }
  /** Ein Train mehr für z; Mehrkosten oder null, wenn keiner frei zu machen ist. */
  einer(z) {
    const n = this.d.length, w = new Float64Array(n).fill(Infinity), vor = new Array(n).fill(null), hat = this.zu.get(z) || [], kz = this.kosten(z);
    for (let i = 0; i < n; i++) if (kz[i] < Infinity && !hat.includes(i)) { w[i] = kz[i]; vor[i] = {i: -1, z}; }
    const reihen = [...this.zu].map(([z2, l]) => [z2, l, this.kosten(z2)]);
    for (let weiter = true; weiter;) {
      weiter = false;
      reihen.forEach(([z2, l, k2]) => l.forEach(i => {
        if (w[i] === Infinity) return;
        const basis = w[i] - k2[i];
        for (let j = 0; j < n; j++) if (basis + k2[j] < w[j] - 1e-6 && !l.includes(j)) { w[j] = basis + k2[j]; vor[j] = {i, z: z2}; weiter = true; }
      }));
    }
    let ziel = -1;
    for (let j = 0; j < n; j++) if (this.frei[j] > 0 && w[j] < Infinity && (ziel < 0 || w[j] < w[ziel])) ziel = j;
    if (ziel < 0) return null;
    this.frei[ziel]--;
    for (let j = ziel; ;) {
      const v = vor[j];
      if (v.i < 0) { if (!this.zu.has(z)) this.zu.set(z, []); this.zu.get(z).push(j); break; }
      const l = this.zu.get(v.z); l[l.indexOf(v.i)] = j; j = v.i;
    }
    return w[ziel];
  }
  /** b Trains für z, ganz oder gar nicht. */
  dazu(z, b) {
    if (this.freie() < b) return null;
    const frei = this.frei.slice(), zu = new Map([...this.zu].map(([k, l]) => [k, l.slice()]));
    let mehr = 0;
    for (let i = 0; i < b; i++) {
      const w = this.einer(z);
      if (w == null) { this.frei = frei; this.zu = zu; return null; }
      mehr += w;
    }
    return mehr;
  }
  /** Mehrkosten je Dorf, um dort einen Train frei zu haben: 0, wenn einer frei ist, sonst über Umbesetzungen, Infinity wenn unmöglich. */
  zugang() {
    const n = this.d.length, g = Float64Array.from(this.frei, f => f > 0 ? 0 : Infinity), reihen = [...this.zu].map(([z, l]) => [l, this.kosten(z)]);
    for (let weiter = true; weiter;) {
      weiter = false;
      reihen.forEach(([l, k]) => l.forEach(i => {
        for (let j = 0; j < n; j++) if (k[j] - k[i] + g[j] < g[i] - 1e-6 && !l.includes(j)) { g[i] = k[j] - k[i] + g[j]; weiter = true; }
      }));
    }
    return g;
  }
  freie() { return this.frei.reduce((a, b) => a + b, 0); }
  weg(z) { (this.zu.get(z) || []).forEach(i => { this.frei[i]++; }); this.zu.delete(z); }
}

/** Ziele in der Reihenfolge ihres Rangs auf die Spieler verteilen. gruppen: Dörfer {zuege} je Spieler, kosten(p, z): Laufzeiten der
    Dörfer von Spieler p zu z, brauche(z): Trains, darf(z, p): Spieler erlaubt.
    Ergebnis: Belegung je Spieler; ein Ziel steht höchstens bei einem Spieler. */
function verteilen(liste, gruppen, kosten, brauche, darf) {
  let bel = gruppen.map((g, p) => new Belegung(g, z => kosten(p, z)));
  const bei = new Map();
  let versuche = 600;                      // Umzüge je Plan, damit auch sehr große Pläne schnell bleiben
  /** Bester Platz für z: Spieler mit den kleinsten Mehrkosten. */
  const platz = (z, b, ohne) => {
    let best = null;
    b.forEach((x, p) => {
      if (p === ohne || !darf(z, p)) return;
      const k = x.kopie(), mehr = k.dazu(z, brauche(z));
      if (mehr != null && (!best || mehr < best.mehr)) best = {p, k, mehr};
    });
    return best;
  };
  liste.forEach((z, nr) => {
    const f = platz(z, bel);
    if (f) { bel[f.p] = f.k; bei.set(z, f.p); return; }
    // kein Spieler hat genug: ein schon belegtes Ziel (niedrigster Rang zuerst) zu einem anderen Spieler umziehen
    if (bel.length < 2) return;
    for (let i = nr - 1; i >= 0 && versuche > 0; i--) {
      const y = liste[i], p = bei.get(y);
      if (p == null || !darf(z, p) || !bel.some((b, q) => q !== p && darf(y, q) && b.freie() >= brauche(y))) continue;
      versuche--;
      const k = bel[p].kopie(); k.weg(y);
      if (k.dazu(z, brauche(z)) == null) continue;
      const g = platz(y, bel, p);
      if (!g) continue;
      bel[p] = k; bel[g.p] = g.k; bei.set(z, p); bei.set(y, g.p);
      return;
    }
  });
  const neuRechnen = () => {
    bel = gruppen.map((g, p) => { const b = new Belegung(g, z => kosten(p, z)); liste.forEach(z => { if (bei.get(z) === p) b.dazu(z, brauche(z)); }); return b; });
  };
  for (let lauf = 0, anders = bel.length > 1; anders && lauf < 3; lauf++) {        // Umzug zu einem Spieler mit kürzerer Laufzeit
    anders = false;
    liste.forEach(z => {
      const p = bei.get(z);
      if (p == null) return;
      const f = platz(z, bel, p);
      if (f && f.mehr < bel[p].summe(z) - 1) { bel[p].weg(z); bel[f.p] = f.k; bei.set(z, f.p); anders = true; }
    });
    neuRechnen();
  }
  return bel;
}

/** Wie verteilen, aber Ziele und Dörfer zusammen gewählt: immer das Ziel als nächstes, das je Train am wenigsten Laufzeit plus
    malus(z) kostet, bis kein Train mehr unterkommt. Braucht jedes Ziel nur einen Train, ist das die kleinstmögliche Summe. */
function verteilenKurz(liste, gruppen, kosten, brauche, darf, malus) {
  const bel = gruppen.map((g, p) => new Belegung(g, z => kosten(p, z))), offen = new Set(liste), tot = bel.map(() => new Set());
  const werte = bel.map(() => null);             // je Spieler [{z, p, w}], nur neu nach einer Änderung bei ihm
  for (;;) {
    bel.forEach((b, p) => {
      if (werte[p]) return;
      const frei = b.freie(), g = frei ? b.zugang() : null;
      werte[p] = [];
      if (frei) offen.forEach(z => {
        if (brauche(z) > frei || tot[p].has(z) || !darf(z, p)) return;
        const k = kosten(p, z);
        let w = Infinity;
        for (let i = 0; i < k.length; i++) if (k[i] + g[i] < w) w = k[i] + g[i];
        if (w < Infinity) werte[p].push({z, p, w: w + malus(z)});
      });
    });
    const kand = werte.flat().filter(x => offen.has(x.z) && !tot[x.p].has(x.z)).sort((x, y) => x.w - y.w);
    if (!kand.length) return bel;
    // w ist bei mehreren Trains je Ziel eine Untergrenze: die besten drei genau rechnen
    let best = null, gerechnet = 0;
    for (const x of kand) {
      if (best && (x.w >= best.wert || gerechnet >= 3)) break;
      const k = bel[x.p].kopie(), mehr = k.dazu(x.z, brauche(x.z));
      if (mehr == null) { tot[x.p].add(x.z); continue; }
      gerechnet++;
      const wert = mehr / brauche(x.z) + malus(x.z);
      if (!best || wert < best.wert) best = {x, k, wert};
    }
    if (!best) continue;
    bel[best.x.p] = best.k; offen.delete(best.x.z); werte[best.x.p] = null;
  }
}
/**
 * Verteilung, wenn die Traingröße vom Spieler oder von der Laufzeit abhängt. liste: Ziele nach Rang, frei: AGs je Dorf je Spieler
 * (wird verändert), kosten(p, z): Laufzeiten, art[p]: versand(), bedarf(z): AGs, darf(z, p), malus: null (Rang zuerst) oder
 * Aufschlag je Ziel. teil: Trains dürfen kleiner sein als vorgesehen, dann zuerst aus Dörfern, die keinen vollen mehr haben.
 * „nach Laufzeit“ (nah ≠ fern, Dennis 30.12.2026 16:38: volle Trains, nicht aufgeteilt): ein Ziel bekommt volle Trains aus nahen
 * Dörfern, den Rest in der Größe fern; geht das nicht, alle AGs in der Größe fern, auch aus nahen Dörfern. zuschlag(p, i): zusätzliche
 * Laufzeit eines Dorfs beim Vergleichen. Je Ziel höchstens ein Train je Dorf, ein Spieler.
 * Erst Ziel für Ziel mit den nächsten Dörfern, dann Verbesserung durch Umsetzen und Tauschen, bis nichts mehr besser wird.
 * Ergebnis Map Ziel → {p, zuege: [[Dorf, AGs]], k}; k: Laufzeit summiert über die AGs.
 */
const AUSNAHME = 1000 * 3600000;        // so viel Laufzeit zählt ein Train über der Grenze oder ein 2er-Train als Ausnahme
function verteilenGemischt({liste, frei, kosten, art, bedarf, darf, malus, teil, zuschlag, merk}) {
  const nr = new Map(liste.map((z, i) => [z, i])), aus = new Map();
  // Dörfer je Ziel nach Laufzeit, erst bei Bedarf; merk: Zwischenspeicher über mehrere Aufrufe mit denselben Laufzeiten und Regeln
  const speicher = merk || new Map(), kand = (p, z) => {
    let je = speicher.get(z);
    if (!je) speicher.set(z, je = []);
    if (je[p]) return je[p];
    if (!darf(z, p)) return je[p] = [];
    const k = kosten(p, z), l = [];
    for (let i = 0; i < frei[p].length; i++) if (k[i] < Infinity) l.push([i, k[i] + (zuschlag ? zuschlag(p, i) : 0), k[i] <= art[p].grenze ? art[p].nah : art[p].fern, k[i] <= art[p].grenze, k[i] <= art[p].weit, k[i] <= art[p].zweierMax]);
    return je[p] = l.sort((a, b) => a[1] - b[1]);
  };
  const wahl = z => {
    let best = null;
    for (let p = 0; p < frei.length; p++) {
      const a = art[p], f = frei[p], alle = kand(p, z);
      let da = 0;                                                       // schnell raus, wenn die AGs sowieso nicht reichen
      const fehlt = bedarf(z);
      for (const x of alle) if (f[x[0]] > 0 && (da += Math.min(f[x[0]], teil && x[4] ? Math.max(a.nah, x[2]) : teil && a.zweier && x[5] ? Math.max(2, x[2]) : x[2])) >= fehlt) break;
      if (da < fehlt) continue;
      for (const weg of a.nah !== a.fern ? ["nah", "einzel", ...(teil && a.weit > a.grenze ? ["weit"] : []), ...(teil && a.zweier && a.fern === 1 ? ["zweier"] : [])] : teil && a.nah > 1 ? ["voll", "teil"] : ["voll"]) {
        let offen = bedarf(z), k = 0;
        const zuege = [], schon = new Set();
        const nimm = (l, groesse, kleiner) => {
          for (const x of l) {
            if (!offen) return;
            const s = ganz(Math.min(groesse(x), offen, kleiner ? f[x[0]] : Infinity));
            if (s < 1 || f[x[0]] < s || schon.has(x[0])) continue;
            zuege.push([x[0], s]); schon.add(x[0]); k += x[1] * s; offen -= s;
          }
        };
        if (weg === "nah" || weg === "weit") {
          const nahe = alle.filter(x => x[weg === "nah" ? 3 : 4]), volle = Math.max(1, Math.floor(offen / a.nah));
          nimm(nahe.filter(x => f[x[0]] >= Math.min(a.nah, offen)).slice(0, volle), () => a.nah);
          if (!zuege.length) continue;
          nimm(alle, () => a.fern, teil);
        } else if (weg === "einzel") nimm(alle, () => a.fern, teil);
        else if (weg === "zweier") {                                   // so wenige 2er wie möglich: nur so viele, wie Dörfer für einzelne fehlen
          const da = alle.filter(x => f[x[0]] > 0), doppelt = offen - da.length, zwei = new Set(da.filter(x => f[x[0]] > 1 && x[5]).slice(0, Math.max(0, doppelt)).map(x => x[0]));
          if (zwei.size >= doppelt) nimm(da, x => zwei.has(x[0]) ? 2 : 1, true);
        }
        else if (weg === "teil") nimm(alle.filter(x => f[x[0]] < x[2]).concat(alle.filter(x => f[x[0]] >= x[2])), x => x[2], true);
        else nimm(alle, x => x[2]);
        if (!offen) { k += (weg === "weit" || weg === "zweier" ? zuege.filter(([, s]) => s > 1).length : 0) * AUSNAHME; if (!best || k < best.k) best = {p, zuege, k}; break; }
      }
    }
    return best;
  };
  const rein = (z, o) => { o.zuege.forEach(([i, s]) => { frei[o.p][i] -= s; }); aus.set(z, o); };
  const raus = z => { const o = aus.get(z); o.zuege.forEach(([i, s]) => { frei[o.p][i] += s; }); aus.delete(z); return o; };
  const wert = (z, o) => o.k / bedarf(z) + (malus ? malus(z) : 0);
  if (!malus) liste.forEach(z => { const o = wahl(z); if (o) rein(z, o); });
  else for (const offen = new Set(liste); ;) {
    let best = null;
    offen.forEach(z => { const o = wahl(z); if (!o) { offen.delete(z); return; } const w = wert(z, o); if (!best || w < best.w) best = {z, o, w}; });
    if (!best) break;
    rein(best.z, best.o); offen.delete(best.z);
  }
  for (let runde = 0, anders = true; anders && runde < 3; runde++) {
    anders = false;
    // Ziele ohne AGs: direkt, durch Umsetzen eines anderen oder anstelle eines schlechteren
    liste.forEach(z => {
      if (aus.has(z)) return;
      const o = wahl(z);
      if (o) { rein(z, o); anders = true; return; }
      let tausch = null;
      for (const y of [...aus.keys()].sort((a, b) => nr.get(b) - nr.get(a))) {
        const alt = raus(y), neu = wahl(z);
        if (neu) {
          rein(z, neu);
          const y2 = wahl(y);
          if (y2) { rein(y, y2); anders = true; return; }
          raus(z);
          const besser = malus ? wert(y, alt) - wert(z, neu) : nr.get(y) - nr.get(z);
          if (besser > 1e-6 && (!tausch || besser > tausch.besser)) tausch = {y, besser};
        }
        rein(y, alt);
      }
      if (tausch) { raus(tausch.y); rein(z, wahl(z)); anders = true; }
    });
    // Laufzeit: je zwei Ziele neu besetzen
    const da = [...aus.keys()];
    for (let a = 0; a < da.length; a++) for (let b = a; b < da.length; b++) {
      const paar = a === b ? [da[a]] : [da[a], da[b]], alt = paar.map(raus), summe = alt.reduce((s, o) => s + o.k, 0);
      let best = null;
      (paar.length > 1 ? [paar, [paar[1], paar[0]]] : [paar]).forEach(folge => {
        const neu = [];
        for (const z of folge) { const o = wahl(z); if (!o) break; rein(z, o); neu.push([z, o]); }
        const k = neu.reduce((s, [, o]) => s + o.k, 0);
        neu.forEach(([z]) => raus(z));
        if (neu.length === paar.length && k < summe - 1 && (!best || k < best.k)) best = {k, neu};
      });
      if (best) { best.neu.forEach(([z, o]) => rein(z, o)); anders = true; } else paar.forEach((z, i) => rein(z, alt[i]));
    }
  }
  return aus;
}
/** Abstand eines Ziels zur besten Prognose, 0 (clean gegen volle Deff, viele Offs) bis etwa 2 (kaum angeschlagen). */
function guete(z) {
  const p = z.prognose;
  if (!p || !p.offs.length) return 1;
  const rest = p.deff.startBH ? p.deff.restBH / p.deff.startBH : 0;
  return [0.4 + 0.6 * rest, 0.3, 0][p.deff.status] + [1, 0.4, 0][p.off.status] + 0.05 * (6 - Math.min(6, p.eff));
}

/** Rang der Ziele: Stufe der Prognose, dann Wirkung in groben Schritten, dann kürzere Laufzeit. Wirkung: bleibt von der vollen Deff
    etwas übrig, der weggeräumte Teil in Zehnteln, sonst die Offs in halben. Ohne Prognose zählt die Zahl der Offs. */
function rangliste(ziele) {
  const eff = z => { const p = z.prognose; return !p ? z.offs * 2 : p.offs.length && !p.deff.status ? Math.round(10 * (1 - p.deff.restBH / (p.deff.startBH || 1))) : Math.round(p.eff * 2); }, stufe = z => z.prognose ? z.prognose.stufe : 0;
  return ziele.slice().sort((a, b) => stufe(b) - stufe(a) || eff(b) - eff(a) || a.naechste - b.naechste || a.ankunft - b.ankunft || a.t.x - b.t.x || a.t.y - b.t.y);
}

/**
 * Plan rechnen. eingabe {ziele (zieleMitOffs, je Ziel optional prognose), spieler [{name, villages, ags, versand}] oder villages, world, now,
 * cfg, wer}. wer(x, y) wie bei prognose: laufen auf ein Ziel schon AGs eines dieser Spieler, bekommt es die übrigen auch von ihm.
 * Ergebnis {ziele (in Eingabereihenfolge): [{t, ankunft, offs, laufend, zuege: [[cmd]], ags, soll, erreicht, kandidaten, zuWenig,
 *           gesperrt, rang, spieler, prognose}], rang: Ziele nach Rang, befehle (nach Abschick), spieler: [{name, befehle}],
 *           doerfer: [{…, spieler, uebrig}], c}.
 * cmd {von, nach, units, slow, sendMs, arrivalMs, nr, zugN (AGs im Train), zug, spieler, bauen, versatzMs, begleitBH, knapp}.
 */
const GEMERKT = new Map();               // letzte Verteilungen, siehe planen
function planen(eingabe) {
  const c = einstellungen(eingabe.cfg), world = eingabe.world || K.WORLD_DEFAULT, pop = world.pop || K.POP;
  const ab = (eingabe.now != null ? eingabe.now : Date.now()) + c.vorlaufMin * 60000, weit = world.snob_max_dist > 0 ? world.snob_max_dist + 1e-9 : Infinity, maxLauf = c.maxLaufH > 0 ? c.maxLaufH * 3600000 : Infinity;
  const laufMs = (v, t) => K.travelS(world, "snob", K.dist(v, t)) * 1000;
  const spieler = eingabe.spieler || [{name: "", villages: eingabe.villages}], schon = new Set();
  // Dörfer der planenden Spieler, etwa gerade geadelte mit noch laufenden Offs, sind keine Ziele
  const eigene = new Set(spieler.flatMap(s => (s.villages || []).map(xyVon)).concat((eingabe.eigene || []).map(xyVon)));
  // Feste Pläne (Dennis 30.12.2026 20:39, Mitangreifer haben ihren Plan schon): ihre Züge zählen fürs Ziel wie laufende AGs, das Ziel ist
  // für alle anderen tabu. Züge, die schon in den laufenden Befehlen stehen, zählen nicht doppelt.
  const festJe = new Map();
  (eingabe.fest || []).forEach(g => { if (g.nach) { const k = koord(g.nach); if (!festJe.has(k)) festJe.set(k, []); festJe.get(k).push(g); } });
  const art = spieler.map(s => versand(s.versand, c));
  // Reihenfolge (Dennis 30.12.2026 17:10, Ausnahmen sollen selten sein): 0 volle Trains bis zur Grenze und Größe fern, 1 dazu volle Trains
  // bis zur Toleranz, 2 dazu 2er-Trains. Jede Stufe bekommt nur, was die vorige übrig lässt.
  const stufen = [art.map(a => Object.assign({}, a, {weit: a.grenze, zweier: false})), art.map(a => Object.assign({}, a, {zweier: false})), art];
  // 3 (alle, Dennis 30.12.2026 17:47 „auf jeden Fall alle AGs verplanen“): volle Trains auch weit über der Grenze. Nie mehr als
  // agsJeZiel auf ein Ziel (18:04 „immer 4 AGs auf ein Dorf“), das macht nur AG-Spam; was kein Ziel füllt, bleibt im Dorf.
  if (c.alle) stufen.push(art.map(a => Object.assign({}, a, {weit: Infinity})));
  const locker = stufen[stufen.length - 1], FREI = c.alle ? 12 : 3;
  // n: Traingröße, wenn sie für alle Spieler und Laufzeiten gleich ist, sonst 0
  const n = art.every(a => a.nah === (art[0] || {}).nah && a.fern === a.nah) ? (art[0] ? art[0].nah : 1) : 0;
  const gruppen = spieler.map((s, p) => agDoerfer(s.villages, s.ags).filter(d => !schon.has(xyVon(d)) && schon.add(xyVon(d)))
    .map(d => Object.assign(d, {spieler: p, uebrig: d.ags})));
  const doerfer = gruppen.flat();
  const ziele = (eingabe.ziele || []).filter(z => z.ankunft != null).map(z => ({t: z.t, ankunft: z.ankunft, offs: z.ausOffs || 0, laufend: z.laufendeAGs || 0,
    agHer: z.agHer || [], vonHand: !!z.vonHand, punkte: z.punkte != null ? z.punkte : null, prognose: z.prognose || null, zuege: [], ags: 0, soll: c.agsJeZiel, spieler: null}));
  const sendbar = ms => ms >= ab && !(c.sendesperre && ms >= c.sendesperre.von - 60000 && ms < c.sendesperre.bis);
  const erreichbar = (d, z) => K.dist(d, z.t) <= weit && laufMs(d, z.t) <= maxLauf && sendbar(z.ankunft - laufMs(d, z.t));
  const bedarf = z => Math.max(0, c.agsJeZiel - z.laufend);                  // fehlende AGs
  ziele.forEach(z => {
    z.kandidaten = doerfer.filter(d => erreichbar(d, z));
    z.naechste = z.kandidaten.reduce((m, d) => Math.min(m, laufMs(d, z.t)), Infinity);
    // Laufen schon AGs eines Spielers mit Truppenübersicht, bleibt das Ziel bei ihm
    const namen = new Set((eingabe.wer ? z.agHer.map(h => eingabe.wer(h.x, h.y)) : []).filter(Boolean).map(w => w.name));
    const fest = spieler.map((s, p) => p).filter(p => namen.has(spieler[p].name));
    z.nurSpieler = fest.length ? new Set(fest) : null;
    const zuege = festJe.get(koord(z.t)) || [];
    z.festAGs = zuege.filter(g => !z.agHer.some(h => h.x === g.von.x && h.y === g.von.y)).reduce((n, g) => n + g.n, 0);
    z.festVon = [...new Set(zuege.map(g => g.spieler))];
    if (zuege.length) { z.laufend += z.festAGs; z.nurSpieler = new Set(); }
    const pr = z.prognose;
    // Grund, aus dem ein Ziel keine AGs bekommen darf: "eigen" (gehört schon einem der Spieler), "schutz" (Ankunft im Angriffsschutz) und "nacht" (im Nachtbonus) gelten immer, "clean" (Einstellung nur), "offs" (minOffs), "voll" (minVoll), "punkte" (minPunkte), sonst ""
    const frei = z.vonHand || z.laufend > 0;
    z.gesperrt = eigene.has(xyVon(z.t)) ? "eigen" : imSchutz(c, z.ankunft, 60000) ? "schutz" : c.ohneNacht && K.istNacht(world, z.ankunft + 60000) ? "nacht" : c.nur !== "alle" && pr && pr.offs.length > 0 && !(pr.deff.status > 0 || (c.nur === "off" && pr.off.status > 0)) ? "clean"
      : frei ? "" : c.minOffs > 1 && z.offs < c.minOffs ? "offs" : c.minVoll > 0 && (pr ? pr.eff : z.offs) < c.minVoll - 0.05 ? "voll" : z.punkte != null && z.punkte < c.minPunkte ? "punkte" : "";
  });
  // Laufzeit je Dorf und Ziel für die Verteilung, Infinity = nicht erreichbar
  ziele.forEach((z, i) => { z.nr = i; });
  doerfer.forEach(d => { d.lauf = Float64Array.from(ziele, z => erreichbar(d, z) ? laufMs(d, z.t) : Infinity); });
  const zugDazu = (d, z, m) => {          // m AGs aus d zusammen auf z
    d.uebrig -= m;
    const lauf = laufMs(d, z.t), zug = [];
    for (let i = 0; i < m; i++) {
      const units = Object.fromEntries(K.UNITS.map(u => [u, u === "snob" ? 1 : 0]));      // Begleitschutz kommt, wenn alle AGs des Dorfs feststehen
      zug.push({von: {x: d.x, y: d.y, name: d.name}, nach: z.t, spieler: d.spieler, units, slow: "snob", laufMs: lauf, zugN: m});
    }
    z.zuege.push(zug); z.ags += m; z.spieler = d.spieler;
  };
  const rang = rangliste(ziele);
  rang.forEach((z, i) => { z.rang = i + 1; });
  const offen = rang.filter(z => !z.gesperrt && bedarf(z) > 0), umweg = UMWEG[c.vorrang] * 3600000, darf = (z, p) => !z.nurSpieler || z.nurSpieler.has(p);
  /* Zuteilung mit einem Zuschlag je Dorf: Dörfer mit wenigen AGs zählen bis zu hang Stunden mehr Laufzeit, die Vorräte großer Dörfer
     werden dann zuerst abgebaut. Ohne ihn bleiben dort AGs liegen, wenn je Dorf nur ein AG auf ein Ziel darf. */
  // Ausnahme: Train aus einem Dorf, den die Versandart ohne Toleranz und 2er-Trains nicht vorsieht
  const istAusnahme = (z, [d, m]) => m > 1 && m > (d.lauf[z.nr] <= art[d.spieler].grenze ? art[d.spieler].nah : art[d.spieler].fern);
  /* Nachteil einer Belegung [[Dorf, AGs]]: voller Train innerhalb der Grenze -6, voller Train darüber 4, 2er-Train als Ausnahme 2 bis 5,5
     je nach Laufzeit (Dennis 30.12.2026 17:30: 2er bei 4 Stunden ungünstig), jede Stunde über der Toleranz weitere 4. Ein AG im Dorf
     zählt 3, mit alle 12 (FREI). */
  const nachteil = (z, l) => l.reduce((n, x) => {
    const [d, m] = x, a = art[d.spieler], lauf = d.lauf[z.nr];
    if (!istAusnahme(z, x)) return n - (a.nah > a.fern && m === a.nah && lauf <= a.grenze ? 1.5 * m : 0);
    return n + (m === 2 && a.nah !== 2 ? 2 + 3.5 * Math.min(1, lauf / Math.max(1, Math.min(a.zweierMax, 4 * 3600000))) : 4 + 4 * Math.max(0, lauf - a.weit) / 3600000);
  }, 0);
  const vorrat = Math.max(1, ...doerfer.map(d => d.ags));
  const laufe = gruppen.map(g => ziele.map(z => Float64Array.from(g, d => d.lauf[z.nr])));
  const zuteilen = (hang, ab) => {
    doerfer.forEach(d => { d.uebrig = d.ags; });
    const zuschlag = d => hang * 3600000 * (1 - d.ags / vorrat), merkJe = [];
    const belege = (liste, quellen, trains, kante) => {
      const nrZ = new Map(liste.map((z, i) => [z, i])), kosten = quellen.map(g => liste.map(z => Float64Array.from(g, q => !kante || kante(q.d, z) ? q.d.lauf[z.nr] + zuschlag(q.d) : Infinity)));
      const los = (g, k, d) => umweg === Infinity ? verteilen(liste, g, k, trains, d) : verteilenKurz(liste, g, k, trains, d, z => umweg * guete(z));
      // Ein Train je Ziel: alle Spieler gemeinsam rechnen, dann ist die Verteilung auch über Spieler hinweg die kürzeste
      if (quellen.length < 2 || liste.some(z => trains(z) !== 1)) return los(quellen, (p, z) => kosten[p][nrZ.get(z)], darf);
      const von = quellen.flatMap((g, p) => g.map((q, i) => [p, i])), gemeinsam = liste.map((z, nr) => Float64Array.from(von, ([p, i]) => darf(z, p) ? kosten[p][nr][i] : Infinity));
      const b = los([quellen.flat()], (p, z) => gemeinsam[nrZ.get(z)], () => true)[0], je = quellen.map(() => ({zu: new Map()}));
      b.zu.forEach((l, z) => { const [p, i] = von[l[0]]; je[p].zu.set(z, [i]); });
      return je;
    };
    // Zuteilung erst sammeln: Ziel → [[Dorf, AGs]], die Befehle entstehen danach
    const zuteilung = new Map();
    const nimm = (z, d, m) => { d.uebrig -= m; if (!zuteilung.has(z)) zuteilung.set(z, []); zuteilung.get(z).push([d, m]); };
    const fehlen = z => bedarf(z) - (zuteilung.get(z) || []).reduce((s, [, m]) => s + m, 0);
    if (n) belege(offen.filter(z => ganz(bedarf(z) % n) === bedarf(z) % n), gruppen.map(g => g.map(d => ({d, zuege: Math.floor(d.ags / n)}))), z => Math.ceil(bedarf(z) / n))
      .forEach((b, p) => b.zu.forEach((l, z) => l.forEach(i => nimm(z, gruppen[p][i], Math.min(n, fehlen(z))))));   // nur so viele, wie noch fehlen
    /** Ziele aus den AGs im Dorf belegen, je Dorf und Ziel höchstens so viele zusammen, wie die Versandart erlaubt. nur: ein Spieler. */
    const gemischt = (liste, teil, nur, st) => {
      const s0 = st || 0;
      return verteilenGemischt({liste, frei: gruppen.map((g, p) => g.map(d => nur == null || nur === p ? d.uebrig : 0)), kosten: (p, z) => laufe[p][z.nr], merk: merkJe[s0] || (merkJe[s0] = new Map()), art: stufen[s0], bedarf, darf,
        malus: umweg === Infinity ? null : z => umweg * guete(z), teil, zuschlag: (p, i) => zuschlag(gruppen[p][i])});
    };
    const uebernimm = m => m.forEach((o, z) => { o.zuege.forEach(([i, s]) => nimm(z, gruppen[o.p][i], s)); });
    if (!n) {
      // Volle Trains zuerst (Dennis 30.12.2026 16:38 „möglichst immer volle Vierertrains bis zwei Stunden“): sonst nähmen ferne Ziele
      // mit höherem Rang den Dörfern vorher einzelne AGs weg
      [4, 2].forEach(g => {
        const mit = art.map(a => a.nah === g), liste = offen.filter(z => !zuteilung.has(z) && bedarf(z) % g === 0);
        if (!liste.length || !mit.some(Boolean)) return;
        belege(liste, gruppen.map((x, p) => mit[p] ? x.map(d => ({d, zuege: d.ags >= ab ? Math.floor(d.uebrig / g) : 0})) : []), z => bedarf(z) / g, (d, z) => d.lauf[z.nr] <= art[d.spieler].grenze)
          .forEach((b, p) => b.zu.forEach((l, z) => l.forEach(i => nimm(z, gruppen[p][i], g))));
      });
      uebernimm(gemischt(offen.filter(z => !zuteilung.has(z)), false));
    }
    /** Ausnahmen wieder abbauen: ein Ziel mit Ausnahme und ein zweites (oder ein leeres) nach den normalen Regeln neu besetzen, ohne dass
        volle Trains innerhalb der Grenze verloren gehen. */
    const ohneAusnahme = () => {
      const mit = () => [...zuteilung.keys()].filter(z => zuteilung.get(z).some(x => istAusnahme(z, x)));
      const gut = l => l.reduce((n, [z, m]) => n + m.filter(([d, k]) => k === art[d.spieler].nah && d.lauf[z.nr] <= art[d.spieler].grenze).length, 0);
      mit().forEach(z => {
        const p = zuteilung.get(z)[0][0].spieler;
        for (const y of [null, ...[...zuteilung.keys()].filter(x => x !== z && zuteilung.get(x)[0][0].spieler === p)]) {
          const paar = y ? [z, y] : [z], alt = paar.map(x => [x, zuteilung.get(x)]);
          alt.forEach(([, l]) => l.forEach(([d, m]) => { d.uebrig += m; }));
          const neu = gemischt(y ? paar : [z, ...offen.filter(x => !zuteilung.has(x) && darf(x, p))], true, p, 0);
          const l = [...neu].map(([x, o]) => [x, o.zuege.map(([i, s]) => [gruppen[p][i], s])]);
          if (l.length >= paar.length && gut(l) >= gut(alt)) { paar.forEach(x => zuteilung.delete(x)); uebernimm(neu); return; }
          alt.forEach(([, m]) => m.forEach(([d, k]) => { d.uebrig -= k; }));
        }
      });
    };
    // Übrige AGs (Dennis 30.12.2026 14:18 „immer alle AGs verplanen“): auch kleinere Trains, aber nie größere, als die Versandart erlaubt
    // (16:29: über der Laufzeitgrenze kein Train); lieber bleibt ein AG im Dorf
    const stufe = st => {
      let leer = offen.filter(z => !zuteilung.has(z));
      if (leer.length) uebernimm(gemischt(leer, true, null, st));
      if (c.alle && !n && st > 0 && st < 3) return;                      // umgesetzt wird dann einmal am Ende mit allen Mitteln
      // Bleiben einem Spieler genug AGs für ein weiteres Ziel, das sie nur nicht gemeinsam erreichen: ein belegtes Ziel gibt seine Dörfer
      // her, wenn sich aus beidem dieses und ein weiteres Ziel belegen lassen (niedrigster Rang zuerst)
      gruppen.forEach((g, p) => {
        for (let weiter = true; weiter;) {
          weiter = false;
          leer = offen.filter(z => !zuteilung.has(z) && darf(z, p));
          const frei = g.reduce((s, d) => s + d.uebrig, 0);
          if (!leer.length || frei < Math.min(...leer.map(bedarf))) return;
          for (const y of [...zuteilung.keys()].filter(z => zuteilung.get(z)[0][0].spieler === p).sort((a, b) => b.rang - a.rang)) {
            const alt = zuteilung.get(y);
            alt.forEach(([d, m]) => { d.uebrig += m; });
            // volle Trains innerhalb der Grenze gehen dabei nicht verloren
            const volle = l => l.filter(([lauf, m]) => art[p].nah > art[p].fern && m === art[p].nah && lauf <= art[p].grenze).length;
            const neu = gemischt([y, ...leer], true, p, st), vorher = volle(alt.map(([d, m]) => [laufMs(d, y.t), m]));
            if (neu.has(y) && neu.size > 1 && volle([...neu].flatMap(([z, o]) => o.zuege.map(([i, s]) => [laufMs(g[i], z.t), s]))) >= vorher) { zuteilung.delete(y); uebernimm(neu); weiter = true; break; }
            alt.forEach(([d, m]) => { d.uebrig -= m; });
          }
        }
      });
    };
    /* Ziele mit Ausnahmen gegen andere tauschen: je zwei Ziele eines Spielers in allen Versandarten neu besetzen, die beste Kombination gilt.
       So übernehmen einzelne AGs die langen Wege, 2er-Trains die kurzen; ein voller Train darf dafür aufgehen. */
    const wege = {nah: (a, lauf) => lauf <= a.grenze, weit: (a, lauf) => lauf <= a.weit};
    const nahBei = new Map(), kandidaten = (z, p) => {
      const k = z.nr * gruppen.length + p;
      if (!nahBei.has(k)) nahBei.set(k, gruppen[p].filter(d => d.ags > 0 && d.lauf[z.nr] < Infinity).sort((x, y) => x.lauf[z.nr] - y.lauf[z.nr]));
      return nahBei.get(k);
    };
    const fuelle = (z, p, weg) => {
      const a = locker[p], l = kandidaten(z, p).filter(d => d.uebrig > 0), aus = [], hat = new Set();
      let offen = bedarf(z);
      const nimm1 = (d, m) => { if (offen >= m && d.uebrig >= m && m > 0 && !hat.has(d)) { aus.push([d, m]); hat.add(d); offen -= m; } };
      const viele = () => l.slice().sort((x, y) => y.uebrig - x.uebrig || x.lauf[z.nr] - y.lauf[z.nr]);
      if (wege[weg]) {
        const m = ganz(Math.min(a.nah, offen));
        for (const d of l) { if (offen < m || !wege[weg](a, d.lauf[z.nr])) break; nimm1(d, m); }
        if (!aus.length) return null;
      } else if (weg === "zweier" || weg === "zweierV") {
        const doppelt = offen - l.length;
        let zwei = Math.max(1, doppelt);
        for (const d of l) if (zwei > 0 && d.lauf[z.nr] <= a.zweierMax && d.uebrig > 1 && offen > 1) { nimm1(d, 2); zwei--; }
        if (!aus.length) return null;
      }
      for (const d of weg === "einzelV" || weg === "zweierV" ? viele() : l) { if (!offen) break; nimm1(d, Math.min(a.fern, offen)); }
      return offen ? null : aus;
    };
    const tausche = () => {
      const zahl = l => l.reduce((n, [, m]) => n + m, 0), weg = (l, f) => l.forEach(([d, m]) => { d.uebrig += f * m; });
      for (let runde = 0, anders = true; anders && runde < 4; runde++) {
        anders = false;
        const mit = [...zuteilung].filter(([z, l]) => l.some(x => istAusnahme(z, x))).map(([z, l]) => [z, nachteil(z, l)]).sort((x, y) => y[1] - x[1]);
        for (const [z] of mit) {
          const altZ = zuteilung.get(z), p = altZ[0][0].spieler, a = locker[p], arten = ["nah", "einzel", "einzelV"].concat(a.weit > a.grenze ? ["weit"] : [], a.zweier && a.fern === 1 ? ["zweier", "zweierV"] : []);
          const wertZ = nachteil(z, altZ);
          let best = null;
          weg(altZ, 1);
          for (const y of offen) {
            if (y === z || !darf(y, p)) continue;
            const altY = zuteilung.get(y);
            if (altY && altY[0][0].spieler !== p) continue;
            if (altY) weg(altY, 1);
            const soll = zahl(altZ) + (altY ? zahl(altY) : 0), bisher = wertZ + (altY ? nachteil(y, altY) : 0) - FREI * soll;
            for (const [u, v] of [[z, y], [y, z]]) for (const wu of arten) {
              const lu = fuelle(u, p, wu);
              if (!lu) continue;
              const nu = nachteil(u, lu), pruef = lv => {
                const n = zahl(lu) + (lv ? zahl(lv) : 0);
                if (n < soll) return;
                // geht ein Ziel leer aus, das bisher AGs bekam: der schlechtere Clean-Rang zählt mit
                const besser = bisher - (nu + (lv ? nachteil(v, lv) : 0) - FREI * n + (lv ? 0 : 4 * (guete(u) - guete(v))));
                if (besser > 0.2 && (!best || besser > best.besser + 1e-9)) best = {besser, y, neu: lv ? [[u, lu], [v, lv]] : [[u, lu]]};
              };
              if (!altY && u === y) pruef(null);
              weg(lu, -1);
              for (const wv of arten) { const lv = fuelle(v, p, wv); if (lv) pruef(lv); }
              weg(lu, 1);
            }
            if (altY) weg(altY, -1);
          }
          if (!best) { weg(altZ, -1); continue; }
          if (zuteilung.has(best.y)) weg(zuteilung.get(best.y), 1);
          zuteilung.delete(z); zuteilung.delete(best.y);
          best.neu.forEach(([x, l]) => { weg(l, -1); zuteilung.set(x, l); });
          anders = true;
        }
      }
    };
    const mehr = st => stufen[st].some((a, p) => a.weit > stufen[st - 1][p].weit || a.zweier !== stufen[st - 1][p].zweier) && doerfer.some(d => d.uebrig > 0);
    stufe(0);
    if (mehr(1)) stufe(1);
    if (mehr(2)) stufe(2);
    ohneAusnahme();
    if (!n) { tausche(); if (doerfer.some(d => d.uebrig > 0)) { stufe(2); tausche(); } }
    if (c.alle && doerfer.some(d => d.uebrig > 0)) { stufe(3); if (!n) tausche(); }
    return {zuteilung, uebrig: doerfer.map(d => d.uebrig), frei: doerfer.reduce((n, d) => n + d.uebrig, 0)};
  };
  // Volle Trains und alle AGs widersprechen sich: gehen alle nahen Trains los, bleiben in großen Dörfern AGs liegen, weil je Dorf nur
  // ein einzelnes auf ein Ziel darf. Mehrere Aufteilungen rechnen, es gilt die mit dem kleinsten Nachteil (nachteil, ein AG im
  // Dorf zählt 3), bei Gleichstand mehr Trains. ab: ein Dorf muss so viele AGs haben, damit seine
  // Trains vorab vergeben werden; danach können sie immer noch gewählt werden.
  let best = null;
  // Die Verteilung hängt nur an Zielen, Dörfern, Versandart und Erreichbarkeit. Begleitschutz, Abstände und Pausen ändern sie nicht, dann gilt
  // die gemerkte (Dennis 30.12.2026 17:50: Umstellen des Begleitschutzes ruckelte).
  const merkmal = JSON.stringify([c.vorrang, c.agsJeZiel, c.alle, laufMs({x: 0, y: 0}, {x: 1, y: 0}), art.map(a => [a.nah, a.fern, String(a.grenze), String(a.weit), a.zweier, a.zweierMax]), doerfer.map(d => [d.x, d.y, d.ags, d.spieler]),
    offen.map(z => [z.t.x, z.t.y, bedarf(z), z.nurSpieler ? [...z.nurSpieler] : 0, Math.round(guete(z) * 1000), doerfer.map(d => d.lauf[z.nr] < Infinity ? 1 : 0).join("")])]);
  const alt = GEMERKT.get(merkmal);
  if (alt) { GEMERKT.delete(merkmal); best = {uebrig: alt.uebrig, zuteilung: new Map(alt.zuteilung.map(([i, l]) => [offen[i], l.map(([j, m]) => [doerfer[j], m])]))}; }
  else for (const [hang, ab] of n ? [[0, 0], [5, 0], [12, 0]] : [[0, 0], [5, 0], [12, 0], [0, 5], [12, 5], [0, Infinity], [5, Infinity], [12, Infinity]]) {
    const v = zuteilen(hang, ab);
    v.trains = [...v.zuteilung].reduce((s, [z, l]) => s + l.reduce((t, [d, m]) => { const x = art[d.spieler]; return t + (x.nah > x.fern && m === x.nah && laufMs(d, z.t) <= x.grenze ? m : 0); }, 0), 0);
    v.ausnahmen = [...v.zuteilung].reduce((s, [z, l]) => s + l.filter(x => istAusnahme(z, x)).length, 0);
    v.wert = -FREI * v.frei - [...v.zuteilung].reduce((s, [z, l]) => s + nachteil(z, l), 0);
    if (!best || v.wert > best.wert || (v.wert === best.wert && v.trains > best.trains)) best = v;
    if ((!best.frei && !best.ausnahmen) || (v === best && ab === 0 && v.frei < c.agsJeZiel && !v.ausnahmen) || !offen.some(z => !best.zuteilung.has(z))) break;
  }
  const zuteilung = best.zuteilung;
  GEMERKT.set(merkmal, alt || {uebrig: best.uebrig, zuteilung: [...zuteilung].map(([z, l]) => [offen.indexOf(z), l.map(([d, m]) => [doerfer.indexOf(d), m])])});
  if (GEMERKT.size > 24) GEMERKT.delete(GEMERKT.keys().next().value);
  doerfer.forEach((d, i) => { d.uebrig = best.uebrig[i]; });
  zuteilung.forEach((l, z) => l.forEach(([d, m]) => { d.uebrig += m; zugDazu(d, z, m); }));
  offen.forEach(z => { if (!z.zuege.length) z.zuWenig = true; });
  // AG-Spam (Dennis 18.12.2026 06:10): alle übrigen Trains so früh wie möglich hinter die letzte Off, auch über agsJeZiel hinaus
  // bis spamMax je Ziel; je Ziel höchstens ein Train je Dorf, nur voll belegte Ziele.
  if (c.spam) for (let st = 0; ;) {
    let best = null;
    doerfer.filter(d => d.uebrig > 0).forEach(d => ziele.forEach(z => {
      if (z.gesperrt || z.ags + z.laufend < c.agsJeZiel || (z.spieler != null && z.spieler !== d.spieler) || (z.nurSpieler && !z.nurSpieler.has(d.spieler))) return;
      const a = stufen[st][d.spieler], g = laufMs(d, z.t) <= a.weit ? a.nah : a.fern, platz = Math.min(d.uebrig, c.spamMax - z.laufend - z.ags);
      const m = st > 1 ? a.zweier && platz > 1 && laufMs(d, z.t) <= a.zweierMax ? 2 : 0 : ganz(platz >= g || a.nah === a.fern ? Math.min(g, platz) : Math.min(a.fern, platz));          // „nach Laufzeit“: voller Train oder Größe fern, zuletzt 2er
      if (m < 1 || z.zuege.some(zg => zg[0].von.x === d.x && zg[0].von.y === d.y)) return;
      if (!erreichbar(d, z)) return;
      const los = z.ankunft - laufMs(d, z.t);
      if (!best || los < best.los) best = {d, z, los, m};
    }));
    if (!best) { if (st === 2) break; st++; continue; }
    zugDazu(best.d, best.z, best.m); best.z.zuege[best.z.zuege.length - 1].forEach(b => { b.spam = true; }); best.z.spam = (best.z.spam || 0) + best.m;
  }
  // Ankunft: Züge eines Ziels in Abschick-Reihenfolge, dazwischen abstandMs, innerhalb eines Trains der Abstand des Spiels. Versatz (Dennis 30.12.2026):
  // je Spieler liegen zwischen zwei Abschickvorgängen mindestens versatzS; ein Train ist ein Vorgang.
  const trainMs = world.attack_gap_ms > 0 ? world.attack_gap_ms : 200;
  spieler.forEach((s, p) => {
    const reihen = rang.filter(z => z.spieler === p).map(z => ({z, ab: z.ankunft, zuege: z.zuege.sort((a, b) => b[0].laufMs - a[0].laufMs), i: 0}));
    let letzte = -Infinity;
    for (;;) {
      let r = null;
      reihen.forEach(x => { if (x.i < x.zuege.length && (!r || x.ab - x.zuege[x.i][0].laufMs < r.ab - r.zuege[r.i][0].laufMs)) r = x; });
      if (!r) break;
      const zug = r.zuege[r.i], frueh = r.ab - zug[0].laufMs, los = Math.max(frueh, letzte + c.versatzS * 1000);
      zug.forEach((b, i) => {
        b.sendMs = los + i * trainMs; b.arrivalMs = b.sendMs + b.laufMs; b.nr = i + 1; b.zug = r.i + 1; b.versatzMs = b.arrivalMs - r.z.ankunft;
        b.nacht = K.istNacht(world, b.arrivalMs);
      });
      letzte = zug[0].sendMs; r.ab = zug[zug.length - 1].arrivalMs + c.abstandMs; r.i++;
    }
  });
  ziele.forEach(z => { z.erreicht = z.laufend + z.ags >= c.agsJeZiel; });
  const minAxt = Math.min(c.begleitMin, c.begleitAxt), bhVon = u => K.UNITS.filter(x => x !== "snob").reduce((s, x) => s + u[x] * pop[x], 0);
  if (!c.offSplit) doerfer.forEach(d => {         // Begleitschutz: gleich viel für alle AGs des Dorfs, höchstens begleitAxt
    const cmds = ziele.flatMap(z => z.zuege.flat()).filter(b => b.von.x === d.x && b.von.y === d.y).sort((a, b) => a.sendMs - b.sendMs);
    if (!cmds.length) return;
    begleitJe(d.truppen, cmds.length, c.begleitAxt).forEach((e, i) => {
      const b = cmds[i];
      Object.assign(b.units, e); b.begleitBH = bhVon(b.units); b.knapp = inAxt(e) < minAxt; b.slow = K.langsamste(b.units, world);
    });
  });
  if (c.offSplit) doerfer.forEach(d => {          // Off-Truppen gleichmäßig auf die AGs des Dorfs
    const cmds = ziele.flatMap(z => z.zuege.flat()).filter(b => b.von.x === d.x && b.von.y === d.y).sort((a, b) => a.arrivalMs - b.arrivalMs);
    if (!cmds.length) return;
    cmds.forEach(b => { OFF_SPLIT.forEach(u => { b.units[u] = 0; }); });
    (d.deff ? ["heavy"] : OFF_SPLIT).forEach(u => {
      const n = d.truppen[u] || 0, je = Math.floor(n / cmds.length);
      cmds.forEach((b, i) => { b.units[u] = je + (i < n % cmds.length ? 1 : 0); });
    });
    // Deff-Dörfer und fast leere Offs: bis begleitAxt auffüllen, sonst gingen AGs ohne Schutz los (Dennis 30.12.2026 17:56)
    const rest = Object.assign({}, d.truppen);
    cmds.forEach(b => OFF_SPLIT.forEach(u => { rest[u] = (rest[u] || 0) - b.units[u]; }));
    begleitJe(rest, cmds.length, c.begleitAxt, cmds.map(b => b.units)).forEach((e, i) => K.UNITS.forEach(u => { cmds[i].units[u] += e[u] || 0; }));
    cmds.forEach(b => {
      b.begleitBH = bhVon(b.units);
      b.knapp = inAxt(b.units) < minAxt;
      b.slow = K.langsamste(b.units, world); b.split = true;
    });
  });
  const befehle = ziele.flatMap(z => z.zuege.flat()).sort((a, b) => a.sendMs - b.sendMs || a.arrivalMs - b.arrivalMs);
  // AGs über der Zahl aus der Übersicht müssen bis zum Abschicken gebaut sein: die zuletzt abgeschickten eines Dorfs
  ziele.forEach(z => { delete z.nr; });
  doerfer.forEach(d => {
    delete d.lauf;
    if (d.ags > d.da) befehle.filter(b => b.von.x === d.x && b.von.y === d.y).forEach((b, i) => { b.bauen = i >= d.da; });
  });
  return {ziele, rang, befehle, spieler: spieler.map((s, p) => ({name: s.name, versand: art[p], befehle: befehle.filter(b => b.spieler === p)})), doerfer, ab, c, n};
}

/** Alle Stufen von „Vorrang“ mit denselben Eingaben: AGs, belegte Ziele, Laufzeiten und wie viele der belegten Ziele clean sind. */
function varianten(eingabe) {
  return Object.keys(UMWEG).map(vorrang => kennzahlen(planen(Object.assign({}, eingabe, {cfg: Object.assign({}, eingabe.cfg, {vorrang})}))));
}
function kennzahlen(plan) {
  const lauf = plan.befehle.map(b => b.laufMs), z = plan.ziele.filter(x => x.ags > 0), n = f => z.filter(x => x.prognose && x.prognose.offs.length && f(x.prognose)).length;
  return {vorrang: plan.c.vorrang, ags: lauf.length, ziele: z.length, schnitt: lauf.length ? lauf.reduce((a, b) => a + b, 0) / lauf.length : null, laengste: lauf.length ? Math.max(...lauf) : null,
          deff: n(p => p.deff.status === 2), knapp: n(p => p.deff.status === 1), off: n(p => !p.deff.status && p.off.status > 0), nein: n(p => !p.deff.status && !p.off.status)};
}

/** AGs eines Dorfs auf dasselbe Ziel zu einem Befehl zusammengefasst (Dennis 30.12.2026 16:31): ein Train steht im Plan als ein Befehl
    mit allen AGs und dem gesamten Begleitschutz, etwa 200 Axt und 4 AGs; Abschick und Ankunft sind die des ersten AG. */
function alsTrains(befehle) {
  const m = new Map();
  befehle.slice().sort((a, b) => a.sendMs - b.sendMs).forEach(b => {
    const k = koord(b.von) + ">" + koord(b.nach), z = m.get(k);
    if (!z) { m.set(k, Object.assign({}, b, {units: Object.assign({}, b.units)})); return; }
    K.UNITS.forEach(u => { z.units[u] = (z.units[u] || 0) + (b.units[u] || 0); });
  });
  return [...m.values()];
}
/* ---------- Vergessene AGs nachplanen (Dennis 30.12.2026 20:36) ----------
   Ein Zug: {id, von:{x,y,name}, nach:{x,y}, n (AGs), sendMs, arrivalMs, units, spieler}. Alle nicht vergessenen Züge bleiben, wie sie sind;
   nur ein Tausch ändert einen weiteren Zug, der noch nicht los ist. */
/** Wert eines AG-Zugs auf ein Ziel in Punkten: cleaner, pünktlicher und kürzer ist besser. */
const zugWert = (z, spaetMs, laufMs, nacht) => 100 - 35 * guete(z) - 0.4 * spaetMs / 60000 - 0.05 * laufMs / 60000 - (nacht ? 40 : 0);
/**
 * Vorschläge für einen vergessenen Zug. bleibt: alle übrigen Züge samt schon gewählter Vorschläge. ziele: wie aus planen (t, ankunft,
 * laufendeAGs, agHer, prognose, gesperrt). Ergebnis nach Wert: [{key, art: "spaeter" (gleiches Ziel) | "ziel" (anderes Ziel) | "tausch",
 * z, neu: [Züge], ersetzt: [Züge aus bleibt], spaetMs, wert}].
 */
function nachVorschlaege({zug, bleibt, ziele, world, now, cfg}) {
  const c = einstellungen(cfg), ab = now + c.vorlaufMin * 60000, weit = world.snob_max_dist > 0 ? world.snob_max_dist + 1e-9 : Infinity, maxLauf = c.maxLaufH > 0 ? c.maxLaufH * 3600000 : Infinity;
  const lauf = (a, b) => K.travelS(world, "snob", K.dist(a, b)) * 1000, trainMs = world.attack_gap_ms > 0 ? world.attack_gap_ms : 200;
  const je = new Map(ziele.map(z => [koord(z.t), z]));
  // Ziele, die nicht mehr in den laufenden Befehlen stehen (Offs schon eingeschlagen): der alte Zug kennt die Ankunft
  const zielVon = g => je.get(koord(g.nach)) || {t: g.nach, ankunft: g.arrivalMs, unbekannt: true};
  const laeuft = (g, z) => (z.agHer || []).some(h => h.x === g.von.x && h.y === g.von.y);
  const belegt = (z, ohne) => (z.laufendeAGs || 0) + bleibt.filter(g => g !== ohne && koord(g.nach) === koord(z.t) && !laeuft(g, z)).reduce((n, g) => n + g.n, 0);
  /** Zug aus einem Dorf auf ein Ziel: so früh wie erlaubt, mit Pause zu den anderen Befehlen des Spielers. null, wenn es nicht geht. */
  const lege = (g, z, ohne) => {
    const l = lauf(g.von, z.t);
    if (z.ankunft == null || K.dist(g.von, z.t) > weit || l > maxLauf) return null;
    let los = Math.max(z.ankunft - l, ab);
    const andere = bleibt.filter(x => x !== ohne && x.spieler === g.spieler && x.sendMs > now).map(x => x.sendMs).sort((a, b) => a - b), pause = c.versatzS * 1000;
    andere.forEach(t => { if (Math.abs(t - los) < pause) los = t + pause; });
    const an = los + l, ende = an + (g.n - 1) * trainMs;
    if (imSchutz(c, an, 60000) || imSchutz(c, ende, 60000) || (c.sendesperre && los >= c.sendesperre.von - 60000 && los < c.sendesperre.bis)) return null;
    if (an - z.ankunft > c.nachSpaetMin * 60000 || (c.ohneNacht && (K.istNacht(world, an) || K.istNacht(world, ende)))) return null;          // Dennis 30.12.2026 20:56
    return {zug: Object.assign({}, g, {nach: z.t, sendMs: los, arrivalMs: an, laufMs: l, neu: true}), spaetMs: Math.max(0, an - z.ankunft), wert: zugWert(z, Math.max(0, an - z.ankunft), l, K.istNacht(world, an))};
  };
  const aus = [], z0 = zug.nach ? zielVon(zug) : null;
  const dazu = (art, z, key, neu, ersetzt, spaetMs, wert) => aus.push({key, art, z, neu, ersetzt, spaetMs, wert});
  if (z0 && !(z0.gesperrt === "eigen") && c.agsJeZiel - belegt(z0) >= zug.n) {
    const r = lege(zug, z0);
    if (r) dazu("spaeter", z0, "s", [r.zug], [], r.spaetMs, r.wert + 5);
  }
  ziele.forEach(z => {          // freies Ziel, das dieser Zug genau voll macht
    if (z.gesperrt || (z0 && koord(z.t) === koord(z0.t)) || c.agsJeZiel - belegt(z) !== zug.n) return;
    const r = lege(zug, z);
    if (r) dazu("ziel", z, "z" + koord(z.t), [r.zug], [], r.spaetMs, r.wert);
  });
  if (z0 && z0.gesperrt !== "eigen" && c.agsJeZiel - belegt(z0) >= zug.n) bleibt.forEach(g => {          // Tausch mit einem Zug, der noch nicht los ist
    if (g.spieler !== zug.spieler || g.n !== zug.n || g.sendMs <= ab || koord(g.nach) === koord(z0.t) || koord(g.von) === koord(zug.von)) return;
    const z1 = zielVon(g);
    if (laeuft(g, z1)) return;
    const a = lege(zug, z1, g), b = lege(g, z0, g);
    if (!a || !b) return;
    const alt = zugWert(z1, Math.max(0, g.arrivalMs - z1.ankunft), lauf(g.von, z1.t), K.istNacht(world, g.arrivalMs));
    dazu("tausch", z1, "t" + koord(g.von) + ">" + koord(g.nach), [a.zug, b.zug], [g], Math.max(a.spaetMs, b.spaetMs), a.wert + b.wert - alt - 10);
  });
  return aus.sort((a, b) => b.wert - a.wert || (a.key < b.key ? -1 : 1));
}
/**
 * Freie AGs nach der aktuellen Truppenübersicht eines Spielers mit festem Plan (Dennis 30.12.2026 20:56): was im Dorf steht, abzüglich der
 * noch offenen Befehle. Daraus zuerst die vergessenen Züge (Zeit vorbei, laufen nicht), der Rest wird zu neuen Zügen ohne Ziel.
 * Ergebnis {vergessen: [ids], neu: [Züge mit frei: true], frei: Zahl, fehlen: [{von, n}] AGs für offene Befehle, die nicht im Dorf stehen}.
 */
function freieZuege({villages, zuege, laeuft, now, groesse, cfg, spieler}) {
  const c = einstellungen(cfg), vergessen = [], neu = [], fehlen = [];
  let frei = 0;
  (villages || []).filter(v => v.eigene).forEach(v => {
    const eigene = zuege.filter(g => !g.frei && g.von.x === v.x && g.von.y === v.y && !laeuft(g)), offen = eigene.filter(g => g.sendMs > now && !g.verpasst);
    const rest = Object.assign({}, v.eigene), nimm = g => K.UNITS.forEach(u => { rest[u] = Math.max(0, (rest[u] || 0) - (u === "snob" ? 0 : (g.units && g.units[u]) || 0)); });
    let n = (v.eigene.snob || 0) - offen.reduce((s, g) => s + g.n, 0);
    offen.forEach(nimm);
    if (n < 0) fehlen.push({von: {x: v.x, y: v.y, name: v.name || ""}, n: -n});
    if (n <= 0) return;
    frei += n;
    eigene.filter(g => !offen.includes(g) && g.nach).sort((a, b) => a.arrivalMs - b.arrivalMs).forEach(g => { if (g.n <= n) { vergessen.push(g.id); n -= g.n; nimm(g); } });
    const zahlen = [];
    while (n > 0) { const m = ganz(Math.min(groesse, n)); zahlen.push(m); n -= m; }
    const ags = zahlen.reduce((s, m) => s + m, 0), schutz = ags ? begleitJe(rest, ags, c.begleitAxt) : [];
    zahlen.forEach((m, i) => {
      const units = Object.fromEntries(K.UNITS.map(u => [u, 0]));
      schutz.splice(0, m).forEach(e => K.UNITS.forEach(u => { units[u] += e[u] || 0; }));
      units.snob = m;
      neu.push({id: "frei " + koord(v) + " " + (i + 1), frei: true, verpasst: true, von: {x: v.x, y: v.y, name: v.name || ""}, nach: null, n: m, sendMs: now, arrivalMs: null, units, spieler});
    });
  });
  return {vergessen, neu, frei, fehlen};
}
/** Vorschlag anwenden: die übrigen Züge danach. */
const nachAnwenden = (bleibt, v) => v ? bleibt.filter(g => !v.ersetzt.includes(g)).concat(v.neu) : bleibt;
/**
 * Mehrere vergessene Züge zusammen: die Kombination mit dem höchsten Gesamtwert, bei mehr als 5 der Reihe nach. gewaehlt: {Zug-id: key}
 * von Hand gewählt ("-" = im Dorf lassen). Ergebnis [{zug, wahl, vorschlaege}], vorschlaege jeweils passend zu den übrigen gewählten.
 */
function nachplanen({verpasst, bleibt, ziele, world, now, cfg, gewaehlt}) {
  const hand = gewaehlt || {}, lage = (zug, b) => nachVorschlaege({zug, bleibt: b, ziele, world, now, cfg}), ordnung = verpasst.slice().sort((a, b) => (hand[b.id] ? 1 : 0) - (hand[a.id] ? 1 : 0));
  let best = null;
  const breite = verpasst.length > 5 ? 1 : verpasst.length > 3 ? 4 : 7;
  (function weiter(i, b, summe, wahl) {
    if (i === ordnung.length) { if (!best || summe > best.summe) best = {summe, wahl: new Map(wahl)}; return; }
    const g = ordnung[i], l = lage(g, b), fest = hand[g.id] ? l.filter(v => v.key === hand[g.id]) : [];
    const moeglich = hand[g.id] === "-" ? [null] : fest.length ? fest : l.slice(0, breite).concat(l.length ? [] : [null]);
    moeglich.forEach(v => { wahl.set(g.id, v); weiter(i + 1, nachAnwenden(b, v), summe + (v ? v.wert : -200), wahl); });
  })(0, bleibt, 0, new Map());
  return verpasst.map(zug => {
    let b = bleibt;
    verpasst.forEach(x => { if (x !== zug) b = nachAnwenden(b, best.wahl.get(x.id)); });
    const v = best.wahl.get(zug.id), l = lage(zug, b);
    return {zug, wahl: v ? l.find(x => x.key === v.key) || v : null, vorschlaege: l};
  });
}
/** Export für den JSON-Import von DS-Ultimate (nach Abschickzeit); idVon(x, y) liefert die Dorf-ID. */
function exportDSU(befehle, idVon, meta) {
  const m = meta || {}, items = [], fehlt = [];
  alsTrains(befehle).forEach(b => {
    const s = idVon(b.von.x, b.von.y), d = idVon(b.nach.x, b.nach.y);
    if (s == null || d == null) { fehlt.push(b); return; }
    const o = {source: s, destination: d, slowest_unit: K.UNITS.indexOf(b.slow), arrival_time: Math.floor(b.arrivalMs / 1000),
               type: DSU_AG, support_boost: 0, tribe_skill: 0, ms: b.arrivalMs % 1000};
    K.UNITS.forEach(u => { o[u] = b.units[u] || 0; });
    items.push(o);
  });
  return {text: JSON.stringify({title: m.title || "AGs", uvMode: 0, world: m.world || "de259", twWorld: m.world || "de259", items}), n: items.length, fehlt};
}
/** Dieselben Befehle als DS-Workbench-Zeilen (DS-Ultimate „Import Workbench“), Aufbau wie im Deffplaner. */
function exportWB(befehle, idVon) {
  const b64 = t => typeof Buffer !== "undefined" ? Buffer.from(t).toString("base64") : btoa(t);
  const zeilen = [], fehlt = [];
  alsTrains(befehle).forEach(b => {
    const s = idVon(b.von.x, b.von.y), d = idVon(b.nach.x, b.nach.y);
    if (s == null || d == null) { fehlt.push(b); return; }
    const truppen = K.UNITS.map(u => u + "=" + b64(String(b.units[u] || 0))).concat("militia=" + b64("0"));
    zeilen.push([s, d, b.slow, Math.round(b.arrivalMs), DSU_AG, "false", "false", truppen.join("/")].join("&"));
  });
  return {text: zeilen.join("\n"), n: zeilen.length, fehlt};
}

const api = {MODI, STANDARD, GRENZEN, NUR, VOLLE_OFF, DSU_AG, einstellungen, begleit, begleitJe, parseZeit, leseZiele, leseDorfseiten, seitenAusBefehle, seitenZusammen, befehlKey, istOff, ohneSchutz, offBH,
             prognose, zieleMitOffs, leseTruppen, ohneUnterwegs, agDoerfer, agsNachUpdate, versand, verteilen, verteilenKurz, verteilenGemischt, UMWEG, varianten, kennzahlen, planen, alsTrains, nachVorschlaege, nachplanen, freieZuege, exportDSU, exportWB};
if (node) module.exports = api;
else root.AG = api;
})(typeof window !== "undefined" ? window : globalThis);
