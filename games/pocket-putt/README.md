# ⛳ Pocket Putt

An original mini golf game with nine little holes. You both play at once. It's played at `/putt` in the [Games for Two](../../README.md) portal.

## How to play

1. Pull back anywhere on the screen, like a slingshot, and let go. Or use the arrow keys and Space.
2. Each of you has your own ball, and they roll right through each other. Play at your own pace.
3. Sand slows the ball, ice doesn't, water costs a stroke, mushrooms bounce, slopes push, and the mole has a shortcut.
4. At five over par the ball is picked up. Fewest strokes over the course wins.

Courses: 3 or 6 random holes, or all 9. 📱 An upright phone turns the lawn on its side, with the tee at the bottom.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/putt.

## Files

```
games/pocket-putt/
├─ shared/holes.ts         # the nine holes
├─ shared/index.ts         # rolling the ball, types, schemas
├─ server/game.ts          # strokes, splashes, moving on
├─ client/draw.ts          # drawing a hole
├─ client/screens.tsx      # Lobby and Green
├─ server/index.ts         # view + registerGame()
├─ server/__tests__/       # 34 tests
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/putt
```

They cover every hole (clear tee and cup, possible in par, no ball ever escapes), sand and ice, and a whole round.
