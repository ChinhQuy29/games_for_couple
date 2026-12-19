# 🌸 Petal Panic

A head-to-head arena game. Garden critters plant seed-bombs that burst into petals, break crates and **paint the ground**. Take all of your partner's hearts, or own more of the garden when time runs out. It's played at `/petal` in the [Games for Two](../../README.md) portal.

## How to play

1. One of you opens **Petal Panic** from the portal and creates a room. Send the code or link (`/petal/CODE`).
2. Each of you picks a critter: **Tug** the turnip (+1 heart), **Pim** the mushroom (+1 seed-bomb), **Bix** the acorn (+1 speed) or **Lulu** the dewdrop (+1 reach). The host picks the garden, the rounds to win and the round time.
3. Move with **WASD** or the **arrow keys**; **Space** plants a seed-bomb. 📱 On a phone, use the thumb pad and the 🌸 button.
4. A seed-bomb bursts after 2.4 seconds in a cross. Get out of the way: your own hurt too. One burst sets off the next.
5. Crates can hide items: more seed-bombs, reach, speed, boots to kick seed-bombs, a leaf shield, a big bloom, a heart.
6. You're faster on your own color and slower on your partner's. In the last 30 seconds every burst reaches further.

**Gardens:** 🪴 Glass House, 🕳️ Mole Hill (burrows), 🌬️ Windy Field (wind carries seed-bombs), 🐸 Muddy Marsh (mud) and 🏮 Lantern Court (open and quick).

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/petal.

## Files

```
games/petal-panic/          # @gfc/petal, built on the shared kit (../../kit)
├─ shared/maps.ts           # the five gardens
├─ shared/index.ts          # numbers, types, schemas, and the walking code both sides use
├─ server/game.ts           # the rules, one step at a time
├─ server/index.ts          # view + registerGame() with the 30 Hz loop (namespace /petal)
├─ server/__tests__/        # 37 tests
├─ client/art.ts            # every drawing, in code
├─ client/Arena.tsx         # the canvas, and walking ahead of the server
├─ client/Pad.tsx           # phone controls
├─ client/sounds.ts         # synthesized effects
├─ client/screens.tsx       # Lobby, Play, Over
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/petal
```

They cover the gardens (equal sides, no closed-off corners, a safe first seed-bomb), walking, bursts and chains, hits and shields, kicks, wind, burrows, ground, round and match endings, and random bots playing a full match in every garden.
