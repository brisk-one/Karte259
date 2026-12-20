"""Baut die statische Seite nach _site: kopiert site/ und erzeugt data/*.json.

Zuwächse (1 h, 24 h, 7 Tage) entstehen aus der Git-Historie von data/latest/players.csv:
Als Vergleich dient jeweils der jüngste Stand, dessen Datenzeitpunkt mindestens so alt ist wie das
Zeitfenster (abzüglich einer kleinen Toleranz). Maßgeblich ist der Erzeugungszeitpunkt der Weltdaten
(Last-Modified aus state.json desselben Commits), nicht der Zeitpunkt des Sammellaufs.

Die Dorfdaten der Karte kommen aus dem Rohdaten-Cache desselben Laufs. Hat der Server keine neuen
Daten erzeugt, ist der Cache leer (jeder Runner startet frisch); dann dient das jüngste Tagesarchiv
als Ersatz. Dörfer werden bewusst nicht stündlich ins Repo geschrieben, siehe HUB.
"""
import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import os
import shutil
import subprocess
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

from . import angriff, config, erfahrung, kampf, krieg, landschaft, moral, net, praegen, store, units, world

# Vergleichsfenster: Schlüssel, Länge, Toleranz nach vorn. Ein Vergleichsstand darf höchstens das
# 1,5-fache der Fensterlänge zurückliegen (MAX_ALTER), sonst gilt das Fenster als ohne Vergleichsstand.
# Vorher konnte „1 h“ bei Lücken im Takt einen fünf Stunden alten Stand zeigen.
WINDOWS = [("1h", 3600, 600), ("3h", 3 * 3600, 1800), ("6h", 6 * 3600, 1800), ("12h", 12 * 3600, 1800), ("24h", 86400, 1800), ("7d", 7 * 86400, 3600)]
MAX_ALTER = 1.5
# Farbstufen der Bash-Ansichten (Entscheidung 8.2b): Grenzen bei diesen Quantilen der Spieler mit Wert > 0,
# je Ansicht und bei jedem Seitenbau neu, gerundet auf 1, 2, 5 × 10^n. Sechs Farben auf der Karte.
BASH_QUANTILE = [0.50, 0.75, 0.90, 0.97, 0.99]
BASH_FENSTER = ["3h", "6h", "12h", "24h"]
KAMPF_FENSTER = 24 * 3600
DELTA_FIELDS = ["points", "villages", "att", "def", "sup"]
BASE_FIELDS = ["id", "name", "ally", "villages", "points", "rank", "att", "def", "sup", "all"]
# Erfahrungs-Stufe (E12 bis E14, Dennis 11.10.2026): Bash-Weltrang und Zahl echter Tagesauszeichnungen
# je Typ, angehängt an jede Spielerzeile. TITEL_TYPEN_ALLE in der Reihenfolge Verteidiger/Angreifer
# (gewertet, am wichtigsten) vor Räuber vor Sammler (gewertet) vor Plünderer/Eroberer (nur Anzeige).
TITEL_TYPEN_ALLE = ["kill_def", "kill_att", "loot_res", "scavenge", "loot_vil", "conquer"]
TITEL_FELD = {"kill_def": "t_def", "kill_att": "t_att", "loot_res": "t_res",
              "scavenge": "t_sam", "loot_vil": "t_vil", "conquer": "t_con"}
ERFAHRUNG_FIELDS = ["tier", "rank_att", "rank_def", "rank_sup"] + [TITEL_FELD[t] for t in TITEL_TYPEN_ALLE]
STUFE_FIELDS = [f"stufe{i}" for i in range(len(erfahrung.STUFEN))]


def _git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout


def _data_time(commit):
    """Erzeugungszeitpunkt der Weltdaten laut state.json im selben Commit (Unix-Zeit) oder None."""
    try:
        state = json.loads(_git("show", f"{commit}:{config.DATA_DIR}/state.json"))
        return int(parsedate_to_datetime(state["data_last_modified"]).timestamp())
    except Exception:
        return None


def _versions(path):
    """Versionen der Datei, neueste zuerst, als (commit, datenzeit). Ersatzweise Commit-Zeit."""
    try:
        out = _git("log", "--since=9 days ago", "--format=%H %ct", "--", path)
    except (subprocess.CalledProcessError, FileNotFoundError):
        return []
    result = []
    for line in out.splitlines():
        if line.strip():
            h, ct = line.split()
            result.append((h, _data_time(h) or int(ct)))
    return result


