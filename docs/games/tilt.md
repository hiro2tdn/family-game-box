# Rolling Race spec

A Family Game Box game. Shared spec (rooms, connection, screen flow): [../spec.md](../spec.md).

- Module: `src/games/tilt/` (id: `tilt`)
- Test: `tests/tilt.test.ts`

## 1. Overview and winning

A race where you hold the phone level with the ground and tilt it to roll a ball. Run a loop road through a forest, using gimmicks like dash pads, ice and posts, and items from "?" boxes (dash, poop, lightning). **First to complete 3 laps wins.**

- 1–4 players. Same course, everyone starts at once (no turns)
- Alone it's a time attack (after 3 laps: "Finished 3 laps in N seconds!")
- No resigning. No CPU
- Uses player names (`usesNames`). People without a name use the room's default animal name

## 2. Courses (a loop road through a forest, with gimmicks)

- A loop road inside a rectangle of width 1 and height 1.3 (a little wider than tall, so the field can fill the phone width). Grass surrounds the road; **when the ball's center leaves the road it becomes very slow** (no falling or restarting). The grass is only a 0.045 band from the road edge; beyond it is forest (impassable; the ball bounces). The forest prevents shortcuts across the inside of the loop
- 3 fixed courses (chosen by start option; default Meadow). Each course has its own road shape, road width and gimmicks, with exactly one gimmick type per course (`COURSES`). The same course on every play and every device (no seed)

| Course | Summary | Road width | Gimmick | Item boxes |
|---|---|---|---|---|
| Meadow (default) | Wide road with lots of dash pads | 0.19 | 6 dash pads | 2 spots (4 boxes) |
| Ice Lake | Slippery ice: you slide without turning | 0.17 | 4 ice patches (on curves) | 2 spots (4 boxes) |
| Post Forest | Narrow road full of posts in the way | 0.13 | 11 posts | 2 spots (4 boxes) |

- Road shape: per-course points joined by a smooth curve (Catmull-Rom), stretched to fill the course left-right and top-bottom (with margins so road and grass stay inside). Meadow is a loop pinched in the middle, Ice Lake a long loop dented at the top (curves at the 4 corners), Post Forest a winding loop with the road pushing in from the left and right
- Road sections are kept well apart (two points farther apart along the road than 3× the road width must be farther apart than road width + 2 grass bands + 0.02, so grass bands never join into a cut-through; `separated`; checked by tests)
- The lowest point is the start/finish line. Racing goes rightward from there (counterclockwise on screen). The start position is the road center 0.06 before the line
- Gimmick and item box positions are set per course as a fraction of road length from the start/finish line (none near the line)
  - Item boxes: two side by side across the road (0.22 × road width left and right of the center)
  - Dash pad: riding over it adds momentum of 1.5/s in the arrow's direction (along the road), then gradually returns to normal speed
  - Ice: part of the road. Slippery: you keep sliding in the direction you entered (barely slowing, unable to turn; easy to slide onto grass on curves)
  - Post: a red circle slightly off-center (0.25–0.3 × road width, alternating sides). Hitting it bounces you hard
- Ball radius 0.028, dash pad size (radius) 0.035, post radius 0.022, item box size (radius) 0.03, poop radius 0.035
- Rough guide: a robot following the road takes about 30s for 3 laps on Meadow, 40s on Ice Lake, 50s on Post Forest (people take longer)

## 3. Laps

- Invisible checkpoints at 1/4, 2/4, 3/4 of the road length. Passing this lap's checkpoints in order and then crossing the start/finish line counts a lap (`lapStep`)
- Going backward or back and forth across the line doesn't count
- 3 laps finishes. Ranking compares progress (0–3: laps + checkpoints + fraction to the next checkpoint)
- Laps are counted on each device (family play, so no anti-cheat)

## 4. Items

