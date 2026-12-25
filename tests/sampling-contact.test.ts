import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {bulkCount,startBulk,cycle,bulkCrew,openDelay,packDelay,returnAt} from '../src/flight/bulk.ts'
import {sealCrew} from '../src/flight/closeout.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {jawStop,tongHandles} from '../src/world/rockSample.ts'
import {closeAt,inspectAt,dropAt,job,pilotRoute,isCore} from '../src/flight/fieldwork.ts'
import {cdrStation,lmpStation,tableYaw} from '../src/flight/mesa.ts'
import {collectFoilTime} from '../src/flight/operations.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(a:number,b:number,e=1e-7)=>assert(Math.abs(a-b)<e,a+' vs '+b)
function bench(){
  const s=Mission.start('eva','easy').s,a=s.astronaut
  const f=new Frame(new Map()),draws=new Map<string,Matrix4[]>()
  f.draw=(name,m)=>{
    if(typeof name!=='string')return
    const q=draws.get(name)??[]
    q.push(m)
    draws.set(name,q)
  }
  const take=(id:string,n=0)=>draws.get(id)![n]
  const shot=(work:number,t:number,foilTime=work>job.basalt?collectFoilTime:0)=>{
    const pilot=isCore(work)?pilotRoute(work===job.coreB,t):{...lmpStation,heading:tableYaw}
    const cdr=work===job.bulk?bulkCrew(t):work===job.seal?sealCrew(t):{...cdrStation,heading:tableYaw}
    Object.assign(a,cdr,{work,done:work-1,workAt:t,staging:false,exitTime:40,ladder:1,pilotAt:42,
      partnerX:pilot.x,partnerZ:pilot.z,partnerAngle:pilot.heading,foilTime,flag:true,core:work>job.coreB,
      sample:work>=job.seal})
    s.age=f.clock=830+t
    const c=lead(s),p=assistant(s)
    draws.clear()
    const field=equipment(s,f,c,p)
    return {s,c,p,field}
  }
  return {take,shot,draws}
}

test('two distinct holders return on their guides only after unloading',()=>{
  const {take,shot}=bench()
  let prev=[0,0]
  for(let i=350;i<=1270;i++){
    const t=i/60,{field}=shot(job.station,t)
    const inv=field.station.table.clone().invert()
    for(const [j,key] of ['mesaRack','swcRack'].entries()){
      const h=origin(take(key)).applyMatrix4(inv)
      near(Math.hypot(h.x,h.y),0)
      assert(h.z>=prev[j]-1e-8&&h.z-prev[j]<.011)
      // The bag is off its holder at 8.41 s, and the collector is out of its own at 16.94 s.
      if(t<(j?16.94:8.41))near(h.z,0)
      if(t>(j?18.6:12.3))near(h.z,j?.352:.356)
      prev[j]=h.z
    }
  }
})

test('the cams unlock before each hinged lid rises and the hands ride the red loops',()=>{
  const {take,shot}=bench()
  let count=0
  for(const [key,start,last,boxIndex] of [[job.coreA,0,4.3,0],[job.bulk,returnAt+openDelay+2.72,returnAt+openDelay+4.39,1]]){
    let angle=0
    for(let t=start;t<last;t+=1/60){
      const {c}=shot(key,t)
      const lid=take('rockLid',boxIndex),base=take('rockBox',boxIndex)
      const inverse=base.clone().invert()
      const tilt=V(0,1,0).transformDirection(lid).angleTo(V(0,1,0))
      assert(tilt>=angle-1e-7&&tilt-angle<.063)
      angle=tilt
      for(const [i,k] of [-1,1].entries()){
        near(pos(lid,k*.152,.169,.139).distanceTo(pos(base,k*.152,.169,.139)),0)
        if(tilt>.002){
          const cam=take('rockCam',boxIndex*2+i)
          near(V(0,1,0).transformDirection(inverse.clone().multiply(cam)).y,Math.cos(2.34))
        }
        const u=t-returnAt-openDelay
        const cam=boxIndex?u>2.91&&u<3.224:t>.958&&t<1.611
        const lifting=boxIndex?u>3.714&&u<4.36:t>2.636&&t<4.158
        if(cam||lifting){
          const q=take('mesaLoop',boxIndex*4+i*2+(lifting?1:0))
          const aim=i?c.pose.left:c.pose.right
          assert(aim)
          near(aim.distanceTo(pos(q,0,0,-.079)),0)
          count++
        }
      }
    }
    near(angle,boxIndex?1.633:1.477,.005)
  }
  assert(count>300)
})

