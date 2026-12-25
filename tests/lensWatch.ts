import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import type {FieldStart} from '../src/flight/mission.ts'
import {shell} from '../src/world/armature.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import type {Skeleton} from '../src/world/body.ts'
import {lapse} from '../src/world/operator.ts'
import {play} from './cameraTrace.ts'

// The film of the walk of 24 December showed the lens ramming a man, a pack or a sleeve filling the
// picture, and the ground whipping past as a job began. Measured then, over the whole walk: 44 s with a
// man over nearly half of the picture, 57 s with the lens within 25 cm of a suit, 54 s with the view
// turning by more than its own height every second (at most 2.5 times).
const hz=30,every=3 // pictures a second, and those in which the men are measured
const wide=16,high=9 // rays through the picture
const aspect=wide/high,far=1.6 // m: a man further off does not block the picture
const skin=.012,start=.04,steps=24 // m, m: marching along a ray
const limb={upper:.08,fore:.07,hand:.07,thigh:.1,shin:.09},head=.17 // m round the bones
const near=.25 // m
export const half=.45 // of the picture
const spot=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m)
const along=new Vector3(),off=new Vector3()
const beside=(p:Vector3,a:Vector3,b:Vector3)=>{
  along.subVectors(b,a)
  const t=Math.min(1,Math.max(0,off.subVectors(p,a).dot(along)/(along.lengthSq()||1)))
  return off.copy(a).addScaledVector(along,t).distanceTo(p)
}
/** How far a point is from a man as he is drawn, m. */
function suit(k:Skeleton){
  const inside=k.chest.clone().invert(),face=new Vector3(0,.17,.03).applyMatrix4(k.helmet),own=new Vector3()
  const bones=k.limbs.flatMap(l=>{
    const elbow=spot(l.arm.lower),knee=spot(l.leg.lower),wrist=spot(l.wrist)
    return [[l.shoulder.clone(),elbow,limb.upper],[elbow,wrist,limb.fore],[wrist,spot(l.glove),limb.hand],
      [l.hip.clone(),knee,limb.thigh],[knee,l.ankle.clone(),limb.shin]] as [Vector3,Vector3,number][]
  })
  return (p:Vector3)=>bones.reduce((d,[a,b,r])=>Math.min(d,beside(p,a,b)-r),Math.min(p.distanceTo(face)-head,shell(own.copy(p).applyMatrix4(inside))))
}
export type Limits={
  /** Seconds in all with a man over nearly half of the picture. */
  blocked:number,
  /** Seconds in all with the lens in his space. */
  close:number}
const fastest=1.65 // heights of the picture a second
const slack=.5 // s
/** One part of the walk, until this job is done. */
export function part(name:string,at:FieldStart|undefined,until:number,limits:Limits){
  test(name+': the lens keeps clear of the men and does not whip round',()=>{
    let men:Skeleton[]=[],seen:Skeleton[]=[],blocked=0,close=0,sweep=0,n=0
    const where:string[]=[],render=CrewMember.prototype.render,last=new Vector3()
    let whip='',known=false
    CrewMember.prototype.render=function(this:CrewMember,...given){render.apply(this,given);if(this.skeleton)men.push(this.skeleton)}
    try{
      for(const s of play({start:'eva',at,hz,aspect,seconds:4200,look:()=>{seen=men.slice(-2);men=[]},until:s=>s.phase!=='eva'||s.astronaut.done>=until})){
        const forward=new Vector3(0,0,-1).applyQuaternion(s.turn)
        const turned=known?last.angleTo(forward)*hz/(2*Math.atan(s.tangent)):0
        last.copy(forward);known=true
        if(s.rate>=lapse)continue
        if(turned>sweep){sweep=turned;whip=s.label}
        if(n++%every)continue
        const suits=seen.map(suit),right=new Vector3(1,0,0).applyQuaternion(s.turn),up=new Vector3(0,1,0).applyQuaternion(s.turn)
        if(suits.some(d=>d(s.eye)<near))close+=every/hz
        const share=Math.max(0,...suits.map(d=>{
          if(d(s.eye)>far)return 0
          let hits=0
          for(let y=0;y<high;y++)for(let x=0;x<wide;x++){
            const ray=forward.clone().addScaledVector(right,s.tangent*aspect*(2*(x+.5)/wide-1)).addScaledVector(up,s.tangent*(2*(y+.5)/high-1)).normalize(),p=new Vector3()
            for(let i=0,l=start;i<steps&&l<far;i++){
              const gap=d(p.copy(s.eye).addScaledVector(ray,l))
              if(gap<skin){hits++;break}
              l+=gap
            }
          }
          return hits/wide/high
        }))
        if(share>half){blocked+=every/hz;where.push(s.label+' '+share.toFixed(2))}
      }
    }finally{CrewMember.prototype.render=render}
    console.log(name,'blocked',blocked.toFixed(1),'close',close.toFixed(1),'sweep',sweep.toFixed(2),whip)
    assert(sweep<=fastest,'turns by '+sweep.toFixed(2)+' pictures a second at '+whip)
    assert(blocked<=limits.blocked+slack,blocked.toFixed(1)+' s blocked by a man: '+where.join(', '))
    assert(close<=limits.close+slack,close.toFixed(1)+' s within 25 cm of a man')
  })
}
