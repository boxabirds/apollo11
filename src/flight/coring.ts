import {clamp,smooth,mix} from './math.ts'
import {strokesAt,strokeCount,strokeTime,pullAt} from './fieldwork.ts'

// A hand push followed by taps and full hammer swings. The force law
// represents the increasing compaction in the tapered bit. The crew did
// not record instrumented hammer forces or the count of impacts. Constrain
// the response to their observed penetration, not to the recovered column.
export const pressStart=7.473
const handPress=.093
const angles=[.41,.527,.973,1.17,1.325,1.41]
const lifts=[.047,.054,.239,.392,.617,.741]
const downstroke=.322
// Allton JSC-23454, table 2. Representative short handle and light
// hammer, measured mass of each Apollo 11 2 cm tube. Kilograms.
export const coreTools={hammer:.86,extension:.59,tube:.2365} as const
export const strikeTime=(j:number)=>strokesAt+(j+.897)*strokeTime
export function strikeEnergy(j:number){
  const speed=2*(lifts[j]+.31*angles[j])/(strokeTime*downstroke)
  return .5*coreTools.hammer*speed*speed
}
export function tubeDrive(t:number,id:number){
  const start=strokesAt,cycle=clamp((t-start)/strokeTime,0,strokeCount)
  const j=Math.min(strokeCount-1,Math.floor(cycle))
  const p=cycle-j
  const descent=1-clamp((p-.575)/downstroke)**2
  const swing=smooth(.027,.575,p)*descent
  const impact=smooth(.897,.955,p)
  const energy=angles.slice(0,j).reduce((sum,_,i)=>sum+strikeEnergy(i),0)+impact*strikeEnergy(j)
  const stiffness=id===0?22:19.8
  const transfer=.39
  const resistance=31.5
  // Integral of F(x)=F0 exp(k x) equals the work of the transmitted blows.
  const extra=Math.log1p(stiffness*transfer*energy/resistance)/stiffness
  const tilt=angles[j]*swing
  const manual=smooth(pressStart,8.46,t)*handPress
  const extraction=smooth(pullAt+.38,pullAt+1.37,t)
  return {depth:manual+extra,angle:tilt,hand:lifts[j]*swing,
    force:resistance*Math.exp(stiffness*extra),lift:extraction,
    travel:mix(-(manual+extra),.238,extraction),impacts:j+Number(p>=.897)}
}
