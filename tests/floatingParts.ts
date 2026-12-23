// What belongs to what, for floating.ts. A thing that is not here must be touched, live or falling.

export const scenery=/^(terrain|basalt|breccia|scoria)\d?$/
export const worn=/^(torso|openHelmet|helmet|head\w*|carrier|goldVisor|clearVisor|collarCap|lifeSupport|rcu|rcuNeedle|arm|boot|pocket|pocketSag|pocketLip|flap|utility(Pocket|Tab|FlapCloth))$/
export const eagle=/^(descent|strut|truss|strutPair|stair|piston|shoe|feeler|upper|drogue)$/
/** Ropes, webbing and cloths: they give way and settle by themselves, but they too must hang on something. */
export const soft=/^(cable|flagStrip|mesaTape|mesaTab|mesaLoop|mesaRoll|mesaBlanket|mesaApron|swcStrap|mesaPull|seqTape|seqStripe|coreSoil)$/
/** Things a boot can meet and push, once they are out of the pocket. */
export const kickable=/^(fieldGrip|fieldStem|clevis)$/
/** Moved by something that is not drawn. */
export const driven:[RegExp,RegExp,string][]=[
  [/^(lunarHatch|lunarLatch)$/,/^(ladder|job 13|job 2 at 0\.0)/,'the man inside'],
  [/^(solarWing|seismoLink|seismoCatch|seismoAntenna)$/,/^job 7 at (2[5-9]|3[01])/,'its springs, once the catch is off'],
  [/^(mesa|mesaCase)$/,/^ladder/,'its hinge, when the ring is pulled'],
]
/** A part and what it belongs to. `fast`: goes with it exactly, though the drawing leaves a gap. `in`: lies
 * inside it. `hinge`: turns on it when it moves, or by its own weight. `rail`: slides
 * on it. Pushed and let go, it runs on, and slows down. `worked`: on a line in his glove, which
 * brings it along; it must touch that line. `led`: moved by a handle in his glove, with a sliding joint between. `squeezed`: closed by a hand on the other one. `strut`: a leg whose foot is
 * on the ground while the rest comes down. */
export type Tie='fast'|'in'|'hinge'|'rail'|'worked'|'led'|'squeezed'|'strut'
/** What is sewn, tied or clipped on touches, m: from mesh to mesh, as measured over the whole walk. */
const sewn=.01
/** The last number is how far the drawing leaves them apart at most, m. Without one their boxes are compared. */
const table:[RegExp,RegExp,Tie,number?][]=[
  [/^(fieldGrip|fieldStem|fieldRing|clevis|pocketCloth)$/,/^pocket(Sag)?$/,'in'],
  [/^(core\w+|bag\w+|sample\w+|foilSleeve|wind\w+)$/,/^rockBox$/,'in'],
  [/^(core\w+|tvTripod|tvTripodLeg)$/,/^mesa$/,'in'],
  [/^tvTripodLeg$/,/^tvTripod$/,'strut'],
  [/^goldKnife$/,/^closeupCamera$/,'fast'],
  [/^(rockLid|rockCam|mesaLoop)$/,/^rockBox$/,'hinge'],
  [/^mesaLoop$/,/^rockCam$/,'hinge'],
  [/^srcBail$/,/^rockLid$/,'hinge'],
  [/^sampleTable$/,/^mesa$/,'hinge'],
  [/^(mesaRack|swcRack)$/,/^mesa$/,'rail'],
  [/^(solarWing|seismo(Link|Catch|Ball|Antenna))$/,/^(seismic|solarWing)$/,'hinge'],
  [/^tongJaw$/,/^tongs$/,'squeezed'],
  [/^goldCatch$/,/^closeupCamera$/,'fast'],
  [/^coverPull$/,/^closeupCamera$/,'hinge'],
  [/^(seqUpper|seqLower|seqSide|seqStop|seqTraveller|scienceTube|seqHook|seqPin|seqClip)$/,/^seq(Tape|Stripe|Loop|DoorLoop)$/,'worked',sewn],
  // It slides out of the rail as the traveller goes down, and back in.
  [/^scienceTube$/,/^seqTraveller$/,'hinge'],
  [/^seqClip$/,/^seqTraveller$/,'fast',sewn],
  // The ends of a tape, and the bottom and rim of a cloth bag.
  [/^seq(Loop|DoorLoop|Hook|Clip)$/,/^seq(Tape|Stripe)$/,'hinge',sewn],
  // The pieces of one line, and what its ends are sewn to.
  [/^cable$/,/^cable$/,'fast',sewn],
  [/^seq(Tape|Stripe)$/,/^seq(Tape|Stripe|Loop|DoorLoop|Traveller)$/,'fast',sewn],
  [/^bag(Base|Rim)$/,/^sampleBag$/,'fast',sewn],
  [/^sampleBag$/,/^bag(Base|Rim)$/,'fast',sewn],
  // A line that his glove draws in slides along itself, which does not show, and brings what is on it.
  [/^(lecHook|film(Back|Snap|Lock))$/,/^cable$/,'worked',sewn],
  // The hook of the tether on the ring of his chest pack. The drawing leaves up to 3 cm.
  [/^lecHook$/,/^rcu$/,'hinge',.03],
  [/^sampleTable$/,/^mesaTape$/,'worked',sewn],
  [/^mesaTape$/,/^mesaTape$/,'fast',sewn],
  // What hangs by a hook, a ring or cloth: it swings, and drops when the hand is gone.
  [/^filmBody$/,/^lecHook$/,'hinge',sewn],
  [/^filmSnap$/,/^rockBox$/,'hinge',sewn],
  [/^filmLock$/,/^rockBox$/,'hinge',.015],
  [/^bulkHook$/,/^bulkRim$/,'hinge',sewn],
  // The stone falls into the bag, and the cloth stops it.
  [/^sample10072$/,/^sampleBag$/,'rail',sewn],
  // The handle draws out of the pallet, and then tips it.
  [/^sciencePivot$/,/^scienceLever$/,'led'],
  [/^(scienceTube|scienceLever|laserTrigger|laserCrank|sciencePivot)$/,/^(sciencePivot|reflector|seismic|scienceLever|laserPanel)$/,'hinge'],
]
/** What passes on the pull of a glove, from piece to piece. */
export const line=/^(cable|mesaTape|seq(Tape|Stripe|Loop|DoorLoop))$/
const found=new Map<string,Map<string,typeof table[number]|undefined>>()
export const tieOf=(a:string,b:string)=>entry(a,b)?.[2]
export const gapOf=(a:string,b:string)=>entry(a,b)?.[3]
function entry(a:string,b:string){
  let ties=found.get(a)
  if(!ties)found.set(a,ties=new Map())
  if(!ties.has(b))ties.set(b,table.find(([x,y])=>x.test(a)&&y.test(b)))
  return ties.get(b)
}

