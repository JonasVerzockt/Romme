# Romme in den Microsoft Store bringen (als PWA)

Stand: Dezember 2026. Die Web-App unter <https://romme.jonasverzocktserver.de:7843/> wird mit PWABuilder (MIT, Open Source) als Store-Paket verpackt. Es gibt kein eigenes Windows-Programm und kein kostenpflichtiges Code-Signing-Zertifikat.

## Schon vorbereitet

- **Web-Manifest** (`apps/web/public/manifest.webmanifest`): Beschreibung, Sprache und Kategorien („games“, „entertainment“) sind ergänzt. Die Icons waren schon vorhanden. Wirksam wird das erst, wenn die neue Version auf deinem Server läuft.
- **Bildschirmfotos** in `screenshots/`: Deutsch und Englisch, 1366 × 768, PNG.
- **Store-Logo** `store-logo-300.png` (300 × 300).
- **Store-Texte** (unten): zum Hineinkopieren in Partner Center.

## Was du tun musst

1. **Entwicklerkonto (kostenlos):** <https://storedeveloper.microsoft.com> → „Get started for free“ → „Individual developer“. Du brauchst ein privates Microsoft-Konto (kein Arbeits- oder Schulkonto). Die Identität wird mit Ausweis und Selfie geprüft. Ein Einzelkonto lässt sich später nicht in ein Firmenkonto umwandeln.
2. **Datenschutzerklärung online stellen:** Die App überträgt mit Konto personenbezogene Daten (Anzeigename, Online-Spiele). Dann verlangt der Store eine Datenschutz-URL. Als Vorlage dienen `deploy/PRIVACY-TEMPLATE.de.md` und `.en.md` (keine Rechtsberatung). Trag die URL zusätzlich als `ROMME_PRIVACY_URL` am Server ein, damit sie auch in der App erscheint.
3. **Neue Version auf deinen Server bringen**, damit das erweiterte Manifest live ist.
4. **Namen reservieren:** Partner Center → „Apps and games“ → „New product“ → „MSIX or PWA app“ → Name eingeben (z. B. „Rommé“) → „Reserve product name“.
5. **Werte kopieren:** „Product management“ → „Product Identity“: **Package ID**, **Publisher ID** und **Publisher display name** notieren.
6. **Paket bauen:** <https://www.pwabuilder.com> → `https://romme.jonasverzocktserver.de:7843/` eingeben → „Start“. Zeigt die Seite „Action Items“, schick sie mir, dann behebe ich sie. Dann „Package For Stores“ → Windows → „Generate Package“. Die drei Werte aus Schritt 5 eintragen → „Download Package“. In der ZIP-Datei liegen eine `.msixbundle` und eine `.classic.appxbundle`.
7. **Einreichen:** In Partner Center „Start your submission“: Preis (kostenlos), Altersfreigabe (Fragebogen), unter „Packages“ **beide** Dateien hochladen, im Store-Eintrag Texte, Bildschirmfotos, Logo und Datenschutz-URL eintragen.
8. **Prüfung:** Laut Microsoft dauert sie meist 24 bis 48 Stunden.

**Später:** Neue App-Versionen kommen ohne neue Einreichung an, weil die Store-App die Web-App lädt. Nur Änderungen am Manifest brauchen ein neues Paket.

**Paket selbst bauen (falls PWABuilder.com ausfällt):** Den Paketdienst von PWABuilder lokal unter Windows 10/11 starten (Git, .NET SDK 10, Windows SDK 10.0.26100; im geklonten Repository `apps/pwabuilder-microsoft-store` → `dotnet run`). Dann in einem zweiten Fenster `make-package.ps1` aus diesem Ordner ausführen. Es speichert die ZIP-Datei unter `Downloads\romme-msstore.zip`.

**Ungeklärt:** Ob der Port 7843 in der Adresse Probleme macht, steht in keiner der gelesenen Quellen. Das zeigt sich beim Test in PWABuilder (Schritt 6).

## Store-Texte

### Deutsch

**Kurzbeschreibung:** Rommé mit 8 Runden und festen Auslege-Vorgaben: Punkte zählen, nach Regeln spielen, gegen Computergegner üben und online mit Freunden spielen. Frei und quelloffen.

**Beschreibung:**
Romme ist eine freie Open-Source-App für Rommé, genauer für die deutsche Variante mit 8 Runden und festen Auslege-Vorgaben (z. B. „3 laufend + 3 gleiche“).

• Punkte zählen am echten Kartentisch, auch ohne Konto und offline
• Komplettes Rommé nach Regelwerk auf einem Gerät, reihum weitergegeben
• Computergegner in drei Stufen, die nie in fremde Karten schauen
• Übungsmodus mit offenen Händen und Tipps an den Karten
• Online spielen: private und öffentliche Tische, live oder gemütlich über Tage
• Freunde, Ranglisten, Statistiken und Abzeichen
• Geräte-Sync, Ende-zu-Ende-verschlüsselt
• Alle optionalen Hausregeln, Farbenblind-Modus, 12 Sprachen (10 davon als Entwurf)

Quellcode: https://github.com/JonasVerzockt/Romme

**Bildunterschriften:** „Startseite“ · „Partie gegen drei Computergegner“

### English

**Short description:** Rommé with 8 rounds and fixed contracts: keep score, play by the rules, practise against computer opponents and play online with friends. Free and open source.

**Description:**
Romme is a free, open-source app for Rommé, the German contract rummy played in 8 rounds with fixed contracts (e.g. "run of 3 + set of 3").

• Keep score at a real card table, also without an account and offline
• Full rules-based Rommé on one shared device
• Computer opponents in three levels that never peek at other hands
• Practice mode with open hands and hints on the cards
• Online play: private and public tables, live or leisurely over days
• Friends, rankings, statistics and badges
• End-to-end encrypted device sync
• All optional house rules, colour-blind mode, 12 languages (10 of them drafts)

Source code: https://github.com/JonasVerzockt/Romme

**Captions:** "Home screen" · "Game against three computer opponents"

## Quellen

- Ablauf PWA → Microsoft Store mit PWABuilder, Pakete, Prüfdauer: <https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/microsoft-store>
- Kostenloses Entwicklerkonto: <https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account>
- Bildschirmfotos (mindestens 1, PNG, ab 1366 × 768), Store-Logo 300 × 300: <https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/screenshots-and-images>
- Datenschutzerklärung (Store-Richtlinie 10.5.1): <https://learn.microsoft.com/en-us/windows/apps/publish/store-policies>
- PWABuilder (MIT): <https://github.com/pwa-builder/PWABuilder>
