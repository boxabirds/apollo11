import {saluteTime} from '../src/flight/mobility.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {angle,DEG} from '../src/flight/math.ts'
import {tvSite} from '../src/flight/television.ts'
import {photoAt,planted,ceremonyEnd} from '../src/flight/ceremony.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {jointAngles,shoulderLimit,stops} from '../src/world/handPose.ts'
import {chestMount} from '../src/world/dataCamera.ts'

// E44 and E25 of the realism audit: the photographed salute at the flag
// (AS11-40-5874 and 5875) and the President's call, both men by the flag
// facing the television camera (Lunar Surface Journal 110:11 to 110:18:31).
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const dt=1/30

function flagJob(){
  const m=Mission.field('flag','easy'),s=m.s,a=s.astronaut,f=new Frame(meshes as never)
  m.setAutoPlay(true)
  const rows:{t:number,time:number,work:number,flag:boolean,lead:Actor,pilot:Actor,a:typeof a}[]=[]
  type Actor=ReturnType<typeof lead>
  let left:Skeleton|undefined,last:Skeleton|undefined
  const bad:string[]=[]
  for(let i=0;i<400000&&a.done<job.bulk;i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    if(a.work===job.bulk&&a.mobility?.stage==='scuff')break
    const t=saluteTime(a)
    if(t<planted)continue
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)!
    equipment(s,f,cdr,lmp)
    rows.push({t,time:s.time,work:a.work,flag:a.flag,lead:cdr,pilot:lmp,a:{...a}})
    // Inside the suit's limits throughout.
    for(const [who,actor,rig] of [['commander',cdr,left=solvePose(cdr.frame,cdr.pose,s.age,left,dt)],['pilot',lmp,last=solvePose(lmp.frame,lmp.pose,s.age,last,dt)]] as const){
      for(const [j,l] of rig.limbs.entries()){
        const q=jointAngles(rig.chest,l)
        let excess=Math.max(q.elevation-Math.acos(shoulderLimit(Math.sin(q.forward))),-47*DEG-q.forward,-35*DEG-q.outward)
        for(const [name,[lo,hi]] of Object.entries(stops))excess=Math.max(excess,q[name as keyof typeof stops]-hi,lo-q[name as keyof typeof stops])
        if(excess>1e-6)bad.push(who+(j?' left':' right')+' arm at '+t.toFixed(2))
      }
      void actor
    }
  }
  return {rows,bad,a}
}
const local=(a:{flagX:number,flagZ:number,flagYaw:number},p:{x:number,z:number})=>{
  const c=Math.cos(a.flagYaw),h=Math.sin(a.flagYaw),dx=p.x-a.flagX,dz=p.z-a.flagZ
  return {x:c*dx-h*dz,z:h*dx+c*dz}
}
const run=flagJob()

test('the salute and the call bracket the first mobility trial, and the flag stands before them',()=>{
  const {rows,a}=run
  assert.equal(a.done,job.flag)
  assert.equal(a.work,job.bulk)
  assert(rows.length>(ceremonyEnd-planted)/dt*.9,'the ceremony was not played: '+rows.length)
  assert(rows.every(r=>r.flag),'the flag was not standing')
})
test('for AS11-40-5874 and 5875 the pilot salutes on the staff side and the commander photographs him from the north',()=>{
  const {rows}=run
  const at=(t:number)=>rows.reduce((b,r)=>Math.abs(r.t-t)<Math.abs(b.t-t)?r:b)
  const [first,second]=photoAt.map(at)
  for(const r of [first,second]){
    const pilot={x:r.a.partnerX,z:r.a.partnerZ},cdr={x:r.a.x,z:r.a.z},flag={x:r.a.flagX,z:r.a.flagZ}
    const p=local(r.a,pilot)
    assert(p.x< -1&&p.x> -2.2,'the pilot is not on the staff side: '+p.x.toFixed(2))
    // The commander holds the camera up with both gloves.
    assert((r.lead.pose.reachRight??0)>.95&&(r.lead.pose.reachLeft??0)>.95,'no hands on the camera')
    assert(r.lead.pose.camera?.mount===1,'the camera is not on the bracket')
    // The camera points at the pilot.
    const facing=Math.atan2(pilot.x-cdr.x,pilot.z-cdr.z)
    assert(Math.abs(angle(facing-r.a.heading))<12*DEG,'the commander does not face the pilot')
    // Towards the television camera, as the record has him back away.
    const tv=local(r.a,tvSite)
    assert(Math.sign(local(r.a,cdr).z)===Math.sign(tv.z),'the commander is not on the television side')
    void flag
  }
  const gap=(r:typeof first)=>Math.hypot(r.a.x-r.a.partnerX,r.a.z-r.a.partnerZ)
  assert(gap(first)>2.5&&gap(first)<4,'5874 from '+gap(first).toFixed(1)+' m')
  assert(gap(second)>5.6&&gap(second)<6.8,'5875 from '+gap(second).toFixed(1)+' m, the record has 6.2')
  const toFlag=Math.hypot(second.a.x-second.a.flagX,second.a.z-second.a.flagZ)
  assert(toFlag>6.9&&toFlag<8.1,'5875 from '+toFlag.toFixed(1)+' m of the flag, the record has 7.5')
  // The right glove at the brim for 5874.
  assert((first.pilot.pose.reachRight??0)>.95,'the pilot is not saluting for 5874')
})
test('through the President’s call both men stand by the flag facing the television camera, the pilot on the left',()=>{
  const {rows}=run
  const call=rows.filter(r=>r.time>=met(110,16,30)&&r.time<=met(110,18,21))
  assert(call.length>10/dt,'the call was too short: '+call.length)
  for(const r of call){
    const flag={x:r.a.flagX,z:r.a.flagZ}
    for(const [who,p,yaw] of [['pilot',{x:r.a.partnerX,z:r.a.partnerZ},r.a.partnerAngle],['commander',{x:r.a.x,z:r.a.z},r.a.heading]] as const){
      const d=Math.hypot(p.x-flag.x,p.z-flag.z)
      assert(d<3.2,who+' is '+d.toFixed(1)+' m from the flag at '+r.t.toFixed(1))
      const tv=Math.atan2(tvSite.x-p.x,tvSite.z-p.z)
      assert(Math.abs(angle(tv-yaw))<15*DEG,who+' does not face the television camera at '+r.t.toFixed(1))
    }
    // Seen from Eagle, the pilot on the left of the flag and the commander on the right.
    const u=V(flag.x,0,flag.z).normalize(),side=(p:{x:number,z:number})=>(p.x-flag.x)*u.z-(p.z-flag.z)*u.x
    assert(side({x:r.a.partnerX,z:r.a.partnerZ})>.5,'the pilot is not on the left')
    assert(side({x:r.a.x,z:r.a.z})< -.5,'the commander is not on the right')
  }
  // Both salute after "I look forward to that very much, sir", the pilot first.
  const end=rows.filter(r=>r.time>met(110,18,21))
  const first=(who:'pilot'|'lead')=>end.find(r=>(r[who].pose.reachRight??0)>.95&&r[who].pose.right&&r[who].pose.right.y>r[who].frame.elements[13]+1.5)?.t??Infinity
  assert(first('pilot')<first('lead')&&first('lead')<Infinity,'the salutes after the call: '+first('pilot')+' '+first('lead'))
})
test('arms stay inside the suit’s limits through the salute, the pictures and the call',()=>{
  assert.deepEqual(run.bad,[])
  void chestMount
})
