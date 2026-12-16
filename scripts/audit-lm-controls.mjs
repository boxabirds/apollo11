// Sweep both lunar module control stations with the high-detail meshes.
import assert from 'node:assert/strict'
import {M,V,X,Y,child} from '../src/gpu/geometry.ts'
import {solvePose} from '../src/world/body.ts'
import {jointAngles,stops,shoulderLimit} from '../src/world/handPose.ts'
import {DEG} from '../src/flight/math.ts'
import {handControls} from '../src/world/lmCabin.ts'
import {CabinClearance,pads,cabin} from '../tests/lm-fit.ts'
import layout from '../models/lm-layout.json' with {type:'json'}

// A ray can reach space through either triangular pane. Reject leaks
// around the lower sill or side walls when looking over either shoulder.
function checkEnvelope(){
  const normal=V(...layout.normal).normalize()
  const u=V(1,.184,-(normal.x+.184*normal.y)/normal.z).normalize()
  const v=normal.clone().cross(u)
  const eye=V(layout.eye[0]),zero=eye.clone().sub(V(0,0,layout.distance))
  const p=V(),start=V(),ray=V()
  function throughWindow(from,d,k){
    start.copy(from);start.x*=k
    ray.copy(d);ray.x*=k
    const along=normal.dot(ray)
    if(along>=0)return false
    const t=p.copy(zero).sub(start).dot(normal)/along
    p.copy(start).addScaledVector(ray,t).sub(zero)
    const x=p.dot(u)+layout.neutral[0],y=p.dot(v)+layout.neutral[1]
    return layout.aperture.every(([a,b],j)=>{
      const [c,e]=layout.aperture[(j+1)%3]
      return (c-a)*(y-b)-(e-b)*(x-a)<=.00005
    })
  }
  let probes=0
  for(const delta of [V(),V(-.046,-.018,-.063),V(.046,-.018,-.063)]){
    const from=eye.clone().add(delta)
    for(let e=-89;e<=89;e+=.5)for(let a=-179.5;a<=180;a+=.5){
      const d=V(0,0,-1).applyMatrix4(X(e*DEG)).applyMatrix4(Y(a*DEG))
      if(throughWindow(from,d,1)||throughWindow(from,d,-1))continue
      assert(cabin.some(s=>s.blocks(from,d)),'cabin leak '+[a,e])
      probes++
    }
  }
  console.log('Blocked directions outside apertures',probes)
}
checkEnvelope()

const hz=Number(process.env.HZ||60),seconds=Number(process.env.SECONDS_LM||6)
assert([30,60,120].includes(hz)&&seconds>0)
const stats={},position=m=>V().setFromMatrixPosition(m)
const station=layout.controllers
let checks=0,arms=0,miss=0
for(const x of [layout.eye[0],-layout.eye[0]]){
  const fit=new CabinClearance()
  const base=child(M(),x,-1.682,station.stanceZ,0,Math.PI)
  // Move both stations for this test, including the normally passive LMP.
  // Within the active actuator rates (1.65 and 6 command units per second).
  for(let i=0;i<=hz*seconds;i++){
    const t=i/hz
    const power=.5-.5*Math.cos(t*Math.PI),pitch=Math.sin(1.5*t*Math.PI),roll=Math.cos(1.0*t*Math.PI)
    const controls=handControls(M(),x,power,pitch,roll)
    const pose={step:0,move:0,eva:false,direct:x<0,controls,deckLean:station.lean}
    const rig=solvePose(base,pose,t)
    checks++
    try{
      fit.check(rig,controls,base,i?1/hz:.3,4.5*power)
      if(i===0&&x<0)console.log('Nearest digit samples, mm',pads(rig,controls).map(v=>v.map(d=>+(1000*d).toFixed(3))))
      for(const hand of rig.limbs){
        const c=hand.k>0?controls.left:controls.right
        const gap=V(0,-.093,.049).applyMatrix4(hand.glove).distanceTo(position(c))
        miss=Math.max(miss,gap)
        assert(gap<.0001)
        const a=jointAngles(rig.chest,hand)
        assert(Math.cos(a.elevation)>=shoulderLimit(Math.sin(a.forward))-1e-6)
        assert(a.forward>=-47*DEG&&a.outward>=-35*DEG)
        for(const [key,[lo,hi]] of Object.entries(stops)){
          assert(a[key]>=lo-1e-8&&a[key]<=hi+1e-8,key+' outside stops')
          const span=stats[(hand.k>0?'TTCA ':'ACA ')+key]??=[Infinity,-Infinity]
          span[0]=Math.min(span[0],a[key]/DEG)
          span[1]=Math.max(span[1],a[key]/DEG)
        }
        arms++
      }
    }catch(error){
      console.error({x,t,power,pitch,roll})
      throw error
    }
  }
}
for(const [key,span]of Object.entries(stats))console.log(key,...span.map(v=>v.toFixed(2)))
console.log({hz,checks,arms,maxAnchorErrorMM:+(miss*1000).toFixed(6)})
