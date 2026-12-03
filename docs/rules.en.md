# Rummy – Rulebook

> Language: English · Deutsche Version: [regeln.md](regeln.md)
> Status: draft v0.6 – house rules defined by the project owner. Not "official" rules.

## 1. Equipment and players

- 2 to 8 players, **2 to 6 recommended**.
- 2 rummy decks of 55 cards = **110 cards**: 2 × 52 cards (clubs, spades, hearts, diamonds; 2–10, jack, queen, king, ace) + **6 jokers**.
- **Warning from 7 players on:** only few cards remain in the draw pile.

| Players | dealt (n × 12 + 1) | left in draw pile |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Suit order:** clubs ♣ > spades ♠ > hearts ♥ > diamonds ♦.
  Used for sorting the hand and for laying a set (same rank), so it is clear which card a joker represents.

## 2. Dealing and order of play

- The players choose the first dealer freely (e.g. the oldest or youngest); the app asks for it. **In multiplayer** the dealer is chosen at random.
- The dealer moves **clockwise** each round.
- Every player gets **12 cards**. The player **left of the dealer** gets **13 cards**, starts and first discards one card. **This first discard counts as their first turn.**
- Play proceeds **clockwise**.
- The remaining cards form the face-down **draw pile**, discarded cards the face-up **discard pile**.

## 3. The 8 rounds (round contracts)

| Round | Contract | Meaning |
|---|---|---|
| 1 | 3 in a run | one run of at least 3 cards |
| 2 | 3 of a kind | one set of 3 cards |
| 3 | 3/3 | one run of at least 3 **and** one set of 3 |
| 4 | 4 in a run | one run of at least 4 cards |
| 5 | 4 of a kind | one set of 4 cards |
| 6 | 4/4 | one run of at least 4 **and** one set of 4 |
| 7 | 7 in a row | one run of at least 7 cards |
| 8 | Hand | after drawing, 13 cards: lay down 12 cards at once in any valid combinations and discard the 13th |

Combinations longer than required are allowed (option 9.5 can restrict this).
The round list can be freely edited via option 9.13.

## 4. A turn

1. **Draw:** the top card of the draw pile **or** the top card of the discard pile.
   - A card taken from the discard pile does not have to be used immediately (option 9.7).
   - It may **not be discarded again in the same turn**.
2. **Meld / lay off** (optional, see section 5).
3. **Discard:** every turn ends by discarding exactly one card – **also when going out**.
   Consequence: a player must always keep one card to discard.

If the draw pile is empty, the discard pile **except its top card** is shuffled and used as the new draw pile; the top card stays face up.

**Round without a winner:** when the draw pile is **empty for the sixth time**, the round ends without anyone going out. All players count their remaining cards (section 8).

### 4.1 Turn timer expired
If the timer (option 9.3) runs out, the app finishes the turn automatically:
1. If the player has not drawn yet: draw from the **draw pile**.
2. Discard a **random** card from the hand. Any card is possible, but weighted:

| Card | Weight |
|---|---|
| single card that fits no combination | 4 |
| card belonging to a possible combination | 2 |
| joker | 1 |

## 5. Melding ("coming out") and laying off

