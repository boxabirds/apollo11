import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray} from 'three'
import {V,child,M} from '../src/gpu/geometry.ts'
import {headNames,headParts,type HeadName} from '../src/world/headMeshes.ts'
import {SightMesh} from './sight-line.ts'

// Every neck was squeezed to one tube 118 mm wide so that it would pass a helmet
// ring, and stood in a level collar 190 mm below the eyes.
const crew:HeadName[]=['commander','lander','pilot']
const headAt=.624,eyeAt=.177          // m: the base of the neck above the chest's origin, the eyes above that base
const axis=-.012                      // m, the middle of a neck ahead of that base
const mesh=(name:string)=>SightMesh.read(name)
const near=new Map(headNames.map(name=>[name,mesh(headParts.get(name)!.near)]))
/** Distance from the middle of the neck to its skin at a height and a bearing, 0 ahead. */
const skin=(name:HeadName,y:number,bearing:number)=>{
  const out=V(Math.sin(bearing),0,Math.cos(bearing)),far=.3
  const hit=near.get(name)!.firstHit(new Ray(V(0,y,axis).addScaledVector(out,far),out.clone().negate()))
  assert(hit,name+' has no neck at '+y)
  return hit.sub(V(0,y,axis)).dot(out)
}
/** The highest point of a garment round the neck at a bearing, in the head's frame. */
const rim=(garment:SightMesh,bearing:number,from=.05,to=.12)=>{
  let top={y:-1,r:0}
  for(let r=from;r<=to;r+=.002){
    const p=V(r*Math.sin(bearing),1,axis+r*Math.cos(bearing)),hit=garment.firstHit(new Ray(p,V(0,-1,0)))
    if(hit&&hit.y-headAt>top.y)top={y:hit.y-headAt,r}
  }
  return top
}
const mm=(x:number)=>(1000*x).toFixed(0)+' mm'

test('every neck widens downwards into the shoulders',()=>{
  // From half way down to where the shirt hides it. MakeHuman's own men gain more than half there.
  for(const name of headNames){
    const wide=(y:number)=>skin(name,y,Math.PI/2)+skin(name,y,-Math.PI/2)
    const waist=Math.min(...[.05,.06,.07,.08].map(wide)),foot=wide(0)
    assert(foot>1.25*waist,name+': '+mm(waist)+' at the narrowest and '+mm(foot)+' at the base')
    for(const [low,high] of [[0,.01],[.01,.02],[.02,.03],[.03,.04]])assert(wide(low)>wide(high),name+' is a tube at '+mm(low))
  }
})
test('an open collar stands where the photographs have it',()=>{
  // KSC-69PC-377, a suit technician in profile, scaled by 115 mm from eye to chin: the edge of the
  // collar is 87 mm below his eyes at the nape and 156 mm in front, with 40 mm of neck under the chin.
  const jacket=mesh('jacket'),spread=.02
  for(const [bearing,below] of [[Math.PI,.087],[.35,.156],[-.35,.156]]){
    const {y}=rim(jacket,bearing)
    assert(Math.abs(eyeAt-y-below)<spread,'the collar is '+mm(eyeAt-y)+' below the eyes at '+bearing.toFixed(2)+', the photograph has '+mm(below))
  }
  for(const name of headNames){
    // Up from below, under the point of the chin.
    const chin=near.get(name)!.firstHit(new Ray(V(0,-.2,.085),V(0,1,0)))!.y,seen=chin-rim(jacket,.35).y
    assert(seen>.02&&seen<.06,name+' shows '+mm(seen)+' of neck under his chin')
  }
})
test('an open collar lies round the neck, with no dark gap behind it',()=>{
  const jacket=mesh('jacket')
  for(const name of headNames)for(let k=-5;k<=5;k++){
    const bearing=Math.PI+k*Math.PI/7,{y,r}=rim(jacket,bearing),out=V(Math.sin(bearing),0,Math.cos(bearing))
    assert(r>skin(name,y,bearing)-.004,name+': his neck cuts through the collar at '+bearing.toFixed(2))
    // Outwards from the skin, a finger's breadth below the edge.
    const gap=Math.min(...[.012,.018,.025].map(down=>{
      const from=V(0,y-down,axis).addScaledVector(out,skin(name,y-down,bearing)),at=from.clone();at.y+=headAt
      return jacket.firstHit(new Ray(at,out))?.distanceTo(at)??1
    }))
    assert(gap<.013,name+': no cloth within '+mm(gap)+' of the neck at '+bearing.toFixed(2))
  }
})
test('no plate closes the neck ring of a suit with the helmet off',()=>{
  // Between the neck and the ring one looks down on the garment underneath.
  for(const id of ['padTorso','torso']){
    const suit=mesh(id),ring=rim(suit,Math.PI/2,.11,.14).y
    for(const bearing of [0,1.2,Math.PI/2,2.4,Math.PI,-1.2]){
      const p=V(.108*Math.sin(bearing),1,.108*Math.cos(bearing)),hit=suit.firstHit(new Ray(p,V(0,-1,0)))
      const deep=hit?ring-(hit.y-headAt):1
      assert(deep>.025&&deep<.12,id+': '+mm(deep)+' down from the ring at '+bearing.toFixed(2))
    }
  }
})
test('the crew’s necks clear the helmet ring however they turn',()=>{
  const bore=.142 // m, inside the steel of the pressure helmet's ring (models/pressure.mjs)
  for(const name of crew)for(const yaw of [-.6,0,.6])for(const pitch of [-.4,0,.4]){
    const at=child(M(),0,0,0,pitch,yaw)
    for(let y=-.01;y<=.05;y+=.01)for(let k=0;k<16;k++){
      const b=k*Math.PI/8,r=skin(name,y,b),p=V(r*Math.sin(b),y,axis+r*Math.cos(b)).applyMatrix4(at)
      if(Math.abs(p.y-.01)<.02)assert(Math.hypot(p.x,p.z)<bore,name+' touches the ring at '+[yaw,pitch,b.toFixed(1)])
    }
  }
})
