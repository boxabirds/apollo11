import {V,M,type Frame} from '../gpu/geometry.ts'
import type {State} from '../flight/state.ts'
import {dataCamera} from '../flight/dataCamera.ts'
import {block,locate} from './contactGeometry.ts'
import {assemble,boxMass} from './handLoad.ts'
import {cameraFrame,cameraGrip,leftGrip,chestMount,cameraOnTable,magazineBehind} from './dataCamera.ts'
import {cameraHulls} from './cameraContact.ts'
import {station} from './fieldKit.ts'
import {instance,pickup,displace,type Hands,type Operators,type Bench} from './handling.ts'
import {passingOver} from '../flight/inspection.ts'
import type {HandSpace} from './handSpace.ts'
import type {Support} from './workpiece.ts'

// Apollo 11 LM stowage list (ALSJ WOTM, Imagery Weights). Camera,
// 60 mm lens with filter, and trigger. The bracket stays on the RCU.
// Use the component bounding boxes to approximate the principal moments.
const housing=assemble(
  boxMass(1.406,.094,.13,.108,V(0,-.019,.006)),
  boxMass(.907,.082,.082,.084,V(0,0,.094)),
  boxMass(.318,.033,.149,.048,V(0,-.158,.018))
)
const loaded=assemble(housing,boxMass(.635,.09,.088,.07,V(0,-.006,-magazineBehind)))
const camera={name:'camera',mass:loaded,parts:cameraHulls}
const empty={name:'camera',mass:housing,parts:cameraHulls.filter((_,i)=>i!==1)}
// The shoe bears on the MESA crossbar. The trigger and brace have
// to pass on opposite sides of the bar, even before the latch catches.
const crossbar=[block(.835,.0155,.021,M(-.115,.01,-.13))]
const onTable=['filmBody','filmBack','filmSnap','filmLock']
/** One Hasselblad, whether it is on the conveyor, on a bracket, on the
 * rail, or shared. A change of photographer is not a change of body. */
export function cameraWork(bench:Bench,s:State,f:Frame,crew:Operators,rigs:Hands,space:HandSpace){
  const id=crew.findIndex(a=>a?.pose.camera)
  const c=crew[id]?.pose.camera,rig=rigs[id]
  const aim=c&&rig?cameraFrame(c,rig.chest,rig.limbs):instance(f,'filmBody')
  if(!aim)return
  const hands=[]
  for(const [j,a] of crew.entries()){
    if((a?.pose.cameraGrips??0)&1)hands.push({...pickup(rigs,2*j,V(...cameraGrip),V(0,1),.022),lever:true,torque:7.4})
    if((a?.pose.cameraGrips??0)&2)hands.push({...pickup(rigs,2*j+1,V(...leftGrip),V(0,1),.036),torque:5.5})
  }
  const plan=dataCamera(s)
  const chest=(j:number)=>({key:'chest'+j,at:chestMount(rigs[j]!.chest),range:.029,angle:.165})
  const line={key:'strap',at:c?.other??aim},rail={key:'rail',at:cameraOnTable(station(s)),range:.016,angle:.116}
  let support:Support|undefined
  if(!c)support=plan.to==='line'?line:rail
  else if(c.mount>=.972&&rig)support=chest(id)
  else if(plan.to==='table'&&c.mount===0&&c.other?.equals(rail.at))support=rail
  else if(c.held<.015&&c.mount===0&&plan.from!=='pilot')support=plan.from==='line'?line:rail
  if(plan.to==='table'||plan.from==='table')space.replace({name:'table rail',base:station(s),parts:crossbar})
  const old=bench.items.get(camera.name)?.stand
  const owner=old?.key==='chest1'?1:0
  const source=old?.key.startsWith('chest')&&rigs[owner]?chest(owner):undefined
  const separate=!!bench.get('magazine')
  const parts=separate?empty.parts:cameraHulls
  const load=bench.run(separate?empty:camera,{aim,hands,support,source,rides:passingOver(s),ignore:name=>name.startsWith('camera ')},space)
  const body=load.frame
  space.replace({name:'camera',base:body,parts})
  // The housing can lag behind the turning glove. The finger limits
  // follow the rigid camera through removal, carriage and release.
  for(const grip of hands){
    const g=grip.hand
    if(!g)continue
    if('faces' in g)g.faces=parts.map(h=>locate(h,body))
    if(!(grip.id&1)&&'shaft' in g)g.shaft={
      a:V(0,-.229,.017).applyMatrix4(body),b:V(0,-.111,.017).applyMatrix4(body),r:.021
    }
  }
  if(c)c.physical=body
  else if(!load.stand||load.stand.key!==support?.key)displace(f,aim,body,separate?[onTable[0]]:onTable)
  for(const [j,a] of crew.entries())if(a&&j!==id&&rigs[j]&&
    V().setFromMatrixPosition(body).distanceToSquared(V().setFromMatrixPosition(rigs[j]!.chest))<1.25**2){
    a.pose.nearCameras=[body]
  }
  return {load,aim,support}
}
