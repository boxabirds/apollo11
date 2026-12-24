import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Matrix4,Vector3} from 'three'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {returnCrew,magazineOff,recoverFilm,lockFilm,secondLift} from '../src/flight/closeout.ts'
import {filmFall} from '../src/world/film.ts'
import {Mission} from '../src/flight/mission.ts'
import {body} from '../src/flight/locomotion.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {smooth} from '../src/flight/math.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {fieldClock} from '../src/flight/operations.ts'
import {ladderTime,job,boardTime,boardSite,buddyReturn,padApproach,pilotPorch,pilotInside,secondExit,secondPorch,secondLanding,sealedAt,crawlTime} from '../src/flight/fieldwork.ts'
import {PocketBinding} from '../src/cloth/pocketBinding.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {hatchFrames,surfaceFrame} from '../src/world/lander.ts'
import {ingressHatch,stowed} from '../src/world/boarding.ts'
import {handMatrices} from '../src/world/glove.ts'
import {ankleSwing,tuckAnkles} from '../src/world/overshoe.ts'
import {skinBoot} from './skinBoot.ts'
import {solvePose} from '../src/world/body.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const point=(m:Matrix4,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(m)
const near=(a:number,b:number,e=1e-6)=>assert(Math.abs(a-b)<e,[a,b,e].join(' '))
function checkpoint(){
  const s=Mission.start('eva','easy').s
  const {descent:d,astronaut:a}=s
  Object.assign(a,{done:job.seal,flag:true,foilTime:26.661,seismic:true,laser:true,sample:true,core:true,
    work:job.board,staging:false,x:boardSite.x,z:boardSite.z,partnerX:buddyReturn.x,partnerZ:buddyReturn.z,
    heading:-Math.PI/2,partnerAngle:-Math.PI/2,exitTime:40,ladder:1,pilotAt:42})
  const base=surfaceFrame(d.x,d.floor,d.z),inv=base.clone().invert()
  const f=new Frame(new Map())
  const draws=new Map<string,Matrix4[]>()
  f.draw=(id,m)=>{
    if(typeof id!=='string')return
    if(!draws.has(id))draws.set(id,[])
    draws.get(id)!.push(m)
  }
  function sample(t:number,prior?:ReturnType<typeof solvePose>[]){
    s.age=600+t
    a.workAt=t
    Object.assign(a,returnCrew(t))
    const c=lead(s),p=assistant(s)
    assert(p,'pilot must remain aboard')
    draws.clear()
    equipment(s,f,c,p)
    return [p,c].map((q,i)=>({...solvePose(q.frame,q.pose,s.age,prior?.[i],1/30),hatch:q.pose.crawl??q.pose.aperture,pocket:q.pose.pocketFrame}))
  }
  return {s,a,base,inv,draws,sample}
}

test('hinge pin, inside and outside handles, partial close and latch after both crew',()=>{
  const {s,a,base}=checkpoint()
  a.pilotAt=-1
  a.exitTime=0
  assert.deepEqual(ingressHatch(s),{angle:0,latch:0})
  a.exitTime=.238
  near(ingressHatch(s).latch,Math.PI/2)
  near(ingressHatch(s).angle,0)
  a.exitTime=1
  assert(ingressHatch(s).angle>Math.PI/2)
  a.pilotAt=42
  s.age=600
  assert(ingressHatch(s).angle>0&&ingressHatch(s).angle<.3)
  for(let i=0;i<boardTime*60;i++){
    a.workAt=i/60
    const q=ingressHatch(s)
    const {door,lock}=hatchFrames(base,q)
    near(point(base,-.459,4,2.034).distanceTo(point(door,-.459,4,2.034)),0)
    near(point(door,.086,4.168,2.084).distanceTo(point(lock,.086,4.168,2.084)),0)
    if(a.workAt>=pilotPorch+1.4&&a.workAt<=secondLanding)assert(q.angle>Math.PI/2)
    if(q.latch<Math.PI/2)assert.equal(q.angle,0)
    if(a.workAt>sealedAt)assert.deepEqual(q,{angle:0,latch:0})
  }
  for(const [t,m,sec] of [[pilotPorch,27,23],[pilotInside,28,58],[magazineOff,31,4],[lockFilm,33,56],[secondLift+5.58,35,39],[secondPorch,37,47],[sealedAt,39,13]]){
    a.workAt=t
    near(fieldClock(s),111*3600+60*m+sec)
  }
})

