# Flip & Match: Spec

A memory game for two. Pairs of tiles lie face down; take turns flipping two at a time. A pair you match is yours and you keep flipping. A miss costs one of your tries, and when your tries are gone it's your partner's turn.

## Settings (lobby, host only)

| Setting | Options | Default |
|---|---|---|
| Mode | ⚔️ Versus (most pairs wins), 🤝 Together (clear the board with as few misses as you can) | Versus |
| Pairs | 8 (4×4), 12 (6×4), 18 (6×6), 24 (8×6) | 12 |
| Tries per turn | 1, 2, 3 | 3 |
| Deck | 🐾 Animals, 🍜 Food, 💕 Love, ✈️ Travel, 🎲 Mixed | Animals |
| Who goes first | the kit's `FirstChoice` (random, host, guest) | Random |

## Rules (`server/game.ts`)

- **Phases:** LOBBY → PLAY → OVER, then PLAY again on a new board (both press "Play again"), or LOBBY (host's "Rematch").
- **Deal:** `pairs` faces from the deck, each twice, shuffled. The active seat gets `tries` tries.
- **`flip {tile}`:** the active player only, on a tile that is neither gone nor face up.
  - First tile of a pair: it turns face up. Free.
  - Second tile, **same face:** both are gone and belong to the flipper. +1 pair, the streak grows, **no try is used**, keep flipping. The last pair ends the game.
  - Second tile, **different face:** a miss. One try is used and both stay face up for `REVEAL_MS` (1.6 s) so you both can memorize them, then they turn back (`tick`). If that was the last try, the turn passes to the partner, who gets a full set of tries.
  - During a reveal, a new flip is refused for the first `MIN_SHOW_MS` (0.7 s). After that, whoever plays next can flip straight away: the reveal ends early.
- **Lucky:** a match where the second tile had never been seen. **Slip:** a miss where the first tile's partner had already been seen (you could have known). Both are counted for the end screen.
- **Ending:**
  - Versus: most pairs wins (a tie is possible). The record counts wins per player. The next board starts with the loser (after a tie, the other seat than last time).
  - Together: the score is the number of misses. The record keeps the best (fewest misses) per board size. The next board starts with the other seat.

## View

- A tile's `face` is sent only while it is face up or gone, or when the game is over. Face-down tiles are `null`, so nothing can be peeked from the network.
- Plus: whose turn, tries left, pairs per seat, the last event (match, lucky, miss, slip, pass), the reveal end time, per-seat stats, the record.

## Client

- Tiles flip in 3D (framer-motion, `rotateY`); reduced motion skips the animation.
- Matched tiles stay on the board, faded, with the finder's color ring, so the board shows who found what.
- Tries are shown as hearts under the active player's name. Each event gets a short banner ("Match! Keep going 🔥", "Lucky! 🍀", "Miss, 2 tries left", "Your partner's turn").
- Works on phones: the grid scales to the screen width, and tiles are big enough to tap.
