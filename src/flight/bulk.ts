import {EVA_LOPE} from './locomotion.ts'
import records from '../data/collection.json' with {type:'json'}
import {bite} from '../sampling/loads.ts'
import {angle,clamp,mix,smooth} from './math.ts'
import {bulkStation,boxStation,tableYaw} from './mesa.ts'
import type {State} from './state.ts'

// These weights come from collisions at the mouth of the weigh bag.
// SP-214 gives a rounded cargo mass without individual stroke yields.
export const loads=records.bulk
export const bulkMass=loads.reduce((sum,item)=>sum+item.received,0)
export const bulkCount=22
export const openAt=1.373
export const startBulk=4.631
export const cycle=19.62
export const returnAt=startBulk+cycle*bulkCount
// Keep the extension until it is completely seated. Only then move
// along the bench. Clear both lid loops before reaching for the bag.
export const openDelay=1.604,packDelay=2.17
// Let the gloves clear the latches and the view leave the lid before
// starting inspection. Preserve the original elapsed time in saved games.
export const afterSeal=2.6
export const bulkSeconds=returnAt+packDelay+12.84+afterSeal
export const firstCut=startBulk+7.138
export const firstTip=startBulk+17.41
export const finalCut=firstCut+(bulkCount-1)*cycle
export const finalTip=firstTip+(bulkCount-1)*cycle
export const sealBulk=returnAt+packDelay+9.667
export const sweepLength=.421,bladeWidth=.093,grainDensity=1650
export const tipX=-.287,tipZ=.491
export const bagClamp=[-.161,.004,-.383] as const

const sites=[
  [3.83,6.78],[3.29,7.31],[3.87,7.9],[2.73,6.15],
  [3.56,6.29],[4.42,6.93],[2.92,7.82],[3.34,6.81],
  [4.71,7.52],[4.92,7.03],[4.26,7.58],[2.37,7.31],
  [3.68,7.36],[3.01,6.59],[4.32,6.47],[2.68,6.94],
  [4.94,6.53],[4.71,6.02],[2.47,7.84],[3.34,7.95],
  [4.04,6.09],[3.18,6.04]
]
const amountBefore=[0]
for(const q of loads)amountBefore.push(amountBefore.at(-1)!+q.received)
export const loadMass=(n:number)=>loads[n].received
export const shed=(n:number)=>loads[n].disturbed-loadMass(n)
export const swath={length:1.22,bend:.131,velocity:1.06,lift:1.254,gross:1.115}
export const meanDepth=(n:number)=>(bite[n]*swath.gross)/(grainDensity*bladeWidth*sweepLength)
export const depthAt=(n:number,u:number)=>6*meanDepth(n)*u*(1-u)
// NASA counted 22 or 23 scoops emptied on nine trips from the film and the
// television (Preliminary Science Report, SP-214, p. 55). Two or three cuts
// are made side by side before he walks back. The last cut of each trip:
const tripEnds=[2,5,7,10,12,15,17,19,21]
export const tripCount=tripEnds.length
export const tripOf=(n:number)=>tripEnds.findIndex(end=>n<=end)
export const lastOfTrip=(n:number)=>tripEnds[tripOf(n)]
export const firstOfTrip=(n:number)=>{const k=tripOf(n);return k?tripEnds[k-1]+1:0}
/** Within a stroke: standing at the soil before the cut, with the scoop
 * lifted clear after it, and the start of the walk back. */
export const cutFrom=5.95,cutTo=9.8
/** A stroke's own time when several share a trip: soil from the earlier
 * cuts rides in the scoop until the last one is tipped out. */
