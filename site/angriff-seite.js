/* Angriffsplaner, Seitenskript. Seit 10.11.2026 (Dennis) lesbar im Repo; angriff.html lädt es erst nach dem
   Freischalten im Browser (einfacher Passwortschutz, kein Schutz gegen Leser des Repos). */
buildAppbar("angriff", "Angriffsplaner");
const K = window.Angriff;
const SPEICHER = "k259-angriff", AUSWAHL = "k259-angriff-auswahl", VORHER = "k259-angriff-vorher";

/* ---------- Info-Texte (Spezifikation 5.1a) ---------- */
const INFO = {
  ags_per_target: "Jedes AG senkt die Zustimmung um 20 bis 35. Mit 4 AGs klappt die Eroberung aus 100 Zustimmung in 86,7 % der Fälle, mit 5 immer.",
  train_form: "Ganzer Train: alle AGs eines Ziels aus einem Dorf, im Spiel hintereinander gereiht, das Spiel schickt sie im Abstand von 200 ms. Ein Abschickvorgang, aber der Verteidiger kann Deff in die 200-ms-Lücken timen (tabben). Ganze Trains, Rest aus mehreren Dörfern (03.12.2026): erst ganze Trains aus einem Dorf, dann werden die übrigen AGs (Dörfer mit weniger als einem ganzen Train und Reste wie bei 13 AGs der 13.) zu Trains aus mehreren Dörfern, auch 3 + 1, mit gemeinsamer Ankunft wie bei „einzeln“. So bleibt kein AG liegen, nur weil sein Dorf keinen ganzen Train hat. 2er-Trains: höchstens 2 AGs je Dorf und Ziel. Einzeln: jedes AG aus einem anderen Dorf. Je kleiner der Train, desto schwerer zu tabben, aber desto mehr Abschickvorgänge und genaueres Timen.",
  split_full: "Schickt ein Off-Dorf einen Train, läuft seine Off im Train mit. Aus: komplett mit dem ersten AG. An: gleichmäßig auf alle AGs verteilt, damit jedes AG genug Truppen gegen getabbte Deff hat. Sinnvoll, wenn das Dorf genau einen Train an AGs hat.",
  split_two: "Die Off des Dorfs geht Hälfte und Hälfte mit beiden AGs. So ist der 2er-Train kaum zu tabben.",
  send_gap_target_s: "Richtwert für den Abstand zwischen zwei Abschickvorgängen innerhalb einer Sitzung. Der Planer bündelt die Befehle in möglichst wenige, kurze Sitzungen und hält dabei möglichst diesen Abstand, damit nicht alle 3 Sekunden ein Befehl raus muss. Der Mindestabstand bleibt die harte Grenze.",
  clean_eigene: "Wer die Clean-Offs auf ein AG-Ziel schickt. Vor kurzen Sitzungen (Standard): möglichst der Spieler, der dort auch die AGs schickt, selbst wenn er dafür eine Abschicksitzung mehr hat. Nach kurzen Sitzungen: lieber ein anderer Spieler, wenn das eine Sitzung spart. Die Laufzeit zählt bei beiden mit (siehe „Clean-Offs zuerst aus“): bei kurzer Laufzeit zuerst wird der Spieler des Trains nur bis etwa 40 Minuten längerer Laufzeit bevorzugt, eine gesparte Sitzung zählt höchstens wie 30 Minuten; bei langer Laufzeit zuerst (Standard seit 05.12.2026) bekommt die Off eines anderen Spielers keinen Vorsprung dafür, dass sie weiter weg steht als die Offs des Spielers mit dem Train. „Off vor AG“ und die Abschickzeiträume gehen in beiden Fällen vor. Stärker je Spieler: „eigene AG-Ziele stark“ bei den Angreifern. Sehr hoch: wie das Häkchen „eigene AG-Ziele stark“ für alle Spieler. Jeder bekommt auf seine AG-Ziele seine eigenen Clean-Offs und schickt seine Offs auf seine Ziele, auch wenn er dafür außerhalb seines Abschickzeitraums oder über dem Laufzeit-Richtwert losschicken muss; fremde Offs nur, wenn er selbst keine passende hat. „Off vor AG“ und das Adeln selbst gehen weiter vor. Freie Offs verteilen sich weiter nach „wenigste Offs zuerst“ (unter den passenden für ein Ziel wird der eigene Spieler bevorzugt); erst das Häkchen je Spieler schickt seine freien Offs zuerst auf seine eigenen Ziele.",
  clean_lauf: "Welche Offs der Planer zuerst als Clean-Offs auf die AG-Ziele nimmt (Dennis 05.12.2026). Lange Laufzeit (Standard): die weit entfernten Offs, die meist zusammen in einer Sitzung losgehen; die nahen bleiben frei und flexibel für die Front. Offs eines Spielers mit fast gleicher Laufzeit, etwa aus Nachbardörfern, kommen bevorzugt aufs selbe Ziel und gehen zusammen los (die Staffel gleicht bis zu ihrem Ende aus, dazwischen bleibt der Mindestabstand). Kurze Laufzeit: wie bis 05.12.2026, die nahen Offs zuerst. Abschickzeiträume und „Off vor AG“ gehen in beiden Fällen vor; der Laufzeit-Richtwert begrenzt nach oben. Bei der Rangfolge „kurze Laufzeiten vor Bündeln (bis 03.12.)“ gilt immer kurze Laufzeit.",
  uebrige_auf_ag: "Offs, die am Ende des Plans frei bleiben (freie Offs), gehen als zusätzliche Clean-Offs auf die AG-Ziele, zuerst auf die Ziele mit den wenigsten Offs (Clean-Offs und Off im Train), dann reihum; im Abschickplan als „zusätzliche Off“ markiert, wie viele es je Ziel sind, steht bei den AG-Zielen. Sie kommen vor den AGs an; losgehen sollen sie möglichst vor dem ersten AG, notfalls danach, denn die nötigen Clean-Offs gehen ohnehin vorher los. Wenigste Offs zuerst gilt vor „Clean-Offs vom Spieler des Trains“; unter den passenden Offs für ein Ziel wird der Spieler des Trains bevorzugt. „Notfalls mit eigener Sitzung“ (Standard): nur in den Abschickzeiträumen des Spielers und innerhalb des Laufzeit-Richtwerts, eine zusätzliche Off darf für ihren Spieler eine weitere Abschicksitzung bedeuten. „Nur in bestehende Sitzungen“: dazu nur, wenn der Spieler auf dasselbe Ziel ohnehin innerhalb von 15 Minuten etwas abschickt. „Alle, auch außerhalb“: auch außerhalb der Zeiträume und über dem Laufzeit-Richtwert, dann verteilen sie sich gleichmäßig; das stellt auch der Knopf „Freie Offs trotzdem verteilen“ in der Bilanz ein. Was frei bleibt, steht in der Bilanz mit Grund (Laufzeit-Richtwert, Zeitraum, zeitlich gar nicht). Mit „Übrige Offs auf Nicht-AG-Dörfer“ gehen sie zuerst dorthin.",
  zeitraeume: "Richtwert (Standard): Offs und AGs gehen bevorzugt in deinen Abschickzeiträumen los. Geht ein Ziel nur mit Befehlen außerhalb, etwa ein Adelsgeschlecht, das sonst nicht ankäme, schlägt der Planer sie trotzdem vor und markiert sie im Abschickplan mit „außerhalb“. Fest: nur innerhalb der Zeiträume, ein Ziel fällt dann lieber weg.",
  max_lauf_off_h: "Richtwert für die Laufzeit von Clean-Offs und übrigen Offs. Darüber nur, wenn sonst ein Ziel weniger geadelt würde oder die Clean-Offs unter den Richtwert fielen; solche Befehle stehen im Abschickplan mit „lange Laufzeit“. Übrige Offs auf Nicht-AG-Dörfer gehen nie darüber. Eine Off, die im Train mit dem ersten AG läuft, zählt wie der AG-Train. 0: keine Grenze.",
  max_lauf_ag_h: "Grenze für die Laufzeit der AG-Trains, auch für die Off, die im Train mit dem ersten AG läuft (sie hat AG-Tempo). Standard 7 Stunden. Wie streng, steht in „AG-Laufzeit-Grenze“. 0: keine Grenze.",
  ag_kurz: "Die AG-Trains werden gemeinsam auf alle Ziele verteilt, so dass die Laufzeiten zusammen möglichst kurz sind; lange Trains wiegen dabei besonders schwer. Ein Dorf, das als einziges ein Ziel schnell erreicht, bekommt deshalb dieses Ziel, auch wenn ein anderes Ziel noch näher liegt. Kurze AG-Laufzeiten gehen dann vor dem Bündeln der Sitzungen, aber nie vor den Abschickzeiträumen.",
  jeStart: "Dieser Spieler schickt frühestens so viele Stunden nach der ersten Off oder dem ersten AG der übrigen Spieler los; seine Abschickzeiträume gelten erst ab dann. Der Planer rechnet das selbst aus und nennt den Zeitpunkt bei den Hinweisen. Leer oder 0: wie alle.",
  lauf_ag_art: "Fest (Standard): kein AG-Train läuft länger; ein Ziel, das nur mit längeren Trains geht, wird nicht geadelt (Grund steht beim Ziel). Richtwert: länger nur, wenn sonst ein Ziel weniger geadelt würde; solche Befehle sind mit „lange Laufzeit“ markiert.",
  fake_vorlauf_h: "Die ersten Fakes laufen etwa so viele Stunden vor dem ersten Off- oder AG-Abschick des ganzen Plans los. Mit einem zweiten Wert eine Spanne, etwa 3 bis 10 h: dann liegt der Beginn irgendwo dazwischen, wo die meisten Fakes passen; „bis“ leer oder 0 heißt ein fester Wert. Jeder Angreifer bekommt dafür höchstens eine zusätzliche frühe Sitzung (rund eine Stunde, höchstens eine Stunde vom Richtwert entfernt), in die etwa ein Viertel seiner Fakes geht; die übrigen bleiben in seinen Off-Sitzungen. Weil die Fakes trotzdem im Ankunftszeitraum ankommen, gehen früh nur Dörfer, die weit genug weg liegen (je Stunde früher rund zwei Felder mehr). Ohne Offs und AGs im Plan gilt kein Vorlauf. 0: aus.",
  zeit_rangfolge: "Wie der Planer abwägt, wenn nicht alles zugleich geht. Eine Sitzung sind Befehle mit höchstens 15 Minuten Pause dazwischen. Standard (stark bündeln, seit 03.12.2026): so viele Ziele wie möglich, dann Befehle innerhalb der Abschickzeiträume, dann eine Clean-Off vor dem AG abgeschickt (wenn an), dann Laufzeit-Richtwerte und Clean-Offs bis zum Richtwert, dann bündeln: möglichst wenige Sitzungen und die Ankunft je Zielspieler innerhalb der eingestellten Spanne, beides gleich wichtig (eine Stunde zu breite Ankunft wiegt wie eine Sitzung); der Planer legt Ziele an Befehle, die ohnehin losgehen, und tauscht Clean-Offs zwischen Zielen, solange es besser wird; erst danach zählen kurze Laufzeiten, zuletzt Fakes. Die Sitzungen werden weniger, einzelne dafür etwas länger, und das Rechnen dauert ein paar Sekunden länger. Kurze Laufzeiten vor Bündeln: das Verhalten bis 03.12.2026, Offs und AGs möglichst spät abschicken, Sitzungen entscheiden nur bei bis zu etwa einer halben Stunde Laufzeitunterschied, jede Clean-Off vor dem AG und das vor den Abschickzeiträumen, Ankunft je Zielspieler egal. Kurze Sitzungen zuerst: lieber eine Clean-Off weniger oder ein AG vor der Off als eine zweite Weckzeit. Nachtruhe: Offs und AGs nachts außerhalb deiner Zeiträume nur, wenn es nicht anders geht; sonst fällt das Ziel lieber weg.",
  min_send_gap_s: "Kleinster Abstand zwischen zwei Abschickvorgängen eines Spielers, damit keine zwei Befehle fast gleichzeitig abgeschickt werden müssen. Ein gereihter Train aus einem Dorf zählt als ein Vorgang.",
  off_min_pop: "Ab dieser Größe in Bauernhofplätzen zählt ein Dorf als Off. Beispiel 16.250 BH: 5.000 Äxte, 2.500 LKav, 250 Rammen. Gezählt werden Axt, LKav, berittene Bogenschützen, Rammen, Katapulte und, in Off-Dörfern, Schwere Kavallerie.",
  off_min_rams: "Offs mit weniger Rammen werden nicht als Clean-Off verplant.",
  growth: "Wie viele BH und Rammen eine Off je Tag bis zum ersten Abschickzeitraum dazugewinnt. Damit werden knappe Offs vorausgewählt, die bis dahin den Richtwert schaffen. Jede knappe Off lässt sich auch von Hand ein- oder auswählen.",
  ankunft_spanne_h: "Alle AG- und Off-Ziele eines Spielers sollen möglichst innerhalb dieser Spanne ankommen, z. B. bei 2 h alle Angriffe auf einen Spieler zwischen 14 und 16 Uhr, damit er zwischen den Einschlägen nicht umschichten kann. Zählt beim Bündeln gleich viel wie wenige Abschicksitzungen (eine Stunde zu breit wiegt wie eine Sitzung), aber hinter den Abschickzeiträumen: gibst du enge Abschickzeiträume an, gehen die vor. Bei mehreren Ankunftszeiträumen legt der Planer die Ziele eines Spielers möglichst in denselben. 0: Ankunft je Spieler egal. Nicht bei der Rangfolge „kurze Laufzeiten vor Bündeln“.",
  clean_max: "Höchstzahl der Clean-Offs je AG-Ziel, die zusätzlichen freien Offs eingerechnet (Spalte „Clean-Offs“ bei den AG-Zielen; die Off im AG-Train zählt nicht mit). Bei 3 bekommt kein Ziel eine vierte; was dann frei bleibt, steht in der Bilanz als freie Off mit Grund „Höchstzahl“. Nie unter „Clean-Offs je AG-Ziel“. 0: keine Grenze (bis 03.12.2026 immer so). Dieselbe Einstellung steht auch direkt über der Tabelle „AG-Ziele“ im Ergebnis.",
  clean_pflicht: "Mit Häkchen hat jedes geadelte Ziel die volle Zahl Clean-Offs von oben, die Off im AG-Train zählt nicht mit; reichen die Offs dafür nicht, fallen Ziele weg und werden Fakeziele. Ohne Häkchen rechnet der Planer beide Varianten: kostet die volle Zahl kein Ziel, nimmt er sie von selbst, sonst fragt er (weniger Clean-Offs je Ziel, jedes mindestens eine, eine volle Off im AG-Train zählt dann als weitere, oder weniger Ziele).",
  clean_per_target: "So viele Offs schlagen vor dem Train ein und räumen das Ziel. Mindestens 1 ist Pflicht, üblich sind 2, später im Spiel 3. Reichen die Offs nicht, fragt der Planer, ob weniger Clean-Offs je Ziel oder weniger Ziele.",
  rest_offs: "Offs, die keine Clean-Off werden: bleiben frei oder gehen als echte Angriffe auf die Nicht-AG-Dörfer der Zielspieler.",
  gap_off_ag_ms: "Gilt für die Ankunft. Standard 200 ms: Off 08:00:10:000, erstes AG 08:00:10:200. Wer seine Off nicht so genau timen kann, stellt mehr ein.",
  gap_clean_ms: "Ankunft der Clean-Offs untereinander. Sie kommen aus verschiedenen Dörfern und dürfen enger liegen als 200 ms. Gilt für die Offs in der Sekunde des Trains (siehe „Offs vor dem AG staffeln“).",
  off_staffel: "Mehrere Clean-Offs, die auf die Sekunde genau vor einem AG einschlagen, sind zu auffällig (Dennis 13.11.2026). Deshalb landet nur eine Clean-Off in der Sekunde des AG-Trains, die anderen bis zu so viele Minuten vorher. Welche Off in der Train-Sekunde landet und wie weit die anderen vorher, wählt der Planer so, dass jeder Spieler seine Clean-Offs für ein Ziel möglichst zur selben Zeit abschickt (04.12.2026; bis dahin landete die mit der kürzesten Laufzeit in der Train-Sekunde und die anderen zufällig davor). Der erste Wert ist nur Orientierung: rückt eine Off damit näher an die anderen, landet sie auch nur 1 Minute vor dem Train, gestaffelte Offs untereinander mindestens 30 Sekunden auseinander. Die Off in der Train-Sekunde geht vor dem ersten AG los, wenn es eine solche gibt, damit sich der Train hinter eine schon laufende Off setzen lässt (05.12.2026). Ein Wallbrecher (mindestens 50 Rammen mehr als eine andere Off) landet vor ihr, sonst spielen die Rammen keine Rolle; geht er als einzige Off vor dem AG los, landet er zuletzt (Dennis 05.12.2026). Alle Ankünfte bleiben im Ankunftszeitraum, ein AG-Train landet also frühestens so viele Minuten nach dessen Beginn; ist der Zeitraum kurz, wird die Spanne enger. Bei einem festen Zeitpunkt landen die Offs davor, nie im Nachtbonus. Passt eine Off so nicht mehr in die Abschickzeiträume ihres Spielers, rückt sie näher an den Train, notfalls in seine Sekunde. 0 bis 0: alle Clean-Offs in einer Sekunde wie bis zum 13.11.2026. „Neu würfeln“ zieht neue Zeiten.",
  gap_ag_ms: "Nur bei 2er-Trains und einzeln. Kleiner als 200 ms ist möglich, weil der Befehlsabstand des Spiels nur für Angriffe aus demselben Dorf gilt.",
  off_first: "Gilt nur für das Abschicken, nicht für die Ankunft (die bleibt beim Abstand letzte Clean-Off zum ersten AG). Mindestens eine Clean-Off des Ziels geht so viele Minuten vor dem ersten AG los; die übrigen dürfen danach losgehen (seit 03.12.2026, vorher jede). Grund: Schickt jemand die Off zu spät oder kommt sie von einem anderen Spieler, kann der AG-Spieler seine AGs noch an die echte Ankunft der Off anpassen. Kostet kaum etwas: Weil AGs langsamer laufen (35 statt 30 Minuten je Feld), muss das Off-Dorf ohnehin mindestens 7/6 so weit vom Ziel entfernt sein wie das AG-Dorf, 2 Minuten Vorlauf verlangen nur 0,07 Felder mehr. 0 heißt: nur die Reihenfolge, ohne Mindestabstand. Vorrang (seit 03.12.2026): hinter den Abschickzeiträumen und hinter „eigene AG-Ziele stark“, vor dem Laufzeit-Richtwert; eine Clean-Off geht also lieber im Zeitraum nach dem AG los als außerhalb davor. Nur die Rangfolge „kurze Laufzeiten vor Bündeln“ behält die Ordnung bis 03.12. (vor Abschickzeitraum, jede Clean-Off). Geht es nicht, nennt das Ergebnis je Ziel, wie viel der AG zu früh losgeht und warum. Zusätzliche Offs (aus den freien) dürfen nach dem AG losgehen.",
  spies_per_off: "So viele Späher laufen mit jeder Off.",
  escort_pop: "Truppen, die ein AG ohne mitlaufende Off begleiten: Äxte zuerst, ohne Äxte Schwertkämpfer, dann Speerträger.",
  fakes_je_tag: "Für Fakepläne über mehrere Tage. An: alle Fakezahlen gelten je Ankunftstag, also „Fakes je Dorf“, die Zahl je Fakeziel in Abschnitt 3, die Zahl für Stammesmitglieder in Abschnitt 6 und „Fakes aus einem eigenen Dorf höchstens“. Jeder Tag mit einem Ankunftszeitraum ist eine Welle: bei 3 Fakes je Dorf und Ankunft an vier Tagen bekommt jedes Ziel an jedem dieser Tage 3 Fakes. Eine Sitzung kann mehrere Wellen bedienen (nahe Dörfer für den nächsten Tag, ferne für den Tag danach). Das Ergebnis zeigt je Tag, wie viele Fakes ankommen und woran es liegt, wenn welche fehlen. Truppen zählen über alle Tage zusammen, weil Fakes meist nicht zurückkommen. Gilt nur in reinen Fakeplänen ohne AG- und Off-Ziele. Aus: die Zahlen gelten für den ganzen Plan, egal an wie vielen Tagen Fakes ankommen.",
  fake_takt_s: "Nur für reine Fakepläne: so viele Sekunden brauchst du im Schnitt, um einen Fake loszuschicken. Danach richtet sich, wie viele Fakes in eine Sitzung passen (höchstens eine Stunde). Bist du schneller, macht das nichts: in einer Sitzung ist die Reihenfolge egal, jeder Fake kommt auch dann im Ankunftszeitraum an, wenn er zu ihrem Beginn losgeht. Bist du langsamer, dauert die Sitzung länger als geplant; bis wann du Zeit hast, steht im Ergebnis je Sitzung. 0: wie „Mindestabstand Abschickvorgänge“.",
  fake_nacht_puffer_min: "Nur für reine Fakepläne: so weit bleiben die Ankünfte vom Beginn und vom Ende des Nachtbonus weg, damit auch ein zu spät abgeschickter Fake nicht hineinrutscht. Wirkt nur, wenn ein Ankunftszeitraum näher als so viele Minuten an den Nachtbonus reicht, und kürzt ihn an jeder Seite um höchstens ein Viertel. Endet der Zeitraum ohnehin früher (z. B. 21:00), bleibt er, wie er ist. Sperren wie die Angriffssperre an Silvester kennt der Planer nicht, dafür den Ankunftszeitraum entsprechend später beginnen lassen.",
  fakes_per_village: "Richtwert für die Zahl der Fakes je Zieldorf oder je Herkunftsdorf, je nach Auswahl darüber. Ein Ziel bekommt nie zwei Fakes aus demselben Dorf.",
  extra_n: "Wie viele Fakes jedes Dorf eines gewählten Stammesmitglieds bekommt. Diese Ziele sind nachrangig: zuerst bekommen Pflichtziele und weitere Fakeziele ihre Zahl („Fakes je Dorf“ in der Konfig), danach die Stammesmitglieder mit dieser Zahl, soweit Truppen und Abschicksitzungen reichen. Fehlende Fakes hier lösen keinen Hinweis aus.",
  fake_ank_wie_echt: "An: Fakes kommen dort an, wo die Offs und AGs ankommen, damit sie wie echte Angriffe aussehen. Fakes auf die Dörfer eines Zielspielers landen in der Spanne seiner Offs und AGs, mindestens so breit wie „Ankunft je Zielspieler möglichst innerhalb“, mit einer halben Stunde Rand davor und danach; Fakes auf Spieler ohne Offs und AGs (Stamm, reine Fakeziele) in der Spanne aller Offs und AGs. Dafür schickt der Planer Fakes aus Dörfern, deren Laufzeit passt; Dörfer nah am Ziel faken dann eher in einer eigenen Sitzung oder gar nicht. Aus: Fakes kommen irgendwann im Ankunftszeitraum mit Häkchen „Fakes“ an (bis 04.12.2026).",
  fake_min_punkte: "Dörfer unter dieser Punktzahl bekommen keine Fakes, z. B. 1.000: ein Dorf mit 500 Punkten adelt keiner, ein Fake dort täuscht niemanden. Gilt für alle Fakeziele: aus Abschnitt 3 (auch „alle Dörfer als Fakeziele“), die Pflichtziele, die weiteren Fakeziele aus dem Textfeld und die Dörfer der Stammesmitglieder. AG- und Off-Ziele bekommen ihre Fakes weiter. Die Listen zeigen, welche Dörfer darunter liegen. 0: alle Dörfer.",
  fakes_max_je_dorf: "Obergrenze für alle Fakes aus einem eigenen Dorf, auf alle Ziele zusammen. Gilt auch, wenn Fakes je Herkunftsdorf zählen.",
  fake_verteilung: "Reihum: zuerst bekommt jedes Pflicht- und weitere Fakeziel einen Fake, dann jedes gewählte Dorf der Stammesmitglieder, danach werden die Pflichtziele bis zur vollen Zahl aufgefüllt und zuletzt die Mitglieder bis zu ihrer Zahl. Hauptziele zuerst voll: die Pflichtziele bekommen erst ihre volle Zahl, die Mitglieder nur, was übrig bleibt. Wann Fakes losgehen: in den Sitzungen der Offs und AGs ihres Spielers (10 Minuten Rand); reichen die nicht (z. B. viele Dörfer, wenige Offs), bekommt ein Spieler bis zu zwei zusätzliche reine Fake-Sitzungen von je etwa einer Stunde in seinen Abschickzeiträumen, aber nur, wenn in eine mindestens 10 Fakes fallen (Dennis 13.11.2026). Im Ergebnis stehen sie bei den Sitzungen mit „nur Fakes“.",
  ohne_fakes: "An: der Plan enthält keine Fakes, auch nicht auf Fakeziele oder AG-Ziele ohne Train. Fakeziele in Abschnitt 3 und die übrigen Fake-Einstellungen bleiben gespeichert und gelten wieder, sobald das Häkchen aus ist.",
  fake_modus: "Zieldorf: jedes Fakeziel bekommt die Zahl darunter (wie bisher). Herkunftsdorf: jedes Dorf der Angreifer schickt die Zahl darunter, verteilt auf die Fakeziele, wenig befakte und nahe zuerst; gedacht für reine Fake-Pläne. Einstellungen je Spieler gehen vor.",
  fake_extra_pop: "Ein Fake braucht mindestens 1 % der Dorfpunkte des abschickenden Dorfs in Bauernhofplätzen. Der Zuschlag fängt Punkte ab, die bis zum Abschicken dazukommen. Fakes laufen mit Katapult- oder Rammentempo und bestehen aus Katapulten und Spähern, jeder mit mindestens einem Späher (Dörfer ohne freien Späher schicken keine Fakes). Eine Ramme nur, wenn im Dorf kein Katapult frei ist; mehr Rammen nur, wenn Katapulte und Späher nicht reichen, höchstens so viele wie beim Spieler eingestellt (Standard 1).",
  extra_fakes: "Dörfer starker Stammesmitglieder der Zielspieler, gegen die der Angreifer mindestens die Moral-Schwelle hätte. Schwache Spieler sind schlechte Fakeziele: hohe Moral, kaum Truppen zum Unterstützen.",
  zart: "AG-Ziele bekommen AGs, Clean-Offs und Fakes. Off-Ziele bekommen nur Offs, so viele wie in ihrer Zeile steht (Standard 1), mehrere gestaffelt wie die Clean-Offs vor einem AG (zufällig in der Staffelspanne, die letzte mit der kürzesten Laufzeit), selbst keine Fakes; sie sind für reine Off-Pläne gedacht, mit AG-Zielen bekommen erst die AG-Ziele ihre Clean-Offs. Fakeziele bekommen nur Fakes, gleichrangig mit den Pflichtzielen; ein reiner Fake-Plan braucht nur Fakeziele. Bei allen drei zählen die Besitzer als Zielspieler: ihre übrigen Dörfer werden Pflicht-Fakeziele, ihre Stammesmitglieder stehen in Abschnitt 6 zur Wahl. Ein Dorf steht nur in einer der Listen.",
  offZielN: "Offs auf dieses Off-Ziel (1 bis 20). Mehrere landen gestaffelt: die mit der kürzesten Laufzeit zuletzt, die anderen zufällig in der Staffelspanne aus Abschnitt 1 davor, mindestens 30 s auseinander, alle im Ankunftszeitraum. „Angreifer“: nur Offs dieses Spielers, „automatisch“: der Planer wählt die nächsten freien Offs.",
  zmodus: "Automatisch: so viele Ziele wie möglich adeln (AGs plus mindestens eine Clean-Off), dann Clean-Offs bis zum Richtwert, dann Off vor AG möglichst oft, dann kürzeste Laufzeiten; gleichwertige Lösungen per Zufall. Je Angreifer: jedes Ziel bekommt in der Tabelle einen Angreifer, der es adelt; Clean-Offs dürfen von allen kommen.",
  ankunft: "Ein Zeitpunkt (alle Ziele zur selben Zeit, die erste Clean-Off genau darauf) oder ein Zeitraum, über den sich die Angriffe verteilen. Für einen Zeitpunkt nur den Start ausfüllen. Ganz leer: ab jetzt, offen für die nächsten 48 Stunden, der Planer wählt je Ziel den Tagesteil. Ende ohne Tag: gleicher Tag wie der Start, liegt die Uhrzeit davor, der nächste Tag. Tag und Uhrzeit lassen sich eintippen oder über die Knöpfe neben den Feldern wählen. Für Offs und AGs ist höchstens 1 Stunde zu empfehlen, 1,5 Stunden sind ein Orientierungswert; für Fakes dürfen Zeiträume länger sein, auch über die Nacht (geplant wird nur der Tagesteil). Ankünfte im Nachtbonus werden gemeldet. Nach der Berechnung sucht der Planer gleich lange Zeiträume bis 12 Stunden davor und danach, die besser zu den Abschickzeiträumen passen, nie im Nachtbonus. Angriffe kommen nie im Nachtbonus an: ein Ende um 23:00:00 heißt höchstens 22:59:59, ein Zeitraum, der in die Nacht ragt, wird gekürzt, einer ganz in der Nacht wird abgelehnt. Weitere Zeiträume per Knopf. Je Zeitraum zwei Häkchen: „Offs und AGs“ (ohne AG-Ziele gilt es für die Offs allein) und „Fakes“. Neue Zeiträume haben nur „Fakes“. Fakes verteilt der Planer auf alle Zeiträume mit „Fakes“, je Spieler in den, der zu seinen Abschickzeiten passt. Haben mehrere Zeiträume „Offs und AGs“, wählt der Rechner je Ziel den Zeitraum, in dem es am besten geht (mehr Ziele geadelt, weniger außerhalb der Abschickzeiten, weniger Sitzungen); Clean-Offs kommen immer mit ihrem AG an. Das dauert länger. Ohne Zeitraum mit „Fakes“ enthält der Plan keine Fakes. Häkchen „jeden Tag“: nur die Uhrzeit zählt, Fakes dürfen an jedem Tag in dieser Zeit ankommen, ab heute bis zum Ende der Abschickzeiträume plus der längsten Fake-Laufzeit (höchstens 21 Tage). Gilt nur für Fakes. Für einen reinen Fake-Plan keine AG-Ziele eintragen, nur Fakeziele. Andere Ankunftszeiten schlägt der Planer nur bei einem Zeitraum mit AG-Zielen vor.",
  fen_je: "An: jeder Angreifer kann eigene Abschickzeiträume bekommen, ohne eigene gelten die gemeinsamen. Das gilt je Häkchen: hat ein Angreifer eigene Zeiträume nur für Fakes, gelten für seine Offs und AGs die gemeinsamen. Aus: für alle gelten die gemeinsamen Zeiträume; eigene bleiben gespeichert und gelten wieder, sobald der Schalter an ist. „Zurücksetzen“ löscht die eigenen Zeiträume eines Angreifers.",
  fenster: "Wann abgeschickt werden kann, auf die Minute. Ohne Ende: ab dem Start ohne Grenze; ganz leer: ab jetzt ohne Grenze. Ein Zeitraum über Mitternacht ist erlaubt (Start 22:00, Ende 01:00, Tag beim Ende leer). Weitere Zeiträume kommen über den Knopf dazu. Jeder Angreifer kann unter „Je Angreifer“ eigene Zeiträume bekommen; sie ersetzen für ihn die gemeinsamen. Die Zeiträume sind ein Wunsch: geht ein Ziel nur mit Abschicken außerhalb, plant der Planer es trotzdem, markiert diese Befehle („außerhalb“, „nachts“) und sagt nach der Berechnung, wie die Zeiträume zu erweitern wären. Fakes gehen vor der Sitzung des ersten AG los, möglichst früh (sie sollen Deff verschieben, bevor die AGs laufen): in Sitzungen, in denen ohnehin abgeschickt wird, oder in bis zu zwei eigenen Fake-Sitzungen von je einer Stunde. Je Zeitraum zwei Häkchen: „Offs und AGs“ und „Fakes“, ohne Angabe beides. So gibt es Zeiträume nur für Fakes (etwa morgens) oder nur für Offs und AGs. Fakes bleiben dann in den Teilen der Off-Sitzungen, die in einem Zeitraum mit „Fakes“ liegen; trifft keiner, bekommt der Angreifer eine eigene Fake-Sitzung in seinen Fake-Zeiträumen. Ohne Zeitraum mit „Fakes“ schickt ein Angreifer keine Fakes.",
  jeClean: "Gilt nur für diesen Spieler, statt der Einstellung „Clean-Offs je AG-Ziel“ oben. „Höchstens N je Ziel“: von diesem Spieler kommen je AG-Ziel höchstens N Clean-Offs (0: keine), die Zahl je Ziel bleibt beim Wert oben. „N für meine AG-Ziele“: Ziele, auf die dieser Spieler den AG-Train schickt, bekommen N Clean-Offs (mindestens 1). Ohnehin gilt: Clean-Offs kommen möglichst vom Spieler, der den Train schickt, damit er sein Timing selbst in der Hand hat.",
  jeStark: "Gilt nur für diesen Spieler: seine AG-Ziele bekommen ihre Clean-Offs möglichst von ihm selbst, und seine Offs gehen möglichst auf seine eigenen AG-Ziele, auch seine freien Offs. Fremde Offs vor seinen AGs gibt es dann nur, wenn er selbst keine passende Off hat. Das geht vor Abschickzeitraum und Laufzeit-Richtwert, aber nicht vor „Off vor AG“: kann seine eigene Off nur nach seinem AG losgehen, kommt lieber eine fremde, die vorher losgeht. Das Adeln selbst geht ebenfalls vor (fehlt einem Ziel sonst eine Clean-Off, kommt sie doch von einem anderen).",
  planDatei: "„Planung speichern“ lädt eine JSON-Datei herunter mit allem, was du im Planer eingegeben und angepasst hast: Konfiguration, Angreifer mit Truppenübersichten, Häkchen, AG-Zahlen, AG-Pala, Offs an/aus, Zeiträume, Ziele mit Zuordnung, Fakeziele und Fakelisten, gewürfelte Variante. „Planung laden …“ liest so eine Datei (sie bleibt auf deinem Rechner, nichts wird hochgeladen), zeigt, was drin ist, und ersetzt nach Bestätigung die aktuelle Planung; danach „Berechnen“. Weltdaten und die Uhrzeit kommen beim Rechnen frisch dazu, der Plan kann sich deshalb leicht ändern, etwa wenn Abschickzeiten inzwischen vorbei sind oder ein Ziel den Besitzer gewechselt hat. Die Datei enthält die Truppenübersichten der Spieler: nur an Leute geben, die sie sehen dürfen. Ohne Datei merkt sich derselbe Browser die Planung ohnehin, auch nach dem Schließen. „Neuer Plan“ leert alles für einen frischen Plan: Angreifer, Ziele, Fakeziele, Zeiträume und Ergebnis; die Konfiguration bleibt, auf Wunsch auch sie auf Standardwerte. Direkt danach holt „rückgängig“ den alten Plan zurück, solange die Seite offen bleibt.",
  fakeSoll: "Fakes eines Spielers aufstocken: Gesamtzahl eintragen, „Fakes aufstocken“ rechnet neu. Die zusätzlichen Fakes kommen aus seinen Dörfern, reihum, auf die Fakeziele (auch Stammesmitglieder) mit den wenigsten Fakes, auch über „Fakes je Dorf“ hinaus, nie zweimal dasselbe Ziel aus einem Dorf, und nur in seinen Abschicksitzungen (mit 10 Minuten Rand) wie alle Fakes. „Fakes aus einem eigenen Dorf höchstens“ wird für ihn so weit angehoben, wie die Zahl es braucht. Grenzen: Katapulte oder Rammen und Späher in seinen Dörfern, Zahl der Fakeziele, Platz in seinen Sitzungen; reicht es nicht, steht die erreichte Zahl daneben und in den Hinweisen. „zurücksetzen“ rechnet wieder ohne Aufstocken. „Fakes reduzieren“ (13.11.2026) macht das Gegenteil: höchstens so viele Fakes für diesen Spieler. Zuerst fallen ganze zusätzliche Fake-Sitzungen weg (eine Weckzeit weniger), dann je ein Fake auf den Zielen mit den meisten Fakes, bei gleich vielen aus seinem Dorf mit den meisten Fakes; den letzten Fake eines Ziels nimmt der Planer erst, wenn kein Ziel mehr zwei hat. 0 heißt: keine Fakes für ihn. „zurücksetzen“ rechnet wieder ohne Reduzieren. Die Zahl wird mit der Planung gespeichert.",
  offListe: "Für Spieler, von denen du keine Truppenübersicht hast: die Dörfer, aus denen er Offs schickt, als Koordinaten einfügen (eine Truppenübersicht ist dann nicht nötig, beides zusammen geht auch). Jedes Dorf schickt eine Standard-Off: alle Äxte, alle leichten Kavalleristen, alle Rammen und einen Späher. Geplant wird mit einer vollen Off (Laufzeit der Rammen), nur als Off, ohne AGs und ohne Fakes. „all“ bei Axt, LKav und Rammen steht nur im Export für DS Workbench: diese Zeilen in DS-Ultimate über den Workbench-Import einlesen, DS-Ultimate übernimmt den Text in den Link zum Versammlungsplatz. Der DS-Ultimate-JSON nimmt beim Import nur Zahlen, dort stehen 0 (mit „all“ scheiterte der ganze Import). Ob das Spiel aus „all“ alle Truppen macht, ist nicht geprüft: bitte an einem Befehl testen. DS Workbench selbst erwartet Zahlen. Steht ein Dorf auch in der Truppenübersicht, gelten dort die Truppen der Übersicht.",
  agListe: "Für Listen wie „in diesen Dörfern baue ich je 4 AGs“: Koordinaten einfügen, Zahl wählen, übernehmen. Die Zahl ist die AG-Zahl im Dorf insgesamt, wie wenn du sie in der Dorfliste von Hand einträgst; die Dorfliste zeigt dann „Übersicht N, noch M bauen“, „zurücksetzen“ nimmt einzeln wieder die Zahl der Übersicht. Steht in der Übersicht schon so viel oder mehr, gilt die Übersicht. Die Dörfer müssen in seiner Truppenübersicht stehen; was dort fehlt, wird mit Koordinaten genannt.",
  zielFuer: "Mit einem Angreifer gewählt gehören alle Dörfer aus der Liste (oder alle Dörfer des Spielers) ihm als AG-Ziele, auch die schon vorhandenen; die Verteilung springt auf „je Angreifer eigene Ziele“. Bei Off-Zielen bekommen sie nur Offs dieses Spielers. „automatisch“: wie bisher, der Planer verteilt.",
  jeRammen: "Gilt nur für diesen Spieler: so viele Rammen darf ein Fake höchstens enthalten (leer: 1, 0: keine). Katapulte gehen immer vor: eine Ramme ist die langsamste Einheit nur, wenn im Dorf kein Katapult frei ist, und aufgefüllt wird mit Rammen erst, wenn Katapulte und Späher nicht reichen. Jeder Fake hat mindestens einen Späher.",
  jeFake: "Gilt nur für diesen Spieler. „Höchstens N je eigenem Dorf“: jedes seiner Dörfer schickt höchstens N Fakes, etwa bei wenig Katapulten (bei „Fakes zählen je Herkunftsdorf“ genau N, soweit Truppen reichen). „N je Fakeziel“: dieser Spieler schickt N Fakes auf jedes Fakeziel, zusätzlich zu den Fakes der übrigen Spieler nach „Fakes je Dorf“ oben. Fakes bleiben Richtwert: was in keine Abschicksitzung passt, entfällt.",
  teilnahme: "Offs: Clean-Offs und übrige Offs. AGs: Trains; eine Off läuft nur im Train mit, wenn der Spieler auch mit Offs teilnimmt. Fakes: aus allen Dörfern der Übersicht.",
  befehle: "Befehlsübersicht dieses Spielers (Übersichten › Befehle, Strg+A, kopieren, hier einfügen), damit Truppen unterwegs für Offs und AGs zählen. „Rückkehr“ zählt voll. Eigene Angriffe, die noch laufen, kommen nach Ankunft plus derselben Laufzeit zurück: die Truppen zu dem Prozentsatz daneben, AGs je Ziel alle bis auf das zuletzt ankommende (das erobert; ein Vierer-Train bringt 3 zurück). Unterstützungen bleiben draußen. Ein Dorf mit Rückkehrern schickt Offs und AGs erst nach der letzten Rückkehr; Fakes gehen weiter aus den Truppen daheim und warten nie. Rückkehrer ohne AG und unter 1.000 BH Off (etwa Fake-Katapulte, Späher) zählen nicht, schon zurückgekehrte stehen in der Truppenübersicht. Truppen- und Befehlsübersicht kurz hintereinander kopieren, sonst kann eine Rückkehr doppelt zählen. Spalte „zurück ab“ in der Dorfliste.",
  rueckProzent: "Wie viel Prozent der Truppen aus eigenen, noch laufenden Angriffen lebend zurückkommen (0 bis 100). Gilt nicht für AGs und nicht für Befehle „Rückkehr“, dort stehen die Überlebenden schon. 0: laufende Offs zählen gar nicht.",
  auswahl: "Nur diese Dörfer schicken Offs und AGs, etwa weil andere Offs schon für einen anderen Plan verplant sind. Je Dorf Koordinaten, mit oder ohne Namen, auch eingefügte Links. Fakes kommen weiter aus allen Dörfern; Offs außerhalb der Auswahl geben dafür keine Rammen her, Katapulte nur über dem Richtwert.",
};

