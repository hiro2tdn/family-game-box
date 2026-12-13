# Family Game Box spec

## 1. Overview

- Build a **collection of online multiplayer mini-games (a platform)** played only within the family
- Not one game: structured so games can be added later. Play is online only, each person on their own phone
- Opponents are family only. No features for gathering strangers (matchmaking, rankings etc.)
- The platform is named "Family Game Box"

## 2. Platform

Rooms, connection and communication are a platform shared by all games; a game only has its rules and screen.

Chapter 2 is split into one file per section so only the needed one is read. Section numbers are the same everywhere.

| Section | Content | File |
|---|---|---|
| 2.1 | Game module contract (`GameModule`, seats, CPU, start options) | [spec/module.md](spec/module.md) |
| 2.1.1 | Shared tools for building games (`kit/`, `GameFrame`, play styles, categories) | [spec/module.md](spec/module.md) |
| 2.1.2 | How a game starts after "Start" (right away / 3, 2, 1 / everyone together then 3, 2, 1) | [spec/module.md](spec/module.md) |
| 2.2 | Game synchronization | [spec/online.md](spec/online.md) |
| 2.3 | Tech stack | [spec/online.md](spec/online.md) |
| 2.4 | Game flow (rooms, seats, colors, start, play again) | [spec/flow.md](spec/flow.md) |
| 2.5 | Disconnection and reconnection | [spec/online.md](spec/online.md) |
| 2.6 | Not built | this file (below) |
| 2.7 | Shared screens (top, game select, in game, back, how to play) | [spec/screens.md](spec/screens.md) |
| 2.8 | Removed features (likes, play counts) | [spec/screens.md](spec/screens.md) |
| 2.9 | Rooms by passphrase (same passphrase, same room) | [spec/online.md](spec/online.md) |

### 2.6 Not built

- User registration / accounts
- Matchmaking, skill rankings, spectating, play counts, likes
- Cheat prevention (unneeded for family play)

## 3. Games

The game list (name, id, spec) is in [games/README.md](games/README.md).
