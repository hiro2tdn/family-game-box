# Pair Hunt spec

Flip face-down cards two at a time to match pictures (2–4 players). Shared spec: [../spec.md](../spec.md).

- Module: `src/games/pairs/` (id: `pairs`)
- Test: `tests/pairs.test.ts`

## 1. Rules

- Card count start option: small (12 cards = 6 pairs, 3 × 4), medium (20 = 10 pairs, 4 × 5; default), large (24 = 12 pairs, 4 × 6), all portrait
- 12 pictures (3 family characters — Mugio, Shiba, Munchkin; read aloud as "たれ耳のいぬ", "立ち耳のいぬ", "ねこ" (no breed or character names on screen) — and 9 originals: bone, fish, star, heart, moon, flower, mushroom, cloud, apple). Which pictures and their layout are decided by the seed
- On your turn, flip two face-down cards
  - Same picture: you take the pair and flip again
  - Different: both stay face up and the turn passes; they're turned down when the next player flips their first card
- Ends when all cards are taken. Most pairs wins (tied leaders all win; all equal is a draw; shared `rankResult`)

## Players

- Played by the 2–4 people in the room (`minPlayers: 2`, `maxPlayers: 4`; no `seats`, no CPU. `cpuAction` is used only by the automated tests)
- Turn order (seats) is randomized at start; play goes from seat 0
- Player names are used as seat names (`usesNames`). Unnamed seats use the seat color name: seat 0 "Orange", 1 "Blue", 2 "Pink", 3 "Green"
- Other players' chips in one row above the board, your area (turn guide, score, resign) below it: shared `PlayerPanel`
- Resigning is handled by the platform

## 2. Data

- Start options: `{ size: "small" | "medium" | "large" }`
- State: layout (cols, rows), picture per card, taker per card, flipped cards (0–2), cards ever flipped, turn, last two cards (matched or not)
- Action: `{ type: "flip", pos }` only. Taken cards and the already flipped first card are rejected

## 3. Screen

- Cards have a navy striped back and white face, with a flip animation
- Taken cards stay face up with a border in the taker's seat color
- An unmatched pair stays visible briefly (about 2s) even after the next player flips (so it's visible even when the next player flips immediately)

## 4. Auto-player (tests only)

- Uses only pictures of cards that have been flipped at least once (never peeks at face-down cards). Remembers each seen card with 60% probability (sometimes forgets; seeded)
- First card: one of a remembered matching pair if any, otherwise an unflipped card
- Second card: a remembered card matching the first if any, otherwise an unflipped card
