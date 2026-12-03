# Ramino – Regolamento

> Lingua: italiano (bozza, traduzione non rivista) · Originale tedesco: [regeln.md](regeln.md) · English: [rules.en.md](rules.en.md)
> Stato: bozza v0.6 – regole della casa stabilite dal responsabile del progetto. Non sono regole «ufficiali». In caso di dubbio vale la versione tedesca.

## 1. Materiale e giocatori

- Da 2 a 8 giocatori, **consigliati da 2 a 6**.
- 2 mazzi da ramino da 55 carte = **110 carte**: 2 × 52 carte (fiori, picche, cuori, quadri; 2–10, Fante, Donna, Re, Asso) + **6 jolly**.
- **Avviso da 7 giocatori in su:** nel mazzo restano poche carte.

| Giocatori | distribuite (n × 12 + 1) | rimaste nel mazzo |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Ordine dei semi:** fiori ♣ > picche ♠ > cuori ♥ > quadri ♦.
  Vale per ordinare la mano e per calare un gruppo (stesso valore), così si capisce quale carta rappresenta un jolly.

## 2. Distribuzione e ordine di gioco

- I giocatori scelgono liberamente il primo mazziere (ad es. il più anziano o il più giovane); l’app lo chiede. **In multigiocatore** viene scelto a caso.
- Il mazziere cambia a ogni manche **in senso orario**.
- Ogni giocatore riceve **12 carte**. Il giocatore **alla sinistra del mazziere** riceve **13 carte**, inizia e come prima cosa scarta una carta. **Questo primo scarto conta come il suo primo turno.**
- Si gioca **in senso orario**.
- Le carte rimanenti formano il **mazzo** coperto, le carte scartate la **pila degli scarti** scoperta.

## 3. Le 8 manche (obiettivi di manche)

| Manche | Obiettivo | Significato |
|---|---|---|
| 1 | Scala di 3 | una scala di almeno 3 carte |
| 2 | Gruppo di 3 | un gruppo di 3 carte |
| 3 | 3/3 | una scala di almeno 3 **e** un gruppo di 3 |
| 4 | Scala di 4 | una scala di almeno 4 carte |
| 5 | Gruppo di 4 | un gruppo di 4 carte |
| 6 | 4/4 | una scala di almeno 4 **e** un gruppo di 4 |
| 7 | Scala di 7 | una scala di almeno 7 carte |
| 8 | Chiusura in mano | dopo aver pescato, 13 carte: calare 12 carte tutte insieme in combinazioni valide a piacere e scartare la 13ª |

Sono ammesse combinazioni più lunghe del richiesto (l’opzione 9.5 può limitarlo).
L’elenco delle manche si può modificare liberamente con l’opzione 9.13.

## 4. Svolgimento di un turno

1. **Pescare:** la carta in cima al mazzo **oppure** la carta in cima alla pila degli scarti.
   - Una carta presa dalla pila degli scarti non deve essere usata subito (opzione 9.7).
   - **Non può essere scartata di nuovo nello stesso turno**.
2. **Calare / attaccare** (facoltativo, vedi sezione 5).
3. **Scartare:** ogni turno termina scartando esattamente una carta – **anche quando chiudi**.
   Ne consegue che devi sempre tenere una carta da scartare.

Se il mazzo è vuoto, la pila degli scarti **tranne la carta in cima** viene mescolata e usata come nuovo mazzo; la carta in cima resta scoperta.

**Manche senza vincitore:** quando il mazzo è **vuoto per la sesta volta**, la manche termina senza che nessuno abbia chiuso. Tutti i giocatori contano le carte rimaste in mano (sezione 8).

### 4.1 Timer del turno scaduto
Se il timer (opzione 9.3) scade, l’app completa il turno automaticamente:
1. Se non hai ancora pescato: pesca dal **mazzo**.
2. Scarta una carta **a caso** dalla mano. Ogni carta è possibile, ma con un peso:

| Carta | Peso |
|---|---|
| carta singola che non rientra in nessuna combinazione | 4 |
| carta che fa parte di una possibile combinazione | 2 |
| jolly | 1 |

## 5. Calare («aprire») e attaccare

- **Durante il primo giro** (il primo turno di ogni giocatore in una manche) **nessuno può aprire** (disattivabile con l’opzione 9.12).
- L’**obiettivo della manche va calato tutto in una volta**.
- Dopo aver aperto puoi – **già nello stesso turno** e nei turni successivi – **calare altre combinazioni** e **attaccare alle combinazioni degli altri giocatori**, anche con i jolly.
- Già nel turno in cui apri puoi **scambiare jolly**.
- **Chiusura in mano:** nelle manche 1–7, dal secondo giro in poi, puoi aprire e chiudere in un unico turno (vedi opzione 9.2).
- Le carte calate o attaccate validamente **non possono essere riprese**.