- Passing a "?" box gives one item. You can hold only one; while holding, boxes can't be taken (you pass through and the box stays; touching both boxes of a pair still gives only one). A taken box disappears for 3 seconds on that player's screen (not on others')
- On screen it's called "poop", not "mud" (action and state names stay `mud`)
- What you get depends on rank (`rollItem`): lightning = 10% + (rank from the back as a fraction) × 40%. The rest splits dash 55% / poop 45%. Alone: dash 60% / poop 40% (no lightning)
- Used with the button at the bottom right of the field (Space key on PC)
  - Dash: momentum of 1.5/s in the current direction (or along the road if stopped) (`dash`)
  - Poop: dropped right behind the ball (opposite the current direction; opposite the road direction if stopped), "ball radius + poop radius + 0.005" from the ball's center. If that's in the forest (where the ball can't go), it's pulled back to the grass edge (`mudSpot`). Drawn on a ring in the dropper's color. Another player stepping on it (ball touching it) is slowed for 1.5s (max speed × 0.35, momentum to 30%) and the poop disappears. The dropper doesn't step on it (passes through). Up to 8 poops stay on the course (oldest removed first)
  - Lightning: strikes everyone ahead of the user (greater progress). Struck players stop on the spot (momentum 0), are slowed for 4s (max speed × 0.35), and lose their held item. The screen flashes and lightning hits the ball. Whether you're ahead is decided on each device by comparing your progress with the user's last reported progress
- While slowed, the ball flickers

## 5. Ball physics

- The field is as large as fits the space left by the other areas (as wide as the screen where it fits; recomputed only when that space changes). The line under the field has a fixed height so changing text never resizes the field
- Tilt: the phone's tilt sensor (`deviceorientation` beta/gamma). Full at 25°. Lowering the right side rolls right; lowering the near side rolls toward you (screen bottom)
- How you hold it at the start counts as "level". "Set level now" at the bottom fixes it any time
- Movement depends on the surface (`SURFACES`):

| Surface | Acceleration (× tilt) | Rolling resistance (fraction per second) | Max speed from tilt |
|---|---|---|---|
| Road | 1.5 | 0.8 | 0.9/s |
| Grass (off road) | 1.2 | 5 (stops quickly) | 0.12/s |
| Ice | 0.15 (barely turns) | 0 (doesn't stop) | 1.4/s |

- When faster than the tilt max speed (after a dash, entering grass from the road, etc.), it slows gradually to that speed (per second: road 1.5, grass 8, ice 0.05)
- Bounces off the forest (beyond the grass band) at 40% speed
- Each frame is split into small substeps (so a fast ball doesn't skip over posts)
- Without a tilt sensor (PC etc.): dragging a finger on the screen tilts in that direction (full at 70px). Arrow keys also work
- On iPhone the sensor needs permission (only askable on a button press). It is asked when pressing "Ready" (alone: "Start") in game select (`prepare` of the game module). Can also be requested later with "Turn sensor on"
- Defined by `stepBall` in `engine.ts` and the numbers above it

## 6. Flow

1. No "Ready" button on the game screen (everyone already pressed it in game select). Each screen sends `ready` by itself when it opens ("Waiting for everyone…" on the shared countdown cover until all screens are open). Others' status (OK/…) is visible
2. When all are ready, each screen shows the shared 3, 2, 1 ("Everyone together, then 3, 2, 1" in `docs/spec/module.md` 2.1.2; note "Hold your phone level"). When it ends you can roll. Lap and time are shown at the top
3. Ball positions are sent to everyone about every 0.35s; others' balls are shown moving smoothly
4. After 3 laps, "goal" is sent. The first goal entered in the history wins (order of arrival at the host). Once decided, all balls stop
- Laps, getting an item, stepping on poop and being struck by lightning show a short notice above the field ("Lap 2!", "Final lap!", "Got a dash!", "Stepped on X's poop!", "X's lightning!")
- Dash pads, dashes and getting items play a sound; hitting posts or poop, being struck by lightning and finishing vibrate the phone (on supported devices)
- When another player's ball jumps far, it's shown there immediately instead of smoothly

## 7. Records (for tuning game balance)

- Each device measures for its own ball: time on grass, post hits, dash pad rides, items used, progress (0–1000; 1000 = 3 laps)
- Records are sent with position updates (`pos`) and goal (`goal`) as `st`. Invalid records are ignored (`cleanStats`). Progress is also used for others' name tags (lap) and for lightning
- Once decided, the result screen shows everyone's records one per line (finishers first, then by progress). E.g. "Hanako: finished in 45.0s / grass 0.5s / posts 0 / dash pads 1 / items 2", "Taro: lap 2 (55% of race) / grass 2.3s / …"
- After playing, the numbers (top of `engine.ts`) are adjusted based on these records and where it felt hard

## 8. Data

- State: name per seat, course type, course (road centerline loop, road width, gimmicks (dash pads, ice, posts), item boxes, ball size, start), "Ready" per seat, last reported ball position and record per seat, poops on the course (id, position, dropper) and next poop id, lightning used so far (list of user seats), winner and time
- Actions:
  - `{ type: "ready" }`: ready
  - `{ type: "pos", x, y, st }`: ball position (rounded to 3 decimals; st is the record)
  - `{ type: "goal", ms, st }`: finished 3 laps (time in ms)
  - `{ type: "mud", x, y }`: dropped poop (id is the state's next poop id)
  - `{ type: "hit", id }`: stepped on poop (it disappears; poop that no longer exists can't be hit)
  - `{ type: "thunder" }`: used lightning (each screen applies the effect when it sees a new lightning)
- Ready is accepted only before the start, others only after. Nothing is accepted once decided
- Actions from any seat are accepted regardless of turn (`getTurn` is -1). Position updates play no sound (`quietAction`)
- The platform orders simultaneous actions (`docs/spec/online.md` 2.2)
- Time is measured on each device from GO. Item box pickup and item contents are also decided on each device. Family play, so no anti-cheat

## 9. Screen

- Above the field (2+ players): other players' chips (ball color, name; "OK"/"準備中" before the start, then the lap or "ゴール"). Under the field: your area with the current status ("Ready 2/3" (alone "Starting soon"), "Get set…", "Lap 2/3 12.3s", "Goal! 52.3s", "X finished") and the course name. The result appears in the same frame
- Middle: the course (fits the screen: full width, height matched to the screen)
  - Outermost is forest (dark green with round trees). A grass band around the road (bright green with a grass pattern). The road is light with a brown edge and casts a shadow, with a dotted centerline
  - The start/finish line is a black-and-white checker. Mugio waits beside it (off the road, on the roomier side, inside the course)
  - Ice is light-blue road, dash pads yellow plates with red arrows, posts red circles with white rings, item boxes rainbow squares with a white "?" (wobbling), poop a brown 3-tier swirl (on a ring in the dropper's color)
  - Balls are seat colors (no faces or pictures). Your ball has a white rim
  - With 2+ players, a name tag in that player's color above each ball (yours says "You")
  - The item button at the bottom right (the corner is forest, so it doesn't hide the road). Faint "?" when empty; when holding, rainbow with the item picture (dash: double arrow, poop: brown 3-tier swirl, lightning: yellow bolt) and name
- Bottom: when the sensor isn't working, a note that you can drag with a finger; when it is, "Set level now"
- No page scrolling or zooming over the course (for finger dragging)