export function strokeTime(t:number,i:number,trips:boolean){
  const n=bulkStroke(t),own=lapTime(t,i)
  if(!trips||i>=n||lastOfTrip(i)<n)return own
  return n===lastOfTrip(i)?Math.max(cutTo,lapTime(t,n)):cutTo
}
/** As weighed, for whole trips. */
export function weighedTrips(t:number){
  let kg=0
  for(let i=0;i<=bulkStroke(t);i++){
    const local=strokeTime(t,i,true),load=loads[i]
    if(local>=load.last)kg+=load.received
    else kg+=load.arrivals.reduce((m,[end,mass])=>local>=end?mass:m,0)
  }
  return kg
}
/** Where the commander stands. q: how far he has stepped to the next cut. */
export function tripCrew(t:number,q:number){
  const n=bulkStroke(t),local=lapTime(t,n)
  if(t>=returnAt||t<startBulk)return bulkCrew(t)
  const at=(i:number)=>({...scoops[i].feet,heading:scoops[i].heading})
  if(n!==lastOfTrip(n)&&local>=cutTo-.4){
    const a=at(n),b=at(n+1),u=q*q*(3-2*q)
    return {x:mix(a.x,b.x,u),z:mix(a.z,b.z,u),heading:a.heading+angle(b.heading-a.heading)*u}
  }
  return n!==firstOfTrip(n)&&local<cutTo-.4?at(n):bulkCrew(t)
}
export const stepBetween=(n:number)=>Math.hypot(scoops[n].feet.x-scoops[n+1].feet.x,scoops[n].feet.z-scoops[n+1].feet.z)
export function delivered(t:number){
  const i=bulkStroke(t)
  return i+Number(lapTime(t,i)>=loads[i].last)
}
export function weighed(t:number){
  const i=bulkStroke(t),local=lapTime(t,i),load=loads[i]
  if(local>=load.last)return amountBefore[i+1]
  let kg=amountBefore[i]
  for(const [end,mass] of load.arrivals){
    if(local<end)break
    kg=amountBefore[i]+mass
  }
  return kg
}
export const bulkStroke=(t:number)=>clamp(Math.floor((t-startBulk)/cycle),0,bulkCount-1)
export const lapTime=(t:number,n=bulkStroke(t))=>t-startBulk-n*cycle
/** Solver displacement of the lower hoop, positive down in metres.
 * The last impacts ring out during the following walk to the cut. */
export function supportDrop(n:number,elapsed:number){
  const knots=loads[n].response
  let a=0,b=knots.length-1
  if(elapsed<=knots[a][0])return knots[a][1]
  if(elapsed>=knots[b][0])return knots[b][1]
  while(a+1<b){
    const c=(a+b)>>>1
    if(knots[c][0]>elapsed)b=c
    else a=c
  }
  const [t,x]=knots[a],[u,y]=knots[b]
  return mix(x,y,(elapsed-t)/(u-t))
}
export function bagStretch(t:number){
  let i=bulkStroke(t)
  if(i&&lapTime(t,i)<loads[i].response[0][0])i--
  // The second glove takes the bottom hoop and relieves the load.
  const braced=smooth(5.916,7.078,t-returnAt-packDelay)
  return supportDrop(i,lapTime(t,i))*(1-braced)
}
export const sweepProgress=(t:number,i=bulkStroke(t))=>{
  const q=clamp((t-firstCut-.126-i*cycle)/swath.length)
  return q*q*(3-2*q+swath.velocity*(q-1))
}
export const surveys=(t:number)=>smooth(startBulk+cycle+.32,startBulk+cycle+2.88,t)*(1-smooth(finalCut-8.66,finalCut-5.42,t))
export const overview=(t:number)=>Math.max(0,Math.min(t-startBulk-cycle-.77,finalCut-8.66-t))
const smoothWalk=(q:number,distance:number,duration:number)=>{
  // Shorten the acceleration ramp on the three longest trips so the
  // plateau stays within the measured 1.04 m/s without moving a cut.
  const t=clamp(q),r=Math.min(.193,1-distance/(EVA_LOPE*duration))
  return (t<r?t*t/(2*r):t>1-r?1-r-(1-t)**2/(2*r):t-r*.5)/(1-r)
}
const into=(from:number,to:number,q:number)=>from+angle(to-from)*q
export function bulkStops(s:State,t:number){
  if(s.astronaut.trueClock){
    // The first trip and the last are the player's: one cut, one tip each.
    const last=firstOfTrip(bulkCount-1)
    return [openAt,firstCut,firstTip+lastOfTrip(0)*cycle,firstCut+last*cycle,finalTip,sealBulk].find(stop=>t<stop)??Infinity
  }
  const hard=s.level==='hard',medium=s.level==='medium'
  if(t<openAt)return openAt
  const n=bulkStroke(t)
  if(n===0||n===bulkCount-1||hard||medium&&n===10){
    if(t<firstCut+n*cycle)return firstCut+n*cycle
    if(t<firstTip+n*cycle)return firstTip+n*cycle
  }
  if(t<finalCut){
    if(medium&&t<firstCut+10*cycle)return firstCut+10*cycle
    return finalCut
  }
  return t<sealBulk?sealBulk:Infinity
}