def _csv_at(commit, path):
    return list(csv.DictReader(io.StringIO(_git("show", f"{commit}:{path}"))))


def runde_stufe(v):
    """Nächster Wert der Reihe 1, 2, 5 × 10^n (geometrisch gemessen), mindestens 1."""
    if v <= 1:
        return 1
    n = math.floor(math.log10(v))
    kand = [m * 10 ** e for e in (n - 1, n, n + 1) for m in (1, 2, 5)]
    return min(kand, key=lambda k: (abs(math.log(v / k)), k))


def _naechste_stufe(k):
    n = math.floor(math.log10(k) + 1e-9)
    for m in (1, 2, 5, 10):
        if m * 10 ** n > k:
            return m * 10 ** n


def bash_stufen(werte):
    """Fünf aufsteigende Grenzen aus den Werten > 0 (BASH_QUANTILE, gerundet) oder None ohne Werte.
    Fallen zwei gerundete Grenzen zusammen, rückt die obere auf den nächsten runden Wert."""
    v = sorted(x for x in werte if x and x > 0)
    if not v:
        return None
    out = []
    for q in BASH_QUANTILE:
        g = runde_stufe(v[min(len(v) - 1, int(q * len(v)))])
        if out and g <= out[-1]:
            g = _naechste_stufe(out[-1])
        out.append(g)
    return out


def _iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds")


def _dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def tribe_series(versions, players_path, ally_names, top_ids, max_points=56):
    """Punkte und besiegte Gegner je Stamm über die Zeit, aus der Git-Historie von players.csv.

    Je Datenzeitpunkt nur ein Stand, damit mehrere Läufe mit denselben Weltdaten die Linie nicht
    verdoppeln. Ohne diese Reihe gäbe es auf der Seite nur Momentaufnahmen und keinen Verlauf.
    """
    seen, chosen = set(), []
    for commit, t in versions:                      # versions: neueste zuerst
        if t in seen:
            continue
        seen.add(t)
        chosen.append((commit, t))
        if len(chosen) >= max_points:
            break
    chosen.reverse()
    times, data = [], {tid: {"points": [], "att": [], "def": [], "all": []} for tid in top_ids}
    for commit, t in chosen:
        try:
            rows = _csv_at(commit, players_path)
        except Exception:
            continue
        agg = {tid: [0, 0, 0, 0] for tid in top_ids}
        for r in rows:
            tid = int(r["ally"])
            a = agg.get(tid)
            if a is None:
                continue
            a[0] += int(r["points"]); a[1] += int(r["att"]); a[2] += int(r["def"]); a[3] += int(r["all"])
        times.append(_iso(t))
        for tid in top_ids:
            a = agg[tid]
            d = data[tid]
            d["points"].append(a[0]); d["att"].append(a[1]); d["def"].append(a[2]); d["all"].append(a[3])
    return {"times": times,
            "tribes": [{"id": tid, "tag": ally_names.get(tid, str(tid)), **data[tid]} for tid in top_ids]}


def kampf_staende(versions, secs=KAMPF_FENSTER):
    """Stände für die Kampfauswertung, aufsteigend: der letzte vor Beginn des Fensters und alle danach.
    Ein Stand, dessen Erzeugungszeit nicht nach dem vorigen liegt, fällt heraus (der Server lieferte
    am 28.10. einmal eine ältere Datei aus)."""
    newest = versions[0][1]
    asc = []
    for h, t in reversed(versions):
        if asc and t <= asc[-1][1]:
            continue
        if t <= newest - secs:
            asc = [(h, t)]
        else:
            asc.append((h, t))
    return asc


