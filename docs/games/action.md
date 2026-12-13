# Speed/action games spec

Spec for the 2–4 player "speed/action" category. Rooms, connection and screen flow: [../spec.md](../spec.md); shared tools for building games (challenge style etc.): [../spec/module.md](../spec/module.md) 2.1.1. All rules are checked automatically by `tests/games.test.ts`.

All games here use the "everyone takes a challenge at once" style (`challengeRules`): everyone tackles the same task (seeded) on their own screen,
ranked by the total over a fixed number of rounds. Played only by the people in the room, 2–4 (no CPU). A game's "Auto-player (tests only)" line describes the `cpuAction` used only by the automated tests.

<a id="takenoko"></a>
## Takenoko Nyokki (`takenoko`)

- After the chant "たけのこたけのこ ニョッキッキ！" (1.8 s), everyone may press "ニョッキ！" once, any time. Presses count up in order: 1 nyokki, 2 nyokki…
- Two presses within 0.4 s of each other (neighbors in time order) both lose; whoever is left as the only one not pressed is "last" and loses too (the round ends as soon as all but one have pressed). Not pressing within 10 s also counts as last. Each loss counts 1
- Times are measured on each phone from the start signal (`{ type: "nyokki", ms }`), so network delay doesn't matter. 5 rounds with 2 players, otherwise 6. Fewest losses wins
- Screen: one field per player where a bamboo shoot (original SVG) pops up with its number; the round's result is shown for 2.6 s before the next chant

<a id="stopwatch"></a>
## Exactly 10 Seconds (`stopwatch`)

- After starting, the clock runs and after 3 seconds the digits become "??.??". Press "Stop" when you think exactly 10 seconds have passed
- The difference from 10 seconds (2 decimals) is the score; lowest total over 3 rounds wins. Not pressing by 20 seconds stops there
- After each round everyone's stopped time is shown side by side, on a scale from early to late around 10 seconds
- While playing, a small table above the clock shows everyone's results of the past rounds and the totals (`history: true`)
- Auto-player (tests only): off by about 0–0.7 seconds

<a id="mole"></a>
## Whack-a-Mole (`mole`)

- First-come race (race kit, `docs/spec/module.md`): 15 times something pops out of the 3×3 holes, the same on every screen (seeded): a mole alone, a mole and a cat (about 45%), or a cat alone (about 15%). The first to whack the mole gets 1 point; whacking a cat loses 1 point. When only a cat shows, not whacking is right
- Each pop shows for 1.5 seconds

<a id="rensa"></a>
## Chain Drop (`rensa`)

- A falling-drop matching battle (original drops: rounded squares; 7 columns × 10 rows). Everyone plays on their own board at the same time; the others' boards are shown small at the top
- Single drops (4 colors, each with its own white mark) fall one at a time from the middle column. "◀" / "▶" move, "▼" drops at once (no rotating). Arrow keys work on a computer. A faint mark shows where the drop will land. Drops fall one row every 0.6s, a little faster with each drop (down to 0.25s). Only the column each drop lands in is part of the history (the falling is shown on each screen)
- 3 or more of the same color connected vertically/horizontally pop; floating drops fall and may pop again (a chain). Points = popped count × 10 × chain number; points ÷ 30 junk drops (gray, with an ×) are sent to every other player still in. Junk you were sent is cancelled first by what you send
- Junk never pops by itself; it disappears when a drop next to it pops. Junk waiting for you (shown on the right as "じゃま") falls after your next drop that pops nothing, at most one row (7) at a time, in seeded columns
- When the spawn cell (top of the middle column) is filled, that player is out. The last player left wins; the rest are ranked by the order they went out. After 60 drops, each of your drops also adds 1 junk to your own board, so the game always ends (and it stops after 200 drops each, ranking those left by free cells)
- Color order is seeded, the same for everyone (the first 4 drops use only 3 colors)

<a id="daruma"></a>
## Red Light, Green Light (`daruma`)

