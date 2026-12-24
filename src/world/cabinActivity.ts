import {readGET} from '../flight/missionTime.ts'
import {GET} from '../flight/transfer.ts'
import type {State} from '../flight/state.ts'
import {columbiaClothes,type Seat} from '../flight/clothing.ts'

// What each man does in Columbia on the coasts, from the Apollo 11 Flight Journal
// (apollojournals.org/afj/ap11fj, the pages named in docs/audit/cabin-activity.md).
// Times are GET. Where the journal gives one end of a task only, the other end is
// ours and the note says so; where it does not say who did a thing, the note says
// that too. Places are drawn by coastCrew.ts.
//   couch       belted in his couch
//   loose       out of the belts at his resting place
//   sleep       asleep in his couch (where each slept is not in the journal, except
//               Collins under a couch, 034:26:31; the game keeps every sleeper in his own)
//   window      at the side hatch window, or the right-hand window for the man in that couch
//   console     loose in his couch with a hand at the main display console
//   leb         over the centre couch, at the lower equipment bay (sextant, telescope,
//               second DSKY). The model's eyepieces sit behind the fixed centre couch
//               foot, so he works over the bay rather than with his eye at the optics.
//   tunnel      head and shoulders in the forward tunnel (probe, drogue, latches)
//   hatch       taking out or putting back the forward hatch
//   aside       loose in his couch, to let another man by (coastCrew.ts, not a task)
//   eagle       through the tunnel in Eagle, not in Columbia
export type Place='couch'|'loose'|'sleep'|'window'|'console'|'leb'|'tunnel'|'hatch'|'eagle'|'aside'
export interface Task{role:Seat,from:number,to:number,place:Place,what:string,source:string}
const g=(get:string)=>readGET(get)!
const CDR=0,LMP=1,CMP=2
const task=(role:Seat,from:string,to:string,place:Place,what:string,source:string):Task=>({role,from:g(from),to:g(to),place,what,source})
const all=(from:string,to:string,place:Place,what:string,source:string)=>([CDR,LMP,CMP] as const).map(r=>task(r,from,to,place,what,source))

