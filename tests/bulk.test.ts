import {pullAside} from '../src/flight/cableSnags.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {gunzipSync} from 'node:zlib'
import {installSamples} from '../src/sampling/trace.ts'
import {swathBed,bladeLayer} from '../src/sampling/simulation.ts'
import {buried} from '../src/sampling/loads.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {fieldClock} from '../src/flight/operations.ts'
import {job,earlyMass,fieldGuide,coreMass,rockMass,nextStop} from '../src/flight/fieldwork.ts'
import {bladeWidth,sweepLength,loads,meanDepth,grainDensity,shed,depthAt,bulkCount,bulkMass,scoops,openAt,firstCut,firstTip,cycle,sealBulk,bulkSeconds,bulkCrew,delivered,weighed,returnAt,afterSeal} from '../src/flight/bulk.ts'
import {boardTime,pilotInside,secondLift,lockFilm,recoverFilm} from '../src/flight/closeout.ts'
import {carriedSamples,migrateBulk} from '../src/flight/eva.ts'
import {SampleBag,depth} from '../src/cloth/sampleBag.ts'
import {lead,equipment,assistant} from '../src/world/moonwalk.ts'
import {pos,origin} from '../src/world/fieldKit.ts'

installSamples(Uint8Array.from(gunzipSync(readFileSync('public/assets/world/samples.bin'))).buffer)
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,y:number,e=1e-7)=>assert(Math.abs(x-y)<e,[x,y,e].join(' '))
const documented=earlyMass+rockMass+coreMass[0]+coreMass[1]

test('22 separate bulk loads, exact action gates and mission times under manual and assisted timing',()=>{
  const m=Mission.field('bulk','easy'),input=neutral()
  assert.equal(scoops.length,22)
  near(scoops.reduce((kg,q)=>kg+q.mass,0),bulkMass)
  assert.equal(bulkMass.toFixed(1),'14.6')
  near(weighed(bulkSeconds),bulkMass)
  for(const [level,hz,rate,lo,hi] of [
    // Real-time runs include the 2.6 s release after the seal (bulk.ts afterSeal).
    ['easy',60,0,75,90],['medium',24,0,95,115],['hard',30,0,448+afterSeal,453+afterSeal],
    ['easy',15,50,9,10],['easy',30,1,448+afterSeal,452+afterSeal]
  ] as const){
    m.retry()
    m.rate=rate
    const s=m.s,a=s.astronaut
    assert.equal(a.done,job.flag)
    s.level=level
    m.act()
    const expected=[openAt]
    for(let i=0;i<bulkCount;i++){
      if(level==='hard'||!i||i===bulkCount-1||level==='medium'&&i===10)
        expected.push(firstCut+i*cycle,firstTip+i*cycle)
    }
    expected.push(sealBulk)
    let ticks=0,start=-1,last=0,interrupted=0
    // Time the same 22 strokes, without counting the new preparation,
    // gait trial, call and cable clearance before the first scoop.
    while(a.work&&ticks<hz*660&&!s.failure){
      if(!a.staging&&a.mobility?.stage==='collect'&&start<0)start=ticks
      if(s.hold){
        near(a.workAt,expected.shift()!)
        assert(fieldGuide(s)[0])
        const time=s.time
        m.advance(.11,input)
        near(time,s.time)
        // The camera is on the table by the call. The blade remains
        // racked until after the crew return to the work area.
        if(a.workAt===openAt)assert(time>=397111&&time<397360,'opened at '+time)
        if(a.workAt===firstCut)near(time,397412)
        if(a.workAt===sealBulk)near(time,398156)
        m.act()
      }
      if(a.wire&&a.wire.scoop>0&&a.wire.scoop<pullAside)interrupted++
      m.advance(1/hz,input)
      const t=a.work?a.workAt:bulkSeconds
      near(a.bulkMass,weighed(t))
      near(a.sampleMass,earlyMass+weighed(t))
      assert(delivered(t)>=last&&delivered(t)<=last+1)
      last=delivered(t)
      ++ticks
    }
    assert.equal(s.failure,'')
    assert.equal(a.done,job.bulk)
    assert.equal(expected.length,0)
    assert.equal(last,22)
    assert(interrupted>0)
    const elapsed=(ticks-start-interrupted)/hz
    assert(elapsed>lo&&elapsed<hi,'bulk elapsed '+[level,rate,elapsed])
    near(fieldClock(s),398167)
  }
})