/* ---------- Einstellungen ---------- */
/* Gruppen der Konfiguration (Dennis 02.12.2026 17:40: zusammengehörige Einstellungen in eigenem Rahmen) */
const GRUPPEN = [["ag", "AGs und Trains"], ["off", "Offs"], ["clean", "Clean-Offs vor dem AG"], ["zeit", "Abschicken und Sitzungen"], ["fake", "Fakes"]];
/** Fakewellen gelten nur in reinen Fakeplänen (ohne AG- und Off-Ziele). */
const wellenAn = () => !!S.cfg.fakes_je_tag && !S.ziele.length && !S.offZiele.length;
const jeTagText = () => S.cfg.fakes_je_tag ? " und Tag" : "";
const FELDER = [
  {k: "ags_per_target", g: "ag", l: "AGs je Ziel", t: "sel", o: [[4, "4 AGs (86,7 %)"], [5, "5 AGs (100 %)"]]},
  {k: "train_form", g: "ag", l: "Train-Form", t: "sel", o: [["ganz", "ganzer Train aus einem Dorf"], ["gemischt", "ganze Trains, Rest aus mehreren Dörfern"], ["zwei", "2er-Trains"], ["einzeln", "einzeln"]]},
  {k: "split_full", g: "ag", l: "Off splitten bei ganzen Trains", t: "chk"},
  {k: "split_two", g: "ag", l: "Off splitten bei 2er-Trains", t: "chk"},
  {k: "min_send_gap_s", g: "zeit", l: "Mindestabstand Abschickvorgänge", t: "num", u: "s", min: 0, max: 600},
  {k: "send_gap_target_s", g: "zeit", l: "Mindestabstandtendenz", t: "num", u: "s", min: 0, max: 600},
  {k: "zeitraeume", g: "zeit", l: "Abschickzeiträume", t: "sel", o: [["wunsch", "Richtwert: notfalls außerhalb"], ["streng", "fest: nur innerhalb"]]},
  {k: "max_lauf_off_h", g: "off", l: "Laufzeit Offs höchstens (Richtwert, 0: keine)", t: "num", u: "h", min: 0, max: 240, step: 0.5},
  {k: "max_lauf_ag_h", g: "ag", l: "Laufzeit AG-Trains höchstens (0: keine)", t: "num", u: "h", min: 0, max: 240, step: 0.5},
  // Dennis 15.12.2026 23:31: kürzeste AG-Laufzeiten, aber gemeinsam verteilt (ein Dorf, das als einziges ein Ziel schnell erreicht, bekommt dieses Ziel)
  {k: "ag_kurz", g: "ag", l: "AG-Laufzeiten möglichst kurz", t: "chk"},
  {k: "lauf_ag_art", g: "ag", l: "AG-Laufzeit-Grenze", t: "sel", o: [["fest", "fest: nie länger"], ["richtwert", "Richtwert: länger, wenn sonst nicht geadelt"]]},
  {k: "ankunft_spanne_h", g: "zeit", l: "Ankunft je Zielspieler möglichst innerhalb (0: egal)", t: "num", u: "h", min: 0, max: 48, step: 0.5},
  {k: "zeit_rangfolge", g: "zeit", l: "Rangfolge beim Abwägen", t: "sel", o: [["standard", "Standard: stark bündeln"], ["laufzeit", "kurze Laufzeiten vor Bündeln (bis 03.12.)"], ["sitzungen", "kurze Sitzungen zuerst"], ["nachtruhe", "Nachtruhe: lieber ein Ziel weniger"]]},
  {k: "off_min_pop", g: "off", l: "Off-Richtwert", t: "num", u: "BH", min: 0, max: 40000, step: 50,
   x: "Beispiel: 5.000 Axt + 2.500 LKav × 4 + 250 Rammen × 5 = 16.250 BH"},
  {k: "off_min_rams", g: "off", l: "Mindest-Rammen je Off", t: "num", min: 0, max: 5000},
  {k: "growth", g: "off", l: "Zuwachs bis zum Abschicken je Tag", t: "pair", a: ["growth_pop_per_day", "BH"], b: ["growth_rams_per_day", "Rammen"]},
  {k: "clean_per_target", g: "clean", l: "Clean-Offs je AG-Ziel", t: "sel", o: [[1, "1"], [2, "2"], [3, "3"]]},
  // Mindestzahl erzwingen (Dennis 03.12.2026 21:34: Ziele mit nur einer Clean-Off sind zu wenig, sonst weniger Ziele)
  {k: "clean_pflicht", g: "clean", l: "Diese Zahl ist Pflicht, sonst weniger Ziele (Off im AG-Train zählt nicht)", t: "chk"},
  {k: "clean_eigene", g: "clean", l: "Clean-Offs vom Spieler des Trains", t: "sel", o: [["stark", "sehr hoch (vor Zeitraum und Laufzeit)"], ["vorrang", "vor kurzen Sitzungen"], ["nachrang", "nach kurzen Sitzungen"]]},
  // Dennis 05.12.2026 02:59: lange Laufzeit zuerst, kurze Offs bleiben für die Front; Nachbardörfer aufs selbe Ziel
  {k: "clean_lauf", g: "clean", l: "Clean-Offs zuerst aus Dörfern mit", t: "sel", o: [["lang", "langer Laufzeit (nahe bleiben für die Front frei)"], ["kurz", "kurzer Laufzeit (wie bis 05.12.2026)"]]},
  {k: "uebrige_auf_ag", g: "off", l: "Freie Offs zusätzlich auf AG-Ziele", t: "sel", o: [["alle", "ja, notfalls mit eigener Sitzung"], ["sitzung", "ja, nur in bestehende Sitzungen"], ["erzwingen", "ja, alle, auch außerhalb Zeitraum und Laufzeit"], ["aus", "nein"]]},
  // neben den freien Offs, weil die Grenze nur bei den zusätzlichen greift (Dennis 03.12.2026 17:46 fand das Feld bei den Clean-Offs nicht)
  {k: "clean_max", g: "off", l: "Clean-Offs je Ziel höchstens, mit zusätzlichen (0: keine Grenze)", t: "num", min: 0, max: 20},
  {k: "rest_offs", g: "off", l: "Übrige Offs", t: "sel", o: [["frei", "nicht verplanen"], ["nicht_ag", "auf Nicht-AG-Dörfer der Zielspieler"]]},
  {k: "gap_off_ag_ms", g: "clean", l: "Abstand letzte Clean-Off zum ersten AG", t: "num", u: "ms", min: 0, max: 60000},
  {k: "gap_clean_ms", g: "clean", l: "Abstand zwischen Clean-Offs", t: "num", u: "ms", min: 0, max: 60000},
  {k: "off_staffel", g: "clean", l: "Offs vor dem AG staffeln", t: "spanne", a: ["off_staffel_min", "bis"], b: ["off_staffel_max", "min vorher"], min: 0, max: 60, step: 1},
  {k: "gap_ag_ms", g: "ag", l: "Abstand AGs verschiedener Dörfer", t: "num", u: "ms", min: 0, max: 60000},
  {k: "off_first", g: "clean", l: "Off vor den AGs abschicken", t: "chkNum", n: "off_first_lead_s", u: "min Vorlauf", f: 60, min: 0, max: 600},
  {k: "spies_per_off", g: "off", l: "Späher je Off", t: "num", min: 0, max: 1000},
  {k: "escort_pop", g: "ag", l: "Begleitschutz je AG", t: "num", u: "BH", min: 0, max: 20000},
  {k: "ohne_fakes", g: "fake", l: "Ohne Fakes planen", t: "chk"},
  {k: "fake_modus", g: "fake", l: "Fakes zählen je", t: "sel", o: [["ziel", "Zieldorf"], ["herkunft", "Herkunftsdorf"]]},
  // Fakewellen (Dennis 29.12.2026 12:38: „wie viele Fakeangriffe pro Dorf pro Tag“); l als Funktion: Beschriftung folgt der Auswahl
  {k: "fakes_je_tag", g: "fake", l: "Fakewellen (Zahlen je Tag)", t: "chk"},
  {k: "fakes_per_village", g: "fake", l: () => "Fakes je Dorf" + jeTagText(), t: "num", min: 0, max: 20},
  {k: "fakes_max_je_dorf", g: "fake", l: () => "Fakes aus einem eigenen Dorf" + (S.cfg.fakes_je_tag ? " je Tag" : "") + " höchstens", t: "num", min: 1, max: 20},
  // reine Fakepläne: Reihenfolge in der Sitzung egal (Dennis 29.12.2026 13:25)
  {k: "fake_takt_s", g: "fake", l: "Zeit je Fake (0: Mindestabstand)", t: "num", u: "s", min: 0, max: 120},
  {k: "fake_nacht_puffer_min", g: "fake", l: "Abstand zum Nachtbonus", t: "num", u: "min", min: 0, max: 240, step: 5},
  {k: "fake_verteilung", g: "fake", l: "Fakes verteilen", t: "sel", o: [["reihum", "reihum: erst jedes Ziel einen"], ["haupt", "Hauptziele zuerst voll"]]},
  // Fakes zur Ankunft der echten Angriffe (Dennis 04.12.2026 01:07: „nicht Freitag früh, wenn Offs und AGs Freitag Abend kommen“)
  {k: "fake_ank_wie_echt", g: "fake", l: "Fakes kommen an wie Offs und AGs des Zielspielers", t: "chk"},
  // kleine Dörfer nicht faken (Dennis 04.12.2026 00:56: „es macht teilweise keinen Sinn, Dörfer mit 500 Punkten zu faken“)
  {k: "fake_min_punkte", g: "fake", l: "Fakeziele erst ab (0: alle)", t: "num", u: "Punkte", min: 0, max: 15000, step: 100},
  {k: "fake_extra_pop", g: "fake", l: "Zuschlag Fakelimit", t: "num", u: "BH", min: 0, max: 500},
  {k: "fake_vorlauf_h", g: "fake", l: "Erste Fakes vor der ersten Off (Richtwert, 0: aus)", t: "spanne", a: ["fake_vorlauf_h", "bis"], b: ["fake_vorlauf_bis_h", "h"], min: 0, max: 48, step: 0.5},
  {k: "extra_fakes", g: "fake", l: "Zusätzliche Fakeziele aus dem Stamm", t: "chkNum", n: "moral_threshold", u: "% Moral mindestens", f: 0.01, min: 30, max: 100},
];

/* ---------- Zustand ---------- */
const leererZeitraum = () => ({vonDatum: "", vonZeit: "", bisDatum: "", bisZeit: "", abJetzt: false});
const neuerAngreifer = () => ({text: "", rollen: {off: true, ag: true, fake: true}, auswahlText: "", fen: [leererZeitraum()], nobles: {}, useOff: {},
                               cleanModus: "", cleanN: "", fakeModus: "", fakeN: "", rammenMax: "", eigeneStark: false, pala: {}, offListe: "", agAus: {}, befehle: "", rueckProzent: 0});
let S = {cfg: Object.assign({}, K.CFG_DEFAULT), seed: 1, atts: [neuerAngreifer()], ziele: [], offZiele: [], fakeHaupt: [], fakeN: {}, zart: "ag", zmodus: "auto",
         ank: leererZeitraum(), ankListe: [], fen: [leererZeitraum()], fakeAus: [], fakeText: "", extraAus: [], extraEin: [], wahlKnapp: null, hilfe: false};
/* Gespeicherte Stände aus der Zeit der Textfelder (ankunft, fenster, fensterText) in die getrennten Felder übernehmen. */
function zeilenAusFenster(text) {
  const z = K.parseFenster(text).fenster.map(x => {
    const a = K.fmtZeit(x[0]).split(" "), b = K.fmtZeit(x[1]).split(" ");
    return {vonDatum: a[0], vonZeit: K.fmtUhrzeit(K.parseUhrzeit(a[1])), bisDatum: b[0], bisZeit: K.fmtUhrzeit(K.parseUhrzeit(b[1]))};
  });
  return z.length ? z : [leererZeitraum()];
}
function zeitenUebernehmen() {
  if (S.ankunft != null) {
    const a = K.parseAnkunft(S.ankunft);
    if (!a.fehler) {
      const v = K.fmtZeit(a.from, true).split(" "), b = K.fmtZeit(a.to, true).split(" ");
      S.ank = {vonDatum: v[0], vonZeit: v[1], bisDatum: a.to > a.from ? b[0] : "", bisZeit: a.to > a.from ? b[1] : ""};
    }
    delete S.ankunft;
  }
  if (S.fenster != null) { S.fen = zeilenAusFenster(S.fenster); delete S.fenster; }
  S.atts.forEach(a => {
    if (a.fensterText != null) { a.fen = zeilenAusFenster(a.fensterText); delete a.fensterText; }
    if (!a.fen || !a.fen.length) a.fen = [leererZeitraum()];
  });
  if (S.fenJe == null) S.fenJe = S.atts.some(a => a.fen.some(z => !K.zeitraumAusFeldern(z).leer));
  ankSync();
}
/* Mehrere Ankunftszeiträume (v0.6): S.ankListe ist die Quelle, S.ank immer ihr erster (Hauptzeitraum für Offs und AGs). */
function ankSync() {
  if (!Array.isArray(S.ankListe) || !S.ankListe.length) S.ankListe = [S.ank || leererZeitraum()];
  S.ankListe.forEach((z, i) => hakenStandard(z, i, "ankunft"));
  S.ank = S.ankListe[0];
}
/* Häkchen je Ankunftszeitraum (Dennis 19.11.2026 00:06): „Offs und AGs“ (ohne AG-Ziele die Offs allein) und „Fakes“.
   Ohne Angabe wie bisher: der erste für Offs und AGs, Fakes in allen. Je Abschickzeitraum (00:32): ohne Angabe beides. */
function hakenStandard(z, i, art) {
  if (z.oa == null) z.oa = art === "ankunft" ? i === 0 : true;
  if (z.taeglich) z.oa = false;                 // „jeden Tag“ nur für Fakes (22.11.2026)
  if (z.fake == null) z.fake = true;
}
const ankArt = z => z.taeglich ? (z.fake ? "jeden Tag, Fakes" : "jeden Tag, nicht genutzt, kein Häkchen")
  : z.oa && z.fake ? "Offs und AGs, Fakes" : z.oa ? "Offs und AGs" : z.fake ? "Fakes" : "nicht genutzt, kein Häkchen";
function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(SPEICHER) || "null");
    if (s && s.v === 1) {
      S = Object.assign(S, s.S);
      S.cfg = Object.assign({}, K.CFG_DEFAULT, s.S.cfg);
      if (!S.atts.length) S.atts = [neuerAngreifer()];
      if (!Array.isArray(S.offZiele)) S.offZiele = [];
      if (!S.fakeN || typeof S.fakeN !== "object" || Array.isArray(S.fakeN)) S.fakeN = {};
      zeitenUebernehmen();
    }
  } catch (e) { /* ohne Speicher nur für diesen Besuch */ }
}
let speicherTimer = 0;
function speichern() {
  clearTimeout(speicherTimer);
  speicherTimer = setTimeout(() => {
    try { localStorage.setItem(SPEICHER, JSON.stringify({v: 1, S})); } catch (e) { /* Speicher voll oder gesperrt */ }
  }, 300);
}

/* ---------- Weltdaten ---------- */
let W = K.makeWorld(), WELT = "de259";
let P = null, pIdx = {}, V = null, IDS = null, byXY = new Map(), dorfVon = new Map(), ALLY = new Map(), JOIN = null;
let WELT_GELADEN = 0;
const WELT_FRISCH_MS = 20 * 60000;
function weltSetzen(players, villages, ids) {
  P = players; V = villages;
  pIdx = Object.fromEntries(P.fields.map((f, i) => [f, i]));
  byXY = new Map(); dorfVon = new Map();
  V.rows.forEach((r, i) => {
    byXY.set(r[0], i);
    if (r[1] >= 0) { if (!dorfVon.has(r[1])) dorfVon.set(r[1], []); dorfVon.get(r[1]).push(i); }
  });
  IDS = ids && ids.ids && ids.ids.length === V.rows.length ? ids.ids : null;
  WELT_GELADEN = Date.now();
}
/** Gespeicherte Spieler-Zeilennummern (Extra-Fakeziele) nach dem Neuladen über den Namen umschreiben. */
function spielerUmschreiben(vorher) {
  const neu = new Map(P.rows.map((r, i) => [r[pIdx.name], i]));
  const um = l => (l || []).map(i => neu.get(vorher.get(i))).filter(i => i != null);
  S.extraAus = um(S.extraAus); S.extraEin = um(S.extraEin);
}
/** Spieler, Dörfer und Dorf-IDs neu laden; die Seite zeigt danach Ziele, Fakeziele und Angreifer mit den neuen Besitzern. */
async function weltNeu() {
  const [players, villages, ids] = await Promise.all(["players", "villages", "dorf_ids"].map(n => loadData(n)));
  if (!players || !villages || !villages.rows) return;
  // Zeilennummern der Spieler ändern sich: gewählte Zielspieler über den Namen weitertragen
  const vorher = P && P.rows ? new Map(P.rows.map((r, i) => [i, r[pIdx.name]])) : null;
  weltSetzen(players, villages, ids);
  if (vorher) spielerUmschreiben(vorher);
  attsBauen(); zieleBauen(); fakesBauen(); offZieleBauen(); fakeZieleBauen();
}
const spielerName = p => p >= 0 && P ? P.rows[p][pIdx.name] : "Barbaren";
const koord = xy => Math.floor(xy / 1000) + "|" + (xy % 1000);
function dorf(xy) {
  const i = byXY.get(xy);
  if (i == null) return null;
  const r = V.rows[i];
  return {i, id: IDS ? IDS[i] : null, x: Math.floor(xy / 1000), y: xy % 1000, xy, p: r[1], pts: r[2], name: r[4]};
}

/* ---------- Hilfe ---------- */
function infoKnopf(key) {
  const b = el("button", "ap-i", "i");
  b.type = "button"; b.title = "Info"; b.dataset.info = key; b.setAttribute("aria-expanded", "false");
  return b;
}
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest(".ap-i");
  if (!b) return;
  const h = document.querySelector('.ap-help[data-help="' + b.dataset.info + '"]');
  if (!h) return;
  const offen = !h.classList.contains("offen");
  h.classList.toggle("offen", offen);
  b.setAttribute("aria-expanded", String(offen));
});
function hilfeFeld(key) { const h = el("div", "ap-help", INFO[key] || ""); h.dataset.help = key; return h; }
function hilfeAnwenden() {
  document.body.classList.toggle("ap-hilfe", !!S.hilfe);
  $("help-all").setAttribute("aria-pressed", String(!!S.hilfe));
  $("help-all").textContent = S.hilfe ? "Hilfe ausblenden" : "Hilfe einblenden";
}

/* ---------- 1. Konfiguration ---------- */
function zahl(input, f) { const v = parseFloat(String(input.value).replace(",", ".")); return isNaN(v) ? null : v * (f || 1); }
function cfgBauen() {
  const box = $("cfg");
  box.replaceChildren();
  const rahmen = new Map(GRUPPEN.map(([g, titel]) => {
    const fs = el("fieldset", "ap-gruppe"), grid = el("div", "ap-cfg");
    fs.dataset.gruppe = g;
    fs.append(el("legend", null, titel), grid);
    box.append(fs);
    return [g, grid];
  }));
  FELDER.forEach(F => {
    const f = el("div", "ap-f"), lab = el("div", "lab");
    lab.append(el("span", null, typeof F.l === "function" ? F.l() : F.l), infoKnopf(F.k));
    const ctl = el("div", "ctl");
    const num = (key, unit, fak, min, max, step) => {
      const i = el("input"); i.type = "number"; i.min = min; i.max = max; i.step = step || 1;
      i.value = Math.round(S.cfg[key] / (fak || 1) * 100) / 100;
      i.addEventListener("input", () => { const v = zahl(i, fak); if (v != null) { S.cfg[key] = v; einordnungNeu(key); geaendert(); } });
      ctl.append(i);
      if (unit) ctl.append(el("span", "ap-note", unit));
    };
    if (F.t === "sel") {
      const s = el("select");
      F.o.forEach(([v, t]) => { const o = el("option", null, t); o.value = v; s.append(o); });
      s.value = S.cfg[F.k];
      s.addEventListener("change", () => { S.cfg[F.k] = isNaN(+s.value) ? s.value : +s.value; geaendert(); });
      ctl.append(s);
    } else if (F.t === "chk" || F.t === "chkNum") {
      const l = el("label"), c = el("input");
      c.type = "checkbox"; c.checked = !!S.cfg[F.k];
      c.addEventListener("change", () => {
        S.cfg[F.k] = c.checked;
        if (F.k === "fakes_je_tag") cfgBauen();             // Beschriftungen „und Tag“
        if (F.k === "ohne_fakes") {
          fakeGruppeAnwenden();
          // „Hinzufügen als Fakeziele“ ist dann gesperrt: auf AG- oder Off-Ziele umstellen
          if (c.checked && S.zart === "fake") {
            S.zart = S.offZiele.length && !S.ziele.length ? "off" : "ag";
            document.querySelectorAll('input[name="zart"]').forEach(x => { x.checked = x.value === S.zart; });
          }
        }
        geaendert();
      });
      l.append(c, el("span", null, "an"));
      ctl.append(l);
      if (F.t === "chkNum") num(F.n, F.u, F.f, F.min, F.max);
    } else if (F.t === "num") {
      num(F.k, F.u, 1, F.min, F.max, F.step);
    } else if (F.t === "spanne") {
      // Wert oder Spanne „von bis“ (Dennis 12.11.2026); „bis“ leer oder 0: nur der eine Wert
      num(F.a[0], F.a[1], 1, F.min, F.max, F.step);
      num(F.b[0], F.b[1], 1, F.min, F.max, F.step);
    } else if (F.t === "pair") {
      num(F.a[0], F.a[1], 1, 0, 50000, 50);
      num(F.b[0], F.b[1], 1, 0, 1000, 1);
    }
    f.append(lab, ctl);
    if (F.x) f.append(el("div", "extra", F.x));
    f.append(hilfeFeld(F.k));
    f.dataset.feld = F.k;
    (rahmen.get(F.g) || box).append(f);
  });
  fakeGruppeAnwenden();
}
/* „Ohne Fakes planen“ (Dennis 02.12.2026): die übrigen Fake-Einstellungen gelten dann nicht, sichtbar gedämpft */
function fakeGruppeAnwenden() {
  const g = document.querySelector('#cfg fieldset[data-gruppe="fake"]');
  if (!g) return;
  g.querySelectorAll(".ap-f").forEach(f => {
    const aus = !!S.cfg.ohne_fakes && f.dataset.feld !== "ohne_fakes";
    f.classList.toggle("ap-aus", aus);
    f.querySelectorAll("input, select").forEach(i => { i.disabled = aus; });
  });
}

