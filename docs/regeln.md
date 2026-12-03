# Rommé – Regelwerk

> Sprache: Deutsch · English version: [rules.en.md](rules.en.md)
> Status: Entwurf v0.6 – Hausregeln, festgelegt vom Projektinhaber. Keine „offiziellen“ Regeln.

## 1. Material und Spieler

- 2 bis 8 Spieler, **empfohlen 2 bis 6**.
- 2 Rommé-Decks à 55 Karten = **110 Karten**: 2 × 52 Karten (Kreuz, Pik, Herz, Karo; 2–10, Bube, Dame, König, Ass) + **6 Joker**.
- **Warnhinweis ab 7 Spielern:** Es bleiben nur wenige Karten im Nachziehstapel.

| Spieler | ausgeteilt (n × 12 + 1) | im Nachziehstapel |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Farbreihenfolge:** Kreuz ♣ > Pik ♠ > Herz ♥ > Karo ♦.
  Sie gilt zum Sortieren der Hand und zum Legen eines Satzes (gleicher Wert), damit erkennbar ist, welche Karte ein Joker darstellt.

## 2. Geben und Reihenfolge

- Den ersten Geber bestimmen die Spieler frei (z. B. der Älteste oder Jüngste); die App fragt danach. **Im Multiplayer** wird er zufällig bestimmt.
- Der Geber wechselt jede Runde **im Uhrzeigersinn**.
- Jeder Spieler erhält **12 Karten**. Der Spieler **links vom Geber** erhält **13 Karten**, beginnt und wirft als Erstes eine Karte ab. **Dieser erste Abwurf zählt als sein erster Zug.**
- Gespielt wird **im Uhrzeigersinn**.
- Die übrigen Karten bilden den verdeckten **Nachziehstapel**, abgeworfene Karten den offenen **Ablagestapel**.

## 3. Die 8 Runden (Rundenaufgaben)

| Runde | Aufgabe | Bedeutung |
|---|---|---|
| 1 | 3 laufend | eine Folge aus mind. 3 Karten |
| 2 | 3 gleiche | ein Satz aus 3 Karten |
| 3 | 3/3 | eine Folge aus mind. 3 **und** ein Satz aus 3 |
| 4 | 4 laufend | eine Folge aus mind. 4 Karten |
| 5 | 4 gleiche | ein Satz aus 4 Karten |
| 6 | 4/4 | eine Folge aus mind. 4 **und** ein Satz aus 4 |
| 7 | 7 in Folge | eine Folge aus mind. 7 Karten |
| 8 | Hand | nach dem Ziehen 13 Karten: 12 Karten in beliebigen gültigen Kombinationen auf einmal auslegen und die 13. abwerfen |

Längere Kombinationen als gefordert sind erlaubt (Option 9.5 kann das einschränken).
Die Rundenliste kann über Option 9.13 frei bearbeitet werden.

## 4. Ablauf eines Zuges

1. **Ziehen:** die oberste Karte vom Nachziehstapel **oder** die oberste Karte vom Ablagestapel.
   - Eine vom Ablagestapel gezogene Karte muss nicht sofort verwendet werden (Option 9.7).
   - Sie darf **nicht im selben Zug wieder abgeworfen** werden.
2. **Auslegen / Anlegen** (optional, siehe Abschnitt 5).
3. **Abwerfen:** Jeder Zug endet mit dem Abwerfen genau einer Karte – **auch beim Ausmachen**.
   Daraus folgt: Man muss immer eine Karte zum Abwerfen behalten.

Ist der Nachziehstapel leer, wird der Ablagestapel **bis auf seine oberste Karte** gemischt und als neuer Nachziehstapel verwendet; die oberste Karte bleibt offen liegen.

**Runde ohne Gewinner:** Ist der Nachziehstapel **zum sechsten Mal leer**, endet die Runde, ohne dass jemand ausgemacht hat. Alle Spieler zählen ihre Restkarten (Abschnitt 8).

### 4.1 Zug-Timer abgelaufen
Läuft der Timer (Option 9.3) ab, führt die App den Zug automatisch zu Ende:
1. Falls noch nicht gezogen wurde: Karte vom **Nachziehstapel** ziehen.
2. Eine **zufällige** Karte von der Hand abwerfen. Jede Karte ist möglich, aber gewichtet:

| Karte | Gewicht |
|---|---|
| einzelne Karte, die zu keiner Kombination passt | 4 |
| Karte, die zu einer möglichen Kombination gehört | 2 |
| Joker | 1 |

## 5. Auslegen („Rauskommen“) und Anlegen

- **Im ersten Umlauf** (erster Zug jedes Spielers einer Runde) darf **niemand rauskommen** (abschaltbar über Option 9.12).
- Die **Rundenaufgabe muss auf einmal** ausgelegt werden.
- Nach dem Rauskommen darf man – **schon im selben Zug** und in späteren Zügen – **weitere Kombinationen legen** und **bei anderen Spielern anlegen**, auch mit Jokern.
- Im Zug des Rauskommens darf man bereits **Joker tauschen**.
- **Sofort-Hand:** In den Runden 1–7 darf man ab dem zweiten Umlauf in einem Zug rauskommen und ausmachen (siehe Option 9.2).
- Gültig Abgelegtes oder Angelegtes darf **nicht zurückgenommen** werden.

