# Phase 2: the house, envisioned (draft for Mark)

**Status:** a draft to react to; nothing is built yet. The choices marked **Mark's call** are listed together at the end.

- **Asked:** "Envision, plan out, and detail what the inside fight would look like against the humans. How we would begin and what it would look like to start conquering the inside of the house."
- **Means:** the yard is the colony against nature. The house is the colony against *people*: an opponent that sees you, cleans up after you, learns where you come in, and escalates. The fantasy is SimAnt's: spread through the house room by room until the humans give it up.
- **The rule that shapes everything** (Mark, playtest 3): "We don't want them eating people or kids or anything." People are a force of nature, never prey. So **you don't defeat the humans; you wear them down.** Every room is won when its people give up on it, and the house is won when they move out.

## 1. Today

What the game already has for this:

- **The way in:**
  - Beating Old Blind offers **the Takeover** evolution (3 glowrock, 20 genes, 300 food, 100 meat).
  - It sets `s.phase2` and plays "Behind you, the back door of the house swings open… Phase 2, the house, is the next chapter."
- **The house's outside** (build 21) was made for an interior. `houseLayout` (`models/house.js`) gives:
  - the footprint: the yard's top 8 columns wide, 240 tiles deep;
  - the floor height and the wall thickness;
  - every opening, tagged with its room:
    - the back door into the **kitchen**;
    - windows for the **den**, **laundry**, **kitchen**, **living room** (two), **bathroom** and **bedrooms** (two);
    - **five basement windows** at yard level;
    - the **dryer vent** low in the brick.
  - The roof is its own group, so a view can lift it off.
- **The lore:**
  - The bedrock's green glow and Old Blind's glowrock seam.
  - The playtest-2 arc: "something radioactive in the house makes the ants grow". The house should hold the glow's source.
  - Beside the nest, **an old clay drain pipe from the house** already runs through the packed earth.
- **People, as hazards:**
  - feet (the sneaker), bug spray and the mower, all quiet at night;
  - day and night;
  - guardians with introductions;
  - outposts, daughter nests and highways;
  - crew orders, raids and Defend.
- **Designed, never built** (`PROGRESSION.md`, `HANDOFF.md`):
  - **Notice:** how much the humans have noticed you. At 25 more feet, at 50 bait traps, at 75 spray rounds and powder lines, at 100 the exterminator.
  - The handoff's indoor areas:
    - **kitchen:** a sponge that wipes trails, bait traps, counters as a second level;
    - **pantry:** cleanup above 100 traffic;
    - **bathroom:** drains;
    - **living room:** a vacuum on a learnable path;
    - **laundry:** dryer heat speeds brood;
    - **pet corner:** the cat hunts you;
    - **walls:** wires, and trails never fade;
    - **basement:** dark, a second home;
    - **attic:** heat, wasps, a mouse;
    - **crawlspace:** a chokepoint;
    - "humans leave when the house is claimed".

## 2. Others

What other games do with people as the opponent:

- **SimAnt** (1991, the source): the full game ends inside the house. You spread through its rooms to drive out the red ants and the owners. The owners only spray. The lesson: the goal works, but people with one move are dull.
- **Untitled Goose Game:** you can't hurt anyone, only annoy them. People have routines, and every task is learning a routine and breaking it. The lesson: **routines make people readable**, and annoyance is a full verb set without violence.
- **Hello Neighbor:** the neighbour learns your routes and puts traps and cameras where you went. The lesson: **the humans should adapt to your habits.** They seal the gap you use most and trap your busiest trail.
- **Plague Inc.:** spread against a cure. Being loud spreads faster but brings the cure sooner. The lesson: **two dials pulling against each other** make every push a choice.
- **Pikmin 4:** a house at bug scale. Fridges are cliffs, a sink is a lake, toys are treasures. The lesson: a familiar room made strange is the wonder. Spend the art budget on scale.
- **Kill It With Fire:** the other side of this game. A human hunts spiders with a slipper, spray and a flamethrower. The lesson: the human's tool ladder is the comedy, and players remember each new tool.
- **Real house ants:**
  - Pharaoh ants bud: a queen and workers walk off and found a nest, and spraying them makes them split.
  - Odorous house ants nest in wall voids.
  - Crazy ants and fire ants swarm electrical boxes and short them.
  - Carpenter ants hollow damp window frames.

  All four give us real mechanics.

