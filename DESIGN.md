# DESIGN.md

## The owner's idea

> A first-person mystery on foot. You arrive alone at one striking, abandoned place and work out what happened there by exploring, reading the surroundings and solving a few puzzles built into the place itself. Slow and atmospheric, no combat, no vehicles. The setting is yours to choose.

**Taken as decided** (so steps 1 and 2 of the concept procedure, the genre list, are skipped):

- First person, on foot, alone. No combat, no vehicles to drive.
- A mystery: the player works out what happened by exploring and reading the place.
- One striking, abandoned place.
- A few puzzles that are part of the place (its machines, doors and instruments), not abstract puzzle panels.
- Slow and atmospheric.

**Left to me:** the setting, who the player is, what happened, what the puzzles are, the time of
day, and how it ends. The procedure was run inside the idea: candidate places, scored, a
shortlist of five, a random draw.

## Candidate places

Scores are 1 to 5 for: **L** how impressive it can look with the tools I have (three.js, Blender
by script, Poly Haven, local image generation, no 3D generator), **F** how good it can feel to
walk around and operate, **S** how sure I am of finishing it at quality, **U** how instantly a
player understands where they are and what to do.

| # | Place | One line | L | F | S | U | Total |
|---|-------|----------|---|---|---|---|-------|
| A | Radio telescope array on a flooded salt flat | The supply driver walks in at sunset to a silent listening station and has until dusk to hear what the crew heard | 5 | 4 | 4 | 4 | 17 |
| E | Cliff-top planetarium with a great brass orrery | Set the orrery to the dates in the astronomer's letters to learn why the dome was sealed | 5 | 4 | 4 | 4 | 17 |
| I | Solar tower in a field of a thousand mirrors | Re-aim the mirror field of a dead power plant to light the tower and read its last log | 5 | 4 | 4 | 3 | 16 |
| D | Clock and bell tower standing in a marsh | Climb a stopped carillon tower, restart its movement floor by floor, find out who stopped it | 4 | 4 | 4 | 4 | 16 |
| L | Chapel carved inside a salt mine | Relight a mine's underground chapel gallery by gallery and learn why the last shift never came up | 4 | 4 | 4 | 4 | 16 |
| B | Overgrown botanical glasshouse | Route water through a ruined conservatory to wake one plant the gardener hid | 4 | 4 | 3 | 4 | 15 |
| C | Dam control house over a drained reservoir | Lower the last of the water to uncover the village the dam drowned | 4 | 4 | 3 | 4 | 15 |
| F | Undersea research habitat | Re-pressurise a habitat room by room to find the dive log | 4 | 3 | 4 | 4 | 15 |
| H | Sleeper train stopped in a desert | Walk the carriages of a stranded night train and work out where the passengers went | 4 | 3 | 4 | 4 | 15 |
| J | Cliff monastery scriptorium | Rebuild a torn manuscript to open the reliquary | 3 | 4 | 4 | 3 | 14 |
| K | Opera stage cut into a marble quarry | Restore the stage machinery for one last scene change | 4 | 3 | 3 | 4 | 14 |
| N | Tea factory in monsoon fog | Restart the withering lofts and find the planter's ledger | 3 | 4 | 3 | 4 | 14 |
| G | Seed vault in tundra | Thaw the vault doors in order and find the missing accession | 3 | 4 | 4 | 2 | 13 |

Left off the list on purpose: a lighthouse or tidal island, a snowy mountain, sea stacks and a
canyon (all ruled out by the owner as too close to earlier games), and a forest fire lookout
(too close to a well-known existing game).

**Shortlist** (top five, ties in table order, fixed before the draw): 1 = A radio array,
2 = E planetarium, 3 = I solar tower, 4 = D clock tower, 5 = L salt-mine chapel. The "five
different genres" rule became "five different kinds of place"; none is a vehicle game.

**The draw:**

```
$ node -e "console.log(1+Math.floor(require('crypto').randomInt(5)))"
1
```

Place 1: the radio telescope array on a flooded salt flat.

## The game: THE LONG QUIET

**In one line:** a first-person walking mystery (explore, read, operate machines) set at an abandoned radio telescope array on a flooded desert salt flat at sunset.

