# Noodle Duel: Spec

Growing by eating is a classic genre; biting pieces off each other, never being out, and the table are this game's own. Numbers are in `RULES` (`shared/index.ts`).

- **Table:** 26×18 cells that wrap around; 9 steps a second on the server, which sends a small frame after each. The client slides between steps.
- **Turns** are queued, two at most, so quick corners work in spite of lag. About-faces are ignored.
- **Bowls** stop a noodle until it turns.
- **One step:** both noodles move at the same moment. Meeting on one cell, swapping places, or running into a standing nose is a clash: the shorter one starts over (both, if equal). Then self-bites, bites, and eating.
- **Chili** moves twice per step; **ice** skips steps.
- The game waits while someone is disconnected.