## 6. Kombinationen

### 6.1 Folge („laufend“)
- Karten **einer Farbe** in lückenloser Reihenfolge.
- Ass darf **unten** (A-2-3), **oben** (D-K-A) und **über die Ecke** (K-A-2) liegen.
- Die Länge ist **nicht begrenzt**. Eine Folge darf auch länger als 13 Karten werden und sich wiederholen (z. B. … K-A-2 … K-A), was mit 2 Decks möglich ist. Option 9.6 begrenzt das.

### 6.2 Satz („gleiche“)
- Karten **gleichen Werts**, **jede Farbe höchstens einmal**.
- Ein Satz aus 4 enthält daher alle vier Farben.
- Gelegt wird in der Farbreihenfolge ♣ ♠ ♥ ♦; ein Joker steht an der Stelle der Farbe, die er vertritt.

### 6.3 Joker
- Ein Joker kann jede Karte vertreten. Welche, legt der Spieler beim Legen fest; liegt ein Joker am Rand einer Folge, vertritt er genau die Karte an diesem Rand (z. B. in Joker-5-6-7 die 4).
- **Joker dürfen nie direkt nebeneinander liegen** – in Folgen und in Sätzen. Am Anfang oder Ende einer Kombination sind sie erlaubt.
- Satz aus 3: **höchstens 1 Joker**. Satz aus 4: **höchstens 2 Joker**. Wird ein Satz aus 3 durch Anlegen zu 4 Karten, gilt die Grenze für 4 (höchstens 2 Joker, nicht nebeneinander).
- In Folgen (auch in Runde 7) ist die Anzahl nur durch die Nebeneinander-Regel begrenzt.
- **Joker tauschen:** nur wer **selbst schon rausgekommen** ist (auch im selben Zug), und nur gegen **genau die Karte, die der Joker vertritt** – in eigenen und in fremden Kombinationen. Der eingetauschte Joker muss nicht sofort ausgelegt werden (Option 9.4).
- Joker dürfen **abgeworfen** und vom Ablagestapel **aufgenommen** werden (Option 9.8).

## 7. Prüfen und Melden

- **Standard:** Die App erlaubt auch falsches Legen. Geprüft wird erst, wenn ein Spieler **„Melden“** drückt.
- Gemeldet werden kann, **bis der nächste Spieler eine Karte zieht**. Danach bleibt der Zug liegen, auch wenn er falsch war.
- **Falscher Zug gemeldet:** Der Zug wird **ohne Strafe zurückgenommen**. Der Spieler **behält die gezogene Karte** und spielt seinen Zug neu.
- **Korrekter Zug gemeldet (Fehlmeldung):** Das wird im Spielprotokoll vermerkt, standardmäßig ohne Folgen (Option 9.10).
- **Option 9.9:** automatische Prüfung – falsches Legen ist dann gar nicht möglich.

## 8. Wertung

- Die Runde endet, sobald ein Spieler ausmacht.
- **Wer ausmacht: 0 Punkte.**
- Alle anderen erhalten die Summe ihrer Restkarten als **Pluspunkte**:

| Karte | Punkte |
|---|---|
| 2–10 | Augenzahl |
| Bube, Dame, König | 10 |
| Ass | 11 |
| Joker | 50 |

- Nach 8 Runden gewinnt, wer **die wenigsten Punkte** hat.
- **Gleichstand:** gleiche Punkte = gleicher Platz.

### 8.1 Spieler verlässt das Spiel

**Beim Spielen in der App (lokal und Multiplayer):**
- Verlassen gilt als unfaires Spiel.
- Der Spieler erhält am Ende der Partie **500 Punkte mehr als die Gesamtpunktzahl des schlechtesten noch mitspielenden Spielers** und landet damit auf dem letzten Platz.
- Das Verlassen wird im Konto des Spielers gespeichert. **Mehr als 6 verlassene Online-Partien in den letzten 3 Monaten** → sichtbare Markierung (⚠ neben dem Namen), sonst keine Folgen. Es zählt nur Online-Spiel, weil der Server das Verlassen dort selbst feststellt (selbst verlassen, 5 Minuten weg, 3 verpasste Züge); lokale Partien werden gespeichert, zählen aber nicht für die Markierung.
- Die übrigen Spieler spielen weiter. Bleibt **nur noch ein Spieler** übrig, endet die Partie sofort.
- Gastspieler: keine Speicherung auf dem Server.

**Beim Zählen einer echten Partie (Zähler):**
- Knopf **„Spieler hat verlassen“**.
- Keine Strafpunkte, keine Speicherung, keine Markierung.
- Der Spieler erscheint **nicht in der Endwertung**, da er abgebrochen hat.

## 9. Optionale Regeln