export const tasks:Task[]=[
  // Day 1, part 4: Navigation and Housekeeping
  task(CMP,'006:09:31','008:08:25','leb','P23 star sightings','006:09:31 Collins "I\'ve got it in the sextant now"; 008:08:25 Duke "We see your termination on P23"'),
  task(CMP,'009:22:58','009:40:34','leb','P52 platform alignment','009:22:58 Collins "I\'m starting on P52"; 009:40:34 "That completes the P52"'),
  task(CMP,'010:32:36','010:47:36','console','at the DSKY through the first television','010:42:19 Collins "I haven\'t seen anything but the DSKY"; the end is PAO\'s "about 15 minutes"'),
  task(LMP,'010:32:36','010:47:36','window','zooming the TV camera on the Earth (camera not drawn; window not stated)','010:34:12 Aldrin "We\'re zooming the lens on in"'),
  task(CMP,'013:27:00','022:50:21','sleep','first sleep','PAO 013:27 Collins "appeared to be sleeping soundly"; 022:50:21 Aldrin "Good morning, Houston"'),
  task(CDR,'014:01:00','022:50:21','sleep','first sleep','PAO 014:06: Armstrong and Aldrin "began sleeping about 5 minutes ago"'),
  task(LMP,'014:01:00','022:50:21','sleep','first sleep','PAO 014:06, as for the commander'),
  // Day 2
  task(CMP,'024:02:13','024:29:25','leb','P52 and optics calibration','024:02:13 Collins "maneuvering to our P52 and optics cal attitude"; 024:29:25 "sufficient for a Cal"'),
  task(CMP,'024:31:57','025:48:24','leb','P23 star sightings','024:31:57 Collins "maneuvering to P23\'s desired attitude"; 025:48:24 McCandless asks to terminate P23'),
  task(LMP,'027:15:30','027:27:06','window','watching the Earth through the monocular','027:15:30 Aldrin "eyeballing the Earth"; 027:15:32 Collins "He\'s got his head out the window"; 027:27:06 Aldrin on the monocular'),
  task(LMP,'034:13:25','034:34:35','console','doing the camera work for the evening broadcast (camera not drawn)','034:13:25 Collins "Buzz is doing the camera work this time"; 034:34:35 Armstrong signs off'),
  task(CMP,'034:15:30','034:17:30','leb','showing the sextant and telescope on television','034:16:09 Collins "the sextant and the telescope that we use to take sightings with"; the two minutes are ours'),
  task(CMP,'035:28:00','035:40:39','leb','watching for the laser from Earth through the telescope','035:28:00 Collins "I got you in the telescope"; 035:40:39 "we looked in that break and saw nothing"'),
  task(CDR,'038:00:00','048:09:08','sleep','second sleep','PAO: Collins and Armstrong "began sleeping at about 38 hours"; 048:09:08 Aldrin "Good morning, Houston"'),
  task(CMP,'038:00:00','048:09:08','sleep','second sleep','PAO, as for the commander'),
  task(LMP,'039:40:00','048:09:08','sleep','second sleep','Aldrin "was still awake" at 38 hours; PAO 039:40 "all three soundly asleep". When he fell asleep is not stated'),
  // Day 3
  task(LMP,'048:32:35','048:42:54','window','watching Africa come round to the windows','048:32:35 Aldrin "We\'ve got the continent of Africa right facing toward us"'),
  task(LMP,'048:42:54','048:57:41','leb','looking at the Earth through the sextant','048:42:54 Aldrin "looking at that cloud now around Pakistan through the sextant"; 048:57:41 Collins on the telescope'),
  task(CMP,'052:45:00','052:58:48','leb','P52 platform alignment','052:58:48 Collins "I am going to go ahead and torque". The start is ours'),
  // Day 3, part 2: Entering Eagle. Who took out the forward hatch is not stated; at 055:09
  // the television shows it going into its storage bag.
  task(CMP,'055:01:00','055:09:00','hatch','taking out the forward hatch (who: not stated)','055:09:00 the television shows the hatch going into its bag; the start is ours'),
  task(CDR,'055:15:00','055:24:00','tunnel','taking out the probe and the drogue','the picture shows "Neil Armstrong working in the tunnel"; 055:19:54 Aldrin "it\'s loose now"; 055:23:04 Armstrong "Drogue removal\'s coming next". Start and end are ours'),
  task(CMP,'055:26:30','055:29:00','tunnel','checking the roll angle and his connectors in the tunnel','055:27:42 Collins "We went up in the tunnel checking the roll angle"; 055:28:53 Armstrong "It\'s Mike checking his connectors"'),
  task(LMP,'055:36:20','057:40:00','eagle','first visit to Eagle','055:38:42 Aldrin "I\'m halfway in"; 057:44:33 Armstrong "We\'re completed in the LM". The return is not timed'),
  task(CDR,'055:48:00','057:42:00','eagle','first visit to Eagle','about 055:53 Armstrong holds the TV camera looking back down the tunnel (journal note); return not timed'),
  task(CDR,'057:44:33','057:59:48','tunnel','putting the probe and drogue back','057:44:33 Armstrong "closing up the hatches and the probe and drogue back in"; 057:59:48 "just finishing up the probe". Who did the work is not stated'),
  task(CMP,'057:59:48','058:06:24','hatch','putting the forward hatch back (who: not stated)','058:06:24 Collins "The drogue, probe, and hatch all back in"'),
  ...all('061:59:00','071:03:38','sleep','third sleep','PAO 062:29 crew "asleep now for about the past 30 minutes"; 071:03:38 Aldrin "Good morning again". Aldrin\'s waking call at 069:10 is not shown'),
  task(LMP,'071:34:00','071:43:11','window','photographing the solar corona (photographer not stated)','071:34:31 Aldrin "I can see Tycho fairly clearly"; 071:43:11 Armstrong "We\'ve got quite a few pictures"'),
  task(CMP,'072:55:00','073:09:14','leb','P52 option 3','073:09:14 Collins "The P52 option 3 is complete". The start is ours'),
  task(CMP,'073:30:00','073:42:29','leb','P52 option 1','073:42:29 Collins "We\'ve completed the P52 option 1". The start is ours'),
  // Day 4, lunar orbit
  task(CMP,'076:05:32','076:07:18','window','photographing the Moon','076:05:32 Collins "let me have that camera back"; 076:10:29 "I just took one"'),
  task(CMP,'076:07:18','076:10:00','leb','looking at the Moon through the sextant','076:07:18 Collins "Let me look through the sextant, Neil"'),
  task(LMP,'076:06:11','076:15:13','window','photographing the Moon, then the Earth rising','076:06:11 Aldrin "let\'s take some pictures here, first"; 076:15:13 "There it is, it\'s coming up!"'),
  task(LMP,'076:15:30','076:17:00','leb','the Earth through the sextant','076:15:30 Aldrin "does that ever look beautiful in the sextant"'),
  task(LMP,'078:23:55','078:29:30','window','television from the side window (camera not drawn; who held it is not stated)','078:27:10 Aldrin "the camera right now is looking out the number 5 window"'),
  task(LMP,'078:29:30','078:57:45','window','television from the hatch window','078:29:30 Aldrin "moving shortly from the side window to the hatch window"; 078:57:45 "Apollo 11 bids good day"'),
  task(CMP,'080:28:42','080:34:38','window','photographing over the LM','080:28:42 Collins "A picture looking out over the LM as well"; 080:34:38 "Here is the Earth"'),
  task(CMP,'081:13:00','081:23:06','hatch','taking out the forward hatch, probe and drogue (who: not stated)','081:23:06 Armstrong "We have the CSM hatch out, the drogue and probe removed and stowed". The start is ours'),
  task(LMP,'081:23:30','083:30:00','eagle','checking out Eagle','081:25:53 Armstrong "We\'re in the LM"; 083:26:40 Aldrin "We\'re powering down". The return is not timed'),
  task(CDR,'081:24:30','083:32:00','eagle','checking out Eagle','081:25:53 Armstrong "We\'re in the LM". Where Armstrong was between 082:00 and 083:30 is not clear from the transcript'),
  task(CMP,'082:34:08','082:50:35','leb','P22 landmark tracking on crater A-1','082:34:08 Collins "supposed to take five marks"; 082:50:35 "I\'ve done it, Charlie"'),
  task(CMP,'083:49:03','083:55:11','hatch','putting the forward hatch back; probe and drogue stay in the tunnel overnight','083:47:38 Collins "I propose leaving the probe and drogue in here overnight"; 083:49:03 "so I can put my hatch in" (not confirmed)'),
  task(CDR,'085:55:00','094:24:00','sleep','fourth sleep','085:45:12 Collins "cut the lights off"; 094:24:00 Aldrin of the commander "He\'s not up just yet"'),
  task(LMP,'085:55:00','093:32:39','sleep','fourth sleep','085:52:25 Aldrin "I\'ll sleep top deck"; 093:32:39 Black Team "Good morning"'),
  task(CMP,'089:38:00','093:32:39','sleep','fourth sleep','PAO 089:38 "the third man finally went to sleep, Mike Collins"; 093:33:01 Collins "Good morning, Houston"'),
  // Day 5. The tunnel is open again for Eagle's power-up at 095:54:00 (096:57:57).
  task(CMP,'095:40:00','095:52:00','hatch','taking out the forward hatch (who and when: not stated)','LM power on at 095:54:00 (Armstrong, 096:57:57)'),
  task(LMP,'096:15:00','096:55:00','eagle','powering up Eagle','PAO 096:19 "Buzz Aldrin will be in the LM beginning the LM power-up"; 096:21:58 Aldrin "Hello, Houston, this is Eagle"'),
  task(CDR,'096:48:00','128:03:00','eagle','in Eagle until the docking','PAO before 096:57:04 "Armstrong is now in the Lunar Module". The start is ours'),
  task(LMP,'096:55:00','097:20:00','loose','back in Columbia to put on his pressure suit','096:58:10 Armstrong "Yes. He is."; PAO "has returned to the Command and Service Module where he\'ll be donning his pressure garment"'),
  task(LMP,'097:20:00','128:03:00','eagle','in Eagle until the docking','097:24:48 Aldrin "Houston, Eagle, LMP"'),
  task(CMP,'097:28:00','097:41:14','tunnel','probe, capture latches and the twelve docking latches','097:28:41 Collins "The capture latches in the probe, are engaged"; 097:34:47 "pre-load the probe"; 097:41:14 "All 12 docking latches are cocked"'),
  task(CMP,'097:41:21','097:47:14','hatch','closing the forward hatch','097:41:21 Collins "I\'m ready to button up the hatch"; 097:47:14 "I\'m ready to go to LM tunnel vent"'),
  task(CMP,'098:37:35','098:49:19','leb','P22 landmark tracking on crater 130','098:37:35 "Mike begins his P22"; 098:49:19 Collins "My P22 is complete"'),
  // Day 6, after the rendezvous. Who carried what through the tunnel is not stated.
  task(CMP,'128:14:00','128:20:08','hatch','taking out the forward hatch','128:20:08 Collins "My hatch is removed. You can open yours". The start is ours'),
  task(CMP,'128:20:08','129:29:47','tunnel','passing equipment up and taking the sample boxes and bags','129:05:27 Aldrin "Get ready for those million-dollar boxes"'),
  task(LMP,'128:03:00','129:36:00','eagle','in Eagle until the transfer','"Armstrong and Aldrin finally leave Eagle" between 129:29:47 and 129:50:55 (journal note). The order and times are ours'),
  task(CDR,'128:03:00','129:42:00','eagle','in Eagle until the transfer','as for Aldrin: between 129:29:47 and 129:50:55 (journal note); the times are ours'),
  task(CMP,'129:43:30','129:51:02','hatch','putting the forward hatch back','129:51:02 Collins "We\'re all three back inside. The hatch is installed."'),
  task(CMP,'134:26:00','134:34:00','leb','P52 before the burn home','index 134:34:00 P52, "achieved by Mike sighting on stars 01 ... and 11". The start is ours'),
  // Days 7 and 8, on the way home
  ...all('137:47:00','147:47:11','sleep','first sleep on the way home','"That sleep period began at about 137 hours, 47 minutes"; 147:47:11 Armstrong "Apollo 11 up"'),
  task(CMP,'149:10:00','149:19:00','leb','P52 platform alignment','"Mike completes a platform realignment at 149:19". The start is ours'),
  task(LMP,'155:42:49','155:48:32','console','showing food and the spinning can on television (props not drawn)','155:42:49 Duke "There\'s Buzz"; 155:47:03 Aldrin "If I spin this can"; 155:48:32 Duke "a pretty good demonstration"'),
  task(CMP,'155:48:46','155:53:00','console','showing water from a spoon and the water gun (props not drawn)','155:48:46 Collins "how you drink water out of a spoon"; 155:50:04 "a water gun"'),
  ...all('160:42:00','170:54:00','sleep','second sleep on the way home','"by 160 hours, 42 minutes" all three asleep; 170:54 awake "after about 10 hours of rest"'),
  task(CMP,'171:05:00','171:16:00','leb','P52 platform alignment','"Mike\'s platform realignment is completed at 171:16". The start is ours'),
  task(CMP,'177:34:00','177:37:40','console','speaking on the last television broadcast','177:34:38 McCandless "with Mike in the middle of the screen"'),
  task(LMP,'177:37:52','177:41:42','console','speaking on the last television broadcast','177:37:52 McCandless "a good picture of Buzz now"; 177:41:42 Armstrong "Good night from Apollo 11"'),
]

