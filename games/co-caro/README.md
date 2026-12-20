# ✏️ Cờ Caro

X and O on squared paper, as played in the back of every school notebook. It's played at `/caro` in the [Games for Two](../../README.md) portal.

## How to play

1. Take turns marking a square. X starts.
2. Five of your marks in a row (across, down or diagonal) win.
3. **The Vietnamese rule** (on by default): a five doesn't count if the other player has blocked both of its ends. The edge of the paper doesn't block.
4. The loser starts the next sheet.

Paper: 13×13, 15×15 or 19×19. 📱 On a phone, the first tap pencils a mark in and the second one confirms it.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/caro.

## Files

```
games/co-caro/
├─ shared/index.ts          # the winning-line check, types, schemas
├─ server/game.ts           # turns, wins, draws
├─ server/index.ts          # view + registerGame()
├─ server/__tests__/        # 7 tests
├─ client/screens.tsx       # Lobby and Sheet (hand-drawn marks on graph paper)
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/caro
```

They cover rows in every direction, blocked ends, the edge of the paper, turns, wins and draws.
