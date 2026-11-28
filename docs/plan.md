# Rommé-App – Plan und Architektur

> Sprache: Deutsch · English version: [plan.en.md](plan.en.md)
> Status: Entwurf v0.2 · Regeln: [regeln.md](regeln.md)

## Ziele

- **Phase 1 – Zähler:** Punkte einer Rommé-Partie nach dem Regelwerk zählen.
- **Phase 2 – Lokal spielen:** das Spiel nach den Regeln auf einem Gerät spielen (Karten, Züge, Prüfung).
- **Phase 3 – Multiplayer:** online über einen selbst gehosteten Server (Docker-Container des Projektinhabers).
- Plattformen: **iOS, Android, Windows**; **offline** nutzbar.
- Ausschließlich **Open-Source**-Komponenten.

## Phase 1 – Funktionsumfang Zähler

- Neues Spiel: 2–8 Spieler anlegen (empfohlen 2–6, Warnhinweis ab 7), ersten Geber wählen.
- Anzeige der aktuellen Runde mit Rundenaufgabe und aktuellem Geber/Startspieler.
- Pro Runde: Ausmacher markieren (bekommt automatisch 0), für alle anderen die **Summe eintippen**; **optional** Restkarten antippen (2–10, B, D, K, A, Joker) – die App rechnet.
- Optionen, die den Zähler betreffen: Sofort-Hand-Bonus (9.2), Strafpunkte für Fehlmeldungen (9.10, manuell eintragbar), bearbeitbare Rundenliste (9.13), Spieler verlässt das Spiel (Regel 8.1).
- Laufende Gesamtsumme, Rangliste mit geteilten Plätzen bei Gleichstand, Sieger nach der letzten Runde.
- Runden nachträglich korrigieren; Spielstand wird automatisch lokal gespeichert.
- Sprachen: Deutsch, Englisch, Esperanto, Spanisch, Französisch, Italienisch, Portugiesisch, Polnisch, Türkisch, Niederländisch, Russisch.
  Erste Übersetzungen durch KI erstellt – **müssen von Muttersprachlern geprüft werden**.

## Konten und Statistik (Server)

- Für **Singleplayer und Multiplayer** ist ein **Konto** nötig.
- Statistiken beider Modi werden auf dem Server im Docker-Container gespeichert (Spiele, Platzierungen, Punkte, Verlassen von Spielen, Fehlmeldungen).
- **Offline-Spiel:** wird lokal zwischengespeichert und beim nächsten Kontakt mit dem Server synchronisiert.
- **Verlassen von Spielen** wird pro Konto gezählt; häuft es sich, wird das Konto markiert (Schwelle noch offen, siehe unten).
- Spiele im Übungsmodus (9.14) zählen nicht in die Statistik.
- Hinweis: Konten und Statistiken sind personenbezogene Daten; bei Nutzern in der EU gilt die DSGVO
  (Quelle: https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32016R0679). Datenschutzerklärung und Löschfunktion einplanen.

## Architektur

| Baustein | Vorschlag | Lizenz |
|---|---|---|
| Sprache | TypeScript | Apache-2.0 |
| UI | Svelte | MIT |
| Build | Vite | MIT |
| App-Form | Progressive Web App (installierbar, offline) | – |
| Lokale Daten | IndexedDB (Browser-Standard) | – |
| Übersetzungen | JSON-Dateien je Sprache | – |
| Store-Apps iOS/Android | Capacitor | MIT |
| Windows-App | Tauri | MIT / Apache-2.0 |
| Server | Node.js + WebSocket, als Docker-Container | MIT / Apache-2.0 |
| Datenbank | PostgreSQL | PostgreSQL License (Open Source) |

### Modulaufbau

```
core/      Regeln als Daten + reine Logik (ohne UI)
           - Kartenmodell, Kartenwerte, Farbreihenfolge
           - Rundenliste, Optionen (Regel-Konfiguration)
           - Wertung inkl. Sonderfälle (Phase 1)
           - Kombinations-Prüfung, Zugablauf, Timer (Phase 2)
app/       Svelte-Oberfläche, i18n, lokale Speicherung, Sync
server/    Konten, Statistik, Sync (ab Phase 1/2), Spielserver (Phase 3);
           nutzt dasselbe core-Modul
```

Grundsatz: **Regeln sind Daten**, nicht fest im UI verdrahtet. Das core-Modul wird lokal und auf dem Server unverändert genutzt; im Multiplayer ist der Server maßgeblich (verhindert Schummeln).

## Offene Fragen

1. **Spieler verlässt – Bezugsgröße:** „500 Punkte mehr als der schlechteste noch Mitspielende“ – gemeint ist die **Gesamtpunktzahl am Spielende** (nicht pro Runde)?
2. **Spieler verlässt – Zähler:** Im Zähler (Phase 1) kann man das Verlassen nicht erkennen. Soll es dort einen Knopf „Spieler hat verlassen“ geben?
3. **Häufung beim Verlassen:** Ab wie vielen Fällen (z. B. 3 von 20 Spielen) wird ein Konto markiert, und was folgt daraus (nur Hinweis, Sperre, schlechtere Partnersuche)?
4. **Konto im Zähler:** Braucht auch der reine Zähler (Phase 1) schon ein Konto, oder erst ab Phase 2?
5. **Lokales Spiel mit mehreren Personen an einem Gerät:** Braucht jeder Mitspieler ein Konto, oder reicht ein Konto plus Gastspieler?
6. **Timer und zufälliges Abwerfen:** Darf der Zufall auch einen Joker abwerfen?

## Quellen zur Technik

- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/de/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/de/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · Tauri: https://tauri.app
- Node.js: https://nodejs.org · Docker: https://www.docker.com · PostgreSQL: https://www.postgresql.org/about/licence/
