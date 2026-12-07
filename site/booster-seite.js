/* Reiter „DS Ultimate Boosteranpasser“ (Dennis 07.12.2026 21:33): Plan aus DS-Ultimate einfügen, Freundschaft oder Banner der
   Bedrängnis wählen, alle Unterstützungen bekommen die kürzere Laufzeit, Export zurück nach DS-Ultimate. Gerechnet wird in
   booster-core.js. Lesbar im Repo, booster.html lädt es erst nach dem Freischalten. */
const K = window.Angriff, B = window.Booster;
const SPEICHER = "k259-booster";
const EINHEIT = {spear: "Speer", sword: "Schwert", axe: "Axt", archer: "Bogen", spy: "Späher", light: "LKav", marcher: "BBogen",
                 heavy: "SKav", ram: "Ramme", catapult: "Katapult", knight: "Paladin", snob: "AG"};
const STATUS = {
  schneller: ["schneller", "gut", "Abschick im Wirkzeitraum, läuft mit Boost"],
  gleich: ["schneller", "gut", "Der Plan hatte diesen Boost schon"],
  ohneLage: ["nicht geprüft", "mittel", "Dorf nicht in den Weltdaten: Boost gesetzt, Abschickzeit nicht geprüft"],
  vorAktivierung: ["vor Aktivierung", "", "Müsste vor der Aktivierung los, läuft deshalb ohne Boost"],
  nachAblauf: ["nach Ablauf", "", "Geht erst nach den 48 Stunden los, läuft deshalb ohne Boost"],
  konflikt: ["Konflikt", "schlecht", "Mit Boost erst nach Ablauf, ohne Boost noch im Wirkzeitraum: die Ankunft ist nicht genau zu treffen"],
  nichtGewaehlt: ["Ziel nicht gewählt", "", "Der Effekt wirkt nicht auf dieses Zieldorf"],
  ohneEffekt: ["ohne Boost", "", "Kein Effekt gewählt"],
};
let S = {text: "", freundschaft: 0, banner: 0, ab: "", aus: []};
let P = null, pIdx = {}, V = null, W = null;
const byId = new Map();
let PLAN = {items: [], fehler: [], kopf: null}, ERG = null;