## 3. The design

### 3.1 The story: what's in the house

**The source of the glow is in the basement.** My pick, Mark's call:

- An old watch-repair bench in the basement corner, from a grandparent's hobby.
- On it, a cracked jar of luminous dial paint: the old radium paint that glowed green.
- Decades of it went down the basement floor drain and through the old clay pipe into the yard's bedrock. That is why the glow sits under your nest, and why your ants grew.
- This is real history (the radium dial painters) and a real house object, and it keeps the glow faint and eerie, not a cartoon barrel.
- **Alternatives:** a box of uranium glassware; a buried old smoke detector; something unexplained under the basement slab.

**So Phase 2 has a destination:** follow the glow to its source. The house is the road there, and the humans are in the way.

### 3.2 The opponent: the household

- **Who:** two adult residents and a cat. **No children**, so the never-prey rule stays clean (Mark's call).
- **How they look:** never full height. At ant scale you see:
  - **feet:** slippers in the morning, shoes by day, bare feet at night;
  - **hands:** reaching, wiping, setting a trap;
  - **tools:** the sponge, the spray can, the vacuum;
  - **shadows,** falling across the floor before a foot arrives.
- **How they sound:** muffled voices, shown in the feed: "Ugh, ants again." "I *just* cleaned that." "Call someone." The colony learns about people the way it learns about weather.
- **Names:** they're known by their feet. **The Slippers** gets up early and keeps the kitchen. **The Boots** comes and goes and does the yard. Mark's call on names.
- **Routines** (Untitled Goose Game), on the existing day clock:
  - **Morning:** kitchen (breakfast, the sponge), then the bathroom.
  - **Day:** mostly out. The house is quiet, but the Roomba runs at noon.
  - **Evening:** kitchen (dinner), then the living room (TV, the sofa).
  - **Night:** bedrooms. Lights off, and the house is yours to move in.

  Learning when a room is empty is the core skill indoors.

**The two dials** (Plague Inc.):

- **Notice** is house-wide: how hard they hunt you. It rises with everything you do, from being seen, taking their food and growing loud.
  - It drives the household's ladder (3.6).
  - It falls slowly when you go quiet.
- **Nerve** is per room: how much they'll put up with. It falls when ants are where people don't want them:
  - seen in numbers;
  - in their food;
  - on the counter, the bed or the toothbrush cup;
  - the lights failing.

  It recovers when the room is quiet. **At zero they give the room up.**

The two pull against each other. Breaking a room's Nerve fast is loud, and loud brings the exterminator sooner. Going quiet saves Notice but lets Nerve recover.

**They learn** (Hello Neighbor):

- The household keeps a short memory of where it sees you most.
- The gap you use most gets caulked.
- Your busiest trail gets a bait trap on it.
- The counter you raid gets wiped every hour.
- The feed always says so: "They've sealed the gap under the sink." So it reads as fair, and you answer it by chewing a new way in or switching routes.

### 3.3 How we begin: the first nights inside

**The Takeover film**, as today, ends on the back door swinging open. Then play begins:

**Night 1: the threshold**
- You lead a crew up the back steps. The camera follows you under the door's rubber sweep, a gap one ant high.
- The view changes to **the kitchen floor at night:**
  - checkered linoleum to the horizon;
  - the fridge a humming cliff with a warm gap of light under it;
  - the stove, the cabinets, a dropped cereal ring, a sugar spill by the toaster cord, the cat's bowl.
- The only light is the fridge glow and the oven clock. The music drops to the hum. This should be the most memorable moment since the opening film.
- **The tutorial:**
  - scout the kitchen;
  - lay the first trail across the floor;
  - bring the first indoor food home through the door gap to the yard nest.

  It teaches the indoor rule: **under things is safe, and open floor in a lit room is seen.**

**Dawn of day 2: first contact**
- The light clicks on. The Slippers shuffles in.
- A shadow falls, and a slipper comes down beside your trail.
- A hand with a **sponge** wipes the floor, and your trail is gone.
- "Ugh, ants." Notice ticks up for the first time; the dial appears on the HUD.
- Your ant can hide under the toe-kick of the cabinets and watch the feet go by. This is the moment the player meets the opponent.

**Day 2: the foothold**
- The Takeover unlocks **Budding** (pharaoh ants). A daughter queen and 20 workers walk in through the door gap, and no flight is needed.
- You pick where she settles from the spots you've scouted. The first is **behind the kitchen baseboard**.
- **The wall nest:** the same side-on nest view, but the "soil" is the inside of a wall:
  - studs instead of rock;
  - pink insulation as the soft soil, drywall as the hard;
  - wires and a copper pipe running through;
  - the bottom of the wall opening into the crawlspace.

  It reuses the nest code, and every room you take later gets one.

**Days 3–5: the kitchen war**
- **Under the sink:** the odorous house ants from the trash cans have a colony in the wet cabinet. They steal from your trails and never raid. This is the rival war, with their queen to take.
- **Under the fridge:** the guardian, **the Fridge Roach**, an old, huge cockroach in the warm dark with its brood. A boss with an introduction, like the yard's.
  - Her prize: **the warm gap**. Brood under the fridge hatches faster.
- **The household's first answers:** the sponge every morning; then bait traps on your busiest trail (the yard design's *Bait wisdom* node lets foragers refuse them); then the first spray.
- **The pressure that breaks the kitchen:**
  - a line of ants up the cabinet to **the sugar bowl**;
  - ants in the fruit bowl;
  - a raid on an open cereal box;
  - the crew on the counter at breakfast.

