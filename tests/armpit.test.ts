import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray,type Matrix4} from 'three'
import {M,V} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {thermalPattern} from '../src/cloth/suitPattern.ts'
import {solvePose,type Pose,type Skeleton} from '../src/world/body.ts'
import {gantryWalk,walker} from '../src/world/gantryWalk.ts'
import {waitingPose} from '../src/world/whiteRoomCrew.ts'

// The cloth of the suit has an outside and an inside. Seen from all round, the piece under the arm
// must not lie over itself so that its inside shows: in the White Room that was a dark gap.
const {indices,uv,limb}=thermalPattern()
const gusset=9          // rows of the sleeve from the armhole to where it follows the arm
const most=.0025        // of the picture round the armpit. Small creases stay
const mostRaised=.004    // the same with the arms held forward: that creases the front of the shoulders
const round=24,far=2    // bearings, and m from him
const span=.09,fine=.006,low=-.16,high=.1,armpit=[.2,.42] // m
const rows=new Set(limb.flatMap(({arm})=>arm.slice(1,gusset+1).flat()))
const near:number[]=[]
for(let k=0;k<indices.length;k+=3)near.push(k)
function turned(rig:Skeleton,eva:boolean){
  const cloth=new PressureCover(),settle=45,dt=1/30
  for(let i=0;i<settle;i++)cloth.update(rig,eva,dt,eva?1.6:9.8)
  const {p}=cloth,point=Array.from({length:uv.length},(_,i)=>V(p[3*i],p[3*i+1],p[3*i+2])),hit=V()
  const faces=near.map(k=>[indices[k],indices[k+1],indices[k+2]]).filter(f=>Math.abs(point[f[0]].y-armpit[1])<.35)
  let all=0,inside=0
  for(let j=0;j<round;j++){
    const w=j/round*2*Math.PI,eye=V(far*Math.sin(w),armpit[1],far*Math.cos(w)),across=V(Math.cos(w),0,-Math.sin(w))
    for(const side of [-1,1])for(let x=-span;x<=span;x+=fine)for(let y=low;y<=high;y+=fine){
      const way=V(side*armpit[0],armpit[1]+y,0).addScaledVector(across,x).sub(eye).normalize(),ray=new Ray(eye,way)
      let best=Infinity,back=false
      for(const [a,b,c] of faces){
        if(!ray.intersectTriangle(point[a],point[b],point[c],false,hit))continue
        const l=hit.distanceTo(eye)
        if(l<best){best=l;back=rows.has(a)&&point[b].clone().sub(point[a]).cross(point[c].clone().sub(point[a])).dot(way)>0}
      }
      if(best<Infinity){all++;inside+=Number(back)}
    }
  }
  return inside/all
}
type Case={where:string,base:Matrix4,pose:Pose}
const stand:Pose={step:0,move:0,eva:false,deck:true},walk:Pose={step:0,move:1,eva:true}
const cases:Case[]=[
  ...[1,9,14.8].map(p=>({where:'Armstrong on the arm at '+p,...gantryWalk(p,1)})),
  {where:'Collins on the arm',...gantryWalk(5,1,walker.pilot)},{where:'Aldrin on the chair',...waitingPose(V(0,1.5,3))},
  {where:'standing',base:M(),pose:stand},...[0,.8,1.6,2.4].map(step=>({where:'on the Moon, step '+step,base:M(),pose:{...walk,step}}))
]
for(const {where,base,pose} of cases)test('no inside of the cloth shows under the arm: '+where,()=>{
  const share=turned(solvePose(base,pose,1),pose.eva)
  assert(share<most,`${(100*share).toFixed(2)} per cent of it`)
})
test('nor as the arms go up, with the backpack and without',()=>{
  for(const eva of [false,true])for(const lift of [0,30,60,90,120]){
    const rig=solvePose(M(),eva?walk:stand,1)
    for(const {k,arm} of rig.limbs){
      // Sideways and forward, from hanging.
      const at=V().setFromMatrixPosition(arm.upper)
      arm.upper.makeRotationX(-lift*.5*DEG).premultiply(M().makeRotationZ(k*(10+lift*.8)*DEG)).setPosition(at)
    }
    const share=turned(rig,eva)
    assert(share<mostRaised,`${eva?'moonwalk':'flight'} suit, arms ${lift} degrees up: ${(100*share).toFixed(2)} per cent of it`)
  }
})