def kampf_bauen(versions, players_path, vrows, ddir):
    staende = [(t, kampf.stand(_csv_at(h, players_path))) for h, t in kampf_staende(versions)]
    doerfer = {}
    for _vid, _name, x, y, pid, _pts, _bonus in vrows:
        if pid:
            doerfer.setdefault(pid, []).append((x, y))
    ivs = list(kampf.intervalle(staende, doerfer, kampf.verluste_laden(), _iso))
    k = kampf.als_json(ivs)
    k["data_time_utc"] = _iso(versions[0][1])
    k["tags"] = stammtags(_stamm_ids(k))
    _dump(os.path.join(ddir, "kampf.json"), k)
    # Kriege aus dem Kampfverlauf (data/kampf/kaempfe_*.csv) plus den Intervallen, die der Sammler noch nicht
    # eingetragen hat (er trägt nur Intervalle aus bereits gespeicherten Ständen ein)
    live = [dict(zip(krieg.HEADER, map(str, z))) for von, bis, _a, ks in ivs for z in krieg.log_zeilen(von, bis, ks)]
    tags = {int(r["id"]): r["tag"] for r in store.read_csv(store.dpath("latest", "allies.csv"))}
    # Kriege je Mindest-Stärke der Karte (Dennis K1d): krieg.json mit dem Startwert, krieg_<stärke>.json je Stufe
    alle = krieg.bauen(live, versions[0][1], tags, stufen=kampf.STAERKE_STUFEN)
    for st, kr in alle.items():
        _dump(os.path.join(ddir, f"krieg_{st}.json"), kr)
    kr = alle[kampf.STAERKE_START]
    _dump(os.path.join(ddir, "krieg.json"), kr)
    tage = kampf_tage_bauen(ivs, ddir)
    return {"kaempfe": len(k["rows"]), "intervalle": len(k["intervalle"]), "kriege": len(kr["kriege"]),
            "verlaufszeilen": kr["verlaufszeilen"], "tage": tage, "kampf_regel": krieg.regel_stand()}


def _stamm_ids(k):
    """Stämme zur Kampfzeit aus den Zeilen einer Kampfdatei (Angreifer, Unterstützer, Verworfene, Verteidiger)."""
    f = {n: i for i, n in enumerate(k["felder"])}
    ids = set()
    liste = lambda r, n: r[f[n]] if len(r) > f[n] and isinstance(r[f[n]], list) else []
    for r in k["rows"]:
        if len(r) > f["va"]:
            ids.add(r[f["va"]])
        ids.update(a[6] for a in liste(r, "a") if isinstance(a, list) and len(a) > 6)
        ids.update(u[5] for u in liste(r, "u") if isinstance(u, list) and len(u) > 5)
        ids.update(x[4] for x in liste(r, "av") if isinstance(x, list) and len(x) > 4)
    return {i for i in ids if isinstance(i, int) and i}


def stammtags(ids, tag=None, data_dir=None):
    """Kürzel je Stamm-ID für die Kampfansicht. Mit tag (JJJJ-MM-TT) zuerst aus dem Tagesarchiv dieses Tages, damit
    ein später umbenannter Stamm mit dem damaligen Kürzel erscheint (148 hieß am 25.09. OdR, heute SdS); sonst der
    heutige Stand, für aufgelöste Stämme das jüngste Tagesarchiv, in dem sie vorkommen."""
    fehlt, tags = set(ids), {}
    ddir = data_dir or store.dpath()
    adir = os.path.join(ddir, "daily", "allies")

    def archiv(name):
        with gzip.open(os.path.join(adir, name), "rt", encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f))

    def nimm(rows):
        for r in rows:
            i = int(r["id"])
            if i in fehlt:
                tags[i] = r["tag"]
                fehlt.discard(i)

    if fehlt and tag and os.path.exists(os.path.join(adir, f"{tag}.csv.gz")):
        nimm(archiv(f"{tag}.csv.gz"))
    if fehlt:
        nimm(store.read_csv(os.path.join(ddir, "latest", "allies.csv")))
    for name in sorted(os.listdir(adir), reverse=True) if fehlt and os.path.isdir(adir) else []:
        nimm(archiv(name))
        if not fehlt:
            break
    return {str(i): t for i, t in sorted(tags.items())}


