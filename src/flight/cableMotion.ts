import {Vector3} from 'three'
import {bootContact} from './bootContact.ts'
import {type Cable,beforeCut,afterPull} from './cableSnags.ts'
import {hookedBoot,offer,pull,flick} from './cableTools.ts'
import {MOON_G} from './dynamics.ts'
import {job} from './jobs.ts'
import {smooth} from './math.ts'
import type {State} from './state.ts'
import {ground} from './terrain.ts'
import {cableOrigin,cableRadius,trackOnSoil} from './tvLine.ts'
import {tvSeconds} from './tvDeploy.ts'

// The far portion lies undisturbed along the commander's route. Resolve
// the busy end into short inextensible links. Keep the two positions of
// each node in the mission so seeking never depends on frames drawn.
const spacing=.084,limit=9.5
// The journal notes that the lead retained the curl of its stowage.
// Soften bends sharper than a loop about a boot wide. Bounds on the
// chord between alternate nodes let it lie naturally on rough ground.
const chord=.938
const floor=(x:number,z:number)=>ground(x,z)+cableRadius
function looseEnd(s:State):Cable{
  const d=s.descent,exit=cableOrigin(s),track=[exit,...trackOnSoil(s,tvSeconds,exit)]
  const p:number[]=exit.toArray(),lengths:number[]=[]
  let join=0,toe=0,heel=0,nearest=Infinity,run=0
  for(let j=1;j<track.length;j++){
    const from=track[j-1],to=track[j],span=from.distanceTo(to)
    join=j
    if(span<.0001)continue
    const count=Math.ceil(span/spacing)
    for(let k=1;k<=count;k++){
      const point=from.clone().lerp(to,k/count)
      point.toArray(p,p.length)
      lengths.push(span/count)
      run+=span/count
      if(run<1.56)heel=lengths.length
      const gap=Math.hypot(point.x-d.x-3.91,point.z-d.z-5.11)
      if(gap<nearest){nearest=gap;toe=lengths.length}
    }
    if(to.z-d.z>=limit)break
  }
  return {p,previous:p.slice(),lengths,join,toe,heel,step:0,approach:{}}
}

type Contact={index:number,where:Vector3}
function contacts(s:State,l:Cable){
  const a=s.astronaut,w=a.wire!,first=a.work===job.bulk
  const t=first?w.scoop+a.workAt-beforeCut:w.core+2*(a.workAt-afterPull)
  const result:Contact[]=[]
  function catchAt(index:number,begin:number,held:number,free:number,place:()=>Vector3){
    if(t<begin||t>=free)return
    const where=place()
    // Blend once from the undisturbed point as the hook seats.
    // Repeated lerps would shorten the approach at high Hz.
    if(t<held){
      const start=l.approach[index]??=l.p.slice(3*index,3*index+3)
      where.lerp(new Vector3().fromArray(start),1-smooth(begin,held,t))
    }else delete l.approach[index]
    result.push({index,where})
  }
  function underSole(){
    const g=a.feet!
    const sole=hookedBoot(s,bootContact(s,g.pads[0].sole,0,g))
    const at=first?new Vector3(.005,-.005,.146+.103*smooth(3.243,3.984,t)):new Vector3(0,.083,-.133)
    return at.applyMatrix4(sole)
  }
  if(first){
    if(a.feet)catchAt(l.toe,-.42,.639,4.032,underSole)
    catchAt(l.toe,7.587,8.244,11.136,()=>offer(s).hook)
    catchAt(l.toe+2,10.343,10.918,17.754,()=>pull(s).hand)
  }else{
    if(a.feet)catchAt(l.heel,-1.16,.684,12.041,underSole)
    catchAt(l.heel+1,10.794,11.245,12.671,()=>{
      const tip=flick(s).tip
      if(result.length){
        // The cable slides a little along the T as it first hooks.
        // Keep the link still on the heel at its unstretched length.
        const heel=result[0].where
        tip.sub(heel).setLength(l.lengths[l.heel]).add(heel)
      }
      return tip
    })
  }
  return result
}

