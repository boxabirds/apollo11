import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion,Vector3} from 'three'
import {lunarSurface} from '../src/flight/rocks.ts'
import {handBones} from '../src/world/glove.ts'
import {shipped} from './drawnContact.ts'
import {Watch} from './floating.ts'
import {doorTapes,drawnOut,fairlead,sideDoor,wideDoor} from '../src/world/seq.ts'

// The check of floating things, checked itself: what a boot may push, and what may run on along a rail.
const recordSize=24,pictures=10,end=1.2
// Every joint of the fingers as in the mesh: four columns of three numbers, the last one the way.
const column=3,moves=4*column
const openHand=Float32Array.from({length:moves*handBones},(_,i)=>i%moves<column*column&&i%moves%(column+1)===0?1:0)
type Drawn=[string,Matrix4]
const at=(x:number,y:number,z:number)=>new Matrix4().makeTranslation(x,y,z)
const pebble=20 // m from Eagle, away from the stones of the site
/** On the soil, this far along. */
const on=(name:string,z:number,up=0)=>at(pebble,lunarSurface().ground(pebble,0)-shipped(name)!.box.lo[1]+up,z)
/** Two pieces of cloth, as the bags are drawn: the second one is the sample bag. */
const cloths={bulk:'',sample:' '} as const,rows=3,clothSize=.2 // points each way, and m
const clothPoints=Float32Array.from({length:3*rows*rows},(_,i)=>i%3===0?clothSize*(Math.floor(i/3)%rows/(rows-1)-.5):i%3===2?clothSize*(Math.floor(i/3/rows)/(rows-1)-.5):0)
const clothRow=20,texel=3
const fabrics=new Float32Array([...openHand,...clothPoints])
function watch(scene:(t:number)=>Drawn[],kinds=['moves']){
  const w=new Watch()
  for(let n=1;n<=end*pictures;n++){
    const things=scene(n/pictures),instances=new Float32Array(recordSize*things.length)
    things.forEach(([name,m],i)=>{
      m.toArray(instances,recordSize*i)
      if(!name.trim())instances.set([openHand.length/texel,rows,rows],recordSize*i+clothRow)
    })
    w.see({wall:n/pictures,label:'a test',names:things.map(([name])=>name.trim()),count:things.length,instances,fabrics,bodies:[]})
  }
  assert.deepEqual([...w.unknown],[])
  return w.end().filter(e=>kinds.includes(e.kind)).map(e=>e.key)
}

// The shaft stands in front of the instep, and the boot goes forward after a short rest.
const toe=.2 // m
const goes=(speed:number)=>(t:number)=>speed*Math.max(0,t-.3)
const shaft=(boot:(t:number)=>number,stem:(t:number)=>number,gap=0)=>watch(t=>[
  ['boot',on('boot',boot(t)-gap)],['fieldStem',on('fieldStem',toe+stem(t))]])
test('a boot may push the shaft it touches, with its own speed at most',()=>{
  assert.deepEqual(shaft(goes(1),goes(1)),[])
  assert.deepEqual(shaft(goes(1),goes(1),.07),['fieldStem'],'5 cm behind it')
  assert.deepEqual(shaft(goes(0),goes(.1)),['fieldStem'],'the boot stands still')
  assert.deepEqual(shaft(goes(-.1),goes(.1)),['fieldStem'],'the boot goes the other way')
  assert.deepEqual(shaft(goes(.1),goes(.2)),['fieldStem'],'faster than the boot')
})
test('what is not for the foot is not moved by a boot',()=>{
  assert.deepEqual(watch(t=>[['boot',on('boot',goes(1)(t))],['rockLid',on('rockLid',goes(.5)(t))]]),['rockLid'])
})

const holder=(z:(t:number)=>number)=>watch(t=>[['mesa',on('mesa',0)],['mesaRack',on('mesa',z(t))]])
test('a holder on its rails does not start by itself',()=>{
  assert.deepEqual(holder(()=>0),[])
  const run=(u:number)=>.4*u-.25*u*u
  assert.deepEqual(holder(t=>run(Math.max(0,t-.3))),['mesaRack'],'as if shoved, with no glove there')
  assert.deepEqual(holder(t=>.3*Math.max(0,t-.3)**2),['mesaRack'],'it gains speed')
})

