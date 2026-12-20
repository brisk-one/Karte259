"""Tests für die Landschaft der Karte (Kunstdaten, kein Netz)."""
import json
import os
import tempfile
import unittest

from collector import config, landschaft


def seite(x, y, besonders):
    tiles = [[0] * 20 for _ in range(20)]
    for (tx, ty), n in besonders.items():
        tiles[tx][ty] = n
    return ('<script>TWMap.images = ["gras1.png"];\n\tTWMap.sectorPrefech = '
            + json.dumps([{"x": x, "y": y, "tiles": tiles, "data": {"x": x, "y": y, "villages": {}}}])
            + ";\n\tTWMap.init();</script>").encode()


class Landschaft(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.alt = config.DATA_DIR
        config.DATA_DIR = self.tmp.name

    def tearDown(self):
        config.DATA_DIR = self.alt
        self.tmp.cleanup()

    def test_parse_und_kodieren(self):
        s = landschaft.parse(seite(560, 460, {(3, 1): 32, (0, 19): 48, (19, 0): 28}).decode())
        self.assertEqual((s[0][0], s[0][1]), (560, 460))
        k = landschaft.kodieren(s[0][2])
        self.assertEqual(len(k), 400)
        self.assertEqual(landschaft.klasse(k[1 * 20 + 3]), 1)          # Wald bei x 3, y 1
        self.assertEqual(landschaft.klasse(k[19 * 20 + 0]), 2)         # See bei x 0, y 19
        self.assertEqual(landschaft.klasse(k[0 * 20 + 19]), 3)         # Hügel bei x 19, y 0
        self.assertEqual(landschaft.klasse(k[0]), 0)
        self.assertNotIn('"', k)
        self.assertNotIn("\\", k)
        with self.assertRaises(ValueError):
            landschaft.parse("<html>Gesperrt</html>")

    def test_noetig_dichteste_zuerst(self):
        v = [[1, "a", 505, 505, 1, 100, 0], [2, "b", 506, 507, 1, 100, 0], [3, "c", 700, 300, 2, 100, 0]]
        n = landschaft.noetig(v)
        self.assertEqual(n[0], (25, 25))
        self.assertEqual(n[1], (35, 15))
        self.assertIn((24, 25), n)                                      # Rand: 505 - 15 liegt im Nachbarabschnitt
        self.assertEqual(landschaft.noetig([]), [])

    def test_update_holt_in_portionen_und_hoert_auf(self):
        v = [[1, "a", 505, 505, 1, 100, 0], [2, "b", 706, 307, 1, 100, 0]]
        rufe = []

        def fetch(url, kind="world", retries=3):
            rufe.append(url)
            x = int(url.split("x=")[1].split("&")[0]) // 20 * 20
            y = int(url.split("y=")[1]) // 20 * 20
            return 200, seite(x, y, {(1, 2): 40}), {}

        gesamt = len(landschaft.noetig(v))
        a = landschaft.update(v, je_lauf=3, fetch=fetch, pause=0)
        self.assertEqual((a["neu"], a["abrufe"], a["vorhanden"], a["noetig"]), (3, 3, 3, gesamt))
        self.assertIn("guest.php?screen=map&x=510&y=510", rufe[0])
        b = landschaft.update(v, je_lauf=100, fetch=fetch, pause=0)
        self.assertEqual(b["vorhanden"], gesamt)
        self.assertEqual(len(rufe), gesamt)
        c = landschaft.update(v, je_lauf=100, fetch=fetch, pause=0)      # fertig: kein Abruf mehr
        self.assertEqual((c["abrufe"], c["neu"]), (0, 0))
        self.assertEqual(len(rufe), gesamt)
        p = landschaft.payload()
        self.assertEqual(p["n"], 20)
        self.assertEqual(p["abschnitte"]["25_25"][2 * 20 + 1], "1")
        self.assertEqual(set(p["abschnitte"]["25_25"]), {"0", "1"})

    def test_update_bricht_bei_fehler_ab(self):
        v = [[1, "a", 505, 505, 1, 100, 0]]
        rufe = []

        def fetch(url, kind="world", retries=3):
            rufe.append(url)
            if len(rufe) == 2:
                return 200, b"<html>Bitte warten</html>", {}
            return 200, seite(500, 500, {}), {}

        a = landschaft.update(v, je_lauf=5, fetch=fetch, pause=0)
        self.assertEqual((a["neu"], a["abrufe"]), (1, 2))
        self.assertIn("ohne Kartenabschnitt", a["fehler"])
        self.assertTrue(os.path.exists(landschaft.datei()))
        self.assertIsNone(landschaft.update([], fetch=fetch, pause=0)["fehler"])


if __name__ == "__main__":
    unittest.main()
