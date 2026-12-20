# Lantern Links: Spec

Linking matching tiles with at most two turns is a classic puzzle; here it's a race on one shared board, with its own look and scoring. Numbers are in `RULES` (`shared/index.ts`).

- **`linkPath`** searches outward one straight run at a time, at most three runs, through empty cells and a free lane around the board. It returns the corners of the shortest link it finds with the fewest turns.
- **Dealing:** every face comes in pairs. A board is mixed until at least one pair can be linked, and again whenever the players get stuck.
- **Racing:** links name tiles by id, not by place, because tiles can slide. If the other player was faster you're "late", which costs nothing.
- **Score:** 10 a pair, +2 for each quick pair in a row before it (within 5 s, up to 10). A hint costs 5.
- The server sends the latest links, so both screens can draw them in the finder's color.