test('both returning astronauts stay articulated, climb under lunar gravity, enter and remain inside',()=>{
  const {s,inv,sample}=checkpoint()
  const last=new Map<string,Vector3>()
  const dt=1/60
  for(let i=0;i<=boardTime*60;i++){
    const t=i*dt
    const crew=sample(t)
    for(const [member,b] of crew.entries()){
      const parts=[b.chest,b.helmet,...b.limbs.flatMap(l=>[l.sole,l.glove])]
      for(const [n,m] of parts.entries()){
        const key=member+' '+n,p=point(m)
        if(i>0)assert(p.distanceTo(last.get(key)!)<3.2*dt,'jump at '+t+' in '+key)
        last.set(key,p)
      }
      for(const l of b.limbs)near(l.ankle.distanceTo(l.leg.end),0,.002)
      if(t>(member?secondLanding:pilotInside)){
        const position=point(b.chest).applyMatrix4(inv)
        assert(position.y>4&&position.z<1.5)
      }
    }
  }
  assert.equal(ingressHatch(s).latch,0)
  for(const [member,launch] of [padApproach,secondExit].entries()){
    const y=(t:number)=>point(sample(launch+t)[member].limbs[0].sole).y
    for(let t=.15;t<1.01;t+=.13)near((y(t+dt)-2*y(t)+y(t-dt))/(dt*dt),-MOON_G)
  }
})

test('descending pilot releases the rails continuously from porch to landing',()=>{
  const {s,a}=checkpoint()
  a.work=0
  a.done=0
  a.partnerFeet=null
  let last:Vector3[]=[]
  for(let frame=0;frame<ladderTime*120;frame++){
    s.age=a.pilotAt+frame/120
    const p=assistant(s)
    assert(p)
    const b=solvePose(p.frame,p.pose,s.age)
    const now=[b.chest,b.helmet,...b.limbs.flatMap(l=>[l.sole,l.glove])].map(m=>point(m))
    if(frame>0)for(const [n,m] of now.entries())assert(m.distanceTo(last[n])<5.5/120)
    last=now
  }
})

test('separate SRC loads take both handles, pass the sill and stay stowed in the cabin',()=>{
  const {draws,sample,inv}=checkpoint()
  const loads=['rockBox','rockLid','sample10072','bagBase','coreTube','foilSleeve','bulkBase','bulkRim','filmBack']
  const last=new Map<string,Vector3>()
  for(let i=-72;i<=(boardTime-pilotInside)*60;i++){
    const time=pilotInside+i/60,[pilot]=sample(time)
    for(const id of loads){
      const batch=draws.get(id)
      assert(batch,id)
      assert.equal(batch.length,['rockBox','rockLid','coreTube'].includes(id)?2:1)
      batch.forEach((m,j)=>{
        const key=id+j,p=point(m)
        if(last.has(key))assert(p.distanceTo(last.get(key)!)<3.2/60,'jump '+id+' at '+time)
        last.set(key,p)
      })
    }
    for(const [index,at] of [secondLift,pilotInside].entries()){
      const t=time-at,box=draws.get('rockBox')![index]
      const p=point(box).applyMatrix4(inv)
      if(t>1&&t<5.51){
        const hooks=draws.get('lecHook')!,bars=draws.get('srcBail')!
        assert.equal(hooks.length,2);assert.equal(bars.length,4)
        for(const [i,k] of [-1,1].entries()){
          const hook=point(hooks[i],0,-.012,0)
          const p=point(bars[2*index+i],k*.064,.104,0)
          near(hook.distanceTo(p),0,.0025)
          const local=p.applyMatrix4(box.clone().invert())
          assert(k*local.x>.20&&k*local.z<-.07)
        }
      }
      if(t>=4.994&&t<=5.007)for(const l of pilot.limbs)near(l.arm.end.distanceTo(point(box,-l.k*.081,.243,-.008)),0,.001)
      if(p.z>2.06&&p.z<2.203)assert(p.y>3.736&&p.y+.306<4.5488)
      if(t>=stowed)assert(p.z<.74&&p.y>3.71)
      // From the sill to its place one glove is on the bar of the box.
      const holds=pilot.limbs.find(l=>l.k===(index?-1:1))!
      if(t>5.01&&t<stowed)assert(holds.arm.end.distanceTo(point(box,-holds.k*.081,.243,-.008))<.015,'the box goes ahead of his hand at '+t)
      const cargo=index?['bulkRim','bulkBase']:['coreTube','sample10072','bagBase','foilSleeve']
      for(const id of cargo)for(const model of draws.get(id)!)
        assert(point(model).distanceTo(point(box))<.326,id+' lost at '+time)
    }
  }
  sample(boardTime)
  const [second,first]=draws.get('rockBox')!
  assert(point(first).distanceTo(point(second))>.5)
  for(const [id,m] of [second,first].entries())near(point(m).distanceTo(last.get('rockBox'+id)!),0)
})

