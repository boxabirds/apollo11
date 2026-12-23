// What belongs to what, for floating.ts. A thing that is not here must be touched, live or falling.

export const scenery=/^(terrain|basalt|breccia|scoria)\d?$/
export const worn=/^(torso|openHelmet|helmet|head\w*|carrier|goldVisor|clearVisor|collarCap|lifeSupport|rcu|rcuNeedle|arm|boot|pocket|pocketSag|pocketLip|flap|utility(Pocket|Tab|FlapCloth)|film\w+)$/
export const eagle=/^(descent|strut|truss|strutPair|stair|piston|shoe|feeler|upper|drogue)$/
/** Ropes, webbing and cloths: they give way and settle by themselves, but they too must hang on something. */
export const soft=/^(cable|flagStrip|mesaTape|mesaTab|mesaLoop|mesaRoll|mesaBlanket|mesaApron|swcStrap|mesaPull|lecHook|seqTape|seqStripe|coreSoil)$/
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
 * on it. Pushed and let go, it runs on, and slows down. `worked`: moved by the other one, a
 * line or a lever in his glove. `led`: moved by a handle in his glove, with a sliding joint between. `squeezed`: closed by a hand on the other one. `strut`: a leg whose foot is
 * on the ground while the rest comes down. */
export type Tie='fast'|'in'|'hinge'|'rail'|'worked'|'led'|'squeezed'|'strut'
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
  [/^(mesaRack|swcRack)$/,/^mesa$/,'rail'],
  [/^(solarWing|seismo(Link|Catch|Ball|Antenna))$/,/^(seismic|solarWing)$/,'hinge'],
  [/^tongJaw$/,/^tongs$/,'squeezed'],
  [/^goldCatch$/,/^closeupCamera$/,'fast'],
  [/^coverPull$/,/^closeupCamera$/,'hinge'],
  [/^(seqUpper|seqLower|seqSide|seqStop)$/,/^seqDoorLoop$/,'worked'],
  [/^(seqTraveller|scienceTube|seqHook|seqPin|seqClip)$/,/^seqLoop$/,'worked'],
  // It slides out of the rail as the traveller goes down, and back in.
  [/^scienceTube$/,/^seqTraveller$/,'hinge'],
  [/^seqClip$/,/^seqTraveller$/,'fast'],
  // The handle draws out of the pallet, and then tips it.
  [/^sciencePivot$/,/^scienceLever$/,'led'],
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
export const faults:Known[]=[
]