Alle Optionen sind einzeln schaltbar.

| Nr. | Option | Standard |
|---|---|---|
| 9.1 | **Räuber-Rommé:** ausgelegte Kombinationen – auch die anderer Spieler – dürfen umgebaut werden; man darf Folgen auseinandernehmen oder einzelne Karten für eigene Kombinationen entnehmen. Jede Kombination muss danach noch mind. 3 zusammenhängende Karten haben. Ein Joker darf dabei nicht verschoben werden (er behält seine Karte), er darf nur ausgetauscht werden. Details siehe unten. | aus |
| 9.2 | **Sofort-Hand-Bonus:** Wer in Runde 1–7 alles auf einmal auslegt und ausmacht, bei dem zählen die Restkarten **aller anderen doppelt**. Gilt nicht in Runde 8. | aus |
| 9.3 | **Zug-Timer:** Zeitlimit pro Zug, Dauer einstellbar (Standard **60 Sekunden**). Lokal optional, im Multiplayer Pflicht. Ablauf siehe 4.1. | lokal aus / online an |
| 9.4 | Eingetauschter Joker muss im selben Zug ausgelegt werden. | aus |
| 9.5 | Kombinationen beim Rauskommen nur genau so lang wie gefordert. | aus |
| 9.6 | **Folgenlänge begrenzt:** höchstens 13 Karten, keine Karte doppelt in einer Folge. | aus |
| 9.7 | Karte vom Ablagestapel muss im selben Zug verwendet werden. | aus |
| 9.8 | Joker darf nicht abgeworfen bzw. nicht vom Ablagestapel aufgenommen werden. | aus |
| 9.9 | Automatische Prüfung jedes Zuges statt „Melden“. | aus |
| 9.10 | Strafpunkte bei Fehlmeldung (Standardwert 5, einstellbar), addiert zu den Punkten dieser Runde. | aus |
| 9.11 | **Sonderregeln für Runde 8**, einzeln schaltbar: **(a)** doppelte Punkte in Runde 8; **(b)** in Runde 8 kein Ziehen vom Ablagestapel; **(c)** in Runde 8 Rauskommen schon im ersten Umlauf erlaubt. | alle aus |
| 9.12 | **Rauskommen im ersten Umlauf erlauben.** | aus (= Verbot gilt) |
| 9.13 | **Rundenliste frei bearbeitbar:** Aufgaben, Anzahl und Reihenfolge der Runden selbst festlegen (eigene Varianten). | aus (= 8 Standardrunden) |
| 9.14 | **Übungsmodus:** offene Karten und Hinweise für Anfänger. Wird nicht in die Statistik gewertet. Details siehe unten. | aus |

### 9.1 Räuber-Rommé im Detail

- Umbauen darf nur, wer **selbst schon rausgekommen** ist (auch im selben Zug).
- Die **Rundenaufgabe** muss beim Rauskommen aus der **eigenen Hand** gelegt werden; Karten vom Tisch zählen dafür nicht.
- Vom Tisch genommene Karten müssen **im selben Zug wieder auf den Tisch** – in neue oder bestehende Kombinationen. Auf die Hand nehmen ist nicht erlaubt.
- Am Ende des Zuges muss **jede Kombination auf dem Tisch gültig** sein. Eine Kombination darf auch **ganz aufgelöst** werden, wenn alle ihre Karten in anderen Kombinationen liegen.
- Beispiele: eine Folge teilen (3-4-5-6-7-8 → 3-4-5 und 6-7-8), Randkarten einer Folge nehmen, solange 3 zusammenhängende Karten bleiben, aus einem Satz aus 4 eine Karte nehmen.
- Ein **Joker wird nicht bewegt**: Er darf nicht vom Tisch genommen und nicht in eine andere Kombination verschoben werden, und er **behält seine Karte**. Um ihn herum darf umgebaut werden, solange er danach dieselbe Karte vertritt (z. B. 5♥ 6♥ J 8♥ 9♥ 10♥ mit J = 7♥ → 5♥ 6♥ J und 8♥ 9♥ 10♥). Weg vom Tisch kommt er nur durch Austauschen (6.3).
- Neu gebildete Kombinationen gehören dem, der sie baut; veränderte behalten ihren Besitzer.
- Wer dabei **ausmacht**, gewinnt die Runde wie sonst auch – solange eine Karte zum Abwerfen bleibt.

### 9.14 Übungsmodus im Detail

- **Offene Karten:** Alle Hände sind für alle sichtbar; das Gerät muss nicht verdeckt weitergegeben werden.
- **Hinweise:** Kombinationen in der Hand werden markiert; die App zeigt, ob man rauskommen kann bzw. was noch fehlt; falsche Züge werden sofort erklärt (automatische Prüfung wie 9.9); Abwurf-Tipp; beim Anlegen werden passende Kombinationen auf dem Tisch markiert.
- Die Partie wird normal gezählt, aber **nicht in Statistik und Ranking** gewertet und in der Liste als „Übung“ gekennzeichnet.
