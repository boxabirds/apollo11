import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray,type Matrix4,type Vector3} from 'three'
import {M,V,child} from '../src/gpu/geometry.ts'
import {NeckRing,neckBase,nodOf,ringAt} from '../src/world/neckRing.ts'
import {capMesh,headParts,type HeadName} from '../src/world/headMeshes.ts'
import {solvePose} from '../src/world/body.ts'
import {SightMesh} from './sight-line.ts'

const crew:HeadName[]=['commander','lander','pilot'],eyes=.177,chest=M()
const mm=(x:number)=>(1000*x).toFixed(1)+' mm'
// Each man's cap and head, down to the base of the neck.
const worn=crew.map(name=>[name,[
  ...SightMesh.read(capMesh(name)).points.filter(p=>p.y>.03),
  ...SightMesh.read(headParts.get(name)!.near).points.filter((p,i)=>p.y>-.04&&i%2===0)
]] as const)
// The steel and its lining, models/suit.mjs, about the base of the neck.
const bore=.1145,outside=.131,top=.009,foot=-.028
/** How far a point is from the section of the ring, negative inside it. */
const from=(p:Vector3)=>{
  const r=Math.hypot(p.x,p.z),across=Math.max(bore-r,r-outside),along=Math.max(foot-p.y,p.y-top)
  return across>0||along>0?Math.hypot(Math.max(across,0),Math.max(along,0)):Math.max(across,along)
}
const headAt=(nod:number,turn=0)=>child(chest,0,neckBase,0,nod,turn)