## 6. Combinazioni

### 6.1 Scala
- Carte **dello stesso seme** in sequenza senza buchi.
- L’Asso può stare **in basso** (A-2-3), **in alto** (Q-K-A) e **a cavallo** (K-A-2).
- La lunghezza **non è limitata**. Una scala può superare le 13 carte e ripetersi (ad es. … K-A-2 … K-A), cosa possibile con 2 mazzi. L’opzione 9.6 lo limita.

### 6.2 Gruppo («uguali»)
- Carte **dello stesso valore**, **ogni seme al massimo una volta**.
- Un gruppo di 4 contiene quindi tutti e quattro i semi.
- Si cala nell’ordine dei semi ♣ ♠ ♥ ♦; un jolly occupa la posizione del seme che rappresenta.

### 6.3 Jolly
- Un jolly può rappresentare qualsiasi carta. Quale, lo decide il giocatore quando lo cala; un jolly all’estremità di una scala rappresenta esattamente la carta di quell’estremità (ad es. il 4 in jolly-5-6-7).
- **I jolly non possono mai stare uno accanto all’altro** – né nelle scale né nei gruppi. All’inizio o alla fine di una combinazione sono ammessi.
- Gruppo di 3: **al massimo 1 jolly**. Gruppo di 4: **al massimo 2 jolly**. Se un gruppo di 3 diventa di 4 carte perché qualcuno attacca, vale il limite per 4 (al massimo 2 jolly, non adiacenti).
- Nelle scale (anche nella manche 7) il numero è limitato solo dalla regola dei jolly non adiacenti.
- **Scambiare un jolly:** solo chi **ha già aperto** (anche nello stesso turno), e solo con **esattamente la carta che il jolly rappresenta** – nelle proprie combinazioni e in quelle degli altri. Il jolly ottenuto con lo scambio non deve essere calato subito (opzione 9.4).
- I jolly possono essere **scartati** e **raccolti** dalla pila degli scarti (opzione 9.8).

## 7. Controllo e contestazione

- **Predefinito:** l’app consente anche giocate non valide. La giocata viene controllata solo quando un giocatore preme **«Contesta»**.
- Si può contestare **finché il giocatore successivo non pesca una carta**. Dopo, la giocata resta valida anche se era sbagliata.
- **Giocata non valida contestata:** la giocata viene **annullata senza penalità**. Il giocatore **tiene la carta pescata** e rigioca il turno.
- **Giocata valida contestata (contestazione infondata):** viene annotata nel registro di gioco, per impostazione predefinita senza conseguenze (opzione 9.10).
- **Opzione 9.9:** controllo automatico – le giocate non valide diventano impossibili.

## 8. Punteggio

- La manche termina non appena un giocatore chiude.
- **Chi chiude: 0 punti.**
- Tutti gli altri ricevono la somma delle carte rimaste in mano come **punti a carico**:

| Carta | Punti |
|---|---|
| 2–10 | valore nominale |
| Fante, Donna, Re | 10 |
| Asso | 11 |
| Jolly | 50 |

- Dopo 8 manche vince chi ha **meno punti**.
- **Parità:** stessi punti = stesso piazzamento.

### 8.1 Un giocatore abbandona la partita

**Quando si gioca nell’app (in locale e in multigiocatore):**
- Abbandonare è considerato gioco scorretto.
- A fine partita il giocatore riceve **500 punti in più del punteggio totale del peggior giocatore ancora in gioco** e finisce così all’ultimo posto.
- L’abbandono viene registrato nell’account del giocatore. **Più di 6 partite online abbandonate negli ultimi 3 mesi** → segno visibile (⚠ accanto al nome), nessun’altra conseguenza. Conta solo il gioco online, perché lì è il server stesso a rilevare l’abbandono (uscita volontaria, 5 minuti di assenza, 3 turni saltati); le partite locali vengono registrate ma non contano per il segno.
- Gli altri giocatori continuano. Se resta **un solo giocatore**, la partita termina subito.
- Giocatori ospiti: nulla viene salvato sul server.

**Quando si tiene il punteggio di una partita reale (segnapunti):**
- Pulsante **«Giocatore uscito»**.
- Nessun punto di penalità, nessun salvataggio, nessun segno.
- Il giocatore **non compare nella classifica finale**, perché ha abbandonato.

## 9. Regole opzionali

Ogni opzione si può attivare singolarmente.