/* ---------- 2. Angreifer ---------- */
const ANALYSE = [];                     // je Angreifer: gelesene Dörfer mit Einordnung
const DORF_OFFEN = new WeakMap();       // je Angreifer: Dörfertabelle auf- oder zugeklappt, solange die Seite offen ist
function spalten() {
  const ids = (window._units || []).map(u => u.id);
  return ids.length ? ids.concat(["militia"]) : K.OVERVIEW_COLUMNS;
}
/* Ganz leere gemeinsame Abschickzeiträume (Dennis 08.12.2026 14:33): ab jetzt, ohne Ende, für Offs, AGs und Fakes. */
const FEN_OFFEN = [{vonDatum: "", vonZeit: "", bisDatum: "", bisZeit: "", abJetzt: true}];
const fenGemeinsam = () => S.fen.some(z => !K.zeitraumAusFeldern(z).leer) ? S.fen : FEN_OFFEN;
function tageBisAbschicken(own) {
  const f = own.fenster.length ? own.fenster : K.fensterAusZeilen(fenGemeinsam()).fenster;
  return f.length ? Math.max(0, (f[0][0] - Date.now()) / 864e5) : 0;
}
function analysieren(i) {
  const a = S.atts[i];
  const r = a.text.trim() ? K.parseOverview(a.text, spalten(), (x, y) => { const d = dorf(x * 1000 + y); return d ? d.pts : null; }) : {villages: [], errors: [], warnings: [], header: null};
  const fehlt = [], besitzer = new Map();
  // Eigene Zeiträume nur mit Schalter „je Angreifer“ (Dennis 09.11.2026); aus: es gelten die gemeinsamen
  const own = S.fenJe ? K.fensterAusZeilen(a.fen) : {fenster: [], fehler: []};
  const tage = tageBisAbschicken(own);
  const dorfer = [];
  r.villages.forEach(v => {
    const d = dorf(v.x * 1000 + v.y);
    if (!d) { fehlt.push(v.x + "|" + v.y); return; }
    if (d.p >= 0) besitzer.set(d.p, (besitzer.get(d.p) || 0) + 1);
    const x = Object.assign({}, v, {id: d.id, pts: d.pts, owner: d.p, xy: d.xy});
    x.c = K.classify(x, W, S.cfg, tage);
    dorfer.push(x);
  });
  // Truppen unterwegs (Dennis 03.12.2026): Rückkehrer zählen für Offs und AGs, ab ihrer Rückkehr (d.rueck.ab); Fakes aus unitsHeim
  let rueck = null;
  if ((a.befehle || "").trim()) {
    // Zeitbezug (Dennis 03.12.2026 15:09): „heute“ und „morgen“ ab dem Einfügen der Befehlsübersicht; als schon zurück gilt, was vor
    // dem Einfügen der Truppenübersicht ankam (steht darin); ohne gespeicherte Zeiten wie bisher jetzt
    const jetzt = Date.now(), pb = K.parseBefehleAlle(a.befehle, a.befehleZeit || jetzt, spalten());
    rueck = Object.assign(K.rueckkehr(pb.befehle, {prozent: a.rueckProzent, now: jetzt, stand: a.textZeit || jetzt, world: W}),
      {fehler: pb.fehler, n: pb.befehle.length, ohneDorf: [], doerfer: 0});
    const byXy = new Map(dorfer.map(d => [d.xy, d]));
    rueck.je.forEach((rk, xy) => {
      const d = byXy.get(xy);
      if (!d) { rueck.ohneDorf.push(koord(xy)); return; }
      d.unitsHeim = d.units;
      d.units = Object.assign({}, d.units);
      Object.keys(rk.units).forEach(u => { d.units[u] = (d.units[u] || 0) + rk.units[u]; });
      d.rueck = rk;
      d.c = K.classify(d, W, S.cfg, tage);
      rueck.doerfer++;
    });
  }
  // Off-Dörfer als Liste mit Standard-Off (Dennis 14.11.2026 00:22): ohne Truppenübersicht, jedes Dorf schickt alle Äxte, alle
  // LKav, alle Rammen und einen Späher; geplant als volle Off. Dörfer der Übersicht behalten ihre Truppen.
  const liste = (a.offListe || "").trim() ? K.parseKoordListe(a.offListe) : null;
  const vorlageFehlt = [], vorlageSchon = [];
  if (liste) {
    const vu = K.vorlageEinheiten(S.cfg, W), schon = new Set(dorfer.map(d => d.xy));
    liste.keys.forEach(k => {
      if (schon.has(k)) { vorlageSchon.push(koord(k)); return; }
      const d = dorf(k);
      if (!d) { vorlageFehlt.push(koord(k)); return; }
      if (d.p >= 0) besitzer.set(d.p, (besitzer.get(d.p) || 0) + 1);
      const x = {name: d.name, x: d.x, y: d.y, units: Object.assign({}, vu), id: d.id, pts: d.pts, owner: d.p, xy: d.xy, vorlage: true};
      x.c = K.classify(x, W, S.cfg, 0);
      dorfer.push(x);
    });
  }
  let pRow = -1, best = 0;
  besitzer.forEach((n, p) => { if (n > best) { best = n; pRow = p; } });
  const fremd = dorfer.filter(d => pRow >= 0 && d.owner !== pRow).map(d => koord(d.xy));
  const aus = a.auswahlText.trim() ? K.parseKoordListe(a.auswahlText) : null;
  const inUebersicht = new Set(dorfer.map(d => d.xy));
  const auswahlFehlt = aus ? aus.keys.filter(k => !inUebersicht.has(k)).map(koord) : [];
  ANALYSE[i] = {r, dorfer, fehlt, fremd, pRow, aus, auswahlFehlt, own, tage, liste, vorlageFehlt, vorlageSchon, rueck,
                name: pRow >= 0 ? spielerName(pRow) : "Angreifer " + (i + 1),
                points: pRow >= 0 ? P.rows[pRow][pIdx.points] : (r.header ? r.header.points : 0)};
  return ANALYSE[i];
}
/** Spalte „zurück ab“ (03.12.2026): letzte zählende Rückkehr, im Titel alle mit Truppen. */
function zurueckZelle(d) {
  if (!d.rueck) return ["", null, null];
  const s = el("span", null, K.fmtZeit(d.rueck.ab).slice(0, 16));
  s.title = d.rueck.liste.map(k => (k.art === "rueck" ? "Rückkehr" : "laufender Angriff") + " von " + k.nach.x + "|" + k.nach.y + ", zurück " +
    K.fmtZeit(k.zurueckMs).slice(0, 16) + ": " + Object.keys(k.units).filter(u => k.units[u] > 0).map(u => nf.format(k.units[u]) + " " + u).join(", ")).join("\n");
  return [s, null, d.rueck.ab];
}
const offEingeplant = (a, d) => a.useOff[d.xy] != null ? a.useOff[d.xy] : (d.c.isOff || d.c.knapp);
const agRoh = (a, d) => d.vorlage ? 0 : a.nobles[d.xy] != null ? a.nobles[d.xy] : d.units.snob;   // Standard-Off: keine AGs
// Dorf abgewählt (Dennis 02.12.2026 17:56): alle AGs dieses Dorfs bleiben draußen, die Zahl bleibt stehen
const agZahl = (a, d) => a.agAus && a.agAus[d.xy] ? 0 : agRoh(a, d);

function attBlock(i) {
  const a = S.atts[i];
  const box = el("div", "ap-att");
  const kopf = el("div", "kopf");
  const titel = el("strong", null, "Angreifer " + (i + 1));
  titel.id = "att-titel-" + i;
  const rollen = el("span", "ap-row");
  [["off", "Offs"], ["ag", "AGs"], ["fake", "Fakes"]].forEach(([k, t]) => {
    const l = el("label"), c = el("input");
    c.type = "checkbox"; c.checked = a.rollen[k] !== false;
    if (k === "fake") c.dataset.fake = "1";
    c.addEventListener("change", () => { a.rollen[k] = c.checked; geaendert(); });
    l.append(c, el("span", null, t));
    rollen.append(l);
  });
  rollen.append(infoKnopf("teilnahme"));
  const weg = el("button", "tw", "entfernen");
  weg.type = "button";
  weg.addEventListener("click", () => {
    // seine AG-Ziele gehen mit (Dennis 13.11.2026); Zuordnungen späterer Angreifer rücken eine Stelle vor
    const name = attName(i), vorher = S.ziele.length + S.offZiele.length;
    S.ziele = S.ziele.filter(z => z.assignee !== i);
    S.ziele.forEach(z => { if (z.assignee != null && z.assignee > i) z.assignee--; });
    S.offZiele = S.offZiele.filter(z => z.assignee !== i);
    S.offZiele.forEach(z => { if (z.assignee != null && z.assignee > i) z.assignee--; });
    if (S.zielFuer != null && S.zielFuer !== "") { const f = +S.zielFuer; S.zielFuer = f === i ? "" : f > i ? String(f - 1) : S.zielFuer; }
    const mit = vorher - S.ziele.length - S.offZiele.length;
    S.atts.splice(i, 1); if (!S.atts.length) S.atts.push(neuerAngreifer()); attsBauen(); geaendert();
    $("att-note").textContent = name + " entfernt" + (mit ? ", mit ihm " + mit + (mit === 1 ? " Ziel" : " Ziele") : "") + ".";
  });
  kopf.append(titel, el("span", "ap-note", "nimmt teil mit:"), rollen, weg);
  const ta = el("textarea", "ap-ta");
  ta.spellcheck = false; ta.value = a.text;
  ta.placeholder = "[001] Dorfname (500|500) K55   eigene   0   5   6423   …";
  ta.setAttribute("aria-label", "Truppenübersicht Angreifer " + (i + 1));
  // Zeitpunkt des Einfügens: was danach aus der Befehlsübersicht zurückkam, steht nicht in dieser Übersicht (Dennis 03.12.2026 15:09)
  ta.addEventListener("input", () => { a.text = ta.value; a.textZeit = Date.now(); attAnalyse(i); geaendert(); });
  const det1 = el("details"), s1 = el("summary", null, "Dorfauswahl für Offs und AGs (optional)");
  const ta2 = el("textarea", "ap-ta klein");
  ta2.spellcheck = false; ta2.value = a.auswahlText;
  ta2.placeholder = "je Dorf eine Zeile: 639|602 oder [Dorf (639|602) K66](…)";
  ta2.addEventListener("input", () => { a.auswahlText = ta2.value; attAnalyse(i); geaendert(); });
  det1.append(s1, el("div", "ap-row", ""), ta2);
  det1.children[1].append(el("span", "ap-note", "Leer: alle Dörfer der Übersicht."), infoKnopf("auswahl"));
  det1.append(hilfeFeld("auswahl"));
  if (a.auswahlText.trim()) det1.open = true;
  // Eigene Werte je Spieler (Dennis 03.11.2026 15:12): Clean-Offs 2b oder 2a, Fakes 3a oder 3b, jeweils entweder oder
  const eigen = el("div", "ap-row");
  const wahl = (label, key, opts, nKey, max, info) => {
    const l = el("label"); l.append(el("span", "ap-note", label));
    const sel = el("select"); opts.forEach(([v, t]) => { const o = el("option", null, t); o.value = v; sel.append(o); });
    sel.value = a[key] || "";
    const n = el("input"); n.type = "number"; n.min = 0; n.max = max; n.className = "ap-n"; n.style.width = "4em";
    n.value = a[nKey] == null ? "" : a[nKey]; n.disabled = !sel.value;
    sel.addEventListener("change", () => { a[key] = sel.value; n.disabled = !sel.value; if (sel.value && n.value === "") { n.value = 1; a[nKey] = 1; } geaendert(); });
    n.addEventListener("input", () => { a[nKey] = n.value; geaendert(); });
    if (key === "fakeModus") { sel.dataset.fake = "1"; n.dataset.fake = "1"; }
    l.append(sel, n);
    eigen.append(l, infoKnopf(info));
  };
  wahl("Clean-Offs", "cleanModus", [["", "wie oben"], ["beitrag", "höchstens N je Ziel von diesem Spieler"], ["eigene", "N für seine AG-Ziele"]], "cleanN", 3, "jeClean");
  wahl("Fakes", "fakeModus", [["", "wie oben"], ["dorf", "höchstens N je eigenem Dorf"], ["ziel", "N je Fakeziel von diesem Spieler"]], "fakeN", 20, "jeFake");
  // Rammen je Fake höchstens, je Spieler (Dennis 10.11.2026 01:17); leer: 1
  const lr = el("label"); lr.append(el("span", "ap-note", "Rammen je Fake höchstens"));
  const rn = el("input"); rn.type = "number"; rn.min = 0; rn.max = 1000; rn.className = "ap-n"; rn.style.width = "4em"; rn.placeholder = "1";
  rn.value = a.rammenMax == null ? "" : a.rammenMax; rn.setAttribute("aria-label", "Rammen je Fake höchstens für diesen Spieler"); rn.dataset.fake = "1";
  rn.addEventListener("input", () => { a.rammenMax = rn.value; geaendert(true); });
  lr.append(rn); eigen.append(lr, infoKnopf("jeRammen"));
  // eigene AG-Ziele stark (Dennis 12.11.2026 22:05): Offs unter sich, kaum fremde Offs vor seinen AGs
  const ls = el("label"), cs = el("input"); cs.type = "checkbox"; cs.checked = !!a.eigeneStark;
  cs.setAttribute("aria-label", "eigene AG-Ziele stark für diesen Spieler");
  cs.addEventListener("change", () => { a.eigeneStark = cs.checked; geaendert(true); });
  ls.append(cs, el("span", "ap-note", "eigene AG-Ziele stark"));
  eigen.append(ls, infoKnopf("jeStark"));
  // später starten (Dennis 15.12.2026 23:48/23:49, 1b): frühestens N h nach der ersten Off oder dem ersten AG der übrigen
  const lst = el("label"); lst.append(el("span", "ap-note", "startet später um"));
  const st = el("input"); st.type = "number"; st.min = 0; st.max = 48; st.step = 0.25; st.className = "ap-n"; st.style.width = "4.5em"; st.placeholder = "0";
  st.value = a.startNachH ? a.startNachH : ""; st.setAttribute("aria-label", "startet später um Stunden");
  st.addEventListener("input", () => { const v = parseFloat(String(st.value).replace(",", ".")); a.startNachH = v > 0 ? Math.min(48, v) : 0; geaendert(true); });
  lst.append(st, el("span", "ap-note", "h"));
  eigen.append(lst, infoKnopf("jeStart"));
  // AG-Dörfer als Liste (Dennis 13.11.2026): Dörfer, in denen der Spieler AGs baut, setzen dort die AG-Zahl wie von Hand
  const agl = el("details", "ap-agliste");
  agl.append(el("summary", null, "AG-Dörfer als Liste einfügen"));
  const agTa = el("textarea", "ap-ta klein");
  agTa.spellcheck = false; agTa.setAttribute("aria-label", "AG-Dörfer Angreifer " + (i + 1));
  agTa.placeholder = "Dörfer, in denen er AGs baut: je Zeile Koordinaten, mit oder ohne Namen, z. B. 512|488";
  const agN = el("input"); agN.type = "number"; agN.min = 1; agN.max = 99; agN.value = 4; agN.style.width = "4.5em";
  agN.setAttribute("aria-label", "AGs je Dorf Angreifer " + (i + 1));
  const agNote = el("span", "ap-note");
  const agB = knopf("übernehmen", () => {
    const r = K.parseKoordListe(agTa.value), n = Math.max(1, parseInt(agN.value, 10) || 4);
    const seine = new Map((ANALYSE[i] ? ANALYSE[i].dorfer : []).map(d => [d.xy, d]));
    let gesetzt = 0, schon = 0; const fremd = [];
    r.keys.forEach(k => {
      const d = seine.get(k);
      if (!d) { fremd.push(koord(k)); return; }
      if (d.units.snob >= n) { delete a.nobles[k]; schon++; return; }   // Übersicht hat schon so viele: die gilt
      a.nobles[k] = n; gesetzt++;
    });
    agNote.textContent = (r.keys.length ? gesetzt + (gesetzt === 1 ? " Dorf" : " Dörfer") + " auf " + n + " AGs gesetzt" : "Keine Koordinaten gefunden") +
      (schon ? ", " + schon + " haben laut Übersicht schon so viele" : "") +
      (fremd.length ? ", nicht in seiner Truppenübersicht: " + fremd.slice(0, 8).join(", ") + (fremd.length > 8 ? " …" : "") : "");
    if (gesetzt || schon) { agTa.value = ""; attAnalyse(i); geaendert(); }
  }, "tw");
  const agRow = el("div", "ap-row");
  agRow.append(el("span", "ap-note", "AGs je Dorf (insgesamt)"), agN, agB, infoKnopf("agListe"), agNote);
  agl.append(agTa, agRow, hilfeFeld("agListe"));
  // Off-Dörfer als Liste mit Standard-Off (Dennis 14.11.2026 00:22)
  const ofl = el("details", "ap-agliste");
  ofl.append(el("summary", null, "Off-Dörfer als Liste (ohne Truppenübersicht, Standard-Off)"));
  const ofTa = el("textarea", "ap-ta klein");
  ofTa.spellcheck = false; ofTa.value = a.offListe || ""; ofTa.setAttribute("aria-label", "Off-Dörfer als Liste Angreifer " + (i + 1));
  ofTa.placeholder = "Dörfer, aus denen er Offs schickt: je Zeile Koordinaten, mit oder ohne Namen, z. B. 512|488";
  ofTa.addEventListener("input", () => { a.offListe = ofTa.value; attAnalyse(i); geaendert(); });
  const ofRow = el("div", "ap-row");
  ofRow.append(el("span", "ap-note", "Je Dorf: alle Äxte, alle LKav, alle Rammen, 1 Späher. Nur Offs, keine AGs, keine Fakes."), infoKnopf("offListe"));
  ofl.append(ofTa, ofRow, hilfeFeld("offListe"));
  if ((a.offListe || "").trim()) ofl.open = true;
  const out = el("div");
  out.id = "att-out-" + i;
  // Truppen unterwegs (Dennis 03.12.2026 11:42): Befehlsübersicht und Anteil, der lebend zurückkommt
  const detB = el("details"), sB = el("summary", null, "Truppen unterwegs: Befehlsübersicht (optional)");
  const taB = el("textarea", "ap-ta klein");
  taB.spellcheck = false; taB.value = a.befehle || "";
  taB.placeholder = "Übersichten › Befehle, Strg+A, kopieren, hier einfügen";
  taB.setAttribute("aria-label", "Befehlsübersicht Angreifer " + (i + 1));
  // „heute um“ und „morgen um“ gelten ab dem Einfügen, nicht ab dem Neuladen der Seite
  taB.addEventListener("input", () => { a.befehle = taB.value; a.befehleZeit = Date.now(); attAnalyse(i); geaendert(); });
  const lP = el("label"), nP = el("input");
  nP.type = "number"; nP.min = 0; nP.max = 100; nP.className = "ap-n"; nP.style.width = "4.5em";
  nP.value = a.rueckProzent != null ? a.rueckProzent : 0;
  nP.setAttribute("aria-label", "Prozent der Truppen laufender Angriffe, die lebend zurückkommen, Angreifer " + (i + 1));
  nP.addEventListener("input", () => { const v = parseInt(nP.value, 10); a.rueckProzent = isNaN(v) ? 0 : Math.max(0, Math.min(100, v)); attAnalyse(i); geaendert(); });
  lP.append(el("span", "ap-note", "Truppen laufender Angriffe kommen lebend zurück:"), nP, el("span", "ap-note", "%"));
  const zB = el("div", "ap-row");
  zB.append(lP, infoKnopf("rueckProzent"), infoKnopf("befehle"));
  detB.append(sB, zB, hilfeFeld("rueckProzent"), hilfeFeld("befehle"), taB);
  if ((a.befehle || "").trim()) detB.open = true;
  box.append(kopf, ta, detB, det1, ofl, eigen, hilfeFeld("jeClean"), hilfeFeld("jeFake"), hilfeFeld("jeRammen"), hilfeFeld("jeStark"), agl, out);
  return box;
}
function attsBauen() {
  const box = $("atts");
  box.replaceChildren();
  // nach dem Entfernen eines Angreifers keine Auswertung über das Listenende hinaus (Dennis 13.11.2026 08:04: sonst brach der
  // Aufbau der AG-Ziele an der übrig gebliebenen Auswertung ab, „als AG-Ziele hinzufügen“ schien nichts zu tun)
  ANALYSE.length = S.atts.length;
  fensterJeBauen();
  S.atts.forEach((a, i) => { box.append(attBlock(i)); attAnalyse(i); });
  fakeSperreAnwenden();
}
function attAnalyse(i) {
  const out = $("att-out-" + i);
  if (!out) return;
  const a = S.atts[i];
  if (!a.text.trim() && !(a.offListe || "").trim()) { ANALYSE[i] = null; fensterJeTitel(i); out.replaceChildren(el("p", "ap-note", "Noch keine Übersicht und keine Off-Dorfliste eingefügt.")); return; }
  // Dörfertabelle bleibt beim Neuaufbau so stehen, wie sie war: auf- oder zugeklappt, gleicher Scrollstand, gleiche Höhe auf dem
  // Bildschirm, Fokus auf demselben Feld (Dennis 03.12.2026 12:48: Häkchen bei den AGs klappte die Tabelle zu)
  const altDet = out.querySelector(".ap-dorfdet"), altSc = altDet && altDet.querySelector(".ap-scroll");
  const lage = altDet ? {y: altDet.getBoundingClientRect().top, oben: altSc ? altSc.scrollTop : 0, links: altSc ? altSc.scrollLeft : 0} : null;
  const fokus = out.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
  const A = analysieren(i);
  fensterJeTitel(i);
  $("att-titel-" + i).textContent = "Angreifer " + (i + 1) + ": " + A.name + (A.points ? " (" + nf.format(A.points) + " P)" : "");
  const box = el("div");
  const offs = A.dorfer.filter(d => d.c.isOff).length, knapp = A.dorfer.filter(d => d.c.knapp).length, nVorlage = A.dorfer.filter(d => d.vorlage).length;
  const ags = A.dorfer.reduce((s, d) => s + agZahl(a, d), 0), agDorf = A.dorfer.filter(d => agZahl(a, d) > 0).length;
  const sum = el("div", "ap-sum");
  [["Dörfer", A.dorfer.length], ["Offs" + (nVorlage ? ", davon " + nVorlage + " aus der Liste" : ""), offs], ["knapp", knapp], ["AGs", ags + " in " + agDorf + " Dörfern"]]
    .forEach(([t, v]) => { const d = el("div"); d.append(el("b", null, String(v)), document.createTextNode(" " + t)); sum.append(d); });
  box.append(sum);
  const meld = [];
  A.r.errors.forEach(e => meld.push(["warn", e]));
  A.r.warnings.forEach(e => meld.push(["", e]));
  if (A.fehlt.length) meld.push(["warn", A.fehlt.length + " Dörfer fehlen in den Weltdaten (neu oder Koordinate falsch): " + A.fehlt.slice(0, 8).join(", ")]);
  if (A.fremd.length) meld.push(["", "Laut Weltdaten gehören " + A.fremd.length + " Dörfer einem anderen Spieler (frisch geadelt?): " + A.fremd.slice(0, 8).join(", ")]);
  if (A.aus) meld.push([A.auswahlFehlt.length ? "warn" : "", "Dorfauswahl: " + A.aus.keys.length + " Dörfer" +
    (A.auswahlFehlt.length ? ", nicht in der Übersicht: " + A.auswahlFehlt.slice(0, 8).join(", ") : "")]);
  if (A.own && A.own.fehler.length) A.own.fehler.forEach(f => meld.push(["warn", f]));
  if (A.liste) {
    if (nVorlage) meld.push(["", nVorlage + (nVorlage === 1 ? " Off-Dorf" : " Off-Dörfer") + " aus der Liste mit Standard-Off (alle Äxte, alle LKav, alle Rammen, 1 Späher). " +
      "„" + K.VORLAGE_ALLE + "“ steht nur im Workbench-Export (in DS-Ultimate über den Workbench-Import einlesen), im DS-Ultimate-JSON stehen 0; ob der Versammlungsplatz „" + K.VORLAGE_ALLE + "“ übernimmt, bitte an einem Befehl prüfen."]);
    if (!A.liste.keys.length) meld.push(["warn", "Off-Dorfliste: keine Koordinaten gefunden."]);
    if (A.vorlageFehlt.length) meld.push(["warn", "Off-Dorfliste: " + A.vorlageFehlt.length + " Dörfer fehlen in den Weltdaten: " + A.vorlageFehlt.slice(0, 8).join(", ")]);
    if (A.vorlageSchon.length) meld.push(["", "Off-Dorfliste: " + A.vorlageSchon.length + " Dörfer stehen auch in der Truppenübersicht, dort gelten die Truppen der Übersicht: " + A.vorlageSchon.slice(0, 8).join(", ")]);
  }
  // AG-Zahlen von Hand (Dennis 12.11.2026): sie gelten statt der Übersicht und bleiben im Browser, auch nach neuem Einfügen;
  // deshalb sichtbar machen, mit Zurücksetzen
  const hand = A.dorfer.filter(d => a.nobles[d.xy] != null && a.nobles[d.xy] !== d.units.snob);
  if (hand.length) {
    const mehr = hand.reduce((n, d) => n + a.nobles[d.xy] - d.units.snob, 0);
    meld.push(["warn", hand.length + (hand.length === 1 ? " Dorf" : " Dörfer") + " mit AG-Zahl von Hand statt aus der Übersicht" +
      (mehr > 0 ? ", zusammen " + mehr + " AGs mehr (noch zu bauen)" : mehr < 0 ? ", zusammen " + (-mehr) + " AGs weniger" : "") + ": " +
      hand.slice(0, 6).map(d => d.name + " " + a.nobles[d.xy] + " statt " + d.units.snob).join(", ") + (hand.length > 6 ? " …" : ""), "agHand"]);
  }
  if (A.rueck) {
    const R = A.rueck, ig = R.ignoriert, mitAG = A.dorfer.filter(d => d.rueck && d.rueck.units.snob > 0);
    const agZ = mitAG.reduce((n, d) => n + d.rueck.units.snob, 0);
    if (!R.n) meld.push(["warn", "Befehlsübersicht: keine Befehle erkannt (Übersichten › Befehle, ganze Seite kopieren)."]);
    else meld.push([R.doerfer ? "" : "warn", "Befehlsübersicht" + (a.befehleZeit ? " (eingefügt " + (t => t.slice(0, 6) + " " + t.slice(11, 16))(K.fmtZeit(a.befehleZeit)) + ")" : "") + ": " + R.n + " Befehle. " + (R.doerfer ? R.doerfer + (R.doerfer === 1 ? " Dorf bekommt Truppen zurück und schickt" : " Dörfer bekommen Truppen zurück und schicken") +
      " Offs und AGs erst danach" + (agZ ? " (" + agZ + " AGs zurück)" : "") + ", Spalte „zurück ab“." : "Keine Rückkehr zählt für Offs und AGs.") +
      (ig.klein ? " Nicht gezählt: " + ig.klein + " kleine (Fakes, Späher, verbrauchtes AG)" : "") + (ig.schon ? ", " + ig.schon + " schon zurück" : "") +
      (ig.unterstuetzung ? ", " + ig.unterstuetzung + " Unterstützungen" : "") + (ig.ohneTruppen ? ", " + ig.ohneTruppen + " ohne Truppenzahlen" : "") + "."]);
    if (R.ohneDorf.length) meld.push(["warn", "Befehlsübersicht: Rückkehr in Dörfer, die nicht in der Truppenübersicht stehen: " + R.ohneDorf.slice(0, 8).join(", ")]);
    // Truppenübersicht älter als die Befehlsübersicht: was dazwischen losgeschickt wurde, steht in beiden und zählt doppelt
    const zk = ms => { const t = K.fmtZeit(ms); return t.slice(0, 6) + " " + t.slice(11, 16); };
    if (a.textZeit && a.befehleZeit && a.befehleZeit - a.textZeit > 10 * 60000)
      meld.push(["warn", "Truppenübersicht (eingefügt " + zk(a.textZeit) + ") ist älter als die Befehlsübersicht (" + zk(a.befehleZeit) +
        "): Truppen, die dazwischen losgeschickt wurden, zählen doppelt. Truppenübersicht neu einfügen."]);
    R.fehler.slice(0, 3).forEach(f => meld.push(["warn", "Befehlsübersicht: " + f]));
  }
  const agWeg = A.dorfer.filter(d => !d.vorlage && a.agAus && a.agAus[d.xy]);
  if (agWeg.length) {
    const n = agWeg.reduce((x, d) => x + agRoh(a, d), 0);
    meld.push(["warn", agWeg.length + (agWeg.length === 1 ? " Dorf" : " Dörfer") + " ohne AGs eingeplant (" + n + " AGs bleiben draußen): " +
      agWeg.slice(0, 6).map(d => d.name).join(", ") + (agWeg.length > 6 ? " …" : ""), "agWeg"]);
  }
  if (meld.length) {
    const ul = el("ul", "ap-list");
    meld.forEach(([c, t, art]) => {
      const li = el("li", c, t);
      if (art === "agHand") li.append(" ", knopf("alle auf die Übersicht zurücksetzen", () => { hand.forEach(d => { delete a.nobles[d.xy]; }); attAnalyse(i); geaendert(); }, "tw"));
      if (art === "agWeg") li.append(" ", knopf("alle wieder einplanen", () => { agWeg.forEach(d => { delete a.agAus[d.xy]; }); attAnalyse(i); geaendert(); }, "tw"));
      ul.append(li);
    });
    box.append(ul);
  }
  // Tabelle: Offs, knappe Offs, AG-Dörfer und alle übrigen
  const ausSet = A.aus ? new Set(A.aus.keys) : null;
  // Jede Spalte sortierbar, Standard Dorfname A bis Z; die gewählte Sortierung bleibt je Angreifer (Dennis 12.11.2026)
  const sv = (el0, v) => { const td = el0.closest("td"); if (td) td.dataset.v = v; };     // Wert nach Änderung nachführen
  const rows = A.dorfer.map(d => {
    const cOff = el("input"); cOff.type = "checkbox"; cOff.checked = offEingeplant(a, d);
    if (d.vorlage) {
      // Off-Dorf aus der Liste (Standard-Off): nur Off, Truppen unbekannt
      cOff.title = "Standard-Off aus der Liste einplanen";
      cOff.addEventListener("change", () => { a.useOff[d.xy] = cOff.checked; sv(cOff, cOff.checked ? 1 : 0); geaendert(true); });
      return [[d.name], [koord(d.xy), "num", d.xy], ["Standard-Off", null, d.c.offPop], ["alle", null, d.units.ram], ["Off (Liste)", null, 3], ["", null, null],
              [cOff, null, cOff.checked ? 1 : 0], ["–", null, 0], ["–", null, 0], ["–", null, null], ["immer", null, 1], ["", null, null]];
    }
    cOff.title = "als Off einplanen";
    cOff.addEventListener("change", () => { a.useOff[d.xy] = cOff.checked; sv(cOff, cOff.checked ? 1 : 0); geaendert(true); });
    const nAG = el("input", "ap-n"); nAG.type = "number"; nAG.min = 0; nAG.max = 99; nAG.value = agRoh(a, d);
    nAG.title = "AGs, die bis zum Abschicken im Dorf stehen";
    // Häkchen vor der Zahl (Dennis 02.12.2026 17:56): aus heißt, alle AGs dieses Dorfs bleiben draußen
    const weg = !!(a.agAus && a.agAus[d.xy]);
    const cAG = el("input"); cAG.type = "checkbox"; cAG.checked = !weg;
    cAG.title = "AGs aus diesem Dorf einplanen; aus: alle AGs dieses Dorfs bleiben draußen";
    cAG.setAttribute("aria-label", "AGs aus " + d.name + " einplanen");
    cAG.style.visibility = agRoh(a, d) > 0 || weg ? "" : "hidden";
    nAG.disabled = weg;
    cAG.addEventListener("change", () => {
      if (!a.agAus) a.agAus = {};
      if (cAG.checked) delete a.agAus[d.xy]; else a.agAus[d.xy] = true;
      attAnalyse(i); geaendert();
    });
    // von Hand abweichend von der Übersicht: markiert, mit Hinweis „noch N bauen“ und Zurücksetzen (Dennis 12.11.2026)
    const agZelle = el("span", "ap-agzelle"), agInfo = el("span", "ap-note");
    const agMarkieren = () => {
      const h = a.nobles[d.xy] != null && a.nobles[d.xy] !== d.units.snob;
      nAG.classList.toggle("ap-hand", h);
      agInfo.replaceChildren();
      if (!h) return;
      const diff = a.nobles[d.xy] - d.units.snob;
      agInfo.append(" Übersicht " + d.units.snob + (diff > 0 ? ", noch " + diff + " bauen " : " "));
      const r = knopf("zurücksetzen", () => { delete a.nobles[d.xy]; nAG.value = d.units.snob; sv(nAG, d.units.snob); agMarkieren(); attAnalyse(i); geaendert(); }, "tw ap-klein");
      r.title = "AG-Zahl wieder aus der Übersicht nehmen (" + d.units.snob + ")";
      agInfo.append(r);
    };
    nAG.addEventListener("input", () => {
      const v = parseInt(nAG.value, 10); a.nobles[d.xy] = isNaN(v) ? 0 : Math.max(0, v); sv(nAG, a.nobles[d.xy]);
      cAG.style.visibility = a.nobles[d.xy] > 0 || weg ? "" : "hidden";
      agMarkieren(); geaendert();
    });
    // Häkchen und Zahl bleiben an ihrer Stelle rechts, auch wenn der Hinweis erscheint; „zurücksetzen“ steht links davon, nie
    // dort, wo eben noch der Pfeil zum Erhöhen war (Dennis 03.12.2026 12:41 und 12:42)
    agZelle.append(agInfo, cAG, nAG);
    if (weg) agZelle.classList.add("ap-agweg");
    agMarkieren();
    // Zustimmungs-Paladin im Dorf (Dennis 12.11.2026): vom Spieler festgelegt, steht im Dorf und läuft nicht mit; jeder ganze
    // Train aus diesem Dorf braucht dann nur 3 AGs
    if (!a.pala) a.pala = {};
    const cPala = el("input"); cPala.type = "checkbox"; cPala.checked = !!a.pala[d.xy];
    cPala.title = "Zustimmungs-Paladin steht in diesem Dorf: 3er-Trains";
    cPala.addEventListener("change", () => { if (cPala.checked) a.pala[d.xy] = true; else delete a.pala[d.xy]; sv(cPala, cPala.checked ? 1 : 0); geaendert(true); });
    const status = d.c.isOff ? "Off" : d.c.knapp ? "knapp" : d.c.offPop > 0 && d.c.offPop >= 3000 ? "zu klein" : "Deff";
    const rang = {Off: 3, knapp: 2, "zu klein": 1, Deff: 0}[status];
    const fehlt = d.c.isOff ? "" : (d.c.fehltBH ? nf.format(d.c.fehltBH) + " BH" : "") + (d.c.fehltRammen ? (d.c.fehltBH ? ", " : "") + d.c.fehltRammen + " Rammen" : "");
    const imAus = ausSet ? ausSet.has(d.xy) : true;
    return [[d.name], [koord(d.xy), "num", d.xy], [nf.format(d.c.offPop), "num", d.c.offPop], [nf.format(d.units.ram), "num", d.units.ram],
            [status, null, rang], [fehlt ? "fehlen " + fehlt : "", null, fehlt ? d.c.fehltBH + d.c.fehltRammen * 5 : null],
            [cOff, null, cOff.checked ? 1 : 0], [agZelle, null, agZahl(a, d)], [cPala, null, cPala.checked ? 1 : 0], [d.c.fakeMin != null ? nf.format(d.c.fakeMin) : "?", "num", d.c.fakeMin],
            [ausSet ? (imAus ? "ja" : "nein") : "alle", null, imAus ? 1 : 0], zurueckZelle(d)];
  });
  const det = el("details", "ap-dorfdet"), sm = el("summary", null, "Dörfer (" + A.dorfer.length + "), AG-Anzahl und Offs anpassen");
  const sc = el("div", "ap-scroll");
  const sortWahl = a.sortDorf && a.sortDorf.col >= 0 && a.sortDorf.col < 12 ? a.sortDorf : {col: 0, dir: "asc"};
  const tab = table([["Dorf", null, "text"], ["Koord.", "num", true], ["Off-BH", "num", true], ["Rammen", "num", true], ["Einordnung", null, true], ["Fehlt", null, true],
                     ["Off", null, true], ["AGs", null, true], ["AG-Pala", null, true], ["Fakelimit", "num", true], ["Auswahl", null, true], ["zurück ab", null, true]], rows, {sort: sortWahl.col, dir: sortWahl.dir});
  const merken = () => setTimeout(() => {
    const ths = [...tab.tHead.rows[tab.tHead.rows.length - 1].cells], col = ths.findIndex(c => c.hasAttribute("aria-sort"));
    if (col >= 0) { a.sortDorf = {col, dir: ths[col].getAttribute("aria-sort") === "ascending" ? "asc" : "desc"}; speichern(); }
  }, 0);
  tab.tHead.addEventListener("click", merken);
  tab.tHead.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") merken(); });
  sc.append(tab);
  det.append(sm, el("p", "ap-note", "„Off“: als Off einplanen (vorausgewählt: Offs und knappe Offs). „AGs“: Häkchen aus nimmt alle AGs dieses Dorfs aus dem Plan; die Zahl ist die Anzahl, die bis zum Abschicken im Dorf steht, gezielt je Dorf anpassen. „AG-Pala“: Zustimmungs-Paladin steht in diesem Dorf (du legst fest, wo; er bleibt dort und läuft nicht mit), dann schickt das Dorf 3er-Trains, weil 3 AGs reichen. Nur bei ganzen Trains."), sc);
  const offen = DORF_OFFEN.get(a);
  det.open = offen != null ? offen : A.dorfer.length <= 80;
  det.addEventListener("toggle", () => DORF_OFFEN.set(a, det.open));
  box.append(det);
  out.replaceChildren(box);
  if (lage) {
    sc.scrollTop = lage.oben; sc.scrollLeft = lage.links;
    const dy = det.getBoundingClientRect().top - lage.y;
    if (Math.abs(dy) >= 1) scrollBy(0, dy);
  }
  if (fokus) { const f = [...out.querySelectorAll("[aria-label]")].find(e => e.getAttribute("aria-label") === fokus); if (f) f.focus({preventScroll: true}); }
}

