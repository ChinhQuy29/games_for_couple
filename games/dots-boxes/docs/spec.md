# Dots & Boxes: Spec

- **Lines** are numbered: first the ones lying across (n+1 rows of n), then the standing ones (n rows of n+1). `around(n, box)` gives a box's four lines, `boxesBy(n, line)` the one or two boxes a line belongs to.
- Closing a box gives another turn; after a tie, whoever didn't start last time starts.
- The client picks the undrawn line nearest to the pointer, so nobody has to hit a thin line exactly.
