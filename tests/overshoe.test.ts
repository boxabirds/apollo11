import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Matrix4} from 'three'
import {Frame,V,type Mesh} from '../src/gpu/geometry.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {clamp} from '../src/flight/math.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {testAt,leftAt,rightAt,offAt} from '../src/flight/firstStep.ts'
import {padApproach,pilotStep,ladderTime,jumpTime,exitCrawl,dropAt,climbTime,upClock,rungPhase,launchRung} from '../src/flight/ladder.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {legRows} from '../src/cloth/suitPattern.ts'
import {solvePose} from '../src/world/body.ts'
import access from '../src/data/egress.json' with {type:'json'}
import gear from '../src/data/spacecraft.json' with {type:'json'}
import {secondExit} from '../src/flight/closeout.ts'
import {padContact,surfaceFrame} from '../src/world/lander.ts'
import {boardActor,exitLadder} from '../src/world/boarding.ts'
import {assistant,lead,ladder,firstDescent} from '../src/world/moonwalk.ts'
import {ankleHeight,ankleSwing,tuckAnkles} from '../src/world/overshoe.ts'
import {skinBoot} from './skinBoot.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function vertices(name:string){
  const data=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  return Array.from({length:data.readUInt32LE(4)},(_,i)=>{
    const j=16+24*i
    return V(data.readFloatLE(j),data.readFloatLE(j+4),data.readFloatLE(j+8))
  })
}
const points=vertices('boot')
const close=(a:number,b:number,epsilon=1e-6)=>assert(Math.abs(a-b)<epsilon,[a,b].join(' '))

test('Apollo medium sole stays on its 11 transverse tread bars with the clasps mirrored',()=>{
  const ground=points.filter(p=>p.y===0)
  const sections=new Map<number,number[]>()
  for(const {z} of ground){
    const i=Math.round((z-.05)/.0292)
    if(!sections.has(i))sections.set(i,[])
    sections.get(i)!.push(z)
  }
  assert.equal(sections.size,11)
  for(let i=-5;i<=5;i++){
    const row=sections.get(i)!
    close((Math.max(...row)+Math.min(...row))/2,.05+i*.0292)
  }
  const sole=points.filter(p=>p.y<=.022)
  const length=sole.map(p=>p.z),width=sole.map(p=>p.x)
  close(Math.max(...length)-Math.min(...length),13*.0254)
  close(Math.max(...width)-Math.min(...width),6*.0254)
  for(const side of [-1,1])for(const swing of [V(.92),V(-.92),V(.61,0,.68),V(0,0,-.92)]){
    for(const p of points){
      const q=skinBoot(p.clone(),side,swing)
      if(p.y<=.044){
        assert.equal(q.x,side*p.x)
        assert.equal(q.y,p.y)
        assert.equal(q.z,p.z)
      }else assert(q.y>0,'the upper crossed the sole')
    }
  }
})

test('ankle flex stays orientation-preserving at every mesh vertex in every direction',()=>{
  const max=ankleSwing(new Matrix4(),new Matrix4().makeRotationX(1.72)).length()
  let least=1
  for(const p of points){
    // For I + (swing cross r) grad(weight)^T, minimise the determinant
    // over every horizontal swing axis. Mirroring only changes the sign of x.
    const y=clamp((p.y-.044)/.187),z=clamp((.206-p.z)/.116)
    const dy=6*y*(1-y)/.187*z*z*(3-2*z)
    const dz=-6*z*(1-z)/.116*y*y*(3-2*y)
    least=Math.min(least,1-max*Math.hypot(-p.z*dy+(p.y-ankleHeight)*dz,p.x*dy))
  }
  assert(least>.07,'minimum flex determinant '+least)
})