// The nominal sites are near the solar wind collector, in sunlight.
// Keep all sample material and both soles on a common rigid cut frame.
export const scoops=sites.map(([x,z],n)=>{
  const heading=Math.atan2(x-bulkStation.x,z-bulkStation.z)
  const dx=tipX*Math.cos(heading)+tipZ*Math.sin(heading)
  const dz=-tipX*Math.sin(heading)+tipZ*Math.cos(heading)
  return {x,z,heading,n,feet:{x:x-dx,z:z-dz},mass:loadMass(n)}
})
export function awayFromTools(x:number,z:number){
  return scoops.every(site=>Math.hypot(x-site.x,z-site.z)>.716)
}
export function bulkCrew(t:number){
  if(t>=returnAt){
    const q=smooth(returnAt+3.138,returnAt+4.183,t)
    return {x:mix(bulkStation.x,boxStation.x,q),z:mix(bulkStation.z,boxStation.z,q),heading:tableYaw}
  }
  const n=bulkStroke(t)
  const local=lapTime(t,n)
  const {feet,heading}=scoops[n]
  const bearing=Math.atan2(feet.x-bulkStation.x,feet.z-bulkStation.z)
  const d=Math.hypot(feet.x-bulkStation.x,feet.z-bulkStation.z)
  const outbound=smoothWalk((local-1.177)/5.263,d,5.263)
  const home=smoothWalk((local-10.66)/5.17,d,5.17)
  const f=outbound-home
  let yaw=into(tableYaw,bearing,smooth(.1,1.712,local))
  yaw=into(yaw,heading,smooth(5.68,6.537,local))
  yaw=into(yaw,tableYaw,smooth(9.481,16.226,local))
  return {x:mix(bulkStation.x,feet.x,f),z:mix(bulkStation.z,feet.z,f),heading:yaw}
}
export function bulkGuide(s:State):[string,string]{
  const t=s.astronaut.workAt,n=bulkStroke(t),lap=lapTime(t,n)
  const cue='Scoop '+(n+1)+' / '+bulkCount
  if(s.hold){
    if(t===openAt)return ['Attach scoop','Lock the shared extension onto the large scoop.']
    if(t===sealBulk)return ['Latch the box','Press the seal home with both gloves.']
    if(lap<10)return ['Cut the soil',cue+' · Push the aluminum pan forward under the rock.']
    return ['Tip into bag',cue+' · Turn the scoop above the open weigh bag.']
  }
  return ['',t<startBulk?'Preparing the scoop and weigh bag.':t>=returnAt?
    t<returnAt+3.138?'Returning the handle for the drive tubes.':t<returnAt+packDelay+8?'Stowing the full weigh bag.':'Sealing the first sample box.':
    cue+' · '+(lap<6.7?'Heading into sunlight.':lap<9.5?'Loading rock and soil.':lap<16.4?'Carrying the scoop back to the table.':'Emptying the scoop.')]
}

