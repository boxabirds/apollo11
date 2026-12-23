import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Ray,type Matrix4} from 'three'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {columns,thermalPattern,waist} from '../src/cloth/suitPattern.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {solvePose,type Pose} from '../src/world/body.ts'
import {gantryWalk,walker} from '../src/world/gantryWalk.ts'
import {waitingPose} from '../src/world/whiteRoomCrew.ts'
import {emblem} from '../src/world/suitPatches.ts'
import {SightMesh} from './sight-line.ts'

// The back of the A7L. NASA photographs of Aldrin's flown suit, Apollo Lunar Surface Journal,
// Aldrinsuit17, 24 and 25: with the flap over the zip closed, one crumpled patch of woven steel
// (Chromel-R) lies right across the upper back. Measured there against the inch-wide tape: about 300 mm
// wide and 180 mm high, its top some 195 mm down the back from the edge of the collar.
// NASA TN D-8093, pp. 13-17: Collins's suit had a lighter cover, without what the backpack needed.
const across=.3,high=.18,down=.195,by=.02 // m, and how nearly
const shader=readFileSync('src/gpu/surface.wgsl','utf8')
const number=(name:string)=>{
  const m=shader.match(new RegExp('const '+name+'(?::f32)?=(-?[\\d.]+);'))
  assert(m,'no '+name+' in surface.wgsl')
  return +m[1]
}
const pattern=thermalPattern(),step=1/30,settle=45
const stand:Pose={step:0,move:0,eva:false,deck:true}
type Case={where:string,base:Matrix4,pose:Pose}
const poses:Case[]=[
  ...[1,3,5,7,9,11,13,14.2,14.8,15.3].map(p=>({where:'on the arm at '+p,...gantryWalk(p,1)})),
  {where:'Collins on the arm',...gantryWalk(4,1,walker.pilot)},{where:'waiting on the chair',...waitingPose(V(0,1.5,3))},
  {where:'in Eagle after the walk',base:M(),pose:{...stand,clothing:'open',look:.5}},
  {where:'on the Moon',base:M(),pose:{step:.3,move:1,eva:true}}
]
function worn(pose:Pose,base=M()){
  const rig=solvePose(base,pose,1),cloth=new PressureCover()
  for(let i=0;i<settle;i++)cloth.update(rig,pose.eva,step,9.8)
  return cloth
}
test('nothing hard in the back of the suit comes through its cloth',()=>{
  const cloth=new SightMesh('cloth',pattern.uv.length,pattern.indices)
  for(const id of ['torso','padTorso']){
    // The upper back between the shoulders, the part that is one flat piece of cloth.
    const back=SightMesh.read(id).points.filter(p=>p.z<-.1&&p.y>.12&&p.y<.55&&Math.abs(p.x)<.17)
    for(const {where,base,pose} of poses){
      if(pose.eva!==(id==='torso'))continue
      const {p}=worn(pose,base)
      cloth.points.forEach((q,i)=>q.set(p[3*i],p[3*i+1],p[3*i+2]));cloth.refit()
      let worst=-Infinity,at=V()
      for(const q of back){
        const hit=cloth.firstHit(new Ray(V(q.x,q.y,-1),V(0,0,1))) // from behind him
        if(hit&&hit.z-q.z>worst){worst=hit.z-q.z;at=q}
      }
      assert(worst<0,`${id} ${where}: ${(worst*1000).toFixed(0)} mm out of the cloth at ${at.toArray().map(x=>x.toFixed(3))}`)
    }
  }
})
test('the steel patch lies on the cloth where the photographs show it, and is their size',()=>{
  const {p}=worn(stand),point=(row:number,column:number)=>V().fromArray(p,3*pattern.coat[row][column])
  // Down the middle of the back, from the edge of the collar.
  const run=[0]
  for(let j=1;j<=waist;j++)run.push(run[j-1]+point(j,0).distanceTo(point(j-1,0)))
  const seat=pattern.coat.length-1,along=(v:number)=>{const j=v*seat,i=Math.floor(j);return run[i]+(j-i)*(run[i+1]-run[i])}
  const top=along(number('steelTop')),foot=along(number('steelFoot')),row=Math.round((number('steelTop')+number('steelFoot'))/2*seat)
  assert(Math.abs(top-down)<by,'top at '+top);assert(Math.abs(foot-top-high)<by,'height '+(foot-top))
  const side=(k:number)=>{const c=number('steelSide')*columns,i=Math.floor(c),at=(n:number)=>point(row,(k*n+columns)%columns);return at(i).lerp(at(i+1),c-i)}
  const wide=side(1).distanceTo(side(-1))
  assert(Math.abs(wide-across)<by,'width '+wide)
})
test('Armstrong and Aldrin wear the patch, and Collins does not',()=>{
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const cover=(name:number)=>{
    const f=new Frame(new Map()),variants:number[]=[]
    f.cloth=(_mesh,_matrix,_grid,_shade,variant=0)=>{variants.push(variant)}
    new CrewMember(device,name).render(f,M(),stand)
    assert.equal(variants.length,1)
    return variants[0]
  }
  const plain=number('plainCover')
  assert.equal(cover(emblem.collins),plain)
  assert.notEqual(cover(emblem.commander),plain);assert.notEqual(cover(emblem.aldrin),plain)
})