/** Things that still float today. Take an entry off when it is mended; add none. */
export type Known={part:number,where:RegExp,what:RegExp,kind:'moves'|'hangs',seconds:number,metres:number,why:string}
export const faults:Known[]=[
  // Found on 23 December, when lines and clips had to touch what they carry.
  {part:1,where:/^walk after 0$/,what:/^film(Body|Back|Snap|Lock)$/,kind:'moves',seconds:.6,metres:.86,why:'the camera gains speed on its line, up to 1.9 m/s, while the hand on the line goes 0.7 m/s at most'},
  {part:3,where:/^job 6 at 3\./,what:/^seqStop(#1)?$/,kind:'moves',seconds:.5,metres:.08,why:'no line touches the latches of the doors'},
  {part:3,where:/^job 6 at 4\./,what:/^seq(Upper|Lower)$/,kind:'moves',seconds:3.7,metres:1.05,why:'no line touches the folding doors as they open'},
  {part:3,where:/^job 6 at 31\./,what:/^seq(Upper|Lower)$/,kind:'moves',seconds:1.7,metres:.83,why:'no line touches the folding doors as they close'},
  {part:3,where:/^job 6 at 32\./,what:/^seqSide$/,kind:'moves',seconds:.4,metres:.3,why:'the lanyard of the narrow door runs with no hand on it'},
  {part:3,where:/^job 6 at 10\./,what:/^seqHook#1$/,kind:'moves',seconds:.6,metres:.27,why:'the tape goes along 5 to 10 cm from the nearest glove, and its hook with it'},
  {part:3,where:/^job 6 at 24\./,what:/^seq(Hook|Clip)$/,kind:'moves',seconds:1,metres:.26,why:'the tape goes along 2 to 3 cm from the glove, and the hook and the clip with it'},
  {part:4,where:/^job 13 at (25|26|54)\./,what:/^lecHook(#1)?$/,kind:'moves',seconds:.9,metres:2.7,why:'the empty hooks go down faster than they fall'},
  {part:4,where:/^job 13 at (33|61)\./,what:/^lecHook(#1)?$/,kind:'moves',seconds:.8,metres:.65,why:'the hooks leave the box with no glove on their line'},
]
