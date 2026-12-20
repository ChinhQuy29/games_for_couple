# Ô Ăn Quan: Spec

The traditional rules. How to play is in the [README](../README.md).

- **Board:** a ring of 12 squares. 0–4 belong to the first seat, 6–10 to the second, 5 and 11 hold the mandarins. Each player sees their own side at the bottom.
- **`sow(board, from, dir, young)`** plays a whole turn and returns the new board, what was taken, and every step (`pick`, `drop`, `take`). The client acts those steps out, faster for long moves; with reduced motion it shows the result at once.
- **Credit:** refilling an empty side costs 5 points, and a score may go below zero. Traditionally you borrow the stones from the other player and pay them back at the end, which comes to the same thing.
- **Worth:** 50 small stones and two mandarins at 10 make 70 points, always.
- **Next game:** the loser starts.
