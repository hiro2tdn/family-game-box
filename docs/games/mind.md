# Mind games spec

Spec for the 2–4 player "mind games" category. Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games: [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone picks at once" style (`roundsRules`): each round everyone picks one thing simultaneously, and points are decided once all have picked.
Others' picks are hidden until everyone has picked. The previous round's result (who picked what, how many points) is shown at the top.
Playable by 1–4 people in the room with 2–4 seats (missing seats and those chosen in game select are CPU). However, Guess the Middle, Unique Number, Share or Steal?, Job Picking, Balloon Race and Ladder Lottery have 3–4 seats since with 2 there's no mind game (`minSeats: 3`, `partyRules(3)`; with 2 people one CPU joins).

<a id="rps"></a>
## Rock-Paper-Scissors Battle (`rps`)

- Pick rock, scissors or paper. If exactly 2 kinds appear, everyone with the winning hand gets 1 point. All 3 kinds, or all the same, is a tie
- 7 rounds; most points wins
- Hand pictures are original SVG
- CPU: mostly random; plays the previous round's winning hand about 30% of the time

<a id="average"></a>
## Guess the Middle (`average`)

- Pick a number 0–20. Half of everyone's average is the "target". Closest to the target gets 1 point (all equally closest)
- 5 rounds; most points wins
- CPU: 3–8 at first, then about 0.6–1.2× the previous target

<a id="unique"></a>
## Unique Number (`unique`)

- Pick a number 1–8. If nobody else picked it, you score that number; duplicates score 0
- 6 rounds; most points wins
- CPU: 60% from 4–8, otherwise 1–8

<a id="trust"></a>
## Share or Steal? (`trust`)

- Everyone simultaneously picks "share" or "steal"
- All share: everyone 3 points. Exactly one stealer: they get 6, others 0. Two or more stealers: stealers −1, sharers 1
- 8 rounds; most points wins
- CPU: usually shares; more likely to steal if someone stole last round

<a id="bingo"></a>
## Pick Bingo (`bingo`)

- Everyone picks at once. Each player has a different card (4×4; 16 of 1–25, by seed). Others' cards are shown small
- Each round pick a number not yet called; it opens on everyone's cards
- 1 point per completed line (vertical, horizontal, diagonal). 6 rounds; most points wins
- CPU: numbers on its card that are close to completing a line; slightly avoids numbers on others' cards

<a id="balloonrace"></a>
## Balloon Race (`balloonrace`)

- Everyone picks a balloon altitude at once (low, middle, high). Wind strength is decided by seed: low 2–3, middle 1–5, high 0–8
- Each other player at the same altitude reduces your progress by 1 (not below 0)
- Distance (km) is the score. 7 rounds; most points wins
- CPU: tends to pick middle

<a id="workers"></a>
## Job Picking (`workers`)

- Everyone picks at once among 4 jobs (field, fishing, wood chopping, shop). Each round a reward of 2–7 points is added to each (seeded)
- Players picking the same job split its reward (rounded down). Rewards of jobs nobody picked carry over to the next round
- 7 rounds; most points wins
- CPU: picks high-reward jobs with some spread

<a id="amida"></a>
## Ladder Lottery (`amida`)

- An amidakuji with 5 vertical lines (8 levels). Players' starts at the top (2 players: lines 2 and 4; 3: lines 1, 3, 5; 4: lines 1, 2, 4, 5), rewards at the bottom (10, 6, 3, 1, −3; order by seed)
- Take turns adding one horizontal rung each (3 per player). A rung can't connect to an adjacent rung on the same level
- Current paths are always shown. After all rungs are added, the reward you reach is your score. Most points wins
- CPU: the rung maximizing "own score − average of others' scores" after adding it
