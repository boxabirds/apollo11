# What the crew do in Columbia's cabin

**17 December 2026.** Owner's reports: "Astronauts aren't doing anything in the cabin. Why not?" and "astronauts in the cabin seem to disappear now and then (e.g. T+97:35 to 97:45)".

## Why they did nothing

Before this change [coastCrew.ts](../../src/world/coastCrew.ts) knew two states. On the translunar and transearth coasts, away from burns, each man floated at one fixed station (the left couch, over the middle couch facing the hatch window, at the right-hand window) and swayed by a centimetre or two on 31 to 43 s sine waves. Everywhere else, including the whole of lunar orbit (`unbelted` returned false for every phase but `outward` and `inward`), all three sat belted in their couches with their hands in their laps. Nothing in the code read the Flight Journal's timeline, so nobody slept, took a sighting, went to a window for a broadcast, or went into Eagle. Renders at 078:40 and 097:38 show the three belted, hands in laps ([before images](#images)).

## Why they disappeared at 097:42

`cabinSeats` in [clothing.ts](../../src/flight/clothing.ts) turned `solo` on at 097:42:00, and [cabin.ts](../../src/world/cabin.ts) then skipped every man but Collins while `CoastCrew` moved Collins into the left couch in the same frame. So Armstrong and Aldrin vanished from their couches and Collins jumped 1.2 m. The suit table also changed Aldrin from flight coveralls to his pressure suit at 097:35:00 and put Collins's helmet on at 097:40:00, so within the reported ten minutes the picture changed three times without any movement. The record has Armstrong in Eagle before 096:57:04 and Aldrin there again by 097:24:48, so neither belonged in his couch at 097:42 in the first place.

A second fault came to light while fixing it: for a man in a pressure suit, the slack-strap transform in `drawCabin` was applied to the couch matrix the man was drawn from (`belt` was the same object as `seat`), so a suited man out of his belts was drawn squashed and displaced. The belts now use a copy.

[tests/cabin-crew-gaps.test.ts](../../tests/cabin-crew-gaps.test.ts) watches 097:00 to 098:30 four frames a second. On the code before this change it fails with three faults: CDR and LMP vanish at 097:42:00 at their couches, and the CMP jumps at 4.9 m/s.

## What changed

- [cabinActivity.ts](../../src/world/cabinActivity.ts) holds the timeline below. A task moves a man whenever no burn is near, suited or not. Without a task a man leaves his belts only when all may (no sealed suit, no burn within 30 min before or 5 min after; LOI-2 and TEI are now in that list). Lunar orbit and the crew-transfer phases are now coasts like the others.
- [coastCrew.ts](../../src/world/coastCrew.ts) moves each man between places through fixed waypoints at 0.25 m/s and 0.5 rad/s, in viewing time (the flight clock may run far faster), turning by the shortest rotation. The couches change hands as before when all three are strapped in; otherwise a man moves into a couch that a man in Eagle has left. A man is not drawn only when he has gone up the tunnel out of sight of the couches (the console hides the tunnel from the left couch above about y = 3.0 m).
- The forward hatch is its own mesh, `cabinHatch` ([models/cabin.mjs](../../models/cabin.mjs)), and the solid bulkhead disc above it is now a ring with a 0.82 m tunnel behind it. The hatch moves only while a man at the tunnel mouth holds its rim, over 25 s; it is stowed flat above the lower equipment bay, behind the console. **Where the hatch was stowed is not in the record.**
- Your eye stays at the left couch. When the man in it leaves (Armstrong for Eagle on days 3, 4 and 5; Collins for his P22 and P52 on days 5 and 6), the camera stays. He rises forward and to the right, away from the eye, and his head is drawn as soon as it moves 1 cm: the eye is then inside it, where its faces do not show, and he floats away from it. A man coming into the left couch comes over it first and his head is hidden again once it is back in place.
- Aldrin's pressure suit goes on at 097:00 (he came back from Eagle to put it on, PAO after 096:58), Collins's helmet at 097:50 (after the hatch), and Collins takes the left couch at 097:47:14 and keeps it until all three are strapped in for TEI (134:55).

## Places