test('the scoop and every loaded rock move continuously and the soil cut, grains and weigh bag survive stowage',()=>{
  const m=Mission.field('bulk','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),bag=new SampleBag()
  const parts=new Map<string,number>()
  f.draw=id=>{const k=String(id);parts.set(k,(parts.get(k)??0)+1)}
  Object.assign(a,{work:job.bulk,staging:false,feet:null,partnerFeet:null})
  const frame=(t:number)=>{
    s.age=300+t
    Object.assign(a,bulkCrew(t),{workAt:t,bulkMass:weighed(t)})
    parts.clear()
    f.tracks={x:s.descent.x,z:s.descent.z,marks:a.prints}
    const actor=lead(s),pilot=assistant(s)
    const bulk=equipment(s,f,actor,pilot,undefined,undefined,bag).bulk!
    assert.equal(parts.get('extension'),1)
    assert.equal(parts.get('rockBox'),2)
    assert.equal(parts.get('rockLid'),2)
    assert.equal(parts.get('rockCam'),4)
    assert.equal(parts.get('bulkPan'),1)
    assert.equal(parts.get('bulkRim'),1)
    assert(bag.p.every(Number.isFinite))
    return bulk
  }
  let pan=0,rock=0,loss=0
  for(const site of scoops){
    // Independent midpoint quadrature of blade swept volume. The cut
    // includes ejected grains, which do not contribute to sample mass.
    let removed=0
    const segments=4096
    for(let j=0;j<segments;j++)removed+=depthAt(site.n,(j+.5)/segments)/segments
    near(removed,meanDepth(site.n))
    const stone=swathBed(site.n)[0],d=bladeLayer(site.n,stone.p.x,stone.p.z)
    const hard=stone.mass-buried(stone.r,d)*grainDensity
    near(removed*bladeWidth*sweepLength*grainDensity+hard,site.mass+shed(site.n),1e-6)
    loss+=shed(site.n)
    for(const t of [firstCut,firstTip]){
      const at=site.n*cycle+t
      let previous=frame(at-.02)
      for(let j=0;j<=85;j++){
        const q=frame(at+j/60)
        if(t===firstCut&&j>9&&j<40){
          near(origin(q.tool).distanceTo(pos(q.pan,0,.357,-.019)),0)
          const front=pos(q.pan,0,0,.076)
          near(ground(front.x,front.z)-front.y,depthAt(site.n,q.sweep),.00001)
        }
        pan=Math.max(pan,origin(previous.pan).distanceTo(origin(q.pan))*60)
        rock=Math.max(rock,origin(previous.rock).distanceTo(origin(q.rock))*60)
        previous=q
      }
    }
  }
  assert(loss>0&&loss/(loss+bulkMass)<.35)
  assert(pan<3.3&&rock<4.6,'sample speed '+[pan,rock])
  const final=frame(returnAt+11.8)
  assert.equal(f.tracks?.cuts?.length,bulkCount+5)
  assert(f.tracks!.cuts!.every(c=>c.progress===-1))
  near(final.height,loads.at(-1)!.height)
  assert(final.height<depth&&final.height>.25)
  near(origin(final.rim).distanceTo(origin(final.base)),depth,1e-5)
  const inv=final.box.clone().invert()
  for(let i=0;i<bag.p.length;i+=3){
    const p=V().fromArray(bag.p,i).applyMatrix4(final.rim).applyMatrix4(inv)
    assert(Math.abs(p.x)<.231&&p.y>.0105&&p.y<.185&&Math.abs(p.z)<.121,p.toArray().join())
  }
})

test('pre-survey saves keep the documented mass, current task and one transfer without any new holds',()=>{
  const m=Mission.field('boarding','easy'),s=m.s,a=s.astronaut
  assert.equal(a.done,job.seal)
  near(a.sampleMass,documented+bulkMass)
  const checkpoint=JSON.stringify(s)
  for(const [done,work] of [[3,0],[3,4],[5,6],[8,9],[9,10],[10,11],[11,0]]){
    const copy=JSON.parse(checkpoint)
    Object.assign(copy.astronaut,{done,work,sampleMass:documented,workAt:4})
    migrateBulk(copy)
    const v=copy.astronaut,modern=done===3&&!work
    assert.equal(v.done,done+2*Number(!modern))
    assert.equal(v.work,work?work+2:0)
    assert.equal(v.legacyTransfer,!modern)
    near(v.sampleMass,documented);near(v.bulkMass,0)
  }
  Object.assign(a,{done:10,work:11,sampleMass:documented,workAt:pilotInside+.57,staging:false})
  migrateBulk(s)
  assert.equal(a.work,job.board)
  near(a.workAt,secondLift+.57)
  assert.equal(nextStop(s),Infinity)
  for(let i=0;i<boardTime*60&&s.phase==='eva';i++){
    m.step(1/60)
    assert.equal(s.hold,false)
  }
  assert.equal(s.phase,'return')
  near(a.sampleMass,documented)
  const real=JSON.parse(checkpoint)
  Object.assign(real.astronaut,{work:job.board,workAt:0})
  near(carriedSamples(real),bulkMass)
  assert.equal(nextStop(real),recoverFilm)
  real.astronaut.workAt=recoverFilm
  near(carriedSamples(real),0)
  assert.equal(nextStop(real),lockFilm)
  real.astronaut.workAt=secondLift
  near(carriedSamples(real),documented-earlyMass)
})

