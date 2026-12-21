// Reproduce the assembled outer garment, tape, hatch and door checks.
// HZ=30 node --import tsx scripts/audit-garments.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V,M} from '../src/gpu/geometry.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {returnCrew,pilotPorch,secondExit,secondPorch,crawlTime} from '../src/flight/closeout.ts'
import {job,boardSite,buddyReturn} from '../src/flight/fieldwork.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {tuckAnkles} from '../src/world/overshoe.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {PocketBinding} from '../src/cloth/pocketBinding.ts'
import {thermalPattern} from '../src/cloth/suitPattern.ts'
import {hatchFrames,surfaceFrame} from '../src/world/lander.ts'
import {ingressHatch} from '../src/world/boarding.ts'
import {MOON_G} from '../src/flight/dynamics.ts'

const hz=Number(process.env.HZ||30)
assert(hz>=15&&hz<=240)
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const s=Mission.start('eva','easy').s,{astronaut:a,descent:d}=s
Object.assign(a,{done:job.seal,flag:true,foilTime:26.661,seismic:true,laser:true,sample:true,core:true,
  work:job.board,staging:false,x:boardSite.x,z:boardSite.z,partnerX:buddyReturn.x,partnerZ:buddyReturn.z,
  heading:-Math.PI/2,partnerAngle:-Math.PI/2,exitTime:40,ladder:1,pilotAt:42})
const f=new Frame(new Map())
const pattern=thermalPattern(),{edge,indices,uv}=pattern
const inv=surfaceFrame(d.x,d.floor,d.z).invert()
const x=V(),y=V(),z=V(),timings=[]
let shortest=Infinity,longest=0,area=Infinity,edges=0,faces=0,frames=0,speed=0,frameGap=Infinity,doorGap=Infinity
let pocketGap=Infinity,strap=0,closure=0
const mm=x=>+(1000*x).toFixed(4)
for(const [actor,offset] of [0,secondExit].entries()){
  let prior,last
  const cover=new PressureCover(),binding=new PocketBinding()
  const stop=(actor===0?pilotPorch:secondPorch)+crawlTime
  for(let j=0;j<=(stop-offset)*hz;j++){
    const t=offset+j/hz
    f.reset();f.clock=s.age=600+t;a.workAt=t;Object.assign(a,returnCrew(t))
    const c=lead(s),b=assistant(s)
    equipment(s,f,c,b)
    const part=actor?c:b
    const rig=prior=solvePose(part.frame,part.pose,s.age,prior,1/hz)
    const door=hatchFrames(M(),ingressHatch(s)).door.invert()
    const local=inv.clone().multiply(rig.chest)
    const pocket=part.pose.pocketFrame
    const start=performance.now()
    cover.update(rig,true,1/hz,MOON_G,part.pose.crawl??part.pose.aperture)
    tuckAnkles(cover,rig)
    const {p}=cover
    if(pocket)binding.update(p,rig.chest,pocket,1/hz,MOON_G)
    if(j>50)timings.push(performance.now()-start)
    frames++
    assert(p.every(Number.isFinite))
    for(let i=0;i<edge.length;i+=2){
      const r=x.fromArray(p,3*edge[i]).distanceToSquared(y.fromArray(p,3*edge[i+1]))
      shortest=Math.min(shortest,r)
      longest=Math.max(longest,r)
      edges++
    }
    for(let i=0;i<indices.length;i+=3){
      x.fromArray(p,3*indices[i])
      y.fromArray(p,3*indices[i+1]).sub(x)
      z.fromArray(p,3*indices[i+2]).sub(x)
      area=Math.min(area,y.cross(z).lengthSq())
      faces++
    }
    function opening(world){
      if(world.z>2.066&&world.z<2.203)frameGap=Math.min(frameGap,world.y-3.736,4.5488-world.y,.4064-Math.abs(world.x))
      world.applyMatrix4(door)
      doorGap=Math.min(doorGap,Math.max(Math.abs(world.x)-.437,Math.abs(world.y-4.1424)-.437,2.012-world.z,world.z-2.137))
    }
    for(let n=0;n<p.length;n+=3){
      x.fromArray(p,n)
      if(last)speed=Math.max(speed,x.distanceToSquared(y.fromArray(last,n)))
      opening(x.applyMatrix4(local))
    }
    if(pocket){
      const relative=pocket.clone().invert().multiply(rig.chest),mount=inv.clone().multiply(pocket)
      for(const row of pattern.limb[1].leg)for(const id of row){
        x.fromArray(p,3*id).applyMatrix4(relative)
        if(Math.abs(x.y)<.128&&Math.abs(x.z)<.096)pocketGap=Math.min(pocketGap,-.063-x.x)
      }
      for(let i=0;i<binding.p.length;i+=3)opening(x.fromArray(binding.p,i).applyMatrix4(mount))
      for(const [i,fix] of binding.path.entries()){
        x.fromArray(binding.p,3*i)
        y.fromArray(p,3*fix.id).applyMatrix4(relative)
        closure=Math.max(closure,x.distanceTo(y))
        x.fromArray(binding.p,3*(binding.n-binding.w+i))
        strap=Math.max(strap,x.distanceTo(y.set(fix.x,fix.y,fix.z)))
      }
    }
    last=p.slice()
  }
}
timings.sort((a,b)=>a-b)
console.log({
  hz,frames,points:uv.length,constraints:edge.length/2+uv.length,triangles:indices.length/3,
  sampledEdges:edges,sampledFaces:faces,minEdgeMM:mm(Math.sqrt(shortest)),maxEdgeMM:mm(Math.sqrt(longest)),
  minTriangleMM2:+(5e5*Math.sqrt(area)).toPrecision(6),chestRelativeMetresPerSecond:+(hz*Math.sqrt(speed)).toFixed(3),
  frameClearanceMM:mm(frameGap),doorClearanceMM:mm(doorGap),pocketClearanceMM:mm(pocketGap),
  pocketClothErrorMicrons:mm(closure*1000),pocketStrapErrorMicrons:mm(strap*1000),
  medianUpdateMS:+timings[Math.floor(.5*timings.length)].toFixed(3),p95UpdateMS:+timings[Math.floor(.95*timings.length)].toFixed(3)
})
assert(shortest>0&&area>0&&frameGap>0&&doorGap>0)
assert(pocketGap>=0&&closure<.000001&&strap<.000001)