def kampf_tage_bauen(ivs, ddir, data_dir=None):
    """Kampfansicht vergangener Tage: je Kalendertag (Europe/Berlin, nach Intervallende) eine Datei
    data/kampf_tage/JJJJ-MM-TT.json im Format von kampf.json, dazu data/kampf_tage.json mit Menge je Tag.
    Quelle sind die Kampfdetails des Sammlers plus die Intervalle, die er noch nicht eingetragen hat."""
    det = krieg.details_laden(data_dir)
    bekannt = datetime.fromisoformat(det[-1]["bis"]).timestamp() if det else 0
    det += [krieg.detail(*iv) for iv in ivs if datetime.fromisoformat(iv[1]).timestamp() > bekannt]
    tage = {}
    for d in det:
        tage.setdefault(datetime.fromisoformat(d["bis"]).astimezone(store.TZ).date().isoformat(), []).append(d)
    index = []
    for tag, ds in sorted(tage.items()):
        k = kampf.zusammenfuegen(ds)
        k["tag"] = tag
        k["tags"] = stammtags(_stamm_ids(k), tag, data_dir)
        _dump(os.path.join(ddir, "kampf_tage", f"{tag}.json"), k)
        index.append({"tag": tag, "von": ds[0]["von"], "bis": ds[-1]["bis"], "intervalle": len(ds),
                      "kaempfe": len(k["rows"]), "deff": sum(r[2] for r in k["rows"])})
    _dump(os.path.join(ddir, "kampf_tage.json"), {"tage": index})
    return len(index)


def village_rows():
    """Dörfer als Zeilen nach world.VILLAGE_HEADER plus Herkunft.

    Reihenfolge der Quellen: Rohdaten-Cache des laufenden Sammellaufs (frisch), sonst jüngstes
    Tagesarchiv. Ohne beides (None, None).
    """
    raw = store.load_raw("village")
    if raw:
        return world.parse_villages(net.maybe_gunzip(raw).decode("utf-8", errors="replace")), "cache"
    d = store.dpath("daily", "villages")
    days = sorted(f[:-7] for f in os.listdir(d) if f.endswith(".csv.gz")) if os.path.isdir(d) else []
    if not days:
        return None, None
    with gzip.open(os.path.join(d, f"{days[-1]}.csv.gz"), "rt", encoding="utf-8", newline="") as f:
        rows = [[int(r["id"]), r["name"], int(r["x"]), int(r["y"]),
                 int(r["player"]), int(r["points"]), int(r["bonus"])] for r in csv.DictReader(f)]
    return rows, f"daily:{days[-1]}"


def village_payload(vrows, source, player_index, data_time=None):
    """Kompakte Kartendaten: eine Zeile je Dorf, Koordinate als x*1000+y, Spieler als Zeilennummer
    in players.json (-1 für Barbaren und für Spieler, die dort fehlen, etwa nach einer Löschung)."""
    rows, unknown = [], 0
    for _vid, name, x, y, pid, points, bonus in vrows:
        p = player_index.get(pid, -1)
        if pid and p < 0:
            unknown += 1
        rows.append([x * 1000 + y, p, points, bonus, name])
    rows.sort(key=lambda r: r[0])
    return {"fields": ["xy", "p", "pts", "b", "name"], "rows": rows,
            "source": source, "data_time_utc": data_time, "unknown_players": unknown}


def _cache_bust(out_dir):
    """Hängt an jede .css- und .js-Datei der Seite eine Kennung aus dem Dateiinhalt.

    Ohne sie liefert der Browser nach einer Änderung weiter die alte Fassung aus dem Zwischenspeicher.
    Die Kennung ändert sich nur, wenn sich die Datei wirklich ändert.
    """
    stamps = {}
    for name in sorted(os.listdir(out_dir)):
        p = os.path.join(out_dir, name)
        if name.endswith((".css", ".js")) and os.path.isfile(p):
            with open(p, "rb") as f:
                stamps[name] = hashlib.sha1(f.read()).hexdigest()[:8]
    if not stamps:
        return
    for fn in os.listdir(out_dir):
        if not fn.endswith(".html"):
            continue
        p = os.path.join(out_dir, fn)
        with open(p, encoding="utf-8") as f:
            html = f.read()
        for name, stamp in stamps.items():
            html = html.replace('"' + name + '"', '"' + name + "?v=" + stamp + '"')
        with open(p, "w", encoding="utf-8") as f:
            f.write(html)


