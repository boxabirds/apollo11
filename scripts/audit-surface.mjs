// Reproduce docs/audit/surface.md with node --import tsx scripts/audit-surface.mjs.
// Uses the production collision, mission, reach, equipment and flag paths.
// No renderer, live server, asset rewrite or network connection is needed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {setTerrain,ground,measured} from '../src/flight/terrain.ts'
import {initialClock,leftAt,lineAt,offAt,firstView} from '../src/flight/firstStep.ts'
import {filmFall} from '../src/world/film.ts'
import {swathBed,bladeLayer} from '../src/sampling/simulation.ts'
import {buried} from '../src/sampling/loads.ts'
import {bulkMass,scoops,bladeWidth,sweepLength,depthAt,shed,grainDensity} from '../src/flight/bulk.ts'
import {job,coreSites,strokeCount,pullAt,earlyMass,rockMass,coreMass} from '../src/flight/fieldwork.ts'
import {tubeDrive,strikeEnergy} from '../src/flight/coring.ts'
import {EVA_WALK,EVA_LOPE} from '../src/flight/locomotion.ts'
import {advanceStep,stance} from '../src/flight/steps.ts'
import {tableSpace} from '../src/flight/crewClearance.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {LunarFlag,flagStep} from '../src/cloth/flag.ts'
import {Collector} from '../src/cloth/collector.ts'
import {GeometryVideo} from '../src/cloth/geometryVideo.ts'

const assets='public/assets/'
const copy=b=>Uint8Array.from(b).buffer
setTerrain(copy(readFileSync(assets+'world/tranquility.bin')))
const hz=60,dt=1/hz
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

function terrain(){
  let low={height:Infinity}
  for(let x=-95;x<=-45;x+=.25)for(let z=-30;z<=30;z+=.25){
    const height=measured(x,z)
    if(height<low.height)low={x,z,height}
  }
  assert.equal(measured(0,0),0)
  let sum=0,count=0,peak=0
  for(let x=-30;x<=30;x+=.25)for(let z=-30;z<=30;z+=.25){
    const diff=ground(x,z)-measured(x,z)
    peak=Math.max(peak,Math.abs(diff))
    sum+=diff*diff
    count++
  }
  return {littleWestLow:low,addedRms:Math.sqrt(sum/count),addedMax:peak}
}

function dimensions(name){
  const b=gunzipSync(readFileSync(assets+'models/'+name+'.mesh'))
  assert.equal(b.readUInt32LE(0),0x314c4353)
  return [0,4,8].map(offset=>{
    let max=-Infinity,min=Infinity
    for(let i=0;i<b.readUInt32LE(4);i++){
      const x=b.readFloatLE(16+24*i+offset)
      max=Math.max(max,x)
      min=Math.min(min,x)
    }
    return max-min
  })
}

function walk(speed){
  const feet=stance({x:0,z:0,yaw:0}),steps=[]
  let double=0,air=0,slip=0
  for(let k=1;k<=20*hz;k++){
    const t=k*dt
    const fixed=feet.pads.map(p=>p.moving?null:{...p.sole})
    advanceStep(feet,{x:0,z:speed*t,yaw:0},dt,t,0,p=>{if(t>4)steps.push(p)})
    if(t<=4)continue
    const moving=feet.pads.filter(p=>p.moving).length
    if(!moving)double++
    if(moving===2)air++
    for(const [i,p] of feet.pads.entries()){
      if(fixed[i]&&!p.moving)slip=Math.max(slip,horizontal(fixed[i],p.sole))
    }
  }
  return {speed,step:(steps.at(-1).z-steps[0].z)/(steps.length-1),
    doubleSupport:double/(16*hz),airborne:air/(16*hz),slip}
}

function hop(){
  const m=Mission.start('eva','easy'),a=m.s.astronaut
  for(let k=0;k<Math.ceil(offAt*hz)+5&&a.ladder<1;k++){
    if(m.s.hold)m.act()
    m.step(dt)
  }
  assert.equal(a.ladder,1)
  // The footprint shot locks walking and jumping until the return pan.
  for(let k=0;k<7*hz&&firstView(m.s);k++)m.step(dt)
  assert(!firstView(m.s))
  let ticks=0,peak=0,side=0
  for(let k=0;k<180;k++){
    m.step(dt,{...neutral(),jump:true,x:ticks?1:0})
    if(a.h>0){
      ticks++
      peak=Math.max(peak,a.h)
      side=Math.max(side,Math.hypot(a.dx,a.dz))
    }else if(ticks)break
  }
  assert.equal(a.jumps,1)
  assert(Math.abs(peak-1.23**2/(2*MOON_G))<.0002&&Math.abs(ticks*dt-2*1.23/MOON_G)<dt)
  return {leftBootGET:initialClock(leftAt),transmissionGET:initialClock(lineAt),g:MOON_G,peak,flight:ticks*dt,side}
}