// Evaluate every vertex of the procedural hardware through the swept
// entry. The frame at local y=169 mm must pass between the seal lands.
const vertices=(key:string)=>{
  const raw=gunzipSync(readFileSync('public/assets/models/'+key+'.mesh'))
  return Array.from({length:raw.readUInt32LE(4)},(_,i)=>{
    const j=16+24*i
    return V(raw.readFloatLE(j),raw.readFloatLE(j+4),raw.readFloatLE(j+8))
  })
}
test('the hoops, cores and foil sleeve pass through the opening without crossing a seal',()=>{
  const {take,shot}=bench()
  for(const [id,name,first,last,index] of [
    [job.bulk,'bulkRim',returnAt+packDelay+6.61,returnAt+packDelay+8.701,0],
    [job.bulk,'bulkBase',returnAt+packDelay+6.61,returnAt+packDelay+8.701,0],
    [job.coreA,'coreTube',30.7,32.49,0],[job.coreB,'coreTube',30.7,32.49,1],
    [job.basalt,'foilSleeve',24.613,26.52,0],[job.seal,'bagBase',2.758,4.71,0],
    [job.seal,'bagRim',2.758,4.71,0]
  ] as const){
    const data=vertices(name),v=V()
    let crossed=false
    for(let t=first;t<=last;t+=1/60){
      shot(id,id===job.basalt?t-18:t,id===job.basalt?t:collectFoilTime)
      const matrix=take('rockBox',id===job.bulk?1:0).clone().invert().multiply(take(name,index))
      for(const vertex of data){
        v.copy(vertex).applyMatrix4(matrix)
        if(v.y<.171&&v.y>=.159&&Math.abs(v.x)<.243&&Math.abs(v.z)<.14){
          assert(Math.abs(v.x)<.226&&Math.abs(v.z)<.123,name+' on seal '+t+' '+v.toArray())
          crossed=true
        }
      }
    }
    assert(crossed,name+' did not pass the seal plane')
  }
})

test('two sample tubes and the protected reel settle under lunar gravity in separate channels',()=>{
  const {shot,take}=bench()
  const h=.055
  for(const [key,name,t,n] of [[job.coreA,'coreTube',32.071,0],[job.coreB,'coreTube',32.071,1],
      [job.basalt,'windReel',26.033,0],[job.bulk,'bulkRim',returnAt+packDelay+8.31,0]] as const){
    const y=[-h,0,h].map(dt=>{
      shot(key,key===job.basalt?t+dt-18:t+dt,key===job.basalt?t+dt:0)
      return origin(take(name,n)).y
    })
    near((y[0]-2*y[1]+y[2])/(h*h),-MOON_G)
  }
  shot(job.seal,5.16)
  const inverse=take('rockBox').clone().invert()
  const c=[0,1].map(i=>pos(take('coreTube',i),0,.185,0).applyMatrix4(inverse))
  const reel=origin(take('windReel')).applyMatrix4(inverse)
  assert(c[0].distanceTo(c[1])>.032)
  for(const channel of c)assert(channel.distanceTo(reel)>.055&&channel.z>.056)
  near(reel.y,.098)
  assert(origin(take('bagBase')).applyMatrix4(inverse).z<-.035)
})


