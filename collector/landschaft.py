"""Landschaft der Karte (Wälder, Seen, Hügel) für Stämmeguessr (Dennis 20.12.2026 04:45, Antwort 1a).

Das Spiel liegt seit 20.12.2026 im eigenen Repo brisk-one/Staemmeguessr und liest die veröffentlichten Dateien dieses
Repos (villages, players, allies, units, landschaft). Ihr Format darf sich deshalb nicht ändern, ohne das Spiel anzupassen.

Quelle ist die Gastansicht der Karte: `guest.php?screen=map&x=..&y=..` liefert im Seitentext `TWMap.sectorPrefech`
mit dem Abschnitt von 20 x 20 Feldern um die Koordinate und darin `tiles[x][y]` als Kennung des Untergrunds
(0 bis 3 Gras, 28 bis 31 Hügel, 32 bis 47 Wald, 48 See; belegt durch den Probeabruf vom 20.12.2026 04:34, Abgleich mit
einem Bildschirmfoto in 62 von 62 Feldern).

Die Landschaft ändert sich nicht, sie wird deshalb genau einmal geholt, verteilt über etwa einen Tag: je Sammellauf
höchstens JE_LAUF Abschnitte mit der üblichen Pause, die dichtest besiedelten zuerst. Der Fortschritt steht in
data/landschaft.json. Sind alle nötigen Abschnitte da, ruft der Baustein nichts mehr ab. Ein Fehler beendet den
Baustein für diesen Lauf und stört den übrigen Sammellauf nicht.
"""
import json
import os
import time

from . import config, net, store

ABSCHNITT = 20
JE_LAUF = int(os.environ.get("K259_LANDSCHAFT_JE_LAUF", "25"))
RAND = 15                       # so weit lässt sich der Ausschnitt im Spiel verschieben
VERSATZ = 40                    # Kennung n wird als Zeichen chr(40 + n) gespeichert: ohne Anführungszeichen und Rückstrich
HOECHSTE_KENNUNG = 80
MARKE = "TWMap.sectorPrefech = "


def datei():
    return store.dpath("landschaft.json")


def schluessel(sx, sy):
    return f"{sx}_{sy}"


def parse(html):
    """Abschnitte aus dem Seitentext der Gastansicht: Liste von (x, y, tiles). ValueError, wenn sie fehlen."""
    i = html.find(MARKE)
    if i < 0:
        raise ValueError("Gastansicht ohne Kartenabschnitt")
    sektoren, _ = json.JSONDecoder().raw_decode(html[i + len(MARKE):])
    out = []
    for s in sektoren:
        t = s.get("tiles")
        if not (isinstance(t, list) and len(t) == ABSCHNITT and all(isinstance(r, list) and len(r) == ABSCHNITT for r in t)):
            raise ValueError("Kartenabschnitt in unerwarteter Form")
        if int(s["x"]) % ABSCHNITT or int(s["y"]) % ABSCHNITT:
            raise ValueError("Kartenabschnitt an unerwarteter Stelle")
        out.append((int(s["x"]), int(s["y"]), t))
    if not out:
        raise ValueError("Gastansicht ohne Kartenabschnitt")
    return out


def kodieren(tiles):
    """400 Zeichen, zeilenweise: Zeichen an Stelle y * 20 + x steht für tiles[x][y]."""
    z = []
    for y in range(ABSCHNITT):
        for x in range(ABSCHNITT):
            n = tiles[x][y]
            z.append(chr(VERSATZ + (n if isinstance(n, int) and 0 <= n <= HOECHSTE_KENNUNG else 0)))
    return "".join(z)


def klasse(zeichen):
    """0 Gras oder unbekannt, 1 Wald, 2 See, 3 Hügel."""
    n = ord(zeichen) - VERSATZ
    return 1 if 32 <= n <= 47 else 2 if n == 48 else 3 if 28 <= n <= 31 else 0


def noetig(vrows):
    """Abschnitte, in denen Dörfer liegen, samt Rand, die dichtest besiedelten zuerst. vrows nach world.VILLAGE_HEADER."""
    zahl = {}
    for r in vrows or []:
        x, y = int(r[2]), int(r[3])
        for dx in (-RAND, 0, RAND):
            for dy in (-RAND, 0, RAND):
                k = ((x + dx) // ABSCHNITT, (y + dy) // ABSCHNITT)
                if 0 <= k[0] < 1000 // ABSCHNITT and 0 <= k[1] < 1000 // ABSCHNITT:
                    zahl[k] = zahl.get(k, 0) + (1 if dx == 0 and dy == 0 else 0)
    return sorted(zahl, key=lambda k: (-zahl[k], k))


def update(vrows, je_lauf=None, fetch=None, pause=None):
    """Holt die nächsten fehlenden Abschnitte. Liefert Zahlen für status.json."""
    je_lauf = JE_LAUF if je_lauf is None else je_lauf
    fetch = fetch or net.fetch
    pause = config.GUEST_DELAY_S if pause is None else pause
    stand = store.load_json(datei(), {}) or {}
    ab = stand.setdefault("abschnitte", {})
    liste = noetig(vrows)
    offen = [k for k in liste if schluessel(*k) not in ab]
    info = {"noetig": len(liste), "vorhanden": len(liste) - len(offen), "neu": 0, "abrufe": 0, "fehler": None}
    if not liste or not offen or je_lauf <= 0:
        return info
    for n, (sx, sy) in enumerate(offen[:je_lauf]):
        if schluessel(sx, sy) in ab:                      # kam schon mit einem früheren Abruf dieses Laufs
            continue
        if info["abrufe"]:
            time.sleep(pause)
        url = f"{config.BASE_URL}/guest.php?screen=map&x={sx * ABSCHNITT + ABSCHNITT // 2}&y={sy * ABSCHNITT + ABSCHNITT // 2}"
        info["abrufe"] += 1
        try:
            status, body, _ = fetch(url, kind="guest", retries=1)
            if status != 200:
                raise ValueError(f"HTTP {status}")
            sektoren = parse(net.maybe_gunzip(body).decode("utf-8", errors="replace"))
            if not any((x // ABSCHNITT, y // ABSCHNITT) == (sx, sy) for x, y, _ in sektoren):
                raise ValueError("Antwort enthält den angefragten Abschnitt nicht")
        except Exception as e:                           # für diesen Lauf Schluss, der nächste versucht es wieder
            info["fehler"] = f"{sx * ABSCHNITT}|{sy * ABSCHNITT}: {e}"
            break
        for x, y, tiles in sektoren:
            k = schluessel(x // ABSCHNITT, y // ABSCHNITT)
            if k not in ab:
                ab[k] = kodieren(tiles)
                info["neu"] += 1
    if info["neu"]:
        stand["quelle"] = "Gastansicht der Karte, je Abschnitt 20 x 20 Felder, Zeichen chr(40 + Kennung), Stelle y * 20 + x"
        store.save_json(datei(), stand)
    info["vorhanden"] = sum(1 for k in liste if schluessel(*k) in ab)
    return info


def payload():
    """Für die Seite: je Abschnitt 400 Ziffern (0 Gras, 1 Wald, 2 See, 3 Hügel). None, solange nichts geholt ist."""
    ab = (store.load_json(datei(), {}) or {}).get("abschnitte") or {}
    if not ab:
        return None
    return {"n": ABSCHNITT, "abschnitte": {k: "".join(str(klasse(c)) for c in v) for k, v in sorted(ab.items()) if len(v) == ABSCHNITT * ABSCHNITT}}