function support(m,w,h,y=0){
  let min=Infinity,max=-Infinity
  for(let i=0;i<=4;i++)for(let j=0;j<=6;j++){
    const p=pos(m,(i/2-1)*w,y,(j/3-1)*h)
    const gap=p.y-ground(p.x,p.z)
    min=Math.min(min,gap);max=Math.max(max,gap)
  }
  return [min,max]
}

function surface(){
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
  const parts=new Map()
  f.draw=(key,m)=>{
    if(!parts.has(key))parts.set(key,[])
    parts.get(key).push(m)
  }
  const one=k=>parts.get(k)[0]
  let closest=Infinity,grip=0,projection=0,closed=0,samples=0,holds=0,maxRate=0,accelError=0
  const last=new Map(),cover=[]
  for(let k=0;k<86000&&s.phase==='eva';k++){
    if(s.hold)holds++
    if(s.hold||a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(dt)
    if(s.phase!=='eva'||a.work===job.board&&!a.staging)continue
    const pilot=assistant(s)
    if(!pilot)continue
    const actor=lead(s)
    closest=Math.min(closest,horizontal(origin(actor.frame),origin(pilot.frame)))
    if(a.done!==job.fetch&&(a.work!==job.fetch||a.staging||a.workAt===0))continue
    parts.clear()
    instruments(s,f,actor,pilot)
    seismicStation(s,f,pilot)
    // Distinguish the proposed grip, the hand after contact constraints
    // and the final wrist solution. Keep the test independent of history.
    for(const {frame,pose} of [actor,pilot]){
      if(!pose.leftAxis&&!pose.rightAxis)continue
      for(const delta of [0,1.39,3.56,7.26]){
        const body=solvePose(frame,pose,s.age+delta)
        for(const {k,glove,holding,contactOffset,curl} of body.limbs){
          if(!holding||((k<0?pose.reachRight:pose.reachLeft)??1)<.9999)continue
          const goal=k<0?pose.right:pose.left
          const point=pos(glove,0,-.093,.066)
          const target=contactOffset?goal.clone().add(contactOffset):goal
          grip=Math.max(grip,target.distanceTo(point))
          projection=Math.max(projection,goal.distanceTo(target))
          if(curl>.995)closed=Math.max(closed,goal.distanceTo(point))
          samples++
        }
      }
    }
    for(const id of ['seismic','reflector','laserPanel','laserCover','seismoAntenna']){
      const here=origin(one(id))
      if(last.has(id))maxRate=Math.max(maxRate,here.distanceTo(last.get(id))*hz)
      last.set(id,here)
    }
    if(a.work===job.reflector&&a.workAt>9.666&&a.workAt<10.716){
      const y=origin(one('laserCover')).y
      if(cover.length>=2){
        const acc=(y-2*cover.at(-1)+cover.at(-2))*hz*hz
        accelError=Math.max(accelError,Math.abs(acc+MOON_G))
      }
      cover.push(y)
    }
  }
  assert.equal(s.phase,'return',s.failure)
  assert(closest>tableSpace-.001)
  assert(cover.length>59&&samples>10000)
  assert(a.seismic&&a.laser&&a.flag)
  assert(Math.abs(a.sampleMass-(earlyMass+bulkMass+rockMass+coreMass[0]+coreMass[1]))<1e-9)
  return {holds,printed:a.prints.length,walked:s.stats.walked,collected:a.sampleMass,
    closest,science:{samples,grip,projection,closed,maxRate,coverFrames:cover.length,accelError,
    seismic:support(one('seismic'),.294,.306),reflector:support(one('reflector'),.314,.304),
    wingMin:Math.min(...parts.get('solarWing').map(p=>support(p,.006,.303,-.165)[0])),
    banks:parts.get('solarWing').length,cubes:parts.get('laserCube').length,
    tilt:V(0,1,0).transformDirection(one('laserPanel')).angleTo(V(0,1,0))*180/Math.PI}}
}


function bulk(){
  // Integrate the prescribed depth numerically using equal-width
  // midpoints. Include the part of each stone above the cut and
  // subtract the fine material displaced by its buried cap.
  const bins=4096,loads=scoops.map(({mass},n)=>{
    let volume=0,peak=0
    for(let i=0;i<bins;i++){
      const d=depthAt(n,(i+.5)/bins)
      volume+=bladeWidth*sweepLength*d/bins
      peak=Math.max(peak,d)
    }
    const rock=swathBed(n)[0]
    const cap=buried(rock.r,bladeLayer(n,rock.p.x,rock.p.z))
    const net=(volume-cap)*grainDensity+rock.mass-shed(n)
    return {depth:volume/(bladeWidth*sweepLength),peak,loss:shed(n),mass,error:Math.abs(net-mass)}
  })
  const range=k=>[Math.min(...loads.map(a=>a[k])),Math.max(...loads.map(a=>a[k]))]
  const sum=k=>loads.reduce((a,b)=>a+b[k],0)
  const maxError=range('error')[1]
  assert(maxError<1e-6)
  assert(Math.abs(sum('mass')-bulkMass)<1e-9)
  const m=Mission.field('bulk','easy')
  const pacing=[['easy',60,0],['medium',24,0],['hard',30,0],['easy',15,50],['easy',30,1]].map(([level,hz,rate])=>{
    m.retry()
    m.s.level=level
    m.rate=rate
    const a=m.s.astronaut,input=neutral()
    let tick=0,start=-1,holds=0
    m.act()
    while(a.work&&tick<Math.ceil(hz*470)){
      if(start<0&&!a.staging)start=tick
      if(m.s.hold){holds++;m.act()}
      m.advance(1/hz,input)
      tick++
    }
    assert.equal(a.done,job.bulk)
    return {level,hz,rate:rate||'tracking',holds,seconds:(tick-start)/hz}
  })
  const s=Mission.field('boarding','easy').s
  const y=t=>origin(filmFall(s,t).turn).y
  const height=y(0)-y(4),duration=filmFall(s,0).duration
  const down=(y(duration-dt)-y(duration))/dt+dt*MOON_G/2
  const g=(2*y(.6)-y(.6-dt)-y(.6+dt))/(dt*dt)
  assert(Math.abs(g-MOON_G)<1e-8)
  assert(Math.abs(down**2/2-MOON_G*height)<1e-8)
  return {count:loads.length,net:sum('mass'),shed:sum('loss'),range:range('mass'),meanDepth:range('depth'),
    peakDepth:range('peak'),maxError,pacing,film:{height,duration,down,g}}
}

function textiles(){
  const flag=new LunarFlag()
  const base=flag.p.slice(),decoded=base.slice()
  const file=readFileSync(assets+'models/nylon.gv')
  const reel=new GeometryVideo(copy(gunzipSync(file)),flag.w,flag.h)
  let sum=0,peak=0
  for(let j=0;j<reel.count;j++){
    reel.sample(j*flagStep,decoded,base)
    for(let i=0;i<decoded.length;i+=3){
      const err=(decoded[i]-flag.p[i])**2+(decoded[i+1]-flag.p[i+1])**2+(decoded[i+2]-flag.p[i+2])**2
      sum+=err;peak=Math.max(peak,err)
    }
    flag.tick()
  }
  const foil=new Collector()
  let shortest=Infinity,longest=0
  for(let j=0;j<=8;j++){
    foil.unroll(j/8)
    for(let i=0;i<foil.w;i++){
      let length=0
      for(let n=1;n<foil.h;n++){
        const p=3*(n*foil.w+i),q=p-3*foil.w
        length+=Math.hypot(foil.p[p]-foil.p[q],foil.p[p+1]-foil.p[q+1],foil.p[p+2]-foil.p[q+2])
      }
      longest=Math.max(longest,length)
      shortest=Math.min(shortest,length)
    }
  }
  return {foil:[shortest,longest],flag:{count:reel.count,gzip:file.length,
    ratio:flag.p.byteLength*reel.count/file.length,max:Math.sqrt(peak),rms:Math.sqrt(sum/(reel.count*flag.n))}}
}

const blows=Array.from({length:strokeCount},(_,j)=>strikeEnergy(j))
const cores=[0,1].map(j=>{
  const {force,depth}=tubeDrive(pullAt,j)
  return {force,depth}
})
const meshes=Object.fromEntries(['boot','sample10072','coreTube','hammer','laserCube','solarWing','rockBox','rockLid','filmBack','bulkPan'].map(key=>[key,dimensions(key)]))
const result={terrain:terrain(),meshes,walk:[.42,EVA_WALK,EVA_LOPE].map(walk),hop:hop(),
  core:{separation:horizontal(...coreSites),blows,energy:blows.reduce((a,b)=>a+b,0),cores},
  route:surface(),bulk:bulk(),cloth:textiles()}
console.log(JSON.stringify(result,(_,x)=>typeof x==='number'?+x.toPrecision(8):x,2))
