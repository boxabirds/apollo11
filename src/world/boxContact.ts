import type {Matrix4} from 'three'
import type {State} from '../flight/state.ts'
import {isCore,job} from '../flight/fieldwork.ts'
import {returnAt} from '../flight/bulk.ts'
import {clamp,smooth} from '../flight/math.ts'
import {child,M,V} from '../gpu/geometry.ts'
// The closed lid's top and half its size, in the box frame (the lid panel
// below), with the glove's thickness above it.
const lidTop=.202+.05,lidHalf=[.2,.11] as const
import {panel} from './gloveContact.ts'
import {origin,pos,phase,grasp,type Actor,type workBox} from './fieldKit.ts'

/** At the bench the cargo occupies the inside of a sample case. Two
 * capsules inscribed in it provide continuous forearm constraints.
 * Finger support vertices contact the case and the moving lid separately.
 * Keep idle arm swing live everywhere else, including the walk to the LM.
 */
export function boxContacts(s:State,kit:ReturnType<typeof workBox>,firstLid:Matrix4|undefined,
  hammer:Matrix4,shaft:Matrix4,tongs:Matrix4,commander?:Actor,pilot?:Actor){
  const {work:id,workAt:t,staging,legacyTransfer}=s.astronaut
  // As the pilot turns away, the free hand passes above the box
  // before returning to a walking swing. Begin while the other hand
  // is withdrawing, so there is no jump across the mission clock.
  if(pilot&&!legacyTransfer){
    const leave=smooth(33.12,34.25,phase(s,job.coreB))*(1-smooth(.733,1.511,s.astronaut.foilTime))
    const depart=smooth(26.228,26.657,s.astronaut.foilTime)*(1-smooth(.926,1.91,phase(s,job.seal)))
    const w=leave+depart
    if(w>0){
      const t=phase(s,job.seal)
      const clear=smooth(.155,.644,t)*(1-smooth(1.237,1.681,t))
      const lower=clear*smooth(.981,1.324,t)
      // Pass the tools palm-down, with the thumb on the far side.
      if(t>.16){
        pilot.pose.palmLeft=V(0,-1,-.0693).transformDirection(pilot.frame)
        pilot.pose.axisWeightLeft=24
      }
      // Tuck the hand inboard of the hammer on the way out. Recover
      // the dynamic gait over the same interval as the free arm.
      if(t>.91){
        pilot.pose.handArc={x:.058,y:.063,z:.089}
        pilot.pose.gaitRelease=1-depart
      }
      // Waiting, the glove rests on the lid of the closed bulk box, the
      // nearest point of it, fingers forward: the old place was in the
      // air above the table, at a height that raised the elbow above the
      // shoulder. Turning away, and passing the tools, it leaves from there.
      const place=pos(pilot.frame,.401-.17*clear+.06*lower,1.29-.088*clear-.173*lower,.255-.042*clear+.096*lower)
      if(depart>0){
        const local=place.clone().applyMatrix4(kit.bulkBox.clone().invert())
        local.set(clamp(local.x,-lidHalf[0],lidHalf[0]),lidTop,clamp(local.z,-lidHalf[1],lidHalf[1]))
        place.lerp(local.applyMatrix4(kit.bulkBox),depart*(1-clear))
      }
      grasp(pilot,false,M(),[place.x,place.y,place.z],V(0,0,1).transformDirection(pilot.frame),w)
      // On the way to the foil, return the free stride and finger
      // curl gradually as the left hand releases the box.
      const leaving=leave>0&&s.astronaut.foilTime>0
      if(leaving)pilot.pose.gaitRelease=1-leave
      pilot.pose.gripLeft=.203+(leaving?.39*(1-w):0)
    }
  }
  // The pilot's glove resting on the bulk box lid keeps its contact with
  // the box between the jobs too, or it would jump as they change.
  const resting=!!pilot&&!legacyTransfer&&smooth(26.228,26.657,s.astronaut.foilTime)*(1-smooth(.926,1.91,phase(s,job.seal)))>0
  if((staging&&!resting)||legacyTransfer||!firstLid)return
  const core=isCore(id)
  const working=!staging&&((id===job.bulk&&t>returnAt+3.05)||core&& (t<5.6||t>23.45)
    ||id===job.tools||id===job.basalt||id===job.seal)
  if(!working&&!resting)return
  for(const actor of [commander,pilot]){
    if(!actor||!working&&actor===commander||id===job.basalt&&actor===commander||id===job.bulk&&actor===pilot)continue
    const foot=origin(actor.frame)
    const d=origin(kit.table).sub(foot)
    if(d.x*d.x+d.z*d.z>1.54**2)continue
    const {pose}=actor
    const guards=pose.guards??=[]
    if(id>=job.tools||resting&&actor===pilot){
      for(const [parent,a,b,r] of [[hammer,0,.391,.0152],[shaft,.012,.582,.0114]] as const){
        guards.push({a:pos(parent,0,a,0),b:pos(parent,0,b,0),r,solid:true})
      }
      guards.push({a:pos(shaft,-.077,.567,0),b:pos(shaft,.077,.567,0),r:.0104,solid:true})
      guards.push({a:pos(shaft,0,.553,0),b:pos(shaft,0,.611,0),r:.014,solid:true})
      if(id===job.seal&&t>2.54){
        if(t>4.3&&t<8.9)(pose.panels??=[]).push(panel(child(tongs,0,.663,0),.007,.007,.05))
        guards.push({a:pos(tongs,0,.058,0),b:pos(tongs,0,.629,0),r:.009,solid:true})
        guards.push({a:pos(tongs,0,.663,-.05),b:pos(tongs,0,.663,.05),r:.007,solid:true})
      }
    }
    for(const [box,lid] of [[kit.box,kit.lid],[kit.bulkBox,firstLid]]){
      const d=origin(box).sub(foot)
      if(d.x*d.x+d.z*d.z>1.29**2)continue
      for(const z of [-.069,.069])guards.push({
        a:pos(box,-.175,.102,z),b:pos(box,.175,.102,z),r:.063,solid:true
      })
      const base=panel(child(box,0,.085,0),.243,.085,.139)
      const top=panel(child(lid,0,.186,0),.24,.016,.135)
      ;(pose.rightPanels??=[]).push(base,top)
      ;(pose.panels??=[]).push(base,top)
    }
  }
}