/* ---------- 3. Ziele: AG-Ziele und Fakeziele (Fakeziele seit 10.11.2026, Dennis) ---------- */
const attName = i => ANALYSE[i] && ANALYSE[i].name ? ANALYSE[i].name : "Angreifer " + (i + 1);
/** Zieltabelle neu aufbauen, ohne an den Anfang zu springen (Dennis 13.11.2026): Scrollstand und Sortierung bleiben. */
function tabelleErsetzen(box, sc) {
  const alt = box.querySelector(".ap-scroll"), oben = alt ? alt.scrollTop : 0, links = alt ? alt.scrollLeft : 0, seiteY = scrollY;
  const ths = alt ? [...alt.querySelectorAll("thead tr:last-child th")] : [];
  const sp = ths.findIndex(c => c.hasAttribute("aria-sort"));
  const dir = sp >= 0 && ths[sp].getAttribute("aria-sort") === "ascending" ? "asc" : "desc";
  box.replaceChildren(sc);
  const t = sc.querySelector("table");
  if (t && sp >= 0 && t.tHead && sp < t.tHead.rows[t.tHead.rows.length - 1].cells.length) sortTable(t, sp, dir);
  sc.scrollTop = oben; sc.scrollLeft = links;
  if (scrollY !== seiteY) scrollTo(scrollX, seiteY);
}
/** zieleZuordnen für eine Zielart, unabhängig davon, welche Art oben gewählt ist (Karte) */
function mitArt(art, f) { const z = S.zart; S.zart = art; try { return f(); } finally { S.zart = z; } }
/** Liste oder Spieler als AG-Ziele einem Angreifer zuordnen (Dennis 13.11.2026), auch schon vorhandene Ziele. */
function zieleZuordnen(keys) {
  if (S.zart === "fake" || S.zielFuer == null || S.zielFuer === "") return "";
  const i = +S.zielFuer;
  if (!(i >= 0 && i < S.atts.length)) return "";
  const ks = new Set(keys);
  let n = 0;
  (S.zart === "off" ? S.offZiele : S.ziele).forEach(z => { if (ks.has(z.xy)) { z.assignee = i; n++; } });
  if (!n) return "";
  if (S.zart !== "off") S.zmodus = "je";
  geaendert();
  return ", " + n + (n === 1 ? " Ziel" : " Ziele") + " für " + attName(i);
}
/** art "ag", "off" oder "fake". Ein Dorf steht nur in einer Liste: als AG-Ziel wandert es aus den Off- und Fakezielen,
    als Off-Ziel aus den Fakezielen (ein AG-Ziel bleibt AG-Ziel), als Fakeziel bleiben AG- und Off-Ziele, was sie sind
    (Off-Ziele bekommen keine Fakes, Dennis 14.11.2026 4b). */
function zieleHinzu(keys, quelle, art) {
  const ag = new Set(S.ziele.map(z => z.xy)), oz = new Set(S.offZiele.map(z => z.xy)), fk = new Set(S.fakeHaupt);
  let neu = 0, unbekannt = 0, verschoben = 0, schonAg = 0, schonOff = 0;
  keys.forEach(k => {
    if (art === "fake" ? fk.has(k) : art === "off" ? oz.has(k) : ag.has(k)) return;
    if (!dorf(k)) { unbekannt++; return; }
    if (art === "fake") {
      if (ag.has(k)) { schonAg++; return; }
      if (oz.has(k)) { schonOff++; return; }
      S.fakeHaupt.push(k); fk.add(k); neu++;
    } else if (art === "off") {
      if (ag.has(k)) { schonAg++; return; }
      if (fk.has(k)) { fk.delete(k); verschoben++; }
      S.offZiele.push({xy: k, n: 1, assignee: null}); oz.add(k); neu++;
    } else {
      if (fk.has(k)) { fk.delete(k); verschoben++; }
      if (oz.has(k)) { oz.delete(k); verschoben++; }
      S.ziele.push({xy: k, assignee: null}); ag.add(k); neu++;
    }
  });
  if (verschoben) { S.fakeHaupt = S.fakeHaupt.filter(k => fk.has(k)); S.offZiele = S.offZiele.filter(z => oz.has(z.xy)); }
  geaendert();
  const was = {fake: ["neues Fakeziel", "neue Fakeziele"], off: ["neues Off-Ziel", "neue Off-Ziele"], ag: ["neues AG-Ziel", "neue AG-Ziele"]}[art] || ["neues AG-Ziel", "neue AG-Ziele"];
  return quelle + ": " + neu + " " + (neu === 1 ? was[0] : was[1]) +
    (verschoben ? ", davon " + verschoben + " aus " + (art === "off" ? "den Fakezielen" : "den Off- und Fakezielen") : "") + (schonAg ? ", " + schonAg + " schon AG-Ziel" : "") +
    (schonOff ? ", " + schonOff + " schon Off-Ziel" : "") + (unbekannt ? ", " + unbekannt + " nicht in den Weltdaten" : "");
}
/* Über der Spalte „Offs“ bzw. „Fakes“ die Zahl für alle Dörfer oder alle Dörfer eines Besitzers setzen (Dennis 18.11.2026 23:47). */
function sammelZeile(box, was, keys, setzen, start, min, aus) {
  box.replaceChildren();
  if (!keys.length) return;
  const n = el("input", "ap-n"); n.type = "number"; n.min = min; n.max = 20; n.value = start; n.style.width = "4em";
  n.setAttribute("aria-label", was + " je Dorf für alle");
  const sel = el("select"); sel.setAttribute("aria-label", "Besitzer");
  sel.append(Object.assign(el("option", null, "alle Besitzer"), {value: ""}));
  const je = new Map();
  keys.forEach(k => { const d = dorf(k); if (d) je.set(d.p, (je.get(d.p) || 0) + 1); });
  if (je.size > 1) [...je].sort((a, b) => b[1] - a[1]).forEach(([p, c]) => sel.append(Object.assign(el("option", null, spielerName(p) + " (" + c + ")"), {value: String(p)})));
  sel.hidden = je.size < 2;
  const b = el("button", "tw", "setzen"); b.type = "button"; b.disabled = !!aus;
  b.title = aus || was + " je Dorf für alle Dörfer der Liste (oder des gewählten Besitzers) setzen";
  b.addEventListener("click", () => {
    const v = Math.max(min, Math.min(20, Math.round(+n.value || 0))), p = sel.value === "" ? null : +sel.value;
    setzen(keys.filter(k => { const d = dorf(k); return p == null || (d && d.p === p); }), v);
    geaendert();
  });
  box.append(el("span", "ap-note", was + " je Dorf"), n, sel, b);
}
/* Einzelne Spieler aus der Liste entfernen (Dennis 18.11.2026 23:52): je Besitzer ein Knopf „Name (Dörfer) ×“. */
function spielerZeile(box, keys, entfernen) {
  box.replaceChildren();
  const je = new Map();
  keys.forEach(k => { const d = dorf(k); if (d) je.set(d.p, (je.get(d.p) || 0) + 1); });
  if (!je.size) return;
  box.append(el("span", "ap-note", "Spieler entfernen:"));
  [...je].sort((a, b) => b[1] - a[1]).forEach(([p, c]) => {
    const name = spielerName(p), b = el("button", "tw", name + " (" + c + ") ×"); b.type = "button";
    b.title = "Alle " + c + " Dörfer von " + name + " aus dieser Liste entfernen";
    b.addEventListener("click", () => { entfernen(new Set(keys.filter(k => { const d = dorf(k); return d && d.p === p; }))); geaendert(); });
    box.append(b);
  });
}
/** Ergebnis der letzten Rechnung je Ziel (Koordinate): Zahl der Befehle einer Art. */
const imPlan = kind => {
  if (!ERG || !ERG.a) return null;
  const r = ERG.b && S.wahlKnapp === "weniger_ziele" ? ERG.b : ERG.a, m = new Map();
  r.items.forEach(it => { if (it.kind === kind) { const k = it.t.x * 1000 + it.t.y; m.set(k, (m.get(k) || 0) + 1); } });
  return m;
};
/** Off-Ziele (Dennis 14.11.2026 00:33): Zahl der Offs je Ziel (1b) und Zuordnung zu einem Angreifer. */
function offZieleBauen() {
  const box = $("offziel-tab");
  $("offziel-zahl").textContent = S.offZiele.length ? S.offZiele.length + " Dörfer, " + S.offZiele.reduce((n, z) => n + (z.n || 1), 0) + " Offs" : "";
  $("offziel-leer").hidden = !S.offZiele.length;
  sammelZeile($("offziel-alle"), "Offs", S.offZiele.map(z => z.xy), (ks, v) => { const s0 = new Set(ks); S.offZiele.forEach(z => { if (s0.has(z.xy)) z.n = v; }); }, 2, 1);
  spielerZeile($("offziel-spieler"), S.offZiele.map(z => z.xy), weg => { S.offZiele = S.offZiele.filter(z => !weg.has(z.xy)); });
  if (!S.offZiele.length) { box.replaceChildren(el("p", "ap-note", "Keine Off-Ziele. Oben „Off-Ziele“ wählen und Dörfer hinzufügen.")); return; }
  const plan = imPlan("offziel");
  const offDorfer = [];
  ANALYSE.forEach((A, i) => { if (A && S.atts[i] && S.atts[i].rollen.off !== false) A.dorfer.forEach(d => { if (offEingeplant(S.atts[i], d)) offDorfer.push(d); }); });
  const rows = S.offZiele.map((z, n) => {
    const d = dorf(z.xy);
    const nah = d && offDorfer.length ? Math.min(...offDorfer.map(a => Math.hypot(a.x - d.x, a.y - d.y))) : null;
    const zahl = el("input", "ap-n"); zahl.type = "number"; zahl.min = 1; zahl.max = 20; zahl.value = z.n || 1;
    zahl.setAttribute("aria-label", "Offs auf " + koord(z.xy));
    zahl.addEventListener("input", () => { const v = parseInt(zahl.value, 10); z.n = isNaN(v) ? 1 : Math.max(1, Math.min(20, v)); $("offziel-zahl").textContent = S.offZiele.length + " Dörfer, " + S.offZiele.reduce((s0, x) => s0 + (x.n || 1), 0) + " Offs"; geaendert(true); });
    const sel = el("select");
    const o0 = el("option", null, "automatisch"); o0.value = ""; sel.append(o0);
    S.atts.forEach((a, i) => { if (a.rollen && a.rollen.off === false) return; const o = el("option", null, attName(i)); o.value = i; sel.append(o); });
    sel.value = z.assignee == null || ![...sel.options].some(o => o.value === String(z.assignee)) ? "" : String(z.assignee);
    sel.addEventListener("change", () => { z.assignee = sel.value === "" ? null : +sel.value; geaendert(true); });
    const x = el("button", "tw", "×"); x.type = "button"; x.title = "entfernen";
    x.addEventListener("click", () => { S.offZiele.splice(n, 1); geaendert(); });
    const ip = plan ? (plan.get(z.xy) || 0) : null;
    const ipZelle = [ip == null ? "–" : String(ip), "num" + (ip != null && ip < (z.n || 1) ? " ap-warn" : ""), ip];
    if (!d) return [[koord(z.xy), "num"], ["nicht in den Weltdaten"], [""], ["–", "num", 0], ["–", "num", null], [zahl, null, z.n || 1], ipZelle, [sel], [x]];
    return [[koord(z.xy), "num"], [d.name], [spielerName(d.p)], [nf.format(d.pts), "num", d.pts], [nah == null ? "–" : nf1.format(nah), "num", nah],
            [zahl, null, z.n || 1], ipZelle, [sel], [x]];
  });
  const sc = el("div", "ap-scroll");
  sc.append(table([["Koord.", "num"], ["Dorf"], ["Besitzer"], ["Punkte", "num", true], ["Nächstes Off-Dorf (Felder)", "num", true], ["Offs", null, true], ["im Plan", "num", true], ["Angreifer"], [""]], rows));
  tabelleErsetzen(box, sc);
}
/* Fakes je Fakeziel (Dennis 18.11.2026 23:47): Spalte „Fakes“ mit der gewünschten Zahl je Dorf (Standard: „Fakes je Zieldorf“ aus
   Abschnitt 1), darüber für alle setzen; „im Plan“ zeigt die Zahl der letzten Rechnung. Gilt für „je Fakeziel“, nicht für „je
   eigenem Dorf“. */
/** Dorf liegt unter „Fakeziele erst ab“ und bekommt keine Fakes (AG- und Off-Ziele ausgenommen, die laufen nicht hierüber). */
const unterFakeMin = xy => { const m = +S.cfg.fake_min_punkte || 0, d = m > 0 ? dorf(xy) : null; return !!d && d.pts < m; };
const fakeMinText = () => "unter " + nf.format(+S.cfg.fake_min_punkte || 0) + " Punkten, kein Fake";
const fakeZahl = k => S.fakeN[k] != null ? S.fakeN[k] : (S.cfg.fakes_per_village != null ? S.cfg.fakes_per_village : 2);
function fakeZieleBauen() {
  const box = $("fakeziel-tab");
  const herkunft = S.cfg.fake_modus === "herkunft";
  const klein = S.fakeHaupt.filter(unterFakeMin).length;
  $("fakeziel-zahl").textContent = S.fakeHaupt.length ? S.fakeHaupt.length + " Dörfer" + (herkunft ? "" : ", " + S.fakeHaupt.filter(k => !unterFakeMin(k)).reduce((s0, k) => s0 + fakeZahl(k), 0) + " Fakes" + (wellenAn() ? " je Tag" : "")) +
    (klein ? ", " + klein + " " + fakeMinText().replace("kein Fake", "ohne Fake") : "") : "";
  $("fakeziel-leer").hidden = !S.fakeHaupt.length;
  const ausText = herkunft ? "Fakes sind in Abschnitt 1 je eigenem Dorf eingestellt; die Zahl je Fakeziel gilt nur bei „je Fakeziel“." : "";
  sammelZeile($("fakeziel-alle"), wellenAn() ? "Fakes je Tag" : "Fakes", S.fakeHaupt.slice(), (ks, v) => { ks.forEach(k => { S.fakeN[k] = v; }); }, fakeZahl(S.fakeHaupt[0]), 0, ausText);
  spielerZeile($("fakeziel-spieler"), S.fakeHaupt.slice(), weg => { S.fakeHaupt = S.fakeHaupt.filter(k => !weg.has(k)); weg.forEach(k => { delete S.fakeN[k]; }); });
  if (!S.fakeHaupt.length) { box.replaceChildren(el("p", "ap-note", "Keine Fakeziele. Oben „Fakeziele“ wählen und Dörfer hinzufügen.")); return; }
  const plan = imPlan("fake"), tageImPlan = ERG && ERG.r && ERG.r.wellen ? ERG.r.wellen.length : 1;   // Fakewellen: Zahl je Tag
  const rows = S.fakeHaupt.map((k, n) => {
    const d = dorf(k);
    const x = el("button", "tw", "×"); x.type = "button"; x.title = "entfernen";
    x.addEventListener("click", () => { S.fakeHaupt.splice(n, 1); delete S.fakeN[k]; geaendert(); });
    const zahl = el("input", "ap-n"); zahl.type = "number"; zahl.min = 0; zahl.max = 20; zahl.value = fakeZahl(k); zahl.disabled = herkunft;
    zahl.setAttribute("aria-label", "Fakes auf " + koord(k)); if (herkunft) zahl.title = ausText;
    zahl.addEventListener("input", () => { const v = parseInt(zahl.value, 10); if (isNaN(v)) return; S.fakeN[k] = Math.max(0, Math.min(20, v));
      $("fakeziel-zahl").textContent = S.fakeHaupt.length + " Dörfer, " + S.fakeHaupt.reduce((s0, q) => s0 + fakeZahl(q), 0) + " Fakes" + (wellenAn() ? " je Tag" : ""); geaendert(true); });
    const ip = plan ? (plan.get(k) || 0) : null;
    const ipZelle = [ip == null ? "–" : String(ip), "num" + (ip != null && !herkunft && ip < fakeZahl(k) * tageImPlan ? " ap-warn" : ""), ip];
    if (unterFakeMin(k)) { zahl.disabled = true; zahl.title = fakeMinText(); }
    return d ? [[koord(k), "num"], [unterFakeMin(k) ? d.name + " (" + fakeMinText() + ")" : d.name], [spielerName(d.p)], [nf.format(d.pts), "num" + (unterFakeMin(k) ? " ap-warn" : ""), d.pts], [zahl, null, fakeZahl(k)], ipZelle, [x]]
             : [[koord(k), "num"], ["nicht in den Weltdaten"], [""], ["", "num", 0], [zahl, null, fakeZahl(k)], ipZelle, [x]];
  });
  const sc = el("div", "ap-scroll");
  sc.append(table([["Koord.", "num"], ["Dorf"], ["Besitzer"], ["Punkte", "num", true], [wellenAn() ? "Fakes je Tag" : "Fakes", null, true], ["im Plan", "num", true], [""]], rows));
  tabelleErsetzen(box, sc);
  fakeSperreAnwenden();
}
function zieleBauen() {
  const box = $("ziel-tab");
  const anz = (n, eins, mehr) => n ? n + " " + (n === 1 ? eins : mehr) : "";
  $("ziel-hint").textContent = [anz(S.ziele.length, "AG-Ziel", "AG-Ziele"), anz(S.offZiele.length, "Off-Ziel", "Off-Ziele"), anz(S.fakeHaupt.length, "Fakeziel", "Fakeziele")].filter(Boolean).join(" · ");
  $("ziel-zahl").textContent = S.ziele.length ? S.ziele.length + " Dörfer" : "";
  $("ziel-leer").hidden = !S.ziele.length;
  document.querySelectorAll('input[name="zart"]').forEach(r => { r.checked = r.value === S.zart; });
  const artName = S.zart === "fake" ? "Fakeziele" : S.zart === "off" ? "Off-Ziele" : "AG-Ziele";
  $("ziel-karte").textContent = artName + " auf der Karte auswählen";
  $("ziel-spieler-add").textContent = "alle Dörfer als " + artName;
  $("ziel-text-add").textContent = "als " + artName + " hinzufügen";
  // AG-Ziele direkt einem Angreifer zuordnen (Dennis 13.11.2026)
  const fuer = $("ziel-fuer");
  fuer.replaceChildren(Object.assign(el("option", null, "automatisch"), {value: ""}));
  const rolle = S.zart === "off" ? "off" : "ag";
  S.atts.forEach((a, i) => { if (a.rollen && a.rollen[rolle] === false) return; fuer.append(Object.assign(el("option", null, attName(i)), {value: String(i)})); });
  fuer.value = S.zielFuer != null && [...fuer.options].some(o => o.value === String(S.zielFuer)) ? String(S.zielFuer) : "";
  $("ziel-fuer-l").hidden = S.zart === "fake";
  fakeZieleBauen();
  offZieleBauen();
  document.querySelectorAll('input[name="zmodus"]').forEach(r => { r.checked = r.value === S.zmodus; });
  // Je Angreifer eigene Ziele: ein Kartenknopf je Angreifer mit AGs
  const je = $("ziel-karte-je");
  je.hidden = S.zmodus !== "je";
  if (!je.hidden) {
    je.replaceChildren(el("span", "ap-note", "Auf der Karte auswählen für:"));
    S.atts.forEach((a, i) => {
      if (a.rollen && a.rollen.ag === false) return;
      const b = el("button", "tw", ANALYSE[i] && ANALYSE[i].name ? ANALYSE[i].name : "Angreifer " + (i + 1));
      b.type = "button"; b.addEventListener("click", () => zurKarte("ag:" + i)); je.append(b);
    });
  }
  // Clean-Offs je AG-Ziel (Dennis 11.12.2026 01:13): leer heißt Richtwert aus den Einstellungen
  const cleanStd = () => Math.max(1, +S.cfg.clean_per_target || 1);
  sammelZeile($("ziel-alle"), "Clean-Offs", S.ziele.map(z => z.xy), (ks, v) => { const s0 = new Set(ks); S.ziele.forEach(z => { if (s0.has(z.xy)) z.clean = v; }); }, cleanStd(), 1);
  if (!S.ziele.length) { box.replaceChildren(el("p", "ap-note", "Noch keine AG-Ziele.")); return; }
  const agDorfer = [];
  ANALYSE.forEach((A, i) => { if (A && S.atts[i]) A.dorfer.forEach(d => { if (agZahl(S.atts[i], d) > 0) agDorfer.push(d); }); });
  const rows = S.ziele.map((z, n) => {
    const d = dorf(z.xy);                         // fehlt das Dorf in den Weltdaten, bleibt die Zeile trotzdem sichtbar
    const nah = d && agDorfer.length ? Math.min(...agDorfer.map(a => Math.hypot(a.x - d.x, a.y - d.y))) : null;
    const sel = el("select");
    const o0 = el("option", null, "automatisch"); o0.value = ""; sel.append(o0);
    S.atts.forEach((a, i) => { const o = el("option", null, ANALYSE[i] ? ANALYSE[i].name : "Angreifer " + (i + 1)); o.value = i; sel.append(o); });
    sel.value = z.assignee == null ? "" : z.assignee;
    // immer bedienbar (Dennis 17.12.2026 02:13): einen Angreifer wählen stellt die Verteilung auf „je Angreifer eigene Ziele“
    sel.addEventListener("change", () => {
      z.assignee = sel.value === "" ? null : +sel.value;
      if (z.assignee != null && S.zmodus !== "je") { S.zmodus = "je"; geaendert(); } else geaendert(true);
    });
    const x = el("button", "tw", "×"); x.type = "button"; x.title = "entfernen";
    x.addEventListener("click", () => { S.ziele.splice(n, 1); geaendert(); });
    const weit = nah != null && nah > W.snob_max_dist;
    const cn = el("input", "ap-n"); cn.type = "number"; cn.min = 1; cn.max = 10; cn.value = z.clean || ""; cn.placeholder = String(cleanStd());
    cn.title = "Clean-Offs für dieses Ziel; leer: Richtwert aus den Einstellungen (" + cleanStd() + ")";
    cn.setAttribute("aria-label", "Clean-Offs auf " + koord(z.xy));
    cn.addEventListener("change", () => { const v = parseInt(cn.value, 10); z.clean = isNaN(v) ? null : Math.max(1, Math.min(10, v)); cn.value = z.clean || ""; geaendert(true); });
    const cz = [cn, null, z.clean || cleanStd()];
    if (!d) return [[koord(z.xy), "num"], ["nicht in den Weltdaten"], [""], ["–", "num", 0], ["–", "num", null], cz, [sel], [x]];
    return [[koord(z.xy), "num"], [d.name], [spielerName(d.p)], [nf.format(d.pts), "num", d.pts],
            [nah == null ? "–" : nf1.format(nah), weit ? "num down" : "num", nah, weit ? "außerhalb der AG-Reichweite von " + W.snob_max_dist + " Feldern" : ""],
            cz, [sel], [x]];
  });
  const sc = el("div", "ap-scroll");
  sc.append(table([["Koord.", "num"], ["Dorf"], ["Besitzer"], ["Punkte", "num", true], ["Nächstes AG-Dorf (Felder)", "num", true], ["Clean-Offs", null, true], ["Angreifer"], [""]], rows));
  tabelleErsetzen(box, sc);
}

/* ---------- 4./5. Zeiten ---------- */
const SVG_TAG = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="1"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3"/></svg>';
const SVG_UHR = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.2V8l2.6 1.6"/></svg>';
const istGueltig = (art, text) => !text.trim() || (art === "tag" ? K.parseDatum(text) : K.parseUhrzeit(text)) !== null;

