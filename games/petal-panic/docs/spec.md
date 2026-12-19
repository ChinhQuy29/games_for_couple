# Petal Panic: Spec

A head-to-head arena game on a 15×11 grid. Plant seed-bombs, dodge the bursts, and paint the garden your color. The genre (timed bombs on a grid, crates, power-ups) is a classic one; the name, critters, gardens, art, sounds and the ground-painting rules are this game's own.

All the numbers are in `RULES` (`shared/index.ts`).

## Match

- **Phases:** LOBBY → PLAY → OVER → PLAY again (host) or LOBBY (host).
- **Settings (host):** garden (a fixed one, or a new one each round), 2/3/5 rounds to win, 1:30/2:00/3:00 per round. Each player picks their own critter; both may pick the same.
- **Round:** 3 s countdown, play, then 4.5 s of result before the next round starts by itself.
- **Winning a round:** take all of the other's hearts, or own more painted cells when time runs out. A double knockout is settled by ground; equal ground is a draw and nobody scores.
- **Full Bloom:** in the last 30 s, newly planted seed-bombs reach 2 cells further.
- **Disconnects:** the round's clock (`room.t`) stops until both are back.

## Critters

Everyone starts with 3 hearts, 1 seed-bomb, reach 2 and speed 0, plus one perk: Tug +1 heart, Pim +1 seed-bomb, Bix +1 speed, Lulu +1 reach.

## Seed-bombs and bursts

- Burst after 2.4 s in a cross. A solid stops the burst; a crate stops it and breaks. The burst is dangerous for 0.45 s.
- A burst sets off every seed-bomb it touches. Crates stand until the whole chain is over, so the order doesn't matter.
- Every cell reached is painted in the planter's color, and loose items on it are destroyed.
- A hit costs one heart (your own seed-bombs count), then you're safe for 2 s.
- You can walk off a seed-bomb you're standing on, but not back onto one.

## Ground

- Your own color is 12% faster, your rival's 12% slower.
- **Mud** (`~`) is 40% slower unless it's your color.
- **Wind** (`<>^v`) carries seed-bombs along its arrows.
- **Burrows** (`o`) lead to their twin on the other side. Nothing can be planted in one.

## Items

45% of crates drop one: seed-bomb, reach, speed, boots (walk into a seed-bomb to kick it), leaf shield (blocks one hit), big bloom (the next burst also fills a 3×3 square), heart.

## Gardens (`shared/maps.ts`)

Only the top half is written out; the bottom is the same turned 180°, and crates grow in mirrored pairs, so both sides are always equal. Tests check that every garden is connected and that the first seed-bomb can always be escaped.

| Garden | What's special |
|---|---|
| 🪴 Glass House | Lots of crates, no tricks |
| 🕳️ Mole Hill | Burrows in two corners |
| 🌬️ Windy Field | A loop of wind |
| 🐸 Muddy Marsh | Mud |
| 🏮 Lantern Court | Open, few crates, at night |

## Network

- The server runs the rules at 30 Hz and sends a `frame` after every step.
- The client sends only changes: `input {dir, seq}` and `plant {x, y}`.
- **Prediction:** your own critter walks at once, using the same `walk`/`paceOf` code as the server. Each frame echoes the last `seq`, which gives the round trip; the server's position is compared with where the client was that long ago, and small errors are blended away (big ones, such as a burrow, snap).
- **Planting:** the client says which cell it planted on. The server accepts it within 1.6 tiles of where it has you, otherwise it uses your real cell.

## Client

- `art.ts` draws everything in code (no image files). The seats differ by flower shape as well as by color.
- `sounds.ts` synthesizes the effects; the mute button is remembered.
- `Pad.tsx` is the phone thumb pad and plant button.
- Reduced motion turns off shake, sparks and idle movement.
