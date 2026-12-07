# Romme auf F-Droid bringen

Stand: Dezember 2026. Diese Datei beschreibt, was im Repository vorbereitet ist und was du selbst tun musst.

## Schon vorbereitet

- **Kein Google-Baustein mehr im Android-Bau.** Das Gradle-Plugin `com.google.gms:google-services` ist entfernt. Benachrichtigungen laufen ohnehin über UnifiedPush (Apache-2.0).
- **Store-Texte** in `fastlane/metadata/android/de-DE` und `en-US`: Titel, Kurz- und Langbeschreibung, Icon, Änderungsnotiz (`changelogs/<versionCode>.txt`). F-Droid liest diesen Ordner automatisch aus dem Quellcode.
- **Entwurf der Bauanleitung:** `io.github.jonasverzockt.romme.yml` in diesem Ordner. Er baut ab Version 4.3.2, der ersten Version ohne den Google-Baustein.

## Was du tun musst

1. **Version 4.3.2 veröffentlichen** (Tag `v4.3.2`), damit es einen Stand ohne Google-Baustein gibt.
2. **Bildschirmfotos (optional, empfohlen):** PNG- oder JPG-Dateien nach `fastlane/metadata/android/de-DE/images/phoneScreenshots/` (und `en-US/…`), z. B. `1.png`, `2.png`.
3. **Konto auf gitlab.com anlegen** (kostenlos).
4. **fdroiddata forken:** <https://gitlab.com/fdroid/fdroiddata> → „Fork“.
5. Im Fork die Datei `metadata/io.github.jonasverzockt.romme.yml` mit dem Inhalt des Entwurfs anlegen, in einem neuen Branch.
6. **Merge Request** an `fdroid/fdroiddata` stellen und die Vorlage „App inclusion“ ausfüllen. Die Prüfer bauen die App und melden sich mit Rückfragen.

## Wichtig zu wissen

- **Eigene Signatur:** F-Droid baut die App selbst und signiert sie mit eigenem Schlüssel. Wer die APK aus den GitHub Releases hat, kann nicht direkt auf die F-Droid-Version aktualisieren, sondern muss neu installieren. Lokale Daten gehen dabei verloren, Konto-Daten nicht (Sync).
- **Offene Frage für die Prüfer:** Der `versionCode` wird in `app/build.gradle` aus der `package.json` berechnet. Ob die automatische Update-Erkennung von F-Droid das so lesen kann, ist ungeklärt. Notfalls tragen wir den Wert fest ein.
- **Node.js im Bau:** Die Weboberfläche wird mit Node.js gebaut. Der Entwurf lädt die offizielle Node-Version mit Prüfsumme von nodejs.org. Ob die Prüfer das akzeptieren oder einen anderen Weg wollen, entscheiden sie.

## Quellen

- Aufnahmerichtlinien: <https://f-droid.org/docs/Inclusion_Policy/>
- Einreichung: <https://f-droid.org/docs/Submitting_to_F-Droid_Quick_Start_Guide/>
- Format der Bauanleitung: <https://f-droid.org/docs/Build_Metadata_Reference/>
- Store-Texte im Quellcode (fastlane): <https://f-droid.org/docs/All_About_Descriptions_Graphics_and_Screenshots/>
- Signatur durch F-Droid: <https://f-droid.org/docs/Reproducible_Builds/>