**The kitchen falls**
- Its Nerve hits zero. The household gives up on it: tape on the pantry door, takeout cartons in the bin, no more cooking.
- The kitchen is held. Its prize: **the sugar bowl, endless sugar**, and the cartons, a new meat supply.
- The map shows the house's first claimed room, and the next rooms open off it.

That is the shape of every room after: **scout, get in, settle, pressure, survive their answer, and the room falls.**

### 3.4 The house map

- **Size:** the house sits over the yard's 8 middle columns and is 240 tiles deep, which is 8 × 3 regions. So the **ground floor is about 24 region-sized spaces**, about the size of a yard ring. Add the basement under it and the attic over it.
- **Doors between rooms:**
  - under-door gaps, the way through by day;
  - wall voids, the safe highways where trails never fade;
  - the crawlspace under the floor, which joins any room to any other once held.

A sketch, from the windows' rooms (Mark's call on the plan):

```
   north: the street side (front door)
   ┌──────────┬──────────┬───────────────────┬─────────────────┬──────────┐
   │ Garage   │ Front    │ Hall              │ Dining          │ Bedroom 2│
   │ (car,    │ entry    │ (the Roomba's     │ (the table,     │ (quiet;  │
   │ poison)  │ (mail)   │  dock)            │  crumbs)        │  carpet) │
   ├──────────┼──────────┼─────────┬─────────┴─────────────────┼──────────┤
   │ Pantry   │ Stairs   │ Kitchen │ Living room                │ Bedroom 1│
   │ (flour,  │ (down to │ (fridge,│ (sofa, TV, the cat's      │ (the bed;│
   │  cereal) │ basement)│  sink)  │  corner)                   │  sleep)  │
   ├──────────┼──────────┼─────────┼────────────────┬───────────┼──────────┤
   │ Den      │ Laundry  │ Kitchen │ Living room    │ Bathroom  │ Bedroom 1│
   │          │ (dryer,  │ BACK    │                │ (drains,  │          │
   │          │  lint)   │ DOOR ▲  │                │  tub)     │          │
   └──────────┴──────────┴─────────┴────────────────┴───────────┴──────────┘
   south: the back of the house, over the yard (the steps, the basement windows, the dryer vent)
```

| Room | The floor | Its danger | Its guardian | Its prize when it falls |
|---|---|---|---|---|
| **Kitchen** | linoleum; counters as a second level | the sponge; bait traps | the Fridge Roach | the sugar bowl (endless sugar) |
| **Pantry** | shelves of boxes | a cleanup when traffic is heavy | the Pantry Mouse | flour and cereal (a food store that never fills) |
| **Laundry** | concrete; lint drifts | the dryer's heat; the washer's flood | none (a quiet room) | **lint**, the new material: warm bedding, so brood is faster everywhere |
| **Bathroom** | tile | drains that pull you in; the tub filling | the Silverfish swarm | water forever (the dripping tap) |
| **Living room** | carpet (slow); the sofa a mountain | **the Roomba** on its learnable path | **the Cat** | the crumbs under the sofa cushions |
| **Dining** | wood floor | the vacuum after dinner | none | the table's crumbs (rich, evenings) |
| **Bedrooms** | carpet | being found in the bed (Nerve, fast) | none | a calm room (Notice falls faster) |
| **Den, hall, entry** | wood, rugs | feet traffic | none | ways through |
| **Garage** | concrete | poison, the car, spray cans on shelves | the Garage Wasps | chitin from the bug graveyard on the sill |
| **Inside the walls** | studs, insulation | live wires | **the Carpenter ants** in the damp window frame | the highways; **the wires** (3.5) |
| **Basement** | concrete; dark | flooding; the dehumidifier | **the glow-fed house centipede**, fast and huge | **the source** (3.9) |
| **Attic** | joists, insulation | heat by day | the Attic Wasps' nest; the mouse | a second warm brood site |

