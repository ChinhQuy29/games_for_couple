# 🪨 Ô Ăn Quan

The traditional Vietnamese pebble game, usually chalked on the ground, with its real rules. It's played at `/o-an-quan` in the [Games for Two](../../README.md) portal.

## How to play

1. The five squares in front of you are yours, with five small stones (*dân*, 1 point) in each. At the ends sit the two mandarins (*quan*, 10 points).
2. On your turn, pick a square of yours and a direction. Its stones are sown one by one. If the next square has stones, they're picked up and sown on.
3. If the next square is **empty** and the one after it isn't, you take everything in that one, and again if there's another gap after it.
4. The turn ends at a mandarin's square with something in it, or at two empty squares in a row.
5. If your five squares are all empty on your turn, you put one stone back in each from your winnings (on credit if you have to).
6. When both mandarin squares are bare, each player takes home the stones on their side. Most points win.

**Young mandarin** (*quan non*, on by default): a mandarin with fewer than five small stones beside it can't be taken yet.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/o-an-quan.

## Files

```
games/o-an-quan/
├─ shared/index.ts          # the board, and sowing (one pure function)
├─ server/game.ts           # turns, refilling, the ending
├─ server/index.ts          # view + registerGame()
├─ server/__tests__/        # 11 tests
├─ client/screens.tsx       # Lobby and Table, which acts each move out step by step
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/quan
```

They cover sowing, chains of captures, the young-mandarin rule, refilling on credit, the ending, and 300 random games in which all 70 points are always accounted for.