| Place | Where |
|---|---|
| couch | belted in his couch |
| loose | out of the belts over his couch (left couch: in it, hands up) |
| sleep | in his couch, belts slack, arms drifting up, head nodding |
| window | over the middle couch at the hatch window, or at the right-hand side window |
| console | in his couch with a hand on the main display console |
| leb | head down over the centre couch's foot at the lower equipment bay, hands on its rim |
| tunnel | head and shoulders in the forward tunnel |
| hatch | at the tunnel mouth, hands on the forward hatch |
| eagle | up the tunnel, in Eagle |

## Timeline

GET; source quotations are from the [Apollo 11 Flight Journal](https://apollojournals.org/afj/ap11fj/index.html) pages 04 to 16 and 20 to 25 (PAO = the public affairs commentary printed in the journal). Rows also appear as comments in cabinActivity.ts. Where a row says "ours", the time is the game's choice.

| From | To | Who | Place | What | Source |
|---|---|---|---|---|---|
| 006:09:31 | 008:08:25 | Collins (CMP) | leb | P23 star sightings | 006:09:31 Collins "I've got it in the sextant now"; 008:08:25 Duke "We see your termination on P23" |
| 009:22:58 | 009:40:34 | Collins (CMP) | leb | P52 platform alignment | 009:22:58 Collins "I'm starting on P52"; 009:40:34 "That completes the P52" |
| 010:32:36 | 010:47:36 | Aldrin (LMP) | window | zooming the TV camera on the Earth (camera not drawn; window not stated) | 010:34:12 Aldrin "We're zooming the lens on in" |
| 010:32:36 | 010:47:36 | Collins (CMP) | console | at the DSKY through the first television | 010:42:19 Collins "I haven't seen anything but the DSKY"; the end is PAO's "about 15 minutes" |
| 013:27:00 | 022:50:21 | Collins (CMP) | sleep | first sleep | PAO 013:27 Collins "appeared to be sleeping soundly"; 022:50:21 Aldrin "Good morning, Houston" |
| 014:01:00 | 022:50:21 | Armstrong (CDR) | sleep | first sleep | PAO 014:06: Armstrong and Aldrin "began sleeping about 5 minutes ago" |
| 014:01:00 | 022:50:21 | Aldrin (LMP) | sleep | first sleep | PAO 014:06, as for the commander |
| 024:02:13 | 024:29:25 | Collins (CMP) | leb | P52 and optics calibration | 024:02:13 Collins "maneuvering to our P52 and optics cal attitude"; 024:29:25 "sufficient for a Cal" |
| 024:31:57 | 025:48:24 | Collins (CMP) | leb | P23 star sightings | 024:31:57 Collins "maneuvering to P23's desired attitude"; 025:48:24 McCandless asks to terminate P23 |
| 027:15:30 | 027:27:06 | Aldrin (LMP) | window | watching the Earth through the monocular | 027:15:30 Aldrin "eyeballing the Earth"; 027:15:32 Collins "He's got his head out the window"; 027:27:06 Aldrin on the monocular |
| 034:13:25 | 034:34:35 | Aldrin (LMP) | console | doing the camera work for the evening broadcast (camera not drawn) | 034:13:25 Collins "Buzz is doing the camera work this time"; 034:34:35 Armstrong signs off |
| 034:15:30 | 034:17:30 | Collins (CMP) | leb | showing the sextant and telescope on television | 034:16:09 Collins "the sextant and the telescope that we use to take sightings with"; the two minutes are ours |
| 035:28:00 | 035:40:39 | Collins (CMP) | leb | watching for the laser from Earth through the telescope | 035:28:00 Collins "I got you in the telescope"; 035:40:39 "we looked in that break and saw nothing" |
| 038:00:00 | 048:09:08 | Armstrong (CDR) | sleep | second sleep | PAO: Collins and Armstrong "began sleeping at about 38 hours"; 048:09:08 Aldrin "Good morning, Houston" |
| 038:00:00 | 048:09:08 | Collins (CMP) | sleep | second sleep | PAO, as for the commander |
| 039:40:00 | 048:09:08 | Aldrin (LMP) | sleep | second sleep | Aldrin "was still awake" at 38 hours; PAO 039:40 "all three soundly asleep". When he fell asleep is not stated |
| 048:32:35 | 048:42:54 | Aldrin (LMP) | window | watching Africa come round to the windows | 048:32:35 Aldrin "We've got the continent of Africa right facing toward us" |
| 048:42:54 | 048:57:41 | Aldrin (LMP) | leb | looking at the Earth through the sextant | 048:42:54 Aldrin "looking at that cloud now around Pakistan through the sextant"; 048:57:41 Collins on the telescope |
| 052:45:00 | 052:58:48 | Collins (CMP) | leb | P52 platform alignment | 052:58:48 Collins "I am going to go ahead and torque". The start is ours |
| 055:01:00 | 055:09:00 | Collins (CMP) | hatch | taking out the forward hatch (who: not stated) | 055:09:00 the television shows the hatch going into its bag; the start is ours |
| 055:15:00 | 055:24:00 | Armstrong (CDR) | tunnel | taking out the probe and the drogue | the picture shows "Neil Armstrong working in the tunnel"; 055:19:54 Aldrin "it's loose now"; 055:23:04 Armstrong "Drogue removal's coming next". Start and end are ours |
| 055:26:30 | 055:29:00 | Collins (CMP) | tunnel | checking the roll angle and his connectors in the tunnel | 055:27:42 Collins "We went up in the tunnel checking the roll angle"; 055:28:53 Armstrong "It's Mike checking his connectors" |
| 055:36:20 | 057:40:00 | Aldrin (LMP) | eagle | first visit to Eagle | 055:38:42 Aldrin "I'm halfway in"; 057:44:33 Armstrong "We're completed in the LM". The return is not timed |
| 055:48:00 | 057:42:00 | Armstrong (CDR) | eagle | first visit to Eagle | about 055:53 Armstrong holds the TV camera looking back down the tunnel (journal note); return not timed |
| 057:44:33 | 057:59:48 | Armstrong (CDR) | tunnel | putting the probe and drogue back | 057:44:33 Armstrong "closing up the hatches and the probe and drogue back in"; 057:59:48 "just finishing up the probe". Who did the work is not stated |
| 057:59:48 | 058:06:24 | Collins (CMP) | hatch | putting the forward hatch back (who: not stated) | 058:06:24 Collins "The drogue, probe, and hatch all back in" |
| 061:59:00 | 071:03:38 | Armstrong (CDR) | sleep | third sleep | PAO 062:29 crew "asleep now for about the past 30 minutes"; 071:03:38 Aldrin "Good morning again". Aldrin's waking call at 069:10 is not shown |
| 061:59:00 | 071:03:38 | Aldrin (LMP) | sleep | third sleep | PAO 062:29 crew "asleep now for about the past 30 minutes"; 071:03:38 Aldrin "Good morning again". Aldrin's waking call at 069:10 is not shown |
| 061:59:00 | 071:03:38 | Collins (CMP) | sleep | third sleep | PAO 062:29 crew "asleep now for about the past 30 minutes"; 071:03:38 Aldrin "Good morning again". Aldrin's waking call at 069:10 is not shown |
| 071:34:00 | 071:43:11 | Aldrin (LMP) | window | photographing the solar corona (photographer not stated) | 071:34:31 Aldrin "I can see Tycho fairly clearly"; 071:43:11 Armstrong "We've got quite a few pictures" |
| 072:55:00 | 073:09:14 | Collins (CMP) | leb | P52 option 3 | 073:09:14 Collins "The P52 option 3 is complete". The start is ours |
| 073:30:00 | 073:42:29 | Collins (CMP) | leb | P52 option 1 | 073:42:29 Collins "We've completed the P52 option 1". The start is ours |
| 076:05:32 | 076:07:18 | Collins (CMP) | window | photographing the Moon | 076:05:32 Collins "let me have that camera back"; 076:10:29 "I just took one" |
| 076:06:11 | 076:15:13 | Aldrin (LMP) | window | photographing the Moon, then the Earth rising | 076:06:11 Aldrin "let's take some pictures here, first"; 076:15:13 "There it is, it's coming up!" |
| 076:07:18 | 076:10:00 | Collins (CMP) | leb | looking at the Moon through the sextant | 076:07:18 Collins "Let me look through the sextant, Neil" |
| 076:15:30 | 076:17:00 | Aldrin (LMP) | leb | the Earth through the sextant | 076:15:30 Aldrin "does that ever look beautiful in the sextant" |
| 078:23:55 | 078:29:30 | Aldrin (LMP) | window | television from the side window (camera not drawn; who held it is not stated) | 078:27:10 Aldrin "the camera right now is looking out the number 5 window" |
| 078:29:30 | 078:57:45 | Aldrin (LMP) | window | television from the hatch window | 078:29:30 Aldrin "moving shortly from the side window to the hatch window"; 078:57:45 "Apollo 11 bids good day" |
| 080:28:42 | 080:34:38 | Collins (CMP) | window | photographing over the LM | 080:28:42 Collins "A picture looking out over the LM as well"; 080:34:38 "Here is the Earth" |
| 081:13:00 | 081:23:06 | Collins (CMP) | hatch | taking out the forward hatch, probe and drogue (who: not stated) | 081:23:06 Armstrong "We have the CSM hatch out, the drogue and probe removed and stowed". The start is ours |
| 081:23:30 | 083:30:00 | Aldrin (LMP) | eagle | checking out Eagle | 081:25:53 Armstrong "We're in the LM"; 083:26:40 Aldrin "We're powering down". The return is not timed |
| 081:24:30 | 083:32:00 | Armstrong (CDR) | eagle | checking out Eagle | 081:25:53 Armstrong "We're in the LM". Where Armstrong was between 082:00 and 083:30 is not clear from the transcript |
| 082:34:08 | 082:50:35 | Collins (CMP) | leb | P22 landmark tracking on crater A-1 | 082:34:08 Collins "supposed to take five marks"; 082:50:35 "I've done it, Charlie" |
| 083:49:03 | 083:55:11 | Collins (CMP) | hatch | putting the forward hatch back; probe and drogue stay in the tunnel overnight | 083:47:38 Collins "I propose leaving the probe and drogue in here overnight"; 083:49:03 "so I can put my hatch in" (not confirmed) |
| 085:55:00 | 094:24:00 | Armstrong (CDR) | sleep | fourth sleep | 085:45:12 Collins "cut the lights off"; 094:24:00 Aldrin of the commander "He's not up just yet" |
| 085:55:00 | 093:32:39 | Aldrin (LMP) | sleep | fourth sleep | 085:52:25 Aldrin "I'll sleep top deck"; 093:32:39 Black Team "Good morning" |
| 089:38:00 | 093:32:39 | Collins (CMP) | sleep | fourth sleep | PAO 089:38 "the third man finally went to sleep, Mike Collins"; 093:33:01 Collins "Good morning, Houston" |
| 095:40:00 | 095:52:00 | Collins (CMP) | hatch | taking out the forward hatch (who and when: not stated) | LM power on at 095:54:00 (Armstrong, 096:57:57) |
| 096:15:00 | 096:55:00 | Aldrin (LMP) | eagle | powering up Eagle | PAO 096:19 "Buzz Aldrin will be in the LM beginning the LM power-up"; 096:21:58 Aldrin "Hello, Houston, this is Eagle" |
| 096:48:00 | 128:03:00 | Armstrong (CDR) | eagle | in Eagle until the docking | PAO before 096:57:04 "Armstrong is now in the Lunar Module". The start is ours |
| 096:55:00 | 097:20:00 | Aldrin (LMP) | loose | back in Columbia to put on his pressure suit | 096:58:10 Armstrong "Yes. He is."; PAO "has returned to the Command and Service Module where he'll be donning his pressure garment" |
| 097:20:00 | 128:03:00 | Aldrin (LMP) | eagle | in Eagle until the docking | 097:24:48 Aldrin "Houston, Eagle, LMP" |
| 097:28:00 | 097:41:14 | Collins (CMP) | tunnel | probe, capture latches and the twelve docking latches | 097:28:41 Collins "The capture latches in the probe, are engaged"; 097:34:47 "pre-load the probe"; 097:41:14 "All 12 docking latches are cocked" |
| 097:41:21 | 097:47:14 | Collins (CMP) | hatch | closing the forward hatch | 097:41:21 Collins "I'm ready to button up the hatch"; 097:47:14 "I'm ready to go to LM tunnel vent" |
| 098:37:35 | 098:49:19 | Collins (CMP) | leb | P22 landmark tracking on crater 130 | 098:37:35 "Mike begins his P22"; 098:49:19 Collins "My P22 is complete" |
| 128:03:00 | 129:42:00 | Armstrong (CDR) | eagle | in Eagle until the transfer | as for Aldrin: between 129:29:47 and 129:50:55 (journal note); the times are ours |
| 128:03:00 | 129:36:00 | Aldrin (LMP) | eagle | in Eagle until the transfer | "Armstrong and Aldrin finally leave Eagle" between 129:29:47 and 129:50:55 (journal note). The order and times are ours |
| 128:14:00 | 128:20:08 | Collins (CMP) | hatch | taking out the forward hatch | 128:20:08 Collins "My hatch is removed. You can open yours". The start is ours |
| 128:20:08 | 129:29:47 | Collins (CMP) | tunnel | passing equipment up and taking the sample boxes and bags | 129:05:27 Aldrin "Get ready for those million-dollar boxes" |
| 129:43:30 | 129:51:02 | Collins (CMP) | hatch | putting the forward hatch back | 129:51:02 Collins "We're all three back inside. The hatch is installed." |
| 134:26:00 | 134:34:00 | Collins (CMP) | leb | P52 before the burn home | index 134:34:00 P52, "achieved by Mike sighting on stars 01 ... and 11". The start is ours |
| 137:47:00 | 147:47:11 | Armstrong (CDR) | sleep | first sleep on the way home | "That sleep period began at about 137 hours, 47 minutes"; 147:47:11 Armstrong "Apollo 11 up" |
| 137:47:00 | 147:47:11 | Aldrin (LMP) | sleep | first sleep on the way home | "That sleep period began at about 137 hours, 47 minutes"; 147:47:11 Armstrong "Apollo 11 up" |
| 137:47:00 | 147:47:11 | Collins (CMP) | sleep | first sleep on the way home | "That sleep period began at about 137 hours, 47 minutes"; 147:47:11 Armstrong "Apollo 11 up" |
| 149:10:00 | 149:19:00 | Collins (CMP) | leb | P52 platform alignment | "Mike completes a platform realignment at 149:19". The start is ours |
| 155:42:49 | 155:48:32 | Aldrin (LMP) | console | showing food and the spinning can on television (props not drawn) | 155:42:49 Duke "There's Buzz"; 155:47:03 Aldrin "If I spin this can"; 155:48:32 Duke "a pretty good demonstration" |
| 155:48:46 | 155:53:00 | Collins (CMP) | console | showing water from a spoon and the water gun (props not drawn) | 155:48:46 Collins "how you drink water out of a spoon"; 155:50:04 "a water gun" |
| 160:42:00 | 170:54:00 | Armstrong (CDR) | sleep | second sleep on the way home | "by 160 hours, 42 minutes" all three asleep; 170:54 awake "after about 10 hours of rest" |
| 160:42:00 | 170:54:00 | Aldrin (LMP) | sleep | second sleep on the way home | "by 160 hours, 42 minutes" all three asleep; 170:54 awake "after about 10 hours of rest" |
| 160:42:00 | 170:54:00 | Collins (CMP) | sleep | second sleep on the way home | "by 160 hours, 42 minutes" all three asleep; 170:54 awake "after about 10 hours of rest" |
| 171:05:00 | 171:16:00 | Collins (CMP) | leb | P52 platform alignment | "Mike's platform realignment is completed at 171:16". The start is ours |
| 177:34:00 | 177:37:40 | Collins (CMP) | console | speaking on the last television broadcast | 177:34:38 McCandless "with Mike in the middle of the screen" |
| 177:37:52 | 177:41:42 | Aldrin (LMP) | console | speaking on the last television broadcast | 177:37:52 McCandless "a good picture of Buzz now"; 177:41:42 Armstrong "Good night from Apollo 11" |

## What the record does not say, and what the game chose

- **Who did it.** The journal does not say who took out or put back the forward hatch on days 3, 4 and 5; the game gives it to Collins, who on day 6 says "My hatch is removed" (128:20:08) and on day 4 "so I can put my hatch in" (083:49:03). Who held the TV camera is stated only for 034:13:25 (Aldrin); on day 1 and in lunar orbit Aldrin speaks of zooming and focusing, which suggests but does not establish it. Who took each window photograph is not stated. Where Armstrong was between 082:00 and 083:30 on day 4 is not clear; the game keeps him in Eagle.
- **When it began.** Starts marked "ours" in the table: the hatch removals (055:01, 081:13, 095:40, 128:14), the P52s ending 052:58:48, 073:09:14, 073:42:29, 134:34, 149:19 and 171:16, both men's returns from Eagle on days 3 and 4, the order and times of the return through the tunnel on day 6, and Armstrong's entry to Eagle on day 5.
- **Where they slept.** The journal has Collins "down underneath this couch" (034:26:31) and Aldrin on the "top deck" (085:52:25). Sleeping bags are not modelled, so every sleeper stays in his own couch.
- **Sightings.** The model's sextant and telescope eyepieces sit 0.78 m above the floor behind the fixed foot bar of the centre couch, where no upright body fits; the real centre couch could be cleared for the bay. So the navigator is shown over the bay, not with his eye at the optics.
- **Not shown.** Meals (028:39, 053:58, 085:28 and others), exercise on television (030:51 to 030:54), the food and gyroscope demonstrations' props, cameras, checklists, the probe and drogue, Collins's urine dump (080:20), the corona photography's cameras. Hands do not hold anything that is not drawn: at the console a hand rests on the panel, at the windows on the frame, at the bay on its rim, at the hatch on its rim.
- **Day 9.** The journal pages for day 9 were not read; no sleep or task is scheduled after 177:41:42.
- **Dressing.** Changes of clothing (coveralls to suit, helmet on) still happen in one frame; dressing is not animated.

## Tests

- [tests/cabin-crew-gaps.test.ts](../../tests/cabin-crew-gaps.test.ts) with [tests/cabinWatch.ts](../../tests/cabinWatch.ts): 097:00 to 098:30, four frames a second: nobody vanishes except up the tunnel, appears except down it, leaves the cabin volume, enters the console, moves faster than 1.5 m/s, or carries his trunk within 0.15 m of your eye.
- [tests/cabin-activity.test.ts](../../tests/cabin-activity.test.ts): every task has a sourced time and no overlap; places at 21 recorded moments; all three coasts at 10 s steps, every man drawn inside the cabin unless his task is Eagle; two minutes at flight speed around every task boundary with the same checks as above, and nobody in the cabin 90 s after he left for Eagle; the hatch moves only while held, with both gloves within 2 cm of its rim.
- [tests/coast-crew.test.ts](../../tests/coast-crew.test.ts): its sample hour moved from 16:40 to 28:00 GET, which is now a sleep period; lunar orbit is no longer expected to keep the belts on; the couch exchange is checked for all three belts at the moment it happens rather than by a 7 s deadline, because a man now returns to his couch along a path.

## Known faults left

- Leaving the left couch, for about a second the view is from just behind the man's neck before he floats clear; arriving in it (Collins at 097:47), for about half a second the camera is inside his head as it settles over the eye. Your eye cannot go with him without a cut, and it is the commander's (or, alone, the CM pilot's) eye.
- Suits drawn out of the couches crease and fold oddly in some poses (head down at the bay). The same is visible on the unmodified tree at 006:30; it is the pressure-suit cloth, not this change.
- Bodies are not tested against each other or against the couches; two men's legs can pass through a couch or each other on the way to the tunnel.

## Images

Headless Chrome on quintus, 17 December; copies on the owner's Mac under /tmp/ml-cabin/. Before (unmodified tree): `base-loi/` and `b3/` (078:40, 097:34:50 to 097:42:02), `head/` (006:30, 034:20, 055:40, 155:48). After: `new/` (081:24, 097:20, 097:41), `n2/` and `n6/` (Armstrong leaving at 081:24:30, Collins taking the left couch at 097:47:14), `n7/` (006:30, 034:20, 055:40, 060:00), `n8/` (155:48, 165:00).