- Category "Classic". Everyone acts at once (`getActors`: all), 2–4 players. One player is the "it" (oni); the it changes every round (round k: seat k), everyone is it once
- Runners hold "Go" (押して進む): while held the screen sends small steps (every 0.15 s, at most 5 per step; 100 to reach the it)
- The it presses "Daruma-san-ga-koronda!" any time (at least 1.2 s after facing away): the it starts turning ("ころんだ！", 0.6 s grace for network delay), then looks ("見てる！"). A step that arrives while the it looks means that runner moved: caught, back to the start, and the it gets 1 point (once per runner per look). The it faces away again after 3 s
- The first runner to reach the it gets 3 points and the round ends. Highest total after everyone was it wins
- Auto-player (tests only): the it sometimes turns; runners step when not seen

<a id="isutori"></a>
## Musical Chairs (`isutori`)

- 3–4 players around a ring of chairs, one fewer chair than players still in. While the "music" plays (seeded 3–8 s, the same for everyone) the players circle and the chairs can't be taken
- When it stops, tap a chair within 3 s (`{ type: "sit", chair, ms }`, ms measured on each phone from the stop). Once everyone still in has answered, they sit in time order: a chair already taken, or no tap, means out
- Last one left wins; the others rank by the round they went out. The seating is shown for 2.8 s before the next round

<a id="tataite"></a>
## Hit, Cover, Rock-Paper-Scissors (`tataite`)

