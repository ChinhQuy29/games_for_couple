# Cờ Caro: Spec

- **`winningLine(cells, size, at, blocked)`** looks through the mark just made in four directions. Five or more in a row win. With the Vietnamese rule on, a row with the other player's marks at both ends doesn't; the edge of the paper is not a block.
- X is whoever starts; the loser starts (as X) on the next sheet, and after a draw the other player does.
- A full sheet with no winner is a draw.
- On touch screens the first tap only pencils the mark in, because the squares are small.
