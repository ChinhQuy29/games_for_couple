# 🌙 Moonlit Moves

A dance-off on the beat for two night creatures. Hit the steps, land the combos, and make up moves your partner has to echo. It's played at `/moonlit` in the [Games for Two](../../README.md) portal. Sound on!

## How to play

1. One of you opens **Moonlit Moves** from the portal and creates a room. Send the code or link (`/moonlit/CODE`).
2. Each of you picks a dancer (**Mossa** the moth, **Bram** the hedgehog, **Odette** the owl, **Fitz** the bat) and something to wear. The host picks the song, the level and who leads first.
3. If hits feel early or late, above all with wireless headphones, do the **timing test** in the lobby.
4. Dance:
   - 🎵 **Steps:** press the arrow (arrow keys or WASD) as it reaches the ring.
   - ⭐ **Combos:** tap out the row of arrows, then press **Space** as the star reaches the ring.
   - 🪞 **Lead & follow:** one of you makes up a move, the other echoes it. Each step they miss is a bonus for the leader.
5. The better score wins. You also see how much of the song you danced in sync.

📱 On a phone, use the arrow and ⭐ buttons.

**Songs** (all made for this game): 🏮 Paper Lantern Street (100 BPM), 🌧️ Neon Puddles (116), ✨ Firefly Arcade (130), ☄️ Comet Tail (148). Each takes a little over a minute.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/moonlit.

## Files

```
games/moonlit-moves/        # @gfc/moonlit, built on the shared kit (../../kit)
├─ shared/songs.ts          # the songs as data, and the step charts
├─ shared/index.ts          # numbers, types, schemas
├─ server/game.ts           # scoring, lead & follow, endings
├─ server/index.ts          # view + registerGame() (namespace /moonlit)
├─ client/judge.ts          # what each key press hits
├─ client/band.ts           # turns song data into sound
├─ client/audio.ts          # playback, effects, each player's timing
├─ client/dancers.ts        # the dancers and their poses
├─ client/Stage.tsx         # the stage and the lane
├─ client/screens.tsx       # Lobby, Play, Over
├─ */__tests__/             # 44 tests
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/moonlit
```

They cover the charts (every song and level), scoring, lead & follow, the end of a song, the judge, and the music itself (length, loudness, no clipping, the first drum on time).