test('the film magazine falls under lunar gravity, is recovered from the regolith and reclipped',()=>{
  const {s,draws,sample}=checkpoint()
  const falling=filmFall(s,0)
  const dt=1/60
  for(let t=.05;t<falling.duration-dt;t+=.087){
    const at=(x:number)=>{sample(magazineOff+x);return point(draws.get('filmBack')![0])}
    const q=at(t).multiplyScalar(-2).add(at(t+dt)).add(at(t-dt)).multiplyScalar(1/dt**2)
    near(q.y,-MOON_G)
    near(Math.hypot(q.x,q.z),0)
  }
  const rest=point(filmFall(s,6).turn)
  sample(recoverFilm)
  near(point(draws.get('filmBack')![0]).distanceTo(rest),0)
  for(let t=lockFilm+.96;t<boardTime;t+=.103){
    sample(t)
    const second=draws.get('rockBox')![0]
    near(point(draws.get('filmBack')![0],0,-.0105,-.046).distanceTo(point(second,-.0985,.207,-.197)),0)
  }
})

// Use vertices from the actual procedural assets, including the radio
// antenna, heel edges and chest controls. Match surface.wgsl's two-bone
// interpolation about the elbow and knee in the local upper-limb frame.
function vertices(id:string){
  const data=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
  const unique=new Map<string,number[]>()
  for(let i=0;i<data.readUInt32LE(4);i++){
    const a=[0,4,8].map(n=>data.readFloatLE(16+24*i+n))
    const code=data.readUInt16LE(16+24*i+20)
    unique.set(a.map(v=>v.toFixed(4)).join()+','+code,[...a,code])
  }
  return Array.from(unique.values())
}
test('the suited mesh clears the 32-inch pressure opening on both crew ingress paths',()=>{
  const {s,inv,sample}=checkpoint()
  const assets=new Map(['boot','leg','arm','glove','gripGlove','torso','lifeSupport','rcu','helmet'].map(id=>[id,vertices(id)]))
  const p=V(),r=V(),v=V()
  for(const [actor,start] of [pilotPorch,secondPorch].entries()){
    const cover=new PressureCover(),binding=new PocketBinding()
    let prior=sample(start-1/30)
    for(let frame=0;frame<=crawlTime*30;frame++){
      const t=start+frame/30
      prior=sample(t,prior)
      const b=prior[actor]
      const door=hatchFrames(M(),ingressHatch(s)).door.invert()
      function check(id:string,m:Matrix4,angle=0,side=1,skin?:Matrix4[],swing?:Vector3){
        const matrix=inv.clone().multiply(m)
        const pivot=id==='leg'?body.thigh:body.humerus
        const c=Math.cos(angle),a=Math.sin(angle)
        for(const [x,y,z,code] of assets.get(id)!){
          if(swing)skinBoot(p.set(x,y,z),side,swing)
          else if(skin){
            const bone=code>>11,blend=(code&2047)/2048
            p.set(x,y,z).applyMatrix4(skin[bone])
            if(blend)p.lerp(v.set(x,y,z).applyMatrix4(skin[bone+1]),blend)
            p.x*=-side
          }else{
            const blend=angle?smooth(pivot-.079,pivot+.079,-y):0
            p.set(x,y+blend*((y+pivot)*(c-1)-z*a),z+blend*((y+pivot)*a+z*(c-1)))
          }
          p.applyMatrix4(matrix)
          clear(id)
        }
      }
      function clear(id:string){
        if(p.z>2.066&&p.z<2.203&&(p.y<3.736||p.y>4.5488||Math.abs(p.x)>.4064))
          assert.fail(id+' crossed pressure frame at '+t+' '+p.toArray().join())
        r.copy(p).applyMatrix4(door)
        if(Math.abs(r.x)<.437&&Math.abs(r.y-4.1424)<.437&&r.z>2.012&&r.z<2.137)
          assert.fail(id+' crossed open door at '+t)
      }
      cover.update(b,true,1/30,MOON_G,b.hatch)
      tuckAnkles(cover,b)
      if(actor){
        assert(b.pocket)
        binding.update(cover.p,b.chest,b.pocket,1/30,MOON_G)
        const mount=inv.clone().multiply(b.pocket)
        for(let j=0;j<binding.n;j++){
          p.fromArray(binding.p,3*j).applyMatrix4(mount)
          clear('thigh pocket binding')
        }
      }
      const local=inv.clone().multiply(b.chest)
      for(let j=0;j<cover.w;j++){
        p.fromArray(cover.p,3*j).applyMatrix4(local)
        clear('one-piece cover')
      }
      check('torso',b.chest)
      check('lifeSupport',b.chest)
      check('rcu',b.chest)
      check('helmet',b.helmet)
      for(const l of b.limbs){
        check('leg',l.leg.upper,l.leg.flex)
        check('arm',l.arm.upper,l.arm.flex)
        check('boot',l.sole,0,l.k,undefined,ankleSwing(l.sole,l.leg.lower))
        const skin=handMatrices(l)
        check('glove',l.glove,0,l.k,skin)
        check('gripGlove',l.glove,0,l.k,skin)
      }
    }
  }
})

