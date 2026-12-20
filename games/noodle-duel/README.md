# 🍜 Noodle Duel

An original take on the snake genre for two: nobody is ever out. It's played at `/noodle` in the [Games for Two](../../README.md) portal.

## How to play

1. Your noodle never stops. Turn with the arrow keys or WASD; on a phone, swipe or use the buttons. The table's edges wrap around.
2. Eat toppings to grow: egg (+2), shrimp (+4), leftovers (+1), chili (twice as fast for 4 seconds), ice (freezes the other noodle for 2).
3. Run your nose into your partner's noodle to bite off everything behind that spot. You get a third of it; half of the rest is left on the table.
4. Nose to nose, the shorter noodle falls apart and starts over. Biting yourself costs your own end.
5. The longer noodle when time runs out wins.

Tables: clear, four bowls, or a long tray. 1:00, 1:30 or 2:30.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/noodle.

## Files

```
games/noodle-duel/
├─ shared/index.ts         # the table, toppings, types, schemas
├─ server/game.ts          # the rules, one step at a time
├─ client/screens.tsx      # Lobby and Table (canvas, swipes, buttons)
├─ server/index.ts         # view + registerGame()
├─ server/__tests__/       # 12 tests
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/noodle
```

They cover moving, turning, bowls, eating, biting, clashes, chili and ice, and 75 random meals in which nothing ever overlaps or breaks.
