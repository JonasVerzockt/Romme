# Romme auf F-Droid bringen

Stand: Dezember 2026. Diese Datei beschreibt, was im Repository vorbereitet ist und was du selbst tun musst.

## Schon vorbereitet

- **Kein Google-Baustein mehr im Android-Bau.** Das Gradle-Plugin `com.google.gms:google-services` ist entfernt. Benachrichtigungen laufen ohnehin über UnifiedPush (Apache-2.0).
- **Store-Texte** in `fastlane/metadata/android/de-DE` und `en-US`: Titel, Kurz- und Langbeschreibung, Icon, Änderungsnotiz (`changelogs/<versionCode>.txt`). F-Droid liest diesen Ordner automatisch aus dem Quellcode.
- **Entwurf der Bauanleitung:** `io.github.jonasverzockt.romme.yml` in diesem Ordner. Er baut Version 4.5.1 (Tag `v4.5.1` auf main). Node.js 24.22.3 wird von nodejs.org geladen und per Prüfsumme geprüft (Prüfsumme am 10.12.2026 mit `SHASUMS256.txt` von nodejs.org abgeglichen).

## Was du tun musst

1. **Konto auf gitlab.com anlegen** (kostenlos).
2. **fdroiddata forken:** <https://gitlab.com/fdroid/fdroiddata> → „Fork“.
3. Im Fork einen neuen Branch anlegen (z. B. `romme`) und darin die Datei `metadata/io.github.jonasverzockt.romme.yml` mit dem Inhalt des Entwurfs anlegen. Die Kommentarzeilen oben (`# Draft build recipe …`) dabei weglassen.
4. **Merge Request** an `fdroid/fdroiddata` stellen und die Vorlage „App inclusion“ ausfüllen. Die Prüfer bauen die App und melden sich mit Rückfragen; die leite mir weiter.
5. **Optional:** Bildschirmfotos als PNG/JPG nach `fastlane/metadata/android/de-DE/images/phoneScreenshots/` (und `en-US/…`), z. B. `1.png`, `2.png`. Ohne sie zeigt F-Droid nur Icon und Text.

## Wichtig zu wissen

- **Eigene Signatur:** F-Droid baut die App selbst und signiert sie mit eigenem Schlüssel. Wer die APK aus den GitHub Releases hat, kann nicht direkt auf die F-Droid-Version aktualisieren, sondern muss neu installieren. Lokale Daten gehen dabei verloren, Konto-Daten nicht (Sync).
- **Offene Frage für die Prüfer:** Der `versionCode` wird in `app/build.gradle` aus der `package.json` berechnet. Ob die automatische Update-Erkennung von F-Droid das so lesen kann, ist ungeklärt. Notfalls tragen wir den Wert fest ein.
- **Beta-Versionen:** F-Droid sucht neue Versionen über Tags der Form `vX.Y.Z`. Auch Tags auf beta (z. B. `v4.5.0`) zählen dann als neue F-Droid-Version. Das ist so gewollt.
- **Node.js im Bau:** Die Weboberfläche wird mit Node.js gebaut. Der Entwurf lädt die offizielle Node-Version mit Prüfsumme von nodejs.org. Ob die Prüfer das akzeptieren oder einen anderen Weg wollen, entscheiden sie.

## Quellen

- Aufnahmerichtlinien: <https://f-droid.org/docs/Inclusion_Policy/>
- Einreichung: <https://f-droid.org/docs/Submitting_to_F-Droid_Quick_Start_Guide/>
- Format der Bauanleitung: <https://f-droid.org/docs/Build_Metadata_Reference/>
- Store-Texte im Quellcode (fastlane): <https://f-droid.org/docs/All_About_Descriptions_Graphics_and_Screenshots/>
- Signatur durch F-Droid: <https://f-droid.org/docs/Reproducible_Builds/>