- **Guardians:** like the yard's, each has an introduction and a kill reward.
- **The Cat:** like the people, it isn't killed. It is driven off: stings to its nose send it sulking to the top of the sofa, out of reach, for good (Mark's call).

### 3.5 What winning a room takes: your verbs against people

- **Being there:**
  - ants seen in numbers drain Nerve;
  - your trail on their floor, your line up their cabinet;
  - a crew on the counter at breakfast.
- **Their food:** raids on the sugar bowl, the fruit bowl, an open box, the cat's bowl, the pizza crust on the coffee table. Indoors food is plentiful; the cost is being seen taking it.
- **Where they don't want you:** the bed, the toothbrush cup, inside a shoe, the cereal. This drains Nerve fast but raises Notice fast.
- **The lights:**
  - A crew swarms the wires inside a wall, the way real fire ants and crazy ants short electrical boxes, and that room's lights fail.
  - A dark room is night all day: the household can't see you and stays out. This is the big late tool.
  - It needs the walls held and the *Wire-chewers* evolution (3.7).
- **Stinging back** (Mark's call). A sting on a hand or foot makes it flinch back and drop what it held (the sponge, a trap, the spray can). It's your defence, the *parry* to their attack:
  - no injury is ever shown and people have no health bar;
  - there's a yelp in the feed;
  - it raises Notice sharply;
  - it is never the way to win.

### 3.6 Their answers: Notice indoors

The yard's ladder, extended with the tools you meet one by one (Kill It With Fire):

| Notice | The household |
|---|---|
| any | feet come down where they see ants; the hand flicks ants off the counter |
| 15 | **the sponge** wipes trails in the room they're in |
| 30 | **bait traps** on your busiest trail; they kill later, at the nest, the ants who ate from them |
| 45 | **caulk:** your most-used gap is sealed. Chew it open (builders, slow, loud) or go round |
| 60 | **spray**, a cloud that drifts; and **sticky traps** under the furniture you hide under |
| 75 | **the powder line** across a doorway for a day; **the vacuum** sweeps a whole room |
| 90 | they stop leaving food out anywhere. The house goes hungry, and you live on what you hold |
| 100 | **the exterminator** (3.8) |

Indoors, Notice falls only while you're quiet, so the player keeps choosing between pushing now and lying low for a day. Their memory (3.2) decides *where* each tool lands.

### 3.7 New to build and evolve

- **Castes:**
  - **Wall-runners:** a light, fast forager that climbs walls and counters and is seen less on open floor.
  - **Wire-chewers:** soldiers that can short a room's lights from inside the wall.
  - Budding replaces the nuptial flight indoors.
- **Indoor rooms,** for wall nests:
  - the **Lint nursery** (brood on lint, faster);
  - the **Pantry cache** (crumbs that never spoil);
  - the **Listening post** (shows where the people are in the rooms next to it).
- **Evolutions** (a new branch, *The House*):
  - **Bait wisdom** (from the yard design);
  - **Quiet trails** (Notice rises slower);
  - **Sure feet** (counters and walls);
  - **Shade-sense** (you see where the light falls, and being seen drops);
  - **Spray resistance** (one spray in two passes you by);
  - **Wire-chewers**;
  - **Budding II** (two buds at once).
- **One new material:** **lint**, from the laundry. It's bedding and insulation for wall nests. Glowrock comes back in the basement.

### 3.8 The finale: the exterminator

- At Notice 100, a van parks out front, the yard's only view of the street side.
- The one person you see from the knees up comes in: heavy boots and a hissing canister.
- **A three-day siege:**
  - he works through the house on a route you can watch;
  - each room he reaches is gassed, and wall nests there lose most of their ants;
  - he lays powder along the outside of the house too.
- **You survive by having spread:**
  - nests in rooms he hasn't reached;
  - the basement;
  - the attic;
  - the yard's nests, which the house can fall back to through the drain pipe.
- **If you still hold the source and half the house when he leaves,** the household's Nerve breaks everywhere at once.

### 3.9 The ending: the house is yours

- **The source:** the glow-fed house centipede guards the basement bench. Beating it puts the cracked jar in your hands. It's the last Phase 2 evolution's ingredient, and the glow is now yours to grow with.
- **The move-out:** the household gives up. Boxes in the hall, a moving truck, then a **For Sale** sign seen from the yard.
- **The last shot:** the camera rises over the roof. For the first time you see the street and the neighbouring yards and houses, each with its own colonies. This is the Phase 3 teaser, the playtest-2 arc's next step: the neighbourhood.
- **Or coexist** (handoff option): keep the house with the people still in it, at a truce, for endless play. Mark's call.

### 3.10 The yard meanwhile

- The yard doesn't stop. It turns harder, as planned (Terraria's Hardmode): stronger rivals and new spawns return to held ground.
- It feeds the house: the highway runs up the steps and under the door.
- If the household seals the door sweep (at Notice 45 or above), the **basement windows**, the **dryer vent** and, once dug to, the **drain pipe** are the other ways in. So the yard's entrances matter.