/* Auswahlfenster: immer nur eines offen, schließt bei Klick daneben und mit Esc. */
let POP = null;
function popZu(zurueck) {
  if (!POP) return;
  POP.el.remove();
  POP.btn.setAttribute("aria-expanded", "false");
  if (zurueck) POP.btn.focus();
  POP = null;
}
function popAuf(btn, inhalt) {
  const p = el("div", "ap-pop");
  p.setAttribute("role", "dialog");
  p.append(inhalt);
  document.body.append(p);
  POP = {el: p, btn};
  btn.setAttribute("aria-expanded", "true");
  const r = btn.getBoundingClientRect(), b = p.offsetWidth, h = p.offsetHeight;
  const links = Math.max(8, Math.min(r.right - b, document.documentElement.clientWidth - b - 8));
  const oben = r.bottom + h + 12 > window.innerHeight && r.top - h - 4 >= 8 ? r.top - h - 4 : r.bottom + 4;
  p.style.left = (links + window.scrollX) + "px";
  p.style.top = (oben + window.scrollY) + "px";
  p.querySelectorAll(".liste .an").forEach(x => { x.parentElement.scrollTop = x.offsetTop - 75; });
}
document.addEventListener("pointerdown", e => { if (POP && !POP.el.contains(e.target) && !POP.btn.contains(e.target)) popZu(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && POP) popZu(true); });

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
function knopf(text, klick, cls) {
  const b = el("button", cls || null, text);
  b.type = "button";
  b.addEventListener("click", klick);
  return b;
}
/** Kalender; zeigt den gewählten Tag, sonst den Bezugstag (Start bei einem Ende), sonst heute. Alles in Serverzeit. */
function kalender(wert, bezug, waehle) {
  const h = K.berlinParts(Date.now()), heute = Date.UTC(h.y, h.mo - 1, h.d);
  const g = K.parseDatum(wert), start = g || K.parseDatum(bezug) || {y: h.y, mo: h.mo};
  let y = start.y, mo = start.mo;
  const box = el("div");
  box.style.cssText = "display:grid; gap:6px";
  const zeichnen = () => {
    const blaettern = n => () => { const t = new Date(Date.UTC(y, mo - 1 + n, 1)); y = t.getUTCFullYear(); mo = t.getUTCMonth() + 1; zeichnen(); };
    const kopf = el("div", "mon");
    const zurueck = knopf("‹", blaettern(-1)), vor = knopf("›", blaettern(1));
    zurueck.setAttribute("aria-label", "Voriger Monat");
    vor.setAttribute("aria-label", "Nächster Monat");
    kopf.append(zurueck, el("span", null, MONATE[mo - 1] + " " + y), vor);
    const tage = el("div", "tage");
    ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach(t => tage.append(el("span", null, t)));
    const leer = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    for (let i = 0; i < leer; i++) tage.append(el("i"));
    for (let d = 1; d <= n; d++) {
      const t = Date.UTC(y, mo - 1, d);
      const cls = [g && g.y === y && g.mo === mo && g.d === d ? "an" : "", t === heute ? "heute" : "", t < heute ? "alt" : ""].join(" ").trim();
      tage.append(knopf(String(d), () => waehle(K.fmtDatum({y, mo, d})), cls));
    }
    const fuss = el("div", "fuss");
    fuss.append(knopf("Heute", () => waehle(K.fmtDatum(h))), knopf("Leeren", () => waehle("")));
    box.replaceChildren(kopf, tage, fuss);
  };
  zeichnen();
  return box;
}
/** Uhrzeit aus Spalten; übernimmt jede Wahl sofort ins Feld, „Fertig“ schließt. Mit ms auch Sekunden und Millisekunden. */
function uhrAuswahl(wert, mitMs, setze) {
  const t = K.parseUhrzeit(wert) || {h: 0, mi: 0, s: 0, ms: 0};
  const box = el("div");
  box.style.cssText = "display:grid; gap:6px";
  const spalten = el("div", "spalten");
  const spalte = (titel, n, k) => {
    const s = el("div"), liste = el("div", "liste");
    for (let i = 0; i < n; i++) {
      const b = knopf(String(i).padStart(2, "0"), () => {
        t[k] = i;
        liste.querySelectorAll(".an").forEach(x => x.classList.remove("an"));
        b.classList.add("an");
        setze(K.fmtUhrzeit(t, mitMs));
      }, t[k] === i ? "an" : "");
      liste.append(b);
    }
    s.append(el("b", null, titel), liste);
    spalten.append(s);
  };
  spalte("Std", 24, "h");
  spalte("Min", 60, "mi");
  if (mitMs) spalte("Sek", 60, "s");
  const fuss = el("div", "fuss");
  if (mitMs) {
    const l = el("label"), ms = el("input");
    ms.type = "number"; ms.min = 0; ms.max = 999; ms.value = t.ms;
    ms.addEventListener("input", () => { t.ms = Math.max(0, Math.min(999, Math.floor(+ms.value) || 0)); setze(K.fmtUhrzeit(t, mitMs)); });
    l.append(el("span", null, "ms "), ms);
    fuss.append(l);
  } else fuss.append(el("span"));
  fuss.append(knopf("Fertig", () => popZu(true)));
  box.append(spalten, fuss);
  return box;
}
/** Texteingabe mit Auswahlknopf. Beim Verlassen wird die Eingabe ins einheitliche Format gebracht. */
function zeitFeld(z, k, art, opt, geaendertFn) {
  const box = el("span", "ap-feld"), inp = el("input"), btn = el("button", "ap-pick");
  const beschr = opt.titel + " " + (art === "tag" ? "Tag" : "Uhrzeit");
  inp.type = "text"; inp.spellcheck = false; inp.autocomplete = "off"; inp.value = z[k] || "";
  inp.className = art === "tag" ? "tag" : "zeit" + (opt.ms ? " ms" : "");
  inp.inputMode = "numeric"; inp.title = beschr;
  inp.placeholder = art === "tag" ? (opt.bezug ? "wie Start" : "TT.MM.JJJJ") : (opt.ms ? "HH:MM:SS:mmm" : "HH:MM");
  inp.setAttribute("aria-label", beschr);
  const setze = v => {
    inp.value = v; z[k] = v;
    inp.classList.toggle("falsch", !istGueltig(art, v));
    geaendertFn();
  };
  inp.classList.toggle("falsch", !istGueltig(art, inp.value));
  inp.addEventListener("input", () => setze(inp.value));
  inp.addEventListener("change", () => {
    if (!inp.value.trim()) return;
    const w = art === "tag" ? K.parseDatum(inp.value) : K.parseUhrzeit(inp.value);
    if (w) setze(art === "tag" ? K.fmtDatum(w) : K.fmtUhrzeit(w, opt.ms));
  });
  btn.type = "button"; btn.innerHTML = art === "tag" ? SVG_TAG : SVG_UHR;
  btn.title = art === "tag" ? "Tag im Kalender wählen" : "Uhrzeit wählen";
  btn.setAttribute("aria-label", beschr + " wählen");
  btn.setAttribute("aria-expanded", "false");
  btn.addEventListener("click", () => {
    if (POP && POP.btn === btn) { popZu(true); return; }
    popZu();
    popAuf(btn, art === "tag"
      ? kalender(inp.value, opt.bezug ? opt.bezug() : "", v => { setze(v); popZu(true); })
      : uhrAuswahl(inp.value, opt.ms, setze));
  });
  box.append(inp, btn);
  return box;
}
/** Start und Ende eines Zeitraums, je mit eigenem Feld für Tag und Uhrzeit. */
function zeitraumFelder(z, opt, fn) {
  const box = el("div", "ap-zr");
  [["Start", "vonDatum", "vonZeit", null], ["Ende", "bisDatum", "bisZeit", () => z.vonDatum]].forEach(([titel, kd, kz, bezug]) => {
    const felder = el("div", "felder");
    const o = {ms: opt.ms, titel, bezug};
    // „jeden Tag“ (22.11.2026): nur die Uhrzeit, der Tag zählt nicht
    // „ab jetzt“ (Dennis 03.12.2026 12:00): Start ist der Zeitpunkt der Rechnung, rechts neben dem Start an- und abschaltbar
    if (titel === "Start" && z.abJetzt && !opt.ohneTag) felder.append(el("span", "ap-jedentag", "jetzt, beim Berechnen"));
    else felder.append(opt.ohneTag ? el("span", "ap-jedentag", "jeden Tag") : zeitFeld(z, kd, "tag", o, fn), zeitFeld(z, kz, "zeit", o, fn));
    if (titel === "Start" && !opt.ohneTag && opt.neu) {
      const j = el("button", "tw ap-klein" + (z.abJetzt ? " an" : ""), "ab jetzt");
      j.type = "button"; j.setAttribute("aria-pressed", String(!!z.abJetzt));
      j.title = z.abJetzt ? "Start wieder selbst eingeben" : "Start ist immer der Zeitpunkt, zu dem gerechnet wird";
      j.addEventListener("click", () => { z.abJetzt = !z.abJetzt; opt.neu(); fn(); });
      felder.append(j);
    }
    box.append(el("span", "wo", titel), felder);
  });
  return box;
}
/** Liste von Abschickzeiträumen mit „Zeitraum hinzufügen“ und „entfernen“. */
function zeitraumListe(box, zeilen, fn, opt) {
  const zeichnen = () => {
    const liste = el("div", "ap-zliste");
    zeilen.forEach((z, i) => {
      const zeile = el("div", "zeile");
      zeile.append(zeitraumFelder(z, {ms: !!(opt && opt.ms), ohneTag: !!(opt && opt.haken === "ankunft" && z.taeglich), neu: zeichnen}, fn));
      // Kopie als Vorlage für den nächsten Zeitraum, hinten angefügt (Dennis 10.11.2026)
      const kopie = knopf("kopieren", () => { popZu(); zeilen.push(Object.assign({}, z)); zeichnen(); fn(); }, "tw ap-kopie");
      kopie.title = "Diesen Zeitraum als weiteren Zeitraum hinzufügen";
      // Felder dieses Zeitraums leeren (Dennis 12.11.2026)
      const zurueck = knopf("zurücksetzen", () => { popZu(); Object.assign(z, leererZeitraum()); zeichnen(); fn(); }, "tw ap-zurueck-z");
      zurueck.title = "Diesen Zeitraum leeren";
      zeile.append(kopie, zurueck);
      let hk = null;
      if (opt && opt.haken) {
        hakenStandard(z, i, opt.haken);
        hk = el("div", "ap-haken");
        // Ankunft „jeden Tag“ (Dennis 22.11.2026 16:02): nur Uhrzeiten, nur für Fakes
        const arten = [["oa", "Offs und AGs"], ["fake", "Fakes"]].concat(opt.haken === "ankunft" ? [["taeglich", "jeden Tag"]] : []);
        arten.forEach(([k, t]) => {
          const lab = el("label"), c = el("input");
          c.type = "checkbox"; c.checked = !!z[k];
          c.setAttribute("aria-label", t + " in " + (opt.name || "Zeitraum") + " " + (i + 1));
          if (k === "oa" && z.taeglich) { c.disabled = true; lab.title = "„jeden Tag“ gilt nur für Fakes"; }
          if (k === "taeglich") lab.title = "Nur die Uhrzeit zählt, an jedem Tag; nur für Fakes";
          if (k === "fake" || k === "taeglich") c.dataset.fake = "1";
          c.addEventListener("change", () => {
            z[k] = c.checked;
            if (k === "taeglich") { if (c.checked) z.oa = false; zeichnen(); }
            fn();
          });
          lab.append(c, document.createTextNode(" " + t));
          hk.append(lab);
        });
      }
      if (zeilen.length > 1) zeile.append(knopf("entfernen", () => { popZu(); zeilen.splice(i, 1); zeichnen(); fn(); }, "tw"));
      if (hk) zeile.append(hk);                    // Häkchen in eigener Zeile unter Feldern und Knöpfen
      liste.append(zeile);
    });
    liste.append(knopf("Weiteren Zeitraum hinzufügen", () => { popZu(); zeilen.push(leererZeitraum()); zeichnen(); fn(); }, "tw"));
    box.replaceChildren(liste);
  };
  zeichnen();
}
function fensterNote(ziel, zeilen, leerText) {
  const f = K.fensterAusZeilen(zeilen);
  const text = fen => fen.map(x => K.fmtZeit(x[0]).slice(0, 16) + (x[1] - x[0] >= K.OFFEN_MS ? ", ohne Ende" : " bis " + K.fmtZeit(x[1]).slice(0, 16))).join(" · ");
  const teile = text(f.fenster);
  if (f.fehler.length || !teile || !zeilen.some(z => z.oa === false || z.fake === false)) {
    ziel.replaceChildren(el("span", f.fehler.length ? "ap-warn" : (teile ? "ap-ok" : null), f.fehler.length ? f.fehler.join("; ") : (teile || leerText)));
    return;
  }
  // Häkchen je Abschickzeitraum (19.11.2026): je Art getrennt
  ziel.replaceChildren();
  [["oa", "Offs und AGs"], ["fake", "Fakes"]].forEach(([k, t]) => {
    const z = text(K.fensterAusZeilen(zeilen, k).fenster), d = el("div");
    d.append(el("strong", null, t + ": "), el("span", z ? "ap-ok" : "ap-warn", z || (k === "fake" ? "kein Zeitraum, ohne Fakes" : "kein Zeitraum")));
    ziel.append(d);
  });
}
/* Je Angreifer eigene Zeiträume in Abschnitt 5; ohne eigene gelten die gemeinsamen. */
function fensterJeTitel(i) {
  const t = $("fen-titel-" + i);
  if (!t) return;
  const f = K.fensterAusZeilen(S.atts[i].fen);
  const eigen = f.fenster.length > 0 || f.fehler.length > 0;
  t.textContent = (ANALYSE[i] ? "Angreifer " + (i + 1) + ": " + ANALYSE[i].name : "Angreifer " + (i + 1)) + " · " +
    (eigen ? "eigene Zeiträume" : "gemeinsame Zeiträume");
}
function fensterJeBauen() {
  const box = $("fenster-je");
  box.replaceChildren();
  $("fen-je-an").checked = !!S.fenJe;
  box.hidden = !S.fenJe;
  if (!S.fenJe) return;
  S.atts.forEach((a, i) => {
    const det = el("details"), sum = el("summary"), titel = el("span"), note = el("div", "ap-note"), liste = el("div");
    titel.id = "fen-titel-" + i;
    sum.append(titel);
    const LEER = "Leer: gemeinsame Zeiträume von oben.";
    // Zurücksetzen: eigene Zeiträume dieses Angreifers löschen, danach gelten die gemeinsamen (Dennis 09.11.2026)
    const eigen = () => a.fen.some(z => !K.zeitraumAusFeldern(z).leer);
    const zurueck = el("button", "tw ap-zurueck", "Zurücksetzen");
    zurueck.type = "button"; zurueck.disabled = !eigen();
    zurueck.addEventListener("click", () => { a.fen = [leererZeitraum()]; fensterJeBauen(); attAnalyse(i); geaendert(true); });
    zeitraumListe(liste, a.fen, () => { fensterNote(note, a.fen, LEER); zurueck.disabled = !eigen(); attAnalyse(i); fensterJeTitel(i); geaendert(true); },
      {haken: "abschick", name: "Angreifer " + (i + 1) + ", Abschickzeitraum"});
    fensterNote(note, a.fen, LEER);
    det.append(sum, liste, note, zurueck);
    if (a.fen.some(z => !K.zeitraumAusFeldern(z).leer)) det.open = true;
    box.append(det);
    fensterJeTitel(i);
  });
}
$("fen-je-an").addEventListener("change", e => {
  S.fenJe = e.target.checked;
  fensterJeBauen();
  S.atts.forEach((a, i) => attAnalyse(i));
  geaendert(true);
});
function zeitFelderBauen() {
  ankSync();
  zeitraumListe($("ankunft-felder"), S.ankListe, () => { ankSync(); geaendert(true); }, {ms: true, haken: "ankunft"});
  zeitraumListe($("fenster-felder"), S.fen, () => { S.atts.forEach((a, i) => attAnalyse(i)); geaendert(true); },
    {haken: "abschick", name: "Abschickzeitraum"});
  fakeSperreAnwenden();
}
function zeitenBauen() {
  ankSync();
  const n = $("ankunft-note"), liste = S.ankListe.map((z, i) => Object.assign(K.zeitraumAusZeile(z, true), {nr: i + 1, oa: !!z.oa && !z.taeglich, fake: !!z.fake}));
  const belegt = liste.filter(a => !a.leer), mehr = belegt.length > 1;
  if (!belegt.length) n.replaceChildren(el("span", "ap-ok", "Leer: Ankunft ab jetzt, offen für die nächsten 48 Stunden, nie im Nachtbonus."));
  else {
    n.replaceChildren();
    belegt.forEach(a => {
      const z = el("div"), i = a.nr - 1;
      // Nummer wie die Zeile oben, Art aus den Häkchen (19.11.2026)
      if (mehr || !(a.oa && a.fake)) z.append(el("strong", a.oa || a.fake ? null : "ap-warn", a.nr + " (" + ankArt(a) + "): "));
      if (a.fehler) z.append(el("span", "ap-warn", a.fehler));
      else if (a.taeglich) {
        // „jeden Tag“ (22.11.2026): Uhrzeiten, Nachtbonus am Beispiel morgen
        const bsp = K.taeglichAm(a, Date.now(), 1), uhr = ms => K.fmtZeit(ms, true).slice(11);
        const teile = K.tagesTeile(W, bsp), gek = teile.length && K.nachtGekuerzt(bsp, teile);
        z.append(el("span", teile.length && !gek ? "ap-ok" : null, "jeden Tag " + uhr(bsp.from) + (bsp.to > bsp.from ? " bis " + uhr(bsp.to) + (a.bisMs < a.vonMs ? " (nächster Tag)" : "") : "")));
        if (!teile.length) z.append(el("div", "ap-alarm", "Achtung: liegt ganz im Nachtbonus (" + W.night.start_hour + " bis " + W.night.end_hour + " Uhr). Angriffe dürfen dort nie ankommen, so ist nichts planbar."));
        else if (gek) z.append(el("div", "ap-alarm", "Achtung: ragt in den Nachtbonus (" + W.night.start_hour + " bis " + W.night.end_hour + " Uhr), geplant wird nur " + teile.map(x => uhr(x.from).slice(0, 8) + " bis " + uhr(x.to).slice(0, 8)).join(" und ") + "."));
        z.append(el("div", "ap-note", "Tage: ab heute bis zum Ende der Abschickzeiträume plus längste Fake-Laufzeit, höchstens " + K.TAEGLICH_MAX_TAGE + " Tage. Nur für Fakes."));
      } else {
        const t = a.from === a.to ? "Zeitpunkt " + K.fmtZeit(a.from, true)
          : "Zeitraum " + K.fmtZeit(a.from, true) + " bis " + K.fmtZeit(a.to, true) + " (" + nf.format(Math.round((a.to - a.from) / 60000)) + " min)";
        // Ankünfte nie im Nachtbonus (Dennis 10.11.2026): deutlicher Hinweis, „bis 23:00:00“ heißt höchstens 22:59:59
        const teile = K.tagesTeile(W, a), gek = teile.length && K.nachtGekuerzt(a, teile);
        const nb = () => "Nachtbonus (" + W.night.start_hour + " bis " + W.night.end_hour + " Uhr)";
        const tt = x => K.fmtZeit(x.from).slice(0, 19) + " bis " + K.fmtZeit(x.to).slice(K.fmtZeit(x.from).slice(0, 10) === K.fmtZeit(x.to).slice(0, 10) ? 11 : 0, 19);
        z.append(el("span", teile.length && !gek ? "ap-ok" : null, t));
        // Zeitpunkt deutlich (Dennis 08.12.2026 14:51, 1a): Ende leer heißt nicht „offen“ wie bei den Abschickzeiträumen
        if (a.from === a.to) z.append(el("div", "ap-note", "Ende leer: alle Offs und AGs landen genau zu dieser Zeit. Für einen Zeitraum (etwa bis 23:00) ein Ende eintragen."));
        if (!teile.length) z.append(el("div", "ap-alarm", "Achtung: liegt ganz im " + nb() + ". Angriffe dürfen dort nie ankommen, so ist nichts planbar."));
        else if (gek) z.append(el("div", "ap-alarm", "Achtung: ragt in den " + nb() + ". Angriffe kommen nie im Nachtbonus an, geplant wird nur " + teile.map(tt).join(" und ") + "."));
        else if (teile[0].to < a.to) z.append(el("span", "ap-note", " · letzte Ankunft " + K.fmtZeit(teile[0].to).slice(11, 19) + ", ab " + W.night.start_hour + " Uhr Nachtbonus"));
        // Länge nur als Orientierung für Offs und AGs (Dennis 10.11.2026), für Fakes sind lange Zeiträume sinnvoll
        if (a.oa && S.ziele.length && a.to - a.from > K.ANKUNFT_RAT_MS)
          z.append(el("span", "ap-note", " · für Offs und AGs empfohlen höchstens 1 Stunde" + (a.to - a.from > K.ANKUNFT_MAX_MS ? ", 1,5 Stunden als Orientierung überschritten" : "")));
      }
      n.append(z);
    });
    const gut = belegt.filter(a => !a.fehler), oa = gut.filter(a => a.oa).length;
    // nur, wenn wirklich kein Zeitraum das Häkchen hat; ein Zeitraum mit Eingabefehler zeigt seinen Fehler selbst
    if ((S.ziele.length || S.offZiele.length) && !belegt.some(a => a.oa)) n.append(el("div", "ap-alarm", "Kein Zeitraum mit Häkchen „Offs und AGs“: so ist nichts planbar."));
    else if (oa > 1 && (S.ziele.length || S.offZiele.length)) n.append(el("div", "ap-note", "Offs und AGs in " + oa + " Zeiträumen: der Rechner wählt je Ziel den Zeitraum, die Berechnung dauert dadurch länger."));
    if (gut.length && !gut.some(a => a.fake)) n.append(el("div", "ap-note", "Kein Zeitraum mit Häkchen „Fakes“: der Plan enthält keine Fakes."));
  }
  fensterNote($("fenster-note"), S.fen, "Leer: ab jetzt, ohne Ende, für Offs, AGs und Fakes.");
}

/* ---------- 6. Fakes ---------- */
/** Besitzer der AG-Ziele und der Fakeziele aus Abschnitt 3 (Barbaren nicht). */
function zielSpieler() {
  const s = new Set(), add = xy => { const d = dorf(xy); if (d && d.p >= 0) s.add(d.p); };
  S.ziele.forEach(z => add(z.xy)); S.offZiele.forEach(z => add(z.xy)); S.fakeHaupt.forEach(add);
  return s;
}
function pflichtZiele() {
  // Off-Ziele bekommen selbst keine Fakes (Dennis 14.11.2026 4b), ihr Besitzer ist Zielspieler
  const drin = new Set(S.ziele.map(z => z.xy).concat(S.offZiele.map(z => z.xy), S.fakeHaupt)), aus = new Set(S.fakeAus), out = [];
  zielSpieler().forEach(p => (dorfVon.get(p) || []).forEach(i => {
    const xy = V.rows[i][0];
    if (!drin.has(xy)) out.push({xy, aus: aus.has(xy)});
  }));
  return out.sort((a, b) => a.xy - b.xy);
}
function angreiferPunkte() { return ANALYSE.filter(Boolean).map(A => A.points || 0).filter(p => p > 0); }
function extraKandidaten() {
  const zs = zielSpieler(), stamm = new Set();
  zs.forEach(p => { const a = P.rows[p][pIdx.ally]; if (a) stamm.add(a); });
  const eigene = new Set(ANALYSE.filter(Boolean).map(A => A.pRow));
  const pts = angreiferPunkte(), maxA = pts.length ? Math.max(...pts) : 0, minA = pts.length ? Math.min(...pts) : 0;
  const out = [];
  P.rows.forEach((r, p) => {
    if (!stamm.has(r[pIdx.ally]) || zs.has(p) || eigene.has(p)) return;
    const tage = JOIN ? JOIN[p] : null;
    out.push({p, name: r[pIdx.name], stamm: ALLY.get(r[pIdx.ally]) || ("Stamm " + r[pIdx.ally]), points: r[pIdx.points], dorfer: (dorfVon.get(p) || []).length,
              mStark: K.moral(W.moral, maxA, r[pIdx.points], tage), mSchwach: K.moral(W.moral, minA, r[pIdx.points], tage), tage});
  });
  return out.sort((a, b) => b.points - a.points);
}
function fakesBauen() {
  const box = $("fake-pflicht");
  const pf = pflichtZiele();
  const pfKlein = pf.filter(x => unterFakeMin(x.xy)).length;
  $("fake-hint").textContent = pf.length ? pf.filter(x => !x.aus && !unterFakeMin(x.xy)).length + " Pflichtziele" : "";
  if (!pf.length) box.replaceChildren(el("p", "ap-note", "Pflichtziele erscheinen, sobald AG-Ziele oder Fakeziele (Abschnitt 3) feststehen: alle übrigen Dörfer der Zielspieler."));
  else {
    const rows = pf.map(x => {
      const d = dorf(x.xy), c = el("input"), klein = unterFakeMin(x.xy);
      c.type = "checkbox"; c.checked = !x.aus && !klein; c.disabled = klein; if (klein) c.title = fakeMinText();
      c.addEventListener("change", () => {
        const s = new Set(S.fakeAus);
        if (c.checked) s.delete(x.xy); else s.add(x.xy);
        S.fakeAus = [...s]; geaendert(true);
      });
      return [[c], [koord(x.xy), "num"], [klein ? d.name + " (" + fakeMinText() + ")" : d.name], [spielerName(d.p)], [nf.format(d.pts), "num" + (klein ? " ap-warn" : ""), d.pts]];
    });
    const det = el("details"), sm = el("summary", null, "Pflicht-Fakeziele: " + pf.length + " weitere Dörfer der Zielspieler aus Abschnitt 3" +
      (pfKlein ? ", davon " + pfKlein + " " + fakeMinText().replace("kein Fake", "ohne Fake") : ""));
    const sc = el("div", "ap-scroll");
    sc.append(table([["Fake"], ["Koord.", "num"], ["Dorf"], ["Besitzer"], ["Punkte", "num", true]], rows));
    det.append(sm, el("p", "ap-note", "Abwählen nur mit gutem Grund: Diese Dörfer müssen gefakt werden, sonst ist klar, wo die AGs kommen."), sc);
    box.replaceChildren(det);
  }
  const fk = K.parseKoordListe(S.fakeText);
  const fkKlein = fk.keys.filter(unterFakeMin).length;
  $("fake-text-note").textContent = S.fakeText.trim() ? fk.keys.length + " Dörfer" + (fk.keys.filter(k => !dorf(k)).length ? ", davon " + fk.keys.filter(k => !dorf(k)).length + " nicht in den Weltdaten" : "") +
    (fkKlein ? ", " + fkKlein + " " + fakeMinText().replace("kein Fake", "ohne Fake") : "") : "";
  const ex = $("fake-extra");
  if (!S.cfg.extra_fakes) { ex.replaceChildren(el("p", "ap-note", "Zusätzliche Fakeziele aus dem Stamm der Zielspieler: in Abschnitt 1 einschalten.")); return; }
  const kand = extraKandidaten(), aus = new Set(S.extraAus), ein = new Set(S.extraEin || []);
  if (!kand.length) { ex.replaceChildren(el("p", "ap-note", "Keine Stammesmitglieder der Zielspieler gefunden.")); return; }
  // Unter der Moral-Schwelle: nicht vorausgewählt, aber von Hand wählbar (Dennis 10.11.2026)
  const rows = kand.map(m => {
    const ok = m.mStark >= S.cfg.moral_threshold - 1e-9 || m.mSchwach >= S.cfg.moral_threshold - 1e-9;
    const c = el("input"); c.type = "checkbox"; c.checked = ok ? !aus.has(m.p) : ein.has(m.p);
    c.addEventListener("change", () => {
      const s = new Set(ok ? S.extraAus : (S.extraEin || []));
      if (c.checked === ok) s.delete(m.p); else s.add(m.p);
      if (ok) S.extraAus = [...s]; else S.extraEin = [...s];
      geaendert(true);
    });
    const pct = v => Math.round(v * 100) + " %";
    const name = ok ? m.name : m.name + (ein.has(m.p) ? " (von Hand, unter der Schwelle)" : " (unter der Schwelle)");
    return [[c], [name], [m.stamm], [nf.format(m.points), "num", m.points], [nf.format(m.dorfer), "num", m.dorfer],
            [pct(m.mStark), "num", m.mStark], [pct(m.mSchwach), "num", m.mSchwach]];
  });
  const sc = el("div", "ap-scroll");
  sc.append(table([["Fake"], ["Mitglied"], ["Stamm", null, true], ["Punkte", "num", true], ["Dörfer", "num", true], ["Moral stärkster Angreifer", "num", true],
                   ["Moral schwächster Angreifer", "num", true]], rows));
  // Stämme der Zielspieler mit Zahl der Mitglieder (Dennis 18.11.2026 23:48: Zielspieler aus zwei Stämmen)
  const jeStamm = new Map(); kand.forEach(m => jeStamm.set(m.stamm, (jeStamm.get(m.stamm) || 0) + 1));
  const exKlein = (+S.cfg.fake_min_punkte || 0) > 0 ? kand.reduce((n, m) => n + (dorfVon.get(m.p) || []).filter(i => unterFakeMin(V.rows[i][0])).length, 0) : 0;
  const stammZeile = el("p", "ap-note", "Mitglieder aus " + [...jeStamm].map(([t, c]) => t + " (" + c + ")").join(", ") + "." +
    (exKlein ? " " + exKlein + " ihrer Dörfer liegen " + fakeMinText().replace(", kein Fake", "") + " und bekommen keine Fakes." : ""));
  // eigene Zahl je Zieldorf für Stammesmitglieder, nachrangig zu Pflicht- und weiteren Fakezielen (Dennis 10.11.2026)
  const n = el("input"); n.type = "number"; n.min = "0"; n.max = "20"; n.className = "ap-n"; n.style.width = "4em";
  n.value = String(S.cfg.extra_fakes_per_village != null ? S.cfg.extra_fakes_per_village : 1);
  n.setAttribute("aria-label", "Fakes je Zieldorf bei Stammesmitgliedern");
  n.addEventListener("change", () => { S.cfg.extra_fakes_per_village = Math.max(0, Math.min(20, Math.round(+n.value || 0))); geaendert(true); });
  const zeile = el("div", "ap-row");
  zeile.append(el("span", null, "Fakes je Zieldorf" + (wellenAn() ? " und Tag" : "") + " bei Stammesmitgliedern"), n, infoKnopf("extra_n"));
  ex.replaceChildren(zeile, hilfeFeld("extra_n"),
    el("p", "ap-note", "Mitglieder unter der Moral-Schwelle (" + Math.round(S.cfg.moral_threshold * 100) + " %) gegen alle Angreifer sind nicht vorausgewählt. " +
      "Wählst du sie von Hand, fakt jeder Angreifer ihre Dörfer, ohne Moral-Prüfung. Übrige Mitglieder fakt der Rechner nur von Angreifern, gegen die die Schwelle gilt."), stammZeile, sc);
}

/* ---------- 7. Berechnung ---------- */
let ERG = null;
function kernInput(cfgExtra) {
  const fehler = [];
  ankSync();
  // Häkchen je Zeitraum (19.11.2026): Zeiträume ohne Häkchen zählen nicht
  const anks = S.ankListe.map((z, i) => Object.assign(K.zeitraumAusZeile(z, true), {nr: i + 1, oa: !!z.oa && !z.taeglich, fake: !!z.fake}));
  const ankGut = anks.filter(a => !a.leer && !a.fehler && (a.oa || a.fake));
  // ganz leere Ankunft (Dennis 08.12.2026 14:33): ab jetzt, offen für ANK_OFFEN_MS, nie im Nachtbonus (Tagesteile wie immer)
  if (anks.every(a => a.leer)) { const t = Date.now(); ankGut.push({from: t, to: t + K.ANK_OFFEN_MS, nr: 1, oa: true, fake: true, offen: true}); }
  if (!ankGut.length || anks.some(a => !a.leer && a.fehler)) fehler.push("Ankunft fehlt oder ist ungültig (Abschnitt 4).");
  else if ((S.ziele.length || S.offZiele.length) && !ankGut.some(a => a.oa)) fehler.push("Kein Ankunftszeitraum mit Häkchen „Offs und AGs“ (Abschnitt 4).");
  const ohneFakes = !!S.cfg.ohne_fakes || (ankGut.length > 0 && !ankGut.some(a => a.fake));
  const ank = ankGut.find(a => a.oa) || ankGut[0] || anks[0];
  const fw = K.fensterAusZeilen(fenGemeinsam());
  if (fw.fehler.length) fehler.push(fw.fehler.join("; ") + " (Abschnitt 5).");
  // Häkchen je Abschickzeitraum (Dennis 19.11.2026 00:32): je Art eigene vor gemeinsamen Zeiträumen
  const fwOA = K.fensterAusZeilen(fenGemeinsam(), "oa").fenster, fwF = K.fensterAusZeilen(fenGemeinsam(), "fake").fenster;
  const mitZielen = S.ziele.length > 0 || S.offZiele.length > 0;
  const attackers = [];
  S.atts.forEach((a, i) => {
    const A = ANALYSE[i];
    if (!A || !A.dorfer.length) return;
    if (A.own && A.own.fehler.length) fehler.push(A.name + ": " + A.own.fehler.join("; ") + " (eigene Abschickzeiträume).");
    const ownOA = S.fenJe ? K.fensterAusZeilen(a.fen, "oa").fenster : [], ownF = S.fenJe ? K.fensterAusZeilen(a.fen, "fake").fenster : [];
    const own = ownOA.length ? ownOA : null, hatOA = ownOA.length > 0 || fwOA.length > 0, hatF = ownF.length > 0 || fwF.length > 0;
    const offAG = !a.rollen || a.rollen.off !== false || a.rollen.ag !== false;
    if (!hatOA && !hatF) fehler.push("Kein Abschickzeitraum für " + A.name + " (Abschnitt 5).");
    else if (!hatOA && mitZielen && offAG) fehler.push("Kein Abschickzeitraum mit Häkchen „Offs und AGs“ für " + A.name + " (Abschnitt 5).");
    // ohne Abschickzeitraum mit „Fakes“ schickt der Angreifer keine Fakes
    const rollen = Object.assign({}, a.rollen, ohneFakes || !hatF ? {fake: false} : {});
    // Off-Dörfer aus der Liste gelten unabhängig von der Dorfauswahl
    attackers.push({id: i, name: A.name, points: A.points || 0, rollen, auswahl: A.aus ? A.aus.keys.concat(A.dorfer.filter(d => d.vorlage).map(d => d.xy)) : null, windows: own,
      windowsFake: ownF.length ? ownF : null,
      cleanModus: a.cleanModus || null, cleanN: a.cleanN, fakeModus: a.fakeModus || null, fakeN: a.fakeN, rammenMax: a.rammenMax, eigeneStark: !!a.eigeneStark, fakeSoll: a.fakeSoll || null, startNachH: +a.startNachH > 0 ? +a.startNachH : 0,
      fakeMax: a.fakeMax != null ? a.fakeMax : null,
      villages: A.dorfer.map(d => Object.assign({id: d.id, name: d.name, x: d.x, y: d.y, pts: d.pts, units: d.units,
                                    ab: d.rueck ? d.rueck.ab : 0, unitsHeim: d.rueck ? d.unitsHeim : undefined,
                                    nobles: agZahl(a, d), useOff: offEingeplant(a, d), pala: !d.vorlage && !!(a.pala && a.pala[d.xy])}, d.vorlage ? {vorlage: true} : {}))});
  });
  if (!attackers.length) fehler.push("Kein Angreifer mit Truppenübersicht oder Off-Dorfliste (Abschnitt 2).");
  // Teilnahme (Dennis 19.11.2026 00:33: keine Offs, weil bei allen Angreifern „Offs“ aus war)
  const teil = rolle => attackers.some(x => !x.rollen || x.rollen[rolle] !== false);
  if (attackers.length && S.ziele.length && !teil("ag")) fehler.push("AG-Ziele, aber kein Angreifer nimmt mit AGs teil (Abschnitt 2, „nimmt teil mit“).");
  if (attackers.length && S.offZiele.length && !teil("off")) fehler.push("Off-Ziele, aber kein Angreifer nimmt mit Offs teil (Abschnitt 2, „nimmt teil mit“).");
  if (!IDS) fehler.push("Dorf-IDs fehlen (dorf_ids.json), ohne sie gibt es keinen Export.");
  const zielDorf = xy => { const d = dorf(xy); return d ? {id: d.id, x: d.x, y: d.y, owner: d.p, name: d.name} : null; };
  const agTargets = S.ziele.map(z => Object.assign(zielDorf(z.xy) || {}, {assignee: S.zmodus === "je" ? z.assignee : null}, z.clean ? {clean: z.clean} : {})).filter(t => t.id != null);
  const offTargets = S.offZiele.filter(z => dorf(z.xy) && !S.ziele.some(a => a.xy === z.xy))
    .map(z => Object.assign(zielDorf(z.xy), {n: z.n || 1, assignee: z.assignee != null && z.assignee < S.atts.length ? z.assignee : null}));
  // AG- und Off-Ziele bekommen keine Fakes aus den Listen
  const agSet = new Set(S.ziele.map(z => z.xy).concat(S.offZiele.map(z => z.xy)));
  // „Fakeziele erst ab“ (Dennis 04.12.2026 00:56) gilt für alle Fakeziele; kleine Dörfer zählen als schon erledigt
  const fakeTargets = S.fakeHaupt.filter(k => !agSet.has(k) && dorf(k) && !unterFakeMin(k)).map(k => Object.assign(zielDorf(k), S.fakeN[k] != null ? {n: S.fakeN[k]} : {}))
    .concat(pflichtZiele().filter(x => !x.aus && !unterFakeMin(x.xy)).map(x => zielDorf(x.xy)));
  const schon = new Set(fakeTargets.map(t => t.x * 1000 + t.y));
  K.parseKoordListe(S.fakeText).keys.forEach(k => { if (!agSet.has(k) && !schon.has(k) && dorf(k) && !unterFakeMin(k)) { fakeTargets.push(zielDorf(k)); schon.add(k); } });
  const extraFakeTargets = [];
  if (S.cfg.extra_fakes && P) {
    const aus = new Set(S.extraAus), ein = new Set(S.extraEin || []), schwelle = S.cfg.moral_threshold - 1e-9;
    extraKandidaten().forEach(m => {
      const ok = m.mStark >= schwelle || m.mSchwach >= schwelle;
      if (ok ? aus.has(m.p) : !ein.has(m.p)) return;
      (dorfVon.get(m.p) || []).forEach(i => {
        const xy = V.rows[i][0];
        if (agSet.has(xy) || schon.has(xy) || unterFakeMin(xy)) return;
        extraFakeTargets.push(Object.assign(zielDorf(xy), {ownerPoints: m.points, ownerDays: m.tage, manuell: !ok}));
      });
    });
  }
  // kein Zeitraum mit Häkchen „Fakes“: Plan ohne Fakes (19.11.2026)
  if (ohneFakes) { fakeTargets.length = 0; extraFakeTargets.length = 0; }
  // reiner Fake-Plan (v0.6): ohne AG-Ziele reicht ein Fakeziel
  if (!S.ziele.length && !offTargets.length && !fakeTargets.length && !extraFakeTargets.length) fehler.push("Keine AG-, Off- oder Fakeziele (Abschnitt 3).");
  return {fehler, input: {world: W, cfg: Object.assign({}, S.cfg, {seed: S.seed}, cfgExtra || {}, ohneFakes ? {fakes_per_village: 0, extra_fakes: false} : {}), attackers, agTargets, offTargets, fakeTargets,
          extraFakeTargets, arrival: ank, arrivals: ankGut, windows: fwOA, windowsFake: fwF, now: Date.now()}};
}
/* Rechnen im Hintergrund (Dennis 03.12.2026 18:18, 1c): jede Berechnung rechnet VARIANTEN Zufallswerte in Web Workern
   (so viele gleichzeitig, wie der Rechner Kerne hat) und nimmt den besten Plan nach der Rangfolge; die Seite bleibt
   bedienbar. Ohne Worker (alter Browser, Datei lokal geöffnet) nacheinander im Vordergrund. Ein neuer Klick bricht die
   laufende Berechnung ab. */
