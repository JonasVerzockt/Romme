# Rommé-App – Plan und Architektur

> Sprache: Deutsch · English version: [plan.en.md](plan.en.md)
> Status: Entwurf v0.1 · Regeln: [regeln.md](regeln.md)

## Ziele

- **Phase 1 – Zähler:** Punkte einer Rommé-Partie nach dem Regelwerk zählen.
- **Phase 2 – Lokal spielen:** das Spiel nach den Regeln auf einem Gerät spielen (Karten, Züge, Prüfung).
- **Phase 3 – Multiplayer:** online über einen selbst gehosteten Server (Container des Projektinhabers).
- Plattformen: **iOS, Android, Windows**; **offline** nutzbar.
- Ausschließlich **Open-Source**-Komponenten.

## Phase 1 – Funktionsumfang Zähler

- Neues Spiel: 2–8 Spieler anlegen, ersten Geber wählen.
- Anzeige der aktuellen Runde (1–8) mit Rundenaufgabe und aktuellem Geber/Startspieler.
- Pro Runde: Ausmacher markieren (bekommt automatisch 0), für alle anderen die **Summe eintippen**; **optional** Restkarten antippen (2–10, B, D, K, A, Joker) – die App rechnet.
- Optionen, die den Zähler betreffen: Sofort-Hand-Bonus (9.2), Strafpunkte für Fehlmeldungen (9.10, manuell eintragbar).
- Laufende Gesamtsumme, Rangliste mit geteilten Plätzen bei Gleichstand, Sieger nach Runde 8.
- Runden nachträglich korrigieren; Spielstand wird automatisch lokal gespeichert.
- Sprachen: Deutsch, Englisch, Esperanto, Spanisch, Französisch, Italienisch, Portugiesisch, Polnisch, Türkisch, Niederländisch, Russisch.
  Erste Übersetzungen maschinell/durch KI erstellt – **müssen von Muttersprachlern geprüft werden**.

## Architektur

| Baustein | Vorschlag | Lizenz |
|---|---|---|
| Sprache | TypeScript | Apache-2.0 |
| UI | Svelte | MIT |
| Build | Vite | MIT |
| App-Form | Progressive Web App (installierbar, offline) | – |
| Lokale Daten | IndexedDB (Browser-Standard) | – |
| Übersetzungen | JSON-Dateien je Sprache | – |
| Später: Store-Apps iOS/Android | Capacitor | MIT |
| Später: Windows-App | Tauri | MIT / Apache-2.0 |
| Später: Server | Node.js + WebSocket, als Docker-Container | MIT / Apache-2.0 |

### Modulaufbau

```
core/      Regeln als Daten + reine Logik (ohne UI)
           - Kartenmodell, Kartenwerte, Farbreihenfolge
           - Rundenliste, Optionen (Regel-Konfiguration)
           - Wertung (Phase 1)
           - Kombinations-Prüfung, Zugablauf (Phase 2)
app/       Svelte-Oberfläche, i18n, Speicherung
server/    (Phase 3) Spielserver; nutzt dasselbe core-Modul
```

Grundsatz: **Regeln sind Daten**, nicht fest im UI verdrahtet. Das core-Modul wird in Phase 2 lokal und in Phase 3 auf dem Server unverändert genutzt; der Server ist dort maßgeblich (verhindert Schummeln).

## Offene Fragen

1. **Runde 7 bei 7 in Folge:** Gibt es eine Joker-Obergrenze außer „nicht nebeneinander“?
2. **Folgen über die Ecke ohne Längenbegrenzung:** Darf eine Folge länger als 13 Karten werden und sich damit wiederholen (z. B. … K-A-2 … K-A)? Mit 2 Decks wäre das möglich.
3. **Ablagestapel:** Darf man die gerade vom Ablagestapel gezogene Karte im selben Zug wieder abwerfen?
4. **Erster Umlauf:** Zählt das erste Abwerfen des Startspielers (13 Karten) als sein erster Zug?
5. **Joker tauschen:** Darf man im selben Zug rauskommen und gleich einen Joker tauschen?
6. **Rauskommen und Ausmachen im selben Zug** in Runde 1–7 (= Sofort-Hand): erlaubt – auch im zweiten Umlauf?
7. **Anlegen mit Joker:** Darf man an fremde Kombinationen einen Joker anlegen (unter Beachtung der Nebeneinander-Regel und der Satz-Obergrenze)?
8. **8 Spieler:** 8 × 12 + 1 = 97 Karten werden ausgeteilt, es bleiben nur 13 Karten im Nachziehstapel. Ist das so gewollt, oder sollen es bei vielen Spielern 3 Decks sein?
9. **Spieler verlässt das Spiel** (v. a. Multiplayer): Wie wird gewertet?
10. **Timer abgelaufen:** Was passiert – automatisch ziehen und die gezogene Karte abwerfen?

## Ideen für weitere optionale Regeln (Vorschläge, nicht beschlossen)

- „Nicht rauskommen im ersten Umlauf“ abschaltbar machen.
- Rundenliste frei bearbeitbar (eigene Varianten).
- Spielende nach Punktgrenze statt nach 8 Runden.
- Joker auf der Hand zählen bei Rundenende doppelt.
- „Rommé“-Ansage bei der letzten Karte, sonst Strafkarte.
- Kaufen der Ablagekarte außerhalb des eigenen Zuges gegen Strafkarte.
- Teams (2er-Teams bei 4, 6 oder 8 Spielern).
- Übungsmodus mit offenen Karten / Hinweisen für Anfänger.
- 3 Decks ab einer bestimmten Spielerzahl.

## Quellen zur Technik

- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/de/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/de/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · Tauri: https://tauri.app
- Node.js: https://nodejs.org · Docker: https://www.docker.com