test('both pressure suits enter the flexed cuffs from the hatch to the lunar surface',()=>{
  for(const pilot of [false,true]){
    const s=Mission.start('eva','easy').s,a=s.astronaut,cover=new PressureCover()
    a.exitTime=offAt;a.ladder=1;a.pilotAt=pilot?42:-1
    let previous:ReturnType<typeof solvePose>|undefined,maxBend=0
    let lowest=1,highest=0,maxRadius=0,maxOffset=0,minTop=1,minRim=1
    for(let j=0;j<=(pilot?ladderTime:offAt)*10;j++){
      if(pilot)s.age=a.pilotAt+j/10
      else{s.age=a.exitTime=j/10;a.ladder=a.exitTime/offAt}
      const actor=pilot?assistant(s)!:lead(s)
      const rig=solvePose(actor.frame,actor.pose,s.age,previous,.1)
      previous=rig
      cover.update(rig,true,.1,MOON_G,actor.pose.crawl??actor.pose.aperture)
      tuckAnkles(cover,rig)
      for(const [i,limb] of rig.limbs.entries()){
        const {leg,sole}=limb,swing=ankleSwing(sole,leg.lower)
        const axis=swing.clone().normalize(),angle=swing.length()
        maxBend=Math.max(maxBend,angle)
        const local=sole.clone().invert().multiply(rig.chest)
        const up=V(0,1,0).applyAxisAngle(axis,angle)
        const shin=V(0,1,0).transformDirection(leg.lower).transformDirection(sole.clone().invert())
        const bend=Math.acos(clamp(shin.y,-1,1))
        // Measure the raw angle as well as the capped shader input.
        // The procedural upper cannot hide a shin folded into the toe.
        if(actor.pose.crawl||actor.pose.aperture){
          assert(bend<.97,'excessive ankle bend at '+j/10)
          close(V(0,ankleHeight,0).applyMatrix4(sole).distanceTo(limb.ankle),0)
          if(!actor.pose.freeFoot?.[i]&&actor.pose.treads)
            assert(sole.equals(actor.pose.treads[i]))
        }
        if(bend<.92)close(up.distanceTo(shin),0)
        for(let j=legRows;j>=legRows-11;j--){
          const row=cover.pattern.limb[i].leg[j]
          const center=V()
          for(const id of row){
            const p=V().fromArray(cover.p,3*id).applyMatrix4(local)
            p.y-=ankleHeight
            p.applyAxisAngle(axis,-angle)
            center.add(p)
            if(j===legRows){
              highest=Math.max(highest,p.y)
              lowest=Math.min(lowest,p.y)
            }
            if(j===legRows-5)minTop=Math.min(minTop,p.y)
            const radius=Math.hypot(p.x,p.z)
            if(j>=legRows-5&&p.y<=.104)maxRadius=Math.max(maxRadius,radius)
            // The trouser can fold back over the instep above the collar.
            // Where the cloth crosses the binding it must clear its top.
            if(radius>.076&&radius<.112)minRim=Math.min(minRim,p.y)
          }
          center.multiplyScalar(1/row.length)
          if(j>=legRows-5)maxOffset=Math.max(maxOffset,Math.hypot(center.x,center.z))
        }
      }
    }
    // The trouser hem should be hidden below the tall rim. The next
    // rings emerge through the throat even during the crawl.
    assert(maxBend>.57&&maxBend<=.920001)
    assert(lowest>.04&&highest<.05)
    assert(minTop>.105)
    assert(minRim>.109&&minRim<.2)
    assert(maxRadius<.072)
    assert(maxOffset<.002)
  }
})

test('the toe lifts off each rung before descending past it on the way out and back',()=>{
  const s=Mission.start('eva','easy').s,d=s.descent
  const cabin=surfaceFrame(d.x,d.floor,d.z)
  const mesh=vertices('stair'),radius=.017
  const rungs=Array.from({length:access.treadCount},(_,j)=>{
    const rise=j*access.rise,y=access.bottom+rise,z=access.bottomZ-rise*access.railSlope
    const ends=mesh.filter(p=>Math.abs(Math.abs(p.x)-access.railHalfWidth)<1e-6&&
      Math.abs(Math.hypot(p.y-y+radius,p.z-z)-radius)<1e-6)
    close(Math.max(...ends.map(p=>p.y)),y)
    return V(0,y-radius,z)
  })
  const v=V()
  for(const climb of [false,true])for(const pilot of [false,true]){
    const touched=new Set<number>()
    const first=climb?jumpTime(pilot):exitCrawl,end=climb?climbTime:dropAt
    for(let f=0;f<=(end-first)*120;f++){
      const t=first+f/120,clock=climb?upClock(t,pilot):t
      const {pose}=ladder(s,clock,pilot,climb)
      // After the porch transfer, each rung lies along the boot's X
      // axis. Enclose the tread and the silicone toe in a rectangle.
      if(rungPhase(clock,climb,pilot).steps<2)continue
      for(const sole of pose.treads!){
        const inv=sole.clone().invert().multiply(cabin)
        close(inv.elements[0],-1)
        for(const [j,centre] of rungs.entries()){
          v.copy(centre).applyMatrix4(inv)
          const dy=Math.max(0,-v.y,v.y-.118),dz=Math.max(0,-v.z-.1151,v.z-.2151)
          assert(Math.hypot(dy,dz)>=radius-1e-6,'rung '+j+' at '+t)
          if(Math.abs(v.y+radius)<1e-6&&Math.abs(v.z-access.toe)<1e-6)touched.add(j)
        }
      }
    }
    assert.equal(touched.size,access.treadCount-(climb?launchRung(pilot)-1:0))
  }
})

