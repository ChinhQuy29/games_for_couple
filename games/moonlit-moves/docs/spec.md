# Moonlit Moves: Spec

A rhythm dance-off for two. The genre (arrows on the beat) is a classic one; the name, dancers, outfits, stage, songs and the lead-and-follow rounds are this game's own.

Numbers are in `SCORING`, `WINDOW` and `POINTS` (`shared/index.ts`); songs and charts in `shared/songs.ts`.

## Song structure

Two bars of intro (with a count of four), then sections of four bars, then one closing bar.

| Section | What you do |
|---|---|
| **steps** | Press each arrow as it reaches the ring. Rhythms repeat A A B A. |
| **combo** (two per section) | Tap out a row of arrows at your own pace, then press Space as the star reaches the ring (beat 7 of 8). A wrong arrow starts the row again; finishing without the whole row is a miss. |
| **echo** (lead & follow) | One bar for the leader to make up a move, one for the other to echo it; then they swap. Made-up steps snap to eighths. Limits: 4/6/8 steps on easy/normal/hard. |

Charts are built from a seed, so the server and both players build the same one. Tests check every song on every level: never two things at once, never three of the same arrow in a row, never more than five taps a second, and both players lead equally often.

## Timing and judging

- **Judged on your own device** (`client/judge.ts`) against the music playing there. The client reports "this many ms off"; the server turns that into a grade and points, once per note. Distance between the players can't spoil a step.
- **Windows:** perfect ±50 ms, great ±95, good ±140, otherwise a miss.
- A press with nothing near it costs nothing.
- **Timing test** (lobby): tap along to twelve ticks; the median is kept on this device and subtracted from then on. Without it, the browser's own estimate of the speaker delay is used.
- Made-up steps reach the other player at least a bar before they have to echo them.

## Score

- Perfect 100, great 70, good 40, times up to 2 with a streak of 40.
- A combo is worth 0.8 of a step per arrow. The leader's own steps are worth half; each step the follower misses pays the leader 40.
- **In sync:** the share of steps and combos you both hit.
- Whatever never arrived counts as missed when the song ends.

## Music

- `client/band.ts` writes each song sample by sample into one buffer (well under a second of work) from its data: tempo, scale, chords, drum patterns, bass line and two tunes. The first version used the browser's offline audio nodes and took over 20 seconds.
- The arrangement follows the sections: tunes over steps, a climb and a splash for combos, a lighter backing for echoes.
- Playback starts from one shared start time, and can join in the middle after a reload.

## Client

- `dancers.ts`: puppets with a hip, hands and feet that glide between poses; four heads, five things to wear.
- `Stage.tsx`: the whole stage on one canvas, for wide and upright screens.
- Phones get a row of five buttons, or a column on each side when held sideways.
- Reduced motion turns off the bobbing, pulsing and confetti.