### Premise

Meridian Flat is a seven-dish radio observatory on a salt pan. You are the supply driver, three
days late with a generator part because the once-in-a-decade rains flooded the pan. Your truck
bogs down at the edge; you walk the last stretch through ankle-deep mirror-still water at golden
hour. The station is dark, the crew of four is gone, and six dishes are parked pointing straight
up. The seventh is frozen staring at one spot in the sky.

### What happened (what the player pieces together)

Nine nights ago the array caught a signal: the station's own first-light broadcast, a five-note
call sign sent thirty-one years ago by its founder, coming back from one point in the sky, once
each dusk, a little later each night. The crew worked out there would be exactly nine passes.
On the eighth night the generator's fuel relay burned out and the station went dark. With the
flood cutting the road and the part (yours) not arriving, they took the station truck across the
pan to the small relay dish at Kettle Ridge to try to catch the ninth pass there. They left the
door code and instructions for anyone who arrived in time. The ninth pass is tonight, at dusk.
Nobody was hurt and nothing is supernatural: the mystery is where four people went and why one
dish is still pointing at the sky.

### Minute to minute

Walk, look, read, operate. WASD and mouse, E or click to use what the crosshair is on, Shift to
walk faster, Tab for the notebook of everything read so far.

1. **Arrival (1-2 min).** Wade from the truck to the compound. The array against the sunset is
   the first-minute picture.
2. **Crew quarters.** Unlocked. Four bunks, a pass schedule on the whiteboard, the logbook, the
   mechanic's note on how to start the generator. This is where most of the story is read.
3. **Generator shed (puzzle 1).** Fit the relay you carried, then start the diesel in the right
   order with its real controls: isolator, fuel valve, glow plug held until the lamp goes out,
   starter. Lights come on across the station.
4. **Control room door (puzzle 2).** A keypad, live now there is power. The note on the door says
   the code is the time of first contact; the logbook has the time.
5. **Pointing the array (puzzle 3).** The console lost its pointing memory with the power. Dish 4
   seized mid-track and is still aimed at the source: walk the boardwalk out to it and read its
   setting circles, then dial azimuth and elevation in on the console's handwheels and watch six
   dishes swing round through the window.
6. **Dish 6 (a walk, not a puzzle).** One dish is locked out at its own junction box, out across
   the water. The crew's last camp is there. Throw the lever and a twelve-metre dish wakes up
   over your head.
7. **Tuning (puzzle 4).** Back at the console, two wheels: bring the receiver onto the signal by
   eye on the scope and by ear, then peak it.
8. **The pass.** At dusk the LISTEN lamp lights. Press it.

The sun goes down as the player makes progress, not on a clock: golden hour on arrival, sunset
when the power comes on, dusk when the array turns, first stars for the pass.

### How it ends

The five-note call comes back, and after it five more notes that nobody sent. The handheld radio
on the desk comes alive: the crew, at Kettle Ridge, saw the array move and ask who is there. The
player steps outside under a full sky of stars mirrored in the water with all seven dishes
pointing the same way; the camera lifts away, the title and credits follow.

### What will make it striking

- **The water.** Ankle-deep and mirror-flat: a real planar reflection of sky, dishes and
  buildings with the salt crust showing through at your feet, and ripples from every step.
- **The sky.** A procedural sunset that actually moves through golden hour, dusk and a starry
  night as the story advances, with high cloud lit from below.
- **The dishes.** One detailed hero model, seven instances, that really move.
- **Power coming on.** Dark buildings, then sodium lamps, red beacons and lit windows, all
  doubled in the water.
- **Sound.** Wind, water underfoot, the diesel, relays and motors, and a signal you tune by ear.
  All synthesised in the browser.

### What I am leaving out

- No characters on screen, no voice acting, no inventory screen (you carry one part).
- No jumping, crouching or physics toys.
- One compound and the array; the horizon is scenery. No second location.
- No save system; it is one sitting. Test-only URL parameters start at any stage.
- No fail state. The pass waits for the player.

### Touch

Supported: left thumb drags to walk, right thumb drags to look, tap an object to use it, drag to
turn a wheel. No on-screen copy of the keyboard. Tilt steering does not suit a walking game and
is not used.