### 3.11 How it looks and feels

- **The camera:** the same close top-down view.
  - Indoors the roof and the upper walls are lifted off. Walls are drawn cut at about baseboard height, like a dollhouse, so rooms read as rooms.
  - Furniture is shown from below: table legs like tree trunks, the sofa's skirt, under-fridge dark.
- **Light is gameplay:**
  - a lit room by day is "open";
  - the dark under furniture and appliances is shade;
  - at night the house is moonlit, with the fridge's glow and the oven clock;
  - a shorted room is dark all day.
- **Sound:**
  - the fridge hum, a clock, a dripping tap;
  - the TV through the wall;
  - footsteps that grow louder before a foot lands. The same warning as outside, the feet's shadow.
- **The PS1 look stays.** Familiar things at ant scale are the wonder (Pikmin 4): a cereal ring like a tyre, a fallen penny like a manhole, a phone charger cable like a pipeline.

## 4. How it would be built

In slices, each playable:

1. **H1, the threshold:** the kitchen only.
   - The indoor map tech: house regions, floor types, shade under appliances, the under-door link.
   - The interior from `houseLayout`.
   - Night 1 and dawn: feet, hands, the sponge, the Slippers' morning routine.
   - Notice on the HUD.
2. **H2, the foothold:** Budding, and the wall-nest variant of the nest view; the odorous house ants under the sink.
3. **H3, the kitchen war:** Nerve, room by room; the Fridge Roach; bait traps and caulk; the household's memory; the kitchen falls.
4. **H4, the back rooms:** laundry (lint), pantry (the mouse), bathroom (drains, silverfish).
5. **H5, the living room:** the Roomba, the Cat, the evening routine.
6. **H6, the walls:** wall highways; carpenter ants; the wires and the dark rooms.
7. **H7, the rest of the floor and the attic.**
8. **H8, the basement:** the source and the glow-fed centipede.
9. **H9, the exterminator, the move-out and the last shot.**

**Where the work is:**
- **Most:** the interior renderer and its furniture models.
- **Second:** the household, a scheduled human agent that drives feet, hands and tools through the existing strike-hazard system, with a memory.
- **Third:** the wall-nest view.

The sim's regions, outposts, guardians, raids and daughters carry over largely as they are. H1 alone is a good test of whether indoors feels right before the rest is built.

## 5. Mark's calls

1. **The source:** the luminous-paint jar on a basement watch bench, or another of the alternatives in 3.1?
2. **The household:** two adults and a cat, no children? Their names (the Slippers and the Boots)?
3. **Stinging people** as a defensive parry (no injury shown, never the way to win), or no contact with people at all?
4. **The Cat** driven off, not killed?
5. **The floor plan** in 3.4, or another?
6. **The ending:** the move-out and the neighbourhood teaser, or coexist, or both (move-out, then endless)?
7. **The first slice:** start with H1, the kitchen and the first night?
