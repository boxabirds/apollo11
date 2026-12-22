import type {Vector3} from 'three'
import {clamp,mix} from '../flight/math.ts'
import {V} from '../gpu/geometry.ts'
import {utilitySurfaces} from './utilityWork.ts'
import {utility} from './stereoParts.ts'
import {solveTrunk} from './body.ts'
import {suitShell,hoseGap,couplings} from './suitContact.ts'
import {cameraHulls} from './cameraContact.ts'
import {chestMount} from './dataCamera.ts'
import {tubeBetween,locate,proximity,type Solid} from './contactGeometry.ts'
import {pos,type Actor} from './fieldKit.ts'
import type {Control} from './handling.ts'

// Reserve clearance for the distance travelled by a swinging load
// between two posture searches. Narrow-phase contacts use the skin.
const clear=0.044
const envelope=suitShell.map(f=>{
  const s=f.shape
  return s.kind==='box'?{at:f.at,shape:{...s,x:s.x+clear,y:s.y+clear,z:s.z+clear}}:f
})
type Target={point:Vector3,left?:boolean,radius?:number}

/** Choose a reachable stance before solving the joints. A second grip
 * competes for the same trunk. Evaluate the actual chest bracket at each
 * candidate, so changing the equipment moves the astronaut's shoulders.
 * Foot placement and the joint stops still belong to the suit solver. */
export class WorkStance{
  constructor(private pilot=false){}
  private bend=0
  private side=0
  private back=0
  private goal?:number[]
  private elapsed=0
  fit({bench,space}:Control,actor:Actor,targets:Target[],surfaces:Solid[],weight=1){
    const {pose}=actor
    const before=[pose.reach??0,pose.crouch??0,pose.shift??0,pose.trunkYaw??0,pose.deckSetback??0,pose.deckLean??0]
    const set=(b:number,s:number,d:number)=>{
      pose.reach=b*.9
      pose.crouch=b*.78
      pose.shift=.085*s
      pose.trunkYaw=.25*s
      pose.deckSetback=before[4]+d
      pose.deckLean=before[5]+d*1.7
    }
    this.elapsed+=bench.dt
    const first=!this.goal
    if(first||this.elapsed>.064){
      this.elapsed=0
      const a=pose.right,b=pose.left
      for(const target of targets)pose[target.left?'left':'right']=target.point
      const prior=this.goal??[pose.reach??0,0,0]
      let win=Infinity
      const out=V()
      const cost=(bend:number,side:number,back=0)=>{
        if(bend<0||bend>1.16||Math.abs(side)>1.11)return
        set(bend,side,back)
        const {chest,legs}=solveTrunk(actor.frame,pose,actor.clock??0)
        const camera=pose.camera?.mount?chestMount(chest):undefined
        let score=.00045*bend*bend+.024*back*back+.021*(prior[2]-back)**2+.00018*side*side+
          .0019*((side-prior[1])**2+(bend-prior[0])**2)
        const kit=envelope.map(shape=>locate(shape,chest))
        for(const shape of couplings)kit.push(locate(shape,chest))
        for(const {hip,leg,ankle} of legs){
          const knee=V().setFromMatrixPosition(leg.lower)
          kit.push(locate(tubeBetween(hip,knee,.118)),locate(tubeBetween(knee,ankle,.104)))
        }
        if(this.pilot){
          const pocket=utility(legs[1].leg.upper,pose.utility??0,chest)
          for(const group of utilitySurfaces(pocket))for(const f of group.parts)
            kit.push(locate(f,group.base))
        }
        const inverse=chest.clone().invert()
        for(const solid of surfaces){
          if(solid.reach>.12)continue
          const gap=hoseGap(out.copy(solid.center).applyMatrix4(inverse))
          score+=4*Math.max(0,solid.reach+.012-gap)**2
        }
        if(camera)for(const shape of cameraHulls)kit.push(locate(shape,camera))
        for(const {point,left,radius=.091} of targets){
          score+=3*Math.max(0,radius-hoseGap(out.copy(point).applyMatrix4(inverse)))**2
          const shoulder=pos(chest,left?.201:-.201,.527,.062)
          const d=shoulder.distanceTo(point)
          score+=Math.max(0,d-.578)**2+Math.max(0,.374-d)**2
          for(const piece of kit){
            const gap=proximity(point,piece,out)
            score+=4*Math.max(0,radius-gap)**2
          }
        }
        for(const piece of kit)for(const solid of surfaces){
          if(piece.center.distanceToSquared(solid.center)>(piece.reach+solid.reach+.02)**2)continue
          const hit=space.query(piece,solid)
          if(hit)score+=9*(hit.depth+.005)**2
        }
        if(score<win){this.goal=[bend,side,back];win=score}
      }
      const [down,over,back]=prior
      cost(down,over,back)
      const row=this.pilot?[0,0.218*.59,0.218]:[0]
      for(const y of [.24,.5,.76,1,1.15])for(const x of [-.94,0,.94])for(const r of row)cost(y,x,r)
      for(const d of [.12,.052]){
        const [y,x,r]=this.goal!
        cost(y-d,x,r);cost(y+d,x,r);cost(y,x-d,r);cost(y,x+d,r)
      }
      pose.right=a;pose.left=b
    }
    const [y,x,r]=this.goal!
    const rate=(d:number,v:number)=>clamp(d*9,-v,v)*bench.dt
    this.bend=first?y:this.bend+rate(y-this.bend,1.5)
    this.side=first?x:this.side+rate(x-this.side,2.7)
    this.back=first?r:this.back+rate(r-this.back,0.55)
    pose.deckSetback=before[4]+this.back*weight
    pose.deckLean=before[5]+this.back*weight*1.7
    pose.reach=mix(before[0],.9*this.bend,weight)
    pose.crouch=mix(before[1],.78*this.bend,weight)
    pose.shift=mix(before[2],.085*this.side,weight)
    pose.trunkYaw=mix(before[3],.25*this.side,weight)
  }
}
