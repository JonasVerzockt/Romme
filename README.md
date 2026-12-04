# Romme

**🇩🇪 [Deutsch](#deutsch) · 🇬🇧 [English](#english)** · Technik / Build: [BUILD.md](BUILD.md)

---

## Deutsch

Romme ist eine freie Open-Source-App für **Rommé**, genauer für die deutsche Variante mit **8 Runden und festen Auslege-Vorgaben** (z. B. „3 laufend + 3 gleiche“).
Du kannst damit am echten Kartentisch die Punkte zählen, auf einem Gerät nach den Regeln spielen, gegen Computergegner üben oder online gegen Freunde und andere Spieler antreten.

> **Stand:** Version 4.0 – die erste stabile Version (Hauptzweig `main`). Neuere Vorabversionen erscheinen weiter als Beta.

### Was die App kann

**🧮 Punkte zählen (Spielblock)**
- Pro Spieler die Summe eintippen oder einfach die Restkarten antippen. Die App rechnet selbst.
- Laufende Summen, Rangliste und geteilte Plätze bei Gleichstand.
- Funktioniert ohne Konto und ohne Internet.

**🃏 Auf einem Gerät spielen**
- Komplettes Rommé nach Regelwerk. Das Gerät wird reihum weitergegeben, und nur der Spieler am Zug sieht seine Karten.
- Mitspieler können per QR-Code mit dem eigenen Konto beitreten, damit Statistiken bei ihnen landen.
- **Eine Taste „Legen“:** Die App erkennt selbst, ob die ausgewählten Karten eine Folge oder ein Satz sind.
- **Joker und Ass:** Gibt es mehrere Möglichkeiten (Ass unten, oben oder über die Ecke K‑A‑2, Joker vorne oder hinten, Farbe eines Jokers im Satz), fragt die App nach.
- **Tisch-Zoom:** Einzelne Bereiche (Ablage, Auslagen eines Spielers) vergrößert ansehen.
- Die **zuletzt gezogene Karte** wird in der Hand hochgerückt angezeigt, bis du sie antippst.
- **Karten selbst sortieren:** nach Farbe, nach Wert oder per Ziehen in deine eigene Reihenfolge.
- Alle optionalen Hausregeln: Räuber-Rommé, Handrommé-Bonus, Zug-Timer, Joker-Regeln, begrenzte Folgenlänge und mehr.

**🤖 Computergegner**
- Drei Stufen: *leicht*, *mittel* und *schwer*. „Schwer“ zählt Karten und denkt einige Züge voraus. Dafür spielt es die möglichen Abwürfe an vielen zufällig angenommenen Kartenverteilungen durch. Computergegner sehen nie in fremde Hände oder in den Stapel.
- Lokal auch **ohne Konto**. Die Statistik bleibt dann auf dem Gerät und lässt sich beim Anlegen eines Kontos oder bei der Anmeldung **ins Konto übernehmen**.
- Ohne automatische Prüfung legen sie **Einspruch** gegen falsche Züge ein.
- Online: Gastgeber setzen Computergegner an freie Plätze. Die automatische Suche füllt auf Wunsch mit Computergegnern auf, auch über Partner-Server hinweg. In der Rangliste zählt nur, wie die Menschen untereinander abschneiden.

**🎓 Übungsmodus**
- Alle Hände offen und Tipps direkt an den Karten: Welche Karten schon eine Kombination bilden, was **mit Joker** legbar wäre, was am Tisch anpasst und was du am besten abwirfst.
- Hinweis, ob und wann du rauskommen kannst und was dir für die Vorgabe noch fehlt.

**🌐 Online spielen**
- Private Tische (Einladung per Code oder QR) und öffentliche Tische (Lobby).
- **Live** spielen oder **gemütlich** über Stunden und Tage, mit Benachrichtigungen (Web Push und UnifiedPush) und Nachtruhe.
- Automatische Partnersuche nach Spielstärke, alleine oder mit Freunden.
- Der Server prüft jeden Zug, dazu kommen Zug-Timer, Schnellnachrichten und die Ping-Anzeige.
- **Freunde:** folgen, Online-Status sehen, einladen, blockieren.
- **Ranglisten** (OpenSkill), insgesamt und pro Quartal.
- **Crossplay:** Mit deinem Konto auch an Tischen befreundeter Server spielen, mit Freunden dort und in der automatischen Suche.
- **Fair Play:** Wer viele Online-Partien verlässt, bekommt eine sichtbare Markierung.

**📊 Statistiken und Abzeichen:** persönliche Auswertung deiner Partien, filterbar nach Gegnern (Menschen oder Computer).

**🔄 Geräte-Sync:** Spielblöcke, lokale Partien, Einstellungen und Statistik über dein Konto auf allen Geräten. Ende-zu-Ende-verschlüsselt mit eigener Sync-Passphrase, der Server kann nichts davon lesen.

**🔒 Eigener Server möglich:** Das Konto liegt auf einem Server deiner Wahl. Du kannst ihn selbst betreiben (Docker, Anleitung für Proxmox), auf Wunsch mit bestätigtem Betreiber-Abzeichen.

**🌍 Sprachen:** Deutsch und Englisch, dazu als Entwurf Französisch, Spanisch, Italienisch, Ukrainisch, Portugiesisch, Polnisch, Niederländisch, Türkisch, Russisch und Esperanto. Die App startet in der Sprache des Geräts (sonst Englisch). **🇺🇦🏳️‍🌈** Wir stehen an der Seite der Ukraine – und hier sind alle willkommen. **Barrierearm:** Farbenblind-Modus und wahlweise klassische Bildkarten.

### App bekommen

| Plattform | So geht's |
|---|---|
| **Android** (12+) | APK aus den [GitHub Releases](https://github.com/JonasVerzockt/Romme/releases). Automatische Updates mit [Obtainium](https://github.com/ImranR98/Obtainium): `obtainium://add/https://github.com/JonasVerzockt/Romme` |
| **Windows, macOS, iPhone, iPad** | Web-Version im Browser: [romme.jonasverzocktserver.de:7843](https://romme.jonasverzocktserver.de:7843), dann „Zum Home-Bildschirm“ bzw. „App installieren“. Läuft offline und aktualisiert sich selbst. |
| **Linux** (x86_64) | Aus den [Releases](https://github.com/JonasVerzockt/Romme/releases): **AppImage** (aktualisiert sich nach Rückfrage selbst), `.deb` oder `.rpm` |

### Regeln
Das vollständige Regelwerk mit allen Optionen: [docs/regeln.md](docs/regeln.md)

### Eigenen Server betreiben
Server-Image `ghcr.io/jonasverzockt/romme-server` · [deploy/README.md](deploy/README.md) · Proxmox: [deploy/PROXMOX.de.md](deploy/PROXMOX.de.md)

### Mitmachen
Feedback zu Regeln, Fehlern und Ideen bitte als Issue. Wie man die App selbst baut, steht in [BUILD.md](BUILD.md).

---

## English

Romme is a free, open-source app for **Rommé**, the German contract rummy played in **8 rounds with fixed contracts** (e.g. "run of 3 + set of 3").
Use it to keep score at a real card table, play by the rules on one shared device, practise against computer opponents, or play online with friends and other players.

> **Status:** version 4.0 – the first stable version (main branch `main`). Newer previews keep coming as betas.

### What it does

**🧮 Score keeper**
- Type each player's sum or simply tap the remaining cards; the app adds them up.
- Running totals, ranking, shared places on ties.
- Works without an account and offline.

**🃏 Play on one device**
- Full rules-based Rommé. The device is passed around, and only the player whose turn it is sees their hand.
- Other players can join with their own account via QR code, so the statistics go to them.
- **One "Lay" button:** the app recognises by itself whether the selected cards are a run or a set.
- **Jokers and aces:** when there is more than one option (ace low, high or round the corner K‑A‑2, joker at either end, joker suit in a set), the app asks.
- **Table zoom:** enlarge single areas (discard pile, one player's melds).
- The **card you just drew** is shown raised in your hand until you tap it.
- **Sort your cards:** by suit, by rank, or drag them into your own order.
- All optional house rules: robber rummy, instant-hand bonus, turn timer, joker rules, limited run length and more.

**🤖 Computer opponents**
- Three levels: *easy*, *medium* and *hard*. "Hard" counts cards and thinks a few turns ahead: it plays its possible discards through on many randomly imagined deals. Computer opponents never look at other hands or the draw pile.
- Locally also **without an account**. The statistics then stay on the device and can be **moved into your account** when you register or sign in.
- Without automatic checking they **challenge** wrong turns.
- Online: hosts put computer opponents on free seats. Automatic matchmaking can fill up with computer opponents if you want, also across partner servers. The ranking only counts how the people do among each other.

**🎓 Practice mode**
- All hands open, with hints right on the cards: which cards already form a combination, what could be laid **with a joker**, what fits on the table and what to discard.
- Tells you whether and when you can come out and what you still miss for the contract.

**🌐 Online play**
- Private tables (invite by code or QR) and public tables (lobby).
- Play **live** or **leisurely** over hours or days, with notifications (Web Push and UnifiedPush) and quiet hours.
- Automatic matchmaking by rating, alone or with friends.
- The server checks every move; there are also a turn timer, quick messages and a ping display.
- **Friends:** follow, see who is online, invite, block.
- **Rankings** (OpenSkill), all-time and per quarter.
- **Crossplay:** use your account at tables on partner servers, with friends there and in automatic matchmaking.
- **Fair play:** players who leave many online games get a visible mark.

**📊 Statistics and badges:** personal stats on your games, filterable by opponents (people or computer).

**🔄 Device sync:** score sheets, local games, settings and statistics on all your devices via your account. End-to-end encrypted with your own sync passphrase; the server cannot read any of it.

**🔒 Self-hostable:** your account lives on a server of your choice. You can run your own (Docker, Proxmox guide), optionally with a verified operator badge.

**🌍 Languages:** German and English, plus French, Spanish, Italian, Ukrainian, Portuguese, Polish, Dutch, Turkish, Russian and Esperanto as drafts. The app starts in the device's language (else English). **🇺🇦🏳️‍🌈** We stand with Ukraine – and everyone is welcome here. **Accessibility:** colour-blind mode and optional classic card faces.

### Get the app

| Platform | How |
|---|---|
| **Android** (12+) | APK from [GitHub Releases](https://github.com/JonasVerzockt/Romme/releases). Automatic updates via [Obtainium](https://github.com/ImranR98/Obtainium): `obtainium://add/https://github.com/JonasVerzockt/Romme` |
| **Windows, macOS, iPhone, iPad** | Web version: [romme.jonasverzocktserver.de:7843](https://romme.jonasverzocktserver.de:7843), then "Add to Home Screen" / "Install app". Works offline and updates itself. |
| **Linux** (x86_64) | From [Releases](https://github.com/JonasVerzockt/Romme/releases): **AppImage** (updates itself after you confirm), `.deb` or `.rpm` |

### Rules
Full rulebook with all options: [docs/rules.en.md](docs/rules.en.md)

### Run your own server
Server image `ghcr.io/jonasverzockt/romme-server` · [deploy/README.md](deploy/README.md) · Proxmox: [deploy/PROXMOX.en.md](deploy/PROXMOX.en.md)

### Contributing
Feedback on rules, bugs and ideas is welcome as issues. How to build the app yourself: [BUILD.md](BUILD.md).

---

## Lizenz / License

- Alles außer `server/` / everything except `server/`: **MIT**, see [LICENSE](LICENSE)
- `server/`: **GNU AGPL-3.0**, see [server/LICENSE](server/LICENSE)

Fremdkomponenten behalten ihre eigenen Lizenzen. / Third-party components keep their own licenses.
