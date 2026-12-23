// What belongs to what, for floating.ts. A thing that is not here must be touched, live or falling.

export const scenery=/^(terrain|basalt|breccia|scoria)\d?$/
export const worn=/^(torso|openHelmet|helmet|head\w*|carrier|goldVisor|clearVisor|collarCap|lifeSupport|rcu|rcuNeedle|arm|boot|pocket|pocketSag|pocketLip|flap|utility(Pocket|Tab|FlapCloth)|film\w+)$/
export const eagle=/^(descent|strut|truss|strutPair|stair|piston|shoe|feeler|upper|drogue)$/
/** Ropes, webbing and cloths: they give way and settle by themselves, but they too must hang on something. */
export const soft=/^(cable|flagStrip|mesaTape|mesaTab|mesaLoop|mesaRoll|mesaBlanket|mesaApron|swcStrap|mesaPull|lecHook|seqTape|seqStripe|coreSoil)$/
/** Moved by something that is not drawn. */
export const driven:[RegExp,RegExp,string][]=[
  [/^(lunarHatch|lunarLatch)$/,/^(ladder|job 13|job 2 at 0\.0)/,'the man inside'],
  [/^(solarWing|seismoLink|seismoCatch|seismoAntenna)$/,/^job 7 at (2[5-9]|3[01])/,'its springs, once the catch is off'],
  [/^(mesa|mesaCase)$/,/^ladder/,'its hinge, when the ring is pulled'],
]
/** A part and what it belongs to. `fast`: goes with it exactly, though the drawing leaves a gap. `in`: lies
 * inside it. `hinge`: turns on it when it moves, or by its own weight. `worked`: moved by the other one, a
 * line or a lever in his glove. `squeezed`: closed by a hand on the other one. `strut`: a leg whose foot is
 * on the ground while the rest comes down. */
export type Tie='fast'|'in'|'hinge'|'worked'|'squeezed'|'strut'
const table:[RegExp,RegExp,Tie][]=[
  [/^(fieldGrip|fieldStem|fieldRing|clevis|pocketCloth)$/,/^pocket(Sag)?$/,'in'],
  [/^(core\w+|bag\w+|sample\w+|foilSleeve|wind\w+)$/,/^rockBox$/,'in'],
  [/^(core\w+|tvTripod|tvTripodLeg)$/,/^mesa$/,'in'],
  [/^tvTripodLeg$/,/^tvTripod$/,'strut'],
  [/^goldKnife$/,/^closeupCamera$/,'fast'],
  [/^(rockLid|rockCam|mesaLoop)$/,/^rockBox$/,'hinge'],
  [/^mesaLoop$/,/^rockCam$/,'hinge'],
  [/^srcBail$/,/^rockLid$/,'hinge'],
  [/^sampleTable$/,/^mesa$/,'hinge'],
  [/^(solarWing|seismo(Link|Catch|Ball|Antenna))$/,/^(seismic|solarWing)$/,'hinge'],
  [/^tongJaw$/,/^tongs$/,'squeezed'],
  [/^goldCatch$/,/^closeupCamera$/,'fast'],
  [/^coverPull$/,/^closeupCamera$/,'hinge'],
  [/^(seqUpper|seqLower)$/,/^seqDoorLoop$/,'worked'],
  [/^seqStop$/,/^seqLower$/,'fast'],
  [/^(seqTraveller|scienceTube|seqHook|seqPin|seqClip)$/,/^seqLoop$/,'worked'],
  [/^seqClip$/,/^seqTraveller$/,'fast'],
  [/^(scienceTube|scienceLever|laserTrigger|laserCrank|sciencePivot)$/,/^(sciencePivot|reflector|seismic|scienceLever|laserPanel)$/,'hinge'],
]
const found=new Map<string,Map<string,Tie|undefined>>()
export function tieOf(a:string,b:string){
  let ties=found.get(a)
  if(!ties)found.set(a,ties=new Map())
  if(!ties.has(b))ties.set(b,table.find(([x,y])=>x.test(a)&&y.test(b))?.[2])
  return ties.get(b)
}