const VARIANTEN = 4;
const CORE_URL = (document.querySelector('script[src*="angriff-core.js"]') || {}).src;
let RECHNER = [], RECHEN_TOKEN = 0, RECHNEN_LAUF = 0;   // Token je Worker-Auftrag; Lauf je Klick (Berechnen, Nachjustieren)
function rechnerStopp() { RECHNER.forEach(w => w.terminate()); RECHNER = []; }
/** jobs [{input, seed}] → Promise mit den Ergebnissen in Reihenfolge; fortschritt(fertig, gesamt) nach jedem Job. */
function imHintergrund(jobs, fortschritt) {
  const token = ++RECHEN_TOKEN;
  rechnerStopp();
  const aus = new Array(jobs.length);
  let fertig = 0, naechster = 0;
  const direkt = () => new Promise(ok => {
    const eins = () => {
      if (token !== RECHEN_TOKEN) return;
      if (naechster >= jobs.length) return ok(aus);
      const i = naechster++, j = jobs[i];
      try { const inp = j.seed != null ? Object.assign({}, j.input, {cfg: Object.assign({}, j.input.cfg, {seed: j.seed})}) : j.input; aus[i] = j.gesamt ? K.gesamtBuendeln(inp, j.gesamt) : K.plan(inp); }
      catch (e) { aus[i] = {fehler: String(e)}; }
      fortschritt(++fertig, jobs.length);
      setTimeout(eins, 20);
    };
    setTimeout(eins, 20);
  });
  if (typeof Worker === "undefined" || !CORE_URL) return direkt();
  const n = Math.max(1, Math.min(jobs.length, (navigator.hardwareConcurrency || 2) - 1));
  try { for (let i = 0; i < n; i++) RECHNER.push(new Worker("angriff-worker.js?v=" + Math.floor(Date.now() / 600000))); } catch (e) { rechnerStopp(); return direkt(); }
  return new Promise(ok => {
    const geben = w => {
      if (naechster >= jobs.length) return;
      const i = naechster++;
      w.idx = i;
      w.postMessage({core: CORE_URL, token, input: jobs[i].input, seed: jobs[i].seed, gesamt: jobs[i].gesamt || null});
    };
    RECHNER.forEach(w => {
      w.onmessage = e => {
        const m = e.data;
        if (m.token !== token || token !== RECHEN_TOKEN) return;
        aus[w.idx] = m.error ? {fehler: "Fehler beim Rechnen: " + m.error.split("\n")[0]} : m.r;
        fortschritt(++fertig, jobs.length);
        if (fertig === jobs.length) { rechnerStopp(); ok(aus); } else geben(w);
      };
      w.onerror = e => { e.preventDefault(); if (token !== RECHEN_TOKEN) return; rechnerStopp(); naechster = fertig; direkt().then(ok); };
      geben(w);
    });
  });
}
/** bester Plan aus mehreren Zufallswerten nach der Rangfolge (geadelt, außerhalb, nachts, Sitzungen und Ankunft, Dauer) */
function besterPlan(liste, rf) {
  let best = null, bw = null;
  liste.forEach(r => {
    if (!r || r.fehler) return;
    const w = K.wahlWert(r);
    if (!best || (w && K.besser(w, bw, rf))) { best = r; bw = w; }
  });
  return best || liste.find(r => r && r.fehler) || {fehler: "Keine Berechnung möglich"};
}
/** Geadelte Ziele mit weniger Clean-Offs als ihr Richtwert; die Off im AG-Train zählt nicht mit. */
const unterVoll = r => (r.ziele || []).filter(z => z.geadelt && z.clean < z.soll);
function rechnen() {
  const {fehler, input} = kernInput();
  const res = $("res");
  if (fehler.length) {
    const ul = el("ul", "ap-list");
    fehler.forEach(f => ul.append(el("li", "warn", f)));
    res.replaceChildren(ul); ERG = null; $("nachjust").disabled = true; return;
  }
  const t0 = performance.now(), rf = input.cfg.zeit_rangfolge, lauf = ++RECHNEN_LAUF;
  const seeds = Array.from({length: VARIANTEN}, (_, i) => S.seed + i);
  const mit = (knapp, sb) => Object.assign({}, input, {cfg: Object.assign({}, input.cfg, {clean_knapp: knapp, staffel_buendeln: sb})});
  // je Zufallswert beide Staffel-Arten (Dennis 04.12.2026 02:13, 1b): je Ziel gebündelt oder wie bisher, der bessere Plan gilt
  // reiner Fakeplan (29.12.2026): die Varianten unterscheiden sich nur in Offs und AGs, eine Rechnung genügt
  const nurFakes = !input.agTargets.length && !input.offTargets.length;
  const jobs = knapp => nurFakes ? [{input: mit(knapp, true), seed: S.seed}] : [].concat(...seeds.map(seed => [true, false].map(sb => ({input: mit(knapp, sb), seed}))));
  const hinweis = (teil, f, n) => { $("calc-hint").textContent = "rechnet im Hintergrund" + teil + ": Variante " + f + " von " + n + " …"; };
  if (nurFakes) $("calc-hint").textContent = "rechnet im Hintergrund …"; else hinweis("", 0, 2 * VARIANTEN);
  // Mindestzahl Pflicht: nur die Variante „weniger Ziele“, keine Auswahl (Dennis 03.12.2026 21:34)
  const pflicht = !!input.cfg.clean_pflicht;
  imHintergrund(jobs(pflicht ? "weniger_ziele" : "weniger_offs"), (f, n) => { if (!nurFakes) hinweis("", f, n); }).then(la => {
    if (lauf !== RECHNEN_LAUF) return null;
    const a = besterPlan(la, rf);
    if (a.fehler) { res.replaceChildren(el("p", "ap-warn", a.fehler)); $("calc-hint").textContent = ""; return null; }
    // Variante „weniger Ziele“ auch dann, wenn nur die Off im AG-Train ein Ziel auf den Richtwert bringt (Dennis 04.12.2026
    // 00:51 „1c“): kostet sie kein Ziel, gilt sie von selbst, sonst fragt der Planer mit den Zahlen beider Varianten
    if (pflicht || !(a.knapp && a.knapp.unterRichtwert > 0) && !unterVoll(a).length) return [a, null];
    return imHintergrund(jobs("weniger_ziele"), (f, n) => hinweis(" (Variante weniger Ziele)", f, n))
      .then(lb => [a, besterPlan(lb, rf)]);
  }).then(ab => {
    // gesamt bündeln (Dennis 08.12.2026 14:54): einmal auf den besten Plänen, Ankunft und Zuteilung mehrerer Ziele zugleich
    if (!ab || lauf !== RECHNEN_LAUF || nurFakes) return ab;
    const gJobs = ab.filter(x => x && !x.fehler).map(x => ({input: mit(x.cfg.clean_knapp, x.cfg.staffel_buendeln !== false), seed: x.cfg.seed, gesamt: x}));
    if (!gJobs.length) return ab;
    $("calc-hint").textContent = "rechnet im Hintergrund: Sitzungen gesamt bündeln …";
    return imHintergrund(gJobs, () => {}).then(gs => ab.map(x => {
      const j = gJobs.findIndex(g => g.gesamt === x), g = j >= 0 ? gs[j] : null;
      return g && !g.fehler ? g : x;
    }));
  }).then(ab => {
    if (!ab || lauf !== RECHNEN_LAUF) return;
    const [a, b0] = ab, b = b0 && !b0.fehler ? b0 : null;
    ERG = {a, b, input, ms: Math.round(performance.now() - t0), varianten: nurFakes ? 0 : 2 * VARIANTEN, berechnet: Date.now(), eingabe: eingabeKennung(input)};
    if (!b) S.wahlKnapp = null;
    // „weniger Ziele“ adelt genauso viele Ziele, alle mit vollem Richtwert: dann ist sie in jeder Hinsicht besser (Dennis
    // 03.12.2026 12:20: 13 Ziele mit 1 Clean-Off, obwohl es mit 2 genauso viele gewesen wären); umschaltbar wie immer
    else if (b.stats.geadelt >= a.stats.geadelt && !unterVoll(b).length) { S.wahlKnapp = "weniger_ziele"; ERG.autoB = true; }
    zeigen();
    offZieleBauen(); fakeZieleBauen();          // Spalte „im Plan“
    ergSpeichern();
  });
}
/* Mindestzahl Clean-Offs je Ziel (Dennis 03.12.2026 21:34: „ein Button, der den Plan auf die Mindestanzahl an Clean-Offs
   anpasst, sonst sollen weniger Dörfer geadelt werden“). Setzt die Einstellung „clean_pflicht“, damit auch jede spätere
   Berechnung so rechnet. Liegt die Variante „weniger Ziele“ zu denselben Eingaben schon vor, gilt sie sofort (gleiche
   Zufallswerte, also derselbe Plan wie beim Neurechnen), sonst wird im Hintergrund neu gerechnet. */
const ohnePflicht = inp => Object.assign({}, inp, {cfg: Object.assign({}, inp.cfg, {clean_pflicht: undefined})});
function pflichtSetzen(an) {
  S.cfg.clean_pflicht = an; cfgBauen(); speichern();
  const k = kernInput();
  if (an && ERG && ERG.b && !ERG.nachjustiert && !k.fehler.length && eingabeKennung(ohnePflicht(k.input)) === eingabeKennung(ohnePflicht(ERG.input))) {
    const input = Object.assign({}, ERG.input, {cfg: Object.assign({}, ERG.input.cfg, {clean_pflicht: true})});
    const a = Object.assign({}, ERG.b, {cfg: Object.assign({}, ERG.b.cfg, {clean_pflicht: true})});   // gleiche Befehle wie beim Neurechnen
    ERG = Object.assign({}, ERG, {a, b: null, autoB: false, input, eingabe: eingabeKennung(input), wiederhergestellt: false, veraltet: false});
    S.wahlKnapp = null; speichern();
    zeigen(); offZieleBauen(); fakeZieleBauen(); ergSpeichern();
    return;
  }
  S.wahlKnapp = null; rechnen();
}
function pflichtZeile(r) {
  const z = el("div", "ap-row ap-pflicht");
  const ziele = r.ziele.filter(x => x.geadelt), soll = [...new Set(ziele.map(x => x.soll))];
  const kText = soll.length === 1 ? String(soll[0]) : "der eingestellten Zahl";
  const unter = ziele.filter(x => x.clean < x.soll);
  if (r.cfg && r.cfg.clean_pflicht) {
    const weg = Math.max(r.knapp ? r.knapp.gestrichen : 0, r.ziele.filter(x => !x.geadelt && /Variante weniger Ziele/.test(x.grund || "")).length);
    z.append(unter.length
      ? el("span", "warn", "Mindestzahl Clean-Offs ist Pflicht, trotzdem " + (unter.length === 1 ? "hat 1 Ziel" : "haben " + unter.length + " Ziele") + " weniger als " + kText + " (siehe Hinweise unten).")
      : el("span", "ap-note", "Mindestzahl Clean-Offs ist Pflicht: jedes geadelte Ziel hat mindestens " + kText + " Clean-Offs, die Off im AG-Train zählt nicht mit" +
        (weg ? "; " + weg + (weg === 1 ? " Ziel fällt" : " Ziele fallen") + " dafür weg (Grund „zu wenige Offs“)." : "; kein Ziel fällt dafür weg.") +
        " Zurück: Häkchen „Pflicht“ darunter abwählen."));
    return z;
  }
  if (!unter.length) return null;
  z.append(el("span", "warn", unter.length + (unter.length === 1 ? " Ziel hat" : " Ziele haben") + " weniger als " + kText + " Clean-Offs" +
      (unter.some(x => x.offImTrain) ? " (die Off im AG-Train zählt hier nicht mit)" : "") + "."),
    knopf("Auf " + kText + " Clean-Offs je Ziel anpassen, dafür weniger Ziele", () => pflichtSetzen(true), "tw"));
  return z;
}
/* Ergebnis über das Neuladen hinaus (Dennis 03.12.2026 20:31): die letzte Berechnung liegt in IndexedDB (strukturierte
   Kopie, Größe kein Problem wie im localStorage) und erscheint beim Öffnen wieder; „Neuer Plan“ und „Plan laden“ löschen
   sie. Haben sich die Eingaben seitdem geändert (Kennung der Eingabe ohne Uhrzeit), sagt der Hinweis das. */
const ERG_DB = "k259-angriff-erg";
const fnv = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).toUpperCase().padStart(8, "0"); };
/** Kennung eines Plans: Dorf, Ziel, Art und Abschickzeit aller Befehle. */
function planKennung(r) { return fnv(r.items.map(i => i.v.id + ">" + i.t.id + ":" + i.kind + "@" + i.sendMs).sort().join(",")).slice(0, 6); }
/** Kennung der Eingabe ohne die Uhrzeit der Berechnung. */
function eingabeKennung(input) {
  // offene Zeiträume beginnen „jetzt“ und zählen nicht als Änderung (29.12.2026: nach dem Neuladen stand sonst immer „Eingaben geändert“)
  const jetzt = input.now || 0, enden = [0, K.OFFEN_MS, K.ANK_OFFEN_MS];
  const rel = (k, x) => { const i = typeof x === "number" && jetzt ? enden.findIndex(e => Math.abs(x - jetzt - e) < 5000) : -1; return i >= 0 ? "jetzt+" + i : x; };
  try { return fnv(JSON.stringify(Object.assign({}, input, {now: 0, world: null}), rel)); } catch (e) { return ""; }
}
function ergDb() {
  return new Promise((ok, nein) => {
    try { const q = indexedDB.open(ERG_DB, 1); q.onupgradeneeded = () => q.result.createObjectStore("erg"); q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); }
    catch (e) { nein(e); }
  });
}
function ergSpeichern() {
  if (!ERG || !ERG.a) return;
  const kopie = {a: ERG.a, b: ERG.b, input: ERG.input, ms: ERG.ms, varianten: ERG.varianten, nachjustiert: ERG.nachjustiert, autoB: ERG.autoB, berechnet: ERG.berechnet, eingabe: ERG.eingabe};
  ergDb().then(db => {
    try { const tx = db.transaction("erg", "readwrite"); tx.objectStore("erg").put({v: 1, erg: kopie, wahlKnapp: S.wahlKnapp}, "letzte"); tx.oncomplete = tx.onerror = tx.onabort = () => db.close(); }
    catch (e) { db.close(); }
  }).catch(() => {});
}
function ergLoeschen() {
  return ergDb().then(db => new Promise(ok => {
    try { const tx = db.transaction("erg", "readwrite"); tx.objectStore("erg").delete("letzte"); tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); ok(); }; }
    catch (e) { db.close(); ok(); }
  })).catch(() => {});
}
function ergLaden() {
  return ergDb().then(db => new Promise(ok => {
    try { const q = db.transaction("erg", "readonly").objectStore("erg").get("letzte"); q.onsuccess = () => { db.close(); ok(q.result || null); }; q.onerror = () => { db.close(); ok(null); }; }
    catch (e) { db.close(); ok(null); }
  })).catch(() => null);
}
/* Plan in den Reiter „DS Ultimate Config“ übergeben (Dennis 03.12.2026 20:13): als DS-Ultimate-Plan (wie der Export) in
   dessen Speicher; ein früher vom Angriffsplaner übergebener Plan wird ersetzt, sonst das erste leere Feld oder ein neues.
   Öffnet den Reiter in einem neuen Tab bei Abschnitt 2. Rückgabe: Fehlertext oder "". */
const DSU_CONFIG_NAME = "Angriffsplaner";
function planNachDsuConfig(r) {
  const its = K.exportAuswahl(r.items, "alle", null);
  if (!its.length) return "Der Plan hat keine Befehle.";
  const text = JSON.stringify(K.toDSU(its, {world: WELT, twWorld: WELT}));
  let A = null;
  try { A = JSON.parse(localStorage.getItem("k259-aufstocken") || "null"); } catch (e) { A = null; }
  if (!A || typeof A !== "object") A = {};
  const texte = Array.isArray(A.texte) ? A.texte.slice() : [], namen = Array.isArray(A.namen) ? A.namen.slice() : [];
  while (namen.length < texte.length) namen.push("");
  let i = namen.findIndex(n => typeof n === "string" && n.startsWith(DSU_CONFIG_NAME));
  if (i < 0) i = texte.findIndex(t => !String(t || "").trim());
  if (i < 0) i = texte.length;
  texte[i] = text; namen[i] = DSU_CONFIG_NAME + " " + K.fmtZeit(Date.now()).slice(0, 16);
  A.texte = texte; A.namen = namen;
  try { localStorage.setItem("k259-aufstocken", JSON.stringify(A)); } catch (e) { return "Speichern im Browser nicht möglich: " + e.message; }
  const w = window.open("aufstocken.html#h-bef", "_blank");
  if (!w) location.href = "aufstocken.html#h-bef";
  return "";
}
/* Zeiten nachjustieren (Dennis 03.12.2026 18:18, 1c): Dörfer, Ziele und Ankunftszeitraum je Ziel des angezeigten Plans
   bleiben, nur die Zeiten rücken (höchstens 30 min je Ziel, sonst im ganzen Zeitraum), damit geänderte Abstände oder
   Zeiträume passen. Fakes werden neu verteilt. */
function nachjustieren() {
  if (!ERG || !ERG.r) return;
  const {fehler, input} = kernInput();
  if (fehler.length) { rechnen(); return; }
  const alt = ERG.r, t0 = performance.now(), lauf = ++RECHNEN_LAUF;
  const pf = !!(alt.cfg && alt.cfg.clean_pflicht), knapp = pf || (ERG.b && alt === ERG.b) ? "weniger_ziele" : "weniger_offs";
  const job = {input: Object.assign({}, input, {fest: K.festAusPlan(alt), cfg: Object.assign({}, input.cfg, {clean_knapp: knapp, clean_pflicht: pf, seed: alt.cfg ? alt.cfg.seed : S.seed,
    staffel_buendeln: !(alt.cfg && alt.cfg.staffel_buendeln === false)})})};
  $("calc-hint").textContent = "Zeiten werden nachjustiert …";
  imHintergrund([job], () => {}).then(([r]) => {
    if (lauf !== RECHNEN_LAUF) return;
    if (!r || r.fehler) { $("calc-hint").textContent = (r && r.fehler) || "Nachjustieren nicht möglich"; return; }
    const verschoben = [];
    const ankunft = x => { const m = {}; x.items.filter(i => i.kind === "ag").forEach(i => { m[i.t.id] = Math.min(m[i.t.id] || Infinity, i.arrivalMs); }); return m; };
    const va = ankunft(alt), vn = ankunft(r);
    Object.keys(vn).forEach(id => { if (va[id] != null) verschoben.push(Math.abs(vn[id] - va[id]) / 60000); });
    S.wahlKnapp = null;
    ERG = {a: r, b: null, input, ms: Math.round(performance.now() - t0), nachjustiert: {n: verschoben.filter(x => x >= 0.5).length, max: Math.round(Math.max(0, ...verschoben))},
      berechnet: Date.now(), eingabe: eingabeKennung(input)};
    zeigen();
    offZieleBauen(); fakeZieleBauen();
    ergSpeichern();
  });
}
const KURZ = {spear: "Speer", sword: "Schwert", axe: "Axt", archer: "Bogen", spy: "Späher", light: "LKav", marcher: "BBogen",
              heavy: "SKav", ram: "Ramme", catapult: "Kata", knight: "Paladin", snob: "AG"};
const einheiten = u => K.UNITS.filter(k => u[k] > 0).map(k => nf.format(u[k]) + " " + KURZ[k]).join(" · ");
// Standard-Off aus der Off-Dorfliste (Dennis 14.11.2026): so, wie sie exportiert wird
const befehlTruppen = it => it.v && it.v.vorlage && it.kind !== "fake" && it.kind !== "ag"
  ? "alle Äxte · alle LKav · alle Rammen · 1 Späher (Standard-Off)"
  : einheiten(it.units);
