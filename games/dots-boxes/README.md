# 🔲 Dots & Boxes

The pencil-and-paper game from the back row of class. It's played at `/dots` in the [Games for Two](../../README.md) portal.

## How to play

1. Take turns drawing a line between two neighboring dots.
2. Draw the fourth side of a box and it's yours, and you go again. One line can close two boxes.
3. Most boxes when the paper is full wins. The loser starts the next sheet.

Paper: 3×3, 4×4, 5×5 or 7×7 boxes.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/dots.

## Files

```
games/dots-boxes/
├─ shared/index.ts         # numbering lines and boxes, types, schemas
├─ server/game.ts          # drawing, closing boxes, the ending
├─ client/screens.tsx      # Lobby and Sheet
├─ server/index.ts         # view + registerGame()
├─ server/__tests__/       # 11 tests
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/dots
```

They cover the grid, turns, closing one or two boxes, and random games that fill every box.
