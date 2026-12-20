# Floating Market Fling: Spec

The genre (take turns, set angle and power, mind the wind) is a classic one; the setting, vendors, fruit, places and art are this game's own. Numbers are in `RULES` and `FRUITS` (`shared/index.ts`).

- **World:** 1600×900, water at y = 760. Every place is the same from both boats.
- **`simulate`** follows a throw in 1/120 s steps: gravity, wind, blocks, boats and water. Rambutans split at the top; coconuts skip twice; durians fall faster. The server runs it for the result, the client for the aiming line (its first part only).
- **Damage** is full on a direct hit and falls off to 15% at the edge of the fruit's reach. You can hit yourself.
- **Turns:** 30 s each, starting when the last throw has landed. Too slow, and the turn passes. Paddling: up to 90 units a turn, within your own half.
- **Rush hour:** from the 17th throw, damage is 1.5×.
- The winner is decided on the server at once, but the game ends on screen only after the fruit has landed.