// The long handle of the reflector, its joint, and the pallet on it, all going the same way. The glove holds the bar.
const above=2,stick=.6 // m, a thing in mid-air, and the bar over the joint
const corner=(name:string,fits:(x:number)=>boolean)=>{
  const {points}=shipped(name)!.surface
  for(let i=0;i<points.length;i+=3)if(fits(points[i]))return new Vector3(points[i],points[i+1],points[i+2])
  throw Error(name+' has no such corner')
}
// One corner of the glove is on the bar.
const grip=corner('scienceLever',x=>x>.05).sub(corner('gripGlove',()=>true))
const joint=[.283,.091,.122] as const // on the pallet, as in setDown.ts
const beside=(name:string,z:number,up=0)=>on(name,z).multiply(at(joint[0],joint[1]+up,joint[2]))
const pallet=(hand:(t:number)=>number|undefined,lever:(t:number)=>number,load:(t:number)=>number)=>watch(t=>{
  const glove=hand(t)
  const things:Drawn[]=[['scienceLever',beside('reflector',lever(t),stick)],['sciencePivot',beside('reflector',load(t))],['reflector',on('reflector',load(t))]]
  return glove===undefined?things:[...things,['gripGlove',beside('reflector',glove,stick).multiply(at(grip.x,grip.y,grip.z))]]
},['moves','hangs'])
test('a thing that hangs in mid-air from the first picture on is found',()=>{
  assert.deepEqual(watch(()=>[['fieldStem',at(pebble,above,0)]],['hangs']),['fieldStem'])
})
test('the reflector goes with its handle only while a glove has it, and no faster',()=>{
  assert.deepEqual(pallet(goes(1),goes(1),goes(1)),[])
  assert.deepEqual(pallet(goes(1),goes(1),goes(.7)),[],'the joint slides')
  assert.deepEqual(pallet(()=>undefined,goes(1),goes(1)).sort(),['reflector','scienceLever','sciencePivot'],'no glove')
  assert.deepEqual(pallet(()=>-1,goes(1),goes(1)).sort(),['reflector','scienceLever','sciencePivot'],'the glove is somewhere else')
  assert.deepEqual(pallet(goes(1),goes(1),goes(1.5)).sort(),['reflector','sciencePivot'],'faster than the handle')
  assert.deepEqual(pallet(goes(1),goes(1),goes(-.5)).sort(),['reflector','sciencePivot'],'the other way')
  assert.deepEqual(pallet(goes(0),goes(0),goes(.5)).sort(),['reflector','sciencePivot'],'the handle is still')
})

// The rock box ran half a metre ahead of the hand, and the check found an excuse twice: a cloth that
// lay against both the box and a boot, and the clip of the film magazine, taken for a part of the suit.
const running=goes(1.2),creeping=goes(.36)
const lying=(name:string,z:number)=>on(name,z)
test('a cloth that touches a boot does not carry off what goes faster',()=>{
  const cloth=(boot:(t:number)=>number,box:(t:number)=>number)=>watch(t=>[
    ['boot',lying('boot',boot(t))],['mesaBlanket',lying('mesaBlanket',boot(t))],['rockBox',lying('rockBox',box(t))]])
  assert.deepEqual(cloth(creeping,creeping),[],'all go together')
  assert.deepEqual(cloth(creeping,running),['rockBox'],'the box goes ahead')
  assert.deepEqual(cloth(()=>0,creeping),['rockBox'],'only the box goes')
})
test('the film magazine on the rock box does not carry the box',()=>{
  const clip=(z:number)=>on('rockBox',z).multiply(at(0,shipped('rockBox')!.box.hi[1],0))
  assert.deepEqual(watch(t=>[['rockBox',on('rockBox',running(t))],['filmSnap',clip(running(t))],['filmBack',clip(running(t))]]).sort(),
    ['filmBack','filmSnap','rockBox'])
})