function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (d && typeof d === "object") S = Object.assign(S, d);
  } catch (e) { /* Speicher gesperrt oder kaputt: leer */ }
  if (!Array.isArray(S.aus)) S.aus = [];
}
function speichern() { try { localStorage.setItem(SPEICHER, JSON.stringify(S)); } catch (e) { /* ohne Speicher */ } }
const plural = (n, a, b) => nf.format(n) + " " + (n === 1 ? a : b);
const zeit = ms => { const t = K.fmtZeit(ms, true); return t.slice(0, 6) + " " + t.slice(11); };     // 07.12. 21:40:00:123
const spielerName = p => p >= 0 && P && P.rows[p] ? P.rows[p][pIdx.name] : "Barbaren";
/** Dorf zur DS-Ultimate-ID: {x, y, b, name, p} oder null. */
function lage(id) {
  const i = byId.get(+id);
  if (i == null) return null;
  const r = V.rows[i];
  return {x: Math.floor(r[0] / 1000), y: r[0] % 1000, p: r[1], b: r[3], name: r[4]};
}
const dorfText = (id, mitSpieler) => {
  const l = lage(id);
  if (!l) return "Dorf " + id + " (nicht in den Weltdaten)";
  return "(" + l.x + "|" + l.y + ") " + l.name + (mitSpieler ? " · " + spielerName(l.p) : "");
};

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
function herunterladen(text, name) {
  const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  const a = el("a"); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Rechnen ---------- */
function abZeit(now) {
  if (!S.ab.trim()) return {ms: now, jetzt: true};
  return K.ankunftEingabe(S.ab, now);
}
function rechnen() {
  const now = Date.now(), a = abZeit(now);
  ERG = B.anpassen({items: PLAN.items, world: W, lage, wahl: {freundschaft: S.freundschaft, banner: S.banner},
                    ab: a.ms != null ? a.ms : now, aus: new Set(S.aus), now});
  ERG.abFehler = a.fehler ? "Zeitpunkt nicht erkannt, etwa „07.12. 21:40:00“ oder „21:40“; gerechnet wird mit jetzt" : null;
  ERG.abJetzt = !!a.jetzt;
  ERG.now = now;
}

/* ---------- Anzeige ---------- */
function wirkungText(p) { return p ? "Laufzeit ÷ " + nf.format(1 + p / 100) + ", " + nf1.format(100 - 100 / (1 + p / 100)) + " % kürzer" : ""; }
function zeigenWahl() {
  [["freundschaft", B.FREUNDSCHAFT], ["banner", B.BANNER]].forEach(([art, stufen]) => {
    const sel = $("sel-" + art), v = +S[art] || 0;
    if (!sel.options.length) {
      sel.append(new Option("aus", "0"));
      stufen.forEach(p => sel.append(new Option(p + " %", String(p))));
    }
    sel.value = String(v);
    $("karte-" + art).classList.toggle("an", v > 0);
    $("wirk-" + art).textContent = wirkungText(v);
  });
  $("banner-hinweis").hidden = !(S.banner > 0);
  const e = ERG, an = e.effekt && !e.effekt.fehler;
  $("ab").value = S.ab;
  $("ab").classList.toggle("falsch", !!e.abFehler);
  const n = $("ab-note");
  n.className = e.abFehler ? "ap-warn" : "ap-note";
  n.textContent = e.abFehler ? e.abFehler : (e.abJetzt ? "leer heißt jetzt (" + zeit(e.ab).slice(0, 15) + "); " : "") +
    (an ? "wirkt bis " + zeit(e.bis).slice(0, 15) + " (48 Stunden)" : "wirkt 48 Stunden ab dem Aktivieren");
}
function zeigenZiele() {
  const box = $("ziele"), ziele = B.zielDoerfer(PLAN.items);
  box.hidden = !ziele.length;
  if (!ziele.length) { box.replaceChildren(); return; }
  const offen = box.open, aus = new Set(S.aus), an = ziele.filter(z => !aus.has(z.id)).length;
  // je Spieler gruppiert (Freundschaft wirkt auf die Dörfer des Spielers, der sie aktiviert)
  const gruppen = new Map();
  ziele.forEach(z => { const l = lage(z.id), k = l ? l.p : -2; if (!gruppen.has(k)) gruppen.set(k, []); gruppen.get(k).push(z); });
  const spieler = gruppen.size;
  const sum = el("summary", null, "Wirkt auf: " + (an === ziele.length ? "alle " + plural(ziele.length, "Zieldorf", "Zieldörfer") : an + " von " + plural(ziele.length, "Zieldorf", "Zieldörfern")) +
    (spieler > 1 ? " (" + spieler + " Spieler)" : "") + " · ändern");
  const setze = (ids, ja) => { const s = new Set(S.aus); ids.forEach(id => ja ? s.delete(id) : s.add(id)); S.aus = [...s]; speichern(); alles(); };
  const knoepfe = el("div", "ap-row");
  [["alle", true], ["keine", false]].forEach(([t, ja]) => { const b = el("button", "tw", t); b.type = "button"; b.addEventListener("click", () => setze(ziele.map(z => z.id), ja)); knoepfe.append(b); });
  knoepfe.append(el("span", "ap-note", "Der Effekt gilt für die Dörfer des Spielers, der ihn aktiviert; das Banner nur für ein Dorf."));
  const teile = [sum];
  [...gruppen].sort((a, b) => b[1].length - a[1].length).forEach(([p, zs]) => {
    const g = el("div", "bo-gruppe"), kopf = el("label");
    const cb = el("input"); cb.type = "checkbox";
    const nAn = zs.filter(z => !aus.has(z.id)).length;
    cb.checked = nAn === zs.length; cb.indeterminate = nAn > 0 && nAn < zs.length;
    cb.addEventListener("change", () => setze(zs.map(z => z.id), cb.checked));
    kopf.append(cb, (p === -2 ? "unbekannt" : spielerName(p)) + " · " + plural(zs.length, "Dorf", "Dörfer"));
    const chips = el("div", "bo-chips");
    zs.forEach(z => {
      const c = el("label", "bo-chip" + (aus.has(z.id) ? "" : " an")), i = el("input"); i.type = "checkbox"; i.checked = !aus.has(z.id);
      i.addEventListener("change", () => setze([z.id], i.checked));
      const t = el("span", null, dorfText(z.id)); t.title = dorfText(z.id, true);
      c.append(i, t, el("small", null, plural(z.anzahl, "Unterst.", "Unterst.")));
      chips.append(c);
    });
    g.append(kopf, chips);
    teile.push(g);
  });
  teile.push(knoepfe);
  box.replaceChildren(...teile);
  box.open = offen;
}
function zeigenPlanNote() {
  const n = $("plan-note"), u = PLAN.items.filter(B.istUnterstuetzung).length;
  n.className = PLAN.fehler.length && !PLAN.items.length ? "ap-warn" : "ap-note";
  if (!S.text.trim()) { n.textContent = ""; return; }
  if (!PLAN.items.length) { n.textContent = PLAN.fehler[0] || "Kein Befehl erkannt."; return; }
  const ziele = B.zielDoerfer(PLAN.items).length, welt = PLAN.kopf && (PLAN.kopf.twWorld || PLAN.kopf.world);
  n.textContent = plural(PLAN.items.length, "Befehl", "Befehle") + " gelesen" + (welt ? " (" + welt + ")" : "") + ", davon " +
    plural(u, "Unterstützung", "Unterstützungen") + (u ? " an " + plural(ziele, "Zieldorf", "Zieldörfer") : "") + "." +
    (PLAN.fehler.length ? " " + plural(PLAN.fehler.length, "Befehl", "Befehle") + " nicht gelesen (" + PLAN.fehler[0] + ")." : "") +
    (welt && !/259$/.test(welt) ? " Achtung: der Plan ist nicht für Welt 259, die Laufzeiten rechnen mit Welt 259." : "");
}
function kachel(zahl, text, cls) { const d = el("div", cls || null); d.append(el("b", null, String(zahl)), el("span", null, text)); return d; }
function zeigenErgebnis() {
  const box = $("erg"), e = ERG, z = e.zahl;
  $("erg-hint").textContent = PLAN.items.length ? "gerechnet " + hmf.format(new Date(e.now)) + " Uhr" : "";
  if (!PLAN.items.length) { box.replaceChildren(el("p", "empty", S.text.trim() ? "Kein Plan erkannt, siehe Abschnitt 1." : "Noch kein Plan eingelesen.")); return; }
  if (!z.unterst) { box.replaceChildren(el("p", "empty", "Der Plan enthält keine Unterstützungen (Symbole Unterstützung, stehende, schnelle oder Fake-Unterstützung). Es gibt nichts anzupassen.")); return; }
  const teile = [], an = e.effekt && !e.effekt.fehler;
  if (e.effekt && e.effekt.fehler) teile.push(el("p", "ap-warn", e.effekt.fehler));
  // Kennzahlen
  const sum = el("div", "bo-sum");
  sum.append(kachel(nf.format(z.unterst), "Unterstützungen"));
  if (an) {
    sum.append(kachel(nf.format(z.schneller), "laufen mit " + e.effekt.prozent + " % " + (e.effekt.art === "banner" ? "Banner" : "Freundschaft"), z.schneller ? "gut" : null));
    if (z.spaeterMaxMs > 0) sum.append(kachel("+" + B.fmtDauer(z.spaeterMaxMs), "später abschicken, höchstens", "gut"));
    const ohne = z.unterst - z.schneller;
    if (ohne) sum.append(kachel(nf.format(ohne), "ohne Boost", z.konflikt ? "schlecht" : null));
  } else sum.append(kachel("aus", "kein Boost gewählt"));
  if (z.geaendert) sum.append(kachel(nf.format(z.geaendert), "geänderte Befehle"));
  teile.push(sum);
  // Hinweise, die man nicht übersehen soll
  const warn = [];
  if (z.konflikt) warn.push(plural(z.konflikt, "Unterstützung trifft", "Unterstützungen treffen") + " die Ankunft nicht genau: mit Boost ginge sie erst nach Ablauf los, ohne Boost noch im Wirkzeitraum. Sie bleibt im Plan ohne Boost, käme dann aber früher an.");
  if (an && z.vorbei) warn.push(plural(z.vorbei, "Abschickzeit liegt", "Abschickzeiten liegen") + " schon in der Vergangenheit (durchgestrichen).");
  if (z.ohneLage) warn.push(plural(z.ohneLage, "Befehl hat", "Befehle haben") + " ein Dorf, das nicht in den Weltdaten steht: Boost gesetzt, Abschickzeit nicht geprüft.");
  if (warn.length) { const w = el("div", "bo-warn"); warn.forEach(t => w.append(el("p", null, t))); teile.push(w); }
  // Export
  const ex = el("div", "bo-export"), row = el("div", "ap-row");
  const knopf = (t, f) => { const b = el("button", "tw", t); b.type = "button"; b.addEventListener("click", () => f(b)); row.append(b); };
  const daten = () => B.exportDSU(ERG, PLAN.kopf);
  knopf("Für DS-Ultimate kopieren (" + nf.format(z.befehle) + ")", b => { const x = daten(); kopieren(x.text, b, x.n); });
  knopf("als Datei", () => herunterladen(daten().text, "boost_" + K.fmtZeit(ERG.now).slice(0, 5).replace(".", "-") + ".json"));
  ex.append(el("h3", null, "Export für DS-Ultimate"), row, el("p", "ap-note",
    "Alle " + plural(z.befehle, "Befehl", "Befehle") + " des Plans, nach neuer Abschickzeit sortiert; bei den Unterstützungen ist der Boost eingetragen, alles andere bleibt, wie es war" +
    (z.andere ? " (" + plural(z.andere, "weiterer Befehl", "weitere Befehle") + " ohne Änderung)" : "") + ". In DS-Ultimate den alten Plan leeren oder einen neuen anlegen, " +
    "„Import DS-Ultimate“ wählen und einfügen; DS-Ultimate rechnet die Abschickzeiten selbst mit dem Boost. Große Pläne teilt DS-Ultimate in Blöcke zu 200 Befehlen."));
  teile.push(ex);
  // Tabelle der Unterstützungen nach neuer Abschickzeit
  teile.push(el("h3", null, "Unterstützungen nach neuer Abschickzeit"));
  const t = el("table", "bo-tab"), kopf = el("tr"), tb = el("tbody");
  [["Abschick neu"], ["vorher"], ["später", "r"], ["Laufzeit"], ["Herkunft"], ["Ziel"], ["Einheit"], ["Ankunft"], ["Status"]].forEach(([k, c]) => kopf.append(el("th", c || null, k)));
  B.nachAbschick(e.zeilen.filter(x => x.unterst)).forEach(x => {
    const tr = el("tr", an && x.vorbei ? "vorbei" : null);
    const zelle = (inhalt, cls, tip) => { const td = el("td", cls || null); if (inhalt instanceof Node) td.append(inhalt); else td.textContent = inhalt; if (tip) td.title = tip; tr.append(td); };
    const diff = x.neu.send != null && x.alt.send != null ? x.neu.send - x.alt.send : null;
    zelle(x.neu.send != null ? zeit(x.neu.send) : "k. A.");
    zelle(x.alt.send != null ? zeit(x.alt.send) : "k. A.", "alt");
    zelle(diff ? el("span", diff > 0 ? "bo-plus" : "ap-warn", (diff > 0 ? "+" : "−") + B.fmtDauer(diff)) : "", "r");
    zelle(x.neu.lauf != null ? B.fmtDauer(x.neu.lauf * 1000) + (x.neu.lauf !== x.alt.lauf ? " (vorher " + B.fmtDauer(x.alt.lauf * 1000) + ")" : "") : "k. A.");
    zelle(dorfText(x.it.source), "dorf", dorfText(x.it.source, true));
    zelle(dorfText(x.it.destination), "dorf", dorfText(x.it.destination, true));
    zelle((EINHEIT[x.slow] || x.slow) + (x.it.type === 46 ? " · Fake" : ""));
    zelle(zeit(x.ankunft));
    const st = STATUS[x.status] || [x.status, "", ""];
    zelle(el("span", "bo-st " + st[1], st[0]), null, st[2]);
    tb.append(tr);
  });
  const th = el("thead"); th.append(kopf); t.append(th, tb);
  const sc = el("div", "ap-scroll"); sc.append(t);
  teile.push(sc);
  box.replaceChildren(...teile);
}
function alles() { rechnen(); zeigenWahl(); zeigenZiele(); zeigenPlanNote(); zeigenErgebnis(); }

/* ---------- Bedienung ---------- */
let timer = null;
function spaeter(f) { clearTimeout(timer); timer = setTimeout(f, 250); }
function planNeu() { PLAN = B.planLesen(S.text); speichern(); alles(); }
$("plan").addEventListener("input", () => { S.text = $("plan").value; spaeter(planNeu); });
$("leeren").addEventListener("click", () => { S.text = ""; $("plan").value = ""; planNeu(); });
$("datei-knopf").addEventListener("click", () => $("datei").click());
$("datei").addEventListener("change", async () => {
  const f = $("datei").files[0];
  if (!f) return;
  S.text = await f.text(); $("plan").value = S.text; $("datei").value = ""; planNeu();
});
// nicht stapelbar: wer das eine wählt, schaltet das andere aus
["freundschaft", "banner"].forEach(art => $("sel-" + art).addEventListener("change", () => {
  S[art] = +$("sel-" + art).value || 0;
  if (S[art] > 0) S[art === "banner" ? "freundschaft" : "banner"] = 0;
  speichern(); alles();
}));
$("ab").addEventListener("input", () => { S.ab = $("ab").value; speichern(); spaeter(() => { rechnen(); zeigenWahl(); zeigenErgebnis(); }); });
$("ab-jetzt").addEventListener("click", () => { const t = K.fmtZeit(Date.now()); S.ab = t.slice(0, 6) + " " + t.slice(11); speichern(); alles(); });
$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });

/* ---------- Start ---------- */
(async function () {
  laden();
  $("plan").value = S.text;
  $("erg").replaceChildren(el("p", "empty", "Lade Weltdaten …"));
  const lade = n => loadData(n).catch(() => null);
  const [players, villages, ids, units, angriff] = await Promise.all(["players", "villages", "dorf_ids", "units", "angriff"].map(lade));
  if (!players || !villages || !ids || !ids.ids || ids.ids.length !== villages.rows.length) {
    $("erg").replaceChildren(el("p", "ap-warn", "Weltdaten nicht verfügbar (Dörfer oder Dorf-IDs fehlen)."));
    return;
  }
  P = players; V = villages;
  pIdx = Object.fromEntries(P.fields.map((f, i) => [f, i]));
  ids.ids.forEach((id, i) => byId.set(id, i));
  W = K.makeWorld(units, angriff);
  PLAN = B.planLesen(S.text);
  alles();
})();