function zeigen() {
  const res = $("res");
  if (!ERG) return;
  const {a, b} = ERG;
  const box = el("div");
  box.style.display = "grid"; box.style.gap = "12px";
  if (b && S.wahlKnapp == null) {
    const w = el("div", "ap-wahl");
    // Zahl je Ziel (Dennis 11.12.2026 01:30): die Texte nennen die Richtwerte je Ziel, nicht nur den aus den Einstellungen
    const sollL = [...new Set(a.ziele.map(z => z.soll).filter(x => x != null))].sort((x, y) => x - y);
    const k = sollL.length === 1 ? sollL[0] : S.cfg.clean_per_target;
    const kText = sollL.length > 1 ? "die eingestellten Clean-Offs je Ziel (" + sollL.join(", ") + ")" : k + " Clean-Offs je Ziel";
    const nurTrain = !(a.knapp && a.knapp.unterRichtwert > 0);
    w.append(el("strong", null, (nurTrain ? "Für " + kText + " ohne die Off im AG-Train reichen die Offs nicht für alle Ziele."
      : "Zu wenige Offs für " + kText + ".") + " Wie willst du vorgehen?"));
    const opts = el("div", "opts");
    const unter = unterVoll(a), train = unter.filter(z => z.offImTrain).length;
    const weg = Math.max(b.knapp.gestrichen, a.stats.geadelt - b.stats.geadelt);
    const b1 = el("button", "tw", "Weniger Clean-Offs je Ziel: " + a.stats.geadelt + " Ziele, davon " + unter.length + " mit weniger " + (sollL.length > 1 ? "Clean-Offs als eingestellt" : "als " + k + " Clean-Offs") + " (jedes mindestens eine" +
      (train ? "; bei " + train + " davon zählt die Off im AG-Train als weitere" : "") + ")");
    const b2 = el("button", "tw", "Weniger Ziele: " + b.stats.geadelt + " Ziele, alle mit " + (sollL.length > 1 ? "ihren eingestellten Clean-Offs" : k + " Clean-Offs") + ", die Off im AG-Train nicht mitgezählt; " + weg + (weg === 1 ? " Ziel fällt" : " Ziele fallen") + " weg und " + (weg === 1 ? "wird Fakeziel" : "werden Fakeziele"));
    [b1, b2].forEach((x, i) => { x.type = "button"; x.addEventListener("click", () => { S.wahlKnapp = i ? "weniger_ziele" : "weniger_offs"; speichern(); zeigen(); ergSpeichern(); }); });
    opts.append(b1, b2);
    w.append(opts);
    res.replaceChildren(w);
    $("calc-hint").textContent = "Auswahl nötig";
    return;
  }
  const r = b && S.wahlKnapp === "weniger_ziele" ? b : a;
  ERG.r = r;
  const verst = K.pruefePlan(r, ERG.input);
  const wann = ERG.berechnet ? K.fmtZeit(ERG.berechnet).slice(0, 6) + " " + K.fmtZeit(ERG.berechnet).slice(11, 16) : "";
  $("calc-hint").textContent = r.stats.geadelt + " von " + r.stats.ziele + " Zielen geadelt · " + r.items.length + " Befehle · " +
    (ERG.nachjustiert ? "Zeiten nachjustiert, Dörfer und Ziele wie vorher, " + ERG.nachjustiert.n + (ERG.nachjustiert.n === 1 ? " Ziel" : " Ziele") + " verschoben (höchstens " + ERG.nachjustiert.max + " min) · "
      : ERG.varianten ? "bester von " + ERG.varianten + " Plänen (Zufallswert " + (r.cfg && r.cfg.seed) + ", Staffel " + (r.cfg && r.cfg.staffel_buendeln === false ? "wie bisher" : "je Ziel gebündelt") + (r.gesamtGebuendelt ? ", Sitzungen gesamt gebündelt" : "") + ") · " : "") + nf.format(Math.round(ERG.ms / 100) / 10) + " s" +
    // Kennung (Dennis 03.12.2026 20:31: „ist das der gleiche Plan?“): gleiche Kennung, gleiche Befehle
    " · Kennung " + planKennung(r) + (wann ? " · berechnet " + wann : "") +
    (ERG.wiederhergestellt ? " · nach dem Neuladen wiederhergestellt" + (ERG.veraltet ? ", Eingaben seitdem geändert: neu berechnen oder Zeiten nachjustieren" : "") : "");
  $("nachjust").disabled = false;
  // Kennzahlen
  const sum = el("div", "ap-sum");
  const anzahl = k => r.items.filter(i => i.kind === k).length;
  // Kacheln (Dennis 12.11.2026 22:00): „freie Offs“ sind gar nicht verplant; Offs auf Nicht-AG-Ziele nur, wenn eingestellt
  const zus = r.items.filter(i => i.zusatz).length;
  [["geadelt", r.stats.geadelt + " / " + r.stats.ziele], ["Clean-Offs" + (zus ? ", davon " + zus + " zusätzlich" : ""), anzahl("clean")], ["AGs", anzahl("ag")], ["Fakes", anzahl("fake")]]
    .concat(anzahl("rest") || ERG.input.cfg.rest_offs === "nicht_ag" ? [["Offs auf Nicht-AG-Ziele", anzahl("rest")]] : [])
    .concat(r.offZiele && r.offZiele.length ? [["Offs auf Off-Ziele (" + r.offZiele.filter(z => z.ist >= z.soll).length + " von " + r.offZiele.length + " Zielen voll)", anzahl("offziel") + " / " + r.offZiele.reduce((n, z) => n + z.soll, 0)]] : [])
    .concat([["freie Offs", r.freieOffs.length]]).forEach(([t, v]) => {
    const d = el("div"); d.append(el("b", null, String(v)), document.createTextNode(" " + t)); sum.append(d);
  });
  box.append(sum, bilanzBox(r));
  if (b) {
    const p = el("p", "ap-note", "Variante: " + (S.wahlKnapp === "weniger_ziele" ? "weniger Ziele, alle mit vollem Richtwert" +
      (ERG.autoB ? " (vom Rechner gewählt: adelt genauso viele Ziele wie „weniger Clean-Offs je Ziel“, aber alle mit " + S.cfg.clean_per_target + " Clean-Offs)" : "") + ". " : "weniger Clean-Offs je Ziel. "));
    const z = el("button", "tw", "andere Variante wählen"); z.type = "button";
    z.addEventListener("click", () => { S.wahlKnapp = null; ERG.autoB = false; speichern(); zeigen(); });
    p.append(z); box.append(p);
  }
  if (verst.length) {
    const ul = el("ul", "ap-list");
    [...new Set(verst)].forEach(v => ul.append(el("li", "warn", "Regel verletzt: " + v)));
    box.append(ul);
  }
  if (r.warnings.length) {
    const det = el("details"), sm = el("summary", null, "Hinweise (" + r.warnings.length + ")");
    const ul = el("ul", "ap-list");
    r.warnings.forEach(w => ul.append(el("li", w.art === "reihenfolge" || w.art === "abstand" || w.art === "zeitpunkt" ? "warn" : "", w.text)));
    det.append(sm, ul); det.open = r.warnings.length <= 8;
    box.append(det);
  }
  const wb = wellenBox(r);
  if (wb) box.append(wb);
  box.append(sitzungenBox(r));
  const vb = el("div", "ap-vorschlag"); vb.id = "vorschlag";
  const ol = el("div", "ap-vorschlag"); ol.id = "offlauf";
  box.append(vb, ol);
  // Ziele; Zeitraum je Ziel, wenn Offs und AGs mehrere Zeiträume haben (19.11.2026)
  const zrMehr = (r.oaTeile || []).length > 1;
  // kompakt (Dennis 03.12.2026 20:31): Nummer und Zeitraum ohne Jahr
  const zrText = id => { const a = r.ankZiel && r.ankZiel[id]; return a ? a.nr + ": " + K.fmtZeit(a.from).slice(0, 6) + " " + K.fmtZeit(a.from).slice(11, 16) + (a.to > a.from ? " bis " + K.fmtZeit(a.to).slice(11, 16) : "") : ""; };
  if (zrMehr) {
    const je = new Map();
    Object.entries(r.ankZiel || {}).forEach(([id, a]) => je.set(a.nr, (je.get(a.nr) || 0) + 1));
    const p = el("p", "ap-note", "Ankunft je Ziel" + (r.zeitraumWahl ? " (vom Rechner gewählt, " + r.zeitraumWahl.laeufe + " Probeläufe, " + nf.format(Math.round(r.zeitraumWahl.ms / 100) / 10) + " s)" : "") + ": " +
      [...je].sort((x, y) => x[0] - y[0]).map(([nr, n]) => "Zeitraum " + nr + ": " + n + (n === 1 ? " Ziel" : " Ziele")).join(" · "));
    box.append(p);
  }
  // Ankunft je Clean-Off beim Darüberfahren, Ankunft der AGs als eigene Spalte (Dennis 03.12.2026 20:13); „Erste Clean-Off
  // kommt an“ seit dann die tatsächlich erste (gestaffelte) Off statt des Blockbeginns
  // Zahl je Ziel direkt in der Ergebnisliste ändern und neu rechnen (Dennis 11.12.2026 01:40): Enter oder „neu rechnen“
  let zahlGeaendert = false;
  const neuRechnen = () => { zahlGeaendert = false; S.wahlKnapp = null; geaendert(); rechnen(); };
  const sollFeld = (eintrag, feld, max, std, name) => {
    if (!eintrag) return ["", "num", 0];
    const i = el("input", "ap-n"); i.type = "number"; i.min = 1; i.max = max; i.style.width = "4em";
    i.value = eintrag[feld] || ""; if (std != null) i.placeholder = String(std);
    i.title = name + (std != null ? "; leer: Richtwert aus den Einstellungen (" + std + ")" : "") + ". Enter oder „neu rechnen“ rechnet neu.";
    i.setAttribute("aria-label", name);
    i.addEventListener("change", () => { const v = parseInt(i.value, 10); eintrag[feld] = isNaN(v) ? (std != null ? null : 1) : Math.max(1, Math.min(max, v)); i.value = eintrag[feld] || ""; zahlGeaendert = true; speichern(); });
    i.addEventListener("keydown", e => { if (e.key === "Enter") { i.dispatchEvent(new Event("change")); neuRechnen(); } });
    return [i, "num", eintrag[feld] || std || 0];
  };
  const cleanStd = Math.max(1, +S.cfg.clean_per_target || 1);
  const jeZielIts = new Map();
  r.items.forEach(i => { if ((i.kind === "clean" || i.kind === "ag") && i.t) { if (!jeZielIts.has(i.t.id)) jeZielIts.set(i.t.id, []); jeZielIts.get(i.t.id).push(i); } });
  const dorfText = i => (i.v.name || koord(i.v.x * 1000 + i.v.y)) + " (" + koord(i.v.x * 1000 + i.v.y) + ")";
  const zrows = r.ziele.map(z => {
    const d = dorf(z.x * 1000 + z.y), its = (jeZielIts.get(z.id) || []).slice().sort((a, b) => a.arrivalMs - b.arrivalMs);
    const cl = its.filter(i => i.kind === "clean"), ag = its.filter(i => i.kind === "ag");
    const tipClean = cl.map(i => K.fmtZeit(i.arrivalMs, true).slice(11) + " · " + dorfText(i) + (ERG.input.attackers.length > 1 ? " · " + ((ERG.input.attackers.find(a => a.id === i.att) || {}).name || "") : "") + (i.zusatz ? " · zusätzlich" : "")).join("\n");
    const agAktion = new Map();
    ag.forEach(i => { const x = agAktion.get(i.aktion); if (x) x.n++; else agAktion.set(i.aktion, {i, n: 1}); });
    const tipAg = ag.map(i => K.fmtZeit(i.arrivalMs, true).slice(11) + " · " + dorfText(i)).join("\n");
    const ersteClean = cl.length ? cl[0].arrivalMs : z.T, ersteAg = ag.length ? ag[0].arrivalMs : null;
    const kurz = ms => { const t = K.fmtZeit(ms, true); return t.slice(0, 6) + " " + t.slice(11); };   // ohne Jahr
    return [[koord(z.x * 1000 + z.y), "num", z.x * 1000 + z.y], [d ? spielerName(d.p) : ""], [z.geadelt ? "geadelt" : "nicht", z.geadelt ? "up" : "down"],
            [z.geadelt ? String(z.clean) + (z.zusatz ? " (" + z.zusatz + " zusätzl.)" : "") : "", z.geadelt && cl.length ? "num ap-tip" : "num", z.geadelt ? z.clean : -1, z.geadelt ? tipClean : ""],
            sollFeld(S.ziele.find(x => x.xy === z.x * 1000 + z.y), "clean", 10, cleanStd, "Clean-Offs für " + koord(z.x * 1000 + z.y)),
            [z.geadelt ? String(z.ags) : "", "num", z.geadelt ? z.ags : -1],
            [z.geadelt ? kurz(ersteClean) : "", "num", ersteClean || 0],
            [z.geadelt && ersteAg ? kurz(ersteAg) + (agAktion.size > 1 ? " (" + agAktion.size + " Trains)" : "") : "", z.geadelt && ag.length ? "num ap-tip" : "num", ersteAg || 0, z.geadelt ? tipAg : ""],
            [z.geadelt ? (z.offZuerst ? "ja" : "nein") : "", z.geadelt && !z.offZuerst ? "down" : ""],
            [z.grund || "", "l ap-grund"]].concat(zrMehr ? [[zrText(z.id)]] : []);
  });
  // Off-Ziele in derselben Liste (Dennis 11.12.2026 01:39): Ergebnis „Off-Ziel“, Spalte Clean-Offs = Offs im Plan von der Zahl,
  // erste Off und Ankunft beim Darüberfahren, Grund, wenn weniger Offs als gewünscht
  const offIts = new Map();
  r.items.forEach(i => { if (i.kind === "offziel" && i.t) { if (!offIts.has(i.t.id)) offIts.set(i.t.id, []); offIts.get(i.t.id).push(i); } });
  (r.offZiele || []).forEach(z => {
    const d = dorf(z.x * 1000 + z.y), its = (offIts.get(z.id) || []).slice().sort((a, b) => a.arrivalMs - b.arrivalMs);
    const tip = its.map(i => K.fmtZeit(i.arrivalMs, true).slice(11) + " · " + dorfText(i)).join("\n");
    const erste = its.length ? its[0].arrivalMs : 0, t = erste ? K.fmtZeit(erste, true) : "";
    const voll = z.ist >= z.soll;
    zrows.push([[koord(z.x * 1000 + z.y), "num", z.x * 1000 + z.y], [d ? spielerName(d.p) : ""], ["Off-Ziel", voll ? "up" : "down"],
      [String(z.ist), its.length ? "num ap-tip" : "num", z.ist, tip],
      sollFeld(S.offZiele.find(x => x.xy === z.x * 1000 + z.y), "n", 20, null, "Offs für " + koord(z.x * 1000 + z.y)), ["–", "num", -1],
      [t ? t.slice(0, 6) + " " + t.slice(11) : "", "num", erste], ["", "num", 0], [""],
      [voll ? "" : (z.ist ? "nur " + z.ist + " von " + z.soll + " Offs eingeplant" : "keine Off eingeplant") + " (Hinweise oben)", "l ap-grund"]].concat(zrMehr ? [[zrText(z.id)]] : []));
  });
  const zsec = el("div"), zsc = el("div");
  zsc.style.overflowX = "auto";                     // am Handy waagrecht scrollen statt abschneiden
  // alle Spalten sortierbar (Dennis 13.11.2026 09:13)
  const ztab = table([["Ziel", "num", true], ["Besitzer", null, "text"], ["Ergebnis", null, "text"], [(r.offZiele || []).length ? "Clean-Offs / Offs" : "Clean-Offs", "num", true], ["Soll", "num", true], ["AGs", "num", true],
    ["Erste Clean-Off kommt an", "num", true], ["Erstes AG kommt an", "num", true], ["Off vor AG abge\u00ADschickt", null, "text"], ["Grund", "l", "text"]].concat(zrMehr ? [["Ankunfts\u00ADzeitraum", null, "text"]] : []), zrows);
  ztab.classList.add("ap-ziele");   // Köpfe umbrechen, Grund umbrechen (Dennis 03.12.2026 20:31)
  zsc.append(ztab);
  zsec.append(el("h3", null, (r.offZiele || []).length ? (r.ziele.length ? "AG- und Off-Ziele" : "Off-Ziele") : "AG-Ziele"));
  // Ankunft je Zielspieler (Dennis 03.12.2026 17:06): erste und letzte Ankunft je Besitzer der geadelten Ziele, über der Spanne rot
  const jeBes = new Map();
  r.ziele.filter(z => z.geadelt && z.T).forEach(z => {
    const d = dorf(z.x * 1000 + z.y), b = d ? d.p : null;
    if (b == null) return;
    const x = jeBes.get(b);
    jeBes.set(b, x ? {lo: Math.min(x.lo, z.T), hi: Math.max(x.hi, z.T), n: x.n + 1} : {lo: z.T, hi: z.T, n: 1});
  });
  if (jeBes.size) {
    const sp = (+r.cfg.ankunft_spanne_h || 0) * 3600000, p = el("p", "ap-note");
    p.append("Ankunft je Zielspieler" + (sp ? " (Spanne " + nf.format(+r.cfg.ankunft_spanne_h) + " h)" : "") + ": ");
    [...jeBes].sort((x, y) => x[1].lo - y[1].lo).forEach(([b, x], i) => {
      if (i) p.append(" · ");
      const t = el("span", sp && x.hi - x.lo > sp ? "warn" : "", spielerName(b) + " " + (x.n === 1 ? K.fmtZeit(x.lo).slice(0, 16)
        : K.fmtZeit(x.lo).slice(0, 16) + " bis " + K.fmtZeit(x.hi).slice(K.fmtZeit(x.lo).slice(0, 10) === K.fmtZeit(x.hi).slice(0, 10) ? 11 : 0, 16) + " (" + nf.format(Math.round((x.hi - x.lo) / 360000) / 10) + " h)"));
      p.append(t);
    });
    zsec.append(p);
  }
  // Clean-Offs je Ziel direkt bei der Tabelle, dieselben Einstellungen wie in der Konfiguration: höchstens (Dennis 03.12.2026
  // 17:46) und mindestens mit Pflicht (Dennis 04.12.2026 00:25: „hier brauche ich bei Clean-Offs je Ziel auch ein mindestens“)
  const maxZeile = el("div", "ap-row ap-maxzeile");
  const zahlFeld = (wert, min, max, name) => {
    const i = el("input"); i.type = "number"; i.min = min; i.max = max; i.className = "ap-n"; i.style.width = "4.5em"; i.value = wert;
    i.setAttribute("aria-label", name); i.addEventListener("keydown", e => { if (e.key === "Enter") uebernehmen(); });
    return i;
  };
  const minI = zahlFeld(S.cfg.clean_per_target || 2, 1, 3, "Clean-Offs je Ziel mindestens");
  const maxI = zahlFeld(S.cfg.clean_max || 0, 0, 20, "Clean-Offs je Ziel höchstens");
  const pfL = el("label", "ap-note"), pfC = el("input");
  pfC.type = "checkbox"; pfC.checked = !!S.cfg.clean_pflicht;
  pfL.title = "Mit Häkchen hat jedes geadelte Ziel mindestens so viele Clean-Offs, die Off im AG-Train zählt nicht mit; reichen die Offs nicht, fallen Ziele weg. " +
    "Ohne Häkchen ist die Zahl ein Richtwert: kostet sie kein Ziel, gilt sie von selbst, sonst fragt der Planer (dann zählt bei „weniger Clean-Offs je Ziel“ eine volle Off im AG-Train als weitere).";
  pfL.append(pfC, " Pflicht, sonst weniger Ziele (Off im AG-Train zählt nicht)");
  const uebernehmen = () => {
    const mn = Math.max(1, Math.min(3, parseInt(minI.value, 10) || 1)), mx = Math.max(0, Math.min(20, parseInt(maxI.value, 10) || 0)), pf = pfC.checked;
    minI.value = mn; maxI.value = mx;
    const nurPflicht = mn === +S.cfg.clean_per_target && mx === (S.cfg.clean_max || 0);
    if (zahlGeaendert && nurPflicht && pf === !!S.cfg.clean_pflicht) { neuRechnen(); return; }   // nur Zahlen je Ziel geändert
    if (nurPflicht && pf === !!S.cfg.clean_pflicht) return;
    if (nurPflicht) { pflichtSetzen(pf); return; }   // gerechnete Variante „weniger Ziele“ gilt dann sofort
    S.cfg.clean_per_target = mn; S.cfg.clean_max = mx; S.cfg.clean_pflicht = pf; S.wahlKnapp = null;
    cfgBauen(); geaendert(true); rechnen();
  };
  pfC.addEventListener("change", uebernehmen);
  maxZeile.append(el("span", "ap-note", "Clean-Offs je Ziel mindestens:"), minI, pfL,
    el("span", "ap-note", "· höchstens, mit zusätzlichen (0: keine Grenze):"), maxI, knopf("neu rechnen", uebernehmen, "tw ap-klein"));
  // AGs nachjustieren im Reiter „DS Ultimate Config“ (Dennis 03.12.2026 20:13): der Plan geht dort als eigener Plan hinein
  // (ein früher übergebener wird ersetzt), der Reiter öffnet sich bei Abschnitt 2 (Befehlsübersicht der abgeschickten Offs)
  const sprung = el("div", "ap-row");
  const sprungBtn = knopf("AGs nachjustieren in „DS Ultimate Config“ ↗", () => {
    const n = planNachDsuConfig(r);
    sprungNote.textContent = n ? n : "";
  }, "tw");
  const sprungNote = el("span", "ap-note", "Übernimmt diesen Plan (Offs, AGs und Fakes) als Plan „" + DSU_CONFIG_NAME + "“ und öffnet den Reiter: dort die Befehlsübersicht mit den abgeschickten Offs einfügen, die AG-Trains landen dann " +
    "hinter der jeweils letzten Off.");
  sprung.append(sprungBtn, sprungNote);
  zsec.append(...[pflichtZeile(r)].filter(Boolean), maxZeile, sprung, zsc);
  box.append(zsec);
  // Export
  const exp = el("div", "ap-exp-box");
  // Format wählbar (Dennis 09.11.2026): DS-Ultimate (JSON) oder DS Workbench (eine Zeile je Befehl)
  const HINW = {dsu: "In DS-Ultimate einen Angriffsplan für Welt 259 öffnen, „Import DS-Ultimate“, einfügen. Große Pläne teilt DS-Ultimate selbst in Blöcke zu 200 Befehlen.",
                wb: "In DS Workbench im Angriffsplaner die Tabelle des Plans öffnen, Rechtsklick „Aus Zwischenablage einfügen“ (Strg+V). DS-Ultimate liest dasselbe als WB-Import."};
  // AG-Trains als ein Befehl (Dennis 14.11.2026 02:42)
  const TRAIN = " AG-Trains stehen als ein Befehl mit allen AGs und dem Begleitschutz; im Spiel auf der Bestätigungsseite als Train aufteilen. Die Notiz „" + K.AG_TRAIN_NOTIZ +
    "“ nimmt DS-Ultimate beim Import nicht an: dort die AG-Befehle markieren und über Mehrfach-Bearbeiten die Notiz setzen.";
  Object.keys(HINW).forEach(k => { HINW[k] += TRAIN; });
  const fmt = () => S.expFmt === "wb" ? "wb" : "dsu";
  const hinweis = el("p", "ap-note ap-exp-hinweis", HINW[fmt()]), wahl = el("div", "ap-row");
  wahl.append(el("span", "ap-note", "Format:"));
  [["dsu", "DS-Ultimate"], ["wb", "DS Workbench"]].forEach(([w, t]) => {
    const l = el("label"), r0 = document.createElement("input");
    r0.type = "radio"; r0.name = "expfmt"; r0.value = w; r0.checked = w === fmt();
    r0.addEventListener("change", () => { S.expFmt = w; speichern(); hinweis.textContent = HINW[w]; });
    l.append(r0, document.createTextNode(" " + t));
    wahl.append(l);
  });
  exp.append(el("h3", null, "Export"), wahl, hinweis);
  const zeile = (wer, attId) => {
    const z = el("div", "ap-exp");
    z.append(el("span", "wer", wer));
    [["alle", "Alles"], ["angriff", "Offs und AGs"], ["fake", "Fakes"]].forEach(([art, t]) => {
      const its = K.exportAuswahl(r.items, art, attId), nBef = K.zuegeBuendeln(its).length;   // AG-Trains zählen als ein Befehl
      const btn = el("button", "tw", t + " (" + nBef + ")");
      btn.type = "button"; btn.disabled = !its.length;
      btn.addEventListener("click", () => kopieren(fmt() === "wb" ? K.toWB(its) : K.toDSU(its, {world: WELT, twWorld: WELT}), btn, nBef));
      z.append(btn);
    });
    // Fakes je Spieler aufstocken (Dennis 13.11.2026 09:27): Gesamtzahl eintragen, neu rechnen
    const a = attId != null && ANALYSE[attId] && ANALYSE[attId].name === wer ? S.atts[attId] : null;
    if (a) {
      const nF = K.exportAuswahl(r.items, "fake", attId).length, info = (r.fakeAufstocken || []).find(f => f.att === attId);
      const red = (r.fakeReduziert || []).find(f => f.att === attId);
      const box = el("span", "ap-aufstock");
      const inp = el("input"); inp.type = "number"; inp.min = 0; inp.max = 100000; inp.style.width = "5.5em";
      inp.value = a.fakeSoll || (a.fakeMax != null ? a.fakeMax : ""); inp.placeholder = String(nF); inp.setAttribute("aria-label", "Fakes insgesamt für " + wer);
      const b = el("button", "tw", "Fakes aufstocken"); b.type = "button";
      b.addEventListener("click", () => { const n = parseInt(inp.value, 10); a.fakeSoll = n > 0 ? n : null; a.fakeMax = null; speichern(); rechnen(); });
      // Fakes reduzieren (Dennis 13.11.2026 18:44): höchstens so viele Fakes für diesen Spieler
      const bR = el("button", "tw", "Fakes reduzieren"); bR.type = "button";
      bR.addEventListener("click", () => { const n = parseInt(inp.value, 10); if (isNaN(n) || n < 0) return; a.fakeMax = n; a.fakeSoll = null; speichern(); rechnen(); });
      inp.addEventListener("keydown", e => { if (e.key === "Enter") b.click(); });
      box.append(el("span", "ap-note", "auf"), inp, b, bR, infoKnopf("fakeSoll"));
      if (a.fakeMax != null) {
        const x = el("button", "tw ap-klein", "zurücksetzen"); x.type = "button"; x.title = "ohne Reduzieren rechnen";
        x.addEventListener("click", () => { a.fakeMax = null; speichern(); rechnen(); });
        box.append(x, el("span", "ap-note", "höchstens " + a.fakeMax + ", im Plan " + nF + (red && red.vorher > red.ist ? " (vorher " + red.vorher + ")" : "")));
      }
      if (a.fakeSoll) {
        const x = el("button", "tw ap-klein", "zurücksetzen"); x.type = "button"; x.title = "ohne Aufstocken rechnen";
        x.addEventListener("click", () => { a.fakeSoll = null; speichern(); rechnen(); });
        const g = info && info.grund, gt = g ? [g.truppen && "Truppen in " + g.truppen, g.sitzungen && "Sitzungen in " + g.sitzungen, g.ziele && "alle Ziele schon in " + g.ziele].filter(Boolean) : [];
        box.append(x, el("span", nF >= a.fakeSoll ? "ap-note" : "ap-note warn", "gewünscht " + a.fakeSoll + ", im Plan " + nF + (info && info.vorher < nF ? " (vorher " + info.vorher + ")" : "") +
          (nF < a.fakeSoll && gt.length ? "; Grenze: " + gt.join(", ") + " Dörfern" : "")));
      }
      z.append(box);
    }
    return z;
  };
  exp.append(zeile("Alle Angreifer", null));
  ERG.input.attackers.forEach(at => { if (r.items.some(i => i.att === at.id)) exp.append(zeile(at.name, at.id)); });
  exp.append(hilfeFeld("fakeSoll"));
  box.append(exp);
  // Befehle je Angreifer
  ERG.input.attackers.forEach(at => {
    const its = r.items.filter(i => i.att === at.id);
    if (!its.length) return;
    const s = r.stats.je[at.id] || {};
    const det = el("details");
    const sz = (r.sitzungen && r.sitzungen[at.id]) || [];
    det.append(el("summary", null, at.name + ": " + its.length + " Befehle, " + s.vorgaenge + " Abschickvorgänge in " + sz.length + (sz.length === 1 ? " Sitzung" : " Sitzungen") + ", von " +
      K.fmtZeit(its[0].sendMs).slice(0, 16) + " bis " + K.fmtZeit(its[its.length - 1].sendMs).slice(0, 16)));
    const rows = its.map(it => {
      const d = dorf(it.t.x * 1000 + it.t.y);
      return [[K.fmtZeit(it.sendMs, true), "num", it.sendMs], [K.fmtZeit(it.arrivalMs, true), "num", it.arrivalMs],
              [el("span", "ap-kind k-" + it.kind, K.KIND_NAME[it.kind])], [it.v.name + " (" + it.v.x + "|" + it.v.y + ")"],
              [it.t.x + "|" + it.t.y + (d ? " · " + spielerName(d.p) : ""), null], [el("span", "ap-units", befehlTruppen(it))],
              [[it.ausserhalb ? "außerhalb" + (it.nachtSenden ? ", nachts" : "") : (it.nachtSenden ? "nachts" : ""), it.zuLang ? "lange Laufzeit" : "", it.zusatz ? "zusätzliche Off" : "", it.nacht ? "Ankunft im Nachtbonus" : ""].filter(Boolean).join(" · "),
               it.nacht || it.ausserhalb || it.zuLang ? "down" : ""]];
    });
    const sc = el("div", "ap-scroll");
    sc.append(table([["Abschicken", "num", true], ["Ankunft", "num", true], ["Typ"], ["Von"], ["Nach"], ["Einheiten"], [""]], rows));
    det.append(sc);
    box.append(det);
  });
  res.replaceChildren(box);
  vorschlagSuchen(r);
  offLaufSuchen(r);
}
/** Off-Laufzeit begrenzen (Dennis 15.12.2026 23:31): Varianten mit kürzerer längster Off, ohne die Grenze fest vorzugeben.
    Grenzen aus der längsten Off des Plans (85, 70, 55, 40 %, auf halbe Stunden), dazu „ohne Grenze“, wenn eine gesetzt ist;
    je Grenze ein Plan im Hintergrund mit demselben Zufallswert. „übernehmen“ setzt die Grenze und rechnet neu. */
const OFFLAUF_ANTEILE = [0.85, 0.7, 0.55, 0.4];
function offLaufSuchen(r) {
  const box = $("offlauf");
  if (!box || !ERG || ERG.nachjustiert || !r || !r.items) return;
  const offs = it => it.kind === "clean" || it.kind === "rest" || it.kind === "offziel";
  const laengste = rr => Math.max(0, ...rr.items.filter(offs).map(i => i.travelMs)) / 3600000;
  const Lmax = laengste(r);
  if (!(Lmax > 1)) { box.replaceChildren(); return; }
  const jetztH = +S.cfg.max_lauf_off_h || 0;
  const grenzen = [...new Set(OFFLAUF_ANTEILE.map(f => Math.floor(Lmax * f * 2) / 2).filter(h => h >= 1 && h < Lmax && h !== jetztH))];
  if (jetztH > 0) grenzen.unshift(0);
  if (!grenzen.length) { box.replaceChildren(); return; }
  const knapp = S.wahlKnapp === "weniger_ziele" ? "weniger_ziele" : "weniger_offs";
  const jobs = grenzen.map(h => ({input: Object.assign({}, ERG.input, {cfg: Object.assign({}, ERG.input.cfg, {clean_knapp: knapp,
    staffel_buendeln: r.cfg ? r.cfg.staffel_buendeln !== false : true, max_lauf_off_h: h})}), seed: r.cfg ? r.cfg.seed : S.seed}));
  const kenn = ERG.berechnet;
  box.replaceChildren(el("p", "ap-note", "Rechne Varianten mit kürzerer Off-Laufzeit …"));
  const text = (rr, w) => rr.stats.geadelt + " von " + rr.stats.ziele + " Zielen geadelt, " + rr.items.filter(i => i.kind === "clean").length + " Clean-Offs, " +
    (rr.items.filter(i => i.kind === "offziel").length ? rr.items.filter(i => i.kind === "offziel").length + " Offs auf Off-Ziele, " : "") +
    w.sitzungen + " Sitzungen" + (w.aussen ? ", " + w.aussen + " außerhalb der Zeiträume" : "") + ", längste Off " + fmtH(laengste(rr)) + ueber(rr);
  const ueber = rr => { const h = +rr.cfg.max_lauf_off_h || 0, n = h ? rr.items.filter(i => offs(i) && i.travelMs > h * 3600000 + 1000).length : 0; return n ? " (" + n + (n === 1 ? " Off länger, sonst fehlt ein Ziel" : " Offs länger, sonst fehlen Ziele") + ")" : ""; };
  imHintergrund(jobs, (f, n) => { if (ERG && ERG.berechnet === kenn) box.firstChild.textContent = "Rechne Varianten mit kürzerer Off-Laufzeit … " + f + " von " + n; }).then(aus => {
    if (!ERG || ERG.berechnet !== kenn) return;
    const ul = el("ul", "ap-list");
    aus.forEach((rr, i) => {
      if (!rr || rr.fehler || !rr.items) return;
      const h = grenzen[i], w = K.wahlWert(rr);
      const li = el("li", null, (h ? "Offs höchstens " + fmtH(h) : "ohne Grenze") + ": " + text(rr, w) + " ");
      const k = el("button", "tw", "übernehmen"); k.type = "button";
      k.addEventListener("click", () => { S.cfg.max_lauf_off_h = h; cfgBauen(); geaendert(true); rechnen(); $("h-calc").scrollIntoView(); });
      li.append(k); ul.append(li);
    });
    if (!ul.children.length) { box.replaceChildren(); return; }
    box.replaceChildren(el("h3", null, "Off-Laufzeit begrenzen"),
      el("p", "ap-note", "Jetzt: " + text(r, K.wahlWert(r)) + (jetztH ? " (Grenze " + fmtH(jetztH) + ")" : "") + ". Mit Grenze (Richtwert, länger nur, wenn sonst ein Ziel fehlt):"), ul);
  });
}
const fmtH = h => nf1.format(Math.round(h * 10) / 10) + " h";
/** Abschicksitzungen je Angreifer und Hinweise zum Erweitern der Zeiträume (v0.5). */
/* Bilanz (Dennis 12.11.2026): schafft jeder Spieler seine AG-Ziele, wie viele AGs oder Offs fehlen. */
function bilanzBox(r) {
  const box = el("div", "ap-bilanz"), ul = el("ul", "ap-list");
  const zeile = (ok, text) => ul.append(el("li", ok ? "ap-gut" : "warn", (ok ? "✓ " : "✗ ") + text));
  const zname = z => { const d = dorf(z.x * 1000 + z.y); return koord(z.x * 1000 + z.y) + (d ? " (" + spielerName(d.p) + ")" : ""); };
  const nicht = r.ziele.filter(z => !z.geadelt), unter = r.ziele.filter(z => z.geadelt && z.offFehlt > 0);
  if (r.ziele.length) zeile(!nicht.length, "AG-Ziele: " + r.stats.geadelt + " von " + r.ziele.length + " geadelt");
  nicht.forEach(z => {
    const was = z.agFehlt ? "es fehlen " + z.agFehlt + (z.agFehlt === 1 ? " AG" : " AGs") + " in Reichweite" : z.offFehlt ? "es fehlt " + (z.offFehlt === 1 ? "eine Clean-Off" : z.offFehlt + " Clean-Offs") : "";
    ul.append(el("li", "warn", "   " + zname(z) + ": " + (was ? was + " · " : "") + (z.grund || "")));
  });
  if (r.ziele.some(z => z.geadelt)) {
    const fehlen = unter.reduce((n, z) => n + z.offFehlt, 0);
    zeile(!unter.length, unter.length ? "Clean-Offs: " + unter.length + (unter.length === 1 ? " Ziel" : " Ziele") + " unter dem Richtwert, es fehlen " + fehlen + (fehlen === 1 ? " Off" : " Offs") +
      " (" + unter.slice(0, 6).map(z => koord(z.x * 1000 + z.y) + ": " + (z.soll - z.offFehlt) + " statt " + z.soll).join(", ") + (unter.length > 6 ? " …" : "") + ")"
      : "Clean-Offs: alle geadelten Ziele mit vollem Richtwert");
  }
  // je Spieler: eigene (zugewiesene) Ziele, AGs und Offs; Clean-Offs auf AG-Ziele anderer Spieler (Dennis 13.11.2026 00:34):
  // „seine“ AG-Ziele sind die, auf die er einen Train schickt
  const trainVon = new Map(r.ziele.filter(z => z.geadelt).map(z => [z.id, new Set(z.agVon || [])]));
  const cleanAG = r.items.filter(i => i.kind === "clean" && trainVon.has(i.t.id));
  (ERG.input.attackers || []).forEach(a => {
    const vs = a.villages || [], rol = a.rollen || {};
    const agDa = rol.ag === false ? 0 : vs.reduce((n, v) => n + (v.nobles || 0), 0);
    const agEin = r.items.filter(i => i.att === a.id && i.kind === "ag").length;
    const offEin = r.items.filter(i => i.att === a.id && (i.kind === "clean" || i.kind === "rest" || i.kind === "offziel" || (i.kind === "ag" && i.units.ram > 0))).length;
    const offFrei = r.freieOffs.filter(o => o.att === a.id).length;
    const eigene = r.ziele.filter(z => z.assignee === a.id);
    const teile = [];
    if (eigene.length) {
      const g = eigene.filter(z => z.geadelt).length, agF = eigene.reduce((n, z) => n + (z.geadelt ? 0 : z.agFehlt || 0), 0);
      const offF = eigene.reduce((n, z) => n + (z.offFehlt || 0), 0);
      teile.push("eigene AG-Ziele " + g + " von " + eigene.length + " geadelt" + (agF ? ", es fehlen " + agF + " AGs in Reichweite" : "") + (offF ? ", es fehlen " + offF + " Clean-Offs" : ""));
    }
    const eigeneOz = (r.offZiele || []).filter(z => z.assignee === a.id);
    if (eigeneOz.length) teile.push("eigene Off-Ziele " + eigeneOz.length + ", " + eigeneOz.reduce((n, z) => n + Math.min(z.ist, z.soll), 0) + " von " + eigeneOz.reduce((n, z) => n + z.soll, 0) + " Offs eingeplant");
    if (agDa || agEin) teile.push("AGs " + agEin + " von " + agDa + " eingeplant");
    const aufFremde = cleanAG.filter(i => i.att === a.id && !trainVon.get(i.t.id).has(a.id));
    const vonFremden = cleanAG.filter(i => i.att !== a.id && trainVon.get(i.t.id).has(a.id));
    const fz = aufFremde.filter(i => i.zusatz).length;
    if (offEin || offFrei) teile.push("Offs " + offEin + " eingeplant" + (offEin ? ", davon " + aufFremde.length + " auf AG-Ziele anderer Spieler" + (fz ? " (" + fz + " zusätzlich)" : "") : "") +
      (offFrei ? ", " + offFrei + " frei" : ""));
    if (vonFremden.length) teile.push(vonFremden.length + (vonFremden.length === 1 ? " fremde Off" : " fremde Offs") + " auf seinen AG-Zielen");
    if (!teile.length) return;
    // Fakes und welche Dörfer faken können (Dennis 13.11.2026 10:40)
    const fd = r.fakeDoerfer && r.fakeDoerfer[a.id], nFakes = r.items.filter(i => i.kind === "fake" && i.att === a.id);
    if (fd && fd.gesamt) {
      const genutzt = new Set(nFakes.map(i => i.v.id)).size;
      const ohne = [fd.belagerung && fd.belagerung + " ohne Katapult oder Ramme", fd.spaeher && fd.spaeher + " ohne Späher",
        fd.limit && fd.limit + " mit zu wenig Katapulten und Spähern fürs Fakelimit", fd.rolle && fd.rolle + " ohne Fake-Rolle", fd.punkte && fd.punkte + " ohne Dorfpunkte"].filter(Boolean);
      // ohne zeitlich passendes Ziel (13.11.2026 18:53): sonst wirkt „faken können 198“ wie ein Widerspruch zu 0 Fakes
      const zeitT = fd.zeit ? "; " + (fd.zeit === fd.faehig ? "keins davon" : fd.zeit + " davon ohne") + " Fakeziel, das zeitlich passt" +
        (fd.zeit === fd.faehig && fd.naechst ? " (nächstes " + String(fd.naechst.felder).replace(".", ",") + " Felder, Abschick spätestens " + K.fmtZeit(fd.naechst.spaetestens).slice(0, 16) + ")" : "") : "";
      teile.push("Fakes " + nFakes.length + " aus " + genutzt + " Dörfern, faken können " + fd.faehig + " von " + fd.gesamt + (ohne.length ? " (" + ohne.join(", ") + ")" : "") + zeitT);
    }
    const ok = !eigene.length || eigene.every(z => z.geadelt && !z.offFehlt);
    zeile(ok, (a.name || "Angreifer") + ": " + teile.join(" · ") + (a.eigeneStark ? " · eigene AG-Ziele stark" : ""));
  });
  // Freie Offs (Dennis 12.11.2026 22:00): je Spieler mit Grund; Knopf „trotzdem verteilen“ stellt die Konfig um und rechnet neu
  const modus = ERG.input.cfg.uebrige_auf_ag;
  const modusKnopf = (text, wert) => {
    const k = el("button", "tw", text); k.type = "button";
    k.addEventListener("click", () => { S.cfg.uebrige_auf_ag = wert; cfgBauen(); geaendert(true); rechnen(); $("h-calc").scrollIntoView(); });
    return k;
  };
  if (r.freieOffs.length && r.ziele.some(z => z.geadelt)) {
    const GR = {laufzeit: "nur über dem Laufzeit-Richtwert", zeitraum: "nur außerhalb der Zeiträume", beides: "nur über Laufzeit und außerhalb",
                sitzung: "nicht in bestehende Sitzungen", zeit: "zeitlich gar nicht", max: "nur auf Ziele mit der Höchstzahl an Clean-Offs"};
    const je = new Map();
    r.freieOffs.forEach(o => { if (!je.has(o.att)) je.set(o.att, []); je.get(o.att).push(o); });
    const name = id => { const a = (ERG.input.attackers || []).find(x => x.id === id); return a ? a.name : "Angreifer"; };
    const teile = [...je].map(([id, os]) => {
      const g = {}; os.forEach(o => { if (o.grund) g[o.grund] = (g[o.grund] || 0) + 1; });
      const gt = Object.keys(GR).filter(k => g[k]).map(k => g[k] + " " + GR[k]);
      return name(id) + " " + os.length + (gt.length ? " (" + gt.join(", ") + ")" : "");
    });
    const aus = modus === "aus" || modus === false;
    const li = el("li", null, "Freie Offs: " + r.freieOffs.length + (aus ? " (zusätzliche Offs auf AG-Ziele sind aus): " : ", passen auf kein AG-Ziel mehr: ") + teile.join(" · ") + " ");
    if (aus) li.append(modusKnopf("auf AG-Ziele verteilen", "alle"));
    else if (modus !== "erzwingen" && r.freieOffs.some(o => o.grund && o.grund !== "zeit")) li.append(modusKnopf("Freie Offs trotzdem verteilen", "erzwingen"));
    ul.append(li);
  }
  if (modus === "erzwingen") {
    const z = r.items.filter(i => i.zusatz), drauss = new Set(z.filter(i => i.ausserhalb || i.zuLang).map(i => i.att + ":" + i.aktion)).size;
    const li = el("li", null, "Freie Offs verteilt: " + z.length + " zusätzliche Offs" + (drauss ? ", davon " + drauss + " außerhalb der Zeiträume oder über dem Laufzeit-Richtwert" : "") + " ");
    li.append(modusKnopf("nur im Zeitraum verteilen", "alle"));
    ul.append(li);
  }
  if (!ul.children.length) return box;
  box.append(el("h3", null, "Bilanz"), ul);
  return box;
}
/** Fakewellen (Dennis 29.12.2026): je Ankunftstag, was ankommt, was fehlt und warum, und wer wann dafür abschickt. Ohne die
    Einstellung bei einem reinen Fakeplan über mehrere Tage: Hinweis mit Knopf zum Umschalten. */
function wellenBox(r) {
  const nurFakes = !ERG.input.agTargets.length && !ERG.input.offTargets.length, d = el("div", "ap-wellen");
  const tagName = ms => new Date(ms).toLocaleDateString("de-DE", {weekday: "short", timeZone: "Europe/Berlin"}) + " " + K.fmtZeit(ms).slice(0, 6);
  if (!r.wellen) {
    const tage = new Set(r.items.map(i => K.fmtZeit(i.arrivalMs).slice(0, 10)));
    if (!nurFakes || tage.size < 2) return null;
    const p = el("p", "ap-note", "Dieser Fakeplan verteilt „Fakes je Dorf“ über alle " + tage.size + " Ankunftstage zusammen. Soll jedes Dorf an jedem Tag Fakes bekommen: ");
    p.append(knopf("Als Fakewellen rechnen, Zahlen je Tag", () => { S.cfg.fakes_je_tag = true; cfgBauen(); geaendert(); rechnen(); $("h-calc").scrollIntoView(); }, "tw"));
    d.append(p);
    return d;
  }
  const name = id => { const a = ERG.input.attackers.find(x => x.id === +id); return a ? a.name : "Angreifer"; };
  const zeit = ms => K.fmtZeit(ms).slice(0, 6) + " " + K.fmtZeit(ms).slice(11, 16), uhr = ms => K.fmtZeit(ms).slice(11, 16);
  const rows = r.wellen.map(w => {
    const voll = w.ist >= w.soll, wer = Object.entries(w.je).map(([id, n]) => name(id) + ": " + nf.format(n)).join(" · ");
    return [[tagName(w.von), null, w.von], [uhr(w.von) + " bis " + uhr(w.bis)], [nf.format(w.ist) + " von " + nf.format(w.soll), "num " + (voll ? "up" : "down"), w.ist],
      [nf.format(w.voll) + " von " + nf.format(w.ziele), "num", w.voll], [w.ohne ? nf.format(w.ohne) : "0", "num" + (w.ohne ? " down" : ""), w.ohne], [wer, "l"]];
  });
  const sc = el("div", "ap-scroll");
  sc.append(table([["Ankunft am", null, "text"], ["Uhrzeit"], ["Fakes", "num", true], ["Dörfer mit voller Zahl", "num", true], ["Dörfer ohne Fake", "num", true], ["Fakes je Spieler", "l"]], rows));
  d.append(el("h3", null, "Fakewellen"), sc);
  const max = +r.cfg.fakes_max_je_dorf || 4, ul = el("ul", "ap-list");
  r.wellen.filter(w => w.ist < w.soll).forEach(w => {
    const f = w.fehlt, g = [];
    if (f.dorf) g.push(nf.format(f.dorf) + ", weil die eigenen Dörfer, die zeitlich passen, an dem Tag schon je " + max + " Fakes schicken oder keine Truppen mehr dafür haben" +
      " (hilft: „Fakes aus einem eigenen Dorf höchstens“ erhöhen oder mehr Abschickzeit)");
    if (f.platz) g.push(nf.format(f.platz) + ", weil in den Abschickzeiträumen keine Sitzung mehr Platz hat oder nur eine mit einer Handvoll Fakes (hilft: mehr Abschickzeit oder, wenn du schneller bist, weniger Sekunden je Fake)");
    if (f.zeit) g.push(nf.format(f.zeit) + " auf " + nf.format(w.zeitZiele) + (w.zeitZiele === 1 ? " Dorf" : " Dörfer") + ", die in keinem Abschickzeitraum für diesen Tag erreichbar sind" +
      (w.besser.length ? " (dafür am besten abschicken: " + w.besser.map(b => name(b.att) + " um " + zeit(b.um)).join(", ") + ")" : ""));
    ul.append(el("li", "warn", tagName(w.von) + ": es fehlen " + nf.format(w.soll - w.ist) + " Fakes: " + g.join("; ") + "."));
  });
  if (ul.children.length) d.append(ul);
  return d;
}
/** Reine Fakepläne (Dennis 29.12.2026 13:25: „relativ gedankenlos die Fakes einfach rausballern“): je Sitzung, wann sie losgeht und
    wie viel Spielraum sie hat. */