- During the **first lap** (each player's first turn of a round) **nobody may come out** (can be switched off via option 9.12).
- The **round contract must be laid down at once**.
- After coming out, a player may – **already in the same turn** and in later turns – **lay further combinations** and **lay off on other players' melds**, also with jokers.
- A player may **swap jokers** already in the turn they come out.
- **Instant hand:** in rounds 1–7 a player may, from the second lap on, come out and go out in one turn (see option 9.2).
- Validly melded or laid-off cards may **not be taken back**.

## 6. Combinations

### 6.1 Run
- Cards of **one suit** in unbroken sequence.
- The ace may be **low** (A-2-3), **high** (Q-K-A) and **around the corner** (K-A-2).
- Length is **unlimited**. A run may exceed 13 cards and repeat (e.g. … K-A-2 … K-A), which is possible with 2 decks. Option 9.6 limits this.

### 6.2 Set ("of a kind")
- Cards of the **same rank**, **each suit at most once**.
- A set of 4 therefore contains all four suits.
- Laid in suit order ♣ ♠ ♥ ♦; a joker sits in the position of the suit it represents.

### 6.3 Jokers
- A joker can represent any card. The player decides which when melding; a joker at the end of a run represents exactly the card at that end (e.g. the 4 in joker-5-6-7).
- **Jokers may never lie directly next to each other** – in runs and in sets. At the start or end of a combination they are allowed.
- Set of 3: **at most 1 joker**. Set of 4: **at most 2 jokers**. If a set of 3 grows to 4 cards by laying off, the limit for 4 applies (at most 2 jokers, not adjacent).
- In runs (including round 7) the number is limited only by the no-adjacent rule.
- **Swapping a joker:** only a player who **has already come out** (also in the same turn), and only for **exactly the card the joker represents** – in one's own and in other players' combinations. The swapped joker does not have to be melded immediately (option 9.4).
- Jokers may be **discarded** and **picked up** from the discard pile (option 9.8).

## 7. Checking and challenging

- **Default:** the app allows invalid melds. A move is only checked when a player presses **"Challenge"**.
- A challenge is possible **until the next player draws a card**. After that the move stands, even if it was invalid.
- **Invalid move challenged:** the move is **taken back without penalty**. The player **keeps the card they drew** and plays their turn again.
- **Valid move challenged (false challenge):** recorded in the game log, no consequence by default (option 9.10).
- **Option 9.9:** automatic validation – invalid melds are then impossible.

## 8. Scoring

- The round ends as soon as a player goes out.
- **The player who goes out: 0 points.**
- All others score the sum of their remaining cards as **plus points**:

| Card | Points |
|---|---|
| 2–10 | face value |
| jack, queen, king | 10 |
| ace | 11 |
| joker | 50 |

- After 8 rounds the player with **the fewest points** wins.
- **Tie:** equal points = equal rank.

### 8.1 A player leaves the game

**When playing in the app (local and multiplayer):**
- Leaving counts as unfair play.
- At the end of the game the player gets **500 points more than the total score of the worst player still in the game** and thus finishes last.
- Leaving is recorded in the player's account. **More than 6 left online games in the last 3 months** → visible flag (⚠ next to the name), no other consequence. Only online play counts, because the server sees leaving there itself (leaving, 5 minutes away, 3 missed turns); local games are recorded but do not count for the flag.
- The other players continue. If **only one player** is left, the game ends at once.
- Guest players: nothing is stored on the server.

**When keeping score of a real game (score keeper):**
- Button **"Player left"**.
- No penalty points, no storage, no flag.
- The player is **not listed in the final ranking**, as they quit.

## 9. Optional rules

Each option can be toggled individually.

| No. | Option | Default |
|---|---|---|
| 9.1 | **Robber rummy:** melded combinations – including other players' – may be rearranged; runs may be split or single cards taken for one's own combinations. Every combination must still have at least 3 connected cards afterwards. A joker may not be moved (it keeps its card), only swapped. Details below. | off |
| 9.2 | **Instant-hand bonus:** if a player lays everything at once and goes out in rounds 1–7, **all other players' remaining cards count double**. Not in round 8. | off |
| 9.3 | **Turn timer:** time limit per turn, adjustable (default **60 seconds**). Optional locally, mandatory in multiplayer. Expiry see 4.1. | local off / online on |
| 9.4 | A swapped joker must be melded in the same turn. | off |
| 9.5 | When coming out, combinations must be exactly as long as required. | off |
| 9.6 | **Limited run length:** at most 13 cards, no card twice in one run. | off |
| 9.7 | A card taken from the discard pile must be used in the same turn. | off |
| 9.8 | Jokers may not be discarded / not be picked up from the discard pile. | off |
| 9.9 | Automatic validation of every move instead of "Challenge". | off |
| 9.10 | Penalty points for a false challenge (default 5, adjustable), added to that round's score. | off |
| 9.11 | **Special rules for round 8**, each switchable: **(a)** double points in round 8; **(b)** no drawing from the discard pile in round 8; **(c)** coming out already in the first lap allowed in round 8. | all off |
| 9.12 | **Allow coming out in the first lap.** | off (= ban applies) |
| 9.13 | **Freely editable round list:** define contracts, number and order of rounds (custom variants). | off (= 8 standard rounds) |
| 9.14 | **Practice mode:** open cards and hints for beginners. Not counted in statistics. Details below. | off |

### 9.1 Robber rummy in detail

- Only a player who **has already come out** (also in the same turn) may rearrange.
- The **round contract** must be laid from **one's own hand** when coming out; cards from the table do not count for it.
- Cards taken from the table must go **back onto the table in the same turn** – into new or existing combinations. Taking them into the hand is not allowed.
- At the end of the turn **every combination on the table must be valid**. A combination may also be **dissolved completely** if all its cards end up in other combinations.
- Examples: splitting a run (3-4-5-6-7-8 → 3-4-5 and 6-7-8), taking end cards of a run as long as 3 connected cards remain, taking one card from a set of 4.
- A **joker is not moved**: it may not be taken from the table or moved into another combination, and it **keeps its card**. Cards around it may be rearranged as long as it still represents the same card afterwards (e.g. 5♥ 6♥ ★ 8♥ 9♥ 10♥ with ★ = 7♥ → 5♥ 6♥ ★ and 8♥ 9♥ 10♥). It only leaves the table by being swapped (6.3).
- Newly formed combinations belong to the player who builds them; changed ones keep their owner.
- A player who **goes out** this way wins the round as usual – as long as one card remains to discard.

### 9.14 Practice mode in detail

- **Open cards:** all hands are visible to everyone; the device does not have to be passed on face down.
- **Hints:** combinations in the hand are marked; the app shows whether you can come out or what is still missing; wrong moves are explained at once (automatic checking as in 9.9); a discard tip; when laying off, matching combinations on the table are marked.
- The game is scored as usual but **not counted for statistics and ranking**, and is marked "practice" in the list.
