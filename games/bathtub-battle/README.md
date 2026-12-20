# 🛁 Bathtub Battle

The pencil-and-paper classic Sea Battle, played with bath toys. It's played at `/tub` in the [Games for Two](../../README.md) portal.

## How to play

1. Hide your toys: drag one to move it, tap it to turn it, or shuffle them all. Toys may touch but not overlap.
2. Take turns splashing a square in your partner's tub. Bubbles are a miss, a red star is a hit.
3. A hit lets you splash again (can be turned off).
4. Hit every square of a toy to sink it. Sink them all to win. The loser splashes first next time.

Tubs: 8×8 with 4 toys, or 10×10 with 5.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/tub.

## Files

```
games/bathtub-battle/
├─ shared/index.ts         # fleets, what fits, types, schemas
├─ server/game.ts          # hiding, splashing, sinking
├─ client/screens.tsx      # Lobby, Place, Battle, and the toys
├─ server/index.ts         # view + registerGame()
├─ server/__tests__/       # 7 tests
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/tub
```

They cover fleets, turns, hits and sinking, the ending, and that hidden toys never reach the other browser.