test('with the helmet off the ring leans forward as on the portraits',()=>{
  // S69-31741 to 31743: back edge 11 to 31 mm below the eyes, front edge 166 to 186. That includes
  // the lean of the man and the height of the lens; the suit's own share is some 20 degrees.
  const ring=ringAt(chest,0,1),y=(z:number)=>neckBase+eyes-V(0,top,z).applyMatrix4(ring).y
  assert(y(-outside)<.09,'the back edge is '+mm(y(-outside))+' below his eyes')
  assert(y(outside)>.155&&y(outside)<.19,'the front edge is '+mm(y(outside))+' below his eyes')
  const level=ringAt(chest,.3,0)
  assert(level.elements.every((v,i)=>Math.abs(v-child(chest,0,neckBase,0).elements[i])<1e-9),'with the helmet on it is not level')
})
test('no head and no cap touches the leaning ring at any nod or turn they make',()=>{
  // The poses of the three with their suits open, sampled over the flight: nod -.65 to .45 rad, turn
  // up to .31. In Eagle after the walk Armstrong turns .6 with his head nearly level.
  const poses=[-.65,-.5,-.35,-.2,-.05,.1,.25,.35,.45].flatMap(nod=>[-.35,0,.35].map(turn=>[nod,turn]))
  poses.push([.1,.65],[.1,-.65],[.04,.6],[.04,-.6])
  for(const [name,points] of worn)for(const [nod,turn] of poses){
    const to=ringAt(chest,nod,1).clone().invert().multiply(headAt(nod,turn)),p=V()
    let least=1
    for(const q of points)least=Math.min(least,from(p.copy(q).applyMatrix4(to)))
    assert(least>.001,`${name}, nod ${nod}, turn ${turn}: ${mm(least)} from the ring`)
  }
})
test('the helmet clears cap and head all the while the ring turns under it',()=>{
  // It goes on with the ring still leaning. Inside of models/pressure.mjs bubble, less 2 mm of shell.
  const middle=V(0,.149,.019),half=V(.184,.197,.209)
  for(const [name,points] of worn)for(const nod of [.36,.43,.45])for(const soft of [0,.25,.5,.75,1]){
    const to=ringAt(chest,nod,soft).clone().invert().multiply(headAt(nod)),p=V()
    for(const q of points)if(q.y>.07)assert(p.copy(q).applyMatrix4(to).sub(middle).divide(half).length()<1,`${name} touches the bubble at ${q.toArray().map(mm)}, ring at ${soft}`)
  }
})
test('the ring turns smoothly when a helmet goes on or comes off, at any speed of the flight',()=>{
  const ring=new NeckRing(),head=headAt(.43),back=V(0,top,-outside),dt=1/60
  let clock=5,was=back.clone().applyMatrix4(ring.update(chest,head,true,clock)),fastest=0
  const level=was.clone(),run=(sealed:boolean)=>{
    for(let i=0;i<180;i++){
      const now=back.clone().applyMatrix4(ring.update(chest,head,sealed,clock+=dt))
      fastest=Math.max(fastest,now.distanceTo(was));was=now
    }
  }
  run(false);assert(was.y-level.y>.07,'it did not lean')
  run(true);assert(was.distanceTo(level)<1e-6,'it did not come back level')
  assert(fastest<.003,'it jumps '+mm(fastest)+' in a frame')
  // A nod carries it along without a jump either.
  let before:Vector3|undefined
  for(let nod=-.7;nod<.7;nod+=.005){
    const now=back.clone().applyMatrix4(ringAt(chest,nod,1))
    assert(!before||now.distanceTo(before)<.003,'it jumps at a nod of '+nod.toFixed(2));before=now
  }
  // After a jump of the flight nothing is under way.
  assert(back.clone().applyMatrix4(ring.update(chest,head,false,clock+60)).y-level.y>.07)
  assert(Math.abs(nodOf(chest,headAt(.31,.2))-.31)<1e-9)
})
test('cloth closes the way from the shoulders to the ring, and none of it shows while the ring is level',()=>{
  const suit=SightMesh.read('padTorso'),ring=SightMesh.read('padRing')
  const hit=(at:Matrix4,p:Vector3,way:Vector3)=>{
    const back=at.clone().invert(),h=ring.firstHit(new Ray(p.clone(),way.clone()).applyMatrix4(back))
    return h?.applyMatrix4(at)
  }
  for(const nod of [-.1,.1,.43]){
    const at=ringAt(chest,nod,1)
    for(let b=0;b<2*Math.PI;b+=Math.PI/12){
      // Down the outside of the ring, towards the neck, until the suit itself begins.
      const out=V(Math.sin(b),0,Math.cos(b)),edge=V(outside*Math.sin(b),foot,outside*Math.cos(b)).applyMatrix4(at)
      for(let y=edge.y;y>.602;y-=.006)assert(hit(at,V(0,y,0).addScaledVector(out,.4),out.clone().negate()),`one sees in under the ring at ${b.toFixed(2)}, ${mm(edge.y-y)} below it`)
    }
  }
  const level=ringAt(chest,0,0)
  for(let b=0;b<2*Math.PI;b+=Math.PI/12)for(let y=.53;y<.594;y+=.008){
    const out=V(Math.sin(b),0,Math.cos(b)),ray=new Ray(V(0,y,0).addScaledVector(out,.4),out.clone().negate()),cloth=hit(level,ray.origin,ray.direction),cover=suit.firstHit(ray)
    assert(!cloth||cover&&cover.distanceTo(ray.origin)<cloth.distanceTo(ray.origin),`the cloth of the ring shows through the shoulders at ${b.toFixed(2)}, ${mm(y)}`)
  }
})
test('the leaning ring clears the headrest of the couch',()=>{
  const couch=SightMesh.read('couch'),ring=SightMesh.read('padRing')
  for(let clock=0;clock<12;clock+=2)for(const centerSeat of [false,true]){
    const p=solvePose(M(),{step:0,move:0,eva:false,seated:true,centerSeat},clock),at=ringAt(p.chest,nodOf(p.chest,p.helmet),1),middle=V().applyMatrix4(at)
    for(const q of ring.points){
      if(q.y<foot)continue // the cloth gives way
      const point=q.clone().applyMatrix4(at),way=point.clone().sub(middle),far=way.length(),hit=couch.firstHit(new Ray(middle.clone(),way.normalize()))
      assert(!hit||hit.distanceTo(middle)>far,'the ring is in the couch at '+q.toArray().map(mm))
    }
  }
})
test('the ring is slim, with its latch in front and a lever at the wearer’s left',()=>{
  // KSC-69PC-347. How far out the steel or the latch reaches at a bearing, above the cloth.
  const ring=SightMesh.read('padRing'),reach=(degrees:number)=>{
    const b=degrees*Math.PI/180,out=V(Math.sin(b),0,Math.cos(b))
    return Math.max(...[-.003,0,.003].map(y=>{const h=ring.firstHit(new Ray(V(0,y,0).addScaledVector(out,.4),out.clone().negate()));return h?Math.hypot(h.x,h.z):0}))
  }
  for(const b of [40,-40,-72,130,180])assert(Math.abs(reach(b)-outside)<.002,'it is '+mm(reach(b))+' wide at '+b)
  assert(reach(0)>outside+.008,'no latch in front')
  assert(reach(72)>outside+.006,'no lever at his left')
})
test('the moonwalk suit wears the same slim ring, and the cover of the helmet hides none of it by touching it',()=>{
  const suit=SightMesh.read('torso'),slim=SightMesh.read('padRing'),cover=SightMesh.read('helmet')
  const walk=suit.points.filter(p=>p.y>neckBase-.02&&Math.hypot(p.x,p.z)>.11)
  const reach=(ring:SightMesh,bearing:number,y:number)=>{
    const out=V(Math.sin(bearing),0,Math.cos(bearing)),h=ring.firstHit(new Ray(V(0,y,0).addScaledVector(out,.4),out.clone().negate()))
    return h?Math.hypot(h.x,h.z):0
  }
  for(const y of [-.006,-.002,.002,.005,.0075])for(let k=2;k<23;k++){ // the latch in front is tucked in
    const b=k*Math.PI/12,[a,c]=[reach(suit,b,neckBase+y),reach(slim,b,y)]
    assert(Math.abs(a-c)<.0005,`at ${b.toFixed(2)}, ${mm(y)}: ${mm(a)} on the moonwalk suit, ${mm(c)} on the other`)
  }
  // The latch and the lever stand out furthest: the skirt of the outer helmet hangs round them.
  for(const p of walk){
    const out=V(p.x,0,p.z).normalize(),y=p.y-neckBase,skirt=cover.firstHit(new Ray(V(0,y,0).addScaledVector(out,.3),out.clone().negate()))
    if(y<-.005||!skirt)continue
    assert(Math.hypot(p.x,p.z)<Math.hypot(skirt.x,skirt.z),'it comes through the skirt at '+[p.x,y,p.z].map(mm))
  }
})
test('the ring of the pressure helmet is no thicker than the one it locks to, and the dome narrows into it',()=>{
  // S69-31742 and KSC-69PC-347: two slim rings on each other, the dome standing inside the upper one.
  const helmet=SightMesh.read('pressureHelmet'),dome=SightMesh.read('bubble')
  const metal=helmet.points.filter(p=>p.y<.026)
  const [low,high]=[Math.min(...metal.map(p=>p.y)),Math.max(...metal.map(p=>p.y))],wide=Math.max(...metal.map(p=>Math.hypot(p.x,p.z)))
  assert(low>=top-1e-4&&low<top+.002,'it does not sit on the ring of the suit: '+mm(low-top))
  assert(high-low<.0145&&wide<outside+.003,`it is ${mm(high-low)} high and reaches ${mm(wide)} out`)
  for(let k=0;k<16;k++){
    const b=k*Math.PI/8,out=V(Math.sin(b),0,Math.cos(b)),hit=dome.firstHit(new Ray(V(0,.0205,0).addScaledVector(out,.4),out.clone().negate()))!
    assert(Math.hypot(hit.x,hit.z)<wide,'the dome stands '+mm(Math.hypot(hit.x,hit.z)-wide)+' outside its ring at '+b.toFixed(1))
  }
})
test('the feed port goes through the dome low at his left, as on the launch morning',()=>{
  // KSC-69PC-347, measured against the ring: some 76 mm above it, 73 degrees round from the front.
  const port=SightMesh.read('pressureHelmet').points.filter(p=>p.y>.045&&p.x>.12),dome=SightMesh.read('bubble')
  const middle=port.reduce((m,p)=>m.addScaledVector(p,1/port.length),V())
  assert(Math.abs(middle.y-.076)<.015,'it is '+mm(middle.y)+' above the ring')
  assert(Math.abs(Math.atan2(middle.x,middle.z)*180/Math.PI-73)<10,'it is '+(Math.atan2(middle.x,middle.z)*180/Math.PI).toFixed(0)+' degrees round')
  const through=port.map(p=>{const out=V(p.x,0,p.z).normalize(),h=dome.firstHit(new Ray(V(0,p.y,0).addScaledVector(out,.4),out.clone().negate()))!;return Math.hypot(p.x,p.z)-Math.hypot(h.x,h.z)})
  assert(Math.min(...through)<-.006&&Math.max(...through)>.018,'it does not go through the glass')
  assert(Math.min(...through)>-.018,'the cap is inside the dome')
})