// Verlet integration, with lunar gravity and dry friction on contact.
// A few alternating constraint sweeps distribute tension in both
// directions. Only the two fixed ends and the current contacts drive it.
function integrate(l:Cable,grips:Contact[],dt:number){
  const {p,previous,lengths}=l,n=lengths.length,end=n*3
  const masses=new Float64Array(n+1).fill(1,1,n)
  const heights=new Float64Array(n+1)
  const decay=Math.exp(-dt*.45)*dt/(l.step||dt)
  l.step=dt
  for(let j=1;j<n;j++){
    const i=3*j,x=p[i],y=p[i+1],z=p[i+2]
    const h=heights[j]=floor(x,z)
    const grip=y<h+.001?Math.exp(-dt*35):1
    p[i]+=decay*grip*(x-previous[i])
    p[i+1]=Math.max(h,y+decay*(y-previous[i+1])-MOON_G*dt*dt)
    p[i+2]+=decay*grip*(z-previous[i+2])
    previous[i]=x;previous[i+1]=y;previous[i+2]=z
  }
  for(const {index,where} of grips){
    const i=3*index
    masses[index]=0
    where.toArray(p,i)
  }
  for(let k=0;k<24;k++){
    if(k<20&&k%2===0)for(let j=1;j<n;j++){
      const i=3*(j-1)
      const w=masses[j-1],u=masses[j+1]
      if(!w&&!u)continue
      const x=p[i+6]-p[i],y=p[i+7]-p[i+1],z=p[i+8]-p[i+2]
      const shortest=chord*(lengths[j-1]+lengths[j])
      const square=x*x+y*y+z*z
      if(square>=shortest*shortest||square<1e-12)continue
      const a=.14*(shortest/Math.sqrt(square)-1)/(w+u)
      if(w){p[i]-=a*x;p[i+1]-=a*y;p[i+2]-=a*z}
      if(u){p[i+6]+=a*x;p[i+7]+=a*y;p[i+8]+=a*z}
    }
    const stride=k%2?-3:3
    for(let i=stride<0?end-3:0;i>=0&&i<end;i+=stride){
      const j=i/3,w=masses[j],u=masses[j+1]
      if(!w&&!u)continue
      const x=p[i+3]-p[i],y=p[i+4]-p[i+1],z=p[i+5]-p[i+2]
      const distance=Math.sqrt(x*x+y*y+z*z)
      if(distance<1e-8)continue
      const adjust=(k<22?1.46:1)*(1-lengths[j]/distance)/(w+u)
      if(w){
        p[i]+=x*adjust;p[i+1]=Math.max(heights[j],p[i+1]+y*adjust);p[i+2]+=z*adjust
      }
      if(u){
        p[i+3]-=x*adjust;p[i+4]=Math.max(heights[j+1],p[i+4]-y*adjust);p[i+5]-=z*adjust
      }
    }
  }
  for(let i=3;i<end;i+=3)p[i+1]=Math.max(p[i+1],floor(p[i],p[i+2]))
}

export function advanceCable(s:State,dt:number){
  const a=s.astronaut,w=a.wire
  if(!w||a.staging||dt<=0)return
  if(a.work===job.bulk){
    if(a.workAt<beforeCut-.6||a.workAt>beforeCut+.4)return
  }else if(a.work===job.coreA){
    if(a.workAt<afterPull-.628||a.workAt>afterPull+.35)return
  }else return
  const line=w.line??=looseEnd(s)
  const pins=contacts(s,line),n=Math.ceil(dt*90)
  const start=pins.map(({index})=>new Vector3().fromArray(line.p,3*index))
  for(let k=1;k<=n;k++){
    const grips=k===n?pins:pins.map(({index,where},i)=>({index,where:start[i].clone().lerp(where,k/n)}))
    integrate(line,grips,dt/n)
  }
}