- Bouts of two: everyone against everyone once (2 players: 5 bouts). The others watch
- Both pick rock, scissors or paper. A draw repeats. Then the winner must press "たたく" (hit, toy hammer) and the loser "かぶる" (cover, helmet), as fast as possible (times measured on each phone from the reveal, 2.5 s limit)
- The winner scores 1 if they hit before the loser covers (or the loser didn't cover). Covering first is "safe": back to rock-paper-scissors. The loser pressing "hit" is a foul: 1 point to the winner. After 6 tries without a point the bout is a draw. Most points wins

<a id="karuta"></a>
## Picture Karuta (`karuta`)

- Everyone fights over the same field of cards (not a challenge: one shared game state; `rules.ts` with `defineRules`, screen `Board.tsx`). 12 picture cards are laid out (3 columns × 4 rows, seeded). 10 of them are read in a seeded order; 2 are never read
- Each read shows a name at the top ("dog" etc.). Tap that picture's card. The fastest correct tap takes the card. A wrong card is "お手つき": no card this read. Most cards after 10 reads wins
- Fairness: each phone measures its own time from showing the name to the tap (ms) and sends it with the tap (`{ type: "tap", card, ms }`). The read is decided when everyone has sent a tap or a pass, by the smallest time among correct taps (a tie is broken by the seed). Network delay only delays the decision, not the winner
- A phone sends a pass when 8 seconds pass, or as soon as someone else's correct tap has a smaller time than its own elapsed time (it can no longer win), so a read ends right after it is taken
- Nobody correct: the card leaves the field ("流れ"). Taken cards disappear (the space stays). After each read everyone sees for 1.6 s who took it, the time and who made お手つき; the taken card shows in the taker's color. The game starts with the shared 3, 2, 1
- Pictures are the shared small pictures (`src/platform/ui/Pictures.tsx`)
- Auto-player (tests only): mostly correct taps of 0.6–3 seconds, sometimes a wrong card or a pass

<a id="tower"></a>
## Stacking Tower (`tower`)

- Turn-based (`turnRules`), 2–4 players. One shared tower on a base (width 44 of 100). On your turn a block (width 18–30, seeded) swings left and right above the tower (faster each level); tap (or "Drop") to drop it there. 10 seconds per turn, then it drops where it is
- Blocks are not trimmed. Every level must hold the center of mass of everything above it (block width = weight): if any level doesn't, the tower falls. Offsetting a block on purpose makes it harder for the next player
- The one who made it fall gets a "fall"; the fallen tower is shown tilting for 1.6 s, then a new tower starts with the next player (tower k starts with seat k). 4 towers with 2 players, otherwise as many as players. Fewest falls wins (ties share the win)
- The swinging block of the player whose turn it is is shown live on everyone's screen (`useGhosts`)
- Auto-player (tests only): aims at the spot with the most margin, off by up to 12 / 6 / 2.5 by strength

<a id="tsunahiki"></a>
## Tug of War (`tsunahiki`)

- Mash "引っぱる！" to pull the rope. Each screen counts taps and sends them every 0.25 s (`{ type: "pull", match, n }`, at most 8). The rope mark moves by the sum in history order; reaching your side's line wins the match. The lines start at ±30 and move one step toward the middle for every 12 pulls in the match (both teams together, down to ±8), so even an even tug always ends
- 2 players: 1 vs 1 three times (sides swap). 3 players: 1 vs 1 round robin (one watches). 4 players: 2 vs 2 three times with all partner combinations. Each win is 1 point for every member of the winning team; most points wins
- Between matches the winner is shown for 2.4 s, then "よーい…" (1.3 s), then pulling starts

<a id="kingyo"></a>
## Goldfish Scooping (`kingyo`)

- Everyone scoops from the same pond at the same time. 14 goldfish (10 red, 3 black, 1 fast gold) swim on seeded paths; the movement follows each screen's own clock from the start
- Tapping near a goldfish scoops it: the first scoop in the history takes it (red 1 point, black 3, gold 5) and it disappears from every screen. Each paper scoop tears after 10 uses (misses, and goldfish already taken by someone else, count too)
- Ends after 40 seconds (each screen then sends "stop"), when every scoop has torn, or when no goldfish are left. Most points wins

<a id="curling"></a>
## Curling (`curling`)

- Turn-based (`turnRules`), 2–4 players (replaced the solo Bowling). Top view of a sheet; the house (rings of radius 30, 20, 10, 4) is at the far end, the hog line (red) before it
- On your turn tap to stop a swinging arrow (direction), then tap to stop a moving gauge (power), and the stone slides. Stones slow down evenly and stop; they hit each other (equal mass, slightly less bouncy) and can knock others out. Stones over the side or back edge, and stones that stop before the hog line, are removed
- The motion is a fixed-step simulation using only + − × ÷ and square root (no trig), so every screen gets the same result; positions are rounded to 0.01 after each throw. Everyone's screen replays the last throw's motion
- An end is over when everyone has thrown (2 players: 3 stones each; 3–4 players: 2 each). The player with the stone closest to the center scores one point for each of their stones closer than every other player's closest (stones in the house only). The first thrower changes every end
- 2 ends with 2 players, otherwise as many ends as players. Highest total wins. Others see the aiming arrow and gauge live (`useGhosts`)
- Auto-player (tests only): tries a grid of throws and picks the best, with error by strength

<a id="juice"></a>
## Juice Pour (`juice`)

- The "surface tension" game. 2–4 players pour at the same time, each into their own empty cup (the same cup for everyone: rim = 200 mL). The cup shape is seeded from 5 (`src/games/juice/shapes.ts`: tumbler, flared glass, mug, round stemmed glass, narrowing glass); the level is drawn from the shape's width profile, so the juice rises at different speeds, but every shape holds 200 mL to the rim
- The pitcher stands on the left or the right of the cup (seeded, the same for everyone; on the right the whole picture is mirrored). Hold the phone level and lower the side away from the pitcher, toward the cup, to pour (nothing below 6°, full at 30°: 200 mL per second, so a full-power pour fills the cup in about 1 s). The pitcher is bigger than the cup and pours straight down into it. Then press "Done" (おしまい): the flow lags 0.12 s behind the tilt, so juice already flowing keeps pouring in until it stops. After 10 s "Done" is pressed for you. Starts with the shared 3, 2, 1
- Over the rim the juice bulges up in a dome instead of spilling: a flat top with rounded shoulders that reach slightly past the rim on both sides (up to 1.4 px per mL over). How far it holds is hidden (seeded, 204–215 mL, the same for everyone); near the limit the dome trembles. Going over spills, and that player loses
- Only the final amount is part of the history (`{ type: "done", amount }`). Whoever poured the most without spilling wins; spilled cups rank last ("あふれた")
- Screen: the others' cups small at the top (the same picture, live while they pour via `useGhosts`: level, flow, pitcher tilt, spilled; their amount once everyone is done), your own cup and pitcher big in the middle. Each person's juice is their seat color, and the pitcher carries a matching drink mark (orange: orange juice, blue: soda, pink: strawberry milk, green: melon soda, purple: grape, teal: mint soda, red: apple, brown: cocoa), found by reading which `--color<n>` the seat uses. Tilt input: `useTilt` (`src/platform/sensor.ts`); without a sensor, dragging on your cup toward the cup's side counts as tilting. iPhone asks permission when "Ready" is pressed (`prepare: askSensor`)

<a id="carry"></a>
## Steady Carry (`carry`)

- A tower of blocks stands on a tray (side view). Lowering the phone's right side makes the tower lean right, the left side left (full at 18°); once leaning, it leans further by itself, so keep correcting. Gusts of wind (arrows; seeded, getting stronger) push it. A block is added every 6 seconds (3 → 7), making it fall more easily. A meter under the tray shows the lean
- The tower falls when the lean reaches the end of the meter. Seconds before falling (max 30) is the score. Highest total over 2 rounds wins
- Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction
- Ghosts: the other players' tilt is shown as marks in their colors on the balance meter (faded once their tower fell)
- Auto-player (tests only): 8–30 seconds per round

<a id="angle"></a>
## Exact Angle (`angle`)

- Raise the top edge of the phone to match the target angle: flat on a table is 0°, upright is 90° (only beta; raising the top edge does not rotate the screen). A protractor shows the target band (±3°, green) and the current angle (needle), with "Target" and "Now" numbers above
- Staying inside the band for 1 second clears it. Seconds taken is the score (15 when timed out). Targets are 15–75° in steps of 5 (seeded); in the 3rd round the target swings ±12° around 30–60° (5 s period), so you follow it
- Lowest total over 3 rounds wins. Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction (drag up = raise)
- Auto-player (tests only): 1.5–5.5 seconds per round

<a id="iraira"></a>
## Careful Maze (`iraira`)

- Tilt the phone to move a dot along a winding path (seeded, 7 corners) from the start at the bottom to the goal at the top. The dot moves in the tilt direction at a speed set by the tilt (no momentum; still under 2°, full at 15°)
- Leaving the path ("Zap!") sends the dot back to the last corner passed and freezes it for 0.6 s. The path narrows each round. Seconds to the goal is the score (40 when timed out). Lowest total over 3 rounds wins
- Tilt input (shared, `src/platform/sensor.ts`): `useTilt` reads the phone's tilt sensor (`deviceorientation` beta/gamma, in degrees; flat on a table is 0/0). iPhone asks permission when "Ready"/"Start" is pressed in game select (the module's `prepare` = `askSensor`). Without a sensor (PC etc.) dragging a finger on the play area counts as tilting in that direction
- Ghosts: the other players' balls are shown faintly in their colors on the same path
- Auto-player (tests only): 9–25 seconds per round

<a id="twister"></a>
## Finger Tangle (`twister`)

- With the phone flat on a table, circles (numbered) appear one at a time at seeded places (never overlapping). Press each new one within 3 seconds (a ring shows the time) and keep every pressed circle held. The next appears 0.4 s after a press
- Lifting a finger, sliding it far off its circle, or not pressing in time ends the round. Circles held (max 10) is the score. Highest total over 2 rounds wins
- Multi-touch with pointer events (`touch-action: none`, long-press menu suppressed so iPhone gestures do not interfere)
- Auto-player (tests only): 4–9 per round