test('the common seam follows the turning pelvis continuously through the crawl',()=>{
  const {sample}=checkpoint(),cover=new PressureCover(),q=V()
  const {saddle,limb}=cover.pattern
  for(const id of saddle)for(const {leg} of limb)assert(leg[0].includes(id))
  let prior=sample(pilotPorch-1/30)
  let last:typeof q[]=[]
  for(let i=0;i<30*crawlTime;i++){
    prior=sample(pilotPorch+i/30,prior)
    const b=prior[0]
    cover.update(b,true,1/30,MOON_G,b.hatch)
    const local=b.pelvis.clone().invert().multiply(b.chest)
    last=saddle.map((id,j)=>{
      q.fromArray(cover.p,3*id).applyMatrix4(local)
      assert(Math.abs(q.x)<.015)
      near(q.length(),.17,.022)
      if(last[j])assert(q.distanceTo(last[j])<.018)
      return q.clone()
    })
  }
})

test('the hooks of the conveyor fall no faster than the Moon pulls, and go up only with a load',()=>{
  const {draws,sample,inv}=checkpoint(),dt=1/30,rate=1/dt
  const cabinFloor=3.725,inside=2.1 // m, of Eagle
  const allowed=.02 // m²/s² in a picture: a drawn curve is not exact
  for(const lift of [pilotInside,secondLift]){
    const loaded=(t:number)=>t>lift+.7&&t<lift+5.52 // on the box, which they lift
    const was:Vector3[][]=[]
    let lowest=Infinity
    for(let t=lift-5;t<lift+12;t+=dt){
      sample(t)
      was.push(draws.get('lecHook')!.map(m=>point(m,.007,.104,0))) // the eye, on the webbing
      assert.equal(was.at(-1)!.length,2)
      for(const m of draws.get('lecHook')!){
        const p=point(m,0,-.02,0).applyMatrix4(inv)
        assert(p.z>inside||p.y>cabinFloor,`a hook goes into the floor at ${(t-lift).toFixed(2)} s, ${p.y.toFixed(3)}`)
      }
      lowest=Math.min(lowest,...was.at(-1)!.map(p=>p.y))
      const [a,b,c]=was.slice(-3)
      if(!c||loaded(t)||loaded(t-2*dt))continue
      a.forEach((p,i)=>{
        const gain=((c[i].distanceTo(b[i])*rate)**2-(b[i].distanceTo(p)*rate)**2)/2+MOON_G*(c[i].y-p.y)/2
        assert(gain<allowed,`hook ${i} gains ${gain.toFixed(3)} at ${(t-lift).toFixed(2)} s`)
      })
    }
    assert(lowest<was[0][0].y-1.8,'they do go down to the box')
  }
})