// What belongs together must touch, or leave the gap that the drawing really leaves. Each pair of the table
// that has such a gap: the first stands on the highest point of the second, 5 cm over it, and 5 m away.
const lift=.05,faraway=5 // m
const touching=[['seqLoop','seqTape'],['seqDoorLoop','seqStripe'],['seqHook','seqTape'],['seqClip','seqTape'],['cable','cable'],
  ['seqTape','seqStripe'],['seqStripe','seqTape'],['seqTape','seqLoop'],['seqTape','seqTraveller'],['bagBase','sampleBag'],['bagRim','sampleBag'],
  ['sampleBag','bagRim'],['lecHook','cable'],['sampleTable','mesaTape'],['filmBody','lecHook'],['filmSnap','rockBox'],['filmLock','rockBox'],
  ['bulkHook','bulkRim'],['sample10072','sampleBag']] as const
const stretch:Record<string,number>={cable:.5,seqTape:.5,seqStripe:.5,mesaTape:.5} // m, a piece of a line
const isCloth=(name:string)=>name==='sampleBag'
const pointsOf=(name:string)=>isCloth(name)?clothPoints:shipped(name)!.surface.points
/** The highest or the lowest point of a thing as it is drawn. */
const tip=(name:string,m:Matrix4,sign:number)=>{
  const p=pointsOf(name)
  let best=new Vector3(0,-sign*Infinity,0)
  for(let i=0;i<p.length;i+=3){const v=new Vector3(p[i],p[i+1],p[i+2]).applyMatrix4(m);if(sign*v.y>sign*best.y)best=v}
  return best
}
/** A line lies along z, the way everything goes here. */
const sized=(name:string)=>stretch[name]?new Matrix4().makeRotationX(Math.PI/2).scale(new Vector3(.01,stretch[name],.01)):new Matrix4()
const laid=(name:string,z:number)=>{
  const m=sized(name)
  return at(pebble,lunarSurface().ground(pebble,0)-tip(name,m,-1).y,z).multiply(m)
}
/** A thin rod of Eagle stands in mid-air, away from the soil, and this is on its tip. */
const rod='feeler'
const rodAt=(z:number)=>at(pebble,above,z)
const onRod=(name:string,z=0)=>{
  const m=sized(name),top=tip(rod,rodAt(z),1),foot=tip(name,m,-1)
  return at(top.x-foot.x,top.y-foot.y,top.z-foot.z).multiply(m)
}
/** The bag for bulk soil must be there, or the sample bag is taken for it. */
const spare=-3 // m
const held=(name:string):Drawn[]=>[[rod,rodAt(0)],...isCloth(name)?[[rod,rodAt(spare)],[cloths.bulk,onRod(name,spare)],[cloths.sample,onRod(name)]] as Drawn[]:[[name,onRod(name)]] as Drawn[]]
const onTop=(name:string,under:string,place:Matrix4,up:number,away:number)=>{
  const m=sized(name),top=tip(under,place,1),foot=tip(name,m,-1)
  return at(top.x-foot.x,top.y-foot.y+up,top.z-foot.z+away).multiply(m)
}
for(const [thing,under] of touching)test(thing+' must touch '+under+' to hang on it',()=>{
  const other=thing as string===under?thing+'#1':thing
  const scene=(up:number,away:number)=>watch(()=>{
    const m=onTop(thing,under,onRod(under),up,away)
    return [...held(under),...isCloth(thing)?[[rod,rodAt(spare)],[cloths.bulk,onRod(thing,spare)],[cloths.sample,m]] as Drawn[]:[[thing,m]] as Drawn[]]
  },['hangs'])
  assert.deepEqual(scene(0,0),[],'it touches')
  assert.deepEqual(scene(lift,0),[other],'5 cm over it')
  assert.deepEqual(scene(0,faraway),[other],'5 m away')
})

