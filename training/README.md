# Stufe „Experte“ – Training (experimentell, Branch `nightly`)

Die Stufe „Experte“ soll stärker spielen als „schwer“. Sie denkt wie „schwer“ voraus
(Monte-Carlo mit Determinisierung, siehe `packages/core/src/play/bot.ts`), bewertet die
gedachten Tische aber mit einem kleinen **neuronalen Netz**, statt jede Variante mit „mittel“
weit durchzuspielen. So schafft sie in derselben Bedenkzeit mehr Varianten und bewertet
genauer.

Dieser Ordner enthält nur Werkzeuge zum Trainieren. In der App und auf dem Server läuft nur das
fertige Netz: `packages/core/src/play/valuenet.ts`. Es ist in TypeScript geschrieben, ohne
Bibliothek, und läuft auch offline.

## Fairness

Das Netz bewertet nur Tische, die sich der Computergegner selbst ausgedacht hat. Dafür verteilt
er die Karten, die er nicht sieht, zufällig. Die echten Hände der anderen sieht er nie, genau
wie bei „schwer“.

## Ablauf (Expert Iteration)

1. **Partien sammeln** (`selfplay.ts`): Computergegner spielen ohne Bildschirm gegeneinander.
   Nach jedem Zug wird der Tisch aus Sicht jedes Platzes als Zahlenreihe gespeichert
   (`features()` in `valuenet.ts`), am Rundenende dazu, wie die Runde für diesen Platz ausging:
   Durchschnittspunkte der anderen minus eigene Punkte.
2. **Netz trainieren** (`train.py`, PyTorch auf der CPU): Das Netz lernt, aus der Zahlenreihe
   den Rundenausgang vorherzusagen. Die Gewichte werden als JSON gespeichert. Damit es die
   Daten nicht auswendig lernt, werden die vier Farben beim Training zufällig vertauscht: In welcher Farbe eine Folge liegt,
   ändert nichts daran, wie gut eine Hand ist. So gibt es jede Zeile in bis zu 24 Formen. Dieselbe
   Idee nutzte AlphaGo Zero mit den Symmetrien des Bretts (Silver et al. 2017, *Nature* 550).
3. **Messen** (`duel.ts`): Gespiegelte Partien zu viert, zwei „Experte“ gegen zwei „schwer“, mit
   gleicher Bedenkzeit. Jede Verteilung wird zweimal gespielt, mit getauschten Plätzen. Weniger
   Punkte heißt besser.
4. **Wiederholen**: Die nächste Generation sammelt Partien, in denen das Netz mitdenkt, und
   lernt daraus.

Vorbild ist das Verfahren *Expert Iteration*: Anthony, Tian, Barber (2017), „Thinking Fast and
Slow with Deep Learning and Tree Search“, NeurIPS. Das Vorausdenken stammt aus Cowling,
Powley, Whitehouse (2012), „Information Set Monte Carlo Tree Search“, IEEE TCIAIG 4(2).

## Mit Docker (empfohlen für den Server)

Der Container läuft neben den Rommé-Containern für main und beta, aber getrennt von ihnen. Er hat
**kein Netzwerk** und öffnet **keine Ports**, ist also von außen nicht erreichbar. Er nutzt
höchstens 4 CPU-Kerne und 8 GB Arbeitsspeicher (`docker-compose.yml`). Hat der Server weniger
als 4 Kerne, verweigert Docker den Start: Dann `cpus` dort und die Zahl der Prozesse beim Start
(zweite Zahl) verkleinern.

```sh
git clone -b nightly https://github.com/JonasVerzockt/Romme.git romme-nightly
cd romme-nightly/training
docker compose build                              # einmalig und nach jedem git pull
docker compose run --rm trainer 0 4 100 80 100    # Generation 0
docker compose run --rm trainer 1 4 100 80 100    # Generation 1 usw.
```

Die Daten landen in `training/data/` auf dem Server. Das Ergebnis einer Generation steht in
`result-<Generation>.json`, das Netz in `weights-<Generation>.json`. Eine Generation mit diesen
Werten dauert grob zwei bis drei Stunden. Mit `screen` oder `tmux` läuft sie auch weiter, wenn
die SSH-Verbindung abbricht. Abbrechen geht mit Strg+C oder `docker stop`.

### Wenn sich die Merkmale ändern

Die Zahlenreihe hat eine Version (`FEATURE_VERSION` in `valuenet.ts`). Version 2 zählt zusätzlich
die Karten, die alle sehen können (Ablagestapel und Tisch), weil sie nicht mehr kommen können.
Ändert sich die Version, passen alte Partien und Netze nicht mehr: `train.py` und die App
verweigern sie. Dann die alten Daten beiseitelegen und wieder mit Generation 0 beginnen:

```sh
git pull && docker compose build
mv data data-v1                                   # alte Daten aufheben oder löschen
docker compose run -d --rm trainer 0 4 200 80 100
```

### Einzelne Messungen (ohne neues Selbstspiel)

Ein Netz neu trainieren oder unter anderen Bedingungen messen, mit den Daten, die schon in
`data/` liegen. Der Container startet dafür mit `sh` statt mit `cycle.sh`:

