# Rummy – Rulebook

> Language: English · Deutsche Version: [regeln.md](regeln.md)
> Status: draft v0.1 – house rules defined by the project owner. Not "official" rules.

## 1. Equipment and players

- 2 to 8 players.
- 2 rummy decks of 55 cards = **110 cards**: 2 × 52 cards (clubs, spades, hearts, diamonds; 2–10, jack, queen, king, ace) + **6 jokers**.
- **Suit order:** clubs ♣ > spades ♠ > hearts ♥ > diamonds ♦.
  Used for sorting the hand and for laying a set (same rank), so it is clear which card a joker represents.

## 2. Dealing and order of play

- The players choose the first dealer freely (e.g. the oldest or youngest).
- The dealer moves **clockwise** each round.
- Every player gets **12 cards**. The player **left of the dealer** gets **13 cards**, starts and first discards one card.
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

## 4. A turn

1. **Draw:** the top card of the draw pile **or** the top card of the discard pile.
   A card taken from the discard pile does not have to be used immediately (option 9.7).
2. **Meld / lay off** (optional, see section 5).
3. **Discard:** every turn ends by discarding exactly one card – **also when going out**.
   Consequence: a player must always keep one card to discard.

If the draw pile is empty, the discard pile is shuffled and used as the new draw pile.

## 5. Melding ("coming out") and laying off

- During the **first lap** (each player's first turn of a round) **nobody may come out**.
- The **round contract must be laid down at once**.
- After coming out, a player may – also in later turns – **lay further combinations** and **lay off on other players' melds**.
- Validly melded or laid-off cards may **not be taken back**.

## 6. Combinations

### 6.1 Run
- Cards of **one suit** in unbroken sequence.
- The ace may be **low** (A-2-3), **high** (Q-K-A) and **around the corner** (K-A-2).
- Length is unlimited (option 9.6).

### 6.2 Set ("of a kind")
- Cards of the **same rank**, **each suit at most once**.
- A set of 4 therefore contains all four suits.
- Laid in suit order ♣ ♠ ♥ ♦; a joker sits in the position of the suit it represents.

### 6.3 Jokers
- A joker can represent any card.
- **Jokers may never lie directly next to each other** – in runs and in sets. At the start or end of a combination they are allowed.
- Set of 3: **at most 1 joker**. Set of 4: **at most 2 jokers**.
- In runs the number is limited only by the no-adjacent rule.
- **Swapping a joker:** only a player who **has already come out**, and only for **exactly the card the joker represents**. The swapped joker does not have to be melded immediately (option 9.4).
- Jokers may be **discarded** and **picked up** from the discard pile (option 9.8).

## 7. Checking and challenging

- **Default:** the app allows invalid melds. A move is only checked when a player presses **"Challenge"**.
- A challenge is possible **until the next player draws a card**. After that the move stands, even if it was invalid.
- **Invalid move challenged:** the move is **taken back without penalty**.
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

## 9. Optional rules

Each option can be toggled individually. Default in the last column.

| No. | Option | Default |
|---|---|---|
| 9.1 | **Robber rummy:** melded combinations – including other players' – may be rearranged; runs may be split or single cards taken for one's own combinations. Every combination must still have at least 3 connected cards afterwards. A joker may not be moved (it keeps its card), only swapped. | off |
| 9.2 | **Instant-hand bonus:** if a player lays everything at once and goes out in rounds 1–7, **all other players' remaining cards count double**. Not in round 8. | off |
| 9.3 | **Turn timer:** time limit per turn, adjustable. Optional locally, mandatory in multiplayer. | local off / online on |
| 9.4 | A swapped joker must be melded in the same turn. | off |
| 9.5 | When coming out, combinations must be exactly as long as required. | off |
| 9.6 | Maximum run length (adjustable). | off |
| 9.7 | A card taken from the discard pile must be used in the same turn. | off |
| 9.8 | Jokers may not be discarded / not be picked up from the discard pile. | off |
| 9.9 | Automatic validation of every move instead of "Challenge". | off |
| 9.10 | Penalty points for a false challenge (default 5, adjustable), added to that round's score. | off |
| 9.11 | Special rules for round 8. | open |

## 10. Open points

See "Open questions" in [plan.en.md](plan.en.md).