// A glove draws at one end of a line, and what hangs on it comes along.
const drawnBy=(line:string,thing:string,{up=0,away=0,cut=0,speed=goes(.5)})=>watch(t=>{
  const z=goes(.5)(t),near=laid(line,z),far=laid(line,z+stretch[line]+cut)
  const palm=tip('gripGlove',new Matrix4(),-1),end=tip(line,near,1)
  const load=onTop(thing,line,laid(line,stretch[line]+cut),up,away)
  return [['gripGlove',at(end.x-palm.x,end.y-palm.y,end.z-palm.z)],[line,near],[line,far],[thing,at(0,0,speed(t)).multiply(load)]]
})
for(const [thing,line] of [['lecHook','cable'],['sampleTable','mesaTape']] as const)test('a line in the glove brings along only the '+thing+' that hangs on it',()=>{
  assert.deepEqual(drawnBy(line,thing,{}),[],'on the end of the line')
  assert.deepEqual(drawnBy(line,thing,{away:faraway}),[thing],'5 m away')
  assert.deepEqual(drawnBy(line,thing,{up:lift}),[thing],'5 cm over it')
  assert.deepEqual(drawnBy(line,thing,{cut:1,speed:t=>.5*Math.max(0,t-.3)**2}).filter(k=>k===thing),[thing],'speeding up on another line, a metre from the one in the glove')
  assert.deepEqual(drawnBy(line,thing,{speed:goes(1.5)}),[thing],'faster than the line')
})
test('a film magazine stands on the rock box, not in the air over it',()=>{
  for(const part of ['filmBack','filmSnap','filmLock']){
    const box=onRod('rockBox'),stand:Drawn[]=[[rod,rodAt(0)],['rockBox',box]]
    assert.deepEqual(watch(()=>[...stand,[part,onTop(part,'rockBox',box,.08,0)]],['hangs']),[part],'8 cm over it')
    assert.deepEqual(watch(t=>[...stand,[part,at(0,0,goes(.2)(t)).multiply(onTop(part,'rockBox',box,.08,0))]],['moves','hangs']),[part],'gliding along')
  }
})
test('the hook on the end of a tape that nobody holds goes down or comes to rest, and does not rise by itself',()=>{
  // The tape stands beside the rod, and goes up or down with its hook.
const end=tip(rod,rodAt(0),1),{lo,hi}=shipped('seqTape')!.box
  const tape=at(end.x,end.y,end.z).multiply(new Matrix4().makeScale(.01,stretch.seqTape,.01)).multiply(at(...[0,1,2].map(k=>-(lo[k]+hi[k])/2) as [number,number,number]))
  const hangs=(up:(t:number)=>number)=>watch(t=>[[rod,rodAt(0)],['seqTape',at(0,up(t),0).multiply(tape)],['seqHook',at(0,up(t),0).multiply(onTop('seqHook','seqTape',tape,0,0))]],['moves','hangs'])
  assert.deepEqual(hangs(t=>-goes(.06)(t)),[],'it goes down')
  assert.deepEqual(hangs(goes(.06)),['seqHook'],'it rises at one speed')
  assert.deepEqual(hangs(t=>.08*Math.max(0,t-.3)**2),['seqHook'],'it rises faster and faster')
})

// The doors of the instrument bay: a glove draws the white and the striped tape out of the seal.
const loose=2 // he draws more than the white tape needs: the striped one pays out nearly twice as fast
const tapeWidth=.01,loopAt=new Vector3(0,-.75,.45) // m, from the seal to his glove at first
const piece=(a:Vector3,b:Vector3)=>new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),b.clone().sub(a).normalize()))
  .setPosition(a).scale(new Vector3(tapeWidth,a.distanceTo(b),tapeWidth))