test('the squeeze slide opens both wire jaws and the spring closes them against the sample',()=>{
  const {take,shot}=bench(),closed=tongHandles(0)
  near(closed.slide,.618)
  near(.006+.019*Math.cos(closed.aperture)+.1*Math.sin(closed.aperture),.003175/2)
  near(tongHandles(closeAt).slide,.632)
  near(tongHandles(inspectAt).aperture,jawStop)
  near(tongHandles(dropAt+.5).slide,.632)
  near(tongHandles(dropAt+2.4).aperture,closed.aperture)
  for(let i=0;i<17*60;i+=3){
    const t=i/60,{c}=shot(job.basalt,t),tool=take('tongs'),h=tongHandles(t)
    near(origin(take('tongSlide')).distanceTo(pos(tool,0,h.slide,0)),0)
    near(c.pose.right!.distanceTo(pos(tool,0,h.centre,0)),0)
    for(const [j,k] of [-1,1].entries()){
      const jaw=take('tongJaw',j)
      near(origin(jaw).distanceTo(pos(tool,k*.006,.105,0)),0)
      near(V(0,1,0).transformDirection(jaw).dot(V(0,1,0).transformDirection(tool)),Math.cos(h.aperture))
    }
  }
})

test('the empty jaws draw clear of the bag hoop before swinging down',()=>{
  const {take,shot}=bench(),v=V()
  const data=vertices('tongJaw')
  for(let i=0;i<=164;i++){
    shot(job.basalt,dropAt+i/60)
    const inv=take('bagRim').clone().invert()
    for(const j of [0,1]){
      const relative=inv.clone().multiply(take('tongJaw',j))
      for(const p of data){
        v.copy(p).applyMatrix4(relative)
        if(Math.abs(v.y)>.005)continue
        const x=Math.abs(v.x),z=Math.abs(v.z)
        assert(x>.115||z>.08||x<.105&&z<.07,'jaw on hoop at '+i/60)
      }
    }
  }
})

test('all 22 pours clear the two racked core tubes on approach and withdrawal',()=>{
  const {take,shot}=bench(),v=V()
  const parts=['bulkPan','extension'].map(name=>({name,points:vertices(name)}))
  for(let n=0;n<bulkCount;n++)for(let i=0;i<60;i++){
    const local=i<15?i/12:15.914+(i-15)/12
    const t=startBulk+n*cycle+local
    shot(job.bulk,t)
    for(const k of [0,1]){
      const inv=take('coreTube',k).clone().invert()
      for(const {name,points} of parts){
        const relative=inv.clone().multiply(take(name))
        for(const p of points){
          v.copy(p).applyMatrix4(relative)
          if(v.y<.022||v.y>.348)continue
          if(v.x*v.x+v.z*v.z<.017**2)assert.fail(name+' crossed core '+k+' at '+t)
        }
      }
    }
  }
})

test('folded weigh bag clears the closed blanket and the retaining lips on the shelf',()=>{
  const {take,shot}=bench()
  const rigid=['bulkHook','bulkRim','bulkBase'].map(name=>({name,skin:vertices(name)}))
  const p=V()
  const {field}=shot(job.station,.42)
  const to=field.station.table.clone().invert()
  const curtain=origin(take('mesaBar')).applyMatrix4(to)
  let guard=Infinity,limit=Infinity
  const hook=to.clone().multiply(take('bulkHook'))
  for(const q of rigid[0].skin){
    p.copy(q).applyMatrix4(hook)
    if(p.x>-.016&&p.x<.48&&p.y>curtain.y&&p.y<.825)guard=Math.min(guard,p.z-curtain.z)
  }
  assert(guard>=0&&guard<.08,'hook to closed blanket '+guard)
  for(let i=360;i<=578;i++){
    shot(job.station,i/60)
    const rack=take('mesaRack').clone().invert()
    for(const {name,skin} of rigid){
      const m=rack.clone().multiply(take(name))
      for(const q of skin){
        p.copy(q).applyMatrix4(m)
        if(p.y>.4||p.z<-.30)continue
        for(const x of [.128,.30]){
          const run=Math.max(Math.hypot(p.x-x,p.y-.347)-.004,p.z-.132,-.234-p.z)
          const stop=Math.max(Math.hypot(p.x-x,p.z+.234)-.003,.343-p.y,p.y-.363)
          limit=Math.min(limit,run,stop)
        }
      }
    }
  }
  assert(limit>=0&&limit<.004,'folded bag to rack '+limit)
})

