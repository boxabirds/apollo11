import glove from '../data/glove.json' with {type:'json'}
import {handMatrices,gripSeat} from './glove.ts'
import type {Matrix4,Vector3} from 'three'
import {V} from '../gpu/geometry.ts'
import {locate,tubeBetween,type ContactQuery,type Solid} from './contactGeometry.ts'

export type Surroundings={shapes:Solid[],query:ContactQuery}
// At the open end of the glove the 52 mm heel swings through this
// envelope about the pressure point. Leave room to turn before closing.
export const pivotClearance=V(...gripSeat()).distanceTo(V(.008,-.012,0))+.052
export const palmParts=[
  tubeBetween(V(0,-.034,.006),V(0,-.107,.006),.044),
  tubeBetween(V(-.023,-.139,.014),V(.023,-.139,.014),.021)
]
export function sleeveParts(elbow:Vector3,wrist:Vector3){
  const taper=wrist.clone().lerp(elbow,.42)
  return [tubeBetween(elbow,taper,.052),tubeBetween(taper,wrist.clone().lerp(elbow,.075),.041)]
}

/** A collision changes the reach itself. Return the separating movement
 * to the arm solver so that the elbow, wrist and fingers all follow it. */
export function interference({shapes,query}:Surroundings,arm:{glove:Matrix4,wrist:Matrix4,arm:{lower:Matrix4}}){
  const wrist=V().setFromMatrixPosition(arm.wrist),elbow=V().setFromMatrixPosition(arm.arm.lower)
  const samples=palmParts.map(f=>locate(f,arm.glove))
  for(const f of sleeveParts(elbow,wrist))samples.push(locate(f))
  let depth=0
  const push=V()
  for(const a of samples)for(const b of shapes){
    if(a.center.distanceToSquared(b.center)>(a.reach+b.reach)**2)continue
    const hit=query(a,b)
    if(!hit||hit.depth<=depth)continue
    depth=hit.depth
    push.copy(hit.normal).multiplyScalar(depth+.001)
  }
  return {depth,push}
}

/** Per-link pad volumes, only for work close enough to touch a glove.
 * They follow the exact opposition and flexion used for skinning. */
export function fingerParts(hand:Parameters<typeof handMatrices>[0]){
  const m=handMatrices(hand),result:Solid[]=[]
  for(let i=0;i<glove.fingers.length;i++){
    const {segments,base,radius}=glove.fingers[i]
    let y=base[1],last:Vector3|undefined
    for(let j=0;j<=segments.length;j++){
      const p=V(base[0],y,base[2]).applyMatrix4(m[2+4*i+j])
      p.x*=-hand.k
      p.applyMatrix4(hand.glove)
      if(last)result.push(locate(tubeBetween(last,p,radius)))
      last=p
      if(j<segments.length)y-=segments[j]
    }
  }
  return result
}
