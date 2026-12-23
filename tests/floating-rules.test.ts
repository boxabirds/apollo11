import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {lunarSurface} from '../src/flight/rocks.ts'
import {handBones} from '../src/world/glove.ts'
import {shipped} from './drawnContact.ts'
import {Watch} from './floating.ts'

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
function watch(scene:(t:number)=>Drawn[],kinds=['moves']){
  const w=new Watch()
  for(let n=1;n<=end*pictures;n++){
    const things=scene(n/pictures),instances=new Float32Array(recordSize*things.length)
    things.forEach(([,m],i)=>m.toArray(instances,recordSize*i))
    w.see({wall:n/pictures,label:'a test',names:things.map(([name])=>name),count:things.length,instances,fabrics:openHand,bodies:[]})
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
