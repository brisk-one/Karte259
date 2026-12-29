/* Rechenkern des Angriffsplaners: Truppenübersicht lesen, Clean-Offs, AG-Trains und Fakes auf Ziele verteilen,
   Ankunfts- und Abschickzeiten planen und den Plan im JSON-Format von DS-Ultimate ausgeben.
   Ohne DOM, läuft im Browser (window.Angriff) und in Node (module.exports), damit er testbar bleibt.

   Spielwerte Welt 259 (geprüft 02.11.2026), Vorgabe, falls angriff.json fehlt:
   - Fakelimit 1 % der Dorfpunkte des abschickenden Dorfs (game.fake_limit).
   - AG-Reichweite 35 Felder (snob.max_dist).
   - Befehlsabstand 200 ms zwischen Angriffen aus demselben Dorf (commands.attack_gap). Gereihte Angriffe eines
     AG-Trains verlassen das Dorf im 200-ms-Abstand, Angriffe aus verschiedenen Dörfern dürfen enger einschlagen.
   - Zustimmung sinkt je AG um 20 bis 35 (mood.loss_min, mood.loss_max).
   - Laufzeit wie DS-Ultimate: round(Minuten je Feld × 60 × Entfernung) Sekunden.
   Begriffe und Regeln: Spezifikation Angriffsplaner (Clean-Off, AG-Train, Train-Form, Train mit Off).
*/
(function (root) {
"use strict";

/* ---------- Spielwerte ---------- */
// Reihenfolge wie in DS-Ultimate (slowest_unit ist der Index in dieser Liste) und in der Truppenübersicht
const UNITS = ["spear", "sword", "axe", "archer", "spy", "light", "marcher", "heavy", "ram", "catapult", "knight", "snob"];
const OVERVIEW_COLUMNS = UNITS.concat(["militia"]);
const POP = {spear: 1, sword: 1, axe: 1, archer: 1, spy: 2, light: 4, marcher: 5, heavy: 6, ram: 5, catapult: 8,
             knight: 10, snob: 100, militia: 0};
const SPEED = {spear: 18, sword: 22, axe: 18, archer: 18, spy: 9, light: 10, marcher: 10, heavy: 11, ram: 30,
               catapult: 30, knight: 10, snob: 35};
const DSU_TYPE = {clean: 8, rest: 8, offziel: 8, ag: 11, fake: 14};
const KIND_NAME = {clean: "Clean-Off", rest: "Off", offziel: "Off", ag: "AG", fake: "Fake"};
// Einheiten einer Off; Schwere Kavallerie nur in Dörfern mit überwiegend Off-Einheiten
const OFF_UNITS = ["axe", "light", "marcher", "heavy", "ram", "catapult"];
// Begleitschutz eines AG: Äxte, ohne Äxte Schwert, dann Speer, dann der Rest
const ESCORT_ORDER = ["axe", "sword", "spear", "archer", "light", "marcher", "heavy"];
/* Standard-Off für Off-Dörfer ohne Truppenübersicht (Dennis 14.11.2026 00:22): alle Äxte, alle leichten Kavalleristen, alle Rammen
   und ein Späher. Im Export steht für „alle“ der Text VORLAGE_ALLE; DS-Ultimate speichert Einheiten als Text und setzt ihn
   unverändert in den Link zum Versammlungsplatz. Ob das Spiel dort „alle“ einträgt, ist nicht geprüft. Geplant wird mit einer
   vollen Off (vorlageEinheiten), damit Laufzeit (Rammen) und Einordnung als Off stimmen. */
const VORLAGE_ALLE = "all";
const VORLAGE_EXPORT = {axe: VORLAGE_ALLE, light: VORLAGE_ALLE, ram: VORLAGE_ALLE, spy: "1"};

const WORLD_DEFAULT = {
  pop: POP, speed: SPEED, fake_limit: 1, snob_max_dist: 35, attack_gap_ms: 200, loss_min: 20, loss_max: 35,
  night: {active: true, start_hour: 23, end_hour: 8}, moral: 3,
};

const CFG_DEFAULT = {
  ags_per_target: 4,          // 4 oder 5
  train_form: "ganz",         // "ganz" (alle AGs eines Ziels aus einem Dorf), "gemischt" (ganze Trains, Rest aus mehreren Dörfern), "zwei" (2er-Trains), "einzeln"
  split_full: false,          // ganzer Train mit Off: Off gleichmäßig auf alle AGs statt komplett beim ersten
  split_two: true,            // 2er-Train mit Off: Hälfte und Hälfte
  min_send_gap_s: 3,          // Mindestabstand zwischen Abschickvorgängen je Angreifer
  off_min_pop: 16250,         // Off-Richtwert in BH (5.000 Axt, 2.500 LKav, 250 Rammen)
  off_min_rams: 250,
  growth_pop_per_day: 1200,   // Zuwachs bis zum Abschicken, Vorauswahl knapper Offs
  growth_rams_per_day: 20,
  clean_per_target: 2,        // Richtwert Clean-Offs je AG-Ziel, mindestens 1 ist Pflicht
  clean_max: 0,               // Clean-Offs je Ziel höchstens, mit zusätzlichen (Dennis 03.12.2026 17:03); 0: keine Grenze
  ankunft_spanne_h: 2,        // Ankunft je Zielspieler möglichst innerhalb dieser Spanne (Dennis 03.12.2026 17:06, 17:14 2c); 0: egal
  clean_knapp: "weniger_offs",// zu wenige Offs: "weniger_offs" (alle Ziele, manche unter dem Richtwert) oder "weniger_ziele"
  clean_pflicht: false,       // Richtwert der Clean-Offs ist Pflicht, die Off im AG-Train zählt nicht mit; sonst weniger Ziele
                              // (Dennis 03.12.2026 21:34: Ziele mit nur einer Clean-Off sind zu wenig); erzwingt "weniger_ziele"
  rest_offs: "frei",          // "frei" oder "nicht_ag" (echte Angriffe auf Nicht-AG-Dörfer der Zielspieler)
  gap_off_ag_ms: 200,         // letzte Clean-Off zum ersten AG
  gap_clean_ms: 200,          // zwischen Clean-Offs
  gap_ag_ms: 200,             // zwischen AGs aus verschiedenen Dörfern
  off_staffel_min: 5,         // Offs vor dem AG staffeln (Dennis 13.11.2026 15:40): eine Clean-Off landet in der Sekunde des Trains,
  off_staffel_max: 15,        // die anderen bis so viele Minuten vorher (min nur Orientierung, 04.12.2026); 0 bis 0: alle in einer Sekunde
  staffel_buendeln: true,     // Train-Sekunde und Staffel je Ziel so, dass ein Spieler seine Offs zusammen abschickt (04.12.2026);
                              // false: wie bisher (kürzeste Laufzeit in der Train-Sekunde, Rest zufällig); die Seite rechnet beide
  off_first: true,            // Clean-Off vor den AGs abschicken
  off_first_lead_s: 120,      // Abschick-Vorlauf der Clean-Off vor dem ersten AG
  spies_per_off: 10,
  escort_pop: 100,            // Begleitschutz je AG in BH
  fakes_per_village: 2,        // Zahl der Fakes je Zieldorf oder je Herkunftsdorf (fake_modus)
  ohne_fakes: false,          // „Ohne Fakes planen“ (Dennis 02.12.2026): keine Fakes, auch nicht auf AG-Ziele ohne Train
  fake_modus: "ziel",         // "ziel": je Fakeziel (wie bisher), "herkunft": je eigenem Dorf (Dennis 09.11.2026)
  fake_extra_pop: 5,          // Zuschlag auf das Fakelimit, Dorfpunkte steigen bis zum Abschicken
  uebrige_auf_ag: "alle",     // am Ende freie Offs zusätzlich auf die AG-Ziele, wenigste Offs zuerst (Dennis 12.11.2026):
                              // "alle", "sitzung" (nur in bestehende Sitzungen des Spielers), "erzwingen" (auch außerhalb
                              // der Zeiträume und über dem Laufzeit-Richtwert, Knopf „Freie Offs trotzdem verteilen“) oder "aus"
  fake_vorlauf_h: 0,          // erste Fakes etwa so viele Stunden vor dem ersten Off/AG des Plans (Richtwert, 0: aus; Dennis 11.11.2026)
  fake_vorlauf_bis_h: 0,      // mit Wert über fake_vorlauf_h: Spanne, erste Fakes zwischen beiden Werten (Dennis 12.11.2026, z. B. 3 bis 10 h)
  max_lauf_off_h: 0,          // Laufzeit Clean-Offs und übrige Offs höchstens (Richtwert, 0: keine Grenze; Dennis 11.11.2026)
  max_lauf_ag_h: 7,           // Laufzeit AG-Trains höchstens, auch die Off im Train (0: keine Grenze; Standard 7 h, Dennis 12.11.2026)
  ag_kurz: false,             // AG-Laufzeiten möglichst kurz: Trains gemeinsam so verteilen, dass die Laufzeiten klein bleiben (Dennis 15.12.2026)
  lauf_ag_art: "fest",        // "fest": AG-Trains nie länger (Dennis 12.11.2026: Obergrenze); "richtwert": nur wenn nötig (2.2a)
  clean_eigene: "vorrang",    // Clean-Offs vom Spieler des Trains vor kurzen Sitzungen (Dennis 12.11.2026), "nachrang": danach,
                              // "stark": sehr hoch, wie „eigene AG-Ziele stark“ für alle (Dennis 13.11.2026 00:52)
  clean_lauf: "lang",         // Clean-Offs der AG-Ziele: "lang" lange Laufzeit zuerst und Offs eines Spielers mit ähnlicher Laufzeit
                              // aufs selbe Ziel (Dennis 05.12.2026 02:59); "kurz": kurze Laufzeit zuerst wie bis dahin. Rangfolge
                              // „laufzeit“ (bis 03.12.) immer "kurz"
  extra_fakes: false,         // zusätzliche Fakeziele aus dem Stamm der Zielspieler
  extra_fakes_per_village: 1, // Fakes je Zieldorf für diese Stammesmitglieder, nachrangig zu den Pflicht- und weiteren Fakezielen (Dennis 10.11.2026)
  fakes_max_je_dorf: 4,       // höchstens so viele Fakes aus einem eigenen Dorf (Dennis 10.11.2026 00:52)
  fake_nacht_puffer_min: 60,  // reine Fakepläne: so weit bleiben Ankünfte vom Nachtbonus weg (Dennis 29.12.2026 13:25), höchstens ein Viertel des Zeitraums
  fake_takt_s: 0,             // reine Fakepläne: so viele Sekunden braucht ein Spieler je Fake beim Losschicken; 0: wie „Mindestabstand Abschickvorgänge“
  fakes_je_tag: false,        // Fakewellen (Dennis 29.12.2026): alle Fakezahlen gelten je Ankunftstag, nur in reinen Fakeplänen
  fake_ank_wie_echt: true,    // Fakes kommen an wie die Offs und AGs ihres Zielspielers (Dennis 04.12.2026 01:07), sonst im ganzen Zeitraum
  fake_min_punkte: 0,         // Fakeziele erst ab dieser Punktzahl, kleinere Dörfer fakt keiner (Dennis 04.12.2026 00:56); 0: alle.
                              // Wirkt auf der Seite beim Zusammenstellen der Fakeziele, der Kern bekommt sie schon gefiltert
  fake_verteilung: "reihum",  // "reihum": erst jedes Fakeziel einen Fake, dann bis zur vollen Zahl; "haupt": Pflichtziele zuerst voll (bis 10.11.)
  moral_threshold: 1.0,
  send_gap_target_s: 10,      // Mindestabstandtendenz: Richtwert zwischen Abschickvorgängen einer Sitzung (Dennis 21:04)
  zeit_rangfolge: "standard", // Abwägung (Dennis 21:26, Auswahl in der Konfig): "standard", "sitzungen", "nachtruhe", "laufzeit"
  zeitraeume: "wunsch",       // "wunsch": notfalls außerhalb, markiert (Dennis 2a, 21:26); "streng": nur innerhalb (bis v0.4)
  seed: 1,
};

/* ---------- Abschicksitzungen (v0.5, Spezifikation 15) ---------- */
const SITZUNG_PAUSE_MS = 15 * 60000;       // längere Pause: neue Abschicksitzung
// Sitzungen auflösen (06.12.2026): Sitzungen bis zu so vielen Abschickvorgängen versucht die Zeitplanung als Ganzes in die
// Nachbarsitzung zu legen; Zeitbudget je Zeitplanung
const SITZ_AUFLOESEN_MAX = 8, AUFLOESEN_MS = 1500;
const FAKE_RAND_MS = 10 * 60000;           // Fakes höchstens so weit vor oder nach einer Sitzung
const FAKE_ANK_RAND_MS = 30 * 60000;       // Fakes kommen höchstens so weit vor oder nach den Offs und AGs ihres Zielspielers an
const FAIR_S = 43200;                       // Fairness: zwölf Stunden Rammenlaufzeit (24 Felder) je Fake pro eigenem Dorf, den ein Angreifer schon hat
const PAAR_S = 3600;                        // Streuung der Fakeziele je Angreifer: zwei Felder Rammenlaufzeit je Fake auf denselben Zielspieler
const VORLAUF_TOL_MS = 60 * 60000;          // Fake-Vorlauf: frühe Sitzung höchstens so weit vom Richtwert entfernt
const FRUEH_ANTEIL = 0.25;                  // Fake-Vorlauf: etwa so viele der Fakes eines Angreifers in die frühe Sitzung
const FRUEH_BONUS_S = 72000;                // dafür bei der Wahl ein Vorteil von 20 h Rammenlaufzeit (weite Dörfer laufen früh)
const ZU_LANG = 150000;                     // Laufzeit über dem Richtwert: unter „innerhalb der Abschickzeiträume“
// Clean-Offs mit langer Laufzeit zuerst (Dennis 05.12.2026 02:59: „alle Langzeit-Offs losschicken, dann ist alles geclustert,
// und Offs mit kurzer Laufzeit bleiben flexibel an der Front“): Kosten LANG_BASIS_S minus Laufzeit statt der Laufzeit
const LANG_BASIS_S = 100 * 3600;
// Offs eines Spielers mit ähnlicher Laufzeit aufs selbe Ziel (Nachbardörfer, Dennis 05.12.2026 02:59): je Minute Laufzeit-
// unterschied zur nächsten Off desselben Spielers auf dem Ziel, über der Staffelspanne (off_staffel_max, die gleicht ihn beim
// Abschicken aus); höchstens BUENDEL_ZIEL_MAX, also unter „Off vor AG“ und den Abschickzeiträumen, über der Laufzeit
const BUENDEL_ZIEL_MIN = 120, BUENDEL_ZIEL_MAX = 100000;
// beim Tauschen für weniger Sitzungen („Stark bündeln“): je Minute Laufzeitunterschied über der Staffelspanne (eine Sitzung: 240)
const BUENDEL_TAUSCH_MIN = 2;
// Wallbrecher als einzige Off vor dem AG (Dennis 05.12.2026 03:46, 1a: er landet dann zuletzt, die anderen Offs treffen den vollen
// Wall): beim Tauschen etwa so teuer wie 3 Stunden Laufzeitunterschied je Ziel
const WALL_LETZTE = 20000;
// Clean-Off vor dem ersten AG abschicken, wenn es irgendwie geht (Dennis 12.11.2026 22:00): über Abschickzeitraum und
// Laufzeit-Richtwert (bis dahin 100000, darunter). Seit 03.12.2026 17:14 (Dennis: „Off vor AG ist sehr unwichtig“) in
// Standard und Nachtruhe nur noch hinter den Abschickzeiträumen (OFF_ZUERST_NACH), über dem Laufzeit-Richtwert; und es
// genügt eine Clean-Off vor dem ersten AG (Dennis 17:16), die übrigen dürfen danach losgehen. 1e8 nur noch in „laufzeit“.
const OFF_ZUERST = 1e8, OFF_ZUERST_NACH = 200000;
// Spieler mit „eigene AG-Ziele stark“ (Dennis 12.11.2026 22:05): seine Offs auf seine Ziele, fremde Offs selten vor seine
// AGs; über Abschickzeitraum und Laufzeit-Richtwert, bis 03.12.2026 unter „Off vor AG“ (Dennis 13.11.2026 00:16, 1b: lieber
// eine fremde Off vor seinem AG als seine eigene danach). Seit „Off vor AG“ hinter den Zeiträumen steht (03.12.2026) bleibt
// stark über den Zeiträumen und damit auch über „Off vor AG“.
const EIGENE_STARK = 5e7;
const FAKE_SITZUNG_MS = 30 * 60000;        // reine Fake-Spieler: eine Sitzung von höchstens 2 × 30 min
const FAKE_EXTRA_SITZUNGEN = 2, FAKE_EXTRA_KOSTEN = 21600, FAKE_EXTRA_MIN = 10;   // zusätzliche Fake-Sitzungen je Spieler (Dennis 13.11.2026, 1a)
const ANKER_RAND_MS = 30 * 60000;          // Zuteilung: so weit vom Ankerzeitpunkt kostet nichts
const ANKUNFT_MAX_MS = 90 * 60000;         // Orientierungswert 1,5 h, Hinweis ab 1 h; seit 10.11.2026 keine feste Grenze (Dennis: für Fakes sinnvoll)
const ANKUNFT_RAT_MS = 60 * 60000;
/* Gewichte je Rangfolge. Zeitplanung in Minuten-Äquivalenten, Zuteilung in Sekunden wie die Laufzeiten.
   standard:  Ziele, Off vor AG (seit 12.11.2026 22:00), innerhalb der Zeiträume, Clean-Off-Richtwert, Sitzungen, Laufzeiten, Fakes
   sitzungen: Sitzungen vor Clean-Off-Richtwert und Off vor AG (Off vor AG bleibt dort unter den Zeiträumen)
   nachtruhe: wie standard, aber nachts außerhalb der Zeiträume nur, wenn es nicht anders geht, sonst fällt das Ziel weg */
// Kurze Laufzeit vor „Off vom Spieler des Trains“ und vor kurzen Sitzungen (Dennis 13.11.2026 09:21, 1a; Laufzeit zählt 1 je
// Sekunde): Spieler des Trains wiegt 40 Minuten Laufzeit (vorher 60000, rund 17 h), Bündeln zu Sitzungen höchstens
// 30 Minuten (vorher 50000, rund 14 h). „Off vor AG“ bleibt über allem (Dennis 09:22: „AGs immer erst hinter die Offs“),
// auch über dem Laufzeit-Richtwert. „sitzungen“ bleibt bei Sitzungen zuerst.
// Stark bündeln (Dennis 03.12.2026 15:29, 1b, als Standard): block schaltet es ein. Die Zeitplanung legt Ziele auch direkt an
// Befehle desselben Spielers an (Sitzung kostet 240 statt 60), danach tauscht der Planer Clean-Offs zwischen Zielen, solange
// Sitzungen wegfallen (offsTauschen), und weitere Durchgänge nehmen die großen Sitzungen als Anker (nachbuendeln, Kosten je
// Minute Abstand block, höchstens blockMax). Eine Bündel-Strafe schon bei der Zuteilung machte Befehle außerhalb häufiger,
// ohne Sitzungen zu sparen (Messung mit Dennis' Plan vom 03.12.), deshalb nicht. „laufzeit“: das Verhalten bis 03.12.2026
// (kurze Laufzeit vor Bündeln, Dennis 13.11.2026 1a). aus 5000 statt 1000: ein Befehl außerhalb der Zeiträume wiegt mehr
// als 20 Sitzungen, so bleibt „innerhalb der Zeiträume“ vor dem Bündeln, auch wenn eine Sitzung jetzt 240 statt 60 kostet.
// Gemessen mit Dennis' Plan vom 03.12. (lokal, zehn Seeds): Sitzungen im Mittel 15,9 → 10,3, außerhalb 22,2 → 19,2.
const RANGFOLGE = {
  standard:  {aus: 5000, ausMin: 1, nacht: 3,  sitzung: 240, minute: 1, eng: 0.5, ausFlow: 300000, ausFlowMin: 200, anker: 600,  kopplungMax: 1800,     nachtSperre: false, fuellNurAnker: false, offZuerst: OFF_ZUERST_NACH, stark: EIGENE_STARK, fremdVor: 2400,  fremdNach: 600,  block: 600, blockMax: 100000, ank: 4},
  sitzungen: {aus: 1000, ausMin: 1, nacht: 3,  sitzung: 240, minute: 3, eng: 0.5, ausFlow: 300000, ausFlowMin: 200, anker: 4000, kopplungMax: Infinity, nachtSperre: false, fuellNurAnker: true,  offZuerst: 100000, stark: 30000,     fremdVor: 60000, fremdNach: 6000, block: 600, blockMax: 100000, ank: 4},
  nachtruhe: {aus: 5000, ausMin: 1, nacht: 20, sitzung: 240, minute: 1, eng: 0.5, ausFlow: 300000, ausFlowMin: 200, anker: 600,  kopplungMax: 1800,     nachtSperre: true,  fuellNurAnker: false, offZuerst: OFF_ZUERST_NACH, stark: EIGENE_STARK, fremdVor: 2400,  fremdNach: 600,  block: 600, blockMax: 100000, ank: 4},
  laufzeit:  {aus: 1000, ausMin: 1, nacht: 3,  sitzung: 60,  minute: 1, eng: 0.5, ausFlow: 300000, ausFlowMin: 200, anker: 600,  kopplungMax: 1800,     nachtSperre: false, fuellNurAnker: false, offZuerst: OFF_ZUERST, stark: EIGENE_STARK, fremdVor: 2400,  fremdNach: 600,  block: 0,   blockMax: 0, ank: 0, offEine: false},
};
// Außerhalb zählt vor allem, dass es außerhalb ist; die Minuten wenig, sonst zöge jeder Befehl einzeln an den Rand des
// Zeitraums und es entstünden viele kleine Sitzungen. kopplungMax: Bündeln bleibt unter „Off vor AG“ (100.000).
const HART = 1e7;
// Clean-Off nicht vom Spieler des Trains. Konfig clean_eigene (Dennis 12.11.2026: „jeder hauptsächlich seine eigenen Ziele“):
// „vorrang“ über dem Bündeln (kopplungMax 50.000), unter „Off vor AG“ (100.000) und den Zeiträumen; „nachrang“ wie bis
// 12.11. (6.000, rund 3,3 Felder Rammentempo, unter dem Bündeln)
// Spieler des Trains: seit 13.11.2026 je Rangfolge in R.fremdVor / R.fremdNach
const PALA_AGS = 3;                         // ganzer Train mit Zustimmungs-Paladin: 3 AGs reichen (Dennis 12.11.2026)                          // Mindestabstand unterschritten

/* ---------- Kleinigkeiten ---------- */
const emptyUnits = () => Object.fromEntries(UNITS.map(u => [u, 0]));
const popOf = (units, pop) => UNITS.reduce((s, u) => s + (units[u] || 0) * (pop || POP)[u], 0);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const travelS = (world, unit, d) => Math.round(world.speed[unit] * 60 * d);   // Formel von DS-Ultimate

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Welt aus units.json und angriff.json, fehlende Werte aus WORLD_DEFAULT. */
function makeWorld(unitsJson, angriffJson) {
  const w = JSON.parse(JSON.stringify(WORLD_DEFAULT));
  (unitsJson && unitsJson.units || []).forEach(u => {
    if (u.min_per_field > 0) w.speed[u.id] = u.min_per_field;
    if (u.pop != null) w.pop[u.id] = u.pop;
  });
  if (unitsJson && unitsJson.night) {
    const n = unitsJson.night;
    w.night = {active: !!n.active, start_hour: n.start_hour, end_hour: n.end_hour};
  }
  const a = angriffJson || {};
  ["fake_limit", "snob_max_dist", "attack_gap_ms", "loss_min", "loss_max", "moral"].forEach(k => {
    if (a[k] != null && !isNaN(+a[k])) w[k] = +a[k];
  });
  return w;
}

/** Wahrscheinlichkeit, dass n AGs aus 100 Zustimmung adeln (Verlust je AG gleichverteilt, ganze Zahlen). */
function erfolgsChance(n, lossMin, lossMax) {
  lossMin = lossMin == null ? 20 : lossMin; lossMax = lossMax == null ? 35 : lossMax;
  let d = new Map([[0, 1]]);
  const span = lossMax - lossMin + 1;
  for (let k = 0; k < n; k++) {
    const nd = new Map();
    d.forEach((p, s) => { for (let l = lossMin; l <= lossMax; l++) nd.set(s + l, (nd.get(s + l) || 0) + p / span); });
    d = nd;
  }
  let ok = 0;
  d.forEach((p, s) => { if (s >= 100) ok += p; });
  return ok;
}

/** Moral wie auf der Moral-Seite (Typ 0 keine, 1 Punkte, 2 Punkte und Zeit bis 125 Tage, 3 unbegrenzte Zeit). */
function moral(type, att, def, days) {
  if (type === 0) return 1;
  const ratio = att > 0 ? def / att : Infinity;
  const share = Math.min(3 * ratio, 10);
  if (type === 1) return Math.min(1, 0.3 + share);
  const d = Math.max(0, days || 0);
  return Math.min(1, 0.25 + share + (type === 2 ? Math.min(d, 125) : d) / 500);
}

/* ---------- Zeit in Serverzeit (Europe/Berlin) ---------- */
let tzFmt = null;
function berlinParts(ms) {
  if (!tzFmt) tzFmt = new Intl.DateTimeFormat("en-US", {timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"});
  const p = {};
  tzFmt.formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
  return {y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, ms: ((ms % 1000) + 1000) % 1000};
}
function berlinOffset(ms) {
  const p = berlinParts(ms);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - (ms - p.ms);
}
/** Ortszeit Berlin in Unix-Millisekunden. */
function berlinToUtc(y, mo, d, h, mi, s, ms) {
  const guess = Date.UTC(y, mo - 1, d, h || 0, mi || 0, s || 0, ms || 0);
  let utc = guess - berlinOffset(guess);
  const off2 = berlinOffset(utc);
  if (guess - off2 !== utc) utc = guess - off2;
  return utc;
}
const pad = (n, l) => String(n).padStart(l || 2, "0");
/** „03.11.2026 08:00:10:200“; ohne Millisekunden „03.11.2026 08:00:10“. */
/** Stunden für Texte: 3, 2,5 */
function fmtStd(h) { return (Math.round(h * 10) / 10).toLocaleString("de-DE"); }
function fmtZeit(ms, mitMs) {
  const p = berlinParts(ms);
  return pad(p.d) + "." + pad(p.mo) + "." + p.y + " " + pad(p.h) + ":" + pad(p.mi) + ":" + pad(p.s) + (mitMs ? ":" + pad(p.ms, 3) : "");
}
const ZEIT = /(?:(\d{1,2})\.(\d{1,2})\.(\d{4})\s+)?(\d{1,2}):(\d{2})(?::(\d{2})(?:[:.,](\d{1,3}))?)?/g;
/** Liest Zeitangaben aus einem Text. Ohne Datum gilt das Datum der vorherigen Angabe. */
function zeitenAus(text) {
  const out = [];
  let datum = null, m;
  ZEIT.lastIndex = 0;
  while ((m = ZEIT.exec(String(text || ""))) !== null) {
    if (m[3]) datum = [+m[3], +m[2], +m[1]];
    if (!datum) return {fehler: "Datum fehlt: " + m[0]};
    const ms = m[7] ? +(m[7] + "00").slice(0, 3) : 0;
    out.push({ms: berlinToUtc(datum[0], datum[1], datum[2], +m[4], +m[5], m[6] ? +m[6] : 0, ms), mitDatum: !!m[3]});
  }
  return {zeiten: out};
}
/** Ankunft: Zeitpunkt oder Zeitraum, z. B. „03.11.2026 08:00:00:000 bis 09:00:00:000“. */
function parseAnkunft(text) {
  const r = zeitenAus(text);
  if (r.fehler) return {fehler: r.fehler};
  const z = r.zeiten;
  if (!z.length) return {fehler: "Keine Ankunftszeit erkannt"};
  if (z.length > 2) return {fehler: "Höchstens zwei Zeiten (von, bis)"};
  let from = z[0].ms, to = z.length === 2 ? z[1].ms : z[0].ms;
  if (to < from && z.length === 2 && !z[1].mitDatum) to += 86400000;     // über Mitternacht
  if (to < from) return {fehler: "Ende liegt vor dem Anfang"};
  return {from, to};
}
/** Abschickzeiträume, je Zeile oder durch „;“ getrennt, z. B. „02.11.2026 16:00 bis 20:00“. */
function parseFenster(text) {
  const out = [], fehler = [];
  String(text || "").split(/[\n;]+/).map(s => s.trim()).filter(Boolean).forEach(zeile => {
    const r = zeitenAus(zeile);
    if (r.fehler || r.zeiten.length !== 2) { fehler.push("Zeitraum nicht erkannt: " + zeile); return; }
    let [a, b] = r.zeiten;
    let from = a.ms, to = b.ms;
    if (to < from && !b.mitDatum) to += 86400000;
    if (to < from) { fehler.push("Ende vor Anfang: " + zeile); return; }
    out.push([from, to]);
  });
  return {fenster: ivNorm(out), fehler};
}
/** Kalendertag aus „03.11.2026“, auch „3.11.26“; null, wenn es den Tag nicht gibt. */
function parseDatum(text) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/.exec(String(text || "").trim());
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? {y, mo, d} : null;
}
/** Uhrzeit aus „8“, „08:00“, „08:00:10“ oder „08:00:10:200“; null, wenn sie ungültig ist. */
function parseUhrzeit(text) {
  const m = /^(\d{1,2})(?::(\d{2})(?::(\d{2})(?:[:.,](\d{1,3}))?)?)?$/.exec(String(text || "").trim());
  if (!m) return null;
  const h = +m[1], mi = +(m[2] || 0), s = +(m[3] || 0), ms = m[4] ? +(m[4] + "00").slice(0, 3) : 0;
  return h < 24 && mi < 60 && s < 60 ? {h, mi, s, ms} : null;
}
const fmtDatum = t => pad(t.d) + "." + pad(t.mo) + "." + t.y;
/** Mit Millisekunden immer vollständig, sonst nur so lang wie nötig. */
function fmtUhrzeit(t, mitMs) {
  const kurz = pad(t.h) + ":" + pad(t.mi);
  if (mitMs) return kurz + ":" + pad(t.s) + ":" + pad(t.ms, 3);
  return t.s || t.ms ? kurz + ":" + pad(t.s) + (t.ms ? ":" + pad(t.ms, 3) : "") : kurz;
}
/** „Offen“ (Dennis 08.12.2026 14:33): Abschickzeitraum ohne Ende 21 Tage, leere Ankunft ab jetzt 48 Stunden. */
const OFFEN_MS = 21 * 864e5, ANK_OFFEN_MS = 48 * 3600000;
/**
 * Zeitraum aus getrennten Feldern {vonDatum, vonZeit, bisDatum, bisZeit}.
 * Ende ohne Tag: gleicher Tag wie der Start, liegt die Uhrzeit davor, der nächste. Ganz leeres Ende: mit
 * punktErlaubt ein fester Zeitpunkt, sonst offen (ohne Ende). Ergebnis {leer}, {fehler} oder {from, to}.
 */
function zeitraumAusFeldern(f, punktErlaubt, now) {
  const w = k => String((f && f[k]) || "").trim();
  let vd = w("vonDatum"), vz = w("vonZeit");
  const bd = w("bisDatum"), bz = w("bisZeit");
  // „ab jetzt“ (Dennis 03.12.2026 12:00): Start ist der Zeitpunkt, zu dem gerechnet wird; Ende ohne Tag am selben Tag oder danach
  if (f && f.abJetzt) {
    const p = berlinParts(now != null ? now : Date.now()), zz = x => String(x).padStart(2, "0");
    vd = zz(p.d) + "." + zz(p.mo) + "." + p.y; vz = zz(p.h) + ":" + zz(p.mi) + ":" + zz(p.s);
  }
  if (!vd && !vz && !bd && !bz) return {leer: true};
  if (!vd) return {fehler: "Starttag fehlt"};
  if (!vz) return {fehler: "Startzeit fehlt"};
  const tag = parseDatum(vd), zeit = parseUhrzeit(vz);
  if (!tag) return {fehler: "Tag nicht erkannt: " + vd};
  if (!zeit) return {fehler: "Uhrzeit nicht erkannt: " + vz};
  const from = berlinToUtc(tag.y, tag.mo, tag.d, zeit.h, zeit.mi, zeit.s, zeit.ms);
  // Abschickzeitraum ohne Ende (Dennis 08.12.2026 14:33): offen, ab dem Start ohne Grenze (OFFEN_MS)
  if (!bd && !bz) return punktErlaubt ? {from, to: from} : {from, to: from + OFFEN_MS, offen: true};
  if (!bz) return {fehler: "Endzeit fehlt"};
  const bisTag = bd ? parseDatum(bd) : tag, bisZeit = parseUhrzeit(bz);
  if (!bisTag) return {fehler: "Tag nicht erkannt: " + bd};
  if (!bisZeit) return {fehler: "Uhrzeit nicht erkannt: " + bz};
  let to = berlinToUtc(bisTag.y, bisTag.mo, bisTag.d, bisZeit.h, bisZeit.mi, bisZeit.s, bisZeit.ms);
  if (to < from && !bd) to = berlinToUtc(bisTag.y, bisTag.mo, bisTag.d + 1, bisZeit.h, bisZeit.mi, bisZeit.s, bisZeit.ms);   // über Mitternacht
  if (to < from) return {fehler: "Ende liegt vor dem Anfang"};
  return {from, to};
}
/** Abschickzeiträume aus Feldzeilen; ganz leere Zeilen zählen nicht. */
/** art "oa" oder "fake" (Häkchen je Abschickzeitraum, Dennis 19.11.2026 00:32): nur Zeilen ohne Häkchen-Aus für diese Art. */
function fensterAusZeilen(zeilen, art) {
  const out = [], fehler = [];
  (zeilen || []).forEach((z, i) => {
    const r = zeitraumAusFeldern(z, false);
    if (r.fehler) fehler.push("Zeitraum " + (i + 1) + ": " + r.fehler);
    else if (!r.leer && (!art || z[art] !== false)) out.push([r.from, r.to]);
  });
  return {fenster: ivNorm(out), fehler};
}
const nachtCache = new Map();
function istNacht(world, ms) {
  if (!world.night || !world.night.active) return false;
  // Berlin weicht in ganzen Stunden von UTC ab, innerhalb einer UTC-Stunde ändert sich nichts
  const key = Math.floor(ms / 3600000) + ":" + world.night.start_hour + ":" + world.night.end_hour;
  let r = nachtCache.get(key);
  if (r == null) {
    const h = berlinParts(ms).h, s = world.night.start_hour, e = world.night.end_hour;
    r = s > e ? (h >= s || h < e) : (h >= s && h < e);
    if (nachtCache.size > 5000) nachtCache.clear();
    nachtCache.set(key, r);
  }
  return r;
}
/** Abstand in ms zwischen einem Zeitpunkt oder Intervall und einer Intervallliste (0: berührt; leere Liste: 0). */
function ivAbstand(liste, iv) {
  if (!liste || !liste.length) return 0;
  const [a, b] = Array.isArray(iv) ? iv : [iv, iv];
  let best = Infinity;
  for (const [l, u] of liste) {
    if (a <= u && b >= l) return 0;
    best = Math.min(best, b < l ? l - b : a - u);
  }
  return best;
}

/* ---------- Intervalle in ms, geschlossen und sortiert ---------- */
function ivNorm(list) {
  const a = list.filter(x => x && x[0] <= x[1]).map(x => [x[0], x[1]]).sort((p, q) => p[0] - q[0]);
  const out = [];
  a.forEach(x => {
    const l = out[out.length - 1];
    if (l && x[0] <= l[1] + 1) l[1] = Math.max(l[1], x[1]); else out.push(x);
  });
  return out;
}
function ivIntersect(a, b) {
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i][0], b[j][0]), hi = Math.min(a[i][1], b[j][1]);
    if (lo <= hi) out.push([lo, hi]);
    if (a[i][1] < b[j][1]) i++; else j++;
  }
  return out;
}
const ivShift = (a, d) => a.map(x => [x[0] + d, x[1] + d]);
function ivHas(a, t) {
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (t < a[m][0]) hi = m - 1; else if (t > a[m][1]) lo = m + 1; else return true;
  }
  return false;
}

/* ---------- Truppenübersicht ---------- */
const KOORD = /\((\d{1,3})\|(\d{1,3})\)\s*K(\d{1,2})/;
const NUM = /^(\d{1,3}(?:\.\d{3})+|\d+)$/;
const ANDERE_ZEILEN = ["im", "auswärts", "unterwegs", "insgesamt", "verteidigung", "unterstützungen"];

/** Zahlen und Bezeichnung hinter der Koordinate einer Dorfzeile. */
function zeilenZahlen(rest) {
  const tok = rest.split(/\s+/).filter(Boolean);
  let label = "";
  const nums = [];
  tok.forEach(t => {
    if (NUM.test(t)) nums.push(+t.replace(/\./g, ""));
    else if (!nums.length && !label) label = t.toLowerCase();
  });
  return {label, nums};
}

/**
 * Liest die Truppenübersicht (Übersichten, Truppen, Ansicht „Alle“ oder „Eigene“).
 * Gelesen wird die Zeile „eigene“, also was jetzt im Dorf steht; Unterstützungen zählen nicht.
 * Dazu die Stammes-Truppenübersicht eines Spielers (Stamm, Mitglieder, Truppen; Dennis 12.11.2026): eine Zeile je Dorf
 * mit den Punkten, danach die Einheiten in der Reihenfolge der Welt ohne Miliz, dahinter weitere Spalten, die nicht
 * gelesen werden. Sie zählt auch Truppen, die gerade nicht im Dorf sind.
 * @returns {{villages, errors, warnings, header, stamm}}
 */
function parseOverview(text, columns, punkteVon) {
  columns = columns || OVERVIEW_COLUMNS;
  const lines = String(text || "").split(/\r?\n/);
  const villages = [], errors = [], warnings = [], seen = new Set();
  let header = null, erwartet = null, offen = null, zuviel = null, stammZeilen = 0;
  const stammKopf = lines.some(l => /^\s*Dorf\s+Punkte\b/.test(l) || /Truppenübersicht zeigt die Anzahl der Truppen jedes Dorfes/.test(l));
  const einheiten = columns.filter(c => UNITS.includes(c));
  // Zeile der Stammes-Truppenübersicht ohne Kopfzeile (Dennis 14.11.2026 00:30: eine einzelne Zeile kopiert, die Dorfpunkte
  // wurden als Speere gelesen und alles rückte eine Spalte weiter, 2 SKav als Rammen): ohne Bezeichnung wie „eigene“, mit
  // Punkten und mindestens zwei Zahlen mehr als Spalten. Mit Weltdaten (punkteVon) muss die erste Zahl zu den Dorfpunkten passen.
  const stammZeile = (v, alle, label) => {
    if (stammKopf) return true;
    if (label || alle.length < columns.length + 2 || alle.length - 1 < einheiten.length) return false;
    const p = punkteVon ? punkteVon(v.x, v.y) : null;
    return p == null || p <= 0 || Math.abs(alle[0] - p) <= Math.max(300, 0.25 * p);
  };
  const fertig = (v, alle, nr, label) => {
    const stamm = stammZeile(v, alle, label);
    if (stamm && !stammKopf) stammZeilen++;
    const cols = stamm ? einheiten : columns, nums = stamm ? alle.slice(1) : alle;      // Stamm: erste Zahl sind die Punkte
    if (nums.length < cols.length) {
      errors.push("Zeile " + nr + ": " + nums.length + " Zahlen" + (stamm ? " nach den Punkten" : "") + ", erwartet " + cols.length + " (" + v.name + ")");
      return;
    }
    if (!stamm && nums.length > cols.length + 1 && zuviel == null) zuviel = nr;
    const units = emptyUnits(), extra = {};
    cols.forEach((c, i) => { if (c in units) units[c] = nums[i]; else extra[c] = nums[i]; });
    const key = v.x * 1000 + v.y;
    if (seen.has(key)) { warnings.push("Zeile " + nr + ": Dorf " + v.x + "|" + v.y + " doppelt, nur das erste zählt"); return; }
    seen.add(key);
    villages.push({name: v.name, x: v.x, y: v.y, k: v.k, line: v.line, units});
  };
  lines.forEach((line, i) => {
    const nr = i + 1;
    if (!header) {
      const h = line.match(/\((\d+)\.\|([\d.]+) P\)/);
      if (h) header = {rank: +h[1], points: +h[2].replace(/\./g, "")};
    }
    const d = line.match(/^\s*Dorf \((\d+)\)/);
    if (d) erwartet = +d[1];
    const m = line.match(KOORD);
    if (m) {
      const v = {name: line.slice(0, m.index).trim(), x: +m[1], y: +m[2], k: +m[3], line: nr};
      const z = zeilenZahlen(line.slice(m.index + m[0].length));
      offen = null;
      if (z.label && ANDERE_ZEILEN.includes(z.label)) {
        errors.push("Zeile " + nr + ": Ansicht „" + z.label + "“ wird nicht gelesen, bitte „Alle“ oder „Eigene“ (" + v.name + ")");
        return;
      }
      if (z.nums.length) fertig(v, z.nums, nr, z.label);
      else offen = v;                       // Zahlen folgen in der Zeile „eigene“, sonst Kopfzeile des aktiven Dorfs
      return;
    }
    if (offen) {
      const z = zeilenZahlen(line);
      if (z.label === "eigene") fertig(offen, z.nums, nr, z.label);
      offen = null;
    }
  });
  if (erwartet != null && erwartet !== villages.length && villages.length) {
    warnings.push("Übersicht nennt " + erwartet + " Dörfer, gelesen " + villages.length +
                  (erwartet > villages.length ? " (weitere Seiten? „Dörfer pro Seite“ hochstellen)" : ""));
  }
  const stamm = stammKopf || stammZeilen > 0;
  if (stammZeilen) warnings.push((stammZeilen === 1 ? "1 Zeile" : stammZeilen + " Zeilen") + " ohne Kopfzeile als Stammes-Truppenübersicht gelesen: erste Zahl sind die Dorfpunkte, dann die Einheiten");
  if (stamm && villages.length) warnings.push("Stammes-Truppenübersicht: zählt auch Truppen, die gerade unterwegs sind oder in anderen Dörfern stehen");
  if (zuviel != null) warnings.push("Zeile " + zuviel + ": mehr Zahlen als Einheiten. Stammes-Truppenübersicht? Dann bitte mit der Kopfzeile „Dorf Punkte“ einfügen");
  if (!villages.length && !errors.length) errors.push("Keine Dörfer erkannt. Erwartet wird die Truppenübersicht (Ansicht „Alle“ oder „Eigene“) oder die Stammes-Truppenübersicht eines Spielers.");
  return {villages, errors, warnings, header, stamm};
}

/* ---------- Dörfer einordnen ---------- */
/** Off-Größe in BH; Schwere Kavallerie zählt nur in Dörfern mit überwiegend Off-Einheiten. */
function offInfo(units, pop) {
  pop = pop || POP;
  const offInf = units.axe * pop.axe + units.light * pop.light + units.marcher * pop.marcher;
  const defInf = units.spear * pop.spear + units.sword * pop.sword + units.archer * pop.archer;
  const heavyAsOff = offInf > defInf;
  const offPop = offInf + units.ram * pop.ram + units.catapult * pop.catapult + (heavyAsOff ? units.heavy * pop.heavy : 0);
  return {offPop, heavyAsOff};
}

/**
 * Einordnung eines Dorfes: Off, knapp (Vorauswahl über den Zuwachs bis zum ersten Abschickzeitraum), Fakelimit.
 * @param {number} tage Tage bis zum Beginn des ersten Abschickzeitraums
 */
function classify(v, world, cfg, tage) {
  cfg = Object.assign({}, CFG_DEFAULT, cfg);
  const {offPop, heavyAsOff} = offInfo(v.units, world.pop);
  const rams = v.units.ram;
  const isOff = offPop >= cfg.off_min_pop && rams >= cfg.off_min_rams;
  const t = Math.max(0, tage || 0);
  const projPop = offPop + cfg.growth_pop_per_day * t, projRams = rams + cfg.growth_rams_per_day * t;
  const knapp = !isOff && offPop > 0 && projPop >= cfg.off_min_pop && projRams >= cfg.off_min_rams;
  const fakeMin = v.pts > 0 ? Math.ceil(v.pts * world.fake_limit / 100) + cfg.fake_extra_pop : null;
  return {offPop, heavyAsOff, isOff, knapp, projPop, projRams,
          fehltBH: Math.max(0, cfg.off_min_pop - offPop), fehltRammen: Math.max(0, cfg.off_min_rams - rams),
          fakeMin, nobles: v.units.snob};
}

/** Truppen, mit denen ein Off-Dorf aus der Liste geplant wird: eine volle Off über dem Off-Richtwert, ein Späher. */
function vorlageEinheiten(cfg, world) {
  cfg = Object.assign({}, CFG_DEFAULT, cfg);
  const pop = (world && world.pop) || POP, u = emptyUnits();
  u.ram = Math.max(250, cfg.off_min_rams); u.light = 2500; u.spy = 1;
  u.axe = Math.max(5000, Math.ceil(cfg.off_min_pop - u.light * pop.light - u.ram * pop.ram));
  return u;
}
/** Truppen eines Befehls für den Export: Zahlen, bei einer Standard-Off aus der Dorfliste die Texte der Vorlage. */
const exportEinheit = (it, u) => it.v && it.v.vorlage && it.kind !== "fake" && it.kind !== "ag" ? (VORLAGE_EXPORT[u] || "0") : String(Math.max(0, Math.round(it.units[u] || 0)));
/* DS-Ultimate prüft beim JSON-Import jede Einheit als ganze Zahl (Quelltext ds-ultimatev2, itemVerificationArray seit 2023):
   ein Text wie „all“ lässt den ganzen Import scheitern. Text geht nur über den Workbench-Import (Einheiten als Base64, ohne
   Prüfung). Im JSON steht deshalb 0, „all“ nur in den Workbench-Zeilen (Befund 14.11.2026 02:50). */
const nurZahl = w => /^\d+$/.test(String(w)) ? String(w) : "0";

/* ---------- Kostenfluss (Zuteilung) ---------- */
function heapPush(h, x) {
  h.push(x);
  let i = h.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
}
function heapPop(h) {
  const top = h[0], last = h.pop();
  if (h.length) {
    h[0] = last;
    for (let i = 0; ;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]]; i = m;
    }
  }
  return top;
}
class Fluss {
  constructor(n) { this.n = n; this.g = Array.from({length: n}, () => []); }
  add(u, v, cap, cost) {
    const a = {to: v, cap, cost, flow: 0, rev: null}, b = {to: u, cap: 0, cost: -cost, flow: 0, rev: a};
    a.rev = b;
    this.g[u].push(a); this.g[v].push(b);
    return a;
  }
  /** Größter Fluss mit kleinsten Kosten (Dijkstra mit Potentialen, Kosten anfangs nicht negativ). */
  run(s, t) {
    const n = this.n, pot = new Array(n).fill(0);
    let total = 0;
    for (;;) {
      const distv = new Array(n).fill(Infinity), prev = new Array(n).fill(null);
      distv[s] = 0;
      const heap = [[0, s]];
      while (heap.length) {
        const [d, u] = heapPop(heap);
        if (d > distv[u]) continue;
        for (const e of this.g[u]) {
          if (e.cap - e.flow <= 0) continue;
          const nd = d + e.cost + pot[u] - pot[e.to];
          if (nd < distv[e.to] - 1e-9) { distv[e.to] = nd; prev[e.to] = e; heapPush(heap, [nd, e.to]); }
        }
      }
      if (distv[t] === Infinity) break;
      for (let i = 0; i < n; i++) if (distv[i] < Infinity) pot[i] += distv[i];
      let f = Infinity;
      for (let v = t; v !== s; v = prev[v].rev.to) f = Math.min(f, prev[v].cap - prev[v].flow);
      for (let v = t; v !== s; v = prev[v].rev.to) { prev[v].flow += f; prev[v].rev.flow -= f; }
      total += f;
    }
    return total;
  }
}

/* ---------- Truppen zusammenstellen ---------- */
/** Fake (Dennis 10.11.2026): immer mindestens ein Späher; Katapulte vor Rammen. Langsamste Einheit ist ein Katapult, nur
    ohne freies Katapult eine Ramme. Aufgefüllt wird bis zum Fakelimit mit Katapulten und Spähern („kata“: Katapulte zuerst,
    „spaeher“: ein Katapult, Rest Späher); Rammen nur im Notfall danach. rammenMax: höchstens so viele Rammen je Fake,
    Standard 1, je Spieler einstellbar (Dennis 01:17); 0: keine Rammen. null: aus diesem Dorf geht kein Fake. */
function fakeAus(av, need, pop, modus, rammenMax) {
  const rMax = rammenMax == null ? 1 : Math.max(0, rammenMax);
  if (av.spy < 1) return null;
  const f = {catapult: 0, spy: 0, ram: 0};
  if (av.catapult >= 1) f.catapult = 1; else if (av.ram >= 1 && rMax >= 1) f.ram = 1; else return null;
  let rest = need - f.catapult * pop.catapult - f.ram * pop.ram;
  const kata = n => { const c = Math.min(av.catapult - f.catapult, Math.max(0, n)); f.catapult += c; rest -= c * pop.catapult; };
  const spaeher = n => { const k = Math.min(av.spy - f.spy, Math.max(0, n)); f.spy += k; rest -= k * pop.spy; };
  if (modus !== "spaeher" && f.catapult) kata(Math.floor(rest / pop.catapult));
  if (rest > 0) spaeher(Math.ceil(rest / pop.spy));
  if (rest > 0 && f.catapult) kata(Math.ceil(rest / pop.catapult));
  if (rest > 0) { const r = Math.min(av.ram - f.ram, rMax - f.ram, Math.ceil(rest / pop.ram)); if (r > 0) { f.ram += r; rest -= r * pop.ram; } }
  if (rest > 0) return null;
  if (f.spy < 1) f.spy = 1;
  return f;
}

/** Begleitschutz von etwa bh BH aus den verfügbaren Einheiten (Äxte zuerst). */
function begleitschutz(av, bh, pop) {
  const e = {};
  let rest = bh;
  for (const u of ESCORT_ORDER) {
    if (rest <= 0) break;
    const n = Math.min(av[u] || 0, Math.ceil(rest / pop[u]));
    if (n > 0) { e[u] = n; av[u] -= n; rest -= n * pop[u]; }
  }
  return e;
}

/* ---------- Plan ---------- */
/** Ankunftszeiträume (v0.6, Dennis 09.11.2026): input.arrivals [{from, to, oa, fake}, …] oder wie bisher input.arrival.
    Häkchen je Zeitraum (Dennis 19.11.2026 00:06): oa = Offs und AGs dürfen dort ankommen (ohne AG-Ziele die Offs allein),
    fake = Fakes. Ohne Angabe wie bis v1.x: der erste für Offs und AGs, Fakes in allen. nr: Nummer des Zeitraums (ab 1). */
function ankunftsListe(input) {
  const out = [];
  (input.arrivals && input.arrivals.length ? input.arrivals : [input.arrival]).filter(Boolean).forEach((a, i) => {
    const nr = a.nr != null ? a.nr : i + 1, fake = a.fake != null ? !!a.fake : true;
    // „jeden Tag“ (Dennis 22.11.2026 16:02): nur Uhrzeiten, je Tag ein Zeitraum, nur für Fakes
    if (a.taeglich) { taeglichTage(input, a).forEach(x => out.push(Object.assign(x, {nr, oa: false, fake, taeglich: true, vonMs: a.vonMs, bisMs: a.bisMs}))); return; }
    out.push(Object.assign({}, a, {nr, oa: a.oa != null ? !!a.oa : i === 0, fake}));
  });
  return out;
}
/** Ankunft „jeden Tag“ (Dennis 22.11.2026 16:02, Fakepläne: nur die Uhrzeit zählt): Felder ohne Tag → {taeglich, vonMs, bisMs}
    in Millisekunden ab Mitternacht Serverzeit. Ende vor dem Start: über Mitternacht; ohne Ende: Zeitpunkt je Tag. */
function taeglichAusFeldern(f) {
  const w = k => String((f && f[k]) || "").trim(), vz = w("vonZeit"), bz = w("bisZeit");
  if (!vz && !bz) return {leer: true};
  if (!vz) return {fehler: "Startzeit fehlt"};
  const a = parseUhrzeit(vz), b = bz ? parseUhrzeit(bz) : a;
  if (!a) return {fehler: "Uhrzeit nicht erkannt: " + vz};
  if (!b) return {fehler: "Uhrzeit nicht erkannt: " + bz};
  const ms = t => ((t.h * 60 + t.mi) * 60 + t.s) * 1000 + t.ms;
  return {taeglich: true, vonMs: ms(a), bisMs: ms(b)};
}
/** Eine Feldzeile der Ankunft lesen, mit „jeden Tag“. */
function zeitraumAusZeile(z, punktErlaubt) {
  return z && z.taeglich ? taeglichAusFeldern(z) : zeitraumAusFeldern(z, punktErlaubt);
}
/** Zeitraum „jeden Tag“ am Tag k nach dem Serverzeit-Tag von ms. */
function taeglichAm(a, ms, k) {
  const p = berlinParts(ms), hms = x => [Math.floor(x / 3600000), Math.floor(x / 60000) % 60, Math.floor(x / 1000) % 60, x % 1000];
  const from = berlinToUtc(p.y, p.mo, p.d + (k || 0), ...hms(a.vonMs));
  return {from, to: berlinToUtc(p.y, p.mo, p.d + (k || 0) + (a.bisMs < a.vonMs ? 1 : 0), ...hms(a.bisMs))};
}
const TAEGLICH_MAX_TAGE = 21;
/** Tage für „jeden Tag“: ab heute bis zum Ende des letzten Abschickzeitraums plus der längsten Fake-Laufzeit
    (Rammen, weiteste Strecke Dorf → Ziel), höchstens 21 Tage; ohne Abschickzeitraum 7 Tage. Vergangene Tage entfallen. */
function taeglichTage(input, a) {
  const w = input.world || makeWorld(), jetzt = input.now || Date.now();
  const fen = [].concat(input.windowsFake || [], input.windows || [], ...(input.attackers || []).map(x => (x.windowsFake || []).concat(x.windows || [])));
  let ende = fen.length ? Math.max(jetzt, ...fen.map(f => f[1])) : jetzt + 7 * 86400000;
  const ziele = [].concat(input.fakeTargets || [], input.extraFakeTargets || [], input.agTargets || [], input.offTargets || []);
  let maxD = 0;
  (input.attackers || []).forEach(x => (x.villages || []).forEach(v => ziele.forEach(t => { const d = dist(v, t); if (d > maxD) maxD = d; })));
  ende += travelS(w, "ram", maxD) * 1000;
  const out = [];
  for (let k = 0; k < TAEGLICH_MAX_TAGE; k++) {
    const t = taeglichAm(a, jetzt, k);
    if (t.from > ende) break;
    if (t.to >= jetzt) out.push(t);
  }
  return out;
}
/** Tagesteile der Zeiträume mit Häkchen „Offs und AGs“, in Zeitfolge; jeder Teil trägt die Nummer seines Zeitraums. */
function oaTeile(input, world) {
  const w = input.world || world || makeWorld();
  return [].concat(...ankunftsListe(input).filter(a => a.oa).map(a => tagesTeile(w, a).map(x => Object.assign(x, {nr: a.nr}))));
}
/** Ankünfte nie im Nachtbonus (Dennis 10.11.2026): die Tagesteile eines Ankunftszeitraums. „bis 23:00:00“ heißt
    höchstens 22:59:59.999 und gilt nicht als Kürzung. Leere Liste, wenn nichts übrig bleibt (Zeitpunkt oder Zeitraum ganz
    in der Nacht). Ein langer Zeitraum über die Nacht ergibt zwei Teile. Der Nachtbonus wechselt nur zu vollen Stunden. */
function tagesTeile(world, a) {
  if (!a) return [];
  if (!world.night || !world.night.active) return [{from: a.from, to: a.to}];
  const H = 3600000, out = [];
  let s = istNacht(world, a.from) ? null : a.from;
  for (let h = Math.ceil((a.from + 1) / H) * H; h <= a.to; h += H) {
    const n = istNacht(world, h);
    if (s != null && n) { out.push({from: s, to: h - 1}); s = null; }
    else if (s == null && !n) s = h;
  }
  if (s != null) out.push({from: s, to: a.to});
  return out;
}
/** true, wenn der Nachtbonus mehr als die letzte Sekunde vor 23 Uhr abschneidet (Hinweis an Dennis). */
function nachtGekuerzt(a, teile) {
  return teile.length !== 1 || teile[0].from !== a.from || a.to - teile[0].to > 1000;
}

/**
 * Plant Clean-Offs, AG-Trains und Fakes.
 * input = {world, cfg, attackers:[{id, name, points, windows, villages:[{id, name, x, y, pts, units, nobles, useOff}]}],
 *          agTargets:[{id, x, y, owner, name, assignee}], offTargets:[{id, x, y, owner, name, n, assignee}], fakeTargets:[{id, x, y, owner}],
 *          extraFakeTargets:[{id, x, y, owner, ownerPoints, ownerDays}], arrival:{from, to}, windows:[[from, to]], now}
 * Zeiten in Unix-Millisekunden. useOff: Dorf als Off verplanen (Standard: Off nach Richtwert).
 * Mehrere Tagesteile mit Häkchen „Offs und AGs“ (Dennis 19.11.2026, 1c): der Rechner wählt je AG- und Off-Ziel den Teil, in
 * dem es ankommt (zeitraumWahl). input.zielAnk {Ziel-ID: Index in oaTeile} legt das fest, sonst der erste Teil.
 */
/**
 * Später starten je Spieler (Dennis 15.12.2026 23:48/23:49, 1b): attacker.startNachH: er schickt frühestens so viele Stunden
 * nach der ersten Off oder dem ersten AG der übrigen Spieler los. Erst ohne die Grenze planen, dann seine Abschickzeiträume ab
 * diesem Zeitpunkt beschneiden und neu planen, bis die Grenze zu den übrigen passt (höchstens 3 Durchgänge). Die beschnittenen
 * Zeiträume stehen in r.startFenster (für „gesamt bündeln“ und „Zeiten nachjustieren“).
 */
const START_MAX_DURCHGAENGE = 5;
/** kleinster Abstand (ms) zwischen dem Start eines späten Spielers und dem der übrigen, minus seine Stunden */
function startAbstand(r) {
  const sf = r.startFenster; if (!sf) return Infinity;
  const ids = Object.keys(sf).map(Number), kern = i => i.kind === "ag" || i.kind === "clean" || i.kind === "offziel" || i.kind === "rest";
  const andere = Math.min(...r.items.filter(i => kern(i) && !ids.includes(i.att)).map(i => i.sendMs));
  return Math.min(...ids.map(a => Math.min(...r.items.filter(i => kern(i) && i.att === a).map(i => i.sendMs)) - andere - sf[a].h * 3600000));
}
/** Hält der Plan die späteren Starts ein? Erste Off/AG der Späten frühestens h nach der ersten der übrigen (1 min Toleranz). */
function startOk(r, sf) {
  if (!sf || !r || !r.items) return true;
  const ids = Object.keys(sf).map(Number), kern = i => i.kind === "ag" || i.kind === "clean" || i.kind === "offziel" || i.kind === "rest";
  const andere = Math.min(...r.items.filter(i => kern(i) && !ids.includes(i.att)).map(i => i.sendMs));
  if (!(andere < Infinity)) return true;
  return ids.every(a => { const s0 = Math.min(...r.items.filter(i => kern(i) && i.att === a).map(i => i.sendMs)); return !(s0 < Infinity) || s0 >= andere + sf[a].h * 3600000 - 60000; });
}
function mitStartFenster(input, sf) {
  if (!sf) return input;
  return Object.assign({}, input, {attackers: input.attackers.map(a => sf[a.id] ? Object.assign({}, a, {windows: sf[a.id].w, windowsFake: sf[a.id].wf}) : a)});
}
function plan(input) {
  const spaet = (input.attackers || []).filter(a => +a.startNachH > 0);
  if (!spaet.length || input.attackers.length < 2) return planBasis(input);
  const spaetIds = new Set(spaet.map(a => a.id));
  const ersteAndere = r => Math.min(...r.items.filter(i => !spaetIds.has(i.att) && (i.kind === "ag" || i.kind === "clean" || i.kind === "offziel" || i.kind === "rest")).map(i => i.sendMs));
  const schnitt = (roh, ab) => { const w = ivIntersect(ivNorm(roh || []), [[ab, 8.64e15]]); return w.length ? w : [[ab, ab + 60000]]; };
  // je Durchgang die Grenze aus dem Start der übrigen im vorigen Plan; die übrigen können dadurch später beginnen, also
  // mehrere Durchgänge und am Ende der beste Plan, der den Abstand einhält (sonst der mit dem größten Abstand, mit Hinweis)
  let r = planBasis(input), sf = null;
  const passend = [], alle = [];
  for (let d = 0; d < START_MAX_DURCHGAENGE && r && r.items; d++) {
    const T = ersteAndere(r);
    if (!(T < Infinity)) break;
    sf = {};
    spaet.forEach(a => {
      const ab = T + +a.startNachH * 3600000;
      const roh = a.windows && a.windows.length ? a.windows : input.windows;
      const rohF = a.windowsFake && a.windowsFake.length ? a.windowsFake : input.windowsFake != null ? input.windowsFake : roh;
      sf[a.id] = {ab, h: +a.startNachH, w: schnitt(roh, ab), wf: schnitt(rohF, ab)};
    });
    r = planBasis(mitStartFenster(input, sf));
    if (!r || !r.items) break;
    r.startFenster = sf;
    (startOk(r, sf) ? passend : alle).push(r);
    if (startOk(r, sf) && Math.abs(ersteAndere(r) - T) < 60000) break;
  }
  const rf = (input.cfg && input.cfg.zeit_rangfolge) || "standard";
  const bester = l => l.reduce((b, x) => (!b || besser(wahlWert(x), wahlWert(b), rf) ? x : b), null);
  if (passend.length) r = bester(passend);
  else if (alle.length) {
    r = alle.reduce((b, x) => (startAbstand(x) > startAbstand(b) ? x : b), alle[0]);
    r.warnings.push({art: "startNach", text: "Der spätere Start passt nicht ganz: wenn dieser Spieler später beginnt, beginnen die übrigen auch später (geteilte Ziele); der Plan hält den größten erreichten Abstand"});
  }
  if (r && r.startFenster) spaet.forEach(a => r.warnings.push({art: "startNach", att: a.id, text: (a.name || "Spieler") + " schickt ab " + fmtZeit(r.startFenster[a.id].ab).slice(0, 16) +
      " los, " + fmtStd(+a.startNachH) + " h nach der ersten Off oder dem ersten AG der übrigen Spieler"}));
  return r;
}
function planBasis(input) {
  if (input.cfg && input.cfg.ohne_fakes) input = ohneFakes(input);
  // Zeiten nachjustieren (Dennis 03.12.2026 18:18, 1c): Zuteilung und Zeitraum je Ziel bleiben, keine Suche
  if (input.fest) return planKern(Object.assign({}, input, {zielAnk: input.fest.zielAnk || input.zielAnk}));
  if (input.zielAnk) return nachbuendeln(input, planKern(input), input.zielAnk);
  const OA = oaTeile(input);
  const ids = (input.agTargets || []).map(t => t.id).concat((input.offTargets || []).map(t => t.id));
  if (OA.length < 2 || !ids.length) return nachbuendeln(input, planKern(input), null);
  const r = zeitraumWahl(input, OA, ids);
  return nachbuendeln(input, r, r && r._zielAnk);
}
/** Zeiten nachjustieren (Dennis 03.12.2026 18:18, 1c): aus einem fertigen Plan die feste Zuteilung für plan({fest}):
    Zeitraum je Ziel, AG-Gruppen und Clean-Offs je Ziel in ihrer Reihenfolge (mit „zusätzlich“), Offs der Off-Ziele, übrige
    Offs und der Blockbeginn je Block (Ankunft minus Abstand im Block). Dorf- und Ziel-IDs, keine Objekte. */
function festAusPlan(r) {
  const fest = {zielAnk: {}, ag: {}, offziel: {}, rest: [], T: {}};
  if (!r || !r.items) return fest;
  const teile = r.oaTeile || [];
  Object.entries(r.ankZiel || {}).forEach(([id, a]) => { const j = teile.findIndex(x => x.from === a.from && x.to === a.to); if (j >= 0) fest.zielAnk[id] = j; });
  const jeZiel = new Map();
  r.items.forEach(it => {
    if (it.kind === "fake" || !it.t) return;
    const key = it.kind === "ag" || it.kind === "clean" ? "ag:" + it.t.id : it.kind === "offziel" ? "offziel:" + it.t.id : "rest:" + it.t.id + ":" + it.v.id;
    if (fest.T[key] == null) fest.T[key] = it.arrivalMs - it.offset;
    if (it.kind === "rest") { fest.rest.push([it.v.id, it.t.id]); return; }
    if (!jeZiel.has(it.t.id)) jeZiel.set(it.t.id, {ag: new Map(), clean: [], offziel: []});
    const z = jeZiel.get(it.t.id);
    if (it.kind === "ag") { const g = z.ag.get(it.aktion); if (g) g.n++; else z.ag.set(it.aktion, {v: it.v.id, n: 1, pala: !!it.v.pala, ank: it.arrivalMs}); }
    else if (it.kind === "clean") z.clean.push(it);
    else z.offziel.push(it);
  });
  const reihe = l => l.slice().sort((a, b) => (a.pos != null && b.pos != null ? a.pos - b.pos : a.arrivalMs - b.arrivalMs));
  jeZiel.forEach((z, id) => {
    if (z.ag.size) fest.ag[id] = {trains: [...z.ag.values()].sort((a, b) => a.ank - b.ank).map(g => ({v: g.v, n: g.n, pala: g.pala && g.n === PALA_AGS})),
      clean: reihe(z.clean).map(it => ({v: it.v.id, zusatz: !!it.zusatz, streng: !!it.streng}))};
    if (z.offziel.length) fest.offziel[id] = reihe(z.offziel).map(it => it.v.id);
  });
  return fest;
}
/** Stark bündeln (Dennis 03.12.2026 15:29, 1b, Standard): weitere Durchgänge. Die großen Sitzungen des Plans werden Anker je
    Spieler, die Ankunft je Ziel bleibt eng (± 1 h) um die bisherige Lage, damit die Zuteilung sieht, welche Befehle in welche
    Sitzung fallen. Ein Durchgang bleibt nur, wenn der Plan nach der Rangfolge besser wird (geadelt, außerhalb, nachts,
    Sitzungen, Dauer); höchstens drei Durchgänge. Nicht bei „laufzeit“, „fest: nur innerhalb“ und in der schnellen Suche. */
const NACH_ENG_MS = 60 * 60000, NACH_ANTEIL = 0.8, TAUSCH_MAX = 3000;
// Zeiten nachjustieren: Suche ± 30 min, jede Minute Verschiebung kostet 2 (eine Sekunde zu knapper Abstand 0,5)
const HALTEN_MS = 30 * 60000, HALTEN_KOSTEN = 2;
function nachbuendeln(input, r, zielAnk) {
  const cfg = Object.assign({}, CFG_DEFAULT, input.cfg), rf = cfg.zeit_rangfolge, R = RANGFOLGE[rf] || RANGFOLGE.standard;
  if (!R.block || cfg.zeitraeume === "streng" || input._schnell || !r || r.fehler || !r.items) return r;
  let best = r, bw = wahlWert(r);
  for (let runde = 0; runde < 3 && bw; runde++) {
    const jeAtt = new Map(), ank = new Map(), gesehen = new Set();
    best.items.forEach(it => {
      if (it.kind === "fake" || !it.t) return;
      const z = ank.get(it.t.id);
      ank.set(it.t.id, z ? [Math.min(z[0], it.arrivalMs), Math.max(z[1], it.arrivalMs)] : [it.arrivalMs, it.arrivalMs]);
      const k = it.att + ":" + it.aktion;
      if (gesehen.has(k)) return;
      gesehen.add(k);
      if (!jeAtt.has(it.att)) jeAtt.set(it.att, []);
      jeAtt.get(it.att).push(it.sendMs);
    });
    if (!jeAtt.size) break;
    // Anker: die größten Sitzungen, bis sie zusammen NACH_ANTEIL der Abschickvorgänge des Spielers halten
    const anker = [];
    jeAtt.forEach((arr, a) => {
      arr.sort((p, q) => p - q);
      const s = sitzungenAus(arr).map(([x, y]) => ({x, y, n: arr.filter(t => t >= x && t <= y).length})).sort((p, q) => q.n - p.n || p.x - q.x);
      const out = [];
      let n = 0;
      for (const x of s) { if (n >= NACH_ANTEIL * arr.length && out.length) break; out.push([x.x, x.y]); n += x.n; }
      anker.push([a, out]);
    });
    const eng = {};
    ank.forEach(([lo, hi], id) => { eng[id] = [lo - NACH_ENG_MS, hi + NACH_ENG_MS]; });
    const r2 = planKern(Object.assign({}, input, {zielAnk: zielAnk || input.zielAnk, _ankEng: eng, _sitzAnker: anker}));
    const w2 = wahlWert(r2);
    if (!w2 || !besser(w2, bw, rf)) break;
    if (best.zeitraumWahl) r2.zeitraumWahl = best.zeitraumWahl;
    best = r2; bw = w2;
    best.nachgebuendelt = runde + 1;
  }
  return best;
}
/**
 * Gesamt bündeln (Dennis 08.12.2026 14:54: „lassen sich die Offs hier wirklich nicht noch stärker bündeln?“): die Zeitplanung
 * verschiebt je Schritt ein Ziel; weniger Sitzungen brauchen oft mehrere Ziele zugleich, dazu andere Clean-Offs oder AG-Trains
 * je Ziel. Diese Suche arbeitet auf einem schnellen Modell (Abschickzeit = Ankunft minus Laufzeit, Clean-Offs bis zur
 * Staffelspanne früher, Sitzungen je Spieler mit höchstens 15 min Pause, außerhalb der Abschickzeiträume teuer, Ankunft je
 * Zielspieler über der Spanne teuer) und ändert Ankunft je AG-Ziel, Ankunft der übrigen Offs, Clean-Offs zwischen Zielen und
 * AG-Trains zwischen Zielen (simuliertes Abkühlen, einige Neustarts, Zeitbudget). Die besten Modelle werden mit der festen
 * Zuteilung („Zeiten nachjustieren“) richtig geplant; übernommen wird nur ein Plan, der nach der Rangfolge besser ist.
 * Läuft einmal auf dem besten Plan aller Zufallswerte (die Seite ruft es nach der Auswahl), nicht in plan().
 */
/** Spätester Fake-Abschick (Dennis 08.12.2026 16:27: „Fakes, die erst mit den AG-Trains zusammen geschickt werden, sind komplett
 *  nutzlos“): vor der Sitzung, in der das erste AG losgeht, mit einer Sitzungspause Abstand, damit kein Fake in diese Sitzung
 *  rutscht. sitz: Map Spieler → Sitzungen [[von, bis]]. */
function fakeGrenzeAus(agS, agAtt, sitz) {
  if (!(agS < Infinity)) return Infinity;
  const l = (sitz && sitz.get && sitz.get(agAtt)) || [], s = l.find(([x, y]) => agS >= x - 1000 && agS <= y + 1000);
  return (s ? Math.min(s[0], agS) : agS) - SITZUNG_PAUSE_MS - FAKE_VOR_AG_MS;
}
const FAKE_NEU_SITZUNG_H = 1.5, FAKE_EIGEN_SITZUNGEN = 2, FAKE_EIGEN_ANTEIL = 0.7;   // eigene Fake-Sitzung: lohnt, wenn sie mindestens 1,5 h früher liegt
const FAKE_VOR_AG_MS = 60000, FAKE_FRUEH_H = 60, FAKE_PUFFER_MS = 0;   // Puffer: die AGs können sich beim endgültigen Planen noch etwas verschieben
   // Fakes mindestens 1 min vor dem ersten AG; je Stunde später 60 weniger wert
const AG_KURZ_LIN = 3, AG_KURZ_QUAD = 7200;   // AG-Laufzeit möglichst kurz: 3 je Sekunde plus Quadrat (2 h Laufzeit: 21.600 + 7.200)
const GESAMT_MS = 2500, GESAMT_SCHRITTE = 25000, GESAMT_STARTS = 6;
function gesamtBuendeln(input, r) {
  const cfg = Object.assign({}, CFG_DEFAULT, input.cfg), rf = cfg.zeit_rangfolge, R = RANGFOLGE[rf] || RANGFOLGE.standard;
  if (!R.block || cfg.zeitraeume === "streng" || input._schnell || input.fest || !r || r.fehler || !r.items) return r;
  if (r.startFenster) input = mitStartFenster(input, r.startFenster);   // später startende Spieler (15.12.2026)
  const world = input.world || makeWorld(), teile = oaTeile(input, world);
  const fest0 = festAusPlan(r), ids = Object.keys(fest0.ag);
  if (!teile.length || !ids.length) return r;
  const t0 = Date.now(), rng = mulberry32(((cfg.seed | 0) || 1) * 7919 + 13);
  const tById = new Map((input.agTargets || []).map(t => [String(t.id), t]));
  const vById = new Map(), wunsch = new Map();
  (input.attackers || []).forEach(a => {
    a.villages.forEach(v => vById.set(v.id, Object.assign({att: a.id}, v)));
    wunsch.set(a.id, ivNorm((a.windows && a.windows.length ? a.windows : input.windows) || []));
  });
  const slowJe = new Map();
  r.items.forEach(it => { if (it.kind !== "fake" && it.v) slowJe.set(it.v.id + ":" + it.kind, it.slow); });
  const lauf = (vid, kind, t) => { const v = vById.get(vid), sl = slowJe.get(vid + ":" + kind) || (kind === "ag" ? "snob" : "ram"); return v ? travelS(world, sl, dist(v, t)) * 1000 : null; };
  const stHi = Math.max(0, +cfg.off_staffel_max || 0) * 60000;
  // AG-Train nur auf ein Ziel in Reichweite und, bei festem Richtwert, mit erlaubter Laufzeit
  const maxAgS = cfg.lauf_ag_art === "fest" && +cfg.max_lauf_ag_h > 0 ? +cfg.max_lauf_ag_h * 3600 : Infinity;
  const agOk = (vid, t) => { const v = vById.get(vid); return !!v && dist(v, t) <= world.snob_max_dist + 1e-9 && travelS(world, "snob", dist(v, t)) <= maxAgS; };
  // feste Abschickzeiten (Off-Ziele) je Spieler; übrige Offs mit eigener Ankunft
  const festSend = [];
  r.items.forEach(it => { if (it.kind === "offziel") festSend.push({att: it.att, s: it.sendMs, k: it.att + ":" + it.aktion}); });
  const fs = [], seen = new Set();
  festSend.forEach(x => { if (!seen.has(x.k)) { seen.add(x.k); fs.push(x); } });
  const restIts = [];
  const restSeen = new Set();
  r.items.forEach(it => { if (it.kind === "rest" && !restSeen.has(it.t.id + ":" + it.v.id)) { restSeen.add(it.t.id + ":" + it.v.id); restIts.push(it); } });
  const ziele = ids.map(id => tById.get(id)).filter(Boolean);
  if (ziele.length !== ids.length) return r;
  const inTeil = T => teile.findIndex(p => T >= p.from && T <= p.to);
  const zufallT = () => { const p = teile[Math.floor(rng() * teile.length)]; return Math.round(p.from + rng() * (p.to - p.from)); };
  const klemm = T => { if (inTeil(T) >= 0) return T; let b = null, bd = Infinity; teile.forEach(p => { const x = Math.min(p.to, Math.max(p.from, T)), d = Math.abs(x - T); if (d < bd) { bd = d; b = x; } }); return b; };
  const spanne = Math.max(0, +cfg.ankunft_spanne_h || 0) * 3600000;
  const aussenK = (a, lo, hi) => { const w = wunsch.get(a); if (!w || !w.length) return 0; return ivIntersect([[lo, hi]], w).length ? 0 : (istNacht(world, hi) ? 3 : 1); };
  // Zustand: T je Ziel, Trains und Clean-Offs je Ziel, T je übrige Off
  const start = {T: ids.map(id => fest0.T["ag:" + id]), tr: ids.map(id => fest0.ag[id].trains.map(g => Object.assign({}, g))),
                 cl: ids.map(id => fest0.ag[id].clean.map(c => Object.assign({}, c))), rT: restIts.map(it => fest0.T["rest:" + it.t.id + ":" + it.v.id])};
  if (start.T.some(T => T == null) || start.rT.some(T => T == null)) return r;
  const kosten = z => {
    const jeAtt = new Map(), add = (a, lo, hi) => { if (!jeAtt.has(a)) jeAtt.set(a, []); jeAtt.get(a).push([lo, hi]); };
    let aus = 0;
    for (let i = 0; i < ids.length; i++) {
      const t = ziele[i], T = z.T[i];
      for (const g of z.tr[i]) { const L = lauf(g.v, "ag", t); if (L == null) return Infinity; const v = vById.get(g.v), s = T - L; add(v.att, s, s); aus += aussenK(v.att, s, s); }
      // Clean-Offs wie die Staffel in planKern: eine in der Train-Sekunde, die anderen so weit vor, dass sie mit ihr losgehen
      // (1 min bis Staffelende); gewählt wird die Train-Off mit der kleinsten Spanne der Abschickzeiten
      const Ls = z.cl[i].map(c => lauf(c.v, "clean", t));
      if (Ls.some(L => L == null)) return Infinity;
      let bestS = null, bestB = Infinity;
      for (let k = 0; k < Ls.length; k++) {
        const ss = Ls.map((L, j) => j === k ? T - L : T - L - (stHi >= 60000 ? Math.min(stHi, Math.max(60000, Ls[k] - L)) : 0));
        const b = Math.max(...ss) - Math.min(...ss);
        if (b < bestB) { bestB = b; bestS = ss; }
      }
      z.cl[i].forEach((c, j) => { const v = vById.get(c.v), x = bestS[j]; add(v.att, x, x); aus += aussenK(v.att, x, x); });
    }
    restIts.forEach((it, j) => { const s = z.rT[j] - it.travelMs; add(it.att, s, s); aus += aussenK(it.att, s, s); });
    fs.forEach(x => add(x.att, x.s, x.s));
    let sitz = 0, dauer = 0;
    jeAtt.forEach(l => {
      l.sort((p, q) => p[1] - q[1]);
      let p = -Infinity, von = 0;
      for (const [lo, hi] of l) {
        const x = Math.max(lo, Math.min(hi, p));
        if (x - p <= SITZUNG_PAUSE_MS && p > -Infinity) { if (x > p) p = x; }
        else { if (p > -Infinity) dauer += p - von; sitz++; p = hi; von = Math.max(lo, hi - 0); }
      }
      if (p > -Infinity) dauer += p - von;
    });
    let sp = 0;
    if (spanne) {
      const jeOwner = new Map();
      ziele.forEach((t, i) => { const m = jeOwner.get(t.owner) || [Infinity, -Infinity]; jeOwner.set(t.owner, [Math.min(m[0], z.T[i]), Math.max(m[1], z.T[i])]); });
      jeOwner.forEach(([a, b]) => { sp += Math.max(0, b - a - spanne) / 3600000; });
    }
    return aus * (R.aus || 5000) + sitz * R.sitzung + sp * R.sitzung + dauer / 60000 * R.minute;
  };
  const kopie = z => ({T: z.T.slice(), tr: z.tr.map(l => l.slice()), cl: z.cl.map(l => l.slice()), rT: z.rT.slice()});
  const schritt = z => {
    const n = kopie(z), u = rng(), i = Math.floor(rng() * ids.length);
    if (u < 0.3) n.T[i] = klemm(n.T[i] + Math.round((rng() * 2 - 1) * 3 * 3600000));
    else if (u < 0.4) n.T[i] = zufallT();
    else if (u < 0.65 && ids.length > 1) {
      const j = (i + 1 + Math.floor(rng() * (ids.length - 1))) % ids.length;
      const a = n.cl[i].filter(c => !c.zusatz), b = n.cl[j].filter(c => !c.zusatz);
      if (a.length && b.length) {
        const x = a[Math.floor(rng() * a.length)], y = b[Math.floor(rng() * b.length)];
        n.cl[i] = n.cl[i].map(c => (c === x ? y : c)); n.cl[j] = n.cl[j].map(c => (c === y ? x : c));
      }
    } else if (u < 0.75 && ids.length > 1 && !cfg.ag_kurz) {   // „AG-Laufzeiten möglichst kurz“: Trains bleiben, wo der Fluss sie hinlegt
      const j = (i + 1 + Math.floor(rng() * (ids.length - 1))) % ids.length;
      if (n.tr[i].every(g => agOk(g.v, ziele[j])) && n.tr[j].every(g => agOk(g.v, ziele[i]))) [n.tr[i], n.tr[j]] = [n.tr[j], n.tr[i]];
    } else if (u < 0.85 && n.T.length > 1) {
      // zwei Ziele zugleich um denselben Betrag
      const d = Math.round((rng() * 2 - 1) * 2 * 3600000), j = (i + 1) % ids.length;
      n.T[i] = klemm(n.T[i] + d); n.T[j] = klemm(n.T[j] + d);
    } else if (n.rT.length) { const k = Math.floor(rng() * n.rT.length); n.rT[k] = rng() < 0.5 ? zufallT() : klemm(n.rT[k] + Math.round((rng() * 2 - 1) * 3 * 3600000)); }
    return n;
  };
  const k0 = kosten(start);
  const kand = [];
  for (let st = 0; st < GESAMT_STARTS && Date.now() - t0 < GESAMT_MS * 0.6; st++) {
    let z = kopie(start);
    if (st > 0) { z.T = z.T.map(() => zufallT()); z.rT = z.rT.map(() => zufallT()); }
    let c = kosten(z), temp = Math.max(R.sitzung, 1);
    for (let k = 0; k < GESAMT_SCHRITTE; k++) {
      const n = schritt(z), cn = kosten(n);
      if (cn <= c || rng() < Math.exp((c - cn) / temp)) { z = n; c = cn; }
      temp = Math.max(1, temp * 0.9997);
    }
    if (c < k0 - R.sitzung / 2) kand.push({z, c});
  }
  if (!kand.length) return r;
  kand.sort((a, b) => a.c - b.c);
  let best = r, bw = wahlWert(r);
  const verstoesse0 = pruefePlan(r, input).length;
  const gesehenK = new Set();
  for (const {z} of kand) {
    if (Date.now() - t0 > GESAMT_MS) break;
    const key = JSON.stringify([z.T.map(x => Math.round(x / 60000)), z.cl.map(l => l.map(c => c.v).sort()), z.tr.map(l => l.map(g => g.v))]);
    if (gesehenK.has(key)) continue;
    gesehenK.add(key);
    const fest = {zielAnk: Object.assign({}, fest0.zielAnk), ag: {}, offziel: fest0.offziel, rest: fest0.rest, T: Object.assign({}, fest0.T)};
    ids.forEach((id, i) => {
      fest.ag[id] = {trains: z.tr[i], clean: z.cl[i]};
      fest.T["ag:" + id] = z.T[i];
      const j = inTeil(z.T[i]); if (j >= 0) fest.zielAnk[id] = j;
    });
    restIts.forEach((it, j) => { fest.T["rest:" + it.t.id + ":" + it.v.id] = z.rT[j]; });
    const r2 = planKern(Object.assign({}, input, {fest, zielAnk: fest.zielAnk}));
    const w2 = wahlWert(r2);
    if (w2 && besser(w2, bw, rf) && pruefePlan(r2, input).length <= verstoesse0 && startOk(r2, r.startFenster)) { best = r2; bw = w2; best.gesamtGebuendelt = true; }
  }
  if (best !== r) {
    if (r.zeitraumWahl) best.zeitraumWahl = r.zeitraumWahl; if (r.nachgebuendelt) best.nachgebuendelt = r.nachgebuendelt;
    if (r.startFenster) { best.startFenster = r.startFenster; r.warnings.filter(w => w.art === "startNach").forEach(w => best.warnings.push(w)); }
  }
  return best;
}
/** „Ohne Fakes planen“ (Dennis 02.12.2026): keine Fakeziele, keine Fakes je Dorf oder Ziel, kein Angreifer mit Fakes. */
function ohneFakes(input) {
  return Object.assign({}, input, {fakeTargets: [], extraFakeTargets: [],
    cfg: Object.assign({}, input.cfg, {fakes_per_village: 0, extra_fakes: false}),
    attackers: (input.attackers || []).map(a => Object.assign({}, a, {rollen: Object.assign({}, a.rollen, {fake: false})}))});
}
/** Wert eines Plans für die Zeitraumwahl: bewertung, Off-Ziele zählen anteilig wie geadelte Ziele. */
function wahlWert(r) {
  if (!r || r.fehler) return null;
  const oz = (r.offZiele || []).reduce((n, z) => n + (z.soll ? Math.min(z.ist, z.soll) / z.soll : 0), 0);
  // fehlende Clean-Offs geadelter Ziele (Dennis 03.12.2026 12:20: Ziele im frühen Zeitraum bekamen nur 1, im späten 30): je
  // 0,01, also nach der Zahl geadelter Ziele und vor außerhalb, nachts, Sitzungen
  const fehlt = (r.ziele || []).reduce((n, z) => n + (z.geadelt ? z.offFehlt || 0 : 0), 0);
  return Object.assign({}, r.bewertung, {geadelt: r.bewertung.geadelt + oz - Math.min(0.99, fehlt * 0.01)});
}
/** Wert eines Ziels in einem Plan (gleiche Rangfolge wie besser). */
function zielWert(r, id) {
  if (!r || r.fehler) return null;
  const z = r.ziele.find(x => x.id === id), oz = (r.offZiele || []).find(x => x.id === id);
  const its = r.items.filter(it => it.kind !== "fake" && it.t && it.t.id === id), vorg = new Map();
  its.forEach(it => { const k = it.att + ":" + it.aktion; if (!vorg.has(k)) vorg.set(k, it); });
  const v = [...vorg.values()];
  return {geadelt: z ? (z.geadelt ? 1 - Math.min(0.99, (z.offFehlt || 0) * 0.01) : 0) : oz && oz.soll ? Math.min(oz.ist, oz.soll) / oz.soll : 0,
          aussen: v.filter(it => it.ausserhalb).length, nachtAussen: v.filter(it => it.ausserhalb && it.nachtSenden).length, sitzungen: 0, dauerMin: 0, buendel: 0};
}
/** Zeitraum je Ziel suchen (Dennis 19.11.2026, 1c): erst je Teil alle Ziele dort, dann je Ziel der Teil, in dem es am besten
    abschneidet, dann einzelne Ziele umsetzen, solange der ganze Plan besser wird (bewertung: geadelt, außerhalb, nachts,
    Sitzungen). Bewertet wird ohne Fakes mit schneller Zeitsuche; Zeitbudget input._suchMs (Standard 8 s). */
function zeitraumWahl(input, OA, ids) {
  const t0 = Date.now(), budget = input._suchMs != null ? input._suchMs : 8000, rf = (input.cfg || {}).zeit_rangfolge;
  const schnell = Object.assign({}, input, {cfg: Object.assign({}, input.cfg, {fakes_per_village: 0, extra_fakes: false}),
    fakeTargets: [], extraFakeTargets: [], _schnell: true});
  const alle = j => Object.fromEntries(ids.map(id => [id, j]));
  let laeufe = 0;
  const lauf = z => { laeufe++; return planKern(Object.assign({}, schnell, {zielAnk: z})); };
  const besserW = (a, b) => a && (!b || besser(a, b, rf));
  const proTeil = OA.map((a, j) => lauf(alle(j)));
  let zuord = {};
  ids.forEach(id => {
    let bj = 0, bw = null;
    proTeil.forEach((r, j) => { const w = zielWert(r, id); if (w && (bw == null || besser(w, bw, rf))) { bw = w; bj = j; } });
    zuord[id] = bj;
  });
  let bestW = wahlWert(lauf(zuord));
  proTeil.forEach((r, j) => { const w = wahlWert(r); if (besserW(w, bestW)) { bestW = w; zuord = alle(j); } });
  let abbruch = false;
  for (let runde = 0, besserGefunden = true; besserGefunden && runde < 3 && !abbruch; runde++) {
    besserGefunden = false;
    for (const id of ids) {
      for (let j = 0; j < OA.length; j++) {
        if (j === zuord[id]) continue;
        if (Date.now() - t0 > budget) { abbruch = true; break; }
        const z = Object.assign({}, zuord, {[id]: j}), w = wahlWert(lauf(z));
        if (besserW(w, bestW)) { bestW = w; zuord = z; besserGefunden = true; }
      }
      if (abbruch) break;
    }
  }
  const res = planKern(Object.assign({}, input, {zielAnk: zuord}));
  res._zielAnk = zuord;
  if (!res.fehler) {
    res.zeitraumWahl = {laeufe, ms: Date.now() - t0, abbruch};
    if (abbruch) res.warnings.push({art: "zeitraumwahl", text: "Zeitraum je Ziel: Suche nach " + Math.round(budget / 1000) + " s beendet, der Plan ist gut, aber vielleicht nicht der beste"});
  }
  return res;
}
/** Reine Fakepläne (Dennis 29.12.2026 13:25: „relativ gedankenlos die Fakes einfach rausballern, ohne sich Sorgen machen zu müssen,
    in den Nachtbonus zu schicken“): kurze Abschicksitzungen, in denen die Reihenfolge egal ist. In eine Sitzung kommen nur Fakes,
    die vom ersten bis zum letzten Abschick der Sitzung losgehen dürfen und trotzdem im Ankunftszeitraum landen, mit Abstand zum
    Nachtbonus (fake_nacht_puffer_min, höchstens ein Viertel des Zeitraums). Abstand zweier Fakes: fakeTaktMs; zwischen zwei
    Sitzungen eines Spielers liegen mindestens FS_PAUSE_MS. Gewählt wird immer die Sitzung (Spieler, Beginn, Länge), in der die
    meisten noch fehlenden Fakes losgehen können; längere nur, wenn sie genug mehr bringen; Spieler im Verhältnis zu ihren
    Dörfern; nachts erst, wenn es tagsüber nicht reicht. Abschickzeiträume sind fest.
    Fakewellen (fakes_je_tag, Dennis 12:38: „jeden Tag z. B. 2 bis 3 Angriffe auf ein Dorf“, Verteilung über die Tage geht vor
    Bündeln): alle Fakezahlen gelten je Ankunftstag; eine Sitzung kann mehrere Tage bedienen (nahe Ziele morgen, ferne übermorgen).
    Ohne Fakewellen gelten sie für den ganzen Plan. Truppen zählen über alle Tage zusammen (Fakes gelten als verloren). */
const FS_PAUSE_MS = 30 * 60000, FS_NEU = 20, FS_LAENGEN = [5, 10, 20, 30, 45, 60], FS_SCHRITT_MS = 10 * 60000, FS_STARTS = 300, FS_BREITE_MS = 20 * 60000, TAUSCH_MS = 5000;
/** Tageszeit ohne Nachtbonus rund um einen Ankunftsteil: [Ende der Nacht davor, Beginn der Nacht danach]. */
function nachtfrei(world, von, bis) {
  const H = 3600000;
  if (!world.night || !world.night.active) return [-8.64e15, 8.64e15];
  let a = Math.floor(von / H) * H, b = Math.ceil((bis + 1) / H) * H;
  for (let i = 0; i < 24 && !istNacht(world, a - 1); i++) a -= H;
  for (let i = 0; i < 24 && !istNacht(world, b); i++) b += H;
  return [a, b];
}
/** Ankunftsteil mit Abstand zum Nachtbonus: [von, bis]. */
function mitNachtPuffer(world, cfg, von, bis) {
  const [n0, n1] = nachtfrei(world, von, bis), m = Math.min(Math.max(0, +cfg.fake_nacht_puffer_min || 0) * 60000, (bis - von) / 4);
  return [Math.max(von, n0 + m), Math.min(bis, n1 - m)];
}
/** Abstand zweier Fakes beim Losschicken in reinen Fakeplänen. */
const fakeTaktMs = cfg => Math.max(1000, Math.round((+cfg.fake_takt_s > 0 ? +cfg.fake_takt_s : +cfg.min_send_gap_s || 0) * 1000));
function fakeWellen(o) {
  const {att, quellen, ziele, ANK, cfg, world, pop, rng, ab, jeTag: jeTagAn} = o;           // ziele: [{t, ex}]
  const herkunft = cfg.fake_modus === "herkunft", maxQ = Math.max(1, Math.round(cfg.fakes_max_je_dorf || 4));
  const tagVon = ms => fmtZeit(ms).slice(0, 10), tage = [];
  ANK.slice().sort((a, b) => a.from - b.from).forEach(a => {
    const k = jeTagAn ? tagVon(a.from) : "alle", d = tage.find(x => x.k === k), t = mitNachtPuffer(world, cfg, a.from, a.to);
    if (d) d.teile.push(t); else tage.push({k, teile: [t]});
  });
  const D = tage.length, Z = ziele.length, DZ = D * Z;
  const spieler = [...att.values()].map(a => ({a, q: quellen.filter(v => v.att === a.id)})).filter(x => x.q.length);
  const topfVon = a => a.fakeModus === "ziel" ? "s" + a.id : "alle";
  // Obergrenze je eigenem Dorf (Fakewellen: und Tag)
  const kappe = a => a.fakeModus === "dorf" ? Math.min(a.fakeN, maxQ) : herkunft && a.fakeModus !== "ziel" ? Math.min(cfg.fakes_per_village, maxQ) : maxQ;
  // Bedarf je Topf, Tag und Ziel
  const haupt = Math.max(1, ziele.filter(z => !z.ex).length);
  const jeTagAlle = spieler.filter(x => x.a.fakeModus !== "ziel").reduce((n, x) => n + x.q.length * kappe(x.a), 0);
  const soll = new Map();
  spieler.forEach(({a}) => {
    const k = topfVon(a);
    if (soll.has(k)) return;
    const arr = new Int32Array(DZ);
    for (let d = 0; d < D; d++) ziele.forEach(({t, ex}, i) => {
      arr[d * Z + i] = k !== "alle" ? (ex ? Math.min(a.fakeN, cfg.extra_fakes_per_village) : a.fakeN)
        : ex ? cfg.extra_fakes_per_village : herkunft ? Math.ceil(jeTagAlle / haupt) : t.n != null ? t.n : cfg.fakes_per_village;
    });
    soll.set(k, arr);
  });
  const rem = new Map([...soll].map(([k, arr]) => [k, Int32Array.from(arr)])), hat = new Int32Array(DZ);
  const gapMs = fakeTaktMs(cfg);
  const gesamt = [...soll.values()].reduce((n, arr) => n + arr.reduce((x, y) => x + y, 0), 0);
  const letzte = Math.max(...tage.map(t => t.teile[t.teile.length - 1][1])), breit = Math.max(...tage.map(t => Math.max(...t.teile.map(x => x[1] - x[0]))));
  const fakes = [], benutzt = new Set(), paare = new Map(), jeTag = new Map();
  const tagZahl = (v, d) => jeTag.get(v.id + ":" + d) || 0;
  const naechster = (v, a) => fakeAus(v.fakeAv, v.fakeMin, pop, "kata", a.rammenMax) || fakeAus(v.fakeAv, v.fakeMin, pop, "spaeher", a.rammenMax);
  quellen.forEach(v => { if (v.fakeFaehig) v.wellenF = naechster(v, att.get(v.att)); });
  const wahlZahl = new Float64Array(DZ);                     // je Tag und Ziel: Dörfer, die es in ihren Abschickzeiträumen erreichen
  spieler.forEach(x => {
    const {a, q} = x;
    x.topf = topfVon(a); x.n = 0; x.sitz = []; x.kappe = kappe(a);
    x.tr = q.map(v => ziele.map(({t}) => travelS(world, "ram", dist(v, t)) * 1000));
    x.darf = ziele.map(({t, ex}) => !ex || t.manuell || moral(world.moral, a.points, t.ownerPoints || 0, t.ownerDays) >= cfg.moral_threshold);
    x.w = ivIntersect(a.wunschF.length ? a.wunschF : a.fensterF, [[0, letzte]]);
    x.vi = new Map(q.map((v, vi) => [v.id, vi]));
    const faehig = q.map((v, vi) => vi).filter(vi => q[vi].fakeFaehig);
    x.reihe = ziele.map((z, i) => x.darf[i] ? faehig.slice().sort((p, r) => x.tr[p][i] - x.tr[r][i]) : []);      // je Ziel nach Laufzeit
    x.kurz = Infinity; x.lang = 0;
    x.reihe.forEach((l, i) => { if (l.length) { x.kurz = Math.min(x.kurz, x.tr[l[0]][i]); x.lang = Math.max(x.lang, x.tr[l[l.length - 1]][i]); } });
    x.liste = new Array(DZ);
    x.reihe.forEach((l, i) => { for (let d = 0; d < D; d++) l.forEach(vi => {
      const tr = x.tr[vi][i];
      if (tage[d].teile.some(([f0, f1]) => x.w.some(([p, r]) => p <= f1 - tr && r >= f0 - tr))) wahlZahl[d * Z + i]++;
    }); });
  });
  // Laufzeiten der Dörfer, die an einem Tag noch einen Fake auf ein Ziel schicken können (sortiert, zum Zählen)
  const listeNeu = (x, d, kap) => { for (let i = 0; i < Z; i++) {
    const j = d * Z + i;
    x.liste[j] = Float64Array.from(x.reihe[i].filter(vi => { const v = x.q[vi]; return v.wellenF && tagZahl(v, d) < kap && !benutzt.has(v.id + ":" + j); }).map(vi => x.tr[vi][i]));
  } };
  const abBis = (arr, x) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; };
  /** Wie viele der fehlenden Fakes (r) könnten in einer Sitzung von S bis E losgehen, Reihenfolge egal? Höchstens max. */
  const moeglich = (x, S, E, r, max) => {
    let n = 0;
    for (let d = 0; d < D; d++) for (const [f0, f1] of tage[d].teile) {
      const lo = f0 - S, hi = f1 - E;                        // erlaubte Laufzeiten
      if (hi < lo || hi < x.kurz || lo > x.lang) continue;
      for (let j = d * Z; j < (d + 1) * Z; j++) if (r[j] > 0) {
        const l = x.liste[j], c = abBis(l, hi + 1) - abBis(l, lo);
        if (c > 0) { n += Math.min(r[j], c); if (n >= max) return max; }
      }
    }
    return n;
  };
  const verbrauche = (x, v, d, f) => {
    v.fakeAv.catapult -= f.catapult; v.fakeAv.spy -= f.spy; v.fakeAv.ram -= f.ram;
    v.fakes++; v.wellenF = naechster(v, x.a); x.n++; jeTag.set(v.id + ":" + d, tagZahl(v, d) + 1);
  };
  const eintragen = (f, x, b, v, d, i, r) => {               // Fake f: Dorf v auf Ziel i in Sitzung b
    const tr = x.tr[x.vi.get(v.id)][i], teil = tage[d].teile.find(([f0, f1]) => f0 - tr <= b.S && b.E <= f1 - tr);
    Object.assign(f, {x, b, v, i, d, j: d * Z + i, r, t: ziele[i].t, extra: ziele[i].ex, tr, lo: teil[0] - tr, hi: teil[1] - tr});
    b.lo = Math.max(b.lo, f.lo); b.hi = Math.min(b.hi, f.hi); benutzt.add(v.id + ":" + f.j); paare.set(v.id + ":" + i, (paare.get(v.id + ":" + i) || 0) + 1);
  };
  /** Sitzung b mit bis zu max Fakes füllen: erst jedes Ziel einen, knappe Ziele zuerst, eigene Dörfer gleichmäßig. */
  const fuellen = (x, b, r, kap, max) => {
    const vor = fakes.length, nix = new Set();
    for (let weiter = true; weiter && fakes.length - vor < max;) {
      weiter = false;
      const liste = [];
      for (let d = 0; d < D; d++) {
        const T = tage[d].teile.map(([f0, f1]) => [f0 - b.S, f1 - b.E]).filter(([lo, hi]) => hi >= lo && hi >= x.kurz && lo <= x.lang);
        if (T.length) for (let i = 0; i < Z; i++) {
          const j = d * Z + i, ex = ziele[i].ex;
          if (r[j] > 0 && !nix.has(j)) liste.push({j, d, i, T, k: (cfg.fake_verteilung === "haupt" && ex ? 1e6 : 0) + hat[j] * 1000 + (ex ? 500 : 0), w: wahlZahl[j], z: rng()});
        }
      }
      liste.sort((p, q) => p.k - q.k || p.w - q.w || p.z - q.z);
      const stufe = liste.length ? liste[0].k : 0;
      for (const {j, d, i, T, k} of liste) {
        if (fakes.length - vor >= max) break;
        if (k > stufe && weiter) break;
        let best = null, bestC = Infinity;
        for (const vi of x.reihe[i]) {
          const v = x.q[vi], tr = x.tr[vi][i];
          if (!v.wellenF || !T.some(([lo, hi]) => tr >= lo && tr <= hi)) continue;
          const n = tagZahl(v, d);
          if (n >= kap || benutzt.has(v.id + ":" + j)) continue;
          // dasselbe Paar an einem anderen Tag nur, wenn sonst nichts passt
          const c = n * 1000 + v.fakes * 300 + (paare.get(v.id + ":" + i) || 0) * 5000 + rng() * 200;
          if (c < bestC) { bestC = c; best = v; }
        }
        if (!best) { nix.add(j); continue; }
        const f = {f: best.wellenF};
        verbrauche(x, best, d, f.f); eintragen(f, x, b, best, d, i, r);
        hat[j]++; r[j]--; fakes.push(f); weiter = true;
      }
    }
    return fakes.length - vor;
  };
  /** Fake wieder herausnehmen (Truppen, Zahlen). */
  const zurueck = f => {
    f.v.fakeAv.catapult += f.f.catapult; f.v.fakeAv.spy += f.f.spy; f.v.fakeAv.ram += f.f.ram; f.v.fakes--; f.v.wellenF = naechster(f.v, f.x.a); f.x.n--;
    jeTag.set(f.v.id + ":" + f.d, tagZahl(f.v, f.d) - 1); benutzt.delete(f.v.id + ":" + f.j); paare.set(f.v.id + ":" + f.i, paare.get(f.v.id + ":" + f.i) - 1); hat[f.j]--; f.r[f.j]++;
  };
  // neue Sitzung nur, wenn sie sich lohnt; in kleinen Plänen reichen entsprechend weniger Fakes
  const neuMin = Math.min(FS_NEU, Math.max(1, Math.ceil(gesamt / Math.max(1, D) * 0.08)));
  const last = x => x.n / x.q.length, grenzeMax = x => x.a.fakeMax != null ? x.a.fakeMax : Infinity;
  const kostenMin = 60000 / gapMs / 4;                       // je Minute Sitzung: ein Viertel dessen, was hineinpasst
  const lauf = (liste, remVon, kapVon, grenzeVon) => {
    liste.forEach(x => { for (let d = 0; d < D; d++) listeNeu(x, d, kapVon(x)); });
    [false, true].forEach(nachts => {
      let offen = [];
      liste.forEach(x => {
        const lang = x.w.reduce((n, [l, u]) => n + u - l, 0), schritt = Math.max(FS_SCHRITT_MS, Math.ceil(lang / FS_STARTS / 60000) * 60000);
        x.w.forEach(([l, u]) => { for (let S = Math.ceil(l / 60000) * 60000; S <= u; S += schritt) FS_LAENGEN.forEach((min, nr) => {
          const L = min * 60000;
          if (nr && (L > breit * 0.8 || S + L > u)) return;
          const E = Math.min(S + L, u);
          if (x.sitz.some(b => S < b.E + FS_PAUSE_MS && E > b.S - FS_PAUSE_MS)) return;      // Pause zu vorhandenen Sitzungen
          if (istNacht(world, S) || istNacht(world, E)) { if (!nachts) return; } else if (nachts) return;
          offen.push({x, S, E, n: Math.floor((E - S) / gapMs) + 1});
        }); });
      });
      // die Zahl der möglichen Fakes sinkt nur: ein alter Wert ist eine Obergrenze, neu gerechnet wird nur der jeweils beste
      while (offen.length) {
        const min = Math.min(...liste.map(last)), stand = {};
        let e = null;
        for (;;) {
          let w = -Infinity; e = null;
          for (const y of offen) { const c = y.n - (y.E - y.S) / 60000 * kostenMin - (last(y.x) - min) * 20; if (c > w) { w = c; e = y; } }
          if (!e || e.stand === stand) break;
          e.n = moeglich(e.x, e.S, e.E, remVon(e.x), e.n); e.stand = stand;
        }
        const x = e.x, platz = Math.min(e.n, grenzeVon(x) - x.n);
        if (e.n < neuMin && platz <= 0) break;
        if (platz < neuMin) { offen = offen.filter(y => y !== e && y.n >= neuMin && grenzeVon(y.x) - y.x.n >= neuMin); continue; }
        const b = {x, S: e.S, E: e.E, lo: -Infinity, hi: Infinity, w: x.w.find(([l, u]) => l <= e.S && e.S <= u)};
        let n = fuellen(x, b, remVon(x), kapVon(x), Math.min(platz, Math.floor((e.E - e.S) / gapMs) + 1));
        if (n && n < neuMin) { fakes.splice(fakes.length - n, n).forEach(zurueck); n = 0; }      // weniger als gedacht: lohnt sich nicht
        if (n) { b.n = n; b.E = b.S + (n - 1) * gapMs; x.sitz.push(b); }
        for (let d = 0; d < D; d++) if (n) listeNeu(x, d, kapVon(x));
        // Pause zwischen zwei Sitzungen desselben Spielers
        offen = offen.filter(y => y !== e && (y.x !== x || !n || y.S >= b.E + FS_PAUSE_MS || y.E <= b.S - FS_PAUSE_MS));
      }
    });
  };
  if (Z) lauf(spieler, x => rem.get(x.topf), x => x.kappe, grenzeMax);

  // Nachlegen und Tauschen: fehlt einem Ziel noch etwas, hängt ein passendes Dorf seinen Fake hinten an eine Sitzung an; sind alle
  // passenden an der Obergrenze, übernimmt ein anderes Dorf einen ihrer Fakes. Ein Ziel ganz ohne Fake bekommt notfalls einen
  // von einem Ziel mit mindestens zweien. Die Reihenfolge in der Sitzung bleibt dabei egal
  const passt = (d, tr, S, E) => tage[d].teile.some(([f0, f1]) => f0 - tr <= S && E <= f1 - tr);
  const anhaengen = (x, vi, d, i) => {                       // Sitzung, an deren Ende dieser Fake noch passt
    const tr = x.tr[vi][i];
    return x.sitz.find(b => {
      const E = b.E + gapMs;
      return E <= b.hi && E <= b.w[1] && passt(d, tr, b.S, E) && (istNacht(world, b.S) || !istNacht(world, E)) && !x.sitz.some(c => c !== b && c.S > b.S && c.S < E + FS_PAUSE_MS);
    }) || null;
  };
  const kannNoch = (x, v, d, kap) => v.fakeFaehig && v.wellenF && tagZahl(v, d) < kap;
  const dazu = (x, b, v, d, i, r) => {
    const f = {f: v.wellenF};
    b.E += gapMs; b.n++; verbrauche(x, v, d, f.f); eintragen(f, x, b, v, d, i, r); hat[f.j]++; r[f.j]--; fakes.push(f);
    return f;
  };
  const direkt = (x, j, r, kap, grenze) => {
    const d = Math.floor(j / Z), i = j % Z;
    if (!(r[j] > 0) || !x.darf[i] || x.n >= grenze) return false;
    for (const vi of x.reihe[i]) {
      const v = x.q[vi];
      if (!kannNoch(x, v, d, kap) || benutzt.has(v.id + ":" + j)) continue;
      const b = anhaengen(x, vi, d, i);
      if (b) { dazu(x, b, v, d, i, r); return true; }
    }
    return false;
  };
  // Fakes je Spieler aufstocken: über die Zahl je Ziel hinaus, je Runde ein Fake mehr je Ziel und Tag
  const aufstocken = [];
  spieler.forEach(x => {
    if (!(x.a.fakeSoll > 0)) return;
    const vorher = x.n, kap = Math.max(x.kappe, Math.ceil(x.a.fakeSoll / Math.max(1, x.q.length * D)) + 1);
    for (let r = 0; r < 20 && Z && x.n < x.a.fakeSoll; r++) {
      const vor = x.n, eins = new Int32Array(DZ).fill(1);
      for (let j = 0; j < DZ; j++) direkt(x, j, eins, kap, x.a.fakeSoll);
      lauf([x], () => eins, () => kap, () => x.a.fakeSoll);
      if (x.n === vor) break;
    }
    aufstocken.push({a: x.a, soll: x.a.fakeSoll, ist: x.n, vorher});
  });
  const vonDorf = new Map(), vdK = (v, d) => v.id + ":" + d;
  const merke = f => { const k = vdK(f.v, f.d); if (!vonDorf.has(k)) vonDorf.set(k, []); vonDorf.get(k).push(f); };
  fakes.forEach(merke);
  const keinErsatz = new Set();                              // Ziele, für die kein Dorf mehr einspringen kann
  const tauschen = j => {
    const d = Math.floor(j / Z), i = j % Z;
    for (const x of spieler) if (direkt(x, j, rem.get(x.topf), x.kappe, grenzeMax(x))) { merke(fakes[fakes.length - 1]); return true; }
    for (const x of spieler) {
      const r = rem.get(x.topf);
      if (!(r[j] > 0) || !x.darf[i]) continue;
      for (const vi of x.reihe[i]) {
        const v = x.q[vi], tr = x.tr[vi][i];
        if (benutzt.has(v.id + ":" + j)) continue;
        for (const f of vonDorf.get(vdK(v, d)) || []) {
          if (f.r !== r || !passt(d, tr, f.b.S, f.b.E)) continue;
          const i2 = f.i, j2 = f.j;
          let ersatz = null;
          if (!keinErsatz.has(x.topf + ":" + j2)) for (const y of spieler) {
            if (y.topf !== x.topf || y.n >= grenzeMax(y)) continue;
            for (const wi of y.reihe[i2]) {
              const w = y.q[wi];
              if (w === v || !kannNoch(y, w, d, y.kappe) || benutzt.has(w.id + ":" + j2)) continue;
              const b = anhaengen(y, wi, d, i2);
              if (b) { ersatz = {y, w, b}; break; }
            }
            if (ersatz) break;
          }
          if (!ersatz) keinErsatz.add(x.topf + ":" + j2);
          if (!ersatz && !(hat[j] === 0 && hat[j2] >= 2)) continue;
          if (ersatz && ersatz.b === f.b && !passt(d, tr, f.b.S, f.b.E + gapMs)) continue;    // die Sitzung wird um einen Abschick länger
          benutzt.delete(v.id + ":" + j2); paare.set(v.id + ":" + i2, paare.get(v.id + ":" + i2) - 1); hat[j2]--; r[j2]++;
          eintragen(f, x, f.b, v, d, i, r); hat[j]++; r[j]--;
          if (ersatz) merke(dazu(ersatz.y, ersatz.b, ersatz.w, d, i2, r));
          return true;
        }
      }
    }
    return false;
  };
  const fehlend = [];
  for (let j = 0; j < DZ; j++) if (wahlZahl[j] > 0 && [...rem.values()].some(r => r[j] > 0)) fehlend.push(j);
  fehlend.sort((p, q) => hat[p] - hat[q] || wahlZahl[p] - wahlZahl[q]);
  const tauschEnde = Date.now() + TAUSCH_MS, nichts = new Set();
  for (let runde = 0; runde < 20; runde++) {                 // je Runde höchstens ein Fake je Ziel, damit keiner leer ausgeht
    let n = 0;
    for (const j of fehlend) {
      if (Date.now() > tauschEnde) break;
      if (nichts.has(j) || ![...rem.values()].some(r => r[j] > 0)) continue;
      if (tauschen(j)) n++; else nichts.add(j);
    }
    if (!n || Date.now() > tauschEnde) break;
  }
  // Abschickzeiten: je Sitzung im Mindestabstand; wer zuerst losmuss, steht vorn. Beginn so früh wie erlaubt, damit nach hinten
  // möglichst viel Luft bleibt
  const sitzungen = [];
  spieler.forEach(x => {
    let vor = -Infinity;
    x.sitz.sort((p, q) => p.S - q.S).forEach(b => {
      const ihre = fakes.filter(f => f.b === b).sort((p, q) => p.hi - q.hi || p.lo - q.lo);
      if (!ihre.length) return;
      const lo = Math.max(...ihre.map(f => f.lo)), hi = Math.min(...ihre.map(f => f.hi));
      const frueh = Math.ceil(Math.max(lo, b.w[0], vor + FS_PAUSE_MS) / 60000) * 60000;
      if (frueh < b.S && (istNacht(world, b.S) || !istNacht(world, frueh))) b.S = frueh;
      ihre.forEach((f, n) => { f.s = b.S + n * gapMs; f.T = f.s + f.tr; });
      vor = b.S + (ihre.length - 1) * gapMs;
      // ab wann und bis wann ohne Nachtbonus (der Ankunftszeitraum ist enger)
      const nf = ihre.map(f => { const [n0, n1] = nachtfrei(world, f.T, f.T); return [n0 - f.tr, n1 - 1000 - f.tr]; });
      const je = {};
      ihre.forEach(f => { const k = tagVon(f.T); je[k] = (je[k] || 0) + 1; });
      sitzungen.push({att: x.a.id, von: b.S, bis: vor, n: ihre.length, sicherVon: lo, sicherBis: hi, nachtVon: Math.max(...nf.map(e => e[0])), nachtBis: Math.min(...nf.map(e => e[1])), je});
    });
  });
  // Bilanz je Welle: was fehlt und woran es liegt (Abschickzeiten passen nicht, zu wenige für eine Sitzung, Dörfer ausgeschöpft)
  const wellen = tage.map((tag, d) => {
    const w = {tag: tag.k, von: tag.teile[0][0], bis: tag.teile[tag.teile.length - 1][1], soll: 0, ist: 0, ziele: 0, voll: 0, ohne: 0, je: {}, fehlt: {zeit: 0, platz: 0, dorf: 0}, zeitZiele: 0, besser: []};
    fakes.forEach(f => { if (f.d === d) { w.ist++; w.je[f.v.att] = (w.je[f.v.att] || 0) + 1; } });
    const ohneZeit = [];
    for (let i = 0; i < Z; i++) {
      const j = d * Z + i;
      let sz = 0, fehlt = 0, zeit = 0;
      soll.forEach((arr, k) => {
        sz += arr[j];
        const r = Math.max(0, rem.get(k)[j]);
        if (!r) return;
        fehlt += r;
        const sp = spieler.filter(x => x.topf === k), imZeitraum = (x, vi) => tag.teile.some(([f0, f1]) => ivIntersect(x.w, [[f0 - x.tr[vi][i], f1 - x.tr[vi][i]]]).length);
        if (!sp.some(x => x.reihe[i].some(vi => imZeitraum(x, vi)))) { w.fehlt.zeit += r; zeit += r; return; }
        const kann = sp.some(x => x.n < grenzeMax(x) && x.reihe[i].some(vi => kannNoch(x, x.q[vi], d, x.kappe) && !benutzt.has(x.q[vi].id + ":" + j) && imZeitraum(x, vi)));
        w.fehlt[kann ? "platz" : "dorf"] += r;
      });
      if (!sz) continue;
      w.ziele++; w.soll += sz;
      if (!fehlt) w.voll++;
      if (!hat[j]) w.ohne++;
      if (zeit) { w.zeitZiele++; ohneZeit.push(i); }
    }
    // Vorschlag: wann ein Spieler abschicken müsste, damit die zeitlich nicht erreichbaren Ziele an diesem Tag Fakes bekommen
    if (ohneZeit.length) spieler.forEach(x => {
      const ivs = [];
      ohneZeit.forEach(i => x.reihe[i].forEach(vi => tag.teile.forEach(([f0, f1]) => { ivIntersect(ab, [[f0 - x.tr[vi][i], f1 - x.tr[vi][i]]]).forEach(iv => ivs.push(iv)); })));
      const um = ivs.length ? dichtesterPunkt(ivs, []) : null;
      if (um != null) w.besser.push({att: x.a.id, um});
    });
    return w;
  });
  return {fakes: fakes.map(f => ({v: f.v, t: f.t, f: f.f, extra: f.extra, T: f.T})), wellen, sitzungen, aufstocken};
}

function planKern(input) {
  const world = input.world || makeWorld();
  const cfg = Object.assign({}, CFG_DEFAULT, input.cfg);
  const pop = world.pop, rng = mulberry32(cfg.seed | 0 || 1);
  const k = cfg.ags_per_target === 5 ? 5 : 4;
  const clean = Math.max(1, Math.min(3, cfg.clean_per_target | 0 || 1));
  const EIN = ankunftsListe(input);
  const warnings = [];
  if (!EIN.length || EIN.some(a => !(a.to >= a.from))) return {fehler: "Ankunft fehlt oder ist ungültig"};
  // nie im Nachtbonus ankommen (Dennis 10.11.2026): je Zeitraum die Tagesteile; der erste Tagesteil des ersten Zeitraums
  // ist der Hauptzeitraum für Offs und AGs, Fakes dürfen in jeden Teil
  const TEILE = EIN.map(a => tagesTeile(world, a).map(x => Object.assign(x, {nr: a.nr})));
  const nachtText = world.night ? " (" + world.night.start_hour + " bis " + world.night.end_hour + " Uhr)" : "";
  const leer = TEILE.findIndex(t => !t.length);
  if (leer >= 0) return {fehler: "Ankunft" + (EIN.length > 1 ? "szeitraum " + EIN[leer].nr + (EIN[leer].taeglich ? " (jeden Tag)" : "") : "") + " liegt ganz im Nachtbonus" + nachtText + ", dort darf nichts ankommen"};
  const teilText = t => t.map(x => fmtZeit(x.from).slice(0, 19) + " bis " + fmtZeit(x.to).slice(fmtZeit(x.from).slice(0, 10) === fmtZeit(x.to).slice(0, 10) ? 11 : 0, 19)).join(" und ");
  // Häkchen je Zeitraum (Dennis 19.11.2026): OA Teile für Offs und AGs, ANK Teile für Fakes. Ziel-ID → Teil (zeitraumWahl)
  const OA = [].concat(...TEILE.filter((t, i) => EIN[i].oa)), FK = [].concat(...TEILE.filter((t, i) => EIN[i].fake));
  if (((input.agTargets || []).length || (input.offTargets || []).length) && !OA.length) return {fehler: "Kein Ankunftszeitraum für Offs und AGs angekreuzt"};
  const ANK = FK.length ? FK : OA.length ? OA : [].concat(...TEILE), A = OA.length ? OA[0] : ANK[0];
  const zielAnk = new Map();
  Object.keys(input.zielAnk || {}).forEach(id => { const a = OA[input.zielAnk[id]]; if (a) zielAnk.set(String(id), a); });
  const AZ0 = t => (t && zielAnk.get(String(t.id))) || A;
  // Nachbündeln (03.12.2026): Ankunft je Ziel eng um die Lage des vorigen Durchgangs, im Teil des Ziels
  const engJe = new Map();
  Object.keys(input._ankEng || {}).forEach(id => {
    const a = AZ0({id}), [lo, hi] = input._ankEng[id], von = Math.max(a.from, lo), bis = Math.min(a.to, hi);
    if (bis >= von) engJe.set(String(id), Object.assign({}, a, {from: von, to: bis}));
  });
  const AZ = t => (t && engJe.get(String(t.id))) || AZ0(t);
  const sitzAnker = new Map(input._sitzAnker || []);       // Angreifer → große Sitzungen des vorigen Durchgangs
  const nachtNr = new Set();
  EIN.forEach((a, i) => {
    if (!nachtGekuerzt(a, TEILE[i]) || nachtNr.has(a.nr)) return;
    nachtNr.add(a.nr);
    const geplant = a.taeglich ? "jeden Tag " + TEILE[i].map(x => fmtZeit(x.from).slice(11, 19) + " bis " + fmtZeit(x.to).slice(11, 19)).join(" und ") : teilText(TEILE[i]);
    warnings.push({art: "nacht", text: "Ankunftszeitraum " + (EIN.length > 1 ? a.nr + " " : "") + "ragt in den Nachtbonus" + nachtText + ", geplant nur " + geplant});
  });
  const streng = cfg.zeitraeume === "streng";
  const R = RANGFOLGE[cfg.zeit_rangfolge] || RANGFOLGE.standard;
  // Orientierung für Offs und AGs (Dennis 10.11.2026: keine feste Grenze, für Fakes sind lange Zeiträume sinnvoll)
  const oaLang = Math.max(0, ...OA.map(a => a.to - a.from));
  if ((input.agTargets || []).length && oaLang > ANKUNFT_RAT_MS)
    warnings.push({art: "ankunft", text: "Ankunftszeitraum für Offs und AGs über " + (oaLang > ANKUNFT_MAX_MS ? "1,5 Stunden (Orientierungswert)" : "1 Stunde")});

  // Dörfer der Angreifer mit Laufzeitdaten
  const att = new Map(), villages = [];
  // nie in der Vergangenheit abschicken: frühestens eine Minute nach der Berechnung (harte Grenze in jedem Fall)
  const ab = input.now != null ? [[input.now + 60000, Number.MAX_SAFE_INTEGER]] : [[0, Number.MAX_SAFE_INTEGER]];
  const palaOhne = [], palaGanz = !["zwei", "einzeln"].includes(cfg.train_form);
  (input.attackers || []).forEach(a => {
    const roh = a.windows && a.windows.length ? a.windows : (input.windows || []);
    const wunsch = ivIntersect(ivNorm(roh), ab);
    // „wunsch“: die Zeiträume sind Wunsch, harte Grenze ist nur „nicht vor jetzt“ (Dennis 2a, 21:26)
    const fenster = streng ? wunsch : ab;
    // Häkchen je Abschickzeitraum (Dennis 19.11.2026 00:32): Zeiträume für Fakes, je Art eigene vor gemeinsamen; ohne
    // Angabe die für Offs und AGs (wie bisher). fakeGetrennt: Fakes nur in den Teilen der Off-Sitzungen, die dazu passen
    const rohF = a.windowsFake && a.windowsFake.length ? a.windowsFake : input.windowsFake != null ? input.windowsFake : roh;
    const wunschF = ivIntersect(ivNorm(rohF), ab), fensterF = streng ? wunschF : ab;
    const fakeGetrennt = JSON.stringify(wunschF) !== JSON.stringify(wunsch);
    // Je Spieler (Dennis 03.11.2026 15:12): Clean-Offs „beitrag“ (höchstens N je Ziel von diesem Spieler, 2b) oder
    // „eigene“ (N Clean-Offs für Ziele mit seinem AG-Train, 2a); Fakes „dorf“ (höchstens N je eigenem Dorf, 3a) oder
    // „ziel“ (N Fakes je Fakeziel von diesem Spieler, zusätzlich zu denen der übrigen, 3b). Ohne Angabe gilt die Konfig.
    const zahl = (x, max) => x == null || x === "" || isNaN(+x) ? null : Math.max(0, Math.min(max, Math.round(+x)));
    const cleanModus = ["beitrag", "eigene"].includes(a.cleanModus) ? a.cleanModus : null;
    const fakeModus = ["dorf", "ziel"].includes(a.fakeModus) ? a.fakeModus : null;
    att.set(a.id, {id: a.id, name: a.name, points: a.points || 0, fenster, wunsch, fensterF, wunschF, fakeGetrennt,
      cleanModus: cleanModus && zahl(a.cleanN, 3) != null ? cleanModus : null, cleanN: zahl(a.cleanN, 3),
      fakeModus: fakeModus && zahl(a.fakeN, 20) != null ? fakeModus : null, fakeN: zahl(a.fakeN, 20),
      rammenMax: zahl(a.rammenMax, 1000) != null ? zahl(a.rammenMax, 1000) : 1,       // Rammen je Fake höchstens (Dennis 10.11.2026)
      stark: !!a.eigeneStark,                                                           // eigene AG-Ziele stark (Dennis 12.11.2026 22:05)
      fakeSoll: zahl(a.fakeSoll, 100000),                                               // Fakes insgesamt aufstocken (Dennis 13.11.2026 09:27)
      fakeMax: zahl(a.fakeMax, 100000)});                                               // Fakes insgesamt reduzieren (Dennis 13.11.2026 18:44)
    if (!wunsch.length) warnings.push({art: "fenster", text: "Kein Abschickzeitraum für " + (a.name || a.id) + (streng ? "" : ", Abschickzeiten frei gewählt")});
    // Teilnahme je Spieler (Offs, AGs, Fakes) und Dorfauswahl für Offs und AGs (Dennis 16:57)
    const rollen = Object.assign({off: true, ag: true, fake: true}, a.rollen);
    const auswahl = a.auswahl && a.auswahl.length ? new Set(a.auswahl) : null;
    (a.villages || []).forEach(v => {
      const info = offInfo(v.units, pop);
      const useOff = v.useOff != null ? !!v.useOff : (info.offPop >= cfg.off_min_pop && v.units.ram >= cfg.off_min_rams);
      const inAuswahl = !auswahl || auswahl.has(v.x * 1000 + v.y);
      const offHier = useOff && rollen.off && inAuswahl;
      // Zustimmungs-Paladin (Dennis 12.11.2026, 20:42): steht im Dorf (vom Spieler festgelegt, nicht aus der Übersicht), läuft
      // nicht mit; jeder ganze Train aus diesem Dorf braucht dann nur 3 AGs
      const pala = !!v.pala && palaGanz;
      if (v.pala && !pala) palaOhne.push(v.name || v.id);
      villages.push(Object.assign({}, v, {att: a.id, offPop: info.offPop, heavyAsOff: info.heavyAsOff, useOff, offHier, pala,
        rolleAG: rollen.ag && inAuswahl && !v.vorlage, rolleFake: rollen.fake && !v.vorlage,   // Standard-Off aus der Liste: nur Off
        reserviert: useOff && !offHier,              // Off bleibt für etwas anderes: Fakes nehmen ihr nichts Wichtiges
        nobles: v.vorlage ? 0 : v.nobles != null ? v.nobles : v.units.snob, avail: Object.assign(emptyUnits(), v.units),
        ab: v.ab > 0 ? v.ab : 0}));
    });
  });
  const vById = new Map(villages.map(v => [v.id, v]));
  // Truppen unterwegs (03.12.2026): Offs und AGs eines Dorfs mit Rückkehrern erst ab der Rückkehr (v.ab); Fakes nicht
  const abNach = (v, f) => v && v.ab > 0 ? ivIntersect(f, [[v.ab, 8.64e15]]) : f;
  const ankunftVon = t => { const a = AZ(t); return [[a.from, a.to]]; };
  // Zulässige Blockbeginne T für einen Befehl dieses Dorfes (Laufzeit in ms, Abstand zum Blockbeginn): Abschickzeit im
  // Fenster und Ankunft im Zeitraum; bei einem festen Zeitpunkt liegt nur der Blockbeginn darauf (zeitBasis).
  const tset = (v, travelMs, offset, t) => zeitBasis(AZ(t), abNach(v, att.get(v.att).fenster), travelMs, offset || 0);
  const offsetErstesAG = (nClean) => (nClean - 1) * cfg.gap_clean_ms + cfg.gap_off_ag_ms;
  // Offs vor dem AG staffeln (Dennis 13.11.2026 15:40, Frage 1b): drei Clean-Offs in derselben Sekunde sind zu auffällig. Eine
  // Clean-Off bleibt direkt vor dem Train, die anderen landen bis off_staffel_max Minuten vorher (off_staffel_min ist seit
  // 04.12.2026 nur Orientierung, mindestens 1 min), mindestens 30 s auseinander; welche Off in die Train-Sekunde kommt und wie
  // weit die anderen vorher, wählt cleanOffsets so, dass jeder Spieler seine Offs zur selben Zeit abschickt. Wallbrecher zuerst. Alle Ankünfte bleiben im Ankunftszeitraum (zeitBasis), bei einem festen Zeitpunkt nicht im Nachtbonus davor;
  // ist der Zeitraum kurz, wird die Spanne enger (höchstens 60 % des Zeitraums). Passt eine Off so nicht mehr in die
  // Abschickzeiträume ihres Spielers, rückt sie näher (60 %, 30 %), sonst bleibt sie mit allen folgenden in der Sekunde des
  // Trains. Eigener Zufall je Ziel und Off, die übrige Planung bleibt gleich.
  const staffelJe = new Map();
  const staffelVon = A => {
    if (!staffelJe.has(A)) staffelJe.set(A, staffelRechnen(A));
    return staffelJe.get(A);
  };
  function staffelRechnen(A) {
    let lo = Math.max(0, +cfg.off_staffel_min || 0) * 60000, hi = Math.max(0, +cfg.off_staffel_max || 0) * 60000;
    if (hi < lo) hi = lo;
    if (A && A.from === A.to) { let frei = 0; while (frei < hi && !istNacht(world, A.from - frei - 60000)) frei += 60000; hi = Math.min(hi, frei); }
    else if (A) hi = Math.min(hi, 0.6 * (A.to - A.from));
    lo = Math.min(lo, hi / 2);
    return hi >= 60000 ? [lo, hi] : null;
  }
  // Zufall je Ziel und Off aus Seed, Ziel und Dorf (03.12.2026): früher aus einer fortlaufenden Folge, dann hing die Staffel
  // davon ab, in welcher Reihenfolge die Planung Paare anfragte; „Zeiten nachjustieren“ bekam so andere Abstände
  const staffelU = new Map(), seedS = ((cfg.seed | 0) || 1) * 104729 + 7;
  const zufallPaar = k => { let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } const r = mulberry32((h ^ seedS) >>> 0); return [r(), r()]; };
  const STAFFEL_ABSTAND_MS = 30000;   // gestaffelte Offs untereinander mindestens 30 s auseinander, sonst wirken sie abgestimmt
  const STAFFEL_MIN_MS = 60000;       // gestaffelte Offs mindestens 1 min vor dem Train (Beginn der Spanne ist Orientierung, 04.12.2026)
  const VOR_AG_MS = 60000;            // die Off der Train-Sekunde geht mindestens so lange vor dem ersten AG los (05.12.2026)
  const WALL_RAMMEN = 50;             // Wallbrecher: so viele Rammen mehr als eine andere Off, dann landet er vor ihr (04.12.2026)
  // basis: Ankunftszeiten, zu denen der Block passen muss (AG-Ziel: die AGs; Off-Ziel: der Ankunftszeitraum)
  const cleanOffsets = (t, offs, zielSet) => {
    const basis = offs.map((o, i) => i * cfg.gap_clean_ms), n = offs.length;
    const spanne = staffelVon(AZ(t));
    if (!spanne || n < 2) return basis;
    const [lo, hi] = spanne;
    const zuf = offs.map(o => { const k = t.id + ":" + o.id; if (!staffelU.has(k)) staffelU.set(k, zufallPaar(k)); return staffelU.get(k); });
    const setFuer = (o, off) => {
      const trMs = travelS(world, "ram", dist(o, t)) * 1000, a0 = att.get(o.att);
      return o.zusatz && o.zusatzStreng ? zeitBasis(AZ(t), abNach(o, a0.wunsch.length ? a0.wunsch : a0.fenster), trMs, off) : tset(o, trMs, off, t);
    };
    // Train-Sekunde und Staffel so, dass jeder Spieler seine Clean-Offs dieses Ziels möglichst zur selben Zeit abschickt
    // (Dennis 04.12.2026 01:53: drei Offs auf ein Ziel gingen um 01:53, 01:55 und 02:15 los, weil die zuletzt abgeschickte mit
    // der kürzesten Laufzeit in der Train-Sekunde lag und die anderen zufällig 5 bis 15 min davor). Je Off als Train-Sekunde:
    // die übrigen so weit vor, dass sie mit ihr losgehen (Laufzeitunterschied), höchstens bis zum Ende der Staffelspanne, dazu
    // bis 60 s Zufall, untereinander mindestens 31,5 s auseinander; genommen wird die Wahl mit der kleinsten Summe der
    // Abschickspannen je Spieler, bei Gleichstand die Off mit der kürzesten Laufzeit (bisher).
    // Dennis 04.12.2026 02:06: der Beginn der Staffelspanne ist nur Orientierung (nicht alles in einer Sekunde, damit Offs
    // sich von etwas ungenau getimten Fakes nicht abheben), also bis 1 min vor dem Train; „mehr Rammen zuerst“ zählt nur
    // bei Wallbrechern (mindestens WALL_RAMMEN Rammen mehr), sonst sind die Offs gleich gebaut.
    const L = offs.map(o => travelS(world, "ram", dist(o, t)) * 1000), LUECKE = STAFFEL_ABSTAND_MS + 1500;
    // Rammen der Off, wie sie losgeht: mit den Rückkehrern (units); unitsHeim (nur was jetzt zu Hause ist) ließ eine Off mit
    // Truppen unterwegs wie 0 Rammen aussehen und machte jede andere zum Wallbrecher (05.12.2026)
    const rammen = o => ((o.units || {}).ram) || 0;
    let kurz = n - 1;
    offs.forEach((o, i) => { if (dist(o, t) < dist(offs[kurz], t) - 1e-9) kurz = i; });
    const planeK = k => {
      const ideal = i => Math.min(hi, Math.max(STAFFEL_MIN_MS, L[k] - L[i] + zuf[i][0] * 60000));
      const andere = offs.map((o, i) => i).filter(i => i !== k).sort((a, b) => ideal(b) - ideal(a) || a - b);
      for (let p = 0; p < andere.length; p++) for (let q = 0; q + 1 < andere.length; q++) {
        if (rammen(offs[andere[q + 1]]) >= rammen(offs[andere[q]]) + WALL_RAMMEN) [andere[q], andere[q + 1]] = [andere[q + 1], andere[q]];
      }
      const v = andere.map(i => ideal(i));
      for (let j = v.length - 2; j >= 0; j--) v[j] = Math.max(v[j], v[j + 1] + LUECKE);
      for (let j = 0; j < v.length; j++) v[j] = Math.min(v[j], j ? v[j - 1] - LUECKE : hi);
      const je = new Map(), dazu = (a, x) => { const m = je.get(a) || [Infinity, -Infinity]; je.set(a, [Math.min(m[0], x), Math.max(m[1], x)]); };
      dazu(offs[k].att, -L[k]);
      andere.forEach((i, j) => dazu(offs[i].att, -v[j] - L[i]));
      let spanneS = 0;
      je.forEach(([x, y]) => { spanneS += y - x; });
      return {k, andere, v, spanneS};
    };
    // ein Wallbrecher landet vor jeder Off mit WALL_RAMMEN weniger Rammen, also nie in der Train-Sekunde vor ihnen (außer er ist
    // die einzige Off, die vor dem AG losgeht, siehe unten)
    const darfK = k => !offs.some((o, i) => i !== k && rammen(offs[k]) >= rammen(o) + WALL_RAMMEN);
    // Die Off der Train-Sekunde geht vor dem ersten AG des Ziels los (mindestens VOR_AG_MS), damit sich die AGs hinter sie timen
    // lassen (Dennis 05.12.2026 02:07: „AGs orientierten sich an einer Off, die erst nach den AGs abgeschickt wird“). Gibt es
    // keine solche Off, bleibt die Wahl frei; dann richtet „AGs angleichen“ in „DS Ultimate Config“ den Train nach dem, was läuft.
    let tr = [];
    try { tr = trains.get(t.id) || []; } catch (e) { tr = []; }
    const agRel = tr.length ? Math.min(...tr.map(g => offsetErstesAG(n) - travelS(world, "snob", dist(g.v, t)) * 1000)) : Infinity;
    const vorAG = k => (n - 1) * cfg.gap_clean_ms - L[k] <= agRel - VOR_AG_MS;
    // Geht als einzige Off ein Wallbrecher vor dem AG los, hat „letzte Off vor dem AG“ Vorrang (Dennis 05.12.2026 03:46, 1a): der
    // Wallbrecher landet zuletzt direkt vor dem AG, die anderen Offs 1 bis 15 min vorher (sie treffen dann den vollen Wall)
    const alle = offs.map((o, k) => k), alleK = alle.filter(darfK), gueltig = alleK.filter(vorAG), vorAlle = alle.filter(vorAG);
    const kandK = gueltig.length ? gueltig : vorAlle.length ? vorAlle : alleK;
    const kurzK = kandK.includes(kurz) ? kurz : kandK.reduce((b, k) => (L[k] < L[b] ? k : b), kandK[0]);
    let wahl = null;
    [kurzK].concat(kandK.filter(k => k !== kurzK)).forEach(k => {
      const w = planeK(k);
      if (!wahl || w.spanneS < wahl.spanneS - 1000) wahl = w;
    });
    // Staffel wie bis 04.12.2026 (cfg.staffel_buendeln false; Dennis 02:13, 1b: der Planer rechnet beide und nimmt den
    // besseren Plan): kürzeste Laufzeit in der Train-Sekunde, die anderen in ihrer Reihenfolge zufällig lo bis hi davor
    const alt = cfg.staffel_buendeln === false;
    if (alt) wahl = {k: kurzK, andere: offs.map((o, i) => i).filter(i => i !== kurzK), v: zuf.slice(0, n - 1).map(z => lo + z[0] * (hi - lo)).sort((a, b) => b - a)};
    const letzte = wahl.k, andere = wahl.andere, vorlauf = wahl.v;
    const out = basis.slice();
    out[letzte] = (n - 1) * cfg.gap_clean_ms;
    andere.forEach((i, j) => { out[i] = j * cfg.gap_clean_ms; });
    let s = ivIntersect(zielSet || agSet(t, n), setFuer(offs[letzte], out[letzte]));
    // Mindestabstand beim Abschicken (05.12.2026): Offs eines Spielers mit ähnlicher Laufzeit gehen gebündelt fast zugleich los;
    // läge eine Abschickzeit näher als min_send_gap_s (+0,5 s) an einer anderen desselben Spielers auf dieses Ziel (Off der
    // Train-Sekunde, AGs, schon gestaffelte Offs), landet die Off um den fehlenden Abstand früher oder später
    const GAP = cfg.min_send_gap_s * 1000 + 500;
    let agAkt = [];
    try { agAkt = tr.length ? agAktionen(t, tr, n) : []; } catch (e) { agAkt = []; }
    const gesendet = [{att: offs[letzte].att, rel: out[letzte] - L[letzte]}].concat(agAkt);
    const frei = (i, off) => !gesendet.some(b => b.att === offs[i].att && Math.abs(b.rel - (off - L[i])) < GAP);
    let vorher = Infinity, aus = false;
    andere.forEach((i, j) => {
      if (!aus && s.length) {
        for (const f of [1, 0.6, 0.3]) {
          // 1,5 s Luft für Rundung und Millisekunden-Zufall, sonst lagen zwei Offs nur 29,x s auseinander (03.12.2026)
          const vMax = Math.min(hi, vorher - STAFFEL_ABSTAND_MS - 1500), v0 = Math.min(f * vorlauf[j], vorher - STAFFEL_ABSTAND_MS - 1500);
          if (v0 < 60000) break;
          for (const dv of [0, GAP, -GAP, 2 * GAP, -2 * GAP, 3 * GAP, -3 * GAP]) {
            const v = v0 + dv;
            if (dv && (v < 60000 || v > vMax)) continue;
            // Sekunde plus Millisekunden-Zufall nie über das Ende der Spanne (Dennis 08.12.2026 14:39: bei einem Zeitpunkt
            // 10 min nach dem Nachtbonus landete eine Off um 07:59:59, Runden und Zufall gingen bis 1,5 s über die Spanne)
            const ms = Math.floor(zuf[alt ? j : i][1] * 1000);
            let sec = Math.round(v / 1000) * 1000;
            while (sec + ms > hi && sec > 60000) sec -= 1000;
            const off = -(sec + ms);
            if (!frei(i, off)) continue;
            const s2 = ivIntersect(s, setFuer(offs[i], off));
            if (s2.length) { out[i] = off; s = s2; vorher = -off; gesendet.push({att: offs[i].att, rel: off - L[i]}); return; }
          }
        }
        aus = true;
      }
      s = ivIntersect(s, setFuer(offs[i], out[i]));
      gesendet.push({att: offs[i].att, rel: out[i] - L[i]});
    });
    return out;
  };

  /* ---- 1. AGs auf Ziele ---- */
  const form = cfg.train_form === "zwei" ? "zwei" : cfg.train_form === "einzeln" ? "einzeln" : "ganz";
  // „ganze Trains, Rest aus mehreren Dörfern“ (Dennis 03.12.2026 12:39, 1a): erst ganze Trains wie „ganz“, dann bekommen die
  // übrigen Ziele Trains aus den restlichen AGs mehrerer Dörfer (auch 3 + 1), mit gemeinsamer Ankunft wie bei „einzeln“
  const gemischt = cfg.train_form === "gemischt";
  if (palaOhne.length) warnings.push({art: "pala", text: "Zustimmungs-Pala ohne Wirkung (nur bei ganzen Trains): " + palaOhne.slice(0, 6).join(", ") + (palaOhne.length > 6 ? " …" : "")});
  const capJeDorf = form === "ganz" ? k : form === "zwei" ? 2 : 1;
  // ganze Trains je Dorf; mit Zustimmungs-Paladin im Dorf alle zu 3 AGs
  const kVon = v => v.pala ? PALA_AGS : k;
  const zuegeAus = v => Math.floor(v.nobles / kVon(v));
  const agVillages = villages.filter(v => v.nobles > 0 && v.rolleAG);
  let ziele = (input.agTargets || []).map(t => Object.assign({}, t, {status: "offen"}));
  const ausgeschlossen = new Map();          // Ziel-ID → Grund
  const offPool = villages.filter(v => v.offHier).length;
  const knappOffs = offPool < ziele.reduce((n, t) => n + (+t.clean >= 1 ? Math.min(10, Math.round(+t.clean)) : clean), 0);

  /* ---- Zeitlage (v0.5): Abschick-Intervall eines Befehls, Lage zu den Wunschzeiträumen, Ankerzeit je Angreifer ---- */
  const sendIv = (travelMs, offset, t) => { const a = AZ(t); return [a.from + (offset || 0) - travelMs, a.to + (offset || 0) - travelMs]; };
  // Fakes dürfen in jeden Ankunftszeitraum mit Häkchen „Fakes“ (v0.6, 19.11.2026); mit einem Zeitraum genau wie bisher.
  // Fakes kommen an wie die Offs und AGs (Dennis 04.12.2026 01:07: „die Fakes kommen Freitag früh, die AGs und Offs Freitag
  // Abend“): je Zielspieler die Spanne seiner echten Angriffe aus der vorläufigen Zeitplanung (Abschnitt 4), mindestens so
  // breit wie die Ankunftsspanne je Zielspieler, mit Rand; Spieler ohne echte Angriffe (Stamm, reine Fakeziele): die Spanne
  // aller echten Angriffe. Nur innerhalb der Fake-Zeiträume; liegt dort nichts, gilt der ganze Zeitraum. fakeAnkJe: Besitzer
  // oder "alle" → Teile; null (aus, streng, ohne Offs und AGs): wie bisher
  let fakeAnkJe = null;
  const ANKF = t => {
    if (!fakeAnkJe) return ANK;
    return (t && t.owner != null && fakeAnkJe.get(t.owner)) || fakeAnkJe.get("alle") || ANK;
  };
  // Fakes vor den AGs (Dennis 08.12.2026 14:52: „wenn Fakes erst geschickt werden, wenn AGs bereits laufen, macht das keinen
  // Sinn“, sie sollen Deff dorthin ziehen, wo am Ende keine AGs laufen): Abschicken höchstens bis FAKE_VOR_AG_MS vor dem ersten
  // AG des Plans; fakeBis wird gesetzt, sobald die vorläufigen Zeiten der Offs und AGs stehen
  let fakeBis = Infinity;
  const vorAG = ivs => fakeBis < Infinity ? ivIntersect(ivs, [[-8.64e15, fakeBis]]) : ivs;
  const sendIvFake = (travelMs, t) => { const L = ANKF(t); return vorAG(L.length > 1 ? ivNorm(L.map(a => [a.from - travelMs, a.to - travelMs])) : [[L[0].from - travelMs, L[0].to - travelMs]]); };
  const tsetFake = (v, travelMs, t) => { const L = ANKF(t), s0 = L.length > 1
    ? ivNorm([].concat(...L.map(a => zeitBasis(a, att.get(v.att).fensterF, travelMs, 0)))) : zeitBasis(L[0], att.get(v.att).fensterF, travelMs, 0);
    return fakeBis < Infinity ? ivIntersect(s0, [[-8.64e15, fakeBis + travelMs]]) : s0; };
  const fakeAnkunft = bloecke => {
    const je = new Map(), dazu = (k, T) => { const x = je.get(k) || [Infinity, -Infinity]; je.set(k, [Math.min(x[0], T), Math.max(x[1], T)]); };
    bloecke.forEach(b => {
      if (b.T == null) return;
      dazu("alle", b.T);
      if (b.ziel && b.ziel.owner != null && b.ziel.owner >= 0) dazu(b.ziel.owner, b.T);
    });
    if (!je.has("alle")) return null;
    const spanne = Math.max(0, +cfg.ankunft_spanne_h || 0) * 3600000;
    const m = new Map();
    je.forEach(([lo, hi], k) => {
      const mehr = Math.max(0, spanne - (hi - lo)) / 2, von = lo - mehr - FAKE_ANK_RAND_MS, bis = hi + mehr + FAKE_ANK_RAND_MS;
      const teile = ANK.filter(a => a.to >= von && a.from <= bis).map(a => Object.assign({}, a, {from: Math.max(a.from, von), to: Math.min(a.to, bis)}));
      if (teile.length) m.set(k, teile);
    });
    return m;
  };
  const nachtIv = iv => istNacht(world, iv[0]) && istNacht(world, iv[1]) && istNacht(world, (iv[0] + iv[1]) / 2);
  const anker = new Map();
  const zeitKosten = (v, travelMs, offset, t) => {
    if (streng) return 0;
    const iv = sendIv(travelMs, offset, t), d = ivAbstand(att.get(v.att).wunsch, iv);
    let c = d > 0 ? R.ausFlow + d / 60000 * R.ausFlowMin : 0;
    if (d > 0 && nachtIv(iv)) c *= R.nacht;
    const an = anker.get(v.att), sa = sitzAnker.get(v.att);
    if (sa && sa.length && R.block) c += Math.min(R.blockMax, Math.max(0, ivAbstand(sa, iv) - SITZUNG_PAUSE_MS) / 60000 * R.block);
    else if (an != null) c += Math.min(R.kopplungMax, Math.max(0, ivAbstand([iv], an) - ANKER_RAND_MS) / 60000 * R.anker);
    return c;
  };
  // Rangfolge „nachtruhe“: nachts außerhalb der Zeiträume nur, wenn es nicht anders geht; sonst fällt das Ziel weg
  const gesperrt = (v, travelMs, offset, t) => {
    if (streng || !R.nachtSperre) return false;
    const iv = sendIv(travelMs, offset, t);
    return ivAbstand(att.get(v.att).wunsch, iv) > 0 && nachtIv(iv);
  };
  // Laufzeit-Richtwerte (Dennis 11.11.2026, 2.1a und 2.2a): darüber nur, wenn sonst ein Ziel weniger geadelt würde oder die
  // Clean-Offs unter den Richtwert fielen; die Zuteilung maximiert zuerst die Zahl, die Kosten wählen dann die kürzeren
  const maxOffS = cfg.max_lauf_off_h > 0 ? cfg.max_lauf_off_h * 3600 : Infinity;
  const maxAgS = cfg.max_lauf_ag_h > 0 ? cfg.max_lauf_ag_h * 3600 : Infinity;
  // AG-Laufzeiten möglichst kurz (Dennis 15.12.2026 23:31): die Laufzeit wiegt über dem Bündeln (kopplungMax, blockMax) und
  // wächst überproportional, damit lieber zwei mittlere als ein sehr langer Train; unter „außerhalb der Zeiträume“. Weil die
  // Zuteilung ein Fluss über alle Ziele ist, bekommt ein Dorf, das als einziges ein Ziel schnell erreicht, dieses Ziel.
  const agKurz = !!cfg.ag_kurz;
  const agKurzKosten = trS => agKurz ? AG_KURZ_LIN * trS + trS * trS / AG_KURZ_QUAD : 0;
  // je Minute über der Grenze mehr als „lange Laufzeit zuerst“ je Minute gutschreibt (60), sonst nähme der Planer über der Grenze
  // die längste Off (Dennis 15.12.2026: Grenze 13 h ergab eine Off mit 31 h)
  const zuLangKosten = (trS, maxS) => trS > maxS ? ZU_LANG + Math.min(250000, (trS - maxS) / 60 * 150) : 0;
  const agFest = cfg.lauf_ag_art !== "richtwert" && maxAgS < Infinity;      // feste Obergrenze für AG-Trains
  // Ankerzeit: der Zeitpunkt, zu dem die meisten möglichen AGs (ohne AGs: Offs) des Angreifers losgehen könnten,
  // innerhalb der Wunschzeiträume bevorzugt. Die Zuteilung zieht die Befehle dorthin (Bündeln). AG-Dörfer sind knapp
  // und am wenigsten beweglich, deshalb richtet sich der Anker zuerst nach ihnen; nach der AG-Zuteilung wird er neu
  // aus den tatsächlichen Trains bestimmt (Abschnitt 2).
  const ankerAus = (a, nurOffs, zl) => {
    const ag = [], off = [];
    villages.forEach(v => {
      if (v.att !== a.id) return;
      zl.forEach(t => {
        if (t.assignee != null && t.assignee !== v.att) return;
        const d = dist(v, t);
        if (!nurOffs && v.nobles > 0 && v.rolleAG && d <= world.snob_max_dist + 1e-9 && !(agFest && travelS(world, "snob", d) > maxAgS)) ag.push(sendIv(travelS(world, "snob", d) * 1000, offsetErstesAG(clean), t));
        if (v.offHier) off.push(sendIv(travelS(world, "ram", d) * 1000, 0, t));
      });
    });
    return dichtesterPunkt(ag.length ? ag : off, a.wunsch);
  };
  if (!streng) att.forEach(a => { const p = ankerAus(a, false, ziele); if (p != null) anker.set(a.id, p); });

  const gapSicher = cfg.min_send_gap_s * 1000 + 500;
  const kollidiert = (a, liste) => liste.some(b => b.att === a.att && Math.abs(b.rel - a.rel) < gapSicher);
  const verboten = new Set();               // Kanten Dorf:Ziel ohne gemeinsame Ankunftszeit mit den übrigen AGs
  // Gruppen eines Ziels in Ankunftsreihenfolge: längste Laufzeit zuerst
  const ordne = (t, gruppen) => gruppen.slice().sort((a, b) =>
    travelS(world, "snob", dist(b.v, t)) - travelS(world, "snob", dist(a.v, t)) || a.v.id - b.v.id);
  // gemeinsame Blockbeginne der AGs eines Ziels
  const agJoint = (t, gruppen, nClean) => {
    let s = ankunftVon(t), off = offsetErstesAG(nClean);
    ordne(t, gruppen).forEach(g => {
      s = ivIntersect(s, tset(g.v, travelS(world, "snob", dist(g.v, t)) * 1000, off, t));
      off += (g.n - 1) * world.attack_gap_ms + cfg.gap_ag_ms;
    });
    return s;
  };

  // Abschickvorgänge der AG-Gruppen eines Ziels relativ zum Blockbeginn
  const agAktionen = (t, gruppen, nClean) => {
    const out = [];
    let off = offsetErstesAG(nClean);
    ordne(t, gruppen).forEach(g => {
      out.push({att: g.v.att, rel: off - travelS(world, "snob", dist(g.v, t)) * 1000, g});
      off += (g.n - 1) * world.attack_gap_ms + cfg.gap_ag_ms;
    });
    return out;
  };

  function agZuteilen() {
    const z = agZuteilenGanz();
    if (!gemischt) return z;
    // Rest: je Dorf die AGs, die nach den ganzen Trains übrig sind
    const rest = new Map(agVillages.map(v => [v.id, v.nobles]));
    z.zuteilung.forEach(gr => gr.forEach(g => rest.set(g.v.id, rest.get(g.v.id) - g.n)));
    const offen = z.aktiv.filter(t => !z.zuteilung.has(t.id)), quellen = agVillages.filter(v => rest.get(v.id) > 0);
    if (!offen.length || !quellen.length) return z;
    const S = 0, T = 1, vBase = 2, tBase = 2 + quellen.length;
    const fl = new Fluss(tBase + offen.length);
    const kanten = [];
    quellen.forEach((v, i) => fl.add(S, vBase + i, rest.get(v.id), 0));
    offen.forEach((t, j) => {
      fl.add(tBase + j, T, k, 0);
      quellen.forEach((v, i) => {
        if (t.assignee != null && t.assignee !== v.att) return;
        if (verboten.has(v.id + ":" + t.id)) return;
        const d = dist(v, t);
        if (d > world.snob_max_dist + 1e-9) return;
        const tr = travelS(world, "snob", d);
        if (agFest && tr > maxAgS) return;
        if (!tset(v, tr * 1000, offsetErstesAG(clean), t).length) return;
        if (gesperrt(v, tr * 1000, offsetErstesAG(clean), t)) return;
        let cost = (agKurz ? rng() * 60 : rng() * 3600) + tr / 10;
        if (knappOffs && v.offHier) cost += 3600;
        cost += zeitKosten(v, tr * 1000, offsetErstesAG(clean), t) + zuLangKosten(tr, maxAgS) + agKurzKosten(tr);
        kanten.push({e: fl.add(vBase + i, tBase + j, Math.min(k, rest.get(v.id)), Math.round(cost)), v, t});
      });
    });
    fl.run(S, T);
    kanten.forEach(({e, v, t}) => {
      if (e.flow <= 0) return;
      if (!z.zuteilung.has(t.id)) z.zuteilung.set(t.id, []);
      z.zuteilung.get(t.id).push({v, n: e.flow, pala: false});
    });
    return z;
  }
  function agZuteilenGanz() {
    const aktiv = ziele.filter(t => !ausgeschlossen.has(t.id));
    const S = 0, T = 1, vBase = 2, tBase = 2 + agVillages.length;
    const fl = new Fluss(tBase + aktiv.length);
    const kanten = [];
    agVillages.forEach((v, i) => fl.add(S, vBase + i, form === "ganz" ? zuegeAus(v) : v.nobles, 0));
    aktiv.forEach((t, j) => {
      fl.add(tBase + j, T, form === "ganz" ? 1 : k, 0);
      agVillages.forEach((v, i) => {
        if (t.assignee != null && t.assignee !== v.att) return;
        if (form === "ganz" && v.nobles < kVon(v)) return;
        if (verboten.has(v.id + ":" + t.id)) return;
        const d = dist(v, t);
        if (d > world.snob_max_dist + 1e-9) return;
        const tr = travelS(world, "snob", d);
        if (agFest && tr > maxAgS) return;                                   // AG-Laufzeit über der festen Grenze
        if (!tset(v, tr * 1000, offsetErstesAG(clean), t).length) return;
        if (gesperrt(v, tr * 1000, offsetErstesAG(clean), t)) return;
        let cost = form === "ganz" ? tr + rng() * 60 : (agKurz ? rng() * 60 : rng() * 3600) + tr / 10;
        if (knappOffs && v.offHier && form !== "einzeln") cost += 3600;       // Off-Dörfer behalten ihre Off als Clean-Off
        cost += zeitKosten(v, tr * 1000, offsetErstesAG(clean), t) + zuLangKosten(tr, maxAgS) + agKurzKosten(tr);
        kanten.push({e: fl.add(vBase + i, tBase + j, form === "ganz" ? 1 : Math.min(capJeDorf, v.nobles), Math.round(cost)), v, t});
      });
    });
    fl.run(S, T);
    const zuteilung = new Map();
    kanten.forEach(({e, v, t}) => {
      if (e.flow <= 0) return;
      if (!zuteilung.has(t.id)) zuteilung.set(t.id, []);
      zuteilung.get(t.id).push({v, n: form === "ganz" ? kVon(v) : e.flow, pala: form === "ganz" && !!v.pala});
    });
    return {aktiv, zuteilung};
  }

  const agFehlt = new Map(), offFehlt = new Map();      // Ziel → fehlende AGs oder Clean-Offs (Bilanz, 12.11.2026)
  let z1 = null;
  // Zeiten nachjustieren: AG-Trains wie im vorigen Plan (Dörfer, die es nicht mehr gibt, fallen weg)
  const fest = input.fest || null;
  if (fest) {
    const aktiv = ziele.filter(t => !ausgeschlossen.has(t.id)), zuteilung = new Map();
    aktiv.forEach(t => {
      const f = fest.ag && fest.ag[t.id], gr = f ? f.trains.map(g => ({v: vById.get(g.v), n: g.n, pala: !!g.pala})).filter(g => g.v) : [];
      if (gr.length) zuteilung.set(t.id, gr); else ausgeschlossen.set(t.id, "im nachjustierten Plan nicht geadelt");
    });
    z1 = {aktiv, zuteilung};
  }
  for (let runde = 0; runde < (fest ? 0 : 400); runde++) {
    z1 = agZuteilen();
    const teil = [];
    z1.aktiv.forEach(t => {
      const g = z1.zuteilung.get(t.id) || [];
      const n = g.reduce((s, x) => s + x.n, 0);
      if (!n) { ausgeschlossen.set(t.id, "kein freies AG in Reichweite und Abschickzeitraum" + (agFest ? " (AG-Laufzeit höchstens " + fmtStd(cfg.max_lauf_ag_h) + " h)" : "")); agFehlt.set(t.id, k); }
      else if (form === "ganz" && !gemischt ? !g.length : n < (g.length === 1 && g[0].pala ? PALA_AGS : k)) teil.push({t, n});
    });
    // Unvollständige Ziele einzeln streichen (das mit den wenigsten AGs), damit die übrigen ihre AGs bekommen
    if (teil.length) {
      teil.sort((a, b) => a.n - b.n || a.t.id - b.t.id);
      ausgeschlossen.set(teil[0].t.id, "zu wenige freie AGs aus " + (form === "ganz" && !gemischt ? "einem Dorf" : "verschiedenen Dörfern") + " in Reichweite");
      agFehlt.set(teil[0].t.id, k - teil[0].n);
      continue;
    }
    // AGs aus verschiedenen Dörfern brauchen eine gemeinsame Ankunftszeit; sonst die Kante des Ausreißers sperren
    // ebenso zwei Gruppen eines Angreifers, die im Mindestabstand abgeschickt werden müssten
    const zuDicht = t => {
      const akt = agAktionen(t, z1.zuteilung.get(t.id), clean);
      for (let i = 0; i < akt.length; i++) for (let j = i + 1; j < akt.length; j++)
        if (akt[i].att === akt[j].att && Math.abs(akt[i].rel - akt[j].rel) < gapSicher) return akt[j].g;
      return null;
    };
    const schlecht = z1.aktiv.filter(t => z1.zuteilung.has(t.id) && !ausgeschlossen.has(t.id) &&
                                     (!agJoint(t, z1.zuteilung.get(t.id), clean).length || zuDicht(t)));
    if (!schlecht.length) break;
    schlecht.forEach(t => {
      const dicht = zuDicht(t);
      if (dicht) { verboten.add(dicht.v.id + ":" + t.id); return; }
      const gr = z1.zuteilung.get(t.id);
      let sperre = gr[0], best = -1;
      gr.forEach(g => {
        const rest = gr.filter(x => x !== g);
        const n = rest.length ? agJoint(t, rest, clean).reduce((s, x) => s + x[1] - x[0] + 1, 0) : 0;
        if (n > best) { best = n; sperre = g; }
      });
      verboten.add(sperre.v.id + ":" + t.id);
    });
  }

  /* ---- 2. Trains bilden, Train mit Off markieren ---- */
  const trains = new Map();                  // Ziel-ID → [{v, n, carriesOff}]
  const offImTrain = new Set();
  const zielListe = ziele.filter(t => !ausgeschlossen.has(t.id) && z1.zuteilung.has(t.id));
  zielListe.forEach(t => {
    const gruppen = ordne(t, z1.zuteilung.get(t.id).map(x => ({v: x.v, n: x.n, carriesOff: false, pala: !!x.pala})));
    gruppen.forEach(g => {
      if (g.v.offHier && g.n >= 2 && form !== "einzeln" && !offImTrain.has(g.v.id)) { g.carriesOff = true; offImTrain.add(g.v.id); }
    });
    trains.set(t.id, gruppen);
  });
  // Abschick-Intervalle der Trains je Spieler (für die Clean-Offs: in die Nähe der eigenen Trains bündeln)
  const trainIvs = new Map();
  zielListe.forEach(t => trains.get(t.id).forEach(g => {
    if (!trainIvs.has(g.v.att)) trainIvs.set(g.v.att, []);
    trainIvs.get(g.v.att).push(sendIv(travelS(world, "snob", dist(g.v, t)) * 1000, offsetErstesAG(clean), t));
  }));
  // Anker neu: aus den Abschickzeiten der zugeteilten Trains, ohne Trains aus den Offs zu den verbliebenen Zielen
  if (!streng) att.forEach(a => {
    const ivs = [];
    zielListe.forEach(t => trains.get(t.id).forEach(g => { if (g.v.att === a.id) ivs.push(sendIv(travelS(world, "snob", dist(g.v, t)) * 1000, offsetErstesAG(clean), t)); }));
    const p = ivs.length ? dichtesterPunkt(ivs, a.wunsch) : ankerAus(a, true, zielListe);
    if (p != null) anker.set(a.id, p); else anker.delete(a.id);
  });

  /* ---- 3. Clean-Offs ---- */
  const cleanPool = () => villages.filter(v => v.offHier && !offImTrain.has(v.id) && !v.verplant);
  const cleanOffs = new Map(zielListe.map(t => [t.id, []]));
  // Ankunftszeiten der AGs eines Ziels (für die Prüfung, ob eine Clean-Off dazu passt)
  const agSet = (t, nClean) => {
    let s = ankunftVon(t), off = offsetErstesAG(nClean);
    trains.get(t.id).forEach(g => {
      s = ivIntersect(s, tset(g.v, travelS(world, "snob", dist(g.v, t)) * 1000, off, t));
      off += (g.n - 1) * world.attack_gap_ms + cfg.gap_ag_ms;
    });
    return s;
  };
  // Clean-Off vor dem ersten AG abgeschickt? Unabhängig von der Ankunftszeit.
  const offZuerst = (o, t, pos, nClean) => {
    let off = offsetErstesAG(nClean), frueh = Infinity;
    trains.get(t.id).forEach(g => {
      frueh = Math.min(frueh, off - travelS(world, "snob", dist(g.v, t)) * 1000);
      off += (g.n - 1) * world.attack_gap_ms + cfg.gap_ag_ms;
    });
    const sendeOff = pos * cfg.gap_clean_ms - travelS(world, "ram", dist(o, t)) * 1000;
    return sendeOff + cfg.off_first_lead_s * 1000 <= frueh;
  };
  // Off von einem Spieler, der auf dieses Ziel keinen Train schickt; „stark“: er oder ein Spieler mit Train dort will unter sich bleiben
  const fremdAuf = (o, t) => !trains.get(t.id).some(g => g.v.att === o.att);
  // „stark“ für alle (Konfig clean_eigene, Dennis 13.11.2026) gilt für die Kosten; freie Offs zuerst aufs eigene Ziel nur mit dem Häkchen je Spieler
  const starkBetroffen = (o, t) => cfg.clean_eigene === "stark" || att.get(o.att).stark || trains.get(t.id).some(g => att.get(g.v.att).stark);
  // Blockbeginne, zu denen alle AGs eines Ziels in den Abschickzeiträumen ihrer Spieler losgehen (leer: geht nicht)
  const agInnenJe = new Map();
  const agInnen = (t, nClean) => {
    const key = t.id + ":" + nClean;
    if (!agInnenJe.has(key)) {
      let s = ankunftVon(t), off = offsetErstesAG(nClean);
      (trains.get(t.id) || []).forEach(g => {
        const w = att.get(g.v.att).wunsch;
        s = ivIntersect(s, zeitBasis(AZ(t), abNach(g.v, w.length ? w : att.get(g.v.att).fenster), travelS(world, "snob", dist(g.v, t)) * 1000, off));
        off += (g.n - 1) * world.attack_gap_ms + cfg.gap_ag_ms;
      });
      agInnenJe.set(key, s);
    }
    return agInnenJe.get(key);
  };
  // Abschickzeiten relativ zum Blockbeginn, wenn die Off o an Stelle pos dazukommt, mit den gestaffelten Ankünften (bis zu
  // 15 min vor dem Train, das entscheidet über „selbe Sitzung“): {rel der neuen Off, übrige Befehle des Blocks}
  const relMit = (o, t, pos, nClean) => {
    const liste = (cleanOffs.get(t.id) || []).slice(0, pos).concat([o]);
    const offs = cleanOffsets(t, liste, agSet(t, nClean));
    const r = (x, i) => offs[i] - travelS(world, "ram", dist(x, t)) * 1000;
    return {rel: r(o, pos), andere: agAktionen(t, trains.get(t.id), nClean).concat(liste.slice(0, pos).map((x, i) => ({att: x.att, rel: r(x, i)})))};
  };
  const langZuerst = cfg.clean_lauf !== "kurz" && cfg.zeit_rangfolge !== "laufzeit";
  const staffelMaxS = Math.max(0, +cfg.off_staffel_max || 0) * 60;
  // Nachbardörfer aufs selbe Ziel (Dennis 05.12.2026 02:59): Laufzeitunterschied zur nächsten Off desselben Spielers, die das
  // Ziel schon hat (Plätze vor pos), über der Staffelspanne; ähnliche Laufzeit heißt, beide gehen zusammen los (die Staffel
  // gleicht bis off_staffel_max aus). 0 für die erste Off eines Spielers auf dem Ziel. Bei der Wahl einer Off zählt der Wert
  // gegenüber der am besten passenden Off desselben Spielers (buendelRel), damit er nicht Offs anderer Spieler vorzieht.
  const buendelK = (o, t, pos, liste) => {
    if (!langZuerst || streng || pos < 1) return 0;
    const trO = travelS(world, "ram", dist(o, t));
    let d = Infinity;
    (liste || cleanOffs.get(t.id) || []).forEach((x, i) => { if (i < pos && x !== o && x.att === o.att) d = Math.min(d, Math.abs(travelS(world, "ram", dist(x, t)) - trO)); });
    return d < Infinity ? Math.min(BUENDEL_ZIEL_MAX, Math.max(0, d - staffelMaxS) / 60 * BUENDEL_ZIEL_MIN) : 0;
  };
  const buendelMin = (t, liste) => liste.reduce((c, o, i) => c + buendelK(o, t, i, liste), 0) / BUENDEL_ZIEL_MIN * BUENDEL_TAUSCH_MIN;
  const buendelRel = (kand, t, pos) => {
    const k = new Map(kand.map(o => [o, buendelK(o, t, pos)])), min = new Map();
    k.forEach((c, o) => { if (!min.has(o.att) || c < min.get(o.att)) min.set(o.att, c); });
    return o => k.has(o) ? k.get(o) - min.get(o.att) : 0;
  };
  const eigeneMaxJe = new Map();
  const eigeneMaxS = t => {
    if (!eigeneMaxJe.has(t.id)) {
      const sp = new Set((trains.get(t.id) || []).map(g => g.v.att));
      let m = 0;
      villages.forEach(v => { if (sp.has(v.att) && v.offHier) m = Math.max(m, travelS(world, "ram", dist(v, t))); });
      eigeneMaxJe.set(t.id, m);
    }
    return eigeneMaxJe.get(t.id);
  };
  // ohneZufall: ohne den Zufallsanteil und ohne Zufallszahl (Bewertung beim Tauschen, die Folge der Zufallszahlen bleibt)
  const offKosten = (o, t, pos, nClean, ohneZufall) => {
    const trO = travelS(world, "ram", dist(o, t));
    let c = (langZuerst ? Math.max(0, LANG_BASIS_S - trO) : trO) + (ohneZufall ? 0 : rng() * 60) + zuLangKosten(trO, maxOffS);
    // „lang“ zieht keine Offs anderer Spieler heran, nur weil sie weiter weg stehen: eine Off eines Spielers ohne Train auf
    // dieses Ziel bekommt höchstens so viel Vorsprung wie die weiteste Off der Spieler mit Train dort (Clean-Offs vom Spieler
    // des Trains, Dennis 12.11.2026)
    if (langZuerst && fremdAuf(o, t)) c += Math.max(0, trO - eigeneMaxS(t));
    // Abschickzeitraum vor eigenen Offs (Dennis 12.11.2026 20:52): passt die Off zu den AGs dieses Ziels nur außerhalb der
    // Zeiträume ihres Spielers, zählt sie wie „außerhalb“; dann nimmt lieber ein anderer Spieler das Ziel, der es im
    // Zeitraum schafft, und diese Off geht auf ein anderes Ziel
    if (!streng) {
      const w = att.get(o.att).wunsch, tr = travelS(world, "ram", dist(o, t)) * 1000;
      if (w.length && ivAbstand(w, sendIv(tr, pos * cfg.gap_clean_ms, t)) === 0 && !ivIntersect(agSet(t, nClean), zeitBasis(AZ(t), abNach(o, w), tr, pos * cfg.gap_clean_ms)).length) c += R.ausFlow;
    }
    if (cfg.off_first && !offZuerst(o, t, pos, nClean) && !(R.offEine !== false && (cleanOffs.get(t.id) || []).some((x, i) => i < pos && offZuerst(x, t, i, nClean)))) c += R.offZuerst;
    // Stark bündeln (03.12.2026): können die AGs dieses Ziels in den Zeiträumen ihrer Spieler losgehen, aber nicht zusammen mit
    // dieser Off in ihrem Zeitraum, müsste einer von beiden hinaus; zählt wie ein Befehl außerhalb. So bekommen nahe AGs nahe
    // Offs und weite Offs gehen zu weiten AGs, statt dass eine weite Off die Ankunft so spät legt, dass das AG außerhalb startet.
    if (R.block && !streng) {
      // mit der gestaffelten Ankunft dieser Off (bis zu 15 min vor dem Train), sonst wirkt sie bis zu 15 min zu spät
      const agIn = agInnen(t, nClean), w = att.get(o.att).wunsch, tr = travelS(world, "ram", dist(o, t)) * 1000;
      if (agIn.length && w.length && !ivIntersect(agIn, zeitBasis(AZ(t), abNach(o, w), tr, relMit(o, t, pos, nClean).rel + tr)).length) c += R.ausFlow;
    }
    // Clean-Offs möglichst vom Spieler, der den Train schickt: dann timt er alles selbst (Dennis 15:00, niedrige Priorität:
    // unter „Off vor AG“ und dem Bündeln, über den Laufzeiten)
    if (fremdAuf(o, t)) {
      c += cfg.clean_eigene === "nachrang" ? R.fremdNach : R.fremdVor;
      if (starkBetroffen(o, t)) c += R.stark;
    }
    c += zeitKosten(o, travelS(world, "ram", dist(o, t)) * 1000, pos * cfg.gap_clean_ms, t);
    // Bündeln: Abstand der Abschickzeit zu den Trains desselben Spielers, egal für welches Ziel. Bis 03.11. zählte nur der
    // Train dieses Ziels; das schob Clean-Offs zu fremden Spielern, ohne eine Sitzung zu sparen.
    if (!streng && trainIvs.has(o.att)) {
      const iv = sendIv(travelS(world, "ram", dist(o, t)) * 1000, pos * cfg.gap_clean_ms, t);
      const d = Math.min(...trainIvs.get(o.att).map(x => ivAbstand([x], iv)));
      c += Math.min(R.kopplungMax, Math.max(0, d - SITZUNG_PAUSE_MS) / 60000 * R.anker);
    }
    return Math.round(c);
  };
  const passt = (o, t, pos, nClean, basis) => {
    const ao = att.get(o.att);
    if (ao.cleanModus === "beitrag" && (cleanOffs.get(t.id) || []).filter(x => x.att === o.att).length >= ao.cleanN) return false;
    if (gesperrt(o, travelS(world, "ram", dist(o, t)) * 1000, pos * cfg.gap_clean_ms, t)) return false;
    // Rangfolge „sitzungen“: weitere Clean-Offs nur, wenn sie in die Sitzung des Angreifers passen
    if (pos > 0 && R.fuellNurAnker && !streng && anker.has(o.att) &&
        ivAbstand([sendIv(travelS(world, "ram", dist(o, t)) * 1000, pos * cfg.gap_clean_ms, t)], anker.get(o.att)) > ANKER_RAND_MS) return false;
    const rel = {att: o.att, rel: pos * cfg.gap_clean_ms - travelS(world, "ram", dist(o, t)) * 1000};
    const vorhanden = agAktionen(t, trains.get(t.id), nClean).concat((cleanOffs.get(t.id) || []).map((x, i) =>
      ({att: x.att, rel: i * cfg.gap_clean_ms - travelS(world, "ram", dist(x, t)) * 1000})));
    if (kollidiert(rel, vorhanden)) return false;
    const s = tset(o, travelS(world, "ram", dist(o, t)) * 1000, pos * cfg.gap_clean_ms, t);
    return ivIntersect(basis || agSet(t, nClean), s).length > 0;
  };

  if (fest) zielListe.forEach(t => {
    const f = fest.ag && fest.ag[t.id];
    cleanOffs.set(t.id, (f ? f.clean : []).map(c => { const o = vById.get(c.v); if (!o) return null; o.verplant = true; o.zusatz = !!c.zusatz; o.zusatzStreng = !!c.streng; return o; }).filter(Boolean));
  });
  for (let runde = 0; runde < (fest ? 0 : 20); runde++) {
    // Runde 1: jedem Ziel eine Clean-Off, so viele Ziele wie möglich
    const offen = zielListe.filter(t => trains.has(t.id) && !cleanOffs.get(t.id).length);
    if (!offen.length) break;
    const pool = cleanPool();
    const S = 0, T = 1, oBase = 2, tBase = 2 + pool.length;
    const fl = new Fluss(tBase + offen.length);
    const kanten = [];
    pool.forEach((o, i) => fl.add(S, oBase + i, 1, 0));
    offen.forEach((t, j) => {
      fl.add(tBase + j, T, 1, 0);
      pool.forEach((o, i) => { if (passt(o, t, 0, clean)) kanten.push({e: fl.add(oBase + i, tBase + j, 1, offKosten(o, t, 0, clean)), o, t}); });
    });
    fl.run(S, T);
    kanten.forEach(({e, o, t}) => { if (e.flow > 0) { cleanOffs.get(t.id).push(o); o.verplant = true; } });
    const ohne = offen.filter(t => !cleanOffs.get(t.id).length);
    if (!ohne.length) break;
    // Ziele ohne Clean-Off sind nicht adelbar; ihre AGs werden frei. Trägt ihr Train eine Off, wird sie zur Clean-Off
    // für ein anderes Ziel, deshalb dann nur dieses eine Ziel streichen und neu zuteilen.
    const mitOff = ohne.filter(t => trains.get(t.id).some(g => g.carriesOff));
    (mitOff.length ? [mitOff[mitOff.length - 1]] : ohne).forEach(t => {
      ausgeschlossen.set(t.id, agSet(t, clean).length ? "keine freie Clean-Off in Reichweite und Abschickzeitraum" : "AGs ohne gemeinsame Ankunftszeit");
      if (agSet(t, clean).length) offFehlt.set(t.id, 1);
      trains.get(t.id).forEach(g => { if (g.carriesOff) offImTrain.delete(g.v.id); });
      trains.delete(t.id);
    });
    if (!mitOff.length) break;
  }
  // Runde 2: bis zum Richtwert auffüllen, reihum. Richtwert je Ziel: „eigene“ beim Spieler des ersten Trains, sonst die Konfig
  const richtwert = t => {
    const tr = trains.get(t.id), a = tr && tr.length ? att.get(tr[0].v.att) : null;
    // Zahl je Ziel geht vor (Dennis 11.12.2026 01:13), dann „eigene“ beim Spieler, dann die Konfig
    if (+t.clean >= 1) return Math.min(10, Math.round(+t.clean));
    return a && a.cleanModus === "eigene" ? Math.max(1, a.cleanN) : clean;
  };
  // Train mit voller Off (Off splitten bei ganzen Trains): die Off kommt mit dem AG an. Variante „weniger Clean-Offs“ (Dennis
  // 03.12.2026 12:20): diese Ziele bekommen die knappen Clean-Offs zuletzt und zählen mit einer weniger als erfüllt
  const traegtOff = t => (trains.get(t.id) || []).some(g => g.carriesOff);
  const knappArt = cfg.clean_pflicht ? "weniger_ziele" : cfg.clean_knapp;
  const richtwertEff = t => knappArt === "weniger_offs" && traegtOff(t) ? Math.max(1, richtwert(t) - 1) : richtwert(t);
  const auffuellen = () => {
    const posMax = Math.max(3, ...zielListe.map(richtwert));   // Zahl je Ziel bis 10 (Dennis 11.12.2026 01:13)
    for (let pos = 1; pos < posMax; pos++) {
      // „lang“ (05.12.2026): je Platz alle Ziele zugleich (Fluss) statt reihum, so bekommt jedes Ziel die Off, deren Laufzeit am
      // besten zu seinen Offs passt (Nachbardörfer), ohne dass ein früher drangenommenes Ziel sie einem anderen wegnimmt; Ziele
      // mit Off im Train bei „weniger_offs“ zuletzt (Aufschlag, wenn die Offs nicht für alle reichen)
      if (langZuerst) {
        const offen = zielListe.filter(t => trains.has(t.id) && cleanOffs.get(t.id).length === pos && pos < richtwert(t));
        if (!offen.length) continue;
        const pool = cleanPool(), Q = 0, Z = 1, oBase = 2, tBase = 2 + pool.length, fl = new Fluss(tBase + offen.length), kanten = [];
        pool.forEach((o, i) => fl.add(Q, oBase + i, 1, 0));
        offen.forEach((t, j) => {
          fl.add(tBase + j, Z, 1, 0);
          let basis = agSet(t, pos + 1);
          cleanOffs.get(t.id).forEach((o, i) => { basis = ivIntersect(basis, tset(o, travelS(world, "ram", dist(o, t)) * 1000, i * cfg.gap_clean_ms, t)); });
          const auf = knappArt === "weniger_offs" && traegtOff(t) ? R.ausFlow : 0;
          const kand = pool.map((o, i) => ({o, i})).filter(({o}) => passt(o, t, pos, pos + 1, basis)), bk = buendelRel(kand.map(x => x.o), t, pos);
          kand.forEach(({o, i}) => kanten.push({e: fl.add(oBase + i, tBase + j, 1, offKosten(o, t, pos, pos + 1) + Math.round(bk(o)) + auf), o, t}));
        });
        fl.run(Q, Z);
        kanten.forEach(({e, o, t}) => { if (e.flow > 0) { cleanOffs.get(t.id).push(o); o.verplant = true; } });
        continue;
      }
      zielListe.filter(t => trains.has(t.id)).map(t => ({t, r: rng()}))
        .sort((a, b) => (knappArt === "weniger_offs" ? traegtOff(a.t) - traegtOff(b.t) : 0) || a.r - b.r).map(x => x.t).forEach(t => {
        const liste = cleanOffs.get(t.id);
        if (liste.length !== pos || pos >= richtwert(t)) return;
        let basis = agSet(t, pos + 1);
        liste.forEach((o, i) => { basis = ivIntersect(basis, tset(o, travelS(world, "ram", dist(o, t)) * 1000, i * cfg.gap_clean_ms, t)); });
        let best = null, bc = Infinity;
        cleanPool().forEach(o => {
          if (!passt(o, t, pos, pos + 1, basis)) return;
          const c = offKosten(o, t, pos, pos + 1);
          if (c < bc) { bc = c; best = o; }
        });
        if (best) { liste.push(best); best.verplant = true; }
      });
    }
  };
  if (!fest) auffuellen();
  // Zu wenige Offs: der Spieler wählt, ob Ziele unter dem Richtwert bleiben oder Ziele wegfallen (Dennis 16:48)
  const unterRichtwert = () => zielListe.filter(t => trains.has(t.id) && cleanOffs.get(t.id).length < richtwertEff(t));
  const knapp = {unterRichtwert: unterRichtwert().length, gestrichen: 0};
  if (knappArt === "weniger_ziele" && !fest) {
    for (let unter = unterRichtwert(); unter.length; unter = unterRichtwert()) {
      unter.sort((a, b) => cleanOffs.get(a.id).length - cleanOffs.get(b.id).length || a.id - b.id);
      const weg = unter[0];
      ausgeschlossen.set(weg.id, "zu wenige Offs für " + richtwert(weg) + " Clean-Offs je Ziel (Variante weniger Ziele)");
      offFehlt.set(weg.id, richtwert(weg) - cleanOffs.get(weg.id).length);
      cleanOffs.get(weg.id).forEach(o => { o.verplant = false; });
      cleanOffs.set(weg.id, []);
      trains.get(weg.id).forEach(g => { if (g.carriesOff) offImTrain.delete(g.v.id); });
      trains.delete(weg.id);
      knapp.gestrichen++;
      auffuellen();
    }
  }
  const geadelt = zielListe.filter(t => trains.has(t.id) && cleanOffs.get(t.id).length);
  geadelt.forEach(t => {
    const n = cleanOffs.get(t.id).length, k = richtwertEff(t);
    if (n < k) warnings.push({art: "richtwert", ziel: t.id, text: "Ziel " + t.x + "|" + t.y + ": " + n + " statt " + k + " Clean-Offs" + (k < richtwert(t) ? " (plus der Off im Train)" : "")});
  });

  /* ---- 3b. Off-Ziele (Dennis 14.11.2026 00:33, Antworten 00:40): Ziele nur für Offs, meist reine Off-Pläne. Zahl je Ziel
     (1b), nach den Clean-Offs der AG-Ziele und vor den übrigen Offs (2a), mehrere Offs gestaffelt wie vor einem AG (3a), das
     Off-Ziel selbst ohne Fakes (4b; der Besitzer wird Zielspieler, das regelt die Seite). Zugeordnet: nur Offs dieses Spielers. */
  const agIds = new Set(ziele.map(t => t.id)), offZielListe = [];
  (input.offTargets || []).forEach(t => {
    if (!t || t.id == null || agIds.has(t.id) || offZielListe.some(x => x.id === t.id)) return;
    offZielListe.push(Object.assign({}, t, {soll: Math.max(1, Math.min(20, Math.round(+t.n || 1))),
      assignee: t.assignee != null && att.has(t.assignee) ? t.assignee : null}));
  });
  const offZielIds = new Set(offZielListe.map(t => t.id));
  const offZielOffs = new Map(offZielListe.map(t => [t.id, []]));
  const offZielPasst = (o, t, pos, basis) => {
    if (t.assignee != null && o.att !== t.assignee) return false;
    const tr = travelS(world, "ram", dist(o, t)) * 1000;
    if (gesperrt(o, tr, pos * cfg.gap_clean_ms, t)) return false;
    const vorhanden = offZielOffs.get(t.id).map((x, i) => ({att: x.att, rel: i * cfg.gap_clean_ms - travelS(world, "ram", dist(x, t)) * 1000}));
    if (kollidiert({att: o.att, rel: pos * cfg.gap_clean_ms - tr}, vorhanden)) return false;
    return ivIntersect(basis, tset(o, tr, pos * cfg.gap_clean_ms, t)).length > 0;
  };
  const offZielKosten = (o, t, pos) => {
    const trS = travelS(world, "ram", dist(o, t));
    return Math.round(trS + rng() * 60 + zuLangKosten(trS, maxOffS) + zeitKosten(o, trS * 1000, pos * cfg.gap_clean_ms, t));
  };
  const offZielBasis = t => offZielOffs.get(t.id).reduce((b, o, i) => ivIntersect(b, tset(o, travelS(world, "ram", dist(o, t)) * 1000, i * cfg.gap_clean_ms, t)), ankunftVon(t));
  if (fest) offZielListe.forEach(t => offZielOffs.set(t.id, ((fest.offziel || {})[t.id] || []).map(id => { const o = vById.get(id); if (o) o.verplant = true; return o; }).filter(Boolean)));
  else if (offZielListe.length) {
    // erste Off je Ziel: so viele Ziele wie möglich (Fluss), dann reihum bis zur Zahl je Ziel
    const pool = cleanPool();
    const Q = 0, Z = 1, oBase = 2, tBase = 2 + pool.length, fl = new Fluss(tBase + offZielListe.length), kanten = [];
    pool.forEach((o, i) => fl.add(Q, oBase + i, 1, 0));
    offZielListe.forEach((t, j) => {
      fl.add(tBase + j, Z, 1, 0);
      pool.forEach((o, i) => { if (offZielPasst(o, t, 0, ankunftVon(t))) kanten.push({e: fl.add(oBase + i, tBase + j, 1, offZielKosten(o, t, 0)), o, t}); });
    });
    fl.run(Q, Z);
    kanten.forEach(({e, o, t}) => { if (e.flow > 0) { offZielOffs.get(t.id).push(o); o.verplant = true; } });
    for (let pos = 1; pos < 20; pos++) {
      let neu = 0;
      offZielListe.map(t => ({t, r: rng()})).sort((a, b) => a.r - b.r).map(x => x.t).forEach(t => {
        const liste = offZielOffs.get(t.id);
        if (liste.length !== pos || pos >= t.soll) return;
        const basis = offZielBasis(t);
        let best = null, bc = Infinity;
        cleanPool().forEach(o => { if (!offZielPasst(o, t, pos, basis)) return; const c = offZielKosten(o, t, pos); if (c < bc) { bc = c; best = o; } });
        if (best) { liste.push(best); best.verplant = true; neu++; }
      });
      if (!neu) break;
    }
    // mehr Rammen zuerst (wie bei den Clean-Offs), wenn die Reihe zeitlich passt
    offZielListe.forEach(t => {
      const liste = offZielOffs.get(t.id);
      const neu = liste.slice().sort((p, q) => ((q.units && q.units.ram) || 0) - ((p.units && p.units.ram) || 0));
      if (neu.some((o, i) => o !== liste[i]) && neu.reduce((b, o, i) => ivIntersect(b, tset(o, travelS(world, "ram", dist(o, t)) * 1000, i * cfg.gap_clean_ms, t)), ankunftVon(t)).length)
        offZielOffs.set(t.id, neu);
      const n = offZielOffs.get(t.id).length;
      if (n < t.soll) warnings.push({art: "offziel", ziel: t.id, text: "Off-Ziel " + t.x + "|" + t.y + ": " + n + " statt " + t.soll + (t.soll === 1 ? " Off" : " Offs") +
        (t.assignee != null ? " (nur von " + att.get(t.assignee).name + ")" : "") + (offPool
          ? ", keine weitere freie Off, die zu Abschickzeitraum und Ankunft passt"
          : ", kein Dorf als Off verfügbar (Teilnahme „Offs“ oder Off-Auswahl in Abschnitt 2)")});
    });
  }

  /* ---- 4. Übrige Offs ---- */
  // nie ein eigenes Dorf (Dennis 08.12.2026 16:27: Fakes auf eigene Dörfer, wenn die Kartendaten noch den alten Besitzer zeigen)
  const eigeneXY = new Set((input.attackers || []).flatMap(a => a.villages.map(v => v.x + "|" + v.y)));
  const eigeneFakeziele = (input.fakeTargets || []).filter(t => eigeneXY.has(t.x + "|" + t.y));
  if (eigeneFakeziele.length) warnings.push({art: "fake", text: eigeneFakeziele.length + " Fakeziele sind eigene Dörfer und entfallen (" +
    eigeneFakeziele.slice(0, 8).map(t => t.x + "|" + t.y).join(", ") + (eigeneFakeziele.length > 8 ? ", …" : "") + "); die Kartendaten zeigen dort noch den alten Besitzer. Für mehr Fakes weitere Fakeziele wählen"});
  const fakeZiele = (input.fakeTargets || []).filter(t => !offZielIds.has(t.id) && !eigeneXY.has(t.x + "|" + t.y)).map(t => Object.assign({}, t, {pflicht: true}));
  ziele.forEach(t => { if (!trains.has(t.id) && !fakeZiele.some(f => f.id === t.id)) fakeZiele.push(Object.assign({}, t, {pflicht: true, warAG: true})); });
  const restZiele = [];
  if (fest) (fest.rest || []).forEach(([vid, tid]) => { const o = vById.get(vid), t = fakeZiele.find(x => x.id === tid); if (o && t && !o.verplant) { o.verplant = true; restZiele.push({o, t}); } });
  else if (cfg.rest_offs === "nicht_ag") {
    const frei = new Set(fakeZiele.map(t => t.id));
    cleanPool().sort(() => rng() - 0.5).forEach(o => {
      let best = null, bc = Infinity;
      fakeZiele.forEach(t => {
        if (!frei.has(t.id)) return;
        const tr = travelS(world, "ram", dist(o, t));
        if (tr > maxOffS || !tset(o, tr * 1000, 0, t).length) return;      // übrige Offs nie über dem Laufzeit-Richtwert
        if (tr < bc) { bc = tr; best = t; }
      });
      if (best) { frei.delete(best.id); o.verplant = true; restZiele.push({o, t: best}); }
    });
  }
  // Übrige Offs zusätzlich auf die AG-Ziele (Dennis 12.11.2026): was am Ende frei bleibt, geht als weitere Clean-Off auf die
  // geadelten Ziele, zuerst auf die mit den wenigsten Offs (Clean-Offs und Off im Train). Sie sind nicht nötig, deshalb nur
  // innerhalb des Laufzeit-Richtwerts und der Abschickzeiträume; „erzwingen“ (Knopf „Freie Offs trotzdem verteilen“, Dennis
  // 22:00) auch darüber hinaus. „Off vor AG“ ist für sie nur Vorzug (Dennis 22:00: wenn möglich): sie kommen vor dem AG an,
  // und die nötigen Clean-Offs gehen ohnehin vorher los.
  let zusatzVerteilt = 0;
  const zusatzModus = cfg.uebrige_auf_ag === false || cfg.uebrige_auf_ag === "aus" ? "aus"
    : ["sitzung", "erzwingen"].includes(cfg.uebrige_auf_ag) ? cfg.uebrige_auf_ag : "alle";
  // Blockbeginne, an denen eine Off im Abschickzeitraum ihres Spielers losgeht
  const imZeitraum = (o, trS, pos, t) => { const a0 = att.get(o.att); return zeitBasis(AZ(t), abNach(o, a0.wunsch.length ? a0.wunsch : a0.fenster), trS * 1000, pos * cfg.gap_clean_ms); };
  // gemeinsame Blockbeginne von AGs und Clean-Offs eines Ziels; zusätzliche Offs im Zeitraum behalten ihren Zeitraum
  const offBasis = (t, liste, nClean) => {
    let basis = agSet(t, nClean);
    for (let i = 0; i < liste.length && basis.length; i++) {
      const o = liste[i], trS = travelS(world, "ram", dist(o, t));
      basis = ivIntersect(basis, o.zusatz && o.zusatzStreng ? imZeitraum(o, trS, i, t) : tset(o, trS * 1000, i * cfg.gap_clean_ms, t));
    }
    return basis;
  };
  // passt eine weitere Off auf dieses Ziel? lauf/fenster: Laufzeit-Richtwert und Abschickzeitraum als harte Grenze
  const zusatzPruefen = (o, t, lauf, fenster) => {
    const liste = cleanOffs.get(t.id), pos = liste.length, trS = travelS(world, "ram", dist(o, t));
    if (lauf && trS > maxOffS) return null;
    const basis = offBasis(t, liste, pos + 1);
    if (!basis.length) return null;
    const imZ = ivIntersect(basis, imZeitraum(o, trS, pos, t));
    if (fenster && !imZ.length) return null;
    // eine zusätzliche Off darf AGs und nötige Clean-Offs nicht aus ihren Abschickzeiträumen drängen (03.12.2026): gibt es
    // Blockbeginne, an denen alle bisherigen Befehle des Ziels innerhalb losgehen, muss sie zu einem davon passen
    if (fenster && !streng) {
      let innen = agInnen(t, pos + 1);
      liste.forEach((x, i) => { const w = att.get(x.att).wunsch; if (w.length) innen = ivIntersect(innen, zeitBasis(AZ(t), abNach(x, w), travelS(world, "ram", dist(x, t)) * 1000, i * cfg.gap_clean_ms)); });
      if (innen.length && !ivIntersect(innen, imZ).length) return null;
    }
    return passt(o, t, pos, pos + 1, imZ.length ? imZ : basis) ? {imZ: imZ.length > 0} : null;
  };
  // „sitzung“: der Spieler schickt auf dieses Ziel ohnehin innerhalb von 15 Minuten etwas ab
  // mit den gestaffelten Ankünften (03.12.2026): eine Off bis zu 15 min vor dem Train geht entsprechend früher los
  // Seit 05.12.2026 mit der Staffel der ganzen neuen Liste: eine weitere Off ordnet die Staffel des Ziels neu (Train-Sekunde,
  // Bündeln), dann konnte eine früher passende Off allein stehen. Die Abschickzeiten des Spielers auf dieses Ziel (AGs, Offs)
  // dürfen mit der neuen Off nicht in mehr Sitzungen zerfallen als vorher, und vorher muss er dort schon etwas abschicken.
  const sitzungsKetten = (t, liste, a) => {
    const n = liste.length, offs = cleanOffsets(t, liste, agSet(t, n));
    const arr = agAktionen(t, trains.get(t.id), n).filter(x => x.att === a).map(x => x.rel)
      .concat(liste.map((x, i) => (x.att === a ? offs[i] - travelS(world, "ram", dist(x, t)) * 1000 : null)).filter(x => x != null)).sort((p, q) => p - q);
    let k = arr.length ? 1 : 0;
    for (let i = 1; i < arr.length; i++) if (arr[i] - arr[i - 1] > SITZUNG_PAUSE_MS) k++;
    return k;
  };
  const inSitzung = (o, t) => {
    const liste = cleanOffs.get(t.id), vorher = sitzungsKetten(t, liste, o.att);
    return vorher > 0 && sitzungsKetten(t, liste.concat([o]), o.att) <= vorher;
  };
  // Höchstzahl Clean-Offs je Ziel mit den zusätzlichen (Dennis 03.12.2026 17:03, z. B. 3; 0: keine Grenze), nie unter dem Richtwert
  const cleanMax = t => cfg.clean_max > 0 ? Math.max(cfg.clean_max, richtwert(t)) : Infinity;
  const zusatzZiele = () => geadelt.filter(t => trains.has(t.id) && cleanOffs.get(t.id).length < cleanMax(t));
  if (zusatzModus !== "aus" && !fest) {
    const offsAuf = t => cleanOffs.get(t.id).length + trains.get(t.id).filter(g => g.carriesOff).length;
    const hart = zusatzModus !== "erzwingen";
    // wenigste Offs zuerst über alle Ziele (Dennis 12.11.2026 20:55: geht vor „eigene Ziele“); unter den passenden Offs für
    // dieses Ziel wählen die Kosten (Off vor AG, Zeitraum, Laufzeit, Spieler des Trains). Spieler mit „eigene AG-Ziele stark“
    // (Dennis 22:05) geben ihre Offs nur an fremde Ziele, wenn keines ihrer eigenen sie noch nimmt.
    const voll = new Set();
    for (let runde = 0; runde < 5000; runde++) {
      const pool = cleanPool();
      if (!pool.length) break;
      const kand = zusatzZiele().filter(t => !voll.has(t.id));
      if (!kand.length) break;
      kand.sort((p, q) => offsAuf(p) - offsAuf(q) || p.id - q.id);
      const t = kand[0], liste = cleanOffs.get(t.id), pos = liste.length;
      let best = null, bc = Infinity, bestZ = false;
      const eigenesFrei = o => kand.some(u => u !== t && !fremdAuf(o, u) && (zusatzModus !== "sitzung" || inSitzung(o, u)) && zusatzPruefen(o, u, hart, hart));
      const offsT = [];
      pool.forEach(o => {
        if (zusatzModus === "sitzung" && !inSitzung(o, t)) return;
        const p = zusatzPruefen(o, t, hart, hart);
        if (!p) return;
        if (att.get(o.att).stark && fremdAuf(o, t) && eigenesFrei(o)) return;
        offsT.push({o, p});
      });
      const bk = buendelRel(offsT.map(x => x.o), t, pos);
      offsT.forEach(({o, p}) => {
        const c = offKosten(o, t, pos, pos + 1) + bk(o) + (p.imZ ? 0 : R.ausFlow);
        if (c < bc) { bc = c; best = o; bestZ = p.imZ; }
      });
      if (best) { liste.push(best); best.verplant = true; best.zusatz = true; best.zusatzStreng = bestZ; zusatzVerteilt++; }
      else voll.add(t.id);
    }
    if (zusatzVerteilt) warnings.push({art: "zusatz", text: zusatzVerteilt + (zusatzVerteilt === 1 ? " freie Off" : " freie Offs") +
      " zusätzlich auf AG-Ziele verteilt, zuerst auf die Ziele mit den wenigsten Offs" +
      (zusatzModus === "erzwingen" ? " (auch außerhalb der Abschickzeiträume und über dem Laufzeit-Richtwert)" : "")});
  }
  // Reihenfolge der Clean-Offs je Ziel: mehr Rammen kommen zuerst an (Dennis 12.11.2026 20:58), wenn Zeiten und Abstände
  // halten und keine Off dadurch erst nach dem AG losgeht; sonst bleibt die Reihenfolge der Zuteilung
  const rammen = o => (o.units && o.units.ram) || 0;
  const reiheOk = (t, liste, alt) => {
    if (!offBasis(t, liste, liste.length).length) return false;
    if (cfg.off_first) {
      // eine Clean-Off vor dem ersten AG genügt (Dennis 03.12.2026 17:16); „laufzeit“: wie bisher jede, die vorher war
      if (R.offEine === false) {
        const vorher = new Set(alt.filter((o, i) => !offZuerst(o, t, i, alt.length)));
        if (liste.some((o, i) => !offZuerst(o, t, i, liste.length) && !vorher.has(o))) return false;
      } else if (alt.some((o, i) => offZuerst(o, t, i, alt.length)) && !liste.some((o, i) => offZuerst(o, t, i, liste.length))) return false;
    }
    const akt = agAktionen(t, trains.get(t.id), liste.length).concat(liste.map((o, i) => ({att: o.att, rel: i * cfg.gap_clean_ms - travelS(world, "ram", dist(o, t)) * 1000})));
    for (let i = 0; i < akt.length; i++) for (let j = i + 1; j < akt.length; j++) if (akt[i].att === akt[j].att && Math.abs(akt[i].rel - akt[j].rel) < gapSicher) return false;
    return true;
  };
  const rammenOrdnung = (t, liste, alt) => {
    if (liste.length < 2) return liste;
    const neu = liste.slice().sort((p, q) => rammen(q) - rammen(p));
    return neu.some((o, i) => o !== liste[i]) && reiheOk(t, neu, alt || liste) ? neu : liste;
  };
  const rammenZuerst = () => geadelt.forEach(t => {
    if (!trains.has(t.id)) return;
    cleanOffs.set(t.id, rammenOrdnung(t, cleanOffs.get(t.id)));
  });
  // Nachbardörfer aufs selbe Ziel (Dennis 05.12.2026 02:59): nach der Zuteilung Offs desselben Spielers zwischen zwei Zielen
  // tauschen, wenn die Kosten der Zuteilung beider Ziele zusammen sinken (Laufzeit, Zeiträume, Off vor AG, ähnliche Laufzeit
  // je Ziel) und beide zeitlich weiter passen (Ankunft, Mindestabstand, Off vor AG bleibt, Laufzeit-Richtwert). Die Merkmale
  // „zusätzlich“ bleiben beim Platz. Nur „lang“, nicht in der schnellen Suche; höchstens 3 Runden, Notbremse input._buendelMs.
  const listeOk = (t, liste, alt) => {
    const n = liste.length;
    let basis = agSet(t, n);
    for (let i = 0; i < n && basis.length; i++) {
      const o = liste[i], trS = travelS(world, "ram", dist(o, t));
      if (gesperrt(o, trS * 1000, i * cfg.gap_clean_ms, t)) return false;
      if (i > 0 && R.fuellNurAnker && !streng && anker.has(o.att) &&
          ivAbstand([sendIv(trS * 1000, i * cfg.gap_clean_ms, t)], anker.get(o.att)) > ANKER_RAND_MS) return false;
      basis = ivIntersect(basis, o.zusatz && o.zusatzStreng ? imZeitraum(o, trS, i, t) : tset(o, trS * 1000, i * cfg.gap_clean_ms, t));
    }
    if (!basis.length) return false;
    if (cfg.off_first && alt.some((o, i) => offZuerst(o, t, i, n)) && !liste.some((o, i) => offZuerst(o, t, i, n))) return false;
    const zuLang = l => l.filter(o => travelS(world, "ram", dist(o, t)) > maxOffS).length;
    if (zuLang(liste) > zuLang(alt)) return false;
    const akt = agAktionen(t, trains.get(t.id), n).concat(liste.map((o, i) => ({att: o.att, rel: i * cfg.gap_clean_ms - travelS(world, "ram", dist(o, t)) * 1000})));
    for (let i = 0; i < akt.length; i++) for (let j = i + 1; j < akt.length; j++) if (akt[i].att === akt[j].att && Math.abs(akt[i].rel - akt[j].rel) < gapSicher) return false;
    return true;
  };
  // Geht vor dem ersten AG nur ein Wallbrecher los? Dann landet er zuletzt (Dennis 05.12.2026 03:46, 1a) und die anderen Offs
  // treffen den vollen Wall; beim Tauschen kostet das WALL_LETZTE, damit möglichst eine andere Off vor dem AG losgeht
  const wallKonflikt = (t, liste) => {
    const n = liste.length;
    if (n < 2 || !trains.has(t.id) || !staffelVon(AZ(t))) return false;
    const agRel = Math.min(...trains.get(t.id).map(g => offsetErstesAG(n) - travelS(world, "snob", dist(g.v, t)) * 1000));
    const L = liste.map(o => travelS(world, "ram", dist(o, t)) * 1000), ram = o => ((o.units || {}).ram) || 0;
    const vor = liste.map((o, k) => k).filter(k => (n - 1) * cfg.gap_clean_ms - L[k] <= agRel - VOR_AG_MS);
    return vor.length > 0 && !vor.some(k => !liste.some((o, i) => i !== k && ram(liste[k]) >= ram(o) + WALL_RAMMEN));
  };
  const listeKosten = (t, liste) => {
    const vorher = cleanOffs.get(t.id);
    cleanOffs.set(t.id, liste);
    let c = wallKonflikt(t, liste) ? WALL_LETZTE : 0;
    try { liste.forEach((o, i) => { c += offKosten(o, t, i, liste.length, true) + buendelK(o, t, i, liste); }); } finally { cleanOffs.set(t.id, vorher); }
    return c;
  };
  const buendelTausch = () => {
    const t0 = Date.now(), budget = input._buendelMs != null ? input._buendelMs : 4000;
    const zl = zielListe.filter(t => trains.has(t.id) && cleanOffs.get(t.id).length);
    const kost = new Map(zl.map(t => [t.id, listeKosten(t, cleanOffs.get(t.id))]));
    let n = 0;
    for (let runde = 0; runde < 3; runde++) {
      let besser = false;
      for (let a = 0; a < zl.length; a++) for (let b = a + 1; b < zl.length; b++) {
        const t1 = zl[a], t2 = zl[b];
        for (let i = 0; i < cleanOffs.get(t1.id).length; i++) for (let j = 0; j < cleanOffs.get(t2.id).length; j++) {
          const L1 = cleanOffs.get(t1.id), L2 = cleanOffs.get(t2.id), o1 = L1[i], o2 = L2[j];
          // „nur in bestehende Sitzungen“: zusätzliche Offs bleiben, wo sie in eine Sitzung passen
          if (o1.att !== o2.att || Date.now() - t0 > budget || (zusatzModus === "sitzung" && (o1.zusatz || o2.zusatz))) continue;
          const f1 = [o1.zusatz, o1.zusatzStreng], f2 = [o2.zusatz, o2.zusatzStreng];
          const N1 = L1.slice(), N2 = L2.slice(); N1[i] = o2; N2[j] = o1;
          [o2.zusatz, o2.zusatzStreng] = f1; [o1.zusatz, o1.zusatzStreng] = f2;
          if (listeOk(t1, N1, L1) && listeOk(t2, N2, L2)) {
            const k1 = listeKosten(t1, N1), k2 = listeKosten(t2, N2);
            if (k1 + k2 < kost.get(t1.id) + kost.get(t2.id) - 1) {
              cleanOffs.set(t1.id, N1); cleanOffs.set(t2.id, N2); kost.set(t1.id, k1); kost.set(t2.id, k2); besser = true; n++;
              continue;
            }
          }
          [o1.zusatz, o1.zusatzStreng] = f1; [o2.zusatz, o2.zusatzStreng] = f2;
        }
      }
      if (!besser) break;
    }
    return n;
  };
  if (langZuerst && !streng && !fest && !input._schnell) buendelTausch();
  if (!fest) rammenZuerst();
  // Freie Offs (Dennis 12.11.2026 22:00): warum keine mehr auf ein AG-Ziel passt, je Off der erste Grund, der sie hält
  const freieOffs = cleanPool();
  const freiGrund = new Map();
  if (freieOffs.length && zusatzModus !== "aus") {
    const zl = zusatzZiele(), voll = geadelt.filter(t => trains.has(t.id) && !zl.includes(t));
    freieOffs.forEach(o => {
      const geht = (lauf, fenster) => zl.some(t => zusatzPruefen(o, t, lauf, fenster));
      const amMax = voll.some(t => zusatzPruefen(o, t, zusatzModus !== "erzwingen", zusatzModus !== "erzwingen"));
      freiGrund.set(o.id, geht(true, true) || (zusatzModus === "erzwingen" && geht(false, false)) ? (zusatzModus === "sitzung" ? "sitzung" : "zeit")
        : amMax ? "max" : zusatzModus === "erzwingen" ? "zeit"
        : geht(false, true) ? "laufzeit" : geht(true, false) ? "zeitraum" : geht(false, false) ? "beides" : "zeit");
    });
  }
  const FREI_TEXT = {laufzeit: "nur über dem Laufzeit-Richtwert", zeitraum: "nur außerhalb der Abschickzeiträume",
    beides: "nur über dem Laufzeit-Richtwert und außerhalb der Zeiträume", sitzung: "nicht in eine bestehende Sitzung",
    zeit: "zeitlich gar nicht (Ankunft, Mindestabstand)", max: "nur auf Ziele, die schon die Höchstzahl an Clean-Offs haben"};
  const freiJe = new Map(); freieOffs.forEach(o => freiJe.set(o.att, (freiJe.get(o.att) || 0) + 1));
  if (freieOffs.length && geadelt.length) {
    const zahl = {}; freiGrund.forEach(g => { zahl[g] = (zahl[g] || 0) + 1; });
    const gruende = Object.keys(FREI_TEXT).filter(g => zahl[g]).map(g => zahl[g] + " passen " + FREI_TEXT[g]);
    warnings.push({art: "frei", text: freieOffs.length + " freie " + (freieOffs.length === 1 ? "Off" : "Offs") + " (" +
      [...freiJe].map(([a, n]) => (att.get(a) ? att.get(a).name : a) + " " + n).join(", ") + ")" + (gruende.length ? ": " + gruende.join(", ") : "")});
  }

  /* ---- 4b. Vorläufige Zeitlage der Offs und AGs (v0.5): Sitzungen, in die die Fakes passen sollen ---- */
  const kernBloecke = () => {
    const out = [];
    let nr = 0;
    const offIt = (o, t, offset, kind) => ({kind, att: o.att, v: o, t, travelMs: travelS(world, "ram", dist(o, t)) * 1000, offset, aktion: ++nr, streng: !!(o.zusatz && o.zusatzStreng)});
    geadelt.forEach(t => {
      const offsets = cleanOffsets(t, cleanOffs.get(t.id));
      const its = cleanOffs.get(t.id).map((o, i) => offIt(o, t, offsets[i], "clean"));
      let off = offsetErstesAG(cleanOffs.get(t.id).length);
      trains.get(t.id).forEach(g => {
        const a = ++nr;
        for (let i = 0; i < g.n; i++) {
          its.push({kind: "ag", att: g.v.att, v: g.v, t, travelMs: travelS(world, "snob", dist(g.v, t)) * 1000, offset: off, aktion: a});
          off += i < g.n - 1 ? world.attack_gap_ms : cfg.gap_ag_ms;
        }
      });
      out.push({art: "ag", key: "ag:" + t.id, ziel: t, items: its});
    });
    restZiele.forEach(({o, t}) => out.push({art: "rest", key: "rest:" + t.id + ":" + o.id, ziel: t, items: [offIt(o, t, 0, "rest")]}));
    offZielListe.forEach(t => {
      const liste = offZielOffs.get(t.id);
      if (!liste.length) return;
      const offsets = cleanOffsets(t, liste, ankunftVon(t));
      out.push({art: "offziel", key: "offziel:" + t.id, ziel: t, items: liste.map((o, i) => offIt(o, t, offsets[i], "offziel"))});
    });
    return out;
  };
  const zeitCtx = {A, ANK, ANKF, OA, AZ, att, gapMs: cfg.min_send_gap_s * 1000, zielMs: (cfg.send_gap_target_s || 0) * 1000, rng, world, R, streng, anker, seed: cfg.seed | 0 || 1,
    spanneMs: Math.max(0, +cfg.ankunft_spanne_h || 0) * 3600000,
    halten: fest && fest.T ? new Map(Object.entries(fest.T)) : null};
  // Stark bündeln (Dennis 03.12.2026 15:29, 1b): Clean-Offs desselben Spielers zwischen zwei Zielen tauschen, wenn der Spieler
  // dadurch weniger, kürzere oder mehr Sitzungen in seinen Zeiträumen hat. Bewertet mit der vorläufigen Zeitplanung: die
  // übrigen Ziele bleiben, die beiden betroffenen bekommen ihre beste neue Ankunft. Jedes Ziel behält seine Zahl an Offs;
  // nur Tausche, bei denen Ankunft, Mindestabstand, Laufzeit-Richtwert und „Off vor AG“ halten. Höchstens TAUSCH_MAX
  // Bewertungen (gleiche Eingabe, gleicher Plan); input._tauschMs (Standard 6 s) nur als Notbremse auf langsamen Geräten.
  if (R.block && !streng && !input._schnell && !fest && geadelt.length > 1) { offsTauschen(); rammenZuerst(); }
  function offsTauschen() {
    // Abnahme wie im fertigen Plan (gründliche Zeitplanung): Befehle außerhalb, nachts außerhalb, ohne Zeit, dann Kosten; wird
    // es schlechter, bleibt die Zuteilung von vorher
    const stand = () => new Map(geadelt.filter(t => trains.has(t.id)).map(t => [t.id, cleanOffs.get(t.id).map(o => [o, o.zusatz, o.zusatzStreng])]));
    const zurueckAuf = st => st.forEach((l, id) => { cleanOffs.set(id, l.map(([o, z, zs]) => { o.zusatz = z; o.zusatzStreng = zs; return o; })); });
    const abnahme = () => {
      const vb = kernBloecke(), z = zeitenPlanen(vb, Object.assign({}, zeitCtx, {warnings: [], nurKern: true, schnell: false, aufloesen: false}));
      let aus = 0, nacht = 0;
      vb.forEach(b => {
        if (b.T == null) return;
        const gesehen = new Set();
        b.items.forEach(it => {
          if (gesehen.has(it.aktion)) return;
          gesehen.add(it.aktion);
          const x = b.T + it.offset - it.travelMs, w = att.get(it.att).wunsch;
          if (w.length && !ivHas(w, x)) { aus++; if (istNacht(world, x)) nacht++; }
        });
      });
      return [z.ohne, aus, nacht, z.kosten];
    };
    const vorher = stand(), wertVorher = abnahme();
    tauschen();
    const wertNachher = abnahme();
    for (let i = 0; i < wertVorher.length; i++) {
      if (wertNachher[i] < wertVorher[i] - 1e-6) return;
      if (wertNachher[i] > wertVorher[i] + 1e-6) { zurueckAuf(vorher); return; }
    }
  }
  function tauschen() {
    const t0 = Date.now(), budget = input._tauschMs != null ? input._tauschMs : 6000;
    let bewertet = 0;
    const maxB = input._tauschMax != null ? input._tauschMax : TAUSCH_MAX;
    const genug = () => bewertet >= maxB || Date.now() - t0 > budget;
    const gapMs = zeitCtx.gapMs, zielMs = Math.max(gapMs, zeitCtx.zielMs);
    const sitzK = arr => {
      if (!arr.length) return 0;
      let c = 0, st = arr[0];
      for (let i = 1; i < arr.length; i++) {
        const g = arr[i] - arr[i - 1];
        if (g > SITZUNG_PAUSE_MS) { c += R.sitzung + (arr[i - 1] - st) / 60000 * R.minute; st = arr[i]; }
        else if (g < gapMs) c += HART;
        else if (g < zielMs) c += (zielMs - g) / 1000 * R.eng;
      }
      return c + R.sitzung + (arr[arr.length - 1] - st) / 60000 * R.minute;
    };
    const ausK = (a, x) => { const d = ivAbstand(att.get(a).wunsch, x); return d ? (R.aus + d / 60000 * R.ausMin) * (istNacht(world, x) ? R.nacht : 1) : 0; };
    const trMs = (o, t) => travelS(world, "ram", dist(o, t)) * 1000;
    // Block eines AG-Ziels mit dieser Off-Liste: zulässige Blockbeginne und Abschickzeiten relativ dazu je Angreifer, oder null
    const info = (t, liste, alt) => {
      const offs = cleanOffsets(t, liste), rel = [];
      let feas = agSet(t, liste.length), nichtZuerst = 0, vorher = 0;
      for (let i = 0; i < liste.length && feas.length; i++) {
        const o = liste[i], tr = trMs(o, t);
        feas = ivIntersect(feas, o.zusatz && o.zusatzStreng ? zeitBasis(AZ(t), abNach(o, att.get(o.att).wunsch), tr, offs[i]) : tset(o, tr, offs[i], t));
        if (gesperrt(o, tr, offs[i], t)) return null;
        if (cfg.off_first && offZuerst(o, t, i, liste.length)) nichtZuerst++;
        if (cfg.off_first && offZuerst(alt[i], t, i, alt.length)) vorher++;
        rel.push({att: o.att, rel: offs[i] - tr});
      }
      // „Off vor AG“: war eine Clean-Off vor dem ersten AG, bleibt eine (Dennis 03.12.2026 17:16: eine genügt)
      if (!feas.length || (vorher > 0 && nichtZuerst === 0)) return null;
      // Laufzeit-Richtwert: nicht mehr Offs darüber als vorher
      const zuLang = l => l.filter(o => trMs(o, t) > maxOffS * 1000).length;
      if (zuLang(liste) > zuLang(alt)) return null;
      agAktionen(t, trains.get(t.id), liste.length).forEach(x => rel.push(x));
      for (let i = 0; i < rel.length; i++) for (let j = i + 1; j < rel.length; j++)
        if (rel[i].att === rel[j].att && Math.abs(rel[i].rel - rel[j].rel) < gapSicher) return null;
      const je = new Map();
      rel.forEach(x => { if (!je.has(x.att)) je.set(x.att, []); je.get(x.att).push(x.rel); });
      return {feas, je};
    };
    for (let runde = 0; runde < 4 && !genug(); runde++) {
      const vb = kernBloecke();
      zeitenPlanen(vb, Object.assign({}, zeitCtx, {warnings: [], nurKern: true, schnell: true}));
      const T = new Map(), fest = new Map();            // Ziel → Blockbeginn; Angreifer → Abschickzeiten der übrigen Blöcke
      vb.forEach(b => {
        if (b.T == null) return;
        if (b.art === "ag") { T.set(b.ziel.id, b.T); return; }
        const gesehen = new Set();
        b.items.forEach(it => { if (gesehen.has(it.aktion)) return; gesehen.add(it.aktion); if (!fest.has(it.att)) fest.set(it.att, []); fest.get(it.att).push(b.T + it.offset - it.travelMs); });
      });
      const ziele = geadelt.filter(t => trains.has(t.id) && T.has(t.id));
      const INF = new Map(ziele.map(t => [t.id, info(t, cleanOffs.get(t.id), cleanOffs.get(t.id))]));
      if ([...INF.values()].some(x => !x)) break;
      // Abschickzeiten je Angreifer ohne die Blöcke in „ohne“
      const sendsOhne = (a, ohne) => {
        const arr = (fest.get(a) || []).slice();
        INF.forEach((x, id) => { if (!ohne.has(id)) (x.je.get(a) || []).forEach(r => arr.push(T.get(id) + r)); });
        return arr.sort((p, q) => p - q);
      };
      // basis sortiert, zus wenige: einmischen statt neu sortieren
      const kostenMit = (a, basis, zus) => {
        const z = zus.length > 1 ? zus.slice().sort((p, q) => p - q) : zus, arr = new Array(basis.length + z.length);
        let i = 0, j = 0, k = 0;
        while (i < basis.length || j < z.length) arr[k++] = j >= z.length || (i < basis.length && basis[i] <= z[j]) ? basis[i++] : z[j++];
        return sitzK(arr) + z.reduce((c, x) => c + ausK(a, x), 0);
      };
      // Ankunft je Zielspieler (03.12.2026): Kosten der Streuung eines Besitzers, mit geänderten Blockbeginnen in „neu“
      const spanne = zeitCtx.spanneMs, proBes = new Map();
      if (R.ank && spanne > 0) ziele.forEach(t => { if (t.owner == null) return; if (!proBes.has(t.owner)) proBes.set(t.owner, []); proBes.get(t.owner).push(t.id); });
      const ankKost = (o, neu) => {
        const l = proBes.get(o);
        if (!l || l.length < 2) return 0;
        let lo = Infinity, hi = -Infinity;
        l.forEach(id => { const x = neu && neu.has(id) ? neu.get(id) : T.get(id); if (x == null) return; if (x < lo) lo = x; if (x > hi) hi = x; });
        return hi > lo ? Math.max(0, hi - lo - spanne) / 60000 * R.ank : 0;
      };
      // beste Ankunft eines Blocks bei festen übrigen: Raster, Anlegen an Befehle desselben Spielers, Feinschritte
      const besteLage = (x, basen, T0, ziel, neu) => {
        const kand = new Set();
        if (T0 != null && ivHas(x.feas, T0)) kand.add(T0);
        x.feas.forEach(([l, u]) => { const n = Math.max(1, Math.min(48, Math.round((u - l) / 600000))); for (let i = 0; i <= n; i++) kand.add(Math.round((l + (u - l) * i / n) / 1000) * 1000); });
        x.je.forEach((rels, a) => {
          const arr = basen.get(a), step = Math.max(1, Math.ceil(arr.length / 24));
          for (let i = 0; i < arr.length; i += step) rels.forEach(r => [arr[i] - r - zielMs, arr[i] - r + zielMs].forEach(c => { c = Math.round(c / 1000) * 1000; if (ivHas(x.feas, c)) kand.add(c); }));
        });
        const wert = c => {
          let k = 0;
          x.je.forEach((rels, a) => { k += kostenMit(a, basen.get(a), rels.map(r => c + r)); });
          if (ziel && ziel.owner != null) k += ankKost(ziel.owner, new Map([...(neu || []), [ziel.id, c]]));
          return k;
        };
        let bT = null, bK = Infinity;
        kand.forEach(c => { const k = wert(c); if (k < bK - 1e-9) { bK = k; bT = c; } });
        return {T: bT, k: bK};
      };
      const atts = new Set(), kosten = () => { let k = 0; atts.forEach(a => { k += kostenMit(a, sendsOhne(a, new Set()), []); }); return k; };
      INF.forEach(x => x.je.forEach((_, a) => atts.add(a)));
      let jetzt = kosten(), verbessert = false;
      // Problemziele zuerst: Befehle außerhalb der Zeiträume oder in kleinen Sitzungen (höchstens 3 Abschickvorgänge)
      const alleSends = new Map([...atts].map(a => [a, sendsOhne(a, new Set())]));
      const sitzN = (a, x) => { const arr = alleSends.get(a), s = sitzungenAus(arr).find(([p, q]) => x >= p && x <= q); return s ? arr.filter(y => y >= s[0] && y <= s[1]).length : 1; };
      const problem = t => { let p = 0; INF.get(t.id).je.forEach((rels, a) => rels.forEach(r => { const x = T.get(t.id) + r; if (ausK(a, x) > 0 || sitzN(a, x) <= 3) p++; })); return p; };
      const reihe = ziele.map(t => ({t, p: problem(t)})).filter(x => x.p > 0).sort((a, b) => b.p - a.p).map(x => x.t);
      for (const t1 of reihe) {
        if (genug()) break;
        for (let i = 0; i < cleanOffs.get(t1.id).length; i++) {
          for (const t2 of ziele) {
            if (t2 === t1 || genug()) continue;
            for (let j = 0; j < cleanOffs.get(t2.id).length; j++) {
              const L1 = cleanOffs.get(t1.id), L2 = cleanOffs.get(t2.id), o1 = L1[i], o2 = L2[j];
              if (!o1 || !o2 || o1.att !== o2.att) continue;
              // Merkmale „zusätzlich“ bleiben beim Platz
              const f1 = [o1.zusatz, o1.zusatzStreng], f2 = [o2.zusatz, o2.zusatzStreng];
              const N1r = L1.slice(), N2r = L2.slice(); N1r[i] = o2; N2r[j] = o1;
              [o2.zusatz, o2.zusatzStreng] = f1; [o1.zusatz, o1.zusatzStreng] = f2;
              // gleich in der Reihenfolge, die rammenZuerst danach herstellt (sonst verschieben sich die gestaffelten Offs)
              const N1 = rammenOrdnung(t1, N1r, L1), N2 = rammenOrdnung(t2, N2r, L2);
              const zurueck = () => { [o1.zusatz, o1.zusatzStreng] = f1; [o2.zusatz, o2.zusatzStreng] = f2; };
              const x1 = info(t1, N1, L1), x2 = x1 && info(t2, N2, L2);
              if (!x2) { zurueck(); continue; }
              bewertet++;
              const ohne = new Set([t1.id, t2.id]), A2 = new Set([...x1.je.keys(), ...x2.je.keys(), ...INF.get(t1.id).je.keys(), ...INF.get(t2.id).je.keys()]);
              const basen = new Map([...A2].map(a => [a, sendsOhne(a, ohne)]));
              // erst t2 an seiner Stelle oder bester Lage ohne t1, dann t1, dann t2 noch einmal
              const mit = (b, x, Tx) => { const m = new Map(); b.forEach((arr, a) => { const n = arr.slice(); (x.je.get(a) || []).forEach(r => n.push(Tx + r)); m.set(a, n.sort((p, q) => p - q)); }); return m; };
              let T2 = ivHas(x2.feas, T.get(t2.id)) ? T.get(t2.id) : besteLage(x2, basen, null, t2, null).T;
              let T1 = besteLage(x1, mit(basen, x2, T2), T.get(t1.id), t1, new Map([[t2.id, T2]])).T;
              T2 = besteLage(x2, mit(basen, x1, T1), T2, t2, new Map([[t1.id, T1]])).T;
              if (T1 == null || T2 == null) { zurueck(); continue; }
              let k = 0;
              const b2 = mit(mit(basen, x1, T1), x2, T2);
              A2.forEach(a => { k += kostenMit(a, b2.get(a), []); });
              let alt = 0;
              A2.forEach(a => { alt += kostenMit(a, sendsOhne(a, new Set()), []); });
              const besitzer = new Set([t1.owner, t2.owner].filter(o => o != null)), neuT = new Map([[t1.id, T1], [t2.id, T2]]);
              besitzer.forEach(o => { k += ankKost(o, neuT); alt += ankKost(o, null); });
              // Nachbardörfer aufs selbe Ziel (05.12.2026): ein Tausch, der nur die Abstände in einer Sitzung lockert, trennt sie nicht
              // wieder; je Minute Laufzeitunterschied BUENDEL_TAUSCH_MIN, also unter einer Sitzung, über dem Abstand
              k += buendelMin(t1, N1) + buendelMin(t2, N2); alt += buendelMin(t1, L1) + buendelMin(t2, L2);
              if (k < alt - 1e-6) {
                cleanOffs.set(t1.id, N1); cleanOffs.set(t2.id, N2);
                INF.set(t1.id, x1); INF.set(t2.id, x2); T.set(t1.id, T1); T.set(t2.id, T2);
                jetzt += k - alt; verbessert = true;
              } else zurueck();
            }
          }
        }
      }
      if (!verbessert) break;
    }
  }
  let vorgabe = null, T0 = Infinity;         // T0: erster Off- oder AG-Abschick des Plans (vorläufig), Bezug des Fake-Vorlaufs
  const fakeFenster = new Map();             // Angreifer → Abschickzeiten, in denen seine Fakes liegen dürfen
  const fakeEigen = new Map();               // Angreifer → Zeiten für eigene Fake-Sitzungen (Dennis 08.12.2026 18:17, 2a)
  if (!streng) {
    const vb = kernBloecke();
    const vz = zeitenPlanen(vb, Object.assign({}, zeitCtx, {warnings: [], nurKern: true, schnell: !!input._schnell}));
    vorgabe = new Map(vb.filter(b => b.T != null).map(b => [b.key, b.T]));
    vz.sitzungen.forEach((s, a) => {
      if (!s.length) return;
      let f = ivNorm(s.map(([x, y]) => [x - FAKE_RAND_MS, y + FAKE_RAND_MS]));
      if (att.get(a).fakeGetrennt) f = ivIntersect(f, att.get(a).wunschF);   // Fakes nur, wo ihre Zeiträume die Sitzung treffen
      if (f.length) fakeFenster.set(a, f);
    });
    vz.sitzungen.forEach(s => s.forEach(([x]) => { if (x < T0) T0 = x; }));
    if (cfg.fake_ank_wie_echt !== false) fakeAnkJe = fakeAnkunft(vb);
    let agS = Infinity, agAtt = null;
    vb.forEach(b => { if (b.T != null) b.items.forEach(it => { const x = b.T + it.offset - it.travelMs; if (it.kind === "ag" && x < agS) { agS = x; agAtt = it.att; } }); });
    fakeBis = fakeGrenzeAus(agS, agAtt, vz.sitzungen);
  }

  /* ---- 5. Fakes ---- */
  // Was ein Dorf für Fakes hergibt: Katapulte nur so weit, dass eine verplante Off über dem Richtwert bleibt;
  // Rammen nur aus Dörfern ohne Off im Plan; Späher abzüglich der Späher für die Off.
  const offVerplant = v => v.verplant || offImTrain.has(v.id) || v.reserviert;
  villages.forEach(v => {
    const u = v.unitsHeim || v.units, ov = offVerplant(v);   // Truppen unterwegs zählen nicht für Fakes (03.12.2026)
    const kataFrei = ov ? Math.max(0, Math.floor((v.offPop - cfg.off_min_pop) / pop.catapult)) : u.catapult;
    v.fakeAv = {catapult: Math.min(u.catapult, kataFrei), ram: ov ? 0 : u.ram,
                spy: Math.max(0, u.spy - (ov ? Math.min(cfg.spies_per_off, u.spy) : 0))};
    v.fakeMin = v.pts > 0 ? Math.ceil(v.pts * world.fake_limit / 100) + cfg.fake_extra_pop : null;
    v.fakes = 0;
  });
  const fakes = [];
  const fakeQuellen = villages.filter(v => v.fakeMin && v.rolleFake);
  // Welche Dörfer überhaupt faken können (Dennis 13.11.2026 10:40: „aus allen Dörfern, auch Deff?“ und „warum so wenige bei
  // einem Spieler?“): je Spieler gezählt, vor dem Verteilen; Grund für die übrigen
  const fakeDoerfer = new Map();
  villages.forEach(v => {
    if (!fakeDoerfer.has(v.att)) fakeDoerfer.set(v.att, {gesamt: 0, faehig: 0, rolle: 0, belagerung: 0, spaeher: 0, limit: 0, punkte: 0});
    const z = fakeDoerfer.get(v.att), rMax = att.get(v.att).rammenMax;
    z.gesamt++;
    if (!v.rolleFake) { z.rolle++; return; }
    if (!v.fakeMin) { z.punkte++; return; }
    const av = v.fakeAv;
    if (av.catapult < 1 && !(av.ram >= 1 && rMax >= 1)) { z.belagerung++; return; }
    if (av.spy < 1) { z.spaeher++; return; }
    if (!fakeAus(Object.assign({}, av), v.fakeMin, pop, "kata", rMax) && !fakeAus(Object.assign({}, av), v.fakeMin, pop, "spaeher", rMax)) { z.limit++; return; }
    z.faehig++; v.fakeFaehig = true;
  });
  const ohneSpaeherListe = fakeQuellen.filter(v => v.fakeAv.spy < 1 && v.fakeAv.catapult + v.fakeAv.ram >= 1), ohneSpaeher = ohneSpaeherListe.length;
  if (villages.some(v => !v.fakeMin)) warnings.push({art: "punkte", text: "Dörfer ohne Dorfpunkte in den Weltdaten schicken keine Fakes"});
  // Stammesmitglieder reihum (je Mitglied ein Dorf, starke zuerst), damit jedes gewählte Mitglied Fakes bekommt, auch wenn
  // die Truppen nicht für alle Dörfer reichen (10.11.2026; vorher alle Dörfer des stärksten Mitglieds zuerst)
  const extra = [];
  if (cfg.extra_fakes) {
    const jeBesitzer = new Map();
    (input.extraFakeTargets || []).slice().sort((a, b) => (b.ownerPoints || 0) - (a.ownerPoints || 0))
      .forEach(t => { if (!jeBesitzer.has(t.owner)) jeBesitzer.set(t.owner, []); jeBesitzer.get(t.owner).push(t); });
    const listen = [...jeBesitzer.values()];
    for (let i = 0; listen.some(l => i < l.length); i++) listen.forEach(l => { if (i < l.length) extra.push(l[i]); });
  }
  // Fakes nur in den Sitzungen der Offs und AGs (mit Rand); reine Fake-Spieler bekommen eine dichte Sitzung um den
  // Zeitpunkt, zu dem die meisten ihrer Fakes losgehen könnten (Dennis 21:04: Fakes sind Richtwert, Bündeln geht vor)
  const fakeAnker = new Map();
  // Reine Fake-Spieler: je Ankunftszeitraum der dichteste Abschickzeitpunkt; gewählt wird der Zeitraum, der am besten zu
  // seinen Abschickzeiträumen passt, bei fast gleich gutem der mit den wenigsten Spielern (Verteilen, Dennis 1a)
  const fensterLast = ANK.map(() => 0);
  // Abschickzeiten aller möglichen Fakes eines Angreifers für einen Ankunftszeitraum, nur ab jetzt (10.11.2026: sonst lag
  // die Sitzung bei weiten Zielen in der Vergangenheit und alle Fakes entfielen)
  const fakeIvs = (a, an) => {
    const ivs = [];
    fakeQuellen.forEach(q => { if (q.att === a) fakeZiele.concat(extra).forEach(z => {
      const tr = travelS(world, "ram", dist(q, z)) * 1000;
      ANKF(z).forEach(p => { if (p.to >= an.from && p.from <= an.to) ivIntersect([[Math.max(p.from, an.from) - tr, Math.min(p.to, an.to) - tr]], ab).forEach(iv => ivs.push(iv)); });
    }); });
    return ivs;
  };
  // dichtester Punkt in den Abschickzeiträumen gegen den dichtesten überhaupt; außerhalb zählt halb, wie bisher (10.11.2026,
  // Dennis 1a: sonst landete die Sitzung bei langen Ankunftszeiträumen jetzt mitten in der Nacht vor den Zeiträumen)
  // innenVor (eigene Abschickzeiträume für Fakes, 19.11.2026): liegt dort überhaupt ein Fake, gilt der Punkt darin
  const punktWahl = (ivs, w, innenVor) => {
    // als Schleife: „[].concat(...liste)“ bricht bei sehr vielen Paaren mit „Maximum call stack size exceeded“ ab (Dennis 29.12.2026)
    const drin = [];
    if (w.length) ivs.forEach(iv => { ivIntersect([iv], w).forEach(x => drin.push(x)); });
    const zahl = p => p == null ? 0 : ivs.filter(([x, y]) => x <= p && p <= y).length * (!w.length || ivHas(w, p) ? 1 : 0.5);
    const pIn = drin.length ? dichtesterPunkt(drin, w) : null, pAll = dichtesterPunkt(ivs, w);
    const p = (innenVor && zahl(pIn) > 0) || zahl(pIn) >= zahl(pAll) ? pIn : pAll;
    return {p, n: zahl(p)};
  };
  // eine Stunde um den Punkt, ganz in den Zeitraum mit dem Punkt geschoben (der Punkt bleibt drin), nicht vor jetzt
  const sitzungUm = (p, w) => {
    let f = [[p - FAKE_SITZUNG_MS, p + FAKE_SITZUNG_MS]];
    const wi = w.find(([x, y]) => x <= p && p <= y), lang = 2 * FAKE_SITZUNG_MS;
    const von = Math.max(ab[0][0], wi ? wi[0] : -Infinity), bis = wi ? wi[1] : Infinity;
    if (bis - von >= lang) { const lo = Math.min(Math.max(f[0][0], von), bis - lang); if (lo <= p && p <= lo + lang) f = [[lo, lo + lang]]; }
    if (w.length && ivIntersect(f, w).length) f = ivIntersect(f, w);         // nicht über die Zeiträume hinaus
    return f;
  };
  const fakeSitzung = a => {
    const w = att.get(a).wunschF;
    const wahl = ANK.map((an, i) => Object.assign({i}, punktWahl(fakeIvs(a, an), w, att.get(a).fakeGetrennt)));
    const max = Math.max(...wahl.map(x => x.n));
    if (!(max > 0)) return [];
    const best = wahl.filter(x => x.n >= max * 0.9).sort((x, y) => fensterLast[x.i] - fensterLast[y.i] || y.n - x.n || x.i - y.i)[0];
    fensterLast[best.i]++;
    return sitzungUm(best.p, w);
  };
  // Fake-Vorlauf (Dennis 11.11.2026, 1.1a und 1.2a): die ersten Fakes laufen etwa so viele Stunden vor dem ersten Off- oder
  // AG-Abschick des ganzen Plans los. Je Angreifer höchstens eine zusätzliche frühe Sitzung (eine Stunde, im Umkreis von
  // einer Stunde um den Richtwert); die übrigen Fakes bleiben in seinen Sitzungen. Ohne Offs und AGs im Plan kein Vorlauf.
  // Spanne (Dennis 12.11.2026): mit „bis“ über „von“ liegt die frühe Sitzung irgendwo zwischen beiden Werten vor T0,
  // sonst im Umkreis von einer Stunde um den einen Wert
  const vorVon = Math.max(0, +cfg.fake_vorlauf_h || 0), vorBis = Math.max(0, +cfg.fake_vorlauf_bis_h || 0);
  const vorSpanne = vorBis > vorVon;
  const vorlaufMs = !streng && (vorVon > 0 || vorSpanne) ? Math.max(vorVon, vorBis) * 3600000 : 0;
  const vorlaufText = vorSpanne ? fmtStd(vorVon) + " bis " + fmtStd(vorBis) + " h" : fmtStd(vorVon) + " h";
  const fakeFrueh = new Map(), fruehGrund = new Map();
  // Abschickzeiträume gehen vor (Dennis 13.11.2026 01:12: ein früher Zeitraum bei einem Spieler zog die Fakes der anderen
  // morgens um 7 los): die frühe Sitzung liegt nur in den Zeiträumen des Spielers, mit einer Stunde Spiel um die Spanne,
  // nie nach T0. Hat er dort keinen Zeitraum, gibt es für ihn keine frühe Sitzung; seine Fakes bleiben in seinen Sitzungen.
  const fruehFenster = a => {
    if (!fakeFrueh.has(a)) {
      let f = [];
      if (vorlaufMs && T0 < Infinity) {
        const w = att.get(a).wunschF;
        const bereich0 = vorSpanne ? [[T0 - vorBis * 3600000, T0 - vorVon * 3600000]] : [[T0 - vorVon * 3600000 - VORLAUF_TOL_MS, T0 - vorVon * 3600000 + VORLAUF_TOL_MS]];
        const bereich = !w.length ? bereich0
          : ivIntersect([[bereich0[0][0] - (vorSpanne ? VORLAUF_TOL_MS : 0), Math.min(T0, bereich0[0][1] + (vorSpanne ? VORLAUF_TOL_MS : 0))]], w);
        const ivs = [];
        if (bereich.length) ANK.forEach(an => fakeIvs(a, an).forEach(iv => ivIntersect([iv], bereich).forEach(x => ivs.push(x))));
        const pw = ivs.length ? punktWahl(ivs, w) : {p: null};
        if (pw.p != null) {
          f = sitzungUm(pw.p, w);
          if (w.length) { const vor = ivIntersect(f, [[0, T0]]); if (vor.length) f = vor; }
        } else {
          // kein Zeitraum in der Spanne; liegt die Spanne vor „jetzt“, ist die Uhr schuld: „so früh keine Fakes möglich“
          fruehGrund.set(a, bereich.length || !ivIntersect(bereich0, ab).length ? "fakes" : "zeitraum");
        }
      }
      fakeFrueh.set(a, f);
    }
    return fakeFrueh.get(a);
  };
  // Eigene frühe Fake-Sitzungen (Dennis 08.12.2026 18:17, 2a: „so früh wie möglich“, auch ohne Off in der Sitzung): je Spieler
  // bis zu FAKE_EIGEN_SITZUNGEN Stunden in seinen Fake-Zeiträumen vor der Grenze (Sitzung des ersten AG); jede beginnt am
  // frühesten Punkt, an dem mindestens FAKE_EIGEN_ANTEIL so viele seiner möglichen Fakes passen wie am dichtesten Punkt
  if (!streng && fakeBis < Infinity) att.forEach((g, a) => {
    const w = ivIntersect(g.wunschF, [[-8.64e15, fakeBis]]);
    if (!w.length) return;
    let ivs = [];
    ANK.forEach(an => fakeIvs(a, an).forEach(iv => ivIntersect([iv], w).forEach(x => ivs.push(x))));
    const f = [], lang = 2 * FAKE_SITZUNG_MS;
    for (let n = 0; n < FAKE_EIGEN_SITZUNGEN && ivs.length; n++) {
      const pts = [...new Set(ivs.map(iv => iv[0]))].sort((x, y) => x - y);
      const zahl = p => { let c = 0; for (const [x, y] of ivs) if (x <= p + lang && y >= p) c++; return c; };
      const z = pts.map(zahl), max = Math.max(...z);
      if (!(max > 0)) break;
      const p = pts[z.findIndex(c => c >= FAKE_EIGEN_ANTEIL * max)];
      const sitz = ivIntersect([[p, p + lang]], w);
      sitz.forEach(x => f.push(x));
      ivs = ivs.filter(iv => !ivIntersect([iv], sitz).length);
    }
    if (!f.length) return;
    const e = ivNorm(f);
    fakeEigen.set(a, e);
    fakeFenster.set(a, ivNorm((fakeFenster.get(a) || []).concat(e)));
  });
  // Fake passt in die üblichen Sitzungen des Angreifers (ohne frühe Sitzung)
  const fakeNormalOk = (v, t) => {
    if (streng) return true;
    const s = sendIvFake(travelS(world, "ram", dist(v, t)) * 1000, t);
    if (!fakeFenster.has(v.att)) {
      if (!fakeAnker.has(v.att)) fakeAnker.set(v.att, fakeSitzung(v.att));
      return ivIntersect(s, fakeAnker.get(v.att)).length > 0;
    }
    return ivIntersect(s, fakeFenster.get(v.att)).length > 0;
  };
  // Zusätzliche Fake-Sitzungen (Dennis 13.11.2026 10:50, 1a): reichen die Off- und AG-Sitzungen eines Spielers nicht (viele
  // Dörfer, die faken könnten, aber nur wenige kurze Sitzungen), bekommt er bis zu zwei reine Fake-Sitzungen von je
  // einer Stunde in seinen Abschickzeiträumen, dort, wo die meisten seiner möglichen Fakes liegen. Beim Verteilen kosten sie
  // so viel wie 6 h Laufzeit mehr; genutzt werden sie, wenn seine Sitzungen nicht reichen (die Fairness nach Dorfzahl gibt den
  // Ausschlag). Ohne Fake in der Sitzung entsteht keine.
  const fakeExtra = new Map(), fakeExtraListe = new Map();
  const extraFenster = a => {
    if (!fakeExtra.has(a)) {
      const f = [], w = att.get(a).wunschF;
      if (!streng && w.length) {
        if (!fakeFenster.has(a) && !fakeAnker.has(a)) fakeAnker.set(a, fakeSitzung(a));
        const belegt = ivNorm((fakeFenster.get(a) || fakeAnker.get(a) || []).concat(vorlaufMs ? fruehFenster(a) : []));
        let ivs = [];
        ANK.forEach(an => fakeIvs(a, an).forEach(iv => ivIntersect([iv], w).forEach(x => { if (!ivIntersect([x], belegt).length) ivs.push(x); })));
        for (let n = 0; n < FAKE_EXTRA_SITZUNGEN && ivs.length; n++) {
          const pw = punktWahl(ivs, w);
          if (pw.p == null || !(pw.n > 0)) break;
          const s = sitzungUm(pw.p, w);
          s.forEach(x => f.push(x));
          fakeExtraListe.get(a) || fakeExtraListe.set(a, []);
          fakeExtraListe.get(a).push(s);
          ivs = ivs.filter(iv => !ivIntersect([iv], s).length);
        }
      }
      fakeExtra.set(a, ivNorm(f));
    }
    return fakeExtra.get(a);
  };
  const fakeExtraOk = (v, t) => !streng && ivIntersect(sendIvFake(travelS(world, "ram", dist(v, t)) * 1000, t), extraFenster(v.att)).length > 0;
  const nurExtra = (v, t) => !fakeNormalOk(v, t) && !(fruehGewuenscht(v) && fruehMoeglich(v, t)) && fakeExtraOk(v, t);
  const extraKosten = (v, t) => nurExtra(v, t) ? FAKE_EXTRA_KOSTEN : 0;
  const fakeZeitOk = (v, t) => fakeNormalOk(v, t) || (!streng && vorlaufMs > 0 && fruehMoeglich(v, t)) || fakeExtraOk(v, t);
  // beim Zuteilen: die frühe Sitzung nimmt nur ihren Anteil (rund ein Viertel); was nur früh ginge, bleibt danach draußen
  // (Dennis 13.11.2026: vorher landeten dort bis zu drei Viertel der Fakes eines Spielers)
  const fakeZeitJetzt = (v, t) => fakeNormalOk(v, t) || (fruehGewuenscht(v) && fruehMoeglich(v, t)) || fakeExtraOk(v, t);
  // Welches Dorf faked (Dennis 08.12.2026 18:43: „Fakes immer am Anfang der Off-Aktion“): mit AGs im Plan zählt, wie früh der
  // Fake frühestens losgehen kann (Dörfer mit langer Laufzeit schicken früh, die Ankunft bleibt wie die echten Angriffe);
  // ohne AGs wie bisher die Laufzeit (nahe Dörfer zuerst)
  const fakeErlaubtJe = new Map(), jetzt0 = input.now != null ? input.now : Date.now();
  const fakeErlaubt = a => {
    if (!fakeErlaubtJe.has(a)) fakeErlaubtJe.set(a, ivNorm((fakeFenster.get(a) || fakeAnker.get(a) || []).concat(vorlaufMs ? fruehFenster(a) : [], extraFenster(a))));
    return fakeErlaubtJe.get(a);
  };
  const fakeWahlS = (v, t) => {
    const tr = travelS(world, "ram", dist(v, t));
    if (streng || !(fakeBis < Infinity)) return tr;
    const x = ivIntersect(sendIvFake(tr * 1000, t), fakeErlaubt(v.att));
    return x.length ? Math.max(0, x[0][0] - jetzt0) / 1000 : tr + 8.64e5;
  };
  // Fakes je Zieldorf (wie bisher) oder je Herkunftsdorf (Dennis 09.11.2026, Konfig); Einstellungen je Spieler gehen vor
  const herkunft = cfg.fake_modus === "herkunft";
  const sollQ = v => { const a = att.get(v.att); return Math.min(a.fakeModus === "dorf" ? a.fakeN : cfg.fakes_per_village, Math.max(1, Math.round(cfg.fakes_max_je_dorf || 4))); };
  const maxQ = Math.max(1, Math.round(cfg.fakes_max_je_dorf || 4));
  // Ziele je Angreifer streuen (Dennis 10.11.2026 00:58: ein Spieler lief fast nur auf einen Zielspieler): jeder schon
  // geplante Fake dieses Angreifers auf denselben Zielspieler kostet bei der Wahl so viel wie zwei Felder mehr Rammenlaufzeit
  const paar = new Map(), paarK = (v, t) => v.att + ":" + (t.owner != null ? t.owner : "t" + t.id);
  const paarZahl = (v, t) => paar.get(paarK(v, t)) || 0;
  // Fakes fair über die Angreifer, im Verhältnis zu ihrer Dorfzahl (Dennis 10.11.2026 01:04): je Fake pro eigenem Dorf, den ein
  // Angreifer schon hat, kostet die Wahl so viel wie 24 Felder mehr Rammenlaufzeit (bei Fakes zählt die Laufzeit wenig)
  const attFakes = new Map(), attDoerfer = new Map();
  fakeQuellen.forEach(v => attDoerfer.set(v.att, (attDoerfer.get(v.att) || 0) + 1));
  const last = v => (attFakes.get(v.att) || 0) / (attDoerfer.get(v.att) || 1);
  const paarPlus = (v, t) => { paar.set(paarK(v, t), paarZahl(v, t) + 1); attFakes.set(v.att, (attFakes.get(v.att) || 0) + 1); };
  // Fake-Vorlauf (1.2a): rund ein Viertel der Fakes eines Angreifers in seine frühe Sitzung, soweit Quelle und Ziel dafür
  // weit genug auseinander liegen; diese Fakes werden dort auch abgeschickt, die übrigen bleiben in seinen Sitzungen
  const fruehZahl = new Map();
  const fruehMoeglich = (v, t) => vorlaufMs > 0 && fruehFenster(v.att).length > 0 &&
    ivIntersect(sendIvFake(travelS(world, "ram", dist(v, t)) * 1000, t), fruehFenster(v.att)).length > 0;
  const fruehGewuenscht = v => vorlaufMs > 0 && (fruehZahl.get(v.att) || 0) < FRUEH_ANTEIL * ((attFakes.get(v.att) || 0) + 1);
  const fruehBonus = (v, t) => fruehGewuenscht(v) && fruehMoeglich(v, t) ? -FRUEH_BONUS_S : 0;
  const fakeDazu = (v, t, f, ex) => {
    const ne = nurExtra(v, t);
    const fr = fruehGewuenscht(v) && fruehMoeglich(v, t);
    if (fr) fruehZahl.set(v.att, (fruehZahl.get(v.att) || 0) + 1);
    paarPlus(v, t);
    fakes.push({v, t, f, extra: ex, frueh: fr, nurExtra: ne});
  };
  /** grenze: höchstens so viele Fakes je Ziel in diesem Lauf (Verteilung reihum). */
  const fakeLauf = (liste, istExtra, modus, grenze) => {
    const kand = liste.map(t => {
      const q = fakeQuellen.filter(v => {
        // von Hand gewählte Mitglieder unter der Moral-Schwelle (Dennis 10.11.2026): jeder Angreifer darf sie faken
        if (istExtra && !t.manuell) {
          const a = att.get(v.att);
          if (moral(world.moral, a.points, t.ownerPoints || 0, t.ownerDays) < cfg.moral_threshold) return false;
        }
        return tsetFake(v, travelS(world, "ram", dist(v, t)) * 1000, t).length > 0 && fakeZeitOk(v, t);
      });
      return {t, q};
    });
    if (!istExtra) kand.sort((a, b) => a.q.length - b.q.length);
    kand.forEach(({t, q}) => {
      const schon = new Set(fakes.filter(f => f.t.id === t.id).map(f => f.v.id));
      const sortiert = q.map(v => ({v, c: fakeWahlS(v, t) + rng() * 1800 + v.fakes * 600 + paarZahl(v, t) * PAAR_S + last(v) * FAIR_S + fruehBonus(v, t) + extraKosten(v, t)}))
        .sort((a, b) => a.c - b.c);
      // Topf je Fakeziel: die Spieler mit „ziel“ je eigener Topf mit ihrer Zahl, alle übrigen zusammen die Zahl der Konfig
      const topf = v => { const a = att.get(v.att); return a.fakeModus === "ziel" ? "s" + a.id : "alle"; };
      // Stammesmitglieder nachrangig mit eigener Zahl je Zieldorf (Dennis 10.11.2026)
      // eigene Zahl je Fakeziel (t.n, Dennis 18.11.2026 23:47) statt „Fakes je Zieldorf“
      const soll0 = k => k === "alle" ? (herkunft ? 0 : istExtra ? cfg.extra_fakes_per_village : (t.n != null ? t.n : cfg.fakes_per_village))
        : istExtra ? Math.min(att.get(+k.slice(1)).fakeN, cfg.extra_fakes_per_village) : att.get(+k.slice(1)).fakeN;
      const soll = k => grenze != null ? Math.min(grenze, soll0(k)) : soll0(k);
      const hat = new Map();
      fakes.forEach(f => { if (f.t.id === t.id) { const k = topf(f.v); hat.set(k, (hat.get(k) || 0) + 1); } });
      for (const {v} of sortiert) {
        const k = topf(v), a = att.get(v.att);
        if ((hat.get(k) || 0) >= soll(k)) continue;
        if (schon.has(v.id)) continue;
        if (a.fakeModus === "dorf" && v.fakes >= a.fakeN) continue;          // Obergrenze je eigenem Dorf
        if (v.fakes >= maxQ) continue;                                          // höchstens N Fakes je eigenem Dorf
        if (vorlaufMs && !fakeZeitJetzt(v, t)) continue;                       // nur noch früh möglich, Anteil voll
        const f = fakeAus(v.fakeAv, v.fakeMin, pop, modus, att.get(v.att).rammenMax);
        if (!f) continue;
        v.fakeAv.catapult -= f.catapult; v.fakeAv.spy -= f.spy; v.fakeAv.ram -= f.ram;
        v.fakes++; schon.add(v.id); hat.set(k, (hat.get(k) || 0) + 1);
        fakeDazu(v, t, f, istExtra);
      }
    });
  };
  const laeufe = (liste, ex, grenze) => { if (liste.length) { fakeLauf(liste, ex, "kata", grenze); fakeLauf(liste, ex, "spaeher", grenze); } };
  const verteilen = () => {
    if (cfg.fake_verteilung === "haupt") { laeufe(fakeZiele, false); laeufe(extra, true); }
    else {
      // reihum (Dennis 10.11.2026 00:52: sonst bekam fast nur der Hauptspieler Fakes): erst jedes Pflichtziel, dann jedes
      // Dorf der Stammesmitglieder einen Fake, danach Pflichtziele bis zur vollen Zahl, dann Mitglieder bis zu ihrer Zahl
      laeufe(fakeZiele, false, 1); laeufe(extra, true, 1);
      laeufe(fakeZiele, false); laeufe(extra, true);
    }
  };
  // Reine Fakepläne (Dennis 29.12.2026): kurze Sitzungen, in denen die Reihenfolge egal ist (fakeWellen); mit „Fakewellen“ gelten
  // die Zahlen je Ankunftstag. Ein fast fester Ankunftszeitpunkt (unter FS_BREITE_MS) lässt keinen Spielraum: dann wie bisher
  const kernDa = (input.agTargets || []).length > 0 || (input.offTargets || []).length > 0, reinFake = !kernDa && fakeZiele.length + extra.length > 0;
  const einfach = reinFake && ANK.some(a => a.to - a.from >= FS_BREITE_MS), wellenAn = !!cfg.fakes_je_tag && einfach;
  if (reinFake && !einfach) warnings.push({art: "wellen", text: "Der Ankunftszeitraum ist kürzer als 20 Minuten: die Fakes müssen genau zu ihrer Zeit losgehen, die Reihenfolge ist nicht egal. Mit einem längeren Zeitraum plant der Planer Sitzungen, in denen du einfach alles hintereinander losschicken kannst"});
  let wellen = null;
  if (cfg.fakes_je_tag && kernDa) warnings.push({art: "wellen", text: "„Fakewellen“ wirken nur in reinen Fakeplänen; mit AG- oder Off-Zielen zählen die Fakes wie bisher über den ganzen Plan"});
  if (einfach) {
    wellen = fakeWellen({jeTag: wellenAn, att, quellen: fakeQuellen, ziele: fakeZiele.map(t => ({t, ex: false})).concat(extra.map(t => ({t, ex: true}))), ANK, cfg, world, pop, rng, ab});
    // „jeden Tag“: Tage, die aus keinem Abschickzeitraum erreichbar sind, gehören nicht zum Plan
    if (wellenAn && EIN.some(a => a.taeglich)) wellen.wellen = wellen.wellen.filter(w => w.ist || w.fehlt.zeit < w.soll);
    wellen.fakes.forEach(f => fakes.push(f));
  } else verteilen();
  // Je Herkunftsdorf: jedes Dorf schickt N Fakes, Ziele gleichmäßig verteilt (wenig befakte und nahe zuerst), nie zweimal
  // dasselbe Ziel aus einem Dorf; Spieler mit „N je Fakeziel“ bleiben bei ihrem eigenen Topf
  const herkunftLauf = modus => {
    const liste = fakeZiele.map(t => ({t, ex: false})).concat(extra.map(t => ({t, ex: true})));
    if (!liste.length) return;
    const zahl = new Map();
    fakes.forEach(f => zahl.set(f.t.id, (zahl.get(f.t.id) || 0) + 1));
    const quellen = fakeQuellen.filter(v => att.get(v.att).fakeModus !== "ziel");
    const runden = Math.max(0, ...quellen.map(sollQ));
    for (let r = 0; r < runden; r++) quellen.forEach(v => {
      if (v.fakes >= sollQ(v)) return;
      const a = att.get(v.att), schon = new Set(fakes.filter(f => f.v.id === v.id).map(f => f.t.id));
      let best = null, bestC = Infinity;
      liste.forEach(({t, ex}) => {
        if (schon.has(t.id)) return;
        // je Fake auf dem Ziel 8 h Aufschlag: Gleichmäßigkeit geht vor Nähe (rund 16 Felder Rammenlaufzeit)
        if (ex && (zahl.get(t.id) || 0) >= cfg.extra_fakes_per_village) return;      // Stammesmitglieder: eigene Zahl je Zieldorf
        const tr = fakeWahlS(v, t), c = (zahl.get(t.id) || 0) * 28800 + tr + rng() * 1800 + (ex ? 57600 : 0) + paarZahl(v, t) * PAAR_S + fruehBonus(v, t) + extraKosten(v, t);
        if (c >= bestC) return;
        if (ex && !t.manuell && moral(world.moral, a.points, t.ownerPoints || 0, t.ownerDays) < cfg.moral_threshold) return;
        if (!tsetFake(v, tr * 1000, t).length || !(vorlaufMs ? fakeZeitJetzt(v, t) : fakeZeitOk(v, t))) return;
        best = {t, ex}; bestC = c;
      });
      if (!best) return;
      const f = fakeAus(v.fakeAv, v.fakeMin, pop, modus, att.get(v.att).rammenMax);
      if (!f) return;
      v.fakeAv.catapult -= f.catapult; v.fakeAv.spy -= f.spy; v.fakeAv.ram -= f.ram;
      v.fakes++; zahl.set(best.t.id, (zahl.get(best.t.id) || 0) + 1);
      fakeDazu(v, best.t, f, best.ex);
    });
  };
  if (herkunft && !einfach) { herkunftLauf("kata"); herkunftLauf("spaeher"); }
  // Fakes je Spieler aufstocken (Dennis 13.11.2026 09:27: ein Spieler bekam nur wenige): bis zur gewünschten Gesamtzahl aus seinen
  // Dörfern, reihum, auf die Ziele mit den wenigsten Fakes (auch über „Fakes je Zieldorf“ hinaus), nie zweimal dasselbe Ziel aus
  // einem Dorf, in seinen Sitzungen wie alle Fakes. „Fakes aus einem Dorf höchstens“ wird für ihn so weit wie nötig angehoben.
  const fakeAufstocken = [];
  if (einfach) wellen.aufstocken.forEach(x => {
    fakeAufstocken.push(Object.assign({grund: null}, x));
    if (x.ist < x.soll) warnings.push({art: "fakesoll", text: x.a.name + ": " + x.ist + " von " + x.soll + " gewünschten Fakes" + (x.ist > x.vorher ? " (" + (x.ist - x.vorher) + " dazu)" : "") +
      "; mehr passen nicht in seine Abschickzeiträume, oder seine Dörfer haben keine Truppen für weitere Fakes"});
  });
  att.forEach(a => {
    if (einfach || !(a.fakeSoll > 0)) return;
    const quellen = fakeQuellen.filter(v => v.att === a.id);
    let ist = fakes.filter(f => f.v.att === a.id).length;
    const vorher = ist;
    if (ist >= a.fakeSoll || !quellen.length) { fakeAufstocken.push({a, soll: a.fakeSoll, ist, vorher, grund: null}); return; }
    const capV = Math.max(maxQ, Math.ceil(a.fakeSoll / quellen.length));
    const liste = fakeZiele.map(t => ({t, ex: false})).concat(extra.map(t => ({t, ex: true})));
    const zahlZ = new Map();
    fakes.forEach(f => zahlZ.set(f.t.id, (zahlZ.get(f.t.id) || 0) + 1));
    ["kata", "spaeher"].forEach(modus => {
      let weiter = true;
      while (ist < a.fakeSoll && weiter) {
        weiter = false;
        for (const v of quellen) {
          if (ist >= a.fakeSoll) break;
          if (v.fakes >= capV) continue;
          const schon = new Set(fakes.filter(f => f.v.id === v.id).map(f => f.t.id));
          let best = null, bestC = Infinity;
          liste.forEach(({t, ex}) => {
            if (schon.has(t.id)) return;
            const tr = travelS(world, "ram", dist(v, t)), c = (zahlZ.get(t.id) || 0) * 28800 + tr + rng() * 1800 + (ex ? 57600 : 0) + paarZahl(v, t) * PAAR_S + extraKosten(v, t);
            if (c >= bestC) return;
            if (ex && !t.manuell && moral(world.moral, a.points, t.ownerPoints || 0, t.ownerDays) < cfg.moral_threshold) return;
            if (!tsetFake(v, tr * 1000, t).length || !(vorlaufMs ? fakeZeitJetzt(v, t) : fakeZeitOk(v, t))) return;
            best = {t, ex}; bestC = c;
          });
          if (!best) continue;
          const f = fakeAus(v.fakeAv, v.fakeMin, pop, modus, a.rammenMax);
          if (!f) continue;
          v.fakeAv.catapult -= f.catapult; v.fakeAv.spy -= f.spy; v.fakeAv.ram -= f.ram;
          v.fakes++; zahlZ.set(best.t.id, (zahlZ.get(best.t.id) || 0) + 1); ist++;
          fakeDazu(v, best.t, f, best.ex);
          weiter = true;
        }
      }
    });
    // woran es hängt, je Dorf ohne weiteren Fake: Truppen, Zeit (kein Ziel in seinen Sitzungen) oder alle Ziele schon belegt
    const grund = {truppen: 0, sitzungen: 0, ziele: 0};
    if (ist < a.fakeSoll) quellen.forEach(v => {
      if (v.fakes >= capV) return;
      const geht = m => !!fakeAus(Object.assign({}, v.fakeAv), v.fakeMin, pop, m, a.rammenMax);
      if (!geht("kata") && !geht("spaeher")) { grund.truppen++; return; }
      const schon = new Set(fakes.filter(f => f.v.id === v.id).map(f => f.t.id));
      if (!liste.some(({t}) => !schon.has(t.id))) grund.ziele++; else grund.sitzungen++;
    });
    fakeAufstocken.push({a, soll: a.fakeSoll, ist, vorher, grund});
    if (ist < a.fakeSoll) warnings.push({art: "fakesoll", text: a.name + ": " + ist + " von " + a.fakeSoll + " gewünschten Fakes" +
      (ist > vorher ? " (" + (ist - vorher) + " dazu)" : "") + "; Grenze: " + [grund.truppen && grund.truppen + " Dörfer ohne Katapulte oder Rammen mit Spähern für einen weiteren Fake",
        grund.sitzungen && grund.sitzungen + " Dörfer ohne weiteres Fakeziel, das in seine Sitzungen passt", grund.ziele && grund.ziele + " Dörfer haben schon alle Fakeziele"].filter(Boolean).join(", ")});
  });
  // Zusätzliche Fake-Sitzung nur, wenn sie sich lohnt: mindestens FAKE_EXTRA_MIN Fakes, die nur dort passen; sonst fallen
  // diese Fakes weg (Truppen zurück) und die Sitzung entfällt (13.11.2026: im Test brachten sie sonst 1 bis 2 Fakes für eine
  // zusätzliche Weckzeit)
  const extraGenutzt = [];
  let extraWeg = 0;
  const fakeExtraText = liste => "Zusätzliche Fake-Sitzungen in den Abschickzeiträumen, weil die Off- und AG-Sitzungen nicht reichten: " +
    [...new Set(liste.map(x => x.a))].map(a => att.get(a).name + " " + liste.filter(x => x.a === a).sort((p, q) => p.von - q.von)
      .map(x => fmtZeit(x.von).slice(0, 5) + ". " + fmtZeit(x.von).slice(11, 16) + " (" + x.n + " Fakes)").join(", ")).join("; ");
  fakeExtraListe.forEach((liste, a) => {
    // jeder Fake, der nur in einer zusätzlichen Sitzung geht, zählt bei genau einer (bei zweien: der volleren)
    const ivF = f => sendIvFake(travelS(world, "ram", dist(f.v, f.t)) * 1000, f.t);
    const ihre = fakes.filter(f => f.nurExtra && f.v.att === a);
    const roh = liste.map(win => ihre.filter(f => ivIntersect(ivF(f), win).length).length);
    const zu = new Map();
    ihre.forEach(f => { let best = -1; liste.forEach((win, i) => { if (ivIntersect(ivF(f), win).length && (best < 0 || roh[i] > roh[best])) best = i; }); zu.set(f, best); });
    const behalten = [];
    liste.forEach((win, i) => {
      const drin = ihre.filter(f => zu.get(f) === i);
      if (drin.length >= FAKE_EXTRA_MIN) { behalten.push(win); extraGenutzt.push({a, n: drin.length, von: win[0][0]}); return; }
      drin.forEach(f => {
        f.weg = true; extraWeg++;
        f.v.fakeAv.catapult += f.f.catapult; f.v.fakeAv.spy += f.f.spy; f.v.fakeAv.ram += f.f.ram; f.v.fakes--;
        paar.set(paarK(f.v, f.t), Math.max(0, paarZahl(f.v, f.t) - 1)); attFakes.set(a, Math.max(0, (attFakes.get(a) || 0) - 1));
      });
    });
    fakeExtra.set(a, ivNorm([].concat(...behalten)));
    fakeExtraListe.set(a, behalten);
  });
  for (let i = fakes.length - 1; i >= 0; i--) if (fakes[i].weg) fakes.splice(i, 1);
  // was dabei frei wurde, noch einmal verteilen (ohne die entfallenen Sitzungen)
  if (extraWeg) { verteilen(); if (herkunft) { herkunftLauf("kata"); herkunftLauf("spaeher"); } }
  if (extraGenutzt.length) warnings.push({art: "fakeextra", text: fakeExtraText(extraGenutzt)});
  // Warum ein Spieler kaum Fakes bekommt (Dennis 13.11.2026 18:53: „198 von 231 können faken, aber 0 Fakes“): Dörfer mit Truppen
  // für einen Fake, aber ohne Fakeziel, das zeitlich in seine Abschickzeiträume passt; dazu das nächste Ziel und wann man dafür
  // spätestens losmüsste
  const zeitOk = (v, t, d) => {
    if (!einfach) return fakeZeitOk(v, t);
    const g = att.get(v.att), tr = travelS(world, "ram", d) * 1000;
    return ivIntersect(sendIvFake(tr, t), g.wunschF.length ? g.wunschF : g.fensterF).length > 0;
  };
  const zielAlle = fakeZiele.concat(extra), ankEnde = t => Math.max(...ANKF(t).map(a => a.to));
  att.forEach(a => {
    const z = fakeDoerfer.get(a.id);
    if (!z || !z.faehig || !zielAlle.length) return;
    const qs = villages.filter(v => v.att === a.id && v.fakeFaehig);
    let nah = null;
    z.zeit = qs.filter(v => {
      let passt = false;
      zielAlle.forEach(t => {
        const d = dist(v, t);
        if (!nah || d < nah.d) nah = {d, v, t};
        if (!passt && tsetFake(v, travelS(world, "ram", d) * 1000, t).length && zeitOk(v, t, d)) passt = true;
      });
      return !passt;
    }).length;
    if (nah) z.naechst = {felder: Math.round(nah.d * 10) / 10, laufzeitMs: travelS(world, "ram", nah.d) * 1000, spaetestens: ankEnde(nah.t) - travelS(world, "ram", nah.d) * 1000};
    if (z.zeit && z.zeit === z.faehig) {
      const w = a.wunschF.length ? a.wunschF : a.fensterF;
      warnings.push({art: "fakezeit", att: a.id, text: a.name + ": kein Fakeziel passt zeitlich. Das nächste ist " + String(z.naechst.felder).replace(".", ",") + " Felder entfernt (" +
        (Math.round(z.naechst.laufzeitMs / 360000) / 10).toLocaleString("de-DE") + " h mit Rammen), Abschick dafür spätestens " + fmtZeit(z.naechst.spaetestens).slice(0, 16) +
        (w.length ? "; Abschickzeitraum " + w.map(([x, y]) => fmtZeit(x).slice(0, 16) + " bis " + fmtZeit(y).slice(11, 16)).join(", ") : "") +
        ". Früher abschicken (Zeitraum), später ankommen (Ankunftszeitraum) oder nähere Fakeziele wählen."});
    }
  });
  // Fakes je Dorf ist Richtwert (Dennis 21:04): eine Sammelzeile statt einer Warnung je Ziel
  let topfSoll = 0;
  const gemeinsam = !herkunft && fakeQuellen.some(v => att.get(v.att).fakeModus !== "ziel");
  att.forEach(a => { if (a.fakeModus === "ziel" && fakeQuellen.some(v => v.att === a.id)) topfSoll += a.fakeN; });
  const sollT = t => (gemeinsam ? (t.n != null ? t.n : cfg.fakes_per_village) : 0) + topfSoll;
  const fakeUnter = fakeZiele.filter(t => sollT(t) > 0 && fakes.filter(f => f.t.id === t.id).length < sollT(t)).length;
  const eigeneZahl = fakeZiele.some(t => t.n != null);
  if (wellenAn) {
    const fehlt = wellen.wellen.filter(w => w.ist < w.soll);
    if (fehlt.length) warnings.push({art: "wellen", text: "Fakewellen: " + fehlt.map(w => w.tag.slice(0, 6) + " " + w.ist + " von " + w.soll + " Fakes").join(", ") + " (Gründe siehe „Fakewellen“)"});
  } else if (fakeUnter) warnings.push({art: "fake", text: fakeUnter + " von " + fakeZiele.length + " Fakezielen unter " + (eigeneZahl ? "ihrer gewünschten Zahl" : "dem Richtwert von " + sollT({}) + " Fakes")});
  // von Hand gewählte Stammesmitglieder ganz ohne Fake: Hinweis (sonst sind fehlende Fakes bei Mitgliedern kein Hinweis wert)
  const manuell = new Set(extra.filter(t => t.manuell).map(t => t.owner)), mitFake = new Set(fakes.filter(f => f.extra && f.t.manuell).map(f => f.t.owner));
  const ohne = [...manuell].filter(o => !mitFake.has(o)).length;
  if (ohne) warnings.push({art: "fake", text: ohne + " von Hand gewählte" + (ohne === 1 ? "s Stammesmitglied" : " Stammesmitglieder") + " ohne Fake: Laufzeit passt in keine Abschicksitzung oder Truppen reichen nicht"});
  if (herkunft && !wellenAn) {
    const qs = fakeQuellen.filter(v => att.get(v.att).fakeModus !== "ziel"), unter = qs.filter(v => v.fakes < sollQ(v)).length;
    if (unter) warnings.push({art: "fake", text: unter + " von " + qs.length + " Herkunftsdörfern unter ihrer Fakezahl (Truppen, Fakelimit, Abschickzeiten oder zu wenige Fakeziele)"});
  }
  if (ohneSpaeher && (fakeZiele.length || extra.length || herkunft)) {
    // je Angreifer, damit klar ist, wem die Späher fehlen (10.11.2026)
    const je = [...att.values()].map(a => ({a, n: ohneSpaeherListe.filter(v => v.att === a.id).length, m: fakeQuellen.filter(v => v.att === a.id).length}))
      .filter(x => x.n).sort((x, y) => y.n - x.n).map(x => x.a.name + " " + x.n + " von " + x.m).join(", ");
    warnings.push({art: "fake", text: ohneSpaeher + (ohneSpaeher === 1 ? " Dorf" : " Dörfer") + " ohne freien Späher " + (ohneSpaeher === 1 ? "schickt" : "schicken") +
      " keine Fakes, jeder Fake braucht mindestens einen Späher (" + je + ")" + (cfg.spies_per_off > 0 && villages.some(offVerplant) ? "; Späher je Off sind vorher abgezogen" : "")});
  }

  /* ---- 6. Truppen zusammenstellen ---- */
  fakes.forEach(({v, f}) => { v.avail.catapult -= f.catapult; v.avail.spy -= f.spy; v.avail.ram -= f.ram; });
  const offEinheiten = v => {
    const o = emptyUnits();
    OFF_UNITS.forEach(u => { if (u !== "heavy" || v.heavyAsOff) { o[u] = Math.max(0, v.avail[u]); v.avail[u] -= o[u]; } });
    o.spy = Math.min(cfg.spies_per_off, Math.max(0, v.avail.spy)); v.avail.spy -= o.spy;
    return o;
  };
  const blocks = [];
  // AG-Begleitschutz zuerst (aus Dörfern ohne mitlaufende Off), dann die Offs
  const agBefehle = new Map();
  geadelt.forEach(t => {
    const liste = [];
    trains.get(t.id).forEach(g => {
      const ags = [];
      for (let i = 0; i < g.n; i++) { const u = emptyUnits(); u.snob = 1; ags.push(u); }
      if (!g.carriesOff) ags.forEach(u => Object.assign(u, addUnits(u, begleitschutz(g.v.avail, cfg.escort_pop, pop))));
      liste.push({g, ags});
    });
    agBefehle.set(t.id, liste);
  });
  geadelt.forEach(t => {
    agBefehle.get(t.id).forEach(({g, ags}) => {
      if (!g.carriesOff) return;
      const split = g.n === 2 ? cfg.split_two : cfg.split_full;
      if (split) {
        const off = offEinheiten(g.v);
        UNITS.forEach(u => {
          if (u === "snob") return;
          const je = Math.floor(off[u] / g.n), rest = off[u] - je * g.n;
          ags.forEach((a, i) => { a[u] += je + (i === 0 ? rest : 0); });
        });
      } else {
        for (let i = 1; i < g.n; i++) Object.assign(ags[i], addUnits(ags[i], begleitschutz(g.v.avail, cfg.escort_pop, pop)));
        Object.assign(ags[0], addUnits(ags[0], offEinheiten(g.v)));
      }
    });
  });

  /* ---- 7. Blöcke und Zeiten ---- */
  const item = (kind, v, t, units, unitSlow, offset, aktion) => {
    const tr = travelS(world, unitSlow, dist(v, t)) * 1000;
    return {kind, att: v.att, v, t, units, slow: unitSlow, travelMs: tr, offset, aktion};
  };
  let aktionNr = 0;
  geadelt.forEach(t => {
    const its = [];
    const offs = cleanOffs.get(t.id);
    const offsets = cleanOffsets(t, offs);
    offs.forEach((o, i) => its.push(Object.assign(item("clean", o, t, offEinheiten(o), langsamste(null), offsets[i], ++aktionNr), {pos: i}, o.zusatz ? {zusatz: true, streng: !!o.zusatzStreng} : {})));
    let off = offsetErstesAG(offs.length);
    agBefehle.get(t.id).forEach(({g, ags}) => {
      const a = ++aktionNr;
      ags.forEach((u, i) => {
        its.push(item("ag", g.v, t, u, "snob", off, a));
        off += i < ags.length - 1 ? world.attack_gap_ms : cfg.gap_ag_ms;
      });
    });
    // die Clean-Off läuft mit der langsamsten enthaltenen Einheit
    its.forEach(it => { if (it.kind === "clean") { it.slow = langsamste(it.units, world); it.travelMs = travelS(world, it.slow, dist(it.v, t)) * 1000; } });
    blocks.push({art: "ag", key: "ag:" + t.id, ziel: t, items: its});
  });
  restZiele.forEach(({o, t}) => {
    const u = offEinheiten(o);
    blocks.push({art: "rest", key: "rest:" + t.id + ":" + o.id, ziel: t, items: [item("rest", o, t, u, langsamste(u, world), 0, ++aktionNr)]});
  });
  // Off-Ziele: gestaffelt wie die Clean-Offs vor einem AG, die Off mit der kürzesten Laufzeit zuletzt
  offZielListe.forEach(t => {
    const liste = offZielOffs.get(t.id);
    if (!liste.length) return;
    const offsets = cleanOffsets(t, liste, ankunftVon(t));
    blocks.push({art: "offziel", key: "offziel:" + t.id, ziel: t, items: liste.map((o, i) => {
      const u = offEinheiten(o);
      return Object.assign(item("offziel", o, t, u, langsamste(u, world), offsets[i], ++aktionNr), {pos: i});
    })});
  });
  fakes.forEach(({v, t, f, frueh, T}) => {
    const u = emptyUnits(); u.catapult = f.catapult; u.spy = f.spy; u.ram = f.ram;
    blocks.push({art: "fake", key: "fake:" + t.id + ":" + v.id, ziel: t, frueh: !!frueh, wellenT: T != null ? T : null, items: [item("fake", v, t, u, "ram", 0, ++aktionNr)]});
  });

  const zeit = zeitenPlanen(blocks, Object.assign({}, zeitCtx, {warnings, vorgabe, fakeAnker, fakeFrueh, fakeExtra, schnell: !!input._schnell, fakesVorAG: !streng,
    fakeEigen: !streng && fakeEigen.size ? fakeEigen : null, jetzt: input.now != null ? input.now : Date.now()}));
  const items = [];
  blocks.forEach(b => {
    if (b.T == null) return;
    b.items.forEach(it => {
      it.arrivalMs = b.T + it.offset;
      it.sendMs = it.arrivalMs - it.travelMs;
      items.push(it);
    });
  });
  items.sort((a, b) => a.sendMs - b.sendMs || a.offset - b.offset);

  // Fakes je Spieler reduzieren (Dennis 13.11.2026 18:44): höchstens fakeMax Fakes im fertigen Plan (nach der Zeitplanung, damit
  // die Zahl stimmt; Wegnehmen verletzt keinen Abstand). Zuerst fallen ganze zusätzliche Fake-Sitzungen weg (die kleinste zuerst,
  // solange sie ganz wegkönnen: eine Weckzeit weniger), dann je ein Fake auf dem Ziel mit den meisten Fakes (bei gleich vielen
  // aus dem Dorf mit den meisten Fakes); den letzten Fake eines Ziels erst, wenn kein Ziel mehr zwei hat.
  const fakeReduziert = [];
  att.forEach(a => {
    if (a.fakeMax == null) return;
    const ihre = () => items.filter(it => it.kind === "fake" && it.att === a.id && !it.weg);
    const vorher = ihre().length;
    let zuViel = vorher - a.fakeMax;
    if (zuViel <= 0) { fakeReduziert.push({a, max: a.fakeMax, vorher, ist: vorher}); return; }
    const weg = it => { it.weg = true; zuViel--; };
    const fenster = (fakeExtraListe.get(a.id) || []).map(win => ({win, drin: ihre().filter(it => ivHas(win, it.sendMs))})).sort((p, q) => p.drin.length - q.drin.length);
    const gestrichen = [];
    fenster.forEach(x => { if (x.drin.length && x.drin.length <= zuViel) { x.drin.forEach(weg); gestrichen.push(x.win); } });
    const zahlT = new Map(), zahlV = new Map();
    items.forEach(it => { if (it.kind !== "fake" || it.weg) return; zahlT.set(it.t.id, (zahlT.get(it.t.id) || 0) + 1); zahlV.set(it.v.id, (zahlV.get(it.v.id) || 0) + 1); });
    while (zuViel > 0) {
      let best = null, bestC = -Infinity;
      ihre().forEach(it => {
        const nT = zahlT.get(it.t.id) || 0, c = (nT > 1 ? 1e6 : 0) + nT * 1000 + (zahlV.get(it.v.id) || 0) * 10 + (it.extra ? 1 : 0);
        if (c > bestC) { bestC = c; best = it; }
      });
      if (!best) break;
      weg(best);
      zahlT.set(best.t.id, zahlT.get(best.t.id) - 1); zahlV.set(best.v.id, zahlV.get(best.v.id) - 1);
    }
    fakeReduziert.push({a, max: a.fakeMax, vorher, ist: ihre().length, gestrichen});
  });
  if (fakeReduziert.some(x => x.ist < x.vorher)) {
    for (let i = items.length - 1; i >= 0; i--) if (items[i].weg) items.splice(i, 1);
    // Hinweis zu den zusätzlichen Fake-Sitzungen: gestrichene raus, Zahlen der Reduzierten aus dem fertigen Plan
    const wi = warnings.findIndex(w => w.art === "fakeextra");
    if (wi >= 0) {
      const red = new Map(fakeReduziert.filter(x => x.ist < x.vorher).map(x => [x.a.id, x]));
      const noch = extraGenutzt.map(x => {
        const r0 = red.get(x.a);
        if (!r0) return x;
        const win = (fakeExtraListe.get(x.a) || []).find(w => w[0][0] === x.von);
        return Object.assign({}, x, {n: win ? items.filter(it => it.kind === "fake" && it.att === x.a && ivHas(win, it.sendMs)).length : 0});
      }).filter(x => x.n > 0);
      if (noch.length) warnings[wi].text = fakeExtraText(noch); else warnings.splice(wi, 1);
    }
  }

  // Hinweise je Ziel
  let zusatzNachAG = 0;
  const dauerText = ms => { const sek = Math.round(ms / 1000); return sek < 60 ? sek + " s" : sek < 3600 ? Math.round(sek / 60) + " Min." : (Math.round(sek / 360) / 10).toLocaleString("de-DE") + " h"; };
  const zielInfo = ziele.map(t => {
    const b = blocks.find(x => x.art === "ag" && x.ziel.id === t.id);
    // Bilanz (Dennis 12.11.2026): wie viele AGs oder Clean-Offs fehlen, wem das Ziel zugewiesen ist
    if (!b || b.T == null) return {id: t.id, x: t.x, y: t.y, geadelt: false, grund: ausgeschlossen.get(t.id) || (b ? "keine gemeinsame Ankunftszeit" : "nicht adelbar"),
      agFehlt: agFehlt.get(t.id) || 0, offFehlt: offFehlt.get(t.id) || 0, assignee: t.assignee != null ? t.assignee : null};
    const offs = b.items.filter(i => i.kind === "clean"), ags = b.items.filter(i => i.kind === "ag");
    const ersteAG = Math.min(...ags.map(i => i.sendMs));
    // „Off vor AG“ gilt für die nötigen Clean-Offs; zusätzliche dürfen danach losgehen (kommen trotzdem vorher an). Seit
    // 03.12.2026 17:16 (Dennis) genügt eine Clean-Off vor dem ersten AG; „laufzeit“ wie bisher alle nötigen
    const lead = cfg.off_first_lead_s * 1000, noetig = offs.filter(o => !o.zusatz);
    const zuerst = R.offEine === false ? noetig.every(o => o.sendMs + lead <= ersteAG) : offs.some(o => o.sendMs + lead <= ersteAG);
    if (R.offEine === false) zusatzNachAG += offs.filter(o => o.zusatz && o.sendMs + lead > ersteAG).length;
    if (cfg.off_first && !zuerst) {
      const spaet = (R.offEine === false ? noetig : offs).filter(o => o.sendMs + lead > ersteAG);
      const d = R.offEine === false ? Math.max(...spaet.map(o => o.sendMs)) - ersteAG : Math.min(...spaet.map(o => o.sendMs)) - ersteAG;
      // Grund (Dennis 22:00, „wenn möglich immer“): gibt es überhaupt eine Off, die früh genug losgehen kann?
      const n = offs.length, basis = agSet(t, n);
      const kann = villages.some(o => o.offHier && !offImTrain.has(o.id) && offZuerst(o, t, 0, n) &&
        ivIntersect(basis, tset(o, travelS(world, "ram", dist(o, t)) * 1000, 0, t)).length);
      // seit 03.12.2026 gehen die Abschickzeiträume vor: könnte eine solche Off nur außerhalb los, sagt der Hinweis das
      const kannInnen = villages.some(o => o.offHier && !offImTrain.has(o.id) && offZuerst(o, t, 0, n) && att.get(o.att).wunsch.length &&
        ivIntersect(agInnen(t, n), zeitBasis(AZ(t), abNach(o, att.get(o.att).wunsch), travelS(world, "ram", dist(o, t)) * 1000, 0)).length);
      warnings.push({art: "reihenfolge", ziel: t.id, text: "Ziel " + t.x + "|" + t.y + ": " + (d >= 0
        ? "erster AG geht " + dauerText(d) + " vor der Clean-Off los" : "Clean-Off geht nur " + dauerText(-d) + " vor dem ersten AG los (Vorlauf " + dauerText(lead) + ")") +
        (!kann ? "; keine Off läuft lang genug, um vor dem AG loszugehen" : R.offZuerst < R.ausFlow && !kannInnen
          ? "; die Offs, die vorher losgehen könnten, müssten außerhalb deiner Abschickzeiträume los (die gehen vor)"
          : "; die Offs, die vorher losgehen könnten, sind für andere Ziele nötig")});
    }
    return {id: t.id, x: t.x, y: t.y, geadelt: true, clean: offs.length, zusatz: offs.filter(o => o.zusatz).length, ags: ags.length, offZuerst: zuerst, T: b.T,
            soll: richtwert(t), offFehlt: Math.max(0, richtwertEff(t) - offs.filter(o => !o.zusatz).length), offImTrain: traegtOff(t), assignee: t.assignee != null ? t.assignee : null,
            agVon: [...new Set(ags.map(i => i.att))]};
  });
  items.forEach(it => {
    if (istNacht(world, it.arrivalMs)) it.nacht = true;
    // Abschickzeit außerhalb der Wunschzeiträume und nachts (v0.5): markiert, damit der Spieler es sieht
    const w = it.kind === "fake" ? att.get(it.att).wunschF : att.get(it.att).wunsch;
    if (w.length && !ivHas(w, it.sendMs)) it.ausserhalb = true;
    if (istNacht(world, it.sendMs)) it.nachtSenden = true;
    // Laufzeit über dem Richtwert (Dennis 11.11.2026): Offs mit ihrem Wert, AGs (auch mit der Off im Train) mit dem der AGs
    if (it.kind !== "fake" && it.travelMs > (it.kind === "ag" ? maxAgS : maxOffS) * 1000) it.zuLang = true;
  });
  const zuLang = items.filter(it => it.zuLang && !it.zusatz), zuLangZ = items.filter(it => it.zuLang && it.zusatz);
  const lwert = "(" + [maxOffS < Infinity ? "Offs " + cfg.max_lauf_off_h + " h" : "", maxAgS < Infinity ? "AGs " + cfg.max_lauf_ag_h + " h" : ""].filter(Boolean).join(", ") + ")";
  if (zuLang.length) warnings.push({art: "laufzeit", text: new Set(zuLang.map(it => it.att + ":" + it.aktion)).size +
    " Abschickvorgänge mit Laufzeit über dem Richtwert " + lwert + ", nötig für diese Ziele" +
    (zuLangZ.length ? "; dazu " + zuLangZ.length + " zusätzliche Offs (freie Offs verteilt)" : "")});
  else if (zuLangZ.length) warnings.push({art: "laufzeit", text: zuLangZ.length + " zusätzliche Offs mit Laufzeit über dem Richtwert " + lwert + " (freie Offs verteilt)"});
  if (cfg.off_first && zusatzNachAG) warnings.push({art: "zusatz", text: zusatzNachAG + (zusatzNachAG === 1 ? " zusätzliche Off geht" : " zusätzliche Offs gehen") +
    " erst nach dem ersten AG ihres Ziels los (kommen vorher an); die nötigen Clean-Offs gehen vorher los"});
  if (vorlaufMs && T0 < Infinity) {
    const fr = items.filter(it => it.kind === "fake"), erste = fr.length ? Math.min(...fr.map(it => it.sendMs)) : null;
    const kern1 = items.filter(it => it.kind !== "fake").map(it => it.sendMs);
    const t1 = kern1.length ? Math.min(...kern1) : T0;
    const ohne = g => [...att.values()].filter(a => fakeFrueh.has(a.id) && !fakeFrueh.get(a.id).length && fruehGrund.get(a.id) === g).map(a => a.name);
    const oz = ohne("zeitraum"), of = ohne("fakes");
    warnings.push({art: "vorlauf", text: "Fake-Vorlauf " + vorlaufText + ": erste Off oder AG " + fmtZeit(t1).slice(0, 16) +
      (erste != null ? ", erste Fakes " + fmtZeit(erste).slice(0, 16) + " (" + (Math.round((t1 - erste) / 360000) / 10).toLocaleString("de-DE") + " h vorher)" : ", keine Fakes") +
      (oz.length ? "; keine frühen Fakes bei " + oz.join(", ") + ", kein Abschickzeitraum in dieser Spanne" : "") +
      (of.length ? "; so früh keine Fakes möglich für " + of.join(", ") : "")});
  }
  const sitzungen = sitzungsListe(items, att, world);
  const hinweise = streng ? [] : zeitHinweise(items, att, world);
  const aussenKern = items.filter(it => it.ausserhalb && it.kind !== "fake");
  if (aussenKern.length) warnings.push({art: "ausserhalb", text: new Set(aussenKern.map(it => it.att + ":" + it.aktion)).size +
    " Abschickvorgänge für Offs und AGs außerhalb der Abschickzeiträume" + (aussenKern.some(it => it.nachtSenden) ? ", davon nachts" : "") +
    (aussenKern.some(it => it.zusatz) ? ", davon " + new Set(aussenKern.filter(it => it.zusatz).map(it => it.att + ":" + it.aktion)).size + " zusätzliche Offs" : "") + ", siehe Hinweise je Angreifer"});
  // fester Zeitpunkt als Ursache (Dennis 08.12.2026 14:51, 1a): nur Start eingetragen, deshalb außerhalb der Abschickzeiträume
  const einOA = EIN.filter(a => a.oa);
  if (aussenKern.length && einOA.length && einOA.every(a => a.from === a.to))
    warnings.push({art: "zeitpunkt", text: "Die Ankunft ist ein fester Zeitpunkt (bei der Ankunft nur der Start ausgefüllt): alle Offs und AGs landen genau dann, " +
      "deshalb gehen " + new Set(aussenKern.map(it => it.att + ":" + it.aktion)).size + " Abschickvorgänge außerhalb der Abschickzeiträume los" +
      (aussenKern.some(it => it.nachtSenden) ? ", auch nachts" : "") + ". Mit einem Ankunftszeitraum (Ende eintragen) kann der Planer die Ankunft so legen, dass sie in die Abschickzeiträume passen."});
  if (items.some(it => it.nacht)) warnings.push({art: "nacht", text: "Ankünfte im Nachtbonus (" + world.night.start_hour + " bis " + world.night.end_hour + " Uhr)"});
  if (input.now != null && items.some(it => it.sendMs < input.now)) warnings.push({art: "vergangen", text: "Abschickzeiten in der Vergangenheit"});

  const offZielInfo = offZielListe.map(t => ({id: t.id, x: t.x, y: t.y, owner: t.owner, soll: t.soll, assignee: t.assignee,
    ist: items.filter(it => it.kind === "offziel" && it.t.id === t.id).length}));
  return {items, ziele: zielInfo, offZiele: offZielInfo, freieOffs: freieOffs.map(v => ({id: v.id, x: v.x, y: v.y, name: v.name, att: v.att, offPop: v.offPop, grund: freiGrund.get(v.id) || null})),
          freieAGs: agVillages.map(v => ({id: v.id, x: v.x, y: v.y, att: v.att, frei: v.nobles - verplanteAGs(v, trains)})).filter(x => x.frei > 0),
          warnings, stats: statistik(items, zielInfo, att), cfg, k, form, zeit, knapp, sitzungen, hinweise,
          fakeAufstocken: fakeAufstocken.map(x => ({att: x.a.id, soll: x.soll, ist: x.ist, vorher: x.vorher, grund: x.grund})),
          fakeReduziert: fakeReduziert.map(x => ({att: x.a.id, max: x.max, vorher: x.vorher, ist: x.ist})),
          wellen: wellenAn ? wellen.wellen : null,        // Fakewellen je Ankunftstag (29.12.2026)
          fakeSitzungen: wellen ? wellen.sitzungen : null,   // reine Fakepläne: Sitzungen mit egaler Reihenfolge und ihrem Spielraum
          fakeDoerfer: Object.fromEntries([...fakeDoerfer].map(([a, z]) => [a, z])),
          bewertung: bewertung(items, zielInfo, att, world, Math.max(0, +cfg.ankunft_spanne_h || 0) * 3600000),
          // Ankunftsteil je AG- und Off-Ziel (Häkchen je Zeitraum, 19.11.2026): {Ziel-ID: {from, to, nr}}
          ankZiel: Object.fromEntries(zielInfo.map(z => z.id).concat(offZielInfo.map(z => z.id)).map(id => { const a = AZ0({id}); return [id, {from: a.from, to: a.to, nr: a.nr}]; })),
          oaTeile: OA.map(a => ({from: a.from, to: a.to, nr: a.nr}))};
}

function addUnits(a, b) { const o = Object.assign({}, a); Object.keys(b).forEach(u => { o[u] = (o[u] || 0) + b[u]; }); return o; }
function verplanteAGs(v, trains) {
  let n = 0;
  trains.forEach(gs => gs.forEach(g => { if (g.v.id === v.id) n += g.n; }));
  return n;
}
/** Langsamste Einheit eines Befehls (für Laufzeit und slowest_unit); Ramme vor Katapult bei gleichem Tempo. */
function langsamste(units, world) {
  if (!units) return "ram";
  const sp = (world || WORLD_DEFAULT).speed;
  let best = null;
  UNITS.forEach(u => { if ((units[u] || 0) > 0 && (best == null || sp[u] > sp[best])) best = u; });
  return best || "ram";
}

/** Zulässige Blockbeginne T eines Befehls: T + offset im Ankunftszeitraum (fester Zeitpunkt: T darauf) und
    T + offset − Laufzeit im Abschickfenster. */
function zeitBasis(A, fenster, travelMs, offset) {
  const ank = A.from === A.to ? [[A.from + offset, A.to + offset]] : [[A.from, A.to]];
  return ivShift(ivIntersect(ank, ivShift(fenster, travelMs)), -offset);
}

/** Zeitpunkt, der in den meisten Intervallen liegt; innerhalb der Wunschzeiträume zählt jedes Intervall 1,5-fach.
    Bei Gleichstand die Mitte der besten Punkte. null bei leerer Liste. */
function dichtesterPunkt(ivs, wunsch) {
  if (!ivs.length) return null;
  const liste = ivs.length > 3000 ? ivs.filter((x, i) => i % Math.ceil(ivs.length / 3000) === 0) : ivs;
  const punkte = [];
  liste.forEach(([a, b]) => { punkte.push(a, b, (a + b) / 2); });
  (wunsch || []).forEach(([a, b]) => { punkte.push(a, b); });
  let best = -1, bp = [];
  // Zählung per Binärsuche statt über alle Intervalle (v0.6, reine Fake-Pläne mit mehreren Zeiträumen): Intervalle mit
  // a ≤ p ≤ b = (Anfänge ≤ p) minus (Enden < p); gleiches Ergebnis wie die direkte Zählung
  const anf = liste.map(x => x[0]).sort((p, q) => p - q), end = liste.map(x => x[1]).sort((p, q) => p - q);
  const zaehl = (arr, p, strikt) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (strikt ? arr[m] < p : arr[m] <= p) lo = m + 1; else hi = m; } return lo; };
  punkte.forEach(p => {
    const n = zaehl(anf, p, false) - zaehl(end, p, true);
    if (!n) return;
    const w = n * (ivHas(wunsch || [], p) ? 1.5 : 1);
    if (w > best + 1e-9) { best = w; bp = [p]; } else if (Math.abs(w - best) <= 1e-9) bp.push(p);
  });
  if (!bp.length) return null;
  bp.sort((x, y) => x - y);
  return bp[bp.length >> 1];
}
/** Sitzungen aus sortierten Abschickzeiten: Pausen über SITZUNG_PAUSE_MS trennen. */
function sitzungenAus(arr) {
  const out = [];
  arr.forEach(s => { const l = out[out.length - 1]; if (l && s - l[1] <= SITZUNG_PAUSE_MS) l[1] = s; else out.push([s, s]); });
  return out;
}
function einsortieren(arr, s) {
  let lo = 0, hi = arr.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < s) lo = m + 1; else hi = m; }
  arr.splice(lo, 0, s);
}
function nachbarAbstand(arr, s) {
  let lo = 0, hi = arr.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < s) lo = m + 1; else hi = m; }
  return Math.min(lo < arr.length ? arr[lo] - s : Infinity, lo > 0 ? s - arr[lo - 1] : Infinity);
}

/** Ankunftszeit je Block (v0.5, Spezifikation 15): Offs und AGs so legen, dass jeder Angreifer möglichst wenige und
    kurze Sitzungen hat, innerhalb seiner Wunschzeiträume, mit Mindestabstand (hart) und Mindestabstandtendenz (weich).
    Danach füllen die Fakes Lücken in diesen Sitzungen. Suche Block für Block über ein Raster der zulässigen Zeiten,
    mehrere Startlagen, der beste Plan bleibt. */
function zeitenPlanen(blocks, ctx) {
  const {A, att, gapMs, rng, warnings, world} = ctx;
  const R = ctx.R || RANGFOLGE.standard;
  // Zeiten nachjustieren (03.12.2026): Sitzungen und Ankunft je Spieler zählen nur ein Zwanzigstel, damit Blöcke nur rücken,
  // wo Mindestabstand, Abstandstendenz oder Zeiträume es verlangen (eine Minute Verschiebung kostet HALTEN_KOSTEN)
  const RS = ctx.halten ? Object.assign({}, R, {sitzung: R.sitzung / 20, minute: R.minute / 20, ank: (R.ank || 0) / 20}) : R;
  const zielMs = Math.max(gapMs, ctx.zielMs || 0);
  // fest: alle Zeiträume für Offs und AGs sind Zeitpunkte (Häkchen je Zeitraum, 19.11.2026: je Ziel ein eigener Teil)
  const fest = (ctx.OA && ctx.OA.length ? ctx.OA : [A]).every(a => a.from === a.to);
  blocks.forEach(b => {
    // Fakes in jedem Ankunftszeitraum mit Häkchen „Fakes“ (v0.6), Offs und AGs im Teil ihres Ziels (19.11.2026)
    const fen = b.art === "fake" ? (ctx.ANKF ? ctx.ANKF(b.ziel) : ctx.ANK && ctx.ANK.length ? ctx.ANK : [A]) : [ctx.AZ ? ctx.AZ(b.ziel) : A];
    let s = [];
    fen.forEach(a => {
      let x = [[a.from, a.to]];
      // zusätzliche Offs (streng) nur in den Abschickzeiträumen des Spielers
      b.items.forEach(it => {
        const g = att.get(it.att), fk = it.kind === "fake" && g.wunschF, gw = fk ? g.wunschF : g.wunsch, gf = fk ? g.fensterF : g.fenster;
        const f0 = it.streng && gw.length ? gw : gf;
        x = ivIntersect(x, zeitBasis(a, it.kind !== "fake" && it.v && it.v.ab > 0 ? ivIntersect(f0, [[it.v.ab, 8.64e15]]) : f0, it.travelMs, it.offset));
      });
      s = s.concat(x);
    });
    b.tset = fen.length > 1 ? ivNorm(s) : s;
    const akt = new Map();
    b.items.forEach(it => { if (!akt.has(it.aktion)) akt.set(it.aktion, {att: it.att, rel: it.offset - it.travelMs}); });
    b.aktionen = [...akt.values()];
    b.innenDicht = false; b.T = null;
    const a = b.aktionen;
    for (let i = 0; i < a.length && !b.innenDicht; i++)
      for (let j = i + 1; j < a.length; j++) if (a[i].att === a[j].att && Math.abs(a[i].rel - a[j].rel) < gapMs) { b.innenDicht = true; break; }
  });
  let ok = 0, ohne = 0, gezwungen = 0, gestrichen = 0;
  const kern = [], fakes = [];
  blocks.forEach(b => {
    if (b.tset.length) { (b.art === "fake" ? fakes : kern).push(b); return; }
    if (b.art === "fake") { gestrichen++; return; }
    ohne++;
    warnings.push({art: "zeit", ziel: b.ziel.id, text: (b.art === "ag" ? "Ziel " : "Off auf ") + b.ziel.x + "|" + b.ziel.y + ": keine passende Ankunftszeit"});
  });

  // Kosten: Lage zu den Wunschzeiträumen je Abschickvorgang, Sitzungen und Abstände je Angreifer
  const ausK = (a, s) => {
    if (ctx.streng) return 0;
    const d = ivAbstand(att.get(a).wunsch, s);
    return d ? (R.aus + d / 60000 * R.ausMin) * (istNacht(world, s) ? R.nacht : 1) : 0;
  };
  const sitzK = arr => {
    if (!arr.length) return 0;
    let c = 0, st = arr[0];
    for (let i = 1; i < arr.length; i++) {
      const g = arr[i] - arr[i - 1];
      if (g > SITZUNG_PAUSE_MS) { c += RS.sitzung + (arr[i - 1] - st) / 60000 * RS.minute; st = arr[i]; }
      else if (g < gapMs) c += HART;
      else if (g < zielMs) c += (zielMs - g) / 1000 * R.eng;
    }
    return c + RS.sitzung + (arr[arr.length - 1] - st) / 60000 * RS.minute;
  };
  const proAtt = new Map();
  kern.forEach(b => b.aktionen.forEach(x => { if (!proAtt.has(x.att)) proAtt.set(x.att, new Set()); proAtt.get(x.att).add(b); }));
  const T = new Map();
  // Ankunft je Zielspieler bündeln (Dennis 03.12.2026 17:06, 17:14): alle AG- und Off-Ziele eines Besitzers möglichst innerhalb
  // ctx.spanneMs; jede Minute darüber kostet R.ank (4: eine Stunde zu breit wiegt wie eine Sitzung, beides gleich wichtig)
  const spanne = ctx.spanneMs || 0, besitzerVon = b => (b.art === "ag" || b.art === "offziel") && b.ziel && b.ziel.owner != null ? b.ziel.owner : null;
  // Zeiten nachjustieren (03.12.2026 18:18): jede Minute Verschiebung gegenüber dem vorigen Plan kostet HALTEN_KOSTEN, und
  // gesucht wird nur HALTEN_MS um die alte Lage (sonst im ganzen Zeitraum), damit der Plan bleibt und nur rückt
  const halten = ctx.halten || null;
  const haltK = (b, tNeu) => { const t0 = halten && halten.get(b.key); return t0 != null ? Math.abs(tNeu - t0) / 60000 * HALTEN_KOSTEN : 0; };
  const haltNah = (b, liste) => {
    const t0 = halten && halten.get(b.key);
    if (t0 == null) return liste;
    const nah = liste.filter(c => Math.abs(c - t0) <= HALTEN_MS);
    return nah.length ? nah : liste;
  };
  const proBesitzer = new Map();
  if (R.ank && spanne > 0) kern.forEach(b => { const o = besitzerVon(b); if (o == null) return; if (!proBesitzer.has(o)) proBesitzer.set(o, []); proBesitzer.get(o).push(b); });
  const ankK = (b, tNeu) => {
    const o = besitzerVon(b), l = o != null && proBesitzer.get(o);
    if (!l || l.length < 2) return 0;
    let lo = tNeu, hi = tNeu;
    l.forEach(x => { if (x === b) return; const t = T.get(x); if (t == null) return; if (t < lo) lo = t; if (t > hi) hi = t; });
    return Math.max(0, hi - lo - spanne) / 60000 * RS.ank;
  };
  const sendsVon = (a, ersatz, tNeu) => {
    const arr = [];
    proAtt.get(a).forEach(b => {
      const t = b === ersatz ? tNeu : T.get(b);
      if (t != null) b.aktionen.forEach(x => { if (x.att === a) arr.push(t + x.rel); });
    });
    return arr.sort((p, q) => p - q);
  };
  // je Block die Abstände seiner Abschickvorgänge je Angreifer (sortiert); beim Bewerten eines Kandidaten werden sie in die
  // sortierten Abschickzeiten der übrigen Blöcke eingemischt, ohne neu zu sortieren
  kern.forEach(b => {
    b.relJe = new Map();
    b.aktionen.forEach(x => { if (!b.relJe.has(x.att)) b.relJe.set(x.att, []); b.relJe.get(x.att).push(x.rel); });
    b.relJe.forEach(l => l.sort((p, q) => p - q));
  });
  const mischen = (basis, rel, t) => {
    const out = new Array(basis.length + rel.length);
    let i = 0, j = 0, k = 0;
    while (i < basis.length || j < rel.length) {
      if (j >= rel.length || (i < basis.length && basis[i] <= rel[j] + t)) out[k++] = basis[i++];
      else out[k++] = rel[j++] + t;
    }
    return out;
  };
  const blockKosten = (b, tNeu, basen) => {
    let c = 0;
    b.relJe.forEach((rel, a) => { c += sitzK(basen ? mischen(basen.get(a), rel, tNeu) : sendsVon(a, b, tNeu)); });
    b.aktionen.forEach(x => { c += ausK(x.att, tNeu + x.rel); });
    return c + ankK(b, tNeu) + haltK(b, tNeu);
  };
  const basenOhne = b => {
    const m = new Map();
    b.relJe.forEach((_, a) => {
      const arr = [];
      proAtt.get(a).forEach(o => { if (o !== b && T.get(o) != null) o.aktionen.forEach(x => { if (x.att === a) arr.push(T.get(o) + x.rel); }); });
      m.set(a, arr.sort((p, q) => p - q));
    });
    return m;
  };
  const gesamt = () => {
    let c = 0;
    proAtt.forEach((_, a) => { c += sitzK(sendsVon(a, null, null)); });
    kern.forEach(b => b.aktionen.forEach(x => { c += ausK(x.att, T.get(b) + x.rel); }));
    proBesitzer.forEach(l => { const ts = l.map(b => T.get(b)).filter(t => t != null); if (ts.length > 1) c += Math.max(0, Math.max(...ts) - Math.min(...ts) - spanne) / 60000 * RS.ank; });
    return c;
  };
  const raster = ctx.schnell ? 60000 : 30000, fein = ctx.schnell ? 10 : 30;
  const kandidaten = b => haltNah(b, kandidatenAlle(b));
  const kandidatenAlle = b => {
    const out = [];
    b.tset.forEach(([l, u]) => {
      const lo = Math.ceil(l / 1000) * 1000, hi = Math.floor(u / 1000) * 1000;
      if (hi < lo) { out.push(l); return; }
      const n = Math.max(1, Math.min(240, Math.round((hi - lo) / raster)));
      for (let i = 0; i <= n; i++) out.push(lo + Math.round((hi - lo) * i / n / 1000) * 1000);
    });
    return out;
  };
  const anlegen = (b, basen) => {
    const out = [], d = Math.max(zielMs, gapMs, 1000);
    b.relJe.forEach((rel, a) => {
      const arr = basen.get(a) || [];
      const schritt = Math.max(1, Math.ceil(arr.length / 60));
      for (let i = 0; i < arr.length; i += schritt) rel.forEach(r => {
        [arr[i] - r - d, arr[i] - r + d].forEach(c => { c = Math.round(c / 1000) * 1000; if (ivHas(b.tset, c)) out.push(c); });
      });
    });
    return out;
  };
  const naechster = (b, w) => {
    let best = null, bd = Infinity;
    b.tset.forEach(([l, u]) => {
      const lo = Math.ceil(l / 1000) * 1000, hi = Math.floor(u / 1000) * 1000;
      const c = hi >= lo ? Math.min(hi, Math.max(lo, Math.round(w / 1000) * 1000)) : l;
      if (Math.abs(c - w) < bd) { bd = Math.abs(c - w); best = c; }
    });
    return best;
  };
  const startLage = (b, art) => {
    if (art === "halten" && halten && halten.has(b.key)) { const t0 = halten.get(b.key); return ivHas(b.tset, t0) ? t0 : naechster(b, t0); }
    if (art === "vorgabe" && ctx.vorgabe && ctx.vorgabe.has(b.key) && ivHas(b.tset, ctx.vorgabe.get(b.key))) return ctx.vorgabe.get(b.key);
    if (art === "frueh") return naechster(b, b.tset[0][0]);
    if (art === "spaet") return naechster(b, b.tset[b.tset.length - 1][1]);
    const w = b.aktionen.filter(x => ctx.anker && ctx.anker.has(x.att)).map(x => ctx.anker.get(x.att) - x.rel).sort((p, q) => p - q);
    return naechster(b, w.length ? w[w.length >> 1] : (b.tset[0][0] + b.tset[b.tset.length - 1][1]) / 2);
  };
  // Reihenfolge: Blöcke mit vielen Abschickvorgängen zuerst, Gleichstand per Zufall
  // eigener Zufall für die Reihenfolge (13.11.2026): vorläufige und endgültige Zeitplanung laufen gleich, egal wie viel
  // Zufall die Fakeverteilung dazwischen verbraucht; sonst verschoben sich Offs und AGs und vorher passende Fakes fielen weg
  const rngK = ctx.seed != null ? mulberry32(ctx.seed * 7919 + 17) : rng;
  const reihe = kern.map(b => ({b, r: rngK()})).sort((p, q) => q.b.aktionen.length - p.b.aktionen.length || p.r - q.r).map(x => x.b);
  const verbessern = maxPass => {
    for (let pass = 0; pass < maxPass; pass++) {
      let geaendert = false;
      for (const b of reihe) {
        const basen = basenOhne(b);
        let bestT = T.get(b), bestC = blockKosten(b, bestT, basen);
        for (const c of kandidaten(b)) { const k = blockKosten(b, c, basen); if (k < bestC - 1e-9) { bestC = k; bestT = c; } }
        // Stark bündeln (03.12.2026): auch Lagen, in denen ein Befehl dieses Blocks direkt neben einem Befehl desselben
        // Spielers aus einem anderen Block losgeht (Block an eine bestehende Sitzung anhängen)
        if (R.block) for (const c of haltNah(b, anlegen(b, basen))) { const k = blockKosten(b, c, basen); if (k < bestC - 1e-9) { bestC = k; bestT = c; } }
        for (let d = -fein; d <= fein; d++) {
          const c = bestT + d * 1000;
          if (d && ivHas(b.tset, c)) { const k = blockKosten(b, c, basen); if (k < bestC - 1e-9) { bestC = k; bestT = c; } }
        }
        // Nachjustieren: hält in ± 30 min nichts den Mindestabstand oder liegt außerhalb, dann im ganzen Zeitraum suchen
        if (halten && bestC >= Math.min(HART, R.aus)) for (const c of kandidatenAlle(b)) { const k = blockKosten(b, c, basen); if (k < bestC - 1e-9) { bestC = k; bestT = c; } }
        if (bestT !== T.get(b)) { T.set(b, bestT); geaendert = true; }
      }
      if (!geaendert) break;
    }
  };
  const lauf = art => {
    T.clear();
    kern.forEach(b => T.set(b, startLage(b, art)));
    if (!fest) verbessern(ctx.schnell ? 2 : 4);
    return {c: gesamt(), T: new Map(T)};
  };
  const starts = halten ? [ctx.vorgabe ? "vorgabe" : "halten"] : ctx.vorgabe ? ["vorgabe", "anker"] : ctx.schnell ? ["anker"] : ["anker", "frueh", "spaet"];
  let best = null;
  if (kern.length) starts.forEach(art => { const r = lauf(art); if (!best || r.c < best.c - 1e-9) best = r; });
  // Sitzungen auflösen (Dennis 06.12.2026 21:12: „Hier wäre ohne Probleme eine bessere, engere Clusterung möglich gewesen“):
  // die Suche oben verschiebt immer nur ein Ziel. Eine Sitzung, die erst verschwindet, wenn mehrere Ziele zugleich rücken (drei
  // AG-Trains, die nur zusammen in die Sitzung davor passen; einzeln kostet jeder Schritt mehr, als er bringt), blieb stehen.
  // Hier je Spieler jede Sitzung mit bis zu SITZ_AUFLOESEN_MAX Abschickvorgängen, kleine zuerst: alle ihre Ziele nacheinander
  // aus ihr heraus vor die Sitzung davor oder hinter die danach legen (je Ziel die günstigste Lage dort, die schon verlegten
  // zählen mit), dann zwei Durchgänge nachbessern; der Zug gilt, wenn der ganze Plan billiger wird. Nicht beim Nachjustieren,
  // nicht in der schnellen Suche, nicht bei festen Zeitpunkten; Zeitbudget ctx.aufloesenMs (Standard AUFLOESEN_MS).
  if (best && !fest && !halten && !ctx.schnell && ctx.aufloesen !== false && kern.length > 1) {
    const t0 = Date.now(), budget = ctx.aufloesenMs != null ? ctx.aufloesenMs : AUFLOESEN_MS;
    T.clear(); best.T.forEach((t, b) => T.set(b, t));
    let bestC = best.c;
    const sitzungenVon = a => {
      const arr = [];
      proAtt.get(a).forEach(b => { const t = T.get(b); if (t != null) b.aktionen.forEach(x => { if (x.att === a) arr.push({s: t + x.rel, b}); }); });
      arr.sort((p, q) => p.s - q.s);
      const out = [];
      arr.forEach(e => {
        const l = out[out.length - 1];
        if (l && e.s - l.bis <= SITZUNG_PAUSE_MS) { l.bis = e.s; l.bl.add(e.b); l.n++; } else out.push({von: e.s, bis: e.s, bl: new Set([e.b]), n: 1});
      });
      return out;
    };
    const versucht = new Set();
    for (let weiter = true; weiter && Date.now() - t0 < budget;) {
      weiter = false;
      for (const a of proAtt.keys()) {
        const si = sitzungenVon(a);
        if (si.length < 2) continue;
        const reihe2 = si.map((x, k) => k).filter(k => si[k].n <= SITZ_AUFLOESEN_MAX).sort((p, q) => si[p].n - si[q].n || si[p].von - si[q].von);
        for (const k of reihe2) {
          const S = si[k];
          for (const dir of [-1, 1]) {
            if (!si[k + dir] || Date.now() - t0 > budget) continue;
            const schl = a + ":" + dir + ":" + [...S.bl].map(b => b.key).sort().join(",");
            if (versucht.has(schl)) continue;
            versucht.add(schl);
            const vorher = new Map(T);
            const inS = b => b.aktionen.filter(x => x.att === a && T.get(b) + x.rel >= S.von && T.get(b) + x.rel <= S.bis);
            const bl = [...S.bl].map(b => ({b, x: inS(b)})).filter(e => e.x.length)
              .sort((p, q) => dir * (Math.min(...q.x.map(x => x.rel)) + T.get(q.b) - Math.min(...p.x.map(x => x.rel)) - T.get(p.b)));
            for (const {b, x} of bl) {
              const basen = basenOhne(b);
              const raus = c => x.every(y => (dir < 0 ? c + y.rel < S.von - SITZUNG_PAUSE_MS : c + y.rel > S.bis + SITZUNG_PAUSE_MS));
              let bc = null, bk = Infinity;
              for (const c of kandidatenAlle(b).concat(anlegen(b, basen))) {
                if (!raus(c)) continue;
                const kk = blockKosten(b, c, basen);
                if (kk < bk) { bk = kk; bc = c; }
              }
              if (bc != null) T.set(b, bc);
            }
            verbessern(2);
            const c = gesamt();
            if (c < bestC - 1e-9) { bestC = c; weiter = true; break; }
            T.clear(); vorher.forEach((t, b) => T.set(b, t));
          }
          if (weiter) break;
        }
        if (weiter) break;
      }
    }
    best = {c: bestC, T: new Map(T)};
  }
  const sends = new Map();
  kern.forEach(b => {
    b.T = best.T.get(b); ok++;
    if (b.innenDicht) { b.gapVerletzt = true; }
    b.aktionen.forEach(x => { if (!sends.has(x.att)) sends.set(x.att, []); sends.get(x.att).push(b.T + x.rel); });
  });
  sends.forEach(arr => arr.sort((p, q) => p - q));
  kern.forEach(b => {
    if (b.gapVerletzt || b.aktionen.some(x => { const arr = sends.get(x.att), s = b.T + x.rel;
      return arr.some(y => y !== s && Math.abs(y - s) < gapMs); })) { b.gapVerletzt = true; gezwungen++; }
  });
  const sitzungen = new Map();
  sends.forEach((arr, a) => sitzungen.set(a, sitzungenAus(arr)));

  // Fakes in die Lücken der Sitzungen (mit Rand); reine Fake-Spieler in ihre eine Fake-Sitzung
  if (!ctx.nurKern) {
    const fruehVon = a => (ctx.fakeFrueh && ctx.fakeFrueh.get(a)) || [];
    const extraVon = a => (ctx.fakeExtra && ctx.fakeExtra.get(a)) || [];          // zusätzliche Fake-Sitzungen (13.11.2026)
    // übrige Fakes nur in den Sitzungen (mit Rand); die frühe Sitzung gehört den Vorlauf-Fakes (Dennis 13.11.2026)
    const erlaubt = a => {
      const s = sitzungen.get(a), g = att.get(a);
      if (s && s.length) {
        const f = ivNorm(s.map(([x, y]) => [x - FAKE_RAND_MS, y + FAKE_RAND_MS]));
        if (!g || !g.fakeGetrennt) return f;
        const fw = ivIntersect(f, g.wunschF);                // eigene Zeiträume für Fakes (19.11.2026)
        if (fw.length) return fw;
      }
      if (ctx.streng) return [[0, Number.MAX_SAFE_INTEGER]];
      const fa = ctx.fakeAnker && ctx.fakeAnker.get(a);
      return fa && fa.length ? ivNorm(fa) : [[0, Number.MAX_SAFE_INTEGER]];
    };
    const laenge = l => l.reduce((x, y) => x + y[1] - y[0], 0);
    // Fakes vor dem ersten AG (Dennis 08.12.2026 14:52), nach den endgültigen Zeiten der Offs und AGs; möglichst früh
    let agErst = Infinity, kernErst = Infinity;
    kern.forEach(b => { if (b.T != null) b.items.forEach(it => { const s = b.T + it.offset - it.travelMs; if (it.kind === "ag") agErst = Math.min(agErst, s); kernErst = Math.min(kernErst, s); }); });
    let agAtt = null;
    kern.forEach(b => { if (b.T != null) b.items.forEach(it => { if (it.kind === "ag" && b.T + it.offset - it.travelMs === agErst) agAtt = it.att; }); });
    let vorAgWeg = 0;
    const fakeGrenze = ctx.fakesVorAG && agErst < Infinity ? [[-8.64e15, fakeGrenzeAus(agErst, agAtt, sitzungen)]] : null;
    fakes.map(b => ({b, r: rng(), l: laenge(b.tset)})).sort((p, q) => p.l - q.l || p.r - q.r).forEach(({b}) => {
      const x = b.aktionen[0];
      if (!sends.has(x.att)) sends.set(x.att, []);
      const arr = sends.get(x.att);
      // Fakewellen (29.12.2026): die Abschickzeit steht schon fest
      if (b.wellenT != null) { b.T = b.wellenT; ok++; einsortieren(arr, b.T + x.rel); return; }
      // Vorlauf-Fakes in die frühe Sitzung, die übrigen in die Sitzungen; nur wo dort kein Platz ist, in die andere
      // (Dennis 13.11.2026: vorher durften alle Fakes in die frühe Sitzung, sie hatte dann bis zu drei Viertel)
      const tsh = fakeGrenze ? ivIntersect(ivShift(b.tset, x.rel), fakeGrenze) : ivShift(b.tset, x.rel), frueh = ivIntersect(tsh, fruehVon(x.att)), normal = ivIntersect(tsh, erlaubt(x.att));
      const extraS = ivIntersect(tsh, extraVon(x.att));
      // 2a (Dennis 08.12.2026 18:17): alle Möglichkeiten zugleich, auch eine eigene Fake-Sitzung; gewählt wird die früheste,
      // eine neue Sitzung kostet so viel wie FAKE_NEU_SITZUNG_H Stunden später
      const eigen = ctx.fakeEigen ? ivIntersect(tsh, ctx.fakeEigen.get(x.att) || []) : null;
      const alle = eigen ? ivIntersect(ivNorm([].concat(frueh, normal, extraS, eigen)), att.get(x.att).wunschF) : [];
      const versuche = alle.length ? [alle] : b.frueh ? [frueh, normal, extraS] : [normal, extraS, frueh];
      const wunsch = ctx.streng ? [] : (att.get(x.att).wunschF || att.get(x.att).wunsch);
      const spanne = arr.length ? [arr[0], arr[arr.length - 1]] : null;
      let bestS = null, bestW = -Infinity, bereich = [];
      const pruef = c => {
        c = Math.round(c / 1000) * 1000;
        if (!ivHas(bereich, c) || !ivHas(b.tset, c - x.rel)) return;
        const d = nachbarAbstand(arr, c);
        if (d < gapMs) return;
        // die frühe Fake-Sitzung (Vorlauf) zählt wie die Spanne der übrigen Befehle, sonst bliebe sie leer
        const raus = !alle.length && spanne && !ivHas(fruehVon(x.att), c) ? Math.max(0, spanne[0] - c, c - spanne[1]) : 0;
        // möglichst früh (Dennis 08.12.2026 14:52): je Stunde nach dem ersten Off- oder AG-Abschick etwas weniger wert; mit
        // eigenen Fake-Sitzungen (2a) ab jetzt gezählt, eine neue Sitzung kostet FAKE_NEU_SITZUNG_H Stunden
        const bezug = alle.length ? ctx.jetzt : kernErst;
        const spaet = fakeGrenze && bezug < Infinity ? Math.max(0, c - bezug) / 3600000 * FAKE_FRUEH_H : 0;
        const neu = alle.length && !arr.some(y => Math.abs(y - c) <= SITZUNG_PAUSE_MS) ? FAKE_NEU_SITZUNG_H * FAKE_FRUEH_H : 0;
        const w = Math.min(d, zielMs * 2) / 1000 * 10 - raus / 60000 * 2 + (ivHas(wunsch, c) ? 5 : 0) - spaet - neu;
        if (w > bestW) { bestW = w; bestS = c; }
      };
      for (const v of versuche) {
        bereich = v;
        bereich.forEach(([l, u]) => {
          pruef(l); pruef(u);
          for (let i = 0; i < arr.length; i++) {
            if (arr[i] < l - zielMs * 2 || arr[i] > u + zielMs * 2) continue;
            pruef(arr[i] + zielMs); pruef(arr[i] - zielMs);
            if (i + 1 < arr.length) pruef((arr[i] + arr[i + 1]) / 2);
          }
          if (!arr.length) pruef((l + u) / 2);
        });
        if (bestS != null) break;
      }
      if (bestS == null) { if (fakeGrenze && !tsh.length) vorAgWeg++; else gestrichen++; return; }
      b.T = bestS - x.rel; ok++;
      einsortieren(arr, bestS);
    });
    if (gestrichen) warnings.push({art: "fake", text: gestrichen + " Fakes entfallen: kein Platz im Mindestabstand innerhalb der Abschicksitzungen"});
    if (vorAgWeg) warnings.push({art: "fake", text: vorAgWeg + " Fakes entfallen: sie könnten erst mit den AG-Trains losgehen, Fakes gehen aber nur vor der Sitzung des ersten AG los" +
      (ctx.fakeFrueh && ctx.fakeFrueh.size ? "" : ". Mit „Erste Fakes vor der ersten Off“ bekommen sie eine eigene frühe Sitzung")});
  }
  if (gezwungen) warnings.push({art: "abstand", text: gezwungen + " Ziele mit Befehlen ohne Mindestabstand von " + gapMs / 1000 + " s (fester Zeitpunkt oder zu dichte Laufzeiten)" +
    (halten ? "; beim Nachjustieren bleiben die Dörfer je Ziel, liegen zwei Befehle eines Spielers im selben Ziel zu dicht, hilft nur „Berechnen“" : "")});
  return {ok, ohne, gezwungen, gestrichen, sitzungen, kosten: best ? best.c : 0};
}

/** Sitzungen je Angreifer aus den fertigen Befehlen: Beginn, Ende, Abschickvorgänge, nachts, außerhalb. */
function sitzungsListe(items, att, world) {
  const jeAtt = new Map();
  const gesehen = new Set();
  items.forEach(it => {
    const key = it.att + ":" + it.aktion;
    if (gesehen.has(key)) return;
    gesehen.add(key);
    if (!jeAtt.has(it.att)) jeAtt.set(it.att, []);
    jeAtt.get(it.att).push(it);
  });
  const out = {};
  att.forEach(a => {
    const its = (jeAtt.get(a.id) || []).slice().sort((p, q) => p.sendMs - q.sendMs);
    const liste = [];
    its.forEach(it => {
      const l = liste[liste.length - 1];
      if (!l || it.sendMs - l.bis > SITZUNG_PAUSE_MS) liste.push({von: it.sendMs, bis: it.sendMs, n: 0, kern: 0, offs: 0, ags: 0, fakes: 0, nachts: false, ausserhalb: 0});
      const z = liste[liste.length - 1];
      z.bis = it.sendMs; z.n++;
      // Offs und AGs getrennt (Dennis 13.11.2026 09:09: „3 Offs und AGs“ um 22 Uhr sah nach AGs über der Laufzeit-Grenze aus)
      if (it.kind === "fake") z.fakes++; else { z.kern++; if (it.kind === "ag") z.ags++; else z.offs++; }
      if (it.nachtSenden) z.nachts = true;
      if (it.ausserhalb && it.kind !== "fake") z.ausserhalb++;
    });
    out[a.id] = liste;
  });
  return out;
}

/** Hinweise je Angreifer: wie die Abschickzeiträume für die Offs und AGs außerhalb zu erweitern wären. */
function zeitHinweise(items, att, world) {
  const hm = ms => { const p = berlinParts(ms); return pad(p.d) + "." + pad(p.mo) + ". " + pad(p.h) + ":" + pad(p.mi); };
  const ab5 = ms => Math.floor(ms / 300000) * 300000, auf5 = ms => Math.ceil(ms / 300000) * 300000;
  const out = [];
  att.forEach(a => {
    // ein Abschickvorgang je Befehl oder ganzem Train (Aktion), nicht je AG (bis 12.11.2026 je Einzelbefehl gezählt)
    const erste = new Map();
    items.forEach(it => { if (it.att === a.id && it.ausserhalb && it.kind !== "fake") { const k = it.aktion; if (!erste.has(k) || it.sendMs < erste.get(k)) erste.set(k, it.sendMs); } });
    const s = [...erste.values()].sort((p, q) => p - q);
    if (!s.length) return;
    sitzungenAus(s).forEach(([von, bis]) => {
      const n = s.filter(x => x >= von && x <= bis).length;
      const nachts = s.some(x => x >= von && x <= bis && istNacht(world, x));
      const v5 = ab5(von), b5 = auf5(bis + 1);
      let text = null;
      let nah = null, nd = Infinity;
      a.wunsch.forEach(w => { const d = bis < w[0] ? w[0] - bis : von - w[1]; if (d >= 0 && d < nd) { nd = d; nah = w; } });
      if (nah && nd <= 3 * 3600000) {
        text = bis < nah[0] ? "Zeitraum " + hm(nah[0]) + " bis " + hm(nah[1]) + " früher beginnen: ab " + hm(v5)
                            : "Zeitraum " + hm(nah[0]) + " bis " + hm(nah[1]) + " länger: bis " + hm(b5);
      } else text = "zusätzlicher Zeitraum " + hm(v5) + " bis " + hm(b5);
      out.push({att: a.id, name: a.name, von: v5, bis: b5, n, nachts, text: text + " (" + n + (n === 1 ? " Abschickvorgang" : " Abschickvorgänge") + (nachts ? ", nachts" : "") + ")"});
    });
  });
  return out;
}

/** Kennzahlen für den Vergleich von Plänen (nur Offs und AGs). */
function bewertung(items, ziele, att, world, spanneMs) {
  const kern = items.filter(it => it.kind !== "fake");
  const vorg = new Map();
  kern.forEach(it => { const k = it.att + ":" + it.aktion; if (!vorg.has(k)) vorg.set(k, it); });
  let sitz = 0, dauer = 0;
  att.forEach(a => {
    const arr = [...vorg.values()].filter(it => it.att === a.id).map(it => it.sendMs).sort((p, q) => p - q);
    sitzungenAus(arr).forEach(([x, y]) => { sitz++; dauer += (y - x) / 60000; });
  });
  const v = [...vorg.values()];
  // Ankunft je Zielspieler (03.12.2026): Stunden, die die Ankünfte eines Besitzers über die Spanne hinaus streuen (je Ziel die
  // erste Ankunft); buendel = Sitzungen plus diese Stunden, beides gleich gewichtet
  let streu = 0;
  if (spanneMs > 0) {
    const ersteJe = new Map();
    kern.forEach(it => { if (it.t && it.t.owner != null && (it.kind === "ag" || it.kind === "clean" || it.kind === "offziel")) { const x = ersteJe.get(it.t.id); if (!x || it.arrivalMs < x.ms) ersteJe.set(it.t.id, {o: it.t.owner, ms: it.arrivalMs}); } });
    const jeO = new Map();
    ersteJe.forEach(({o, ms}) => { const r = jeO.get(o); jeO.set(o, r ? [Math.min(r[0], ms), Math.max(r[1], ms)] : [ms, ms]); });
    jeO.forEach(([lo, hi]) => { streu += Math.max(0, hi - lo - spanneMs) / 3600000; });
  }
  return {geadelt: ziele.filter(z => z.geadelt).length, aussen: v.filter(it => it.ausserhalb).length,
          nachtAussen: v.filter(it => it.ausserhalb && it.nachtSenden).length, sitzungen: sitz, dauerMin: Math.round(dauer),
          streuungStd: Math.round(streu * 10) / 10, buendel: sitz + streu};
}
/** true, wenn Bewertung a besser ist als b, je Rangfolge. */
function besser(a, b, rangfolge) {
  // buendel (03.12.2026): Sitzungen plus Stunden zu breiter Ankunft je Zielspieler; „laufzeit“ zählt nur Sitzungen wie bisher
  const reihe = rangfolge === "nachtruhe" ? ["nachtAussen", "geadelt", "aussen", "buendel", "dauerMin"]
              : rangfolge === "sitzungen" ? ["geadelt", "aussen", "buendel", "dauerMin", "nachtAussen"]
              : rangfolge === "laufzeit" ? ["geadelt", "aussen", "nachtAussen", "sitzungen", "dauerMin"]
              : ["geadelt", "aussen", "nachtAussen", "buendel", "dauerMin"];
  const wert = (z, k) => k === "buendel" && z[k] == null ? z.sitzungen : z[k];
  for (const k of reihe) {
    const x = k === "geadelt" ? -wert(a, k) : wert(a, k), y = k === "geadelt" ? -wert(b, k) : wert(b, k);
    if (x !== y) return x < y;
  }
  return false;
}
/** Bewertung eines anderen Ankunftszeitraums: Plan nur mit Offs und AGs, schnelle Zeitsuche. null bei Fehler. */
function bewerteAnkunft(input, A) {
  const cfg = Object.assign({}, input.cfg, {fakes_per_village: 0, extra_fakes: false});
  // arrivals ersetzen (19.11.2026): sonst rechnete der Vorschlag mit dem eingegebenen Zeitraum statt mit A
  const r = plan(Object.assign({}, input, {arrival: A, arrivals: [{from: A.from, to: A.to, oa: true, fake: true}], zielAnk: null, cfg, fakeTargets: [], extraFakeTargets: [], _schnell: true}));
  return r.fehler ? null : r.bewertung;
}
/** Andere Ankunftszeiträume gleicher Länge für den Vorschlag: 15-Minuten-Schritte bis 12 h vor und nach der Eingabe,
    nie im Nachtbonus (Dennis 21:26) und nicht so früh, dass schon vor jetzt abgeschickt werden müsste. */
function ankunftKandidaten(A, world, opt) {
  const o = Object.assign({schrittMin: 15, spanneH: 12, jetzt: null, mindestLaufMs: 0}, opt);
  const L = A.to - A.from, out = [];
  for (let d = -o.spanneH * 60; d <= o.spanneH * 60; d += o.schrittMin) {
    if (!d) continue;
    const from = A.from + d * 60000, to = from + L;
    if (o.jetzt != null && from - o.mindestLaufMs < o.jetzt + 60000) continue;
    let nacht = false;
    for (let t = from; t <= to && !nacht; t += 5 * 60000) if (istNacht(world, t)) nacht = true;
    if (nacht || istNacht(world, to)) continue;
    out.push({from, to});
  }
  return out;
}

function statistik(items, ziele, att) {
  const je = {};
  att.forEach(a => { je[a.id] = {name: a.name, clean: 0, ag: 0, fake: 0, rest: 0, vorgaenge: 0}; });
  const aktionen = new Set();
  items.forEach(it => {
    const s = je[it.att];
    if (!s) return;
    s[it.kind]++;
    if (!aktionen.has(it.aktion)) { aktionen.add(it.aktion); s.vorgaenge++; }
  });
  return {geadelt: ziele.filter(z => z.geadelt).length, ziele: ziele.length, je};
}

/* ---------- Prüfung ---------- */
/** Prüft einen fertigen Plan gegen die Regeln der Spezifikation. Gibt eine Liste von Verstößen zurück. */
function pruefePlan(res, input) {
  const world = input.world || makeWorld();
  const cfg = Object.assign({}, CFG_DEFAULT, input.cfg);
  const v = [];
  // Häkchen je Zeitraum (19.11.2026): Fakes in den Teilen mit „Fakes“, Offs und AGs im Teil ihres Ziels (res.ankZiel)
  const EIN = ankunftsListe(input), teile = a => tagesTeile(world, a);
  const OA = [].concat(...EIN.filter(a => a.oa).map(teile)), FK = [].concat(...EIN.filter(a => a.fake).map(teile));
  const ANK = FK.length ? FK : OA, A0 = OA.length ? OA[0] : ANK[0];
  const AZ = t => (t && res.ankZiel && res.ankZiel[t.id]) || A0;
  const drin = (a, ms) => ms >= a.from && ms <= a.to + (a.from === a.to ? 10000 : 0);
  const fenster = new Map((input.attackers || []).map(a => [a.id, ivNorm(a.windows && a.windows.length ? a.windows : (input.windows || []))]));
  const abJe = new Map();
  (input.attackers || []).forEach(a => (a.villages || []).forEach(x => { if (x.ab > 0) abJe.set(x.id, x.ab); }));
  const fensterF = new Map((input.attackers || []).map(a => [a.id, a.windowsFake && a.windowsFake.length ? ivNorm(a.windowsFake)
    : input.windowsFake != null ? ivNorm(input.windowsFake) : fenster.get(a.id)]));
  const gap = res.fakeSitzungen ? fakeTaktMs(cfg) : cfg.min_send_gap_s * 1000;
  // Einheiten je Dorf
  const verbrauch = new Map();
  res.items.forEach(it => {
    // fester Zeitpunkt: gestaffelte Clean-Offs landen vorher (off_staffel_max)
    const A = AZ(it.t);
    const vorFest = (it.kind === "clean" || it.kind === "offziel") && A.from === A.to && it.arrivalMs <= A.to && it.arrivalMs >= A.from - ((+cfg.off_staffel_max || 0) + 1) * 60000;
    if (it.kind === "fake" ? !ANK.some(a => drin(a, it.arrivalMs)) : !drin(A, it.arrivalMs) && !vorFest) v.push("Ankunft außerhalb des Zeitraums: " + it.v.id + " → " + it.t.id);
    if (istNacht(world, it.arrivalMs)) v.push("Ankunft im Nachtbonus: " + it.v.id + " → " + it.t.id);
    // v0.5: Zeiträume sind Wunsch, Befehle außerhalb müssen markiert sein; „streng“: nie außerhalb
    const ab = it.kind !== "fake" && it.v ? abJe.get(it.v.id) : 0;
    if (ab > 0 && it.sendMs < ab) v.push(it.v.name + ": " + it.kind + " vor der Rückkehr der Truppen abgeschickt");
    const fw = (it.kind === "fake" ? fensterF : fenster).get(it.att) || [];
    if (!ivHas(fw, it.sendMs) && (cfg.zeitraeume === "streng" || !it.ausserhalb) && fw.length)
      v.push("Abschickzeit außerhalb der Fenster ohne Markierung: " + it.v.id + " → " + it.t.id);
    if (input.now != null && it.sendMs < input.now) v.push("Abschickzeit vor der Berechnung: " + it.v.id);
    // feste AG-Laufzeit-Grenze (Dennis 12.11.2026, 7 h): nie länger
    if (it.kind === "ag" && cfg.lauf_ag_art !== "richtwert" && cfg.max_lauf_ag_h > 0 && it.travelMs > cfg.max_lauf_ag_h * 3600000 + 1000)
      v.push("AG über der Laufzeit-Grenze von " + cfg.max_lauf_ag_h + " h: " + it.v.id + " → " + it.t.id);
    if (it.sendMs !== it.arrivalMs - travelS(world, it.slow, dist(it.v, it.t)) * 1000) v.push("Laufzeit weicht von DS-Ultimate ab");
    if (it.kind === "ag" && dist(it.v, it.t) > world.snob_max_dist + 1e-9) v.push("AG außerhalb der Reichweite: " + it.v.id);
    if (it.kind === "fake") {
      const u = it.units;
      if (u.catapult + u.ram < 1) v.push("Fake ohne Katapult und Ramme");
      if (u.spy < 1) v.push("Fake ohne Späher: " + it.v.id);
      const rMax = (input.attackers || []).filter(a => a.id === it.att).map(a => a.rammenMax == null || a.rammenMax === "" ? 1 : +a.rammenMax)[0];
      if (u.ram > (rMax == null ? 1 : rMax)) v.push("Fake mit mehr Rammen als erlaubt: " + it.v.id);
      const andere = UNITS.filter(x => !["catapult", "spy", "ram"].includes(x) && u[x] > 0);
      if (andere.length) v.push("Fake mit anderen Einheiten: " + andere.join(", "));
      const vv = (input.attackers || []).flatMap(a => a.villages).find(x => x.id === it.v.id);
      const min = Math.ceil(vv.pts * world.fake_limit / 100);
      if (popOf(u, world.pop) < min) v.push("Fake unter dem Fakelimit: " + it.v.id);
    }
    if (!verbrauch.has(it.v.id)) verbrauch.set(it.v.id, emptyUnits());
    const s = verbrauch.get(it.v.id);
    UNITS.forEach(u => { s[u] += it.units[u] || 0; });
  });
  (input.attackers || []).forEach(a => a.villages.forEach(x => {
    const s = verbrauch.get(x.id);
    if (!s) return;
    UNITS.forEach(u => {
      const max = u === "snob" ? (x.nobles != null ? x.nobles : x.units.snob) : x.units[u];
      if (s[u] > max) v.push("Mehr " + u + " verplant als vorhanden in " + x.id + ": " + s[u] + " > " + max);
    });
  }));
  // Mindestabstand je Angreifer zwischen Abschickvorgängen
  const akt = new Map();
  res.items.forEach(it => { const key = it.att + ":" + it.aktion; if (!akt.has(key)) akt.set(key, {att: it.att, s: it.sendMs}); });
  const jeAtt = new Map();
  akt.forEach(x => { if (!jeAtt.has(x.att)) jeAtt.set(x.att, []); jeAtt.get(x.att).push(x.s); });
  jeAtt.forEach((arr, a) => {
    arr.sort((p, q) => p - q);
    for (let i = 1; i < arr.length; i++) if (arr[i] - arr[i - 1] < gap) v.push("Mindestabstand verletzt bei " + a);
  });
  // Einstellungen je Spieler: höchstens N Clean-Offs je Ziel („beitrag“), höchstens N Fakes je Dorf („dorf“)
  (input.attackers || []).forEach(a => {
    const n = a.cleanN != null && a.cleanN !== "" ? +a.cleanN : null, f = a.fakeN != null && a.fakeN !== "" ? +a.fakeN : null;
    if (a.cleanModus === "beitrag" && n != null) {
      const je = new Map();
      res.items.forEach(it => { if (it.kind === "clean" && it.att === a.id) je.set(it.t.id, (je.get(it.t.id) || 0) + 1); });
      je.forEach((x, z) => { if (x > n) v.push("Mehr als " + n + " Clean-Offs von " + a.id + " auf " + z); });
    }
    if (a.fakeModus === "dorf" && f != null) {
      const je = new Map();
      const kFake = it => res.wellen ? it.v.id + " am " + fmtZeit(it.arrivalMs).slice(0, 10) : it.v.id;      // Fakewellen: je Ankunftstag
      res.items.forEach(it => { if (it.kind === "fake" && it.att === a.id) je.set(kFake(it), (je.get(kFake(it)) || 0) + 1); });
      je.forEach((x, d) => { if (x > f) v.push("Mehr als " + f + " Fakes aus Dorf " + d); });
    }
  });
  // Reine Fakepläne (29.12.2026 13:25): jeder Fake einer Sitzung darf zu jeder Zeit dieser Sitzung losgehen
  (res.fakeSitzungen || []).forEach(z => res.items.forEach(it => {
    if (it.kind !== "fake" || it.att !== z.att || it.sendMs < z.von || it.sendMs > z.bis) return;
    if (!ANK.some(a => z.von + it.travelMs >= a.from && z.bis + it.travelMs <= a.to)) v.push("Reihenfolge in der Fake-Sitzung nicht egal: " + it.v.id + " → " + it.t.id);
  }));
  // Fakewellen (29.12.2026): je Ankunftstag kein Paar doppelt
  if (res.wellen) {
    const paar = new Set();
    res.items.forEach(it => { if (it.kind !== "fake") return; const k = it.v.id + " → " + it.t.id + " am " + fmtZeit(it.arrivalMs).slice(0, 10); if (paar.has(k)) v.push("Zwei Fakes aus demselben Dorf: " + k); paar.add(k); });
  }
  // je Ziel: Clean-Off vor dem ersten AG, AGs aus einem Dorf im Spielabstand
  const jeZiel = new Map();
  res.items.forEach(it => { if (it.kind === "ag" || it.kind === "clean") { if (!jeZiel.has(it.t.id)) jeZiel.set(it.t.id, []); jeZiel.get(it.t.id).push(it); } });
  jeZiel.forEach((its, z) => {
    const offs = its.filter(i => i.kind === "clean"), ags = its.filter(i => i.kind === "ag");
    if (ags.length && !offs.length) v.push("Ziel " + z + " ohne Clean-Off");
    // AGs je Ziel: k, aus einem Dorf mit Zustimmungs-Paladin 3 (Dennis 12.11.2026)
    const kZiel = cfg.ags_per_target === 5 ? 5 : 4;
    const palaDorf = new Set((input.attackers || []).flatMap(a => a.villages || []).filter(x => x.pala).map(x => x.id));
    if (ags.length && ags.length < kZiel && !(ags.length >= PALA_AGS && ags.every(i => palaDorf.has(i.v.id)))) v.push("Zu wenige AGs auf " + z + ": " + ags.length);
    if (ags.length && offs.length && Math.max(...offs.map(i => i.arrivalMs)) >= Math.min(...ags.map(i => i.arrivalMs))) v.push("Clean-Off nicht vor dem ersten AG: " + z);
    const jeDorf = new Map();
    ags.forEach(i => { if (!jeDorf.has(i.v.id)) jeDorf.set(i.v.id, []); jeDorf.get(i.v.id).push(i.arrivalMs); });
    jeDorf.forEach(arr => { arr.sort((p, q) => p - q); for (let i = 1; i < arr.length; i++) if (arr[i] - arr[i - 1] < world.attack_gap_ms) v.push("AGs aus einem Dorf enger als " + world.attack_gap_ms + " ms: " + z); });
  });
  return v;
}

/* ---------- Export ---------- */
/** Befehle für einen Export: art „alle“, „angriff“ (Clean-Offs, Offs, AGs) oder „fake“, wahlweise nur ein Angreifer. */
function exportAuswahl(items, art, attId) {
  return items.filter(it => (attId == null || it.att === attId) &&
    (art === "fake" ? it.kind === "fake" : art === "angriff" ? it.kind !== "fake" : true));
}

/** Dorfliste: Koordinaten je Dorf, mit oder ohne Namen, auch eingefügte Links wie „[Name (639|602) K66](…)“. */
function parseKoordListe(text) {
  const keys = [], seen = new Set(), re = /(\d{1,3})\|(\d{1,3})/g;
  let doppelt = 0, m;
  while ((m = re.exec(String(text || ""))) !== null) {
    const k = +m[1] * 1000 + +m[2];
    if (seen.has(k)) { doppelt++; continue; }
    seen.add(k); keys.push(k);
  }
  return {keys, doppelt};
}
/** Plan im Importformat von DS-Ultimate (Feldreihenfolge wie im DS-Ultimate-Export). */
/** Exporte für DS-Ultimate und DS Workbench immer nach Abschickzeit (Dennis 13.11.2026 15:00), bei gleicher Abschickzeit nach
    Ankunft (AGs eines Trains); Befehle ohne bekannte Abschickzeit nach ihrer Ankunft. Stabil, die Eingabe bleibt unverändert. */
function nachAbschick(items) {
  const k = it => it.sendMs != null && isFinite(it.sendMs) ? it.sendMs : it.arrivalMs;
  return items.map((it, i) => ({it, i})).sort((a, b) => k(a.it) - k(b.it) || a.it.arrivalMs - b.it.arrivalMs || a.i - b.i).map(x => x.it);
}
function toDSU(items, meta) {
  meta = meta || {};
  return {
    title: meta.title == null ? null : meta.title, uvMode: 0, world: meta.world || "de259", twWorld: meta.twWorld || meta.world || "de259",
    items: nachAbschick(zuegeBuendeln(items)).map(it => {
      const o = {source: it.v.id, destination: it.t.id, slowest_unit: it.kind === "fake" ? UNITS.indexOf("ram") : UNITS.indexOf(it.slow),
                 arrival_time: Math.floor(it.arrivalMs / 1000), type: DSU_TYPE[it.kind], support_boost: 0, tribe_skill: 0,
                 ms: ((it.arrivalMs % 1000) + 1000) % 1000};
      UNITS.forEach(u => { o[u] = nurZahl(exportEinheit(it, u)); });
      return o;
    }),
  };
}
/**
 * AG-Trains als ein Befehl (Dennis 14.11.2026 02:42): die AGs eines Trains aus einem Dorf (gleiche Aktion, gleiches Ziel) stehen im
 * Export als ein Befehl mit allen AGs und dem ganzen Begleitschutz, Ankunft und Abschick des ersten AGs; Zeiten nachträglich
 * anpassen heißt dann einen Befehl statt vier. Geteilt wird im Spiel (Train auf der Bestätigungsseite). Notiz „AG TRAIN“:
 * nimmt DS-Ultimate beim Import nicht an (weder JSON noch Workbench), nur über Mehrfach-Bearbeiten in DS-Ultimate.
 */
const AG_TRAIN_NOTIZ = "AG TRAIN";
function zuegeBuendeln(items) {
  const out = [], zug = new Map();
  items.forEach(it => {
    if (it.kind !== "ag" || it.aktion == null || !it.v || !it.t) { out.push(it); return; }
    const k = it.aktion + ":" + it.v.id + ":" + it.t.id, z = zug.get(k);
    if (!z) {
      const neu = Object.assign({}, it, {units: Object.assign({}, it.units), train: 1, trainItems: [it]});
      zug.set(k, neu); out.push(neu); return;
    }
    UNITS.forEach(u => { z.units[u] = (z.units[u] || 0) + (it.units[u] || 0); });
    z.train++; z.trainItems.push(it);
    if (it.arrivalMs < z.arrivalMs) { z.arrivalMs = it.arrivalMs; z.sendMs = it.sendMs; }
  });
  out.forEach(it => { if (it.train > 1) it.notiz = AG_TRAIN_NOTIZ; });
  return out;
}

/**
 * Export für DS Workbench („Aus Zwischenablage einfügen“ im Angriffsplaner), DS-Ultimate liest dasselbe als WB-Import.
 * Je Befehl eine Zeile „Herkunft&Ziel&langsamste Einheit&Ankunft in ms&Symbol&false&false&Truppen“; Truppen als die
 * zwölf Einheiten plus militia, jeweils Einheit=Base64 der Dezimalzahl, mit „/“ verbunden. Format laut Dennis
 * (09.11.2026, Beispielzeilen) und DSWB Attack#fromInternalRepresentation. Langsamste Einheit und Symbol wie in toDSU.
 */
const b64 = s => typeof btoa === "function" ? btoa(s) : Buffer.from(s, "utf8").toString("base64");
function toWB(items) {
  const zeilen = nachAbschick(zuegeBuendeln(items)).map(it => {
    const slow = it.kind === "fake" ? "ram" : it.slow;
    const truppen = UNITS.map(u => u + "=" + b64(exportEinheit(it, u))).concat("militia=" + b64("0"));
    return [it.v.id, it.t.id, slow, Math.round(it.arrivalMs), DSU_TYPE[it.kind], "false", "false", truppen.join("/")].join("&");
  });
  return zeilen.length ? zeilen.join("\n") + "\n" : "";
}

/* ---------- Eingelesener Plan: Fakes aufstocken (Reiter „DS Ultimate Config“, bis 14.11.2026 „Fakes aufstocken“, Dennis 13.11.2026 12:26, 1a und 2b) ----------
   Gespeicherte Pläne liegen am Ende meist in DS-Ultimate. Der Reiter liest so einen Plan ein (JSON wie toDSU, oder Zeilen
   wie toWB), trennt ihn in den Off- und AG-Plan und den Fake-Plan und stockt die Fakes je Spieler auf: aus seinen Dörfern
   laut Truppenübersicht (abzüglich der Truppen seiner Befehle im Plan), auf die Ziele des Plans, in seinen Abschicksitzungen
   aus dem Plan und notfalls in bis zu zwei zusätzlichen Fake-Sitzungen in seinen Abschickzeiträumen. Die Befehle des Plans
   bleiben unverändert; exportiert wird getrennt: Offs und AGs, alle Fakes (alte und neue). */
const unb64 = s => typeof atob === "function" ? atob(s) : Buffer.from(s, "base64").toString("utf8");
/**
 * Liest einen Angriffsplan aus DS-Ultimate (JSON mit items, wie toDSU) oder DS Workbench (eine Zeile je Befehl, wie toWB).
 * Ergebnis {items:[{nr, source, destination, slow, arrivalMs, type, units, fake, roh}], fehler:[], meta:{title, world, twWorld}}
 * oder {fehler:[…], items:[]} ohne erkennbaren Plan. fake: Symbol Fake (14).
 */
function parsePlan(text) {
  const s = String(text || "").trim();
  if (!s) return {items: [], fehler: [], meta: {}};
  const items = [], fehler = [];
  // Einheiten als Text (etwa „all“ aus einer Standard-Off, Dennis 14.11.2026): Zahl 0, der Text bleibt in text[Einheit]
  const einheit = (units, text, u, wert) => {
    const w = wert == null ? "" : String(wert).trim(), n = parseInt(w, 10);
    if (w && isNaN(n)) text[u] = w;
    units[u] = Math.max(0, n || 0);
  };
  const dazu = (nr, source, destination, slowIdx, slowName, arrivalMs, type, units, roh, text) => {
    if (!(source > 0) || !(destination > 0) || !(arrivalMs > 0)) { fehler.push("Befehl " + nr + ": Herkunft, Ziel oder Ankunft fehlt"); return; }
    const slow = slowName && UNITS.includes(slowName) ? slowName : UNITS[slowIdx] || (text.ram ? "ram" : langsamste(units)) || "ram";
    const it = {nr, source, destination, slow, arrivalMs, type: isNaN(type) ? null : type, units, fake: type === DSU_TYPE.fake, roh};
    if (Object.keys(text).length) it.text = text;
    items.push(it);
  };
  if (s[0] === "{" || s[0] === "[") {
    let d;
    try { d = JSON.parse(s); } catch (e) { return {items: [], fehler: ["Kein gültiges JSON (" + e.message + ")"], meta: {}}; }
    const arr = Array.isArray(d) ? d : d && Array.isArray(d.items) ? d.items : null;
    if (!arr) return {items: [], fehler: ["Keine Befehlsliste (items) gefunden"], meta: {}};
    arr.forEach((x, i) => {
      if (!x || typeof x !== "object") { fehler.push("Befehl " + (i + 1) + ": kein Objekt"); return; }
      const units = emptyUnits(), text = {};
      UNITS.forEach(u => einheit(units, text, u, x[u]));
      const ms = Math.max(0, Math.min(999, parseInt(x.ms, 10) || 0));
      dazu(i + 1, +x.source, +x.destination, parseInt(x.slowest_unit, 10), null, +x.arrival_time * 1000 + ms, parseInt(x.type, 10), units, x, text);
    });
    return {items, fehler, meta: Array.isArray(d) ? {} : {title: d.title == null ? null : d.title, world: d.world || null, twWorld: d.twWorld || null}};
  }
  s.split(/\r?\n/).map(z => z.trim()).filter(Boolean).forEach((z, i) => {
    const t = z.split("&");
    if (t.length < 5) { fehler.push("Zeile " + (i + 1) + ": nicht im Format von DS Workbench"); return; }
    const units = emptyUnits(), text = {};
    (t[7] || "").split("/").forEach(p => {
      const [u, b] = p.split("=");
      if (u in units && b) { let w = ""; try { w = unb64(b); } catch (e) { w = ""; } einheit(units, text, u, w); }
    });
    dazu(i + 1, +t[0], +t[1], NaN, t[2], +t[3], parseInt(t[4], 10), units, null, text);
  });
  return {items, fehler, meta: {}};
}
/** Art eines eingelesenen Befehls: „fake“, „ag“ (Symbol AG oder ein AG dabei) oder „off“ (alles andere). */
const importArt = it => it.fake ? "fake" : it.type === DSU_TYPE.ag || it.slow === "snob" || it.units.snob > 0 || !!(it.text && it.text.snob) ? "ag" : "off";
/** Export eingelesener und neuer Befehle: Befehle aus einem DS-Ultimate-JSON unverändert, neue wie in toDSU. */
function importDSU(items, meta) {
  meta = meta || {};
  return {
    title: meta.title == null ? null : meta.title, uvMode: 0, world: meta.world || "de259", twWorld: meta.twWorld || meta.world || "de259",
    items: nachAbschick(items).map(it => {
      if (it.roh) {
        // eingelesen: unverändert, außer die Ankunft wurde angeglichen oder gestaffelt
        const o = Object.assign({}, it.roh), sek = Math.floor(it.arrivalMs / 1000), ms = ((it.arrivalMs % 1000) + 1000) % 1000;
        if (+o.arrival_time !== sek || (+o.ms || 0) !== ms) { o.arrival_time = sek; o.ms = ms; }
        // aufgestockter AG-Begleitschutz (begleitAufstocken): neue Zahl, Typ wie im eingelesenen Plan
        if (it.begleit) Object.keys(it.begleit).forEach(u => { o[u] = typeof it.roh[u] === "number" ? it.begleit[u] : String(it.begleit[u]); });
        UNITS.forEach(u => { if (o[u] != null && typeof o[u] !== "number") o[u] = nurZahl(o[u]); });   // JSON-Import: nur Zahlen
        return o;
      }
      const o = {source: it.source, destination: it.destination, slowest_unit: UNITS.indexOf(it.slow), arrival_time: Math.floor(it.arrivalMs / 1000),
                 type: it.type == null ? DSU_TYPE.fake : it.type, support_boost: 0, tribe_skill: 0, ms: ((it.arrivalMs % 1000) + 1000) % 1000};
      UNITS.forEach(u => { o[u] = String(it.units[u] || 0); });   // JSON-Import: nur Zahlen, Text nur im Workbench-Export
      return o;
    }),
  };
}
function importWB(items) {
  return nachAbschick(items).map(it => {
    const truppen = UNITS.map(u => u + "=" + b64(it.text && it.text[u] ? it.text[u] : String(Math.max(0, Math.round(it.units[u] || 0))))).concat("militia=" + b64("0"));
    return [it.source, it.destination, it.slow || "ram", Math.round(it.arrivalMs), it.type == null ? DSU_TYPE.fake : it.type, "false", "false", truppen.join("/")].join("&");
  }).join("\n");
}

/**
 * AG-Begleitschutz aufstocken (Reiter „DS Ultimate Config“, Dennis 14.11.2026 00:52 und 01:08): Mindestwerte je Einheit
 * (Standard 60 Schwert, 50 Axt, 30 LKav; 0 schaltet die Einheit ab). AGs aus Deff-Dörfern laufen mit Schwert, aus
 * Off-Dörfern mit Axt, LKav geht auch.
 * - Unverändert: abgeschickte Befehle (gesendet), Nicht-AGs, Schutz-Einheit als Text („all“), AGs, die bei einer Einheit den
 *   Mindestwert schon haben (etwa das AG mit der ganzen Off).
 * - Eine Schutz-Einheit dabei, unter dem Wert: auf den Mindestwert.
 * - Mehrere dabei, alle unter dem Wert (Frage 2b): die mit der größten Zahl; gleich viele: Axt vor Schwert vor LKav.
 * - Keine dabei (Frage 1b): nach dem Dorf laut Truppenübersicht, mehr Axt als Schwert 50 Axt, sonst 60 Schwert; reicht das
 *   Freie nicht, 30 LKav; sonst und ohne Übersicht unverändert, in der Liste ohne.
 * items: eingelesene Befehle (parsePlan; units die eingelesenen Zahlen); min: {sword, axe, light};
 * doerfer: optional Map Dorf-ID → Einheiten laut Truppenübersicht. Frei je Dorf: Truppen minus alle Befehle des Plans aus dem
 * Dorf (Einheit als Text nimmt alle). Aufstocken bei einer vorhandenen Einheit geschieht immer, zu wenig Freies kommt als
 * Hinweis (knapp); AGs ohne Schutz bekommen nur, was frei ist, nach Abschickzeit.
 * Ergebnis {aenderungen:[{it, u, alt, neu, grund: "nur"|"mehr"|"dorf"}], ohne:[{it, grund: "ohneUebersicht"|"zuWenig"}],
 *           knapp:[{source, u, braucht, frei, alle}]}; items bleibt unverändert.
 */
const BEGLEIT_EINHEITEN = ["axe", "sword", "light"];
function begleitAufstocken(items, min, doerfer) {
  const m = {};
  BEGLEIT_EINHEITEN.forEach(u => { m[u] = Math.max(0, Math.round(+(min && min[u]) || 0)); });
  const an = BEGLEIT_EINHEITEN.filter(u => m[u] > 0);
  const aenderungen = [], ohneSchutz = [], knapp = [];
  (items || []).forEach(it => {
    if (it.gesendet != null || (it.art || importArt(it)) !== "ag") return;
    const t = it.text || {};
    if (an.some(u => t[u])) return;
    const n = u => Math.max(0, it.units[u] || 0);
    if (an.some(u => n(u) >= m[u])) return;
    const dabei = an.filter(u => n(u) > 0);
    if (dabei.length) {
      const u = dabei.reduce((best, x) => (n(x) > n(best) ? x : best), dabei[0]);
      aenderungen.push({it, u, alt: n(u), neu: m[u], grund: dabei.length > 1 ? "mehr" : "nur"});
    } else ohneSchutz.push(it);
  });
  // frei je Dorf und Einheit nach allen Befehlen des Plans, dann nach dem Aufstocken der Befehle mit Schutz
  const frei = new Map(), alle = new Set();
  const freiVon = source => {
    if (frei.has(source)) return frei.get(source);
    const d = doerfer && doerfer.get(source);
    if (!d) { frei.set(source, null); return null; }
    const f = Object.assign(emptyUnits(), d);
    items.forEach(it => {
      if (it.source !== source) return;
      UNITS.forEach(u => { if (it.text && it.text[u]) { f[u] = 0; alle.add(source + ":" + u); } else f[u] = Math.max(0, f[u] - (it.units[u] || 0)); });
    });
    frei.set(source, f);
    return f;
  };
  const braucht = new Map();
  aenderungen.forEach(a => { const k = a.it.source + ":" + a.u; braucht.set(k, (braucht.get(k) || 0) + a.neu - a.alt); });
  braucht.forEach((n, k) => {
    const [q, u] = k.split(":"), source = +q, f = freiVon(source);
    if (!f) return;
    if (n > f[u]) knapp.push({source, u, braucht: n, frei: f[u], alle: alle.has(k)});
    f[u] = Math.max(0, f[u] - n);
  });
  const ohne = [];
  ohneSchutz.slice().sort((p, q) => (p.sendMs != null ? p.sendMs : p.arrivalMs) - (q.sendMs != null ? q.sendMs : q.arrivalMs)).forEach(it => {
    const d = doerfer && doerfer.get(it.source), f = freiVon(it.source);
    if (!d || !f) { ohne.push({it, grund: "ohneUebersicht"}); return; }
    const art = (d.axe || 0) > (d.sword || 0) ? "axe" : "sword";
    const u = [art, "light"].find(x => m[x] > 0 && f[x] >= m[x]);
    if (!u) { ohne.push({it, grund: "zuWenig"}); return; }
    f[u] -= m[u];
    aenderungen.push({it, u, alt: 0, neu: m[u], grund: "dorf"});
  });
  return {aenderungen, ohne, knapp};
}

/** Ankunft aus einem Eingabefeld (DS Ultimate Config, Dennis 14.11.2026 01:08): „17.11.2026 01:00:09:000“, „17.11. 01:00:09:000“
    oder nur die Uhrzeit (Tag wie bezug, Serverzeit). Ohne Jahr das Jahr, mit dem die Zeit bezug am nächsten liegt.
    Ergebnis {ms} oder {fehler}. */
function ankunftEingabe(text, bezug) {
  const s = String(text || "").trim().replace(/\s+/g, " ");
  const m = /^(?:(\d{1,2})\.(\d{1,2})\.?(\d{4}|\d{2})?\s+)?(\d{1,2}(?::\d{2}(?::\d{2}(?:[:.,]\d{1,3})?)?)?)$/.exec(s);
  if (!m) return {fehler: "Ankunft nicht erkannt, etwa „17.11. 01:00:09:000“"};
  const t = parseUhrzeit(m[4]);
  if (!t) return {fehler: "Uhrzeit nicht erkannt: " + m[4]};
  const ref = bezug != null && isFinite(bezug) ? bezug : Date.now(), b = berlinParts(ref);
  if (!m[1]) return {ms: berlinToUtc(b.y, b.mo, b.d, t.h, t.mi, t.s, t.ms)};
  const d = +m[1], mo = +m[2];
  const jahre = m[3] ? [m[3].length === 2 ? 2000 + +m[3] : +m[3]] : [b.y - 1, b.y, b.y + 1];
  const gueltig = jahre.filter(y => parseDatum(pad(d) + "." + pad(mo) + "." + y));
  if (!gueltig.length) return {fehler: "Tag nicht erkannt: " + pad(d) + "." + pad(mo) + "."};
  const kand = gueltig.map(y => berlinToUtc(y, mo, d, t.h, t.mi, t.s, t.ms));
  return {ms: kand.reduce((best, x) => (Math.abs(x - ref) < Math.abs(best - ref) ? x : best), kand[0])};
}

/** Auffälligkeiten eines eingelesenen Plans (Dennis 13.11.2026 12:38: ein Dorf sollte 6 statt höchstens 3 Fakes schicken):
    doppelte Befehle (gleiche Herkunft, gleiches Ziel, Ankunft auf die Millisekunde, gleiche Art; AGs eines Trains liegen 200 ms
    auseinander), wohl zweimal importiert; Fakes
    auf dasselbe Ziel aus einem Dorf; Dörfer mit mehr Fakes als maxJeDorf. */
function planPruefen(items, maxJeDorf) {
  const gesehen = new Set(), paar = new Map(), jeDorf = new Map();
  let doppelt = 0;
  items.forEach(it => {
    const k = it.source + ":" + it.destination + ":" + it.arrivalMs + ":" + importArt(it);
    if (gesehen.has(k)) doppelt++; else gesehen.add(k);
    if (!it.fake) return;
    const p = it.source + ":" + it.destination;
    paar.set(p, (paar.get(p) || 0) + 1);
    jeDorf.set(it.source, (jeDorf.get(it.source) || 0) + 1);
  });
  return {doppelt, zielDoppelt: [...paar.values()].filter(n => n > 1).length,
          ueber: [...jeDorf.entries()].filter(([, n]) => n > maxJeDorf).map(([source, n]) => ({source, n})).sort((a, b) => b.n - a.n)};
}

/**
 * Fakes zu einem eingelesenen Plan dazu.
 * input = {world, cfg, now, seed, ankunft:{from, to} (Ankunft der neuen Fakes), zielArten:{ag, off, fake},
 *          items: parsePlan-Befehle mit v:{id, x, y} (Herkunft), t:{id, x, y, owner} (Ziel) und spieler (Schlüssel),
 *          laufend:[{source, destination}] (Angriffe aus Befehlsübersichten ohne Plan: zählen je Ziel mit, sperren das Paar),
 *          spieler:[{key, name, soll (Fakes insgesamt), rammenMax, fenster:[[from, to]] (Abschickzeiträume),
 *                    villages:[{id, x, y, name, pts, units}] (Truppenübersicht, id null: nicht in den Weltdaten)}]}
 * Ergebnis {neu: [Befehle wie parsePlan, neu: true], spieler:[{key, name, vorher, ist, soll, grund, doerfer, extra, sitzungen}], warnings}.
 * Zeiten in Unix-Millisekunden; Befehle bekommen sendMs.
 */
function fakesNachImport(input) {
  const world = input.world || WORLD_DEFAULT, pop = world.pop, cfg = Object.assign({}, CFG_DEFAULT, input.cfg);
  const rng = mulberry32((input.seed | 0) || 1);
  const ab = [[(input.now != null ? input.now : Date.now()) + 60000, Number.MAX_SAFE_INTEGER]];
  const gapMs = Math.max(0, +cfg.min_send_gap_s || 0) * 1000, maxQ = Math.max(1, Math.round(cfg.fakes_max_je_dorf || 4));
  const items = (input.items || []).filter(it => it.v && it.t);
  items.forEach(it => { it.sendMs = it.arrivalMs - travelS(world, it.slow || "ram", dist(it.v, it.t)) * 1000; });
  const warnings = [];
  // Ziele: alle Zieldörfer des Plans, wahlweise nur AG-, Off- oder Fakeziele (Art nach dem stärksten Befehl darauf)
  const ziele = new Map();
  items.forEach(it => {
    let z = ziele.get(it.t.id);
    if (!z) ziele.set(it.t.id, z = {t: it.t, fakes: 0, offs: 0, ags: 0});
    const a = importArt(it);
    if (a === "fake") z.fakes++; else if (a === "ag") z.ags++; else z.offs++;
  });
  const zielArt = z => z.ags ? "ag" : z.offs ? "off" : "fake";
  const arten = Object.assign({ag: true, off: true, fake: true}, input.zielArten);
  const liste = [...ziele.values()].filter(z => arten[zielArt(z)]);
  const zahlZ = new Map([...ziele.values()].map(z => [z.t.id, z.fakes]));
  // laufende Angriffe aus Befehlsübersichten, die in keinem Plan stehen (Dennis 13.11.2026 17:20): zählen auf ihrem Ziel mit
  const laufend = (input.laufend || []).filter(b => b && b.source != null && b.destination != null);
  laufend.forEach(b => { if (zahlZ.has(b.destination)) zahlZ.set(b.destination, zahlZ.get(b.destination) + 1); });
  const ANK = tagesTeile(world, input.ankunft);
  if (!ANK.length) warnings.push({art: "ankunft", text: "Ankunft der neuen Fakes liegt ganz im Nachtbonus oder fehlt"});
  const sendIv = (v, t) => { const tr = travelS(world, "ram", dist(v, t)) * 1000; return ivIntersect(ivNorm(ANK.map(a => [a.from - tr, a.to - tr])), ab); };
  const neu = [], ergebnis = [];
  (input.spieler || []).forEach(sp => {
    const eigene = items.filter(it => it.spieler === sp.key);
    const sends = eigene.map(it => it.sendMs).sort((p, q) => p - q);
    const kern = sitzungenAus(sends);                       // Abschicksitzungen aus dem Plan (alle Befehle des Spielers)
    const normal = ivIntersect(ivNorm(kern.map(([x, y]) => [x - FAKE_RAND_MS, y + FAKE_RAND_MS])), ab);
    const wunsch = ivIntersect(ivNorm(sp.fenster || []), ab);
    const rMax = sp.rammenMax == null ? 1 : Math.max(0, sp.rammenMax);
    const vorher = eigene.filter(it => it.fake).length, soll = Math.max(0, Math.round(+sp.soll || 0));
    let ist = vorher;
    // Dörfer: Truppen der Übersicht minus Truppen der Befehle im Plan; Offs und AGs ohne Truppenangabe wie im Planer
    // (Rammen bleiben bei der Off, Katapulte nur über dem Off-Richtwert, Späher abzüglich der Späher je Off)
    const jeDorf = new Map();
    eigene.forEach(it => { if (!jeDorf.has(it.v.id)) jeDorf.set(it.v.id, []); jeDorf.get(it.v.id).push(it); });
    const doerfer = {gesamt: 0, faehig: 0, belagerung: 0, spaeher: 0, limit: 0, punkte: 0, unbekannt: 0};
    const quellen = [];
    (sp.villages || []).forEach(d => {
      doerfer.gesamt++;
      if (d.id == null) { doerfer.unbekannt++; return; }
      const u = Object.assign(emptyUnits(), d.units), bef = jeDorf.get(d.id) || [];
      let ohneTruppen = false;
      bef.forEach(it => {
        if (!UNITS.some(x => it.units[x] > 0 || (it.text && it.text[x]))) { if (!it.fake) ohneTruppen = true; return; }
        // Einheit als Text („all“ einer Standard-Off): der Befehl nimmt alle dieser Einheit
        UNITS.forEach(x => { u[x] = it.text && it.text[x] ? 0 : Math.max(0, u[x] - (it.units[x] || 0)); });
      });
      const av = ohneTruppen
        ? {catapult: Math.min(u.catapult, Math.max(0, Math.floor((offInfo(u, pop).offPop - cfg.off_min_pop) / pop.catapult))), ram: 0,
           spy: Math.max(0, u.spy - Math.min(cfg.spies_per_off, u.spy))}
        : {catapult: u.catapult, ram: u.ram, spy: u.spy};
      const fakeMin = d.pts > 0 ? Math.ceil(d.pts * world.fake_limit / 100) + cfg.fake_extra_pop : null;
      if (!fakeMin) { doerfer.punkte++; return; }
      const q = {id: d.id, x: d.x, y: d.y, name: d.name, av, fakeMin, fakes: bef.filter(it => it.fake).length, schon: new Set(bef.map(it => it.t.id))};
      laufend.forEach(b => { if (b.source === d.id) q.schon.add(b.destination); });
      quellen.push(q);
      if (av.catapult < 1 && !(av.ram >= 1 && rMax >= 1)) doerfer.belagerung++;
      else if (av.spy < 1) doerfer.spaeher++;
      else if (!fakeAus(Object.assign({}, av), fakeMin, pop, "kata", rMax) && !fakeAus(Object.assign({}, av), fakeMin, pop, "spaeher", rMax)) doerfer.limit++;
      else doerfer.faehig++;
    });
    const res = {key: sp.key, name: sp.name, vorher, ist, soll, grund: null, doerfer, extra: [], kern};
    ergebnis.push(res);
    if (!soll || ist >= soll) return;
    if (!quellen.length) { res.grund = {keineDoerfer: true}; return; }
    // Streuung über die Zielspieler wie im Planer: je Fake dieses Spielers auf denselben Besitzer zwei Felder Rammenlaufzeit mehr
    const paar = new Map(), paarK = t => t.owner != null ? "p" + t.owner : "t" + t.id;
    eigene.forEach(it => { if (it.fake) paar.set(paarK(it.t), (paar.get(paarK(it.t)) || 0) + 1); });
    const capV = Math.max(maxQ, Math.ceil(soll / quellen.length));
    const alle = sends.slice();                              // alle Abschickzeiten des Spielers, für den Mindestabstand
    // Zusätzliche Fake-Sitzungen (wie im Planer): bis zu zwei Stunden in seinen Abschickzeiträumen, wo die meisten
    // möglichen Fakes liegen, außerhalb seiner Sitzungen; bleiben nur mit mindestens FAKE_EXTRA_MIN Fakes
    const geht = q => !!(fakeAus(Object.assign({}, q.av), q.fakeMin, pop, "kata", rMax) || fakeAus(Object.assign({}, q.av), q.fakeMin, pop, "spaeher", rMax));
    let extra = [];
    if (wunsch.length) {
      let ivs = [];
      quellen.forEach(q => { if (q.fakes < capV && geht(q)) liste.forEach(z => { if (!q.schon.has(z.t.id)) ivIntersect(sendIv(q, z.t), wunsch).forEach(x => { if (!ivIntersect([x], normal).length) ivs.push(x); }); }); });
      for (let n = 0; n < FAKE_EXTRA_SITZUNGEN && ivs.length; n++) {
        const p = dichtesterPunkt(ivs, wunsch);
        if (p == null) break;
        const wi = wunsch.find(([x, y]) => x <= p && p <= y), lang = 2 * FAKE_SITZUNG_MS;
        let lo = p - FAKE_SITZUNG_MS;
        if (wi && wi[1] - wi[0] >= lang) lo = Math.min(Math.max(lo, wi[0]), wi[1] - lang);
        const win = wi ? ivIntersect([[lo, lo + lang]], [wi]) : [[lo, lo + lang]];
        extra.push({win, p});
        ivs = ivs.filter(iv => !ivIntersect([iv], win).length);
      }
    }
    // Abschickzeit mit Mindestabstand zu allen anderen Befehlen des Spielers, möglichst in seinen Sitzungen (kurz halten)
    const slot = (ivs, mitte) => {
      let best = null, bestC = Infinity;
      ivs.forEach(([lo, hi]) => {
        const a = Math.ceil(lo / 1000) * 1000, b = Math.floor(hi / 1000) * 1000;
        if (a > b) return;
        const kand = [a, b];
        mitte.forEach(([x, y]) => [x, y].forEach(m => { const r = Math.round(m / 1000) * 1000; if (r >= a && r <= b) kand.push(r); }));
        // Nachbarn im Bereich: je Befehl die Zeitpunkte genau einen Mindestabstand davor und danach
        let i = 0, j = alle.length;
        while (i < j) { const m = (i + j) >> 1; if (alle[m] < a - gapMs) i = m + 1; else j = m; }
        for (; i < alle.length && alle[i] <= b + gapMs; i++) [alle[i] - gapMs, alle[i] + gapMs].forEach(k => { const r = Math.ceil(k / 1000) * 1000; if (r >= a && r <= b) kand.push(r); });
        kand.forEach(s => {
          if (gapMs && nachbarAbstand(alle, s) < gapMs) return;
          const c = ivAbstand(mitte, s) + rng() * 1000;
          if (c < bestC) { bestC = c; best = s; }
        });
      });
      return best;
    };
    const lauf = (extraAn) => {
      const extraIv = ivNorm([].concat(...extraAn.map(e => e.win)));
      const mitte = kern.concat(extraAn.map(e => [e.p, e.p]));
      ["kata", "spaeher"].forEach(modus => {
        let weiter = true;
        while (ist < soll && weiter) {
          weiter = false;
          for (const q of quellen) {
            if (ist >= soll) break;
            if (q.fakes >= capV) continue;
            const kand = [];
            liste.forEach(z => {
              if (q.schon.has(z.t.id)) return;
              const s = sendIv(q, z.t), n = ivIntersect(s, normal), x = extraIv.length ? ivIntersect(s, extraIv) : [];
              if (!n.length && !x.length) return;
              const tr = travelS(world, "ram", dist(q, z.t));
              kand.push({z, ivs: n.length ? n : x, c: (zahlZ.get(z.t.id) || 0) * 28800 + tr + rng() * 1800 + (paar.get(paarK(z.t)) || 0) * PAAR_S + (n.length ? 0 : FAKE_EXTRA_KOSTEN)});
            });
            if (!kand.length) continue;
            kand.sort((p, r) => p.c - r.c);
            let wahl = null, s = null;
            for (const k of kand) { s = slot(k.ivs, mitte); if (s != null) { wahl = k; break; } }
            if (!wahl) continue;
            const f = fakeAus(q.av, q.fakeMin, pop, modus, rMax);
            if (!f) continue;
            q.av.catapult -= f.catapult; q.av.spy -= f.spy; q.av.ram -= f.ram;
            q.fakes++; q.schon.add(wahl.z.t.id); ist++;
            zahlZ.set(wahl.z.t.id, (zahlZ.get(wahl.z.t.id) || 0) + 1);
            paar.set(paarK(wahl.z.t), (paar.get(paarK(wahl.z.t)) || 0) + 1);
            einsortieren(alle, s);
            const units = Object.assign(emptyUnits(), f), tr = travelS(world, "ram", dist(q, wahl.z.t)) * 1000;
            neu.push({nr: null, neu: true, spieler: sp.key, source: q.id, destination: wahl.z.t.id, v: q, t: wahl.z.t, slow: "ram",
                      arrivalMs: s + tr, sendMs: s, type: DSU_TYPE.fake, units, fake: true, roh: null, nurExtra: !ivIntersect([[s, s]], normal).length});
            weiter = true;
          }
        }
      });
    };
    const start = neu.length;
    lauf(extra);
    // zusätzliche Sitzungen mit zu wenigen Fakes: Fakes zurück, ohne die Sitzung noch einmal verteilen
    for (let runde = 0; runde < FAKE_EXTRA_SITZUNGEN && extra.length; runde++) {
      const ihre = neu.slice(start).filter(f => f.nurExtra);
      const zuWenig = extra.filter(e => ihre.filter(f => ivHas(e.win, f.sendMs)).length < FAKE_EXTRA_MIN);
      if (!zuWenig.length) break;
      ihre.filter(f => zuWenig.some(e => ivHas(e.win, f.sendMs))).forEach(f => {
        const q = f.v;
        q.av.catapult += f.units.catapult; q.av.spy += f.units.spy; q.av.ram += f.units.ram;
        q.fakes--; q.schon.delete(f.t.id); ist--;
        zahlZ.set(f.t.id, zahlZ.get(f.t.id) - 1);
        paar.set(paarK(f.t), paar.get(paarK(f.t)) - 1);
        alle.splice(alle.indexOf(f.sendMs), 1);
        neu.splice(neu.indexOf(f), 1);
      });
      extra = extra.filter(e => !zuWenig.includes(e));
      lauf(extra);
    }
    res.extra = extra.map(e => ({von: e.win[0][0], bis: e.win[e.win.length - 1][1], n: neu.slice(start).filter(f => f.nurExtra && ivHas(e.win, f.sendMs)).length}));
    res.ist = ist;
    if (ist < soll) {
      // woran es hängt, je Dorf unter der Obergrenze: Truppen, alle Ziele schon belegt oder keine passende Zeit
      const grund = {truppen: 0, sitzungen: 0, ziele: 0};
      quellen.forEach(q => {
        if (q.fakes >= capV) return;
        if (!geht(q)) grund.truppen++;
        else if (!liste.some(z => !q.schon.has(z.t.id))) grund.ziele++;
        else grund.sitzungen++;
      });
      res.grund = grund;
    }
  });
  return {neu, spieler: ergebnis, warnings, ziele: [...ziele.values()].map(z => ({t: z.t, art: zielArt(z), fakesVorher: z.fakes, fakes: zahlZ.get(z.t.id) || 0}))};
}

/* ---------- Befehlsübersicht, AGs angleichen, Offs staffeln (Dennis 13.11.2026 15:40) ----------
   Spieler schicken Offs nicht immer zur geplanten Zeit. Die Befehlsübersicht (Übersichten › Befehle) zeigt, was schon
   unterwegs ist und wann es wirklich ankommt; die AG-Trains, die meist deutlich später losgehen, lassen sich daran
   angleichen. Außerdem: Offs vor einem AG nicht alle in derselben Sekunde (zu auffällig), nur die zuletzt abgeschickte
   Off landet in der Sekunde des Trains, die anderen zufällig 5 bis 15 Minuten vorher. */
const BEFEHL_ZEIT = /(heute|morgen|am\s+(\d{1,2})\.(\d{1,2})\.(\d{2,4})?)\s+um\s+(\d{1,2}):(\d{2}):(\d{2})(?::(\d{1,3}))?/i;
const SERVERZEIT = /Serverzeit:\s*(\d{1,2}):(\d{2}):(\d{2})\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i;
/**
 * Liest eine oder mehrere kopierte Befehlsübersichten. Befehle sind Zeilen mit Ziel- und Herkunftskoordinaten, Ankunft
 * („heute um“, „morgen um“, „am 15.11. um“) und Truppenzahlen am Ende; Rückkehr und Unterstützung zählen nicht.
 * Der Tag gilt relativ zur Zeile „Serverzeit: 15:39:29 13/11/2026“ unter der jeweiligen Übersicht, ohne sie relativ zu now.
 * spalten: Einheiten der Welt in der Reihenfolge der Spalten (ohne Miliz). Ergebnis {befehle:[{nach, von, arrivalMs, units,
 * zeile}], fehler:[]}; nach und von sind {x, y}.
 */
function parseBefehle(text, now, spalten) {
  const r = parseBefehleAlle(text, now, spalten);
  return {befehle: r.befehle.filter(b => b.art === "angriff").map(({art, ...b}) => b), fehler: r.fehler, serverMs: r.serverMs};
}
/** Wie parseBefehle, aber alle Befehle mit art: "angriff", "rueck" (Rückkehr, Rückzug, Abgebrochen, Zurückgeschickt: Truppen
    kommen ins Herkunftsdorf zurück, Ankunft dort) oder "unterstuetzung" (Dennis 03.12.2026: Truppen unterwegs). */
function parseBefehleAlle(text, now, spalten) {
  const cols = (spalten && spalten.length ? spalten : UNITS).filter(u => u !== "militia");
  const zeilen = String(text || "").split(/\r?\n/);
  const befehle = [], fehler = [];
  let offen = [], serverMs = null;
  const heute = ms => { const p = berlinParts(ms); return {y: p.y, mo: p.mo, d: p.d}; };
  const aufloesen = basis => {
    offen.forEach(({z, m, nr, nach, von, units, art}) => {
      let y = basis.y, mo = basis.mo, d = basis.d;
      const w = m[1].toLowerCase();
      if (w === "morgen") d += 1;
      else if (w !== "heute") {
        d = +m[2]; mo = +m[3];
        y = m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : basis.y + (+m[3] < basis.mo - 6 ? 1 : 0);   // Jahreswechsel
      }
      const ms = m[8] ? +(m[8] + "00").slice(0, 3) : 0;
      befehle.push({nach, von, arrivalMs: berlinToUtc(y, mo, d, +m[5], +m[6], +m[7], ms), units, zeile: nr, art});
    });
    offen = [];
  };
  zeilen.forEach((z, i) => {
    const sz = SERVERZEIT.exec(z);
    // Stand der Übersicht (04.12.2026): Offs mit späterer Abschickzeit sind noch nicht abgeschickt, nicht „fehlend“
    if (sz) { aufloesen({y: +sz[6], mo: +sz[5], d: +sz[4]}); serverMs = berlinToUtc(+sz[6], +sz[5], +sz[4], +sz[1], +sz[2], +sz[3], 0); return; }
    const m = BEFEHL_ZEIT.exec(z);
    if (!m) return;
    const vorne = z.slice(0, m.index);
    const art = /^\s*(Rückkehr|Rückzug|Abgebrochen|Zurückgeschickt)/i.test(vorne) ? "rueck" : /^\s*Unterstützung/i.test(vorne) ? "unterstuetzung" : "angriff";
    const k = [...vorne.matchAll(/\((\d{1,3})\|(\d{1,3})\)/g)].map(x => ({x: +x[1], y: +x[2]}));
    if (k.length < 2) { fehler.push("Zeile " + (i + 1) + ": Ziel oder Herkunft nicht erkannt"); return; }
    const zahlen = (z.slice(m.index + m[0].length).match(/\d+/g) || []).map(Number);
    const units = emptyUnits();
    if (zahlen.length >= cols.length) cols.forEach((u, j) => { if (u in units) units[u] = zahlen[zahlen.length - cols.length + j]; });
    offen.push({z, m, nr: i + 1, nach: k[0], von: k[k.length - 1], units, art});
  });
  aufloesen(heute(now != null ? now : Date.now()));
  return {befehle, fehler, serverMs};
}
const istAG = it => it.art === "ag" || (it.units && it.units.snob > 0);
/* ---------- Truppen unterwegs (Dennis 03.12.2026 11:42 bis 11:44) ----------
   Befehlsübersicht je Angreifer: was zurückkommt, zählt für Offs und AGs, ab der Rückkehr. „Rückkehr“ voll. Eigene Angriffe,
   die noch laufen: zurück nach Ankunft plus derselben Laufzeit, Truppen ohne AGs zu prozent % lebend; AGs je Ziel alle bis auf
   das zuletzt ankommende (das erobert), ein Vierer-Train bringt 3 zurück. Unterstützungen bleiben draußen. Zählen nur
   Rückkehrer mit AG oder mit mindestens RUECK_MIN_OFF BH Off (Fakes und Späher blockieren das Dorf nicht); schon
   zurückgekehrte stehen bereits in der Truppenübersicht: zurück vor opt.stand (Zeitpunkt, zu dem die Truppenübersicht
   eingefügt wurde, sonst now). Wer danach zurückkam, steht nicht darin und zählt, ab sofort (Dennis 03.12.2026 15:09). */
const RUECK_MIN_OFF = 1000;
/**
 * befehle: aus parseBefehleAlle. opt {prozent 0..100, now, stand (Zeit der Truppenübersicht, Standard now), world}. Ergebnis {je: Map(Koordinate x*1000+y → {units, ab,
 * liste:[{art, nach, units, zurueckMs}]}), ignoriert: {klein, schon, unterstuetzung, ohneTruppen}}.
 */
function rueckkehr(befehle, opt) {
  const o = opt || {}, world = o.world || makeWorld(), now = o.now != null ? o.now : Date.now();
  const stand = o.stand != null ? Math.min(o.stand, now) : now;
  const p = Math.max(0, Math.min(100, +o.prozent || 0)) / 100, pop = world.pop || POP;
  const ig = {klein: 0, schon: 0, unterstuetzung: 0, ohneTruppen: 0};
  const kandidaten = [];
  // AGs laufender Angriffe je Ziel: das zuletzt ankommende ist verbraucht
  const agLetzter = new Map();
  (befehle || []).forEach(b => {
    if (b.art !== "angriff" || !(b.units && b.units.snob > 0)) return;
    const k = b.nach.x * 1000 + b.nach.y, x = agLetzter.get(k);
    if (!x || b.arrivalMs > x.arrivalMs) agLetzter.set(k, b);
  });
  (befehle || []).forEach(b => {
    if (b.art === "unterstuetzung") { ig.unterstuetzung++; return; }
    const summe = UNITS.reduce((n, u) => n + (b.units[u] || 0), 0);
    if (!summe) { ig.ohneTruppen++; return; }
    let units = Object.assign(emptyUnits(), b.units), zurueckMs = b.arrivalMs;
    if (b.art === "angriff") {
      zurueckMs = b.arrivalMs + travelS(world, langsamste(b.units, world), dist(b.von, b.nach)) * 1000;
      UNITS.forEach(u => { if (u !== "snob") units[u] = Math.floor(units[u] * p + 1e-9); });
      if (agLetzter.get(b.nach.x * 1000 + b.nach.y) === b) units.snob = Math.max(0, units.snob - 1);
    }
    if (zurueckMs <= stand) { ig.schon++; return; }
    if (!(units.snob > 0) && offInfo(units, pop).offPop < RUECK_MIN_OFF) { ig.klein++; return; }
    kandidaten.push({von: b.von, art: b.art, nach: b.nach, units, zurueckMs});
  });
  const je = new Map();
  kandidaten.forEach(k => {
    const key = k.von.x * 1000 + k.von.y;
    if (!je.has(key)) je.set(key, {units: emptyUnits(), ab: 0, liste: []});
    const z = je.get(key);
    z.units = addUnits(z.units, k.units);
    z.ab = Math.max(z.ab, k.zurueckMs);
    z.liste.push(k);
  });
  return {je, ignoriert: ig};
}
/**
 * Ordnet Befehle aus Befehlsübersichten den Befehlen eines eingelesenen Plans zu (gleiche Herkunft, gleiches Ziel, AG zu AG,
 * sonst nach der nächstliegenden geplanten Ankunft). Setzt it.gesendet = tatsächliche Ankunft. Ergebnis {zugeordnet,
 * ohnePlan: Befehle der Übersicht ohne passenden Plan-Befehl}.
 */
function befehleAbgleichen(items, befehle) {
  const key = (a, b) => a.x + "|" + a.y + ">" + b.x + "|" + b.y;
  const nachPaar = new Map();
  items.forEach(it => { delete it.gesendet; delete it.gesendetN; if (!it.v || !it.t) return; const k = key(it.v, it.t); if (!nachPaar.has(k)) nachPaar.set(k, []); nachPaar.get(k).push(it); });
  let zugeordnet = 0;
  const ohnePlan = [];
  // AG-Train als ein Befehl mit mehreren AGs (Dennis 14.11.2026 02:42): im Spiel als einzelne Befehle geschickt; er nimmt so
  // viele AG-Befehle auf, wie er AGs hat, wenn sie höchstens 1 s nach dem ersten landen
  const frei = (it, b, ag) => it.gesendet == null || (ag && (it.gesendetN || 0) < (it.units.snob || 1) && b.arrivalMs - it.gesendet <= 1000);
  befehle.slice().sort((a, b) => a.arrivalMs - b.arrivalMs).forEach(b => {
    const ag = b.units.snob > 0;
    const kand = (nachPaar.get(key(b.von, b.nach)) || []).filter(it => istAG(it) === ag && frei(it, b, ag));
    if (!kand.length) { ohnePlan.push(b); return; }
    kand.sort((p, q) => Math.abs(p.arrivalMs - b.arrivalMs) - Math.abs(q.arrivalMs - b.arrivalMs));
    const it = kand[0];
    if (it.gesendet == null) it.gesendet = b.arrivalMs;
    it.gesendetN = (it.gesendetN || 0) + 1;
    zugeordnet++;
  });
  return {zugeordnet, ohnePlan};
}
/** Ziele mit AG-Train eines eingelesenen Plans: {t, offs, ags} (Offs ohne Fakes). */
function agZiele(items) {
  const m = new Map();
  items.forEach(it => {
    if (!it.t || !it.v || it.fake) return;
    let z = m.get(it.t.id);
    if (!z) m.set(it.t.id, z = {t: it.t, offs: [], ags: []});
    (istAG(it) ? z.ags : z.offs).push(it);
  });
  return [...m.values()].filter(z => z.ags.length);
}
const ankunftIst = it => it.gesendet != null ? it.gesendet : it.arrivalMs;
// Abschickzeit: abgeschickt aus der echten Ankunft und der Laufzeit, sonst geplant
const sendIst = it => it.gesendet != null ? it.gesendet - (it.arrivalMs - it.sendMs) : it.sendMs;
/** Die Off eines Ziels, die als letzte abgeschickt wird (Dennis 13.11.2026 19:56: sie läuft immer mit dem AG-Train). */
const letzteOff = offs => offs.reduce((b, o) => (b == null || sendIst(o) > sendIst(b) ? o : b), null);
/** Neue Ankunft eines Befehls setzen (Abschick verschiebt sich mit); alte Werte für die Änderungsliste. */
function verschieben(it, ankunft) {
  const d = ankunft - it.arrivalMs;
  it.arrivalMs = ankunft; it.sendMs += d;
}
/** Laufende Angriffe aus Befehlsübersichten ohne Plan-Befehl: unter so vielen BH Off-Truppen gilt ein Angriff als Fake. */
const LAUF_OFF_MIN_BH = 1000;
/** Art eines laufenden Angriffs nach seinen Truppen: "ag" (AG dabei), "off", "fake" (unter LAUF_OFF_MIN_BH Off-Truppen)
    oder "unbekannt" (keine Truppenzahlen gelesen; zählt beim Angleichen vorsichtshalber als Off). */
function laufArt(units, pop) {
  const u = Object.assign(emptyUnits(), units || {});
  if (u.snob > 0) return "ag";
  if (!UNITS.some(x => u[x] > 0)) return "unbekannt";
  return offInfo(u, pop || POP).offPop >= LAUF_OFF_MIN_BH ? "off" : "fake";
}
/**
 * AG-Trains an die zuletzt ankommende Off angleichen, die auf ihr Ziel läuft (Dennis 14.11.2026 03:25; ersetzt fürs Angleichen
 * die zuletzt abgeschickte Off vom 13.11.2026 19:56, 1a). Laufend sind Offs des Plans, die in einer Befehlsübersicht stehen
 * (Ankunft von dort), und laufende Angriffe aus den Befehlsübersichten ohne passenden Plan-Befehl (opt.laufend:
 * [{von, nach, arrivalMs, units}], seit 02:38; AGs und Fakes zählen nicht, siehe laufArt). Offs des Plans von Spielern mit
 * eingefügter Befehlsübersicht (opt.mitUebersicht: Namen), die dort nicht stehen, gelten als noch nicht abgeschickt: Sie zählen
 * nur, wenn auf das Ziel noch nichts läuft, sonst nur für den Hinweis „nach dem Train“. Offs von Spielern ohne Übersicht zählen
 * mit der geplanten Zeit. Anker = späteste Ankunft dieser Offs. Alle noch nicht abgeschickten AGs verschieben sich gemeinsam
 * (Abstände und Laufzeiten bleiben), erstes AG gapMs hinter den Anker; früher nur, wenn alle noch nach now + 1 min loskönnen;
 * liegt der Train schon höchstens 1 s dahinter, bleibt er. Mit opt.standJe (Spieler → Stand seiner Übersicht in ms, 04.12.2026)
 * zählen Offs, deren Abschickzeit nach dem Stand liegt, wie geplant (kommen noch). Angeglichen wird nur, wo die laut Plan zuletzt
 * ankommende Off des Plans schon läuft (04.12.2026 02:27), sonst art "wartet" (Train bleibt). opt {now, gapMs, laufend, mitUebersicht,
 * standJe, world, pop}.
 * Ergebnis je Ziel {t, art: "spaeter"|"frueher"|"frueherNichtMoeglich"|"zuSpaet"|"nachTrain"|"wartet", ms, ags, erstesAG, n|nachTrain, letzte,
 * nachGeplant, anker: {arrivalMs, unterwegs, imPlan, von, spieler}, laufende, fremd, ohneAbschick}.
 */
function agsAngleichen(items, opt) {
  opt = opt || {};
  const gap = opt.gapMs != null ? opt.gapMs : 200, ab = (opt.now != null ? opt.now : Date.now()) + 60000;
  const world = opt.world || WORLD_DEFAULT;
  const mitUeb = new Set(opt.mitUebersicht || []);
  // Stand der Übersicht je Spieler (Dennis 04.12.2026 02:13/02:14): eine Off, deren Abschickzeit danach liegt, ist nicht
  // „fehlend“, sondern kommt noch; sie zählt wie geplant, sonst zog der Train vor sie und sie landete danach
  const standJe = opt.standJe instanceof Map ? opt.standJe : new Map(Object.entries(opt.standJe || {}));
  const kommtNoch = o => o.sendMs != null && standJe.has(o.spieler) && o.sendMs > standJe.get(o.spieler) - 60000;
  const lauf = new Map();
  (opt.laufend || []).forEach(b => {
    if (!b || !b.nach || !b.von || !(b.arrivalMs > 0)) return;
    const art = laufArt(b.units, opt.pop || world.pop);
    if (art === "ag" || art === "fake") return;
    const k = b.nach.x * 1000 + b.nach.y;
    if (!lauf.has(k)) lauf.set(k, []);
    lauf.get(k).push({arrivalMs: b.arrivalMs, von: b.von, unbekannt: art === "unbekannt"});
  });
  const out = [];
  agZiele(items).forEach(z => {
    const fremd = lauf.get(z.t.x * 1000 + z.t.y) || [];
    const alle = z.offs.map(o => ({arrivalMs: ankunftIst(o), unterwegs: o.gesendet != null, geplant: o.gesendet == null && mitUeb.has(o.spieler) && !kommtNoch(o), it: o}))
      .concat(fremd.map(f => ({arrivalMs: f.arrivalMs, unterwegs: true, f})));
    if (!alle.length) return;
    // läuft schon etwas auf das Ziel, zählen nicht abgeschickte Offs von Spielern mit Übersicht nicht; sonst alles wie geplant
    const laeuft = alle.some(o => o.unterwegs);
    const kand = laeuft ? alle.filter(o => !o.geplant) : alle;
    let a = kand.reduce((b, o) => (o.arrivalMs > b.arrivalMs ? o : b), kand[0]);
    // Zuletzt ankommend wäre eine noch nicht abgeschickte Off, aber es läuft schon etwas (Dennis 07.12.2026 12:02): der Train
    // richtet sich nach der zuletzt ankommenden laufenden Off, die noch nicht abgeschickten Offs kommen vor die laufenden (wie
    // unten in offsNach), wenn alle das noch ab jetzt + 1 min schaffen; sonst bleibt sie der Anker und rückt selbst nicht mit
    let ankerOffen = laeuft && a.it && a.it.gesendet == null ? a.it : null;
    if (ankerOffen && laeuft) {
      const lfd = alle.filter(o => o.unterwegs), la = lfd.reduce((b, o) => (o.arrivalMs > b.arrivalMs ? o : b), lfd[0]);
      const grenze0 = Math.min(...lfd.map(o => o.arrivalMs));
      const spaet = z.offs.filter(o => o.gesendet == null && o.sendMs != null && o.arrivalMs >= la.arrivalMs).sort((p, q) => q.arrivalMs - p.arrivalMs);
      // nur mit Übersicht des Spielers (ohne sie zählen seine Offs wie geplant, der Train bleibt wie bisher)
      if (spaet.every(o => mitUeb.has(o.spieler)) && spaet.every((o, j) => Math.floor((grenze0 - 60000 - j * 31500) / 1000) * 1000 - (o.arrivalMs - o.sendMs) >= ab)) { a = la; ankerOffen = null; }
    }
    const anker = a.arrivalMs;
    const info = {anker: {arrivalMs: anker, unterwegs: a.unterwegs, imPlan: !!a.it, von: a.it ? a.it.v : a.f.von, spieler: a.it ? a.it.spieler : null},
                  laufende: alle.filter(o => o.unterwegs).length, fremd: fremd.length, ohneAbschick: laeuft ? alle.length - kand.length : 0};
    const offen = z.ags.filter(x => x.gesendet == null).sort((p, q) => p.arrivalMs - q.arrivalMs);
    const fest = z.ags.filter(x => x.gesendet != null);
    // aktuelle Ankunft: offsNach kann noch nicht abgeschickte Offs inzwischen verschoben haben (Dennis 07.12.2026 12:02)
    const nach = T => alle.filter(o => o !== a && (o.it && o.it.gesendet == null ? o.it.arrivalMs : o.arrivalMs) > T);
    const danach = T => { const l = nach(T); return {nachTrain: l.length, nachGeplant: l.filter(o => o.geplant).length}; };
    // Nur angleichen, wo laut Plan die letzte Off schon läuft (Dennis 04.12.2026 02:27): sonst bleibt der Train, bis sie
    // läuft; laufende Offs, die schon nach dem Train landen, stehen im Hinweis. Ausnahme wie bisher (14.11.2026 03:25): fehlt
    // sie in der Übersicht ihres Spielers, obwohl ihre Abschickzeit vorbei ist, kommt sie nicht mehr; dann zählt, was läuft
    const letzte = z.offs.length ? z.offs.reduce((b, o) => (o.arrivalMs > b.arrivalMs ? o : b), z.offs[0]) : null;
    // Geht sie laut Plan erst nach dem ersten AG los, kann der Train nicht auf sie warten (Dennis 05.12.2026 02:07): er richtet sich
    // nach dem, was schon läuft, und die noch nicht abgeschickten Offs werden vor die laufenden Offs und den Train gelegt
    const agZuerst = !!(letzte && letzte.gesendet == null && offen.length && letzte.sendMs != null && letzte.sendMs > offen[0].sendMs);
    if (letzte && letzte.gesendet == null && offen.length && !agZuerst && (kommtNoch(letzte) || !mitUeb.has(letzte.spieler))) {
      // liegt der Train vor dieser Off (etwa vom Stand vor 04.12.2026 02:30 zu früh verschoben), rückt er wieder dahinter
      if (offen[0].arrivalMs <= letzte.arrivalMs) {
        const d = letzte.arrivalMs + gap - offen[0].arrivalMs;
        offen.forEach(x => verschieben(x, x.arrivalMs + d));
        out.push(Object.assign({}, info, {t: z.t, art: "spaeter", ms: d, ags: offen.length, erstesAG: offen[0], hinterGeplante: true,
          anker: {arrivalMs: letzte.arrivalMs, unterwegs: false, imPlan: true, von: letzte.v, spieler: letzte.spieler}}, danach(offen[0].arrivalMs)));
        return;
      }
      const nachT = alle.filter(o => o.unterwegs && o.arrivalMs > offen[0].arrivalMs).length;
      out.push(Object.assign({t: z.t, art: "wartet", letzte: {von: letzte.v, arrivalMs: letzte.arrivalMs, sendMs: letzte.sendMs, spieler: letzte.spieler}, nachTrain: nachT, nachGeplant: 0}, info));
      return;
    }
    // noch nicht abgeschickte Offs mitnehmen (Dennis 05.12.2026 02:07): rückt der Train um d, rücken die Offs davor mit;
    // landet eine noch nicht abgeschickte Off mit oder nach dem Train (oder geht der Train vor ihr los), kommt sie vor die laufenden
    // Offs und den Train (1 min davor, weitere je 31,5 s). Geht das nicht mehr ab now + 1 min, bleibt sie und zählt als „zu spät“.
    const offsNach = (T0, d) => {
      const r = {offsMit: 0, offsVor: 0, offsZuSpaet: 0};
      const agAlle = z.ags.map(x => ankunftIst(x)), T = Math.min(...agAlle), agSend = Math.min(...z.ags.map(x => sendIst(x)));
      if (!isFinite(T)) return r;
      const laufAnk = alle.filter(o => o.unterwegs && o.arrivalMs < T).map(o => o.arrivalMs);
      const grenze = Math.min(T, ...laufAnk);
      // nur Offs, die erst noch losgehen: ohne Übersicht des Spielers sind frühere vermutlich unterwegs, mit Übersicht wurden sie
      // verpasst und zählen nicht als „schafft es nicht mehr vor den Train“ (Dennis 07.12.2026 12:02)
      const frei = z.offs.filter(o => o !== ankerOffen && o.gesendet == null && o.sendMs != null && o.sendMs >= ab);
      const vor = [];
      frei.forEach(o => {
        const dd = d && o.arrivalMs < T0 ? d : 0, nA = o.arrivalMs + dd, nS = o.sendMs + dd;
        // mit oder nach dem Train, oder in seiner Sekunde, aber erst nach dem AG abgeschickt (dann lässt sie sich nicht davor timen)
        if (nA >= T || (nA >= T - 1000 && nS > agSend)) vor.push(o);
        else if (dd) { if (nS >= ab) { verschieben(o, nA); r.offsMit++; } else vor.push(o); }
      });
      vor.sort((p, q) => p.arrivalMs - q.arrivalMs).reverse().forEach((o, j) => {
        const ank = Math.floor((grenze - 60000 - j * 31500) / 1000) * 1000;
        if (ank - (o.arrivalMs - o.sendMs) >= ab) { verschieben(o, ank); r.offsVor++; } else r.offsZuSpaet++;
      });
      return r;
    };
    if (agZuerst) {
      const lfd = alle.filter(o => o.unterwegs);
      if (!lfd.length) {
        const r = offsNach(offen[0].arrivalMs, 0);
        if (r.offsVor || r.offsZuSpaet) out.push(Object.assign({}, info, {t: z.t, art: "offsVor", agZuerst: true, letzte: {von: letzte.v, sendMs: letzte.sendMs}}, r));
        return;
      }
      const la = lfd.reduce((b, o) => (o.arrivalMs > b.arrivalMs ? o : b), lfd[0]);
      Object.assign(info, {anker: {arrivalMs: la.arrivalMs, unterwegs: true, imPlan: !!la.it, von: la.it ? la.it.v : la.f.von, spieler: la.it ? la.it.spieler : null}});
      const T0 = offen[0].arrivalMs, ab2 = offen[0].arrivalMs - la.arrivalMs;
      const d2 = ab2 > 0 && ab2 <= 1000 ? 0 : la.arrivalMs + gap - T0;
      if (d2 < 0 && offen.some(x => x.sendMs + d2 < ab)) {
        out.push(Object.assign({t: z.t, art: "frueherNichtMoeglich", ms: -d2, ags: offen.length, agZuerst: true}, info, offsNach(T0, 0)));
        return;
      }
      if (d2) offen.forEach(x => verschieben(x, x.arrivalMs + d2));
      const r = offsNach(T0, d2);
      if (d2 || r.offsVor || r.offsMit || r.offsZuSpaet)
        out.push(Object.assign({t: z.t, art: d2 > 0 ? "spaeter" : d2 < 0 ? "frueher" : "offsVor", ms: Math.abs(d2), ags: offen.length, erstesAG: offen[0], agZuerst: true}, info, r));
      return;
    }
    if (!offen.length) {
      // alle AGs laufen schon: noch nicht abgeschickte Offs, die mit oder nach ihnen landen, kommen davor
      const r = offsNach(Math.min(...fest.map(x => ankunftIst(x))), 0);
      if (fest.some(x => x.gesendet <= anker)) out.push(Object.assign({t: z.t, art: "zuSpaet", text: "AG schon unterwegs und kommt vor der letzten Off an"}, info, r));
      else if (r.offsVor || r.offsZuSpaet) out.push(Object.assign({t: z.t, art: "offsVor"}, info, r));
      return;
    }
    const abst = offen[0].arrivalMs - anker;
    const d = abst > 0 && abst <= 1000 ? 0 : anker + gap - offen[0].arrivalMs;
    if (!d) {
      const r = offsNach(offen[0].arrivalMs, 0);
      const n = danach(offen[0].arrivalMs);
      if (n.nachTrain) out.push(Object.assign({t: z.t, art: "nachTrain", n: n.nachTrain, nachGeplant: n.nachGeplant}, info, r));
      else if (r.offsVor || r.offsZuSpaet) out.push(Object.assign({t: z.t, art: "offsVor"}, info, r));
      return;
    }
    if (d < 0 && offen.some(x => x.sendMs + d < ab)) {
      out.push(Object.assign({t: z.t, art: "frueherNichtMoeglich", ms: -d, ags: offen.length}, danach(offen[0].arrivalMs), info));
      return;
    }
    const T0 = offen[0].arrivalMs;
    offen.forEach(x => verschieben(x, x.arrivalMs + d));
    const r = offsNach(T0, d);
    out.push(Object.assign({t: z.t, art: d > 0 ? "spaeter" : "frueher", ms: Math.abs(d), ags: offen.length, erstesAG: offen[0]}, danach(offen[0].arrivalMs), info, r));
  });
  return out;
}
/**
 * Offs vor einem AG staffeln oder wieder in eine Sekunde legen. Je Ziel mit AG-Train: die Off, die als letzte abgeschickt
 * wird, landet gapMs vor dem ersten AG; die anderen (staffeln) zufällig minMin bis maxMin Minuten vorher, nie im Nachtbonus,
 * oder (Sekunde) je gapMs davor; untereinander mehr Rammen zuerst, gestaffelt mindestens 30 s auseinander. Unverändert
 * bleiben schon abgeschickte Befehle und solche, die dafür vor now + 1 min
 * losmüssten; der Mindestabstand zu den anderen Abschickzeiten desselben Spielers bleibt gewahrt (sonst bis zu 30 s
 * verschoben). opt {art: "staffeln" | "sekunde", minMin, maxMin, gapMs, minGapMs, now, world, rng}. Ergebnis: Zahl der
 * verschobenen Offs und Ziele.
 */
function offsZeitenNeu(items, opt) {
  const world = opt.world || WORLD_DEFAULT, rng = opt.rng || Math.random;
  const gap = opt.gapMs != null ? opt.gapMs : 200, minGap = opt.minGapMs != null ? opt.minGapMs : 3000;
  const ab = (opt.now != null ? opt.now : Date.now()) + 60000;
  const minMs = Math.max(0, (opt.minMin != null ? opt.minMin : 5) * 60000), maxMs = Math.max(minMs, (opt.maxMin != null ? opt.maxMin : 15) * 60000);
  const sends = new Map();
  items.forEach(it => { if (it.sendMs == null) return; if (!sends.has(it.spieler)) sends.set(it.spieler, []); einsortieren(sends.get(it.spieler), it.sendMs); });
  const raus = (it) => { const a = sends.get(it.spieler); a.splice(a.indexOf(it.sendMs), 1); };
  const passt = (it, ank) => {
    const s = ank - (it.arrivalMs - it.sendMs);
    return s >= ab && !istNacht(world, ank) && nachbarAbstand(sends.get(it.spieler), s) >= minGap;
  };
  let offs = 0, ziele = 0;
  agZiele(items).forEach(z => {
    const ags = z.ags.slice().sort((a, b) => ankunftIst(a) - ankunftIst(b));
    const T = ankunftIst(ags[0]);
    const beweglich = z.offs.filter(o => o.gesendet == null && o.sendMs != null && o.sendMs >= ab);
    if (!beweglich.length) return;
    // zuletzt abgeschickte Off: bleibt in der Sekunde des Trains
    const letzte = letzteOff(z.offs);
    let n = 0;
    const setze = (o, wunsch, spanne) => {
      raus(o);
      let ziel = null;
      for (const k of [0, 1, -1, 2, -2, 3, -3, 5, -5, 8, -8, 13, -13, 21, -21, 30, -30]) {
        const ank = wunsch + k * 1000;
        if ((!spanne || (T - ank >= spanne[0] && T - ank <= spanne[1])) && ank < T && passt(o, ank)) { ziel = ank; break; }
      }
      if (ziel != null && ziel !== o.arrivalMs) { verschieben(o, ziel); n++; }
      einsortieren(sends.get(o.spieler), o.sendMs);
    };
    // die anderen: mehr Rammen landen zuerst (wie im Planer, 12.11.2026), bei gleich vielen die früher abgeschickte
    // Rammen als Text („all“ einer Standard-Off) zählen wie eine volle Off
    const rammen = o => o.text && o.text.ram ? 1e6 : (o.units && o.units.ram) || 0;
    const andere = beweglich.filter(o => o !== letzte).sort((a, b) => rammen(b) - rammen(a) || a.sendMs - b.sendMs);
    // die letzte bleibt, wo sie ist, wenn sie schon höchstens eine Sekunde vor dem Train landet (Dennis 13.11.2026 19:20: sonst
    // wurden einzelne Offs um 200 bis 400 ms verschoben und als „geändert“ markiert, ohne dass sich etwas Sichtbares ändert)
    const vorTrain = T - letzte.arrivalMs;
    if (beweglich.includes(letzte) && !(vorTrain > 0 && vorTrain <= 1000)) setze(letzte, T - gap, null);
    if (opt.art === "sekunde") {
      // direkt vor die letzte Off, je gapMs
      andere.forEach((o, i) => setze(o, T - gap * (andere.length - i + 1), null));
    } else {
      const leads = andere.map(() => rng()).sort((a, b) => b - a);
      let vorher = Infinity;   // gestaffelte Offs untereinander mindestens 30 s auseinander
      andere.forEach((o, j) => {
        // Spanne vor dem Train, ohne Nachtbonus; wenn nötig enger (frühestens Ende des Nachtbonus)
        let lo = minMs, hi = maxMs;
        let frei = hi;
        while (frei > 0 && istNacht(world, T - frei)) frei -= 60000;
        if (frei < hi) { hi = Math.max(0, frei); lo = Math.min(lo, hi); }
        if (hi <= gap) { setze(o, T - gap * 2, null); return; }
        const lead = Math.min(Math.round(lo + leads[j] * (hi - lo)), vorher - 30000);
        const w = T - lead;
        setze(o, w - (((w % 1000) + 1000) % 1000) + Math.floor(rng() * 1000), [Math.max(gap, lo - 30000), hi + 30000]);
        if (o.arrivalMs < T - gap * 3) vorher = T - o.arrivalMs;
      });
    }
    if (n) { offs += n; ziele++; }
  });
  return {offs, ziele};
}

const api = {UNITS, OVERVIEW_COLUMNS, POP, SPEED, DSU_TYPE, KIND_NAME, WORLD_DEFAULT, CFG_DEFAULT, makeWorld, erfolgsChance, moral,
             berlinToUtc, berlinParts, fmtZeit, parseAnkunft, parseFenster, parseDatum, parseUhrzeit, fmtDatum, fmtUhrzeit,
             gesamtBuendeln, zeitraumAusFeldern, zeitraumAusZeile, OFFEN_MS, ANK_OFFEN_MS, taeglichAusFeldern, taeglichAm, TAEGLICH_MAX_TAGE, fensterAusZeilen, istNacht, ivNorm, ivIntersect, ivShift, ivHas,
             parseOverview, offInfo, classify, fakeAus, begleitschutz, plan, pruefePlan, toDSU, toWB, exportAuswahl, parseKoordListe,
             travelS, dist, popOf, langsamste, ivAbstand, sitzungenAus, dichtesterPunkt, besser, ankunftKandidaten, bewerteAnkunft, zeitHinweise,
             RANGFOLGE, SITZUNG_PAUSE_MS, festAusPlan, wahlWert, ANKUNFT_MAX_MS, ANKUNFT_RAT_MS, ankunftsListe, oaTeile, tagesTeile, nachtGekuerzt,
             mulberry32, Fluss, parsePlan, importArt, importDSU, importWB, planPruefen, fakesNachImport, nachAbschick,
             parseBefehle, parseBefehleAlle, rueckkehr, RUECK_MIN_OFF, befehleAbgleichen, agsAngleichen, offsZeitenNeu, VORLAGE_ALLE, VORLAGE_EXPORT, vorlageEinheiten, zuegeBuendeln, AG_TRAIN_NOTIZ,
             begleitAufstocken, BEGLEIT_EINHEITEN, ankunftEingabe, laufArt, LAUF_OFF_MIN_BH,
             zeitenPlanen};   // zeitenPlanen nur für Tests (Blöcke wie in planKern)
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.Angriff = api;
})(typeof window !== "undefined" ? window : globalThis);
