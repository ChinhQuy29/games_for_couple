# 🥭 Floating Market Fling

An original artillery duel between two fruit boats on a Vietnamese river. It's played at `/fling` in the [Games for Two](../../README.md) portal.

## How to play

1. Each of you picks a vendor: **Mơ** the duck, **Nghé** the buffalo calf, **Cò** the egret or **Rái** the otter (looks only).
2. Take turns throwing. Set the angle and power with the sliders, the arrow keys, or by dragging from your boat. Space throws.
3. The wind changes every turn. You can paddle a little before you throw (A/D). A turn lasts 30 seconds.
4. Pick your fruit: 🥭 mango (unlimited), rambutans (split in three), 🥥 coconut (skips on water), 🍉 watermelon (big splash), durian (heavy, hits hard), 🧋 iced tea (+25 for you instead of a throw).
5. First boat to run out of health loses. After 16 throws it's rush hour, and everything hurts more.

Places: 🌅 Morning Market, 🌉 Covered Bridge, 🏝️ Coconut Islets. 📱 On a phone it's best held sideways.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/fling.

## Files

```
games/market-fling/
├─ shared/index.ts          # the river, the fruit, and the flight simulation both sides use
├─ server/game.ts           # turns, paddling, damage, endings
├─ server/index.ts          # view + registerGame()
├─ server/__tests__/        # 17 tests
├─ client/screens.tsx       # Lobby and River (aiming and watching)
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/fling
```

They cover fairness of every place, that every fruit can hit in any wind, splitting and skipping, damage, turns and timeouts, and endings.
