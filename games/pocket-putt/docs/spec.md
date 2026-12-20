# Pocket Putt: Spec

- **Lawn:** 1000×600 units. A hole is an outline plus walls, boxes, mushrooms, sand, ice, water, slopes and tunnels (`shared/holes.ts`).
- **`roll`** moves the ball in 1/240 s steps and returns its path. The server runs it; the client plays the path back.
- **Cup:** the ball drops in within 17 units at less than 620 units a second; faster, and it jumps over.
- **Water:** one extra stroke, and back to where the ball was hit from.
- **Pace:** both play at once and only wait for their own ball. When both are done, the next hole comes 2.6 s after the last ball has stopped.
- **Adding a hole:** put it in `HOLES`. The tests check that it can be done in par (by searching for a way) and that no ball can escape.
