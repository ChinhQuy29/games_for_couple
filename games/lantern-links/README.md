# 🏮 Lantern Links

An original race to link matching tiles, on one board you both share. It's played at `/links` in the [Games for Two](../../README.md) portal.

## How to play

1. Tap two tiles with the same picture. They link if a line between them can get there with at most two turns, without crossing other tiles. It may run around the outside.
2. You both play on the same board at the same time: the first link gets the pair (10 points).
3. Pairs within 5 seconds of your last one build a streak, worth more each time.
4. Two that don't link lock you out for 1.2 seconds. You have 3 hints, for 5 points each.
5. If nothing can be linked, the board mixes itself. Most points win when it's empty.

Options: 30, 48 or 72 pairs, and tiles that slide into the gaps. 📱 An upright phone shows the board turned on its side.

## Run it

From the repository root, `npm install`, then `npm run dev`. Open http://localhost:5173/links.

## Files

```
games/lantern-links/
├─ shared/index.ts          # finding links, types, schemas
├─ server/game.ts           # dealing, linking, hints, mixing, sliding
├─ server/index.ts          # view + registerGame()
├─ server/__tests__/        # 17 tests
├─ client/screens.tsx       # Lobby and Board
└─ docs/spec.md
```

## Tests

```bash
npm test -w @gfc/links
```

They cover links (straight, one turn, two turns, around the outside), dealing, mixing, sliding, the race, streaks, hints, and clearing whole boards.