```sh
# Neu trainieren (hier mit gleichem Gewicht je Runde statt je Zeile), dann messen
docker compose run -d --rm --entrypoint sh trainer -c \
  '/opt/venv/bin/python -I training/train.py training/data/weights-0-rw.json training/data/gen0-*.bin \
     --round-weights --threads 4 2> training/data/train-0-rw.log \
   && training/duel.sh training/data/weights-0-rw.json 0-rw 4 100 80'

# Ein vorhandenes Netz mit der Bedenkzeit der App messen (1500 ms statt 80 ms)
docker compose run -d --rm --entrypoint sh trainer -c \
  'training/duel.sh training/data/weights-0.json 0-app 4 50 1500'
```

`duel.sh <Netz> <Name> [Prozesse] [Verteilungen] [ms]` schreibt `result-<Name>.json`, mit
Vertrauensbereich (`ci95`), t-Wert und der Zahl der Verteilungen, in denen der Experte besser war.

**Bedenkzeit:** Computergegner denken in der App etwa 1500 ms pro Entscheidung, auf dem Server
80 ms; höchstens 160 gedachte Tische. `training/run.sh speed [Netz]` misst die Zeit pro Tisch.
Hier im Test: „schwer“ etwa 6 ms, „Experte“ etwa 2,7 ms (Version 1 und 2 gleich schnell). Mit
80 ms schafft „schwer“ also etwa 13 Tische, der Experte etwa 30. Mit 1500 ms erreichen beide die
Grenze von 160: Dann zählt nur noch, wie gut das Netz bewertet, nicht mehr, wie schnell.

## Einrichten ohne Docker

Gebraucht werden Node.js wie für das Projekt (`npm ci` im Hauptordner) und Python 3 mit
PyTorch und NumPy, nur für die CPU:

```sh
python3 -m venv ~/romme-train
~/romme-train/bin/pip install -r training/requirements.txt \
  --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple
```

## Eine Generation rechnen

```sh
PYTHON=~/romme-train/bin/python training/cycle.sh 0 4 50 80 40
#                                                  │ │  │  │  └ Verteilungen im Duell (×2 Partien)
#                                                  │ │  │  └ Bedenkzeit je Entscheidung in ms
#                                                  │ │  └ Partien je Prozess
#                                                  │ └ Prozesse (= CPU-Kerne)
#                                                  └ Generation
```

Danach geht es mit Generation 1, 2 … weiter. Alles landet in `training/data/` und ist nicht in
git. Die Ergebnisse stehen in `result-<Generation>.json`. Alles läuft mit niedriger Priorität
(`nice`), damit ein Server mit laufenden Partien flüssig bleibt.

Grobe Rechenzeit: Eine Partie „schwer gegen schwer“ mit 80 ms Bedenkzeit dauert auf einem Kern
etwa 30 Sekunden und liefert etwa 600 Trainingszeilen. 4 Kerne schaffen also grob
300 000 Zeilen pro Stunde.

## Das Netz im Server und nachtrainieren

Der Server bringt ein fertiges Netz mit: `server/src/live/expert-net.json`. Damit spielen die
Computergegner der Stufe „Experte“ an Online-Tischen. In der App (lokal) gibt es die Stufe noch
nicht, weil sie mit der längeren Bedenkzeit der App bisher nicht stärker ist.

Die Datei enthält unter `recipe` das Rezept: mit welchen Einstellungen das Netz entstand und wie
es im Duell abschnitt. `training/reproduce.sh` trainiert nach genau diesem Rezept ein neues Netz:

```sh
docker compose run --rm --entrypoint sh trainer -c training/reproduce.sh
```

Das Ergebnis steht in `data/weights-<Generation>.json`. Gleich wird es nicht, nur ähnlich: Die
Bedenkzeit zählt in Millisekunden, ein anderer Rechner denkt also mehr oder weniger Tische.
Ein Server nimmt ein eigenes Netz mit `ROMME_EXPERT_WEIGHTS=/pfad/zum/netz.json`, mit `off`
bietet er die Stufe nicht an (siehe `deploy/README.md`). Ein besseres Netz für alle gehört mit
neuem Rezept und Messung in `expert-net.json`.

## Lizenzen

Die Trainingswerkzeuge werden nicht mit der App ausgeliefert.

- PyTorch: BSD-3-Clause (mit Teilen unter weiteren freien Lizenzen wie Apache-2.0, MIT und
  Zlib), siehe <https://github.com/pytorch/pytorch/blob/main/LICENSE>.
- NumPy: BSD-3-Clause, siehe <https://numpy.org/doc/stable/license.html>.

Die trainierten Gewichte entstehen aus diesem Projekt und stehen unter der Lizenz des Projekts.

## Messungen

Je 100 gespiegelte Verteilungen zu viert gegen „schwer“, 80 ms Bedenkzeit, Generation 0:

| Netz | Punkte pro Partie | Veränderung | Verteilungen besser |
|---|---|---|---|
| Version 1 (ohne sichtbare Karten) | −104,6 | −14,2 % | 70 / 100 |
| Version 2, jede Runde gleich gewichtet | −62,4 | −8,6 % | 64 / 100 |
| Version 2, jede Zeile gleich gewichtet | −128,7 | −16,9 % | 77 / 100 |

Seitdem ist „jede Zeile gleich“ der Standard. Die Messung mit der Bedenkzeit der App (1500 ms)
steht noch aus.

## Stand

Experimentell. Die Stufe „Experte“ kommt erst in die App, wenn sie im Duell messbar besser
ist als „schwer“. Bisher trainiert das Netz nur mit den Standardregeln, ohne Zusatzoptionen.
