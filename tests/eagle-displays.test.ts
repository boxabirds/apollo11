import {test} from 'node:test'
import assert from 'node:assert/strict'
import panel from '../models/lm-layout.json'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {lmReadings,lmView} from '../src/world/lmCabin.ts'
import type {Phase,State} from '../src/flight/state.ts'
import {turning} from '../src/flight/rendezvous.ts'
import {controlTopic} from '../src/learn/controls.ts'
import {Frame,M,V,type Mesh} from '../src/gpu/geometry.ts'
import {Matrix4,Vector3} from 'three'
import {sightLine} from './sight-line.ts'
import type {CrewMember} from '../src/world/astronaut.ts'

// Mission Report table 5-I, seconds after descent engine ignition at 102:33:05.
const alarms:[number,number][]=[[317,1202],[357,1202],[553,1201],[578,1202],[593,1202]]
const lowLevel=683 // 102:44:28, "red-line low-level sensor light"
function at(seconds:number,phase:Phase){
  const s=Mission.start('approach','easy').s
  s.time=GET.pdi+seconds;s.phase=phase
  return lmReadings(s)
}
test('Each program alarm shows its own code on the DSKY while PROG is lit',()=>{
  for(const [t,code] of alarms){
    const phase=t<507?'brake':'approach'
    const r=at(t+1,phase)
    assert(r.warning.has('PROG'),'PROG at '+t)
    // Aldrin keyed Verb 05 Noun 09 to read the code (Eyles, "Tales from the LM guidance computer").
    assert.deepEqual([r.verb,r.noun,r.alarmCode],[5,9,code],'display at '+t)
    const after=at(t+6,phase)
    assert.equal(after.alarmCode,0)
    assert.notEqual(after.verb,5)
  }
})
test('The DES QTY lamp lights at 102:44:28 and stays lit to touchdown',()=>{
  assert(!at(lowLevel-1,'final').warning.has('DES QTY'))
  for(const t of [lowLevel,lowLevel+30,750])assert(at(t,'final').warning.has('DES QTY'),'at '+t)
  assert(panel.alerts.some(([,,row])=>String(row).split('|').includes('DES QTY')),'lamp on the panel')
})

const hidden=sightLine('consoleLM'),lensFront=.002 // m, of the lens mesh (models/cabin.mjs)
const instance=24 // floats per drawn part, its matrix first
/** What a man at the window reads: the lamps lit on the face of Eagle's computer, with where each was drawn. */
function litOnComputer(s:State){
  const f=new Frame(new Map(['consoleLM','lens','dskyDigit','warningLight'].map(id=>[id,{} as Mesh])))
  const crew=[0,1].map(()=>({render(){}})) as unknown as CrewMember[]
  f.reset()
  lmView(f,s,M(3,-1,8),crew,1.7,0,0,1,false)
  const console=f.names.indexOf('consoleLM'),inverse=new Matrix4().fromArray(f.instances,console*instance).invert()
  const lit:{name:string,topic?:string}[]=[]
  for(let i=0;i<f.count;i++){
    if(f.names[i]!=='lens')continue
    const placed=new Matrix4().fromArray(f.instances,i*instance).premultiply(inverse)
    for(const [u,v] of [[0,0],[-.45,-.45],[.45,-.45],[-.45,.45],[.45,.45]])
      assert.equal(hidden(new Matrix4(),V(panel.eye[0]),V(u,v,lensFront).applyMatrix4(placed)),'','a lit lamp is behind the console')
    const p=new Vector3().setFromMatrixPosition(placed).multiplyScalar(1000)
    const {x,top,pitch,names}=panel.computer.lamps,{activity}=panel.computer
    const name=Math.hypot(p.x-activity.at[0],p.y-activity.at[1])<1?'COMP ACTY':
      names.flatMap((row,j)=>row.map((name,k)=>({name,off:Math.hypot(p.x-x[k],p.y-top+j*pitch)}))).find(v=>v.off<1)?.name
    assert(name,'a lit lens lies off every legend: '+p.toArray())
    lit.push({name,topic:controlTopic({id:'lens',index:i,local:[0,0,0],kind:0,position:[0,0,0],variant:0,u:.5,v:.5},f)})
  }
  return lit
}
function scene(seconds:number,phase:Phase){
  const s=Mission.start('approach','easy').s
  s.time=GET.pdi+seconds;s.phase=phase
  return s
}
const names=(s:State)=>litOnComputer(s).map(v=>v.name).sort()
test('The PROG lamp on the computer itself lights with every program alarm',()=>{
  for(const [t] of alarms){
    const phase=t<507?'brake':'approach'
    assert(names(scene(t+1,phase)).includes('PROG'),'PROG on the computer at '+t)
    assert(!names(scene(t-1,phase)).includes('PROG'),'no PROG before '+t)
  }
})
test('ALT and VEL light on the computer whenever the radar has no good data, and go out at lock-on',()=>{
  // Table 5-I: lock-on at 286 s, data lost at 666 to 676 s and 714 to 718 s.
  for(const [t,phase] of [[100,'brake'],[285,'brake'],[670,'final'],[716,'final']] as const)
    for(const lamp of ['ALT','VEL'])assert(names(scene(t,phase)).includes(lamp),lamp+' at '+t)
  for(const [t,phase] of [[287,'brake'],[560,'approach'],[690,'final'],[730,'landed']] as const)
    for(const lamp of ['ALT','VEL'])assert(!names(scene(t,phase)).includes(lamp),'no '+lamp+' at '+t)
})
test('GIMBAL LOCK lights when Armstrong turns too far before docking',()=>{
  const at=(t:number)=>lmReadings(scene(t-GET.pdi,'rendezvous')).computer
  assert(!at(turning.pitched-1).has('GIMBAL LOCK'))
  assert(at(turning.pitched).has('GIMBAL LOCK')&&at(turning.pitched).has('NO ATT'))
})
test('A dead battery bus darkens the computer, and its lamps lead to the article on the computer',()=>{
  const s=scene(alarms[0][0]+1,'brake')
  assert(litOnComputer(s).length>0)
  for(const v of litOnComputer(s))assert.equal(v.topic,'dsky',v.name)
  s.power.batteryBus=0
  assert.deepEqual(names(s),[])
})
test('Eagle’s computer has the lamps of Apollo 11 to 14: two blank tiles, and ALT and VEL on the right',()=>{
  // Virtual AGC, from DSKY drawing 2003994-091 and alarm indicator 1005025-001.
  assert.deepEqual(panel.computer.lamps.names,[['UPLINK ACTY','TEMP'],['NO ATT','GIMBAL LOCK'],['STBY','PROG'],
    ['KEY REL','RESTART'],['OPR ERR','TRACKER'],['','ALT'],['','VEL']])
})
