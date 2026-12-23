import {bagTime} from '../src/flight/windTimes.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Matrix4} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {migrateStation} from '../src/flight/eva.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {Mission} from '../src/flight/mission.ts'
import {job,nextStop,tasks} from '../src/flight/fieldwork.ts'
import {collectorPlanted,collectorReleased,stationDelay} from '../src/flight/mesa.ts'
import {fieldClock,kickAt} from '../src/flight/operations.ts'
import {Collector,collectorSlot} from '../src/cloth/collector.ts'
import {collectorLocks} from '../src/world/solarWind.ts'
import {origin,pos,station,tableTape} from '../src/world/fieldKit.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(a:number,b:number,e=1e-7)=>assert(Math.abs(a-b)<e,[a,b].join(' vs '))
const deg=Math.PI/180

test('old station saves keep the paused action and the collector deployment clock',()=>{
  for(const [t,time] of [[4.21,109*3600+43*60+16],[8.18,109*3600+58*60+32],[19.96,110*3600+216]]){
    const s=Mission.start('eva','easy').s,a=s.astronaut
    Object.assign(a,{work:job.station,done:job.contingency,workAt:t,stationVersion:0})
    migrateStation(s)
    near(fieldClock(s),time)
    const migrated=a.workAt
    migrateStation(s)
    near(a.workAt,migrated)
    if(t===8.18)near(nextStop(s),31.378+stationDelay)
    if(t===19.96)near(migrated,collectorReleased)
  }
  assert(tasks[job.station-1].seconds>31.378+stationDelay)
})

test('the mission clock reaches the deployment report at insertion and preserves old station saves',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut
  Object.assign(a,{work:job.station,done:job.contingency,workAt:collectorPlanted})
  near(fieldClock(s),110*3600+200)
  a.workAt=collectorReleased
  near(fieldClock(s),110*3600+216)
  const earlier=19.96+stationDelay
  for(let t=8.18;t<kickAt;t+=.017){
    const p=t<earlier?(t-8.18)/(earlier-8.18):(t-earlier)/(kickAt-earlier)
    const expected=(t<earlier?109*3600+58*60+32:110*3600+216)+(t<earlier?304:64)*p*p*(3-2*p)
    a.stationVersion=1
    a.workAt=t
    migrateStation(s)
    near(fieldClock(s),expected)
  }
})

// Use material vertices from the same Sculta batch that WebGPU draws.
const vertices=(id:string)=>{
  const bytes=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
  return Array.from({length:bytes.readUInt32LE(4)},(_,i)=>{
    const j=16+i*24
    return V(bytes.readFloatLE(j),bytes.readFloatLE(j+4),bytes.readFloatLE(j+8))
  })
}

test('the packed SWC spool, foil and lower strip fit through the actual hollow telescoping sections',()=>{
  const min=(name:string)=>Math.min(...vertices(name).map(p=>Math.hypot(p.x,p.z)))
  const aperture=Math.min(min('windSection')*.88,min('windHead'))
  const reel=Math.max(...vertices('windReel').map(p=>Math.hypot(p.x,p.y)))
  const bar=Math.max(...vertices('windFoot').map(p=>Math.hypot(p.x-.014,p.y)))
  const roll=Math.sqrt(.013**2+1.4*15e-6/Math.PI)
  assert(aperture>Math.max(reel,roll,bar),JSON.stringify({aperture,reel,bar,roll}))
  const wall=Math.min(...vertices('windPole').filter(p=>p.y>.09&&p.y<.4).map(p=>Math.hypot(p.x,p.z)))
  assert(wall>.01928,'first stage has no radial clearance')
  for(let n=0;n<3;n++)assert(min('windSection')*(1-.04*n)>.01928*(1-.04*(n+1)))
})

test('the reinforced foot of the deployed foil has independent glove and hook cutouts',()=>{
  const film=new Collector()
  film.unroll(1)
  const through=(z:number,y:number)=>collectorSlot(
    Math.floor((z+.15)/.30*(film.w-1)),film.h-2-Math.floor(y/1.4*(film.h-1)))
  for(const depth of [.004,.026,.052]){
    assert(through(-.083,depth))
    assert(through(0,depth))
    assert(!through(-.148,depth)&&!through(-.021,depth)&&!through(.031,depth))
  }
  for(let y=.068;y<1.30;y+=.007)assert(!through(-.083,y)&&!through(0,y))
})