def titel_zaehlen():
    """Tagesauszeichnungen je Spieler und Typ (E14): {spieler: {typ: anzahl}}. Angreifer und Verteidiger aus der
    eigenen Historie (tagessieger.csv, Dennis 2a 14.10.2026), die übrigen Typen als Rekordtage aus titel.csv."""
    zeilen = [tr for tr in store.read_csv(store.dpath("inaday", "titel.csv"))
              if tr["type"] not in erfahrung.TITEL_AUS_HISTORIE]
    zeilen += store.read_csv(store.dpath("inaday", "tagessieger.csv"))
    counts = {}
    for tr in zeilen:
        d = counts.setdefault(int(tr["player_id"]), {})
        d[tr["type"]] = d.get(tr["type"], 0) + 1
    return counts


def build(out_dir):
    if os.path.exists(out_dir):
        shutil.rmtree(out_dir)
    shutil.copytree("site", out_dir)
    _cache_bust(out_dir)
    ddir = os.path.join(out_dir, "data")

    players_path = f"{config.DATA_DIR}/latest/players.csv"
    current = store.read_csv(store.dpath("latest", "players.csv"))
    versions = _versions(players_path)
    newest = versions[0][1] if versions else None
    refs = {}
    for key, secs, tol in WINDOWS:
        if newest is None:
            break
        cand = next(((h, ct) for h, ct in versions if ct <= newest - secs + tol), None)
        if cand and cand[1] >= newest - secs * MAX_ALTER:
            refs[key] = (cand[1], {int(r["id"]): r for r in _csv_at(cand[0], players_path)})

    # Rang nach Punkten (die stündliche Datei speichert keinen Rang mehr, siehe world.PLAYER_HEADER)
    order = sorted(current, key=lambda r: (-int(r["points"]), int(r["id"])))
    rank_of = {int(r["id"]): i for i, r in enumerate(order, 1)}
    # Bash-Weltrang je Art, für die Top-20/Top-100-Kennzeichnung im Erfahrungs-Score (E12)
    bash_rank_of = {}
    for f in ("att", "def", "sup"):
        bash_order = sorted(current, key=lambda r: (-int(r[f]), int(r["id"])))
        bash_rank_of[f] = {int(r["id"]): i for i, r in enumerate(bash_order, 1)}
    titel_counts = titel_zaehlen()

    rows = []
    tier_of = {}
    for r in current:
        pid = int(r["id"])
        row = [pid, r["name"]] + [rank_of[pid] if f == "rank" else int(r[f]) for f in BASE_FIELDS[2:]]
        for key, _, _ in WINDOWS:
            old = refs.get(key, (None, {}))[1].get(pid)
            row += [int(r[f]) - int(old[f]) for f in DELTA_FIELDS] if old else [None] * len(DELTA_FIELDS)
        bash_rang = {k: bash_rank_of[k].get(pid) for k in ("att", "def", "sup")}
        tc = titel_counts.get(pid, {})
        tier = erfahrung.stufe_index(int(r["points"]), rank_of[pid], bash_rang, tc)
        tier_of[pid] = tier
        row += [tier, bash_rang["att"], bash_rang["def"], bash_rang["sup"]]
        row += [tc.get(t, 0) for t in TITEL_TYPEN_ALLE]
        rows.append(row)
    fields = BASE_FIELDS + [f"d{key}_{f}" for key, _, _ in WINDOWS for f in DELTA_FIELDS] + ERFAHRUNG_FIELDS
    fi = {f: i for i, f in enumerate(fields)}
    steps = {art: bash_stufen(r[fi[art]] for r in rows) for art in ("all", "att", "def", "sup")}
    for key in BASH_FENSTER:
        if key in refs:
            for art in ("att", "def", "sup"):
                steps[f"{key}_{art}"] = bash_stufen(r[fi[f"d{key}_{art}"]] for r in rows)
    _dump(os.path.join(ddir, "players.json"), {
        "fields": fields, "rows": rows, "bash_steps": steps,
        "data_time_utc": _iso(newest) if newest else None,
        "refs_utc": {k: _iso(v[0]) for k, v in refs.items()},
    })

    # Karte: eigene Datei, damit die Statusseite die rund 300 KB nicht mitladen muss.
    # Ein Fehler hier darf den übrigen Seitenbau nicht verhindern.
    villages = {"count": 0, "source": None}
    try:
        vrows, vsource = village_rows()
        if vrows:
            payload = village_payload(vrows, vsource, {r[0]: i for i, r in enumerate(rows)},
                                      _iso(newest) if newest and vsource == "cache" else None)
            _dump(os.path.join(ddir, "villages.json"), payload)
            villages = {"count": len(payload["rows"]), "source": vsource,
                        "unknown_players": payload["unknown_players"]}
    except Exception as e:  # Karte fehlt, Statusseite bleibt nutzbar
        villages = {"count": 0, "source": None, "error": repr(e)}

    # Stämmeguessr: Landschaft der Karte, soweit schon geholt (collector/landschaft.py), ohne Einfluss auf den Rest
    try:
        lp = landschaft.payload()
        if lp:
            _dump(os.path.join(ddir, "landschaft.json"), lp)
    except Exception:
        pass

    # Angriffsplaner: Dorf-IDs in eigener Datei (Reihenfolge wie villages.json) und Weltwerte, ohne Einfluss auf den Rest
    angriff_info = {"ok": False}
    try:
        if villages.get("count"):
            _dump(os.path.join(ddir, "dorf_ids.json"), angriff.dorf_ids(vrows, payload["rows"], payload.get("data_time_utc")))
        wc = store.load_json(store.dpath("world_config.json"), {}) or {}
        ap = angriff.payload(wc.get("settings"))
        if ap:
            _dump(os.path.join(ddir, "angriff.json"), ap)
        angriff_info = {"ok": bool(ap), "ids": villages.get("count", 0)}
    except Exception as e:
        angriff_info = {"ok": False, "error": repr(e)}

    # Kämpfe der letzten 24 h je Intervall zwischen zwei Ständen (collector/kampf.py), ohne Einfluss auf den Rest
    kampf_info = {"kaempfe": 0}
    try:
        if vrows and versions:
            kampf_info = kampf_bauen(versions, players_path, vrows, ddir)
    except Exception as e:
        kampf_info = {"kaempfe": 0, "error": repr(e)}

    # Moralrechner: Welteinstellung und geschätzte Spieldauer, ebenfalls ohne Einfluss auf den Rest
    moral_info = {"estimated": 0}
    try:
        if vrows:
            state = store.load_state()
            wc = store.load_json(store.dpath("world_config.json"), {}) or {}
            dates = [r.get("date") for name in ("tribe_latest.csv", "top_latest.csv", "deep_latest.csv")
                     for r in store.read_csv(store.dpath("inaday", name))]
            mp = moral.payload(vrows, [r[0] for r in rows], moral.read_conquers(store.dpath("conquers")), dates,
                               state.get("history_since_utc"), newest if vsource == "cache" else None,
                               wc.get("settings"), state.get("world_config_checked_utc"))
            _dump(os.path.join(ddir, "moral.json"), mp)
            moral_info = {"estimated": mp["estimated"], "moral": mp["moral"]}
    except Exception as e:
        moral_info = {"estimated": 0, "error": repr(e)}

    # Laufzeiten auf der Karte: Einheitendaten plus Weltgeschwindigkeit
    unit_info = {"units": 0}
    try:
        ui = store.load_json(store.dpath("unit_info.json"), {}) or {}
        wc = store.load_json(store.dpath("world_config.json"), {}) or {}
        if ui.get("settings"):
            up = units.payload(ui["settings"], wc.get("settings"))
            _dump(os.path.join(ddir, "units.json"), up)
            unit_info = {"units": len(up["units"])}
    except Exception as e:
        unit_info = {"units": 0, "error": repr(e)}

    # Prägerechner: Münzkosten, Weltgeschwindigkeit und Bauwerte, gerechnet wird im Browser
    praegen_info = {"ok": False}
    try:
        wc = store.load_json(store.dpath("world_config.json"), {}) or {}
        bi = store.load_json(store.dpath("building_info.json"), {}) or {}
        pp = praegen.payload(wc.get("settings"), bi.get("settings"))
        if pp:
            _dump(os.path.join(ddir, "praegen.json"), pp)
            praegen_info = {"ok": True}
    except Exception as e:
        praegen_info = {"ok": False, "error": repr(e)}

    allies = store.read_csv(store.dpath("latest", "allies.csv"))
    ally_fields = ["id", "name", "tag", "members", "villages", "points", "all_points", "rank"]
    # Erfahrungs-Verteilung der Mitglieder je Stamm (E12: wie viele erfahrene Spieler sitzen hier)
    ally_of = {int(r["id"]): int(r["ally"]) for r in current}
    tiers_by_ally = {}
    for pid, tier in tier_of.items():
        aid = ally_of.get(pid, 0)
        if aid:
            tiers_by_ally.setdefault(aid, []).append(tier)
    _dump(os.path.join(ddir, "allies.json"), {
        "fields": ally_fields + STUFE_FIELDS,
        "rows": [[int(a["id"]), a["name"], a["tag"]] + [int(a[f]) for f in ally_fields[3:]]
                 + erfahrung.tribe_histogram(tiers_by_ally.get(int(a["id"]), [])) for a in allies],
    })

    # Zeitverlauf der stärksten Stämme, damit die Seite Linien zeigen kann statt nur Momentaufnahmen
    series = {"times": [], "tribes": []}
    try:
        top_ids = [int(a["id"]) for a in sorted(allies, key=lambda a: -int(a["points"]))[:60]]
        names = {int(a["id"]): (a["tag"] or a["name"]) for a in allies}
        series = tribe_series(versions, players_path, names, top_ids)
    except Exception as e:
        series = {"times": [], "tribes": [], "error": repr(e)}
    _dump(os.path.join(ddir, "series.json"), series)

    # Erfahrungs-Score: Stufennamen und Auszeichnungstypen an einer Stelle, damit die Karte sie nicht
    # doppelt pflegen muss (E12 bis E14, Dennis 11.10.2026)
    _dump(os.path.join(ddir, "erfahrung.json"), {
        "stufen": erfahrung.STUFEN,
        "titel_namen": erfahrung.AUSZEICHNUNG_NAME,
        "titel_gewertet": erfahrung.TITEL_GEWERTET,
    })

    records = store.read_csv(store.dpath("inaday", "tribe_latest.csv"))
    events = store.read_csv(store.dpath("inaday", "events.csv"))
    top = store.read_csv(store.dpath("inaday", "top_latest.csv"))
    deep = store.read_csv(store.dpath("inaday", "deep_latest.csv"))
    rec_rows = [[int(r["player_id"]), r["type"], int(r["rank"]), int(r["value"]), r["date"]] for r in records]
    top_rows = [[int(r["player_id"]), r["type"], int(r["rank"]), int(r["value"]), r["date"]] for r in top]
    # Die Karte braucht beides in einem Zugriff: Mitglieder der erfassten Stämme und die Weltspitze.
    seen = {(r[0], r[1]) for r in rec_rows}
    _dump(os.path.join(ddir, "tribe.json"), {
        "tribe_ids": config.TRIBE_IDS,
        "records": rec_rows,
        "top": top_rows,
        "inaday_all": rec_rows + [r for r in top_rows if (r[0], r[1]) not in seen],
        "events": events[-200:],
    })

    # Die vollständigen Ranglisten sind zu groß für tribe.json und werden erst geladen,
    # wenn jemand eine Ranglisten-Ansicht öffnet.
    deep_rows = [[int(r["player_id"]), r["type"], int(r["rank"]), int(r["value"]), r["date"]] for r in deep]
    if deep_rows:
        types = sorted({r[1] for r in deep_rows})
        _dump(os.path.join(ddir, "inaday.json"), {
            "types": types, "rows": deep_rows,
            "counts": {t: sum(1 for r in deep_rows if r[1] == t) for t in types},
        })

    status = store.load_json(store.dpath("status.json"), {}) or {}
    runs = store.read_csv(store.dpath("runs.csv"))
    _dump(os.path.join(ddir, "meta.json"), {
        "built_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "status": status,
        "runs": runs[-48:],
        "world": config.WORLD,
    })
    return {"players": len(rows), "refs": sorted(refs), "allies": len(allies),
            "records": len(records), "top": len(top_rows), "deep": len(deep_rows), "villages": villages, "moral": moral_info, "units": unit_info,
            "praegen": praegen_info, "angriff": angriff_info, "kampf": kampf_info}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="_site")
    args = ap.parse_args(argv)
    print(json.dumps(build(args.out), ensure_ascii=False))


if __name__ == "__main__":
    main()
