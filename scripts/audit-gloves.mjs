// Reproduce the animated hand audit on the same state and contacts as
// the playable assisted EVA. Run with node --import tsx scripts/audit-gloves.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {job,strokesAt,pullAt} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead,assistant,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {jointAngles,stops} from '../src/world/handPose.ts'
import glove from '../src/data/glove.json' with {type:'json'}

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const hz=Number(process.env.HZ||60),dt=1/hz,degrees=x=>x*180/Math.PI
const last=[],turn=[],axes=[]
const up=x=>V(0,1).transformDirection(x)
const pos=x=>V().setFromMatrixPosition(x)
// A box enclosing the chest-mounted remote control unit, including the
// projecting switches. A centre-to-box metric is useful for catching a
// deep overlap but does not guarantee individual hose/cloth clearance.
const panel=p=>Math.hypot(Math.max(0,Math.abs(p.x)-.151),
  Math.max(0,Math.abs(p.y-.423)-.103),Math.max(0,Math.abs(p.z-.246)-.086))
let anchor=0,adjust=0,flexion=0,minPalm=Infinity,minWrist=Infinity
const signedAngles={roll:[Infinity,-Infinity],flexion:[Infinity,-Infinity],radial:[Infinity,-Infinity]}
for(let i=0;i<hz*1500&&s.phase==='eva';i++){
  if(s.hold||i%Math.round(hz/2)===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
  m.step(dt)
  if(s.phase!=='eva')break
  const actor=lead(s),buddy=assistant(s)
  f.clock=s.age
  equipment(s,f,actor,buddy)
  seismicStation(s,f,buddy)
  for(const [id,member] of [actor,buddy].entries()){
    if(!member){last[id]=undefined;continue}
    const {frame,pose}=member
    const rig=solvePose(frame,pose,s.age,last[id],dt)
    for(const [j,limb] of rig.limbs.entries()){
      const {k,glove:g,wrist,curl,contactOffset}=limb
      const axis=k<0?pose.rightAxis:pose.leftAxis,grip=k<0?pose.right:pose.left
      const reach=(k<0?pose.reachRight:pose.reachLeft)??1
      if(!axis||!grip||reach<.999||curl<=.995)continue
      const p=V(...glove.anchor).applyMatrix4(g)
      if(reach>=.9999){
        const target=contactOffset?grip.clone().add(contactOffset):grip
        anchor=Math.max(anchor,p.distanceTo(target))
        adjust=Math.max(adjust,contactOffset?.length()??0)
      }
      const angles=jointAngles(rig.chest,limb)
      for(const [key,bounds] of Object.entries(signedAngles)){
        bounds[0]=Math.min(bounds[0],angles[key])
        bounds[1]=Math.max(bounds[1],angles[key])
      }
      flexion=Math.max(flexion,up(g).angleTo(up(wrist)))
      const signed=k<0?pose.signedRight:pose.signedLeft
      const dot=V(1).transformDirection(g).dot(axis.clone().normalize())
      axes.push(degrees(Math.acos(Math.max(-1,Math.min(1,signed?dot:Math.abs(dot))))))
      if(last[id]){
        const q=g.clone().invert().multiply(last[id].limbs[j].glove).elements
        turn.push(degrees(Math.acos(Math.min(1,Math.max(-1,(q[0]+q[5]+q[10]-1)/2)))))
      }
      if(id===1&&k<0&&(a.work===job.coreA||a.work===job.coreB)&&a.workAt>=strokesAt&&a.workAt<=pullAt){
        const inv=rig.chest.clone().invert()
        minPalm=Math.min(minPalm,panel(p.applyMatrix4(inv)))
        minWrist=Math.min(minWrist,panel(pos(wrist).applyMatrix4(inv)))
      }
    }
    last[id]=rig
  }
}
assert.equal(s.phase,'return')
assert(axes.length>500*hz&&anchor<.001)
for(const [key,[low,high]] of Object.entries(signedAngles)){
  assert(low>=stops[key][0]-1e-6&&high<=stops[key][1]+1e-6,key+' exceeds stop')
}
assert(Number.isFinite(minPalm)&&Number.isFinite(minWrist))
assert(minPalm>.1&&minWrist>.075,'hammer grip clearance '+minPalm+' / '+minWrist)
const stats=measurements=>{
  measurements.sort((a,b)=>a-b)
  return {p95:measurements[Math.floor(measurements.length*.95)],peak:measurements.at(-1)}
}
console.log(JSON.stringify({hz,closed:axes.length,withinThreeDegrees:axes.filter(x=>x<3).length,
  anchorErrorMetres:anchor,panelAdjustmentMetres:adjust,
  degrees:Object.fromEntries(Object.entries(signedAngles).map(([key,range])=>[key,range.map(degrees)])),
  wristAngle:degrees(flexion),turnDegreesPerTick:stats(turn),
  axisErrorDegrees:stats(axes),chestPanelClearanceMetres:{palm:minPalm,wrist:minWrist}},null,2))