type Opening={open:(t:number)=>number,out?:(t:number)=>number,slip?:(t:number)=>number,tied?:boolean}
const wide=({open,out,slip=()=>0,tied=true}:Opening)=>watch(t=>{
  const bay=onRod('seqSeal'),{upper,lower}=wideDoor(bay,open(t)),ways=doorTapes(bay,1,open(t))
  const first=drawnOut(bay,1,open(0)).white,more=out?.(t)??loose*(drawnOut(bay,1,open(t)).white-first)
  const loop=new Vector3(...fairlead(1)).applyMatrix4(bay).addScaledVector(loopAt,1+more/loopAt.length())
  const hands=[1,-1].map(k=>[new Vector3(...fairlead(k)).applyMatrix4(bay),loop] as const)
  const palm=tip('gripGlove',new Matrix4(),-1),lines=tied?[ways.lift,ways.shut]:[]
  return [[rod,rodAt(0)],['seqSeal',bay],['seqUpper',at(0,slip(t),0).multiply(upper)],['seqLower',at(0,slip(t),0).multiply(lower)],
    ['gripGlove',at(...loop.clone().sub(palm).toArray())],
    ...[...hands,...lines.flatMap(way=>way.slice(1).map((p,i)=>[way[i],p] as const))].map(([a,b])=>['seqTape',piece(a,b)] as Drawn)] as Drawn[]
},['moves','hangs']).filter(k=>/^seq(Upper|Lower)/.test(k)).sort()
const both=['seqLower','seqUpper'],swing=(from:number,to:number,rate:number)=>(t:number)=>from+Math.sign(to-from)*Math.min(Math.abs(to-from),rate*Math.max(0,t-.3))
test('a door opens by the tape in his glove, and no faster than that runs',()=>{
  const opens=swing(.2,.9,.8)
  assert.deepEqual(wide({open:opens}),[],'as far as he draws')
  assert.deepEqual(wide({open:opens,out:()=>0}),both,'with the tape at rest')
  assert.deepEqual(wide({open:opens,tied:false}),both,'with no tape on it')
  assert.deepEqual(wide({open:opens,out:t=>.03*Math.max(0,t-.3)}),both,'much faster than the tape')
})
test('a door stays on its hinge',()=>{
  assert.deepEqual(wide({open:swing(.2,.9,.8),slip:t=>.3*Math.max(0,t-.3)}),both,'the hinge goes up with it')
  const leaves=(way:(t:number)=>Matrix4)=>watch(t=>{const bay=onRod('seqSeal');return [[rod,rodAt(0)],['seqSeal',bay],['seqSide',way(t).multiply(sideDoor(bay,.5))]]},['moves','hangs'])
  assert.deepEqual(leaves(t=>at(0,-goes(.1)(t),0)),['seqSide'],'it slides down its edge')
  assert.deepEqual(leaves(()=>at(0,0,0)),[])
})

// His glove lifts the traveller, and a hook hangs on a tape tied to it.
const towing=({lifts=goes(.3),hook=lifts,off=0,between=false}:{lifts?:(t:number)=>number,hook?:(t:number)=>number,off?:number,between?:boolean})=>watch(t=>{
  const up=(m:Matrix4,way:(t:number)=>number)=>at(0,way(t),0).multiply(m)
  const traveller=onRod('seqTraveller'),low=tip('seqTraveller',traveller,-1),high=tip('seqTraveller',traveller,1)
  const palm=tip('gripGlove',new Matrix4(),-1),end=low.clone().add(new Vector3(0,-off-stretch.seqTape,0))
  const tape=piece(low.clone().add(new Vector3(0,-off,0)),end),eye=tip('seqHook',new Matrix4(),1)
  // With something between: he lifts the carrier, which stands under the glove and on the traveller.
  const other=tip('seqCarrier',new Matrix4(),-1),carrier=at(high.x-other.x,high.y-other.y,high.z-other.z),top=between?tip('seqCarrier',carrier,1):high
  return [[rod,rodAt(0)],['seqTraveller',up(traveller,lifts)],...between?[['seqCarrier',up(carrier,lifts)]]:[],
    ['gripGlove',up(at(top.x-palm.x,top.y-palm.y,top.z-palm.z),lifts)],['seqTape',up(tape,lifts)],
    ['seqHook',up(at(end.x-eye.x,end.y-eye.y,end.z-eye.z),hook)]] as Drawn[]
}).filter(k=>k==='seqHook')
test('a tape on the traveller in his glove brings its hook along, and only that',()=>{
  const faster=(t:number)=>.3*Math.max(0,t-.3)+.4*Math.max(0,t-.3)**2
  assert.deepEqual(towing({}),[])
  assert.deepEqual(towing({lifts:()=>0,hook:t=>.08*Math.max(0,t-.3)**2}),['seqHook'],'the traveller stands still')
  assert.deepEqual(towing({hook:faster}),['seqHook'],'faster than the traveller')
  assert.deepEqual(towing({off:lift}),['seqHook'],'the tape 5 cm off the traveller')
  assert.deepEqual(towing({between:true}),['seqHook'],'another thing between the glove and the traveller')
})
