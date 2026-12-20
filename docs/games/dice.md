# Dice/luck games spec

Spec for 2–4 player dice and luck games (Yacht has its own spec; each game's category in game select is in [README.md](README.md)). Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All are turn-based. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests. Turn order is randomized at the start.
Die values are decided by the seed and the roll index (the same on every screen).

<a id="ludo"></a>
## Ludo (`ludo`)

- Ludo on the classic 15×15 cross board (52-cell track, a 5-cell home column per color, goal in the center). 4 pieces each (the usual number). With 2 players the colors sit opposite
- Roll; a 6 brings a piece out to your start cell and gives another roll. Move a piece out by the roll; after one lap it enters your home column and reaches the goal only with the exact roll. If no piece can move the turn passes automatically
- Landing on an opponent's piece sends it back home, except on start cells and ★ cells (safe)
- First to bring both pieces to the goal wins; the rest are ranked by progress
- Auto-player (tests only): capture > reach the goal > bring a piece out > move the rear piece

