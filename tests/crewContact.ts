import {Quaternion,Vector3} from 'three'
import {body} from '../src/flight/locomotion.ts'
import {shell as suitShell} from '../src/world/armature.ts'

// How deep one man's arms and hands are in the other man, or their legs in each other.
// Measured on the bones as drawn, apart from the solver that placed them: capsules for the
// limbs, and for the trunk the shell that a man's own arms keep clear of.
/** A man: the joints of tests/jointTrace.ts, his chest, and the turn of his gloves and bones. */
export type Traced={points:Vector3[],chest:Quaternion,gloves:Quaternion[],bones:Quaternion[]}
type Capsule={a:Vector3,b:Vector3,r:number}
// m: the girths of a suited man in src/world/astronaut.ts.
const sleeve=.066,cuff=.052,palm=.042,thigh=.088,shin=.066,pocketHalf=.055
const palmFrom=-.02,palmTo=-.11,palmOut=.02 // along the glove from the wrist
const pocketLow=.29,pocketHigh=.08,pocketSide=.2,pocketAhead=.07 // from the hip, on his left thigh
const samples=5
const joint={chest:1,shoulder:[3,9],elbow:[4,10],wrist:[5,11],knee:[7,13],foot:[8,14]}
const thighBone=[3,8]
const between=(c:Capsule,t:number)=>c.a.clone().lerp(c.b,t)
function apart(p:Capsule,q:Capsule){
  const u=p.b.clone().sub(p.a),v=q.b.clone().sub(q.a),w=p.a.clone().sub(q.a)
  const a=u.dot(u),b=u.dot(v),c=v.dot(v),d=u.dot(w),e=v.dot(w),n=a*c-b*b,cut=(x:number)=>Math.min(1,Math.max(0,x))
  let s=n>1e-9?cut((b*e-c*d)/n):0
  const t=cut((b*s+e)/c)
  s=cut((b*t-d)/a)
  return between(p,s).distanceTo(between(q,t))
}
const arms=(m:Traced)=>[0,1].flatMap(i=>{
  const at=(k:number[])=>m.points[k[i]],w=at(joint.wrist),g=(y:number)=>new Vector3(0,y,palmOut).applyQuaternion(m.gloves[i]).add(w)
  return [{a:at(joint.shoulder).clone().lerp(at(joint.elbow),.5),b:at(joint.elbow),r:sleeve},{a:at(joint.elbow),b:w,r:cuff},{a:g(palmFrom),b:g(palmTo),r:palm}]
})
const legs=(m:Traced)=>[0,1].flatMap(i=>{
  const knee=m.points[joint.knee[i]],way=(x:number,y:number,z=0)=>new Vector3(x,y,z).applyQuaternion(m.bones[thighBone[i]])
  const hip=knee.clone().sub(way(0,-body.thigh))
  const parts:Capsule[]=[{a:hip.clone().lerp(knee,.3),b:knee,r:thigh},{a:knee,b:m.points[joint.foot[i]],r:shin}]
  // The strap-on pocket on the left thigh.
  if(i)parts.push({a:hip.clone().add(way(pocketSide,-pocketHigh,pocketAhead)),b:hip.clone().add(way(pocketSide,-pocketLow,pocketAhead)),r:pocketHalf})
  return parts
})
const deepest=(p:Capsule[],q:Capsule[])=>Math.max(...p.flatMap(a=>q.map(b=>a.r+b.r-apart(a,b))))
function inTrunk(parts:Capsule[],m:Traced){
  const back=m.chest.clone().invert(),p=new Vector3()
  let most=-Infinity
  for(const c of parts)for(let i=0;i<=samples;i++)
    most=Math.max(most,c.r-suitShell(p.copy(c.a).lerp(c.b,i/samples).sub(m.points[joint.chest]).applyQuaternion(back)))
  return most
}
/** Depths in m; below 0 they are clear of each other. */
export function crewContact(a:Traced,b:Traced){
  const [A,B,P,Q]=[arms(a),arms(b),legs(a),legs(b)]
  return {arms:deepest(A,B),trunk:Math.max(inTrunk(A,b),inTrunk(B,a)),legs:Math.max(deepest(A,Q),deepest(B,P)),strides:deepest(P,Q)}
}