test('the weigh bag, table, two keeper straps, four staff stops and shade follow the active gloves in sequence',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),draws=new Map<string,Matrix4[]>()
  f.draw=(name,frame)=>{
    const id=String(name),list=draws.get(id)??[]
    list.push(frame)
    draws.set(id,list)
  }
  const image=(name:string,n=0)=>draws.get(name)![n]
  const prior:(ReturnType<typeof solvePose>|undefined)[]=[]
  const maxTurn=new Map<string,number>(),priorFrames=new Map<string,Matrix4>()
  let hold=false,actions=0,open=false
  for(let i=0;i<24000&&s.phase==='eva';i++){
    if(s.hold){
      if(a.work===job.station){near(a.workAt,8.18);hold=true}
      m.act()
    }else if(i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.station||a.staging)continue
    const t=a.workAt
    draws.clear()
    const c=lead(s),p=assistant(s)
    f.clock=s.age
    const {wind,station:kit,bulk}=equipment(s,f,c,p)
    const bench=station(s),inv=bench.clone().invert()
    const local=(q:Matrix4)=>origin(q).applyMatrix4(inv)
    for(const [id,q] of [['rockBox',2],['rockLid',2],['windPole',1],['swcStrap',2],['windSection',4],
        ['windReel',1],['windFoot',1],['mesaBar',1],['mesaTab',2],['mesaLoop',8]] as const){
      assert.equal(draws.get(id)?.length,q,id+' at '+t)
    }
    for(const id of ['windPole','windReel','windFoot','mesaTab','sampleTable','rockLid']){
      const q=id==='windPole'?wind.pole:image(id)
      const old=priorFrames.get(id)
      if(old)maxTurn.set(id,Math.max(maxTurn.get(id)??0,origin(old).distanceTo(origin(q))*60))
      priorFrames.set(id,q)
    }
    // Rigid support rails carry the unladen cases at all bench angles.
    near(local(kit.box).y,.049)
    near(local(kit.bulkBox).y,.049)
    near(origin(kit.box).distanceTo(origin(kit.bulkBox)),.499)
    near(origin(kit.bulkBox).distanceTo(origin(image('rockLid',1))),0)
    const panel=image('sampleTable')
    const angle=Math.acos(Math.min(1,V(0,1,0).transformDirection(panel).y))
    if(t<9.373)near(angle,Math.PI/2)
    if(t>11.03)near(angle,0)
    if(t>8.57&&t<11.63){
      for(const [i,x] of [-.651,-.366].entries()){
        const tape=tableTape(bench,panel,x,t)
        near(tape.grip.distanceTo(tape.eye)+tape.eye.distanceTo(tape.edge),.695)
        if(t>8.59)near((i?p!.pose.left!:p!.pose.right!).distanceTo(pos(image('mesaTab',i),0,.011,0)),0)
      }
    }
    // Neither case is opened at this point. The table takes the bag
    // from the pilot’s glove, then the bottom hoop drops under 1/6 g.
    near(V(0,1,0).transformDirection(kit.lid).y,1)
    assert(bulk)
    // ALSJ 110:01:26. The commander is still making the panorama.
    const b=bagTime(a,t)
    // The bag is off it before his glove pushes it in.
    if(b<8.41)near(local(image('mesaRack')).z,0)
    if(b>12.3)near(local(image('mesaRack')).z,.356)
    if(b>6.8&&b<11.48)near(p!.pose.right!.distanceTo(pos(image('bulkHook'),0,0,-.091)),0)
    if(b>11.48)near(origin(bulk.rim).distanceTo(origin(image('bulkClamp'))),0)
    const fall=.5*MOON_G*Math.max(0,b-11.479)**2
    near(origin(bulk.rim).distanceTo(origin(bulk.base)),Math.min(.42,.107+fall))
    for(const [i,start] of [12.984,14.577].entries()){
      if(t>start&&t<start+.47)near(p!.pose.left!.distanceTo(pos(image('swcStrap',i),.226,0,-.031)),0)
    }
    if(t<16.49){
      near(local(wind.pole).x,-.434)
      near(local(wind.pole).y,.350)
      near(local(wind.pole).z,-.154)
    }
    if(t<16.93)near(local(wind.pole).z,-.154)
    if(t>=16.94&&t<=17.62)assert(local(wind.pole).y>.431)
    if(t<19){
      // Sweep the staff between its tip and the far end of the package
      // against both shut case and tool rack, in local metres.
      for(let j=0;j<=32;j++){
        const v=pos(wind.pole,0,.4*j/32,0).applyMatrix4(inv)
        assert(Math.abs(v.x+.267)>.266||Math.abs(v.z+.081)>.161||v.y>.268,'collector inside case at '+t)
        if(v.y<.476)assert(Math.hypot(v.x+.79,v.z+.206)>.047,'collector crosses handle at '+t)
      }
    }
    const locks=collectorLocks(t)
    const length=origin(wind.head).distanceTo(origin(wind.pole))
    near(length,.4+.305*locks.extension)
    if(t<25){
      const reel=origin(wind.reel).applyMatrix4(wind.pole.clone().invert())
      near(reel.y,length-.171)
      near(Math.hypot(reel.x,reel.z),0)
    }
    assert(locks.strokes.filter(q=>q>0&&q<1).length<=1)
    if(t>26.99){
      near(Math.abs(V(0,0,1).transformDirection(wind.reel).angleTo(V(0,1,0).transformDirection(wind.pole))),90*deg)
    }
    if(t<27.47)near(wind.sheet,0)
    if(t>29.338)near(wind.sheet,1)
    if(t<30.06){
      const q=origin(wind.pole)
      assert(q.y>=ground(q.x,q.z),'premature soil penetration at '+t)
    }
    for(const [j,actor] of [c,p].entries()){
      if(!actor||j&&t<7.8||!j&&t>14.2)continue
      const rig=solvePose(actor.frame,actor.pose,s.age,prior[j],1/60)
      prior[j]=rig
      for(const [k,arm] of rig.limbs.entries()){
        // The commander's right hand is off the mast to lower his visor (visor.test.ts).
        if(k?actor.pose.gestureLeft:actor.pose.gestureRight)continue
        const goal=k?actor.pose.left:actor.pose.right
        const weight=k?actor.pose.reachLeft:actor.pose.reachRight
        if(!goal||!weight||weight<.9999)continue
        const d=pos(arm.glove,0,-.093,.066).distanceTo(goal)
        assert(d<.002,'grip residual '+d+' at '+[t,j,k])
        actions++
      }
    }
    if(t>30.7){
      const q=origin(wind.reel),r=origin(wind.foot)
      near(q.y-ground(q.x+.043,q.z),1.512,.002)
      near(q.y-r.y,1.30)
      open=true
      break
    }
  }
  assert(hold&&open&&actions>1700)
  for(const [name,v] of maxTurn)assert(v<4.86,name+' translation '+v+' m/s')
})