test('the pilot draws the foil by its wire through the free aperture',()=>{
  const {shot}=bench()
  let previous=0
  for(let i=1649;i<=1759;i++){
    const {p,field:{wind}}=shot(job.station,i/60)
    assert(p?.pose.right&&p.pose.shaftRight)
    near(p.pose.right.distanceTo(pos(wind.foot,0,-.002,-.088)),0)
    near(p.pose.shaftRight.r,.00145)
    near(p.pose.shaftRight.a.distanceTo(pos(wind.foot,0,0,-.15)),0)
    near(p.pose.shaftRight.b.distanceTo(pos(wind.foot,0,0,-.022)),0)
    assert(wind.sheet>=previous)
    previous=wind.sheet
  }
  assert(previous>.998)
})

test('the pilot returns to walking over the whole hand withdrawal after packing the foil',()=>{
  const {shot}=bench()
  for(const hz of [30,60,120]){
    let last=0
    for(let i=0;i<=hz*2;i++){
      const {p}=shot(job.seal,i/hz)
      assert(p)
      const held=p.pose.reachLeft??0
      const released=p.pose.gaitRelease??(held?0:1)
      near(held+released,1)
      assert(released>=last&&released-last<1.55/hz)
      if(released>0&&released<1){
        assert(p.pose.palmLeft)
        assert(p.pose.palmLeft.y<-.98)
      }
      last=released
    }
    near(last,1)
  }
})

test('the close shot includes the T and scoop, then sees the second hoop past the blanket bar',()=>{
  const {shot,take}=bench()
  const f=new Frame(new Map()),lens=new SurveyLens()
  for(const aspect of [1668/1000,390/844]){
    const sight=(work:number,t:number)=>{
      const {s,c,field}=shot(work,t)
      const at=origin(c.frame).add(V(0,1.03,0))
      const view={eye:at.clone().add(V(4.59,1.23,2.48)),at,fov:47}
      fieldCamera(f,s,view,aspect,c,field,lens)
      return {view,field}
    }
    for(const t of [1.36,1.66,2.08,2.484,2.88]){
      const {view,field}=sight(job.bulk,t)
      assert(field.bulk)
      const sightline=view.at.clone().sub(view.eye)
      for(const p of [pos(field.bulk.tool,0,.567,0),pos(field.bulk.pan,0,.021,.02)]){
        const angle=sightline.angleTo(p.sub(view.eye))
        assert(angle<view.fov*Math.PI/360,'outside the vertical framing at '+t)
      }
    }
    for(let i=111;i<=251;i++){
      const t=i/60,{view,field}=sight(job.seal,t)
      const inv=field.station.table.clone().invert()
      const rail=origin(take('mesaBar')).applyMatrix4(inv)
      const eye=view.eye.clone().applyMatrix4(inv),at=view.at.clone().applyMatrix4(inv)
      // From beside the table, over the rail or under it: where the line of sight passes it, it is clear.
      const share=(rail.z-eye.z)/(at.z-eye.z)
      if(share>0&&share<1)assert(Math.abs(eye.y+(at.y-eye.y)*share-rail.y)>.017,'rail crosses the line of sight at '+t)
      assert(view.eye.distanceTo(view.at)>.28,'too close to the hoop at '+t)
      if(t<2.7)assert(view.at.distanceTo(origin(field.sample.rim))<.053)
    }
  }
})