function fakeSitzungenBox(r) {
  const d = el("div", "ap-fakesitz"), name = id => { const a = ERG.input.attackers.find(x => x.id === id); return a ? a.name : "Angreifer"; };
  const tag = ms => K.fmtZeit(ms).slice(0, 6), uhr = ms => K.fmtZeit(ms).slice(11, 16), MIN = 60000;
  const spanne = (x, y) => tag(x) + " " + uhr(x) + " bis " + (tag(x) === tag(y) ? "" : tag(y) + " ") + uhr(y);
  const ab = ms => Math.floor(ms / MIN) * MIN, tagZahl = t => +t.split(".").reverse().join("");
  d.append(el("h3", null, "Abschicksitzungen"),
    el("p", "ap-note", "Alles einer Sitzung einfach hintereinander losschicken: Reihenfolge und Tempo sind egal, jeder Fake landet im Ankunftszeitraum, egal wann er zwischen Beginn und Ende der Sitzung losgeht. " +
      "Nicht vor dem Beginn anfangen, auch nicht mit der nächsten Sitzung. Dauert es länger, ist das bis „Nachtbonus droht ab“ kein Problem: erst danach abgeschickte Fakes könnten in den Nachtbonus fallen."));
  const rows = r.fakeSitzungen.slice().sort((p, q) => p.att - q.att || p.von - q.von).map(z => [[name(z.att), "l"], [el("strong", null, spanne(z.von, z.bis)), "l", z.von], [nf.format(z.n), "num", z.n],
    [tag(z.nachtBis) + " " + uhr(ab(z.nachtBis)), "l", z.nachtBis],
    [Object.entries(z.je).sort((p, q) => tagZahl(p[0]) - tagZahl(q[0])).map(([t, n]) => t.slice(0, 6) + ": " + nf.format(n)).join(" · "), "l"]]);
  const sc = el("div", "ap-scroll");
  sc.append(table([["Spieler", "l", "text"], ["Losschicken", "l", true], ["Fakes", "num", true], ["Nachtbonus droht ab", "l", true], ["Ankunft am", "l"]], rows));
  d.append(sc);
  return d;
}
function sitzungenBox(r) {
  if (r.fakeSitzungen && r.fakeSitzungen.length) return fakeSitzungenBox(r);
  const d = el("div");
  d.append(el("h3", null, "Abschicksitzungen"),
    el("p", "ap-note", "Eine Sitzung sind Befehle mit höchstens 15 Minuten Pause dazwischen. Rot: Die Sitzung enthält Offs oder AGs, die außerhalb der Abschickzeiträume dieses Spielers losgehen müssen. Sie sind nötig, weil das Ziel sonst nicht geadelt würde, keine Clean-Off rechtzeitig käme oder sonst ein AG vor der Clean-Off losginge (Abschickzeiträume sind Richtwert), oder es sind zusätzliche Offs nach „Freie Offs trotzdem verteilen“. „Hinweis“: So müsste der Spieler einen Zeitraum verlängern oder früher beginnen, damit diese Befehle hineinfallen; am Plan ändert das nichts, die Zeiten bleiben gleich. Über „i“ an jeder Sitzung stehen ihre Offs und AGs mit Dorf, Ziel, Abschick- und Ankunftszeit und Laufzeit, die außerhalb rot. „Lange Laufzeit“: über dem Laufzeit-Richtwert, nötig für dieses Ziel oder eine zusätzliche Off."));
  const hm = ms => K.fmtZeit(ms).slice(0, 5) + ". " + K.fmtZeit(ms).slice(11, 16);
  const dauer = ms => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min" : m + " min"; };
  let nr = 0;
  // Befehle einer Sitzung (Dennis 13.11.2026 09:08, vorher nur die außerhalb, 12.11.2026): je Off und AG Art, Dorf, Ziel,
  // Abschick- und Ankunftszeit, Laufzeit; außerhalb rot mit Abstand zum Zeitraum; Fakes zusammengezählt
  const tagZeit = (ms, mitMs) => { const f = K.fmtZeit(ms, !!mitMs); return f.slice(0, 5) + ". " + f.slice(11); };
  const lauf = ms => { const m = Math.round(ms / 60000); return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") + " h"; };
  const details = (at, von, bis, nurAussen) => {
    const fen = K.ivNorm(at.windows && at.windows.length ? at.windows : (ERG.input.windows || []));
    const akt = new Map();
    r.items.filter(i => i.att === at.id && i.kind !== "fake" && (!nurAussen || i.ausserhalb) && i.sendMs >= von && i.sendMs <= bis).forEach(i => {
      if (!akt.has(i.aktion)) akt.set(i.aktion, []); akt.get(i.aktion).push(i); });
    const ul = el("ul", "ap-list");
    [...akt.values()].map(its => its.slice().sort((p, q) => p.sendMs - q.sendMs)).sort((p, q) => p[0].sendMs - q[0].sendMs).forEach(its => {
      const i = its[0], z = dorf(i.t.x * 1000 + i.t.y);
      const art = i.kind === "ag" ? (its.length > 1 ? "AG-Train (" + its.length + " AGs" + (its.some(x => x.units.ram > 0) ? ", mit Off" : "") + ")" : "AG" + (i.units.ram > 0 ? " mit Off" : ""))
                : i.kind === "clean" ? (i.zusatz ? "zusätzliche Clean-Off" : "Clean-Off") : i.kind === "rest" ? "Off auf Nicht-AG-Ziel" : i.kind === "offziel" ? "Off auf Off-Ziel" : "Off";
      const an1 = Math.min(...its.map(x => x.arrivalMs)), an2 = Math.max(...its.map(x => x.arrivalMs));
      let ab = "";
      if (i.ausserhalb) {
        const vor = fen.find(([x]) => x > i.sendMs), nach = [...fen].reverse().find(([, y]) => y < i.sendMs);
        const dv = vor ? vor[0] - i.sendMs : Infinity, dn = nach ? i.sendMs - nach[1] : Infinity;
        if (dn <= dv && nach) ab = "außerhalb, " + dauer(dn) + " nach Ende des Zeitraums (" + hm(nach[1]) + ")";
        else if (vor) ab = "außerhalb, " + dauer(dv) + " vor Beginn des Zeitraums (" + hm(vor[0]) + ")";
        else ab = "außerhalb";
      }
      ul.append(el("li", i.ausserhalb && !nurAussen ? "warn" : null, art + " aus " + i.v.name + " (" + i.v.x + "|" + i.v.y + ") auf " + i.t.x + "|" + i.t.y +
        (z ? " (" + spielerName(z.p) + ")" : "") + ": ab " + tagZeit(i.sendMs) + ", an " + tagZeit(an1, true) + (an2 > an1 ? " bis " + K.fmtZeit(an2, true).slice(11) : "") +
        ", Laufzeit " + lauf(Math.max(...its.map(x => x.travelMs))) + (ab ? ", " + ab : "") + (i.zuLang ? ", über dem Laufzeit-Richtwert" : "")));
    });
    if (!nurAussen) {
      const nf = r.items.filter(i => i.att === at.id && i.kind === "fake" && i.sendMs >= von && i.sendMs <= bis).length;
      if (nf) ul.append(el("li", "ap-note", "dazu " + nf + (nf === 1 ? " Fake" : " Fakes") + ", einzeln im Abschickplan"));
    }
    return ul;
  };
  const mitInfo = (li, at, von, bis, nurAussen) => {
    const key = "sitz-" + (++nr);
    const b = infoKnopf(key); b.title = nurAussen ? "Befehle außerhalb der Abschickzeiträume" : "Offs und AGs dieser Sitzung mit Abschick- und Ankunftszeit";
    const h = el("div", "ap-help ap-detail"); h.dataset.help = key;
    h.append(details(at, von, bis, nurAussen));
    li.append(" ", b, h);
  };
  ERG.input.attackers.forEach(at => {
    const sz = (r.sitzungen && r.sitzungen[at.id]) || [];
    if (!sz.length) return;
    const ul = el("ul", "ap-list");
    sz.forEach(z => {
      const anz = (n, eins, mehr) => n ? n + " " + (n === 1 ? eins : mehr) : "";
      const t = hm(z.von) + " bis " + K.fmtZeit(z.bis).slice(11, 16) + " · " +
        [z.offs != null ? anz(z.offs, "Off", "Offs") : anz(z.kern, "Off oder AG", "Offs und AGs"), anz(z.ags, "AG-Train", "AG-Trains"), anz(z.fakes, "Fake", "Fakes")].filter(Boolean).join(", ") +
        (z.kern ? "" : " · nur Fakes") + (z.nachts ? " · nachts" : "") + (z.ausserhalb ? " · " + z.ausserhalb + " außerhalb" : "");
      const li = el("li", z.ausserhalb ? "warn" : "", t);
      if (z.kern) mitInfo(li, at, z.von, z.bis, false);
      ul.append(li);
    });
    (r.hinweise || []).filter(h => h.att === at.id).forEach(h => { const li = el("li", "warn", "Hinweis: " + h.text); mitInfo(li, at, h.von, h.bis, true); ul.append(li); });
    d.append(el("div", "ap-note", at.name + " (" + sz.length + (sz.length === 1 ? " Sitzung)" : " Sitzungen)")), ul);
  });
  return d;
}
/** Sucht gleich lange Ankunftszeiträume bis 12 h davor und danach, nie im Nachtbonus, die besser passen. Läuft in
    kleinen Schritten, damit die Seite bedienbar bleibt; eine neue Berechnung bricht die Suche ab. */
let suchLauf = 0;
function vorschlagSuchen(r) {
  const lauf = ++suchLauf, box = $("vorschlag");
  if (!box) return;
  const input = Object.assign({}, ERG.input, {cfg: Object.assign({}, ERG.input.cfg, {clean_knapp: S.wahlKnapp === "weniger_ziele" ? "weniger_ziele" : "weniger_offs"})});
  if (!input.agTargets.length || (input.arrivals || []).length > 1 || (input.arrival && input.arrival.offen)) { box.replaceChildren(); return; }
  const kand = K.ankunftKandidaten(input.arrival, W, {jetzt: Date.now()});
  const jetzt = K.bewerteAnkunft(input, input.arrival);
  if (!jetzt || !kand.length) return;
  const besser = [];
  let i = 0;
  box.replaceChildren(el("p", "ap-note", "Suche andere Ankunftszeiten …"));
  const schritt = () => {
    if (lauf !== suchLauf) return;
    const t0 = performance.now();
    while (i < kand.length && performance.now() - t0 < 40) {
      const b = K.bewerteAnkunft(input, kand[i]);
      if (b && K.besser(b, jetzt, input.cfg.zeit_rangfolge)) besser.push({A: kand[i], b});
      i++;
    }
    if (i < kand.length) { box.firstChild.textContent = "Suche andere Ankunftszeiten … " + i + " von " + kand.length; setTimeout(schritt, 0); return; }
    const rf = input.cfg.zeit_rangfolge;
    besser.sort((p, q) => K.besser(p.b, q.b, rf) ? -1 : K.besser(q.b, p.b, rf) ? 1 : Math.abs(p.A.from - input.arrival.from) - Math.abs(q.A.from - input.arrival.from));
    const text = b => b.geadelt + " Ziele, " + b.aussen + " außerhalb der Zeiträume" + (b.nachtAussen ? " (" + b.nachtAussen + " nachts)" : "") + ", " + b.sitzungen + " Sitzungen";
    if (!besser.length) { box.replaceChildren(el("p", "ap-note", "Keine bessere Ankunftszeit gleicher Länge bis 12 Stunden davor oder danach (ohne Nachtbonus).")); return; }
    const ul = el("ul", "ap-list");
    besser.slice(0, 3).forEach(({A, b}) => {
      const li = el("li", null, K.fmtZeit(A.from).slice(0, 16) + " bis " + K.fmtZeit(A.to).slice(11, 16) + ": " + text(b) + " ");
      const k = el("button", "tw", "übernehmen"); k.type = "button";
      k.addEventListener("click", () => {
        const v = K.fmtZeit(A.from, true).split(" "), b = K.fmtZeit(A.to, true).split(" ");
        S.ankListe[0] = S.ank = {vonDatum: v[0], vonZeit: v[1], bisDatum: A.to > A.from ? b[0] : "", bisZeit: A.to > A.from ? b[1] : ""};
        zeitFelderBauen(); geaendert(); rechnen(); $("h-calc").scrollIntoView();
      });
      li.append(k); ul.append(li);
    });
    box.replaceChildren(el("h3", null, "Andere Ankunftszeit"), el("p", "ap-note", "Jetzt (nur Offs und AGs): " + text(jetzt) + ". Besser passen:"), ul);
  };
  setTimeout(schritt, 0);
}
async function kopieren(obj, btn, n) {
  const text = typeof obj === "string" ? obj : JSON.stringify(obj);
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

/* ---------- Änderungen ---------- */
let rechenTimer = 0;
function geaendert(leise) {
  speichern();
  if (!leise) { zieleBauen(); }
  zeitenBauen();
  fakesBauen();
  fakeSperreAnwenden();
  if (ERG) { clearTimeout(rechenTimer); $("calc-hint").textContent = "Eingaben geändert, neu berechnen"; }
}
/* Einstellungen, die die Einordnung der Dörfer ändern (Off, knapp, Fehlt, Fakelimit): Dorflisten sofort neu (Dennis 03.12.2026
   11:59: Mindest-Rammen je Off geändert, „fehlen 30 Rammen“ blieb stehen). Kurz verzögert, damit Tippen flüssig bleibt. */
const EINORDNUNG = new Set(["off_min_pop", "off_min_rams", "growth_pop_per_day", "growth_rams_per_day", "fake_extra_pop"]);
let einordnungTimer = 0;
function einordnungNeu(key) {
  if (!EINORDNUNG.has(key)) return;
  clearTimeout(einordnungTimer);
  einordnungTimer = setTimeout(() => S.atts.forEach((a, i) => attAnalyse(i)), 250);
}
/* „Ohne Fakes planen“ an (Dennis 02.12.2026 17:48): alle Fake-Knöpfe in Angreifern, Zielen, Zeiträumen und Abschnitt 6
   gesperrt und gedämpft. Gesperrt wird nur, was nicht schon aus anderem Grund aus ist (data-fake-sperre), und nur das
   wird beim Ausschalten wieder frei. Werte bleiben unverändert. */
const FAKE_BEREICHE = ["#fakeziel-alle", "#fakeziel-spieler", "#fakeziel-tab", "#fakeziel-leer", 'section[aria-labelledby="h-fake"] .body', "#fake-karte"];
function fakeSperreAnwenden() {
  const aus = !!S.cfg.ohne_fakes, titel = "„Ohne Fakes planen“ ist an (Abschnitt 1, Fakes)";
  const ctl = new Set(document.querySelectorAll('#planer [data-fake], input[name="zart"][value="fake"]'));
  FAKE_BEREICHE.forEach(q => document.querySelectorAll(q).forEach(b => {
    if (b.matches("input, select, textarea, button")) ctl.add(b);
    b.querySelectorAll("input, select, textarea, button").forEach(x => { if (!x.classList.contains("ap-i")) ctl.add(x); });
  }));
  ctl.forEach(x => {
    if (aus && !x.disabled) { x.disabled = true; x.dataset.fakeSperre = "1"; x.title = titel; }
    else if (!aus && x.dataset.fakeSperre) { x.disabled = false; delete x.dataset.fakeSperre; if (x.title === titel) x.title = ""; }
  });
  FAKE_BEREICHE.concat(["#fakeziel-zahl"]).forEach(q => document.querySelectorAll(q).forEach(b => b.classList.toggle("ap-fake-aus", aus)));
  const h = $("fake-hint");
  if (h) h.dataset.ohneFakes = aus ? "1" : "";
}

/* ---------- Karte: Auswahl übernehmen ---------- */
function zurKarte(ziel) {
  speichern();
  try { localStorage.setItem(SPEICHER, JSON.stringify({v: 1, S})); } catch (e) { /* ohne Speicher geht die Auswahl verloren */ }
  const p = new URLSearchParams({auswahl: ziel});
  const m = String(ziel).match(/^ag:(\d+)$/);
  if (m) p.set("fuer", ANALYSE[+m[1]] && ANALYSE[+m[1]].name ? ANALYSE[+m[1]].name : "Angreifer " + (+m[1] + 1));
  const blick = kartenBlick(ziel);
  if (blick) { p.set("c", blick.c); p.set("z", blick.z); }
  location.href = "karte.html?" + p.toString();
}
/** Ausschnitt für die Karte: zuerst die schon gewählten Ziele dieser Art, sonst die Dörfer der Angreifer
    mit Rand für die AG-Reichweite. null: die Karte zeigt die ganze Welt. */
function kartenBlick(ziel) {
  const xy = k => [Math.floor(k / 1000), k % 1000];
  const m = String(ziel).match(/^ag:(\d+)$/), nur = m ? +m[1] : null;
  let pts = ziel === "fake" ? K.parseKoordListe(S.fakeText || "").keys.map(xy)
          : ziel === "fakeziel" ? S.fakeHaupt.map(xy)
          : ziel === "offziel" ? S.offZiele.map(z => xy(z.xy))
          : S.ziele.filter(z => nur == null || z.assignee === nur).map(z => xy(z.xy));
  if (!pts.length && (ziel === "fake" || ziel === "fakeziel" || ziel === "offziel")) pts = S.ziele.map(z => xy(z.xy)).concat(S.offZiele.map(z => xy(z.xy)), S.fakeHaupt.map(xy));
  let rand = 12;
  const angreifer = alle => ANALYSE.forEach((A, i) => { if (A && (alle || nur == null || i === nur)) A.dorfer.forEach(d => pts.push([d.x, d.y])); });
  if (!pts.length) { rand = W && W.snob_max_dist ? W.snob_max_dist : 35; angreifer(false); }
  // Angreifer ohne Dörfer und Ziele: alle Ziele, sonst alle Angreifer
  if (!pts.length && nur != null) { rand = 12; pts = S.ziele.map(z => xy(z.xy)); }
  if (!pts.length && nur != null) { rand = W && W.snob_max_dist ? W.snob_max_dist : 35; angreifer(true); }
  if (!pts.length) return null;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const breit = Math.max(320, innerWidth - (innerWidth > 900 ? 360 : 20)), hoch = Math.max(240, innerHeight * (innerWidth > 900 ? 1 : 0.5) - 220);
  const z = Math.max(1.5, Math.min(10, Math.min(breit / (x1 - x0 + 2 * rand), hoch / (y1 - y0 + 2 * rand))));
  return {c: Math.round((x0 + x1) / 2) + "|" + Math.round((y0 + y1) / 2), z: z.toFixed(2)};
}
function auswahlUebernehmen() {
  let a = null;
  try { a = JSON.parse(localStorage.getItem(AUSWAHL) || "null"); localStorage.removeItem(AUSWAHL); } catch (e) { a = null; }
  if (!a || !Array.isArray(a.keys) || Date.now() - (a.t || 0) > 3 * 3600000) return;
  if (a.ziel === "fake") {
    const vorhanden = K.parseKoordListe(S.fakeText).keys, set = new Set(vorhanden);
    const neu = a.keys.filter(k => !set.has(k));
    S.fakeText = (S.fakeText.trim() ? S.fakeText.trim() + "\n" : "") + neu.map(koord).join("\n");
    $("fake-text").value = S.fakeText;
    $("fake-text-note").textContent = "Von der Karte: " + neu.length + " Dörfer übernommen";
    geaendert();
    $("h-fake").scrollIntoView();
  } else if (a.ziel === "fakeziel") {
    $("ziel-text-note").textContent = zieleHinzu(a.keys, "Von der Karte", "fake");
    $("h-ziel").scrollIntoView();
  } else if (a.ziel === "offziel") {
    $("ziel-text-note").textContent = zieleHinzu(a.keys, "Von der Karte", "off") + mitArt("off", () => zieleZuordnen(a.keys));
    $("h-ziel").scrollIntoView();
  } else {
    const m = String(a.ziel).match(/^ag(?::(\d+))?$/);
    if (!m) return;
    // ohne Angreifer von der Karte gilt „für …“ neben dem Eingabefeld (Dennis 17.12.2026 02:13)
    $("ziel-text-note").textContent = zieleHinzu(a.keys, "Von der Karte", "ag") + (m[1] == null ? mitArt("ag", () => zieleZuordnen(a.keys)) : "");
    // Für einen Angreifer gewählt: alle gewählten Ziele gehören ihm, auch die schon vorhandenen
    if (m[1] != null && +m[1] < S.atts.length) {
      const ks = new Set(a.keys);
      S.ziele.forEach(z => { if (ks.has(z.xy)) z.assignee = +m[1]; });
      S.zmodus = "je";
    }
    geaendert();
    $("h-ziel").scrollIntoView();
  }
}

/* ---------- Start ---------- */
(async function () {
  laden();
  neuHinweis();
  hilfeAnwenden();
  cfgBauen();
  zeitFelderBauen();
  $("fake-text").value = S.fakeText;
  $("res").replaceChildren(el("p", "empty", "Lade Weltdaten …"));
  const lade = n => loadData(n).catch(() => null);
  const [players, villages, ids, units, angriff, allies, moral] =
    await Promise.all(["players", "villages", "dorf_ids", "units", "angriff", "allies", "moral"].map(lade));
  if (!players || !villages) { $("res").replaceChildren(el("p", "ap-warn", "Weltdaten nicht verfügbar.")); return; }
  weltSetzen(players, villages, ids);
  window._units = units ? units.units : null;
  W = K.makeWorld(units, angriff);
  if (angriff && angriff.world) WELT = angriff.world;
  if (allies) allies.rows.forEach(r => ALLY.set(r[0], r[2]));
  JOIN = moral && moral.join_days ? moral.join_days : null;
  const dl = $("spieler-liste");
  P.rows.slice().sort((a, b) => b[pIdx.points] - a[pIdx.points]).slice(0, 3000).forEach(r => { const o = el("option"); o.value = r[pIdx.name]; dl.append(o); });
  attsBauen();
  auswahlUebernehmen();
  zieleBauen(); zeitenBauen(); fakesBauen();
  $("res").replaceChildren(el("p", "empty", IDS ? "Noch nicht berechnet." : "Dorf-IDs fehlen, Export nicht möglich."));
  const alt = await ergLaden();
  if (alt && alt.v === 1 && alt.erg && alt.erg.a && !ERG) {
    ERG = Object.assign(alt.erg, {wiederhergestellt: true});
    if (alt.wahlKnapp !== undefined) S.wahlKnapp = alt.wahlKnapp;
    const k = kernInput();
    ERG.veraltet = !k.fehler.length && !!ERG.eingabe && eingabeKennung(k.input) !== ERG.eingabe;
    zeigen();
    offZieleBauen(); fakeZieleBauen();
  }
})();

$("zusatz-sperren").addEventListener("click", () => { zusatzSperren(); location.href = "./"; });

/* ---------- Planung als Datei (Dennis 13.11.2026): speichern und an einem anderen Tag wieder laden ---------- */
const DATEI_ART = "karte259-angriffsplaner";
let PLAN_DATEI = null;
const zweistellig = n => String(n).padStart(2, "0");
function planInhalt(s) {
  const n = (s.atts || []).filter(a => a && a.text && String(a.text).trim()).length, z = (s.ziele || []).length, f = (s.fakeHaupt || []).length, o = (s.offZiele || []).length;
  return [n + (n === 1 ? " Angreifer mit Truppenübersicht" : " Angreifer mit Truppenübersichten"), z + (z === 1 ? " AG-Ziel" : " AG-Ziele")]
    .concat(o ? [o + (o === 1 ? " Off-Ziel" : " Off-Ziele")] : [], [f + (f === 1 ? " Fakeziel" : " Fakeziele")]).join(", ");
}
$("plan-speichern").addEventListener("click", () => {
  const t = new Date();
  const name = "angriffsplan_" + WELT + "_" + t.getFullYear() + "-" + zweistellig(t.getMonth() + 1) + "-" + zweistellig(t.getDate()) + "_" + zweistellig(t.getHours()) + zweistellig(t.getMinutes()) + ".json";
  const daten = {art: DATEI_ART, v: 1, welt: WELT, gespeichert: t.toISOString(), S};
  const url = URL.createObjectURL(new Blob([JSON.stringify(daten)], {type: "application/json"}));
  const a = el("a"); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  $("plan-note").textContent = "Gespeichert als " + name + ": " + planInhalt(S);
});
$("plan-laden").addEventListener("click", () => $("plan-datei").click());
$("plan-datei").addEventListener("change", e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!f) return;
  $("plan-frage").hidden = true; PLAN_DATEI = null;
  if (f.size > 40e6) { $("plan-note").textContent = "Datei zu groß für eine Planung: " + f.name; return; }
  const r = new FileReader();
  r.onload = () => {
    let d = null;
    try { d = JSON.parse(r.result); } catch (err) { d = null; }
    const ok = d && d.art === DATEI_ART && d.v === 1 && d.S && typeof d.S === "object" && Array.isArray(d.S.atts) &&
      (d.S.ziele == null || Array.isArray(d.S.ziele)) && (d.S.cfg == null || typeof d.S.cfg === "object");
    if (!ok) { $("plan-note").textContent = "Keine Planungsdatei des Angriffsplaners: " + f.name; return; }
    PLAN_DATEI = d;
    const wann = d.gespeichert && !isNaN(new Date(d.gespeichert)) ? new Date(d.gespeichert) : null;
    $("plan-frage-text").textContent = "„" + f.name + "“" + (wann ? ", gespeichert am " + wann.toLocaleDateString("de-DE") + " um " + zweistellig(wann.getHours()) + ":" + zweistellig(wann.getMinutes()) + " Uhr" : "") +
      ": " + planInhalt(d.S) + "." + (d.welt && d.welt !== WELT ? " Achtung: Die Datei ist für Welt " + d.welt + ", hier ist " + WELT + "." : "") +
      " Laden ersetzt die aktuelle Planung; brauchst du sie noch, vorher „Planung speichern“.";
    $("plan-frage").hidden = false;
    $("plan-note").textContent = "";
  };
  r.onerror = () => { $("plan-note").textContent = "Datei nicht lesbar: " + f.name; };
  r.readAsText(f);
});
$("plan-nein").addEventListener("click", () => { PLAN_DATEI = null; $("plan-frage").hidden = true; });
/* Neuer Plan (Dennis 02.12.2026 17:38): alles leeren, Konfiguration bleibt (oder auf Standardwerte). Der alte Stand liegt
   bis zum nächsten Leeren unter VORHER, „rückgängig“ nach dem Neuladen holt ihn zurück. */
$("plan-neu").addEventListener("click", () => { $("plan-frage").hidden = true; PLAN_DATEI = null; $("plan-neu-cfg").checked = false; $("plan-neu-frage").hidden = false; $("plan-note").textContent = ""; });
$("plan-neu-nein").addEventListener("click", () => { $("plan-neu-frage").hidden = true; });
$("plan-neu-ja").addEventListener("click", () => {
  clearTimeout(speicherTimer);   // kein verspätetes Speichern der alten Planung
  const neu = {cfg: $("plan-neu-cfg").checked ? Object.assign({}, K.CFG_DEFAULT) : S.cfg, hilfe: S.hilfe};
  try {
    localStorage.setItem(VORHER, JSON.stringify({v: 1, S, geleert: Date.now()}));
    localStorage.setItem(SPEICHER, JSON.stringify({v: 1, S: neu}));
    sessionStorage.setItem(VORHER, "1");
  } catch (e) { $("plan-note").textContent = "Neuer Plan braucht den Browserspeicher, der ist hier gesperrt oder voll (privates Fenster?)."; return; }
  ergLoeschen().then(() => location.reload());   // derselbe Weg wie beim normalen Öffnen, ohne die alte Berechnung
});
/** Nach „Neuer Plan“: Hinweis mit „rückgängig“, solange die Seite nicht neu geöffnet wurde. */
function neuHinweis() {
  let frisch = false, alt = null;
  try { frisch = sessionStorage.getItem(VORHER) === "1"; alt = JSON.parse(localStorage.getItem(VORHER) || "null"); sessionStorage.removeItem(VORHER); } catch (e) { return; }
  if (!frisch || !alt || alt.v !== 1 || !alt.S) return;
  const note = $("plan-note"), zurueck = el("button", "tw", "rückgängig");
  zurueck.type = "button";
  zurueck.addEventListener("click", () => {
    clearTimeout(speicherTimer);
    try { localStorage.setItem(SPEICHER, JSON.stringify({v: 1, S: alt.S})); } catch (e) { return; }
    location.reload();
  });
  note.replaceChildren(document.createTextNode("Neuer Plan: alles geleert (vorher: " + planInhalt(alt.S) + "). "), zurueck);
}
$("plan-ja").addEventListener("click", () => {
  if (!PLAN_DATEI) return;
  clearTimeout(speicherTimer);   // kein verspätetes Speichern der alten Planung
  try { localStorage.setItem(SPEICHER, JSON.stringify({v: 1, S: PLAN_DATEI.S})); }
  catch (e) { $("plan-note").textContent = "Laden braucht den Browserspeicher, der ist hier gesperrt oder voll (privates Fenster?)."; return; }
  ergLoeschen().then(() => location.reload());   // derselbe Weg wie beim normalen Öffnen, mit allen Umstellungen alter Stände
});
$("help-all").addEventListener("click", () => { S.hilfe = !S.hilfe; hilfeAnwenden(); speichern(); });
$("cfg-reset").addEventListener("click", () => { S.cfg = Object.assign({}, K.CFG_DEFAULT); cfgBauen(); S.atts.forEach((a, i) => attAnalyse(i)); geaendert(); });
$("att-add").addEventListener("click", () => { S.atts.push(neuerAngreifer()); attsBauen(); geaendert(true); });
$("ziel-spieler-add").addEventListener("click", () => {
  const name = $("ziel-spieler").value.trim().toLowerCase();
  if (!name || !P) return;
  const p = P.rows.findIndex(r => String(r[pIdx.name]).toLowerCase() === name);
  if (p < 0) { $("ziel-text-note").textContent = "Spieler nicht gefunden: " + $("ziel-spieler").value; return; }
  const keys = (dorfVon.get(p) || []).map(i => V.rows[i][0]);
  $("ziel-text-note").textContent = zieleHinzu(keys, spielerName(p), S.zart) + zieleZuordnen(keys);
  $("ziel-spieler").value = "";
});
$("ziel-text-add").addEventListener("click", () => {
  const r = K.parseKoordListe($("ziel-text").value);
  $("ziel-text-note").textContent = zieleHinzu(r.keys, "Liste", S.zart) + zieleZuordnen(r.keys);
  $("ziel-text").value = "";
});
$("ziel-fuer").addEventListener("change", e => { S.zielFuer = e.target.value; speichern(); });
$("ziel-leer").addEventListener("click", () => { S.ziele = []; geaendert(); });
$("fakeziel-leer").addEventListener("click", () => { S.fakeHaupt = []; geaendert(); });
$("offziel-leer").addEventListener("click", () => { S.offZiele = []; geaendert(); });
$("ziel-karte").addEventListener("click", () => zurKarte(S.zart === "fake" ? "fakeziel" : S.zart === "off" ? "offziel" : "ag"));
document.querySelectorAll('input[name="zart"]').forEach(r => r.addEventListener("change", () => { S.zart = r.value; geaendert(); }));
$("fake-karte").addEventListener("click", () => zurKarte("fake"));
document.querySelectorAll('input[name="zmodus"]').forEach(r => r.addEventListener("change", () => { S.zmodus = r.value; geaendert(); }));
$("fake-text").addEventListener("input", () => { S.fakeText = $("fake-text").value; geaendert(true); });
// Weltdaten vor dem Rechnen auffrischen (Dennis 08.12.2026 18:26: „vor der Planung müssten die Daten aktualisiert werden“):
// die Seite lädt sie beim Öffnen; ist das länger als WELT_FRISCH_MS her, holt Berechnen erst die aktuellen (stündlich neu)
$("calc").addEventListener("click", async () => {
  S.wahlKnapp = null;
  if (Date.now() - WELT_GELADEN > WELT_FRISCH_MS) {
    $("calc-hint").textContent = "lädt aktuelle Weltdaten …";
    await weltNeu().catch(() => null);
  }
  rechnen();
});
// neu würfeln: die nächsten VARIANTEN Zufallswerte (jede Berechnung probiert VARIANTEN auf einmal)
$("reroll").addEventListener("click", () => { S.seed = ((S.seed + VARIANTEN - 1) % 100000) + 1; S.wahlKnapp = null; speichern(); rechnen(); });
$("nachjust").addEventListener("click", nachjustieren);
document.querySelectorAll(".ap-help[data-help]").forEach(h => { if (!h.textContent) h.textContent = INFO[h.dataset.help] || ""; });