// The footpad's gold cover rises above the standing area at the rim.
// Compare the actual edge samples to the entire medium sole envelope,
// including the spaces between its eleven tread bars.
test('both soles clear the footpad rim stepping off and back on, including the sidestep',()=>{
  const s=Mission.start('eva','easy').s,d=s.descent
  const pad=padContact(surfaceFrame(d.x,d.floor,d.z),undefined,d.impact).shoe
  const rim=vertices('shoe').filter(p=>p.y>=.105&&Math.hypot(p.x,p.z-gear.socket[1])>.409)
  assert(rim.length>100)
  const p=V()
  function check(seconds:number,pose:(time:number)=>ReturnType<typeof firstDescent>){
    const count=Math.ceil(120*seconds)
    const nearest=[1,1]
    for(let j=0;j<=count;j++){
      const t=j*seconds/count
      for(const [i,sole] of pose(t).pose.treads!.entries()){
        const toSole=sole.clone().invert().multiply(pad)
        for(const v of rim){
          p.copy(v).applyMatrix4(toSole)
          if(p.x*p.x+Math.max(0,Math.abs(p.z-.05)-.0889)**2<=.0762**2)
            nearest[i]=Math.min(nearest[i],-p.y)
        }
      }
    }
    for(const distance of nearest)assert(distance>.002&&distance<.1,'clearance in metres '+distance)
  }
  check(rightAt-testAt,t=>firstDescent(s,testAt+t))
  check(padApproach,t=>exitLadder(s,pilotStep+t,true,firstDescent))
  for(const pilot of [true,false])check(padApproach,t=>{
    s.astronaut.workAt=(pilot?0:secondExit-padApproach)+t
    return boardActor(s,pilot,ladder)
  })
})

test('hatch and first-step draws use the sewn leg without a second rigid shin',()=>{
  // Allocate the real pattern and fill both draw lists without a GPU.
  Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({
    getMappedRange:()=>new ArrayBuffer(size),unmap(){}
  })} as unknown as GPUDevice
  const actor=new CrewMember(device)
  const f=new Frame(new Map([['leg',{} as Mesh],['boot',{} as Mesh]]))
  const s=Mission.start('eva','easy').s
  for(const t of [2.5,13+1/6,testAt+3.4,leftAt+.25]){
    f.reset()
    f.clock=s.age=s.astronaut.exitTime=t
    s.astronaut.ladder=t/offAt
    const {frame,pose}=lead(s)
    actor.render(f,frame,pose)
    const names=f.names.slice(0,f.count)
    assert(!names.includes('leg'))
    assert.equal(names.filter(id=>id==='boot').length,2)
    assert(f.draws.some(packet=>packet.mesh===actor.shell!.mesh&&packet.shadow))
    const {limbs}=actor.skeleton!
    for(const [i,id] of names.entries())if(id==='boot'){
      const j=i*24,side=f.instances[j+18],limb=limbs.find(l=>l.k===side)!
      const angle=ankleSwing(limb.sole,limb.leg.lower)
      assert.equal(f.instances[j+17],105)
      close(f.instances[j+20],angle.x)
      close(f.instances[j+22],angle.z)
      assert(f.draws.some(p=>i>=p.start&&i<p.start+p.count&&p.shadow))
    }
  }
})
