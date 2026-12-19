# 🃏 Flip & Match

A memory game for two. Pairs of tiles lie face down; take turns flipping two at a time. A match is yours and you **keep flipping without using a try**. A miss costs one of your **3 tries**, stays up for a moment so you can both memorize it, and when your tries run out it's your partner's turn. It's played at `/flip` in the [Games for Two](../../README.md) portal.

> **Who goes first:** in the lobby, the host picks 🎲 random, themselves, or their partner. On the next board the loser starts.

## How to play

1. One of you opens **Flip & Match** from the portal and creates a room. Send the code or link (`/flip/CODE`).
2. The host picks:
   - **Mode:** ⚔️ Versus (most pairs wins) or 🤝 Together (clear the board with as few misses as you can).
   - **Pairs:** 8, 12, 18 or 24.
   - **Tries per turn:** ❤️ to ❤️❤️❤️.
   - **Deck:** 🐾 animals, 🍜 food, 💕 love, ✈️ travel or 🎲 mixed.
3. On your turn, tap two tiles:
   - ✅ **Same picture:** the pair is yours (it takes your color), no try is used, keep going. Matches in a row build a 🔥 streak.
   - ❌ **Different:** you lose a try. Both stay up for 1.6 s, then turn back over. Tap on after a short look to skip the wait.
   - Out of tries: your partner's turn, with a full set.
4. The game ends when the board is empty. The end screen shows pairs, best streak, 🍀 lucky matches (the second tile had never been seen) and 🙈 slips (you'd already seen the tile you needed). Play again for a new board; your record keeps counting.

Works on phones: the board scales to the screen.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/flip.

## Files

```
games/flip-match/           # @gfc/flip, built on the shared kit (../../kit)
├─ shared/index.ts          # decks, settings, timing, types, schemas
├─ server/game.ts           # dealing, flips, tries, turns, endings
├─ server/index.ts          # per-player view (face-down faces hidden) + registerGame() (namespace /flip)
├─ server/__tests__/        # 13 unit tests
├─ client/screens.tsx       # Lobby, Play (3D-flip board, player panels, banner), Over (stats, record)
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/flip
```

The tests cover:
- dealing every deck and size as pairs of distinct faces,
- turn rules, matches keeping the turn, misses using a try, the reveal timer and skipping it early,
- running out of tries passing the turn, lucky matches and slips,
- Versus wins and ties, the Together best, and who starts the next board,
- face-down faces never reaching the browser.