/** Things that still float today. Take an entry off when it is mended; add none. */
export type Known={part:number,where:RegExp,what:RegExp,kind:'moves'|'hangs',seconds:number,metres:number,why:string}
const sampler=/^(field\w+|clevis)(#\d)?$/
const camera=/^(closeupCamera|stereoTrigger|gold\w+|coverPull)(#1)?$/
const flagKit=/^flag\w+(#\d)?$/
const boxes=/^(rockBox|rockLid|rockCam|srcBail|bulkRim|bulkHook|bulkBase)(#\d)?$/
/** The flag stays there till late in job 2. Now and then the conveyor's strap swings against it. */
const untilTaken=400 // s
export const faults:Known[]=[
  {part:1,where:/^ladder 0\.2/,what:/^jettBag$/,kind:'hangs',seconds:.2,metres:.11,why:'the jettison bag bounces with nothing under it'},
  {part:1,where:/^ladder 0\.2/,what:/^jettBag$/,kind:'moves',seconds:.4,metres:.15,why:'and slides to a halt'},
  {part:1,where:/^(ladder|walk after [01]|job [12]) /,what:flagKit,kind:'hangs',seconds:untilTaken,metres:0,why:'the flag is stowed 10 cm beside the ladder, with no bracket'},
  {part:1,where:/^job 2 at 4[5-8]/,what:/^flagStrip$/,kind:'hangs',seconds:2.1,metres:.11,why:'the strip of its liner, 5 cm off the bundle'},
  {part:1,where:/^walk after 0/,what:/^cable#\d+$/,kind:'hangs',seconds:1.3,metres:2.07,why:'the end of the conveyor strap, before it is on the cabin'},
  {part:1,where:/^job 2 at 4/,what:/^tvTripodLeg/,kind:'moves',seconds:.6,metres:.4,why:'the legs of the TV tripod open by themselves'},
  {part:1,where:/^job 2 at 12/,what:/^mesaRack$/,kind:'moves',seconds:.9,metres:.36,why:'the rack in the MESA slides out by itself'},
  {part:1,where:/^job 2 at 19/,what:/^swcRack$/,kind:'moves',seconds:1,metres:.25,why:'the saddle of the wind collector opens by itself'},
  {part:1,where:/^job 2 at 38/,what:sampler,kind:'moves',seconds:1.1,metres:.91,why:'the planted sampler jumps before a boot knocks it over'},
  {part:2,where:/^job 4 at 43/,what:/^bulkPan$/,kind:'moves',seconds:.5,metres:.23,why:'the scoop slips 3 cm on its handle'},
  {part:3,where:/^job 6 at 3/,what:/^seqStop/,kind:'moves',seconds:.5,metres:.08,why:'the stops of the door turn by themselves'},
  {part:3,where:/^job 6/,what:/^seqStop/,kind:'hangs',seconds:31.4,metres:0,why:'the stops stay in the air when the door is open'},
  {part:3,where:/^job 6 at (3|32)\./,what:/^seqSide$/,kind:'moves',seconds:1.2,metres:.47,why:'the narrow side door opens and shuts by itself'},
  {part:3,where:/^job 6 at (1[0-2]|2[3-5])/,what:/^(scienceTube|seqTraveller|seqPin|seqLoop|seqHook|seqClip)/,kind:'moves',seconds:1.9,metres:.34,why:'the packages run out on their rails faster than the tape pulls them'},
  {part:3,where:/^job 6 at 24/,what:/^(seqHook|seqLoop|seqTape)/,kind:'hangs',seconds:.5,metres:.15,why:'the tape stays behind, off the package'},
  {part:3,where:/^job 7 at (2|34)/,what:camera,kind:'hangs',seconds:113.6,metres:0,why:'the close-up camera waits in the air while he works with both hands'},
  {part:3,where:/^job 7 at 1[67]/,what:/^(seqCarrier|reflector|laser\w+|science\w+)/,kind:'moves',seconds:.3,metres:.27,why:'the reflector comes down faster than it falls'},
  {part:4,where:/^walk after 10/,what:/^(wind\w+|swcPivot)/,kind:'moves',seconds:1.5,metres:1.01,why:'the pole of the wind collector slides on with no hand on it'},
  {part:4,where:/^job 13/,what:/^lecHook/,kind:'hangs',seconds:20.2,metres:.03,why:'the hooks of the conveyor, away from their strap'},
  {part:4,where:/^job 13/,what:flagKit,kind:'hangs',seconds:29.1,metres:0,why:'the bracket of the flag, 2 to 10 cm from the hand or the suit'},
  {part:4,where:/^job 13 at 31/,what:boxes,kind:'moves',seconds:.3,metres:.41,why:'the rock box starts up before the strap pulls'},
]
