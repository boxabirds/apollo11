import {clamp,smooth,mix} from './math.ts'
import {coreColumns,coreMass,strokesAt,strokeCount,strokeTime,pullAt} from './fieldwork.ts'

// A hand push followed by taps and full hammer swings. The force law
// represents the increasing compaction in the tapered bit. The crew did
// not record instrumented hammer forces or the count of impacts. Constrain
// the response to their observed penetration, not to the recovered column.
export const pressStart=7.473
export const handPress=.093
export const handDepth=(t:number)=>smooth(pressStart,8.46,t)*handPress
// Integrate F(x)=F0 exp(k x) over the cut after the initial hand push.
// A time-link and a blow measured in the scene use the same model.
// Transfer efficiency, initial resistance and stiffness are estimates.
const transfer=.39,resistance=31.5
const stiffness=(id:number)=>id===0?22:19.8
export const hammerEnergy=(speed:number)=>.5*coreTools.hammer*speed**2
export function penetration(id:number,energy:number){
  const k=stiffness(id)
  return Math.log1p(k*transfer*energy/resistance)/k
}
export function workToDepth(id:number,extra:number){
  const k=stiffness(id)
  return resistance*Math.expm1(k*extra)/(transfer*k)
}
export const tipForce=(id:number,extra:number)=>resistance*Math.exp(stiffness(id)*extra)
const angles=[.41,.527,.973,1.17,1.325,1.41]
const lifts=[.047,.054,.239,.392,.617,.741]
const downstroke=.322
// Allton JSC-23454, table 2. Representative short handle and light
// hammer, measured mass of each Apollo 11 2 cm tube. Kilograms.
export const coreTools={hammer:.86,extension:.59,tube:.2365} as const
// Interpolate toward the recovered column and mass. A missed blow
// leaves less in the tube. Recovered length and drive depth differ.
export function coreYield(id:number,depth:number){
  const fill=clamp(depth/.206)
  return {mass:coreMass[id]*fill,length:coreColumns[id]*fill}
}
export const strikeTime=(j:number)=>strokesAt+(j+.897)*strokeTime
export function strikeEnergy(j:number){
  const speed=2*(lifts[j]+.31*angles[j])/(strokeTime*downstroke)
  return hammerEnergy(speed)
}
export function tubeDrive(t:number,id:number){
  const start=strokesAt,cycle=clamp((t-start)/strokeTime,0,strokeCount)
  const j=Math.min(strokeCount-1,Math.floor(cycle))
  const p=cycle-j
  const descent=1-clamp((p-.575)/downstroke)**2
  const swing=smooth(.027,.575,p)*descent
  const impact=smooth(.897,.955,p)
  const energy=angles.slice(0,j).reduce((sum,_,i)=>sum+strikeEnergy(i),0)+impact*strikeEnergy(j)
  const extra=penetration(id,energy)
  const tilt=angles[j]*swing
  const manual=handDepth(t)
  const extraction=smooth(pullAt+.38,pullAt+1.37,t)
  return {depth:manual+extra,angle:tilt,hand:lifts[j]*swing,
    force:tipForce(id,extra),lift:extraction,
    travel:mix(-(manual+extra),.238,extraction),impacts:j+Number(p>=.897)}
}