// A hatch task takes the hatch out if the one before it put it back.
const hatchTasks=tasks.filter(k=>k.place==='hatch').sort((a,b)=>a.from-b.from)
function hatchRemoval(k:Task){return hatchTasks.indexOf(k)%2===0}

// Burns. The belts are fastened this long before and after each.
export const margin=1800,settle=300
const burns=[GET.clearance,GET.outboundFix,GET.loi,GET.loi2,GET.tei,GET.inboundFix,GET.sm]
const quiet=(t:number)=>burns.every(at=>t<at-margin||t>at+settle)
// Columbia's cabin is a place to move about in these phases.
const roomy=new Set<State['phase']>(['outward','orbit','link','tei','inward'])
/** Belts may come off: a long coast, pressure suits off or open, no burn near. */
export function unbelted(s:State){
  const t=s.time
  if(!roomy.has(s.phase)||s.path?.pulse||!quiet(t))return false
  if(s.phase==='inward'&&t<GET.tei+margin)return false
  return ([0,1,2] as const).every(r=>taskOf(r,t)?.place==='eagle'||columbiaClothes(t,r)!=='sealed')
}
/** The task a man has at t, if any. */
export function taskOf(role:Seat,t:number){return tasks.find(k=>k.role===role&&t>=k.from&&t<k.to)}
/** Where a man should be. A task moves him whenever no burn is near (`quiet`), in a suit
 * or not; without one he leaves his belts only when they may all come off (`free`). */
export function placeOf(role:Seat,t:number,quiet:boolean,free=quiet):Place{
  const found=taskOf(role,t)?.place
  if(found==='eagle'||found==='sleep')return found
  if(found&&quiet)return found
  return free?'loose':'couch'
}
/** Tasks may move a man in a suit, but never near a burn. */
export function quietCabin(s:State){return roomy.has(s.phase)&&!s.path?.pulse&&quiet(s.time)}
/** The forward hatch out and stowed, once every hatch task begun by t has run its course. */
export function hatchOut(t:number){
  let out=false
  for(const k of hatchTasks)if(t>=k.to)out=hatchRemoval(k)
  return out
}
/** The hatch task running at t, if any, and whether it takes the hatch out. */
export function hatchWork(t:number){
  const k=hatchTasks.find(k=>t>=k.from&&t<k.to)
  return k?{task:k,removing:hatchRemoval(k)}:undefined
}
