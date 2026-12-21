import {jumpLanding,touchdown} from '../src/flight/bootSoil.ts'
import {Land} from '../src/gpu/land.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,type Cut} from '../src/gpu/geometry.ts'
import {TrackIndex} from '../src/gpu/tracks.ts'
import {topic} from '../src/learn/library.ts'
import type {Hit} from '../src/gpu/picker.ts'
import {Mission} from '../src/flight/mission.ts'
import type {Print} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {bulkCount,meanDepth,firstCut,cycle} from '../src/flight/bulk.ts'
import {job,sweepCenters} from '../src/flight/fieldwork.ts'
import {advanceSoil} from '../src/flight/regolith.ts'
import {pressStart} from '../src/flight/coring.ts'

const boot=(time:number,x=0,z=0):Print=>({x,z,yaw:0,foot:1,time,impact:1,crew:0})
const tool=(time:number,x=0,z=0):Cut=>({x,z,yaw:0,progress:-1,time,meanDepth:meanDepth(2)})
const hit=(x:number,z:number):Hit=>({id:'terrain',kind:19,index:0,local:[x,0,z],position:[x,0,z],variant:0,u:.5,v:.5})
function cell(data:TrackIndex,x:number,z:number){
  const ids=[]
  let entry=data.atlas[(Math.floor(z*8)&511)*512+(Math.floor(x*8)&511)]
  while(entry){
    assert(entry>=512*512&&entry<data.size)
    ids.push(data.atlas[entry])
    const prev=data.atlas[entry+1]
    assert(prev<entry)
    entry=prev
  }
  return ids
}

test('ordered surface history keeps a tread behind later misses in the same cell',()=>{
  const data=new TrackIndex()
  const f=new Frame(new Map())
  const marks=[boot(2),boot(26,.178),boot(41,-.16),boot(50,-.143),boot(30,.136)]
  const cut=tool(18)
  f.tracks={marks,cuts:[cut],x:1,z:-1}
  cut.x=1;cut.z=-1
  assert.equal(data.rebuild(f.tracks),'all')
  assert.deepEqual(cell(data,1,-1),[67,66,68,65,0,64])
  assert.deepEqual(cell(data,65,-65),cell(data,1,-1))
  assert.equal(topic(hit(1,-1),f),'bulk-scoop')
  assert.equal(topic(hit(1.071,-1),f),'footprint')
  assert.equal(topic(hit(65,-65),f),'regolith')
  marks.push(boot(51))
  assert.equal(data.rebuild(f.tracks),'all')
  assert.equal(cell(data,1,-1)[0],69)
  assert.equal(topic(hit(1,-1),f),'footprint')
  assert.equal(data.rebuild(f.tracks),'unchanged')
  f.tracks.cuts=[{...cut,progress:-.007}]
  assert.equal(data.rebuild(f.tracks),'tools')
  assert(Math.abs(data.poses[3]+.007)<1e-7)
  assert(Math.abs(data.poses[32*4+2]-meanDepth(2))<1e-7)
})

test('only the swept portion of each blade or ring owns the soil in Learn',()=>{
  const f=new Frame(new Map())
  const ring:Cut={x:0,z:0,progress:-.42,yaw:Math.PI/2,time:2}
  f.tracks={marks:[boot(1,4,-6)],x:0,z:0,cuts:[ring]}
  assert.equal(topic(hit(-.13,0),f),'scoop')
  assert.equal(topic(hit(-.13,.061),f),'regolith')
  assert.equal(topic(hit(.09,0),f),'regolith')
  f.tracks.cuts!.push(tool(7))
  assert.equal(topic(hit(0,.178),f),'bulk-scoop')
  assert.equal(topic(hit(.068,.14),f),'regolith')
  f.tracks.cuts!.push({...tool(13),meanDepth:undefined,progress:1})
  assert.equal(topic(hit(0,0),f),'drive-core')
  assert.equal(topic(hit(.04,0),f),'bulk-scoop')
})

test('a crowded site grows both buffers and preserves overlapping tools and old tread',()=>{
  const data=new TrackIndex()
  const tracks={x:0,z:0,marks:Array.from({length:480},(_,i)=>boot(2*i,.061,.011)),
    cuts:Array.from({length:32},(_,i)=>tool(2*i+1,.12,.12))}
  data.rebuild(tracks)
  const hits=cell(data,.061,.061)
  assert.equal(hits.length,512)
  assert.equal(new Set(hits).size,512)
  assert(data.size<=data.atlas.length)
  assert.equal(hits[0],479+64)
  assert.equal(hits.at(-1),64)
  const before=[data.atlas.length,data.poses.length]
  for(let i=480;i<8192;i++){
    tracks.marks.push(boot(2*i,.061,.011))
    data.rebuild(tracks)
  }
  assert(data.atlas.length>before[0]&&data.poses.length>before[1])
  const full=cell(data,.061,.061)
  assert.equal(new Set(full).size,8192+32)
  assert.deepEqual(full.slice(-512),hits)
  data.rebuild({...tracks,marks:tracks.marks.slice(0,480)})
  assert.deepEqual(cell(data,.061,.061),hits)
  data.rebuild(structuredClone(tracks))
  assert.deepEqual(cell(data,.061,.061),full)
})

test('each tool stores contact time against EVA age and survives the save file',()=>{
  setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
  const s=Mission.start('eva','easy').s,a=s.astronaut
  a.staging=false
  const update=(work:number,t:number,age:number)=>{
    a.work=work;a.workAt=t;s.age=age;advanceSoil(s)
  }
  for(const [i,c] of sweepCenters.entries())update(job.contingency,c+4,20+i)
  for(let i=0;i<bulkCount;i++){
    update(job.bulk,firstCut+i*cycle+.41,38+20*i)
    update(job.bulk,firstCut+i*cycle+.84,38.43+20*i)
  }
  update(job.coreA,pressStart+.01,500)
  update(job.coreB,pressStart+.01,540)
  const marks=JSON.parse(JSON.stringify(a.soil?.scars))
  assert.deepEqual(Object.values(marks.ring),[20,21,22,23,24])
  assert.deepEqual(Object.values(marks.blade),Array.from({length:22},(_,i)=>38+20*i))
  assert.deepEqual(Object.values(marks.core),[500,540])
})

test('each rendered tread uses its contact sinkage, including the meshed first print and older saves',()=>{
  const data=new TrackIndex(),f=new Frame(new Map())
  const planted={...boot(1),yaw:-.728,contact:touchdown({x:0,z:0},1,undefined,.5)}
  const hop={...boot(2,.5),yaw:1.741,contact:jumpLanding(2,0,1,0,1.79)}
  const marks=[planted,hop,boot(3),{...hop,contact:{...hop.contact,sink:.043}}]
  const info=f.tracks={marks,detail:{x:0,z:0},x:0,z:0}
  data.rebuild(info)
  const start=cell(data,0,0).at(-1)!
  const expected=[planted.contact.sink,hop.contact.sink,.0072,.03]
  assert(expected[1]>expected[0])
  for(let i=0;i<marks.length;i++){
    const at=4*(start+i)+2,x=data.poses[at],z=data.poses[at+1]
    assert(Math.abs(Math.hypot(x,z)-expected[i])<1e-8)
    assert(Math.abs(Math.atan2(z,x)-marks[i].yaw)<1e-6)
  }
  const land=Object.assign(Object.create(Land.prototype) as Land,{frame:f,micro:true,x:0,z:0})
  land.follow(0,0)
  assert.deepEqual(f.params.slice(124,128),data.poses.slice(4*start,4*start+4))
})