| N. | Opzione | Predefinito |
|---|---|---|
| 9.1 | **Ramino ladro:** le combinazioni calate – anche quelle degli altri giocatori – possono essere riorganizzate; puoi dividere le scale o prendere singole carte per le tue combinazioni. Dopo, ogni combinazione deve avere ancora almeno 3 carte collegate. Un jolly non può essere spostato (mantiene la sua carta), solo scambiato. Dettagli sotto. | disattivata |
| 9.2 | **Bonus chiusura in mano:** se un giocatore cala tutto in una volta e chiude nelle manche 1–7, **le carte rimaste a tutti gli altri contano doppio**. Non vale nella manche 8. | disattivata |
| 9.3 | **Timer del turno:** tempo limite per turno, regolabile (predefinito **60 secondi**). Facoltativo in locale, obbligatorio in multigiocatore. Scadenza: vedi 4.1. | locale disattivata / online attivata |
| 9.4 | Un jolly ottenuto con uno scambio deve essere calato nello stesso turno. | disattivata |
| 9.5 | Quando apri, le combinazioni devono essere lunghe esattamente quanto richiesto. | disattivata |
| 9.6 | **Lunghezza delle scale limitata:** al massimo 13 carte, nessuna carta due volte nella stessa scala. | disattivata |
| 9.7 | Una carta presa dalla pila degli scarti deve essere usata nello stesso turno. | disattivata |
| 9.8 | I jolly non possono essere scartati / non possono essere raccolti dalla pila degli scarti. | disattivata |
| 9.9 | Controllo automatico di ogni giocata invece di «Contesta». | disattivata |
| 9.10 | Punti di penalità per una contestazione infondata (predefinito 5, regolabile), sommati al punteggio di quella manche. | disattivata |
| 9.11 | **Regole speciali per la manche 8**, attivabili singolarmente: **(a)** punti doppi nella manche 8; **(b)** nella manche 8 non si pesca dalla pila degli scarti; **(c)** nella manche 8 è consentito aprire già nel primo giro. | tutte disattivate |
| 9.12 | **Consenti di aprire nel primo giro.** | disattivata (= vale il divieto) |
| 9.13 | **Elenco delle manche modificabile liberamente:** definisci obiettivi, numero e ordine delle manche (varianti personalizzate). | disattivata (= 8 manche standard) |
| 9.14 | **Modalità allenamento:** carte scoperte e suggerimenti per principianti. Non conta per le statistiche. Dettagli sotto. | disattivata |

### 9.1 Ramino ladro in dettaglio

- Può riorganizzare solo chi **ha già aperto** (anche nello stesso turno).
- L’**obiettivo della manche** va calato all’apertura con carte della **propria mano**; le carte prese dal tavolo non contano.
- Le carte prese dal tavolo devono **tornare sul tavolo nello stesso turno** – in combinazioni nuove o già esistenti. Non è consentito prenderle in mano.
- Alla fine del turno **ogni combinazione sul tavolo deve essere valida**. Una combinazione può anche essere **sciolta del tutto**, se tutte le sue carte finiscono in altre combinazioni.
- Esempi: dividere una scala (3-4-5-6-7-8 → 3-4-5 e 6-7-8), prendere le carte alle estremità di una scala finché restano 3 carte collegate, prendere una carta da un gruppo di 4.
- Un **jolly non si sposta**: non può essere preso dal tavolo né spostato in un’altra combinazione, e **mantiene la sua carta**. Le carte intorno a lui possono essere riorganizzate, purché dopo rappresenti ancora la stessa carta (ad es. 5♥ 6♥ ★ 8♥ 9♥ 10♥ con ★ = 7♥ → 5♥ 6♥ ★ e 8♥ 9♥ 10♥). Lascia il tavolo solo tramite scambio (6.3).
- Le combinazioni formate ex novo appartengono a chi le costruisce; quelle modificate mantengono il loro proprietario.
- Chi in questo modo **chiude** vince la manche come di consueto – purché gli resti una carta da scartare.

### 9.14 Modalità allenamento in dettaglio

- **Carte scoperte:** tutte le mani sono visibili a tutti; non serve passare il dispositivo a carte coperte.
- **Suggerimenti:** le combinazioni nella mano vengono evidenziate; l’app mostra se puoi aprire o cosa ti manca ancora; le giocate sbagliate vengono spiegate subito (controllo automatico come in 9.9); un consiglio su cosa scartare; quando attacchi, le combinazioni adatte sul tavolo vengono evidenziate.
- La partita viene conteggiata normalmente ma **non conta per statistiche e classifica**, e nell’elenco è contrassegnata come «Allenamento».
