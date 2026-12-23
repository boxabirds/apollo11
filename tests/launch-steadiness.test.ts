import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {retroSmoke} from '../src/world/plumes.ts'

// Two faults seen in a film of the launch, picture against picture: the tower brightened in a single
// picture 3.2 s before liftoff, and the smoke of the first separation was gone from one to the next.
const picture=1/60 // s
const read=(name:string)=>readFileSync('src/gpu/'+name+'.wgsl','utf8')
const surface=read('surface'),effects=read('effects')
const number=(source:string,name:string)=>{
  const found=source.match(new RegExp('const '+name+'=([\\d.]+);'))
  assert(found,name)
  return +found[1]
}
type Uniforms={fire:{w:number},cluster:{w:number},regolith:{w:number},geo:{x:number}}
/** The shaders' own conditions for adding the light of the flames to the launcher and to the ground. */
function lit(){
  const body=surface.match(/^fn flamesLit\(\)->bool\{return (.*);\}$/m)?.[1]
  const conditions=[...(surface+read('capeGround')).matchAll(/if\(([^{]*)\)\{\s*radiance\+=exhaustGlow/g)].map(v=>v[1])
  assert(conditions.length>=3)
  return conditions.map(c=>new Function('g','launchSite','return '+c.replace('flamesLit()','('+body+')')) as (g:Uniforms,launchSite:boolean)=>boolean)
}
/** Light of the flames on the tower through the ignition, one number for each picture (exhaustGlow in surface.wgsl). */
function towerLight(from:number,to:number){
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice),f=new Frame(new Map()),m=Mission.start('count','easy')
  w.shake=false
  const gain=number(surface,'padGlow'),reach=number(surface,'padGlowReach')
  const across=number(surface,'trenchReach'),soft=number(surface,'trenchFireReach'),strength=number(surface,'trenchFire')
  const [onLauncher]=lit().slice(1),tower=V(18,55,0) // m, half way up it, in site axes
  const out:{t:number,light:number}[]=[]
  while(m.s.time<to){
    if(m.s.hold)m.act()
    m.step(picture)
    if(m.s.time<from)continue
    f.reset();w.reset();w.draw(f,m.s,1.6,0)
    const p=f.params,g={fire:{w:f.fire},cluster:{w:p[143]},regolith:{w:p[139]},geo:{x:f.mode}}
    const at=tower.clone().applyMatrix4(f.cloud!.matrix)
    const level=Math.floor(p[139]/8),bearing=p[139]-8*level
    let light=Math.abs(f.fire)*gain/(reach**2+at.distanceToSquared(f.source))
    for(const k of [-1,1]){
      const end=V(p[136]+k*across*Math.cos(bearing),p[137],p[138]+k*across*Math.sin(bearing))
      light+=level*strength/(soft**2+at.distanceToSquared(end))
    }
    out.push({t:m.s.time,light:onLauncher(g,true)?light*f.exposure:0})
  }
  return out
}
test('the light of the flames climbs the launch tower with the fire, and never arrives in one picture',()=>{
  const seen=towerLight(-7,0),full=Math.max(...seen.map(v=>v.light))
  assert(full>1)
  const steps=seen.slice(1).map((v,i)=>({t:v.t,change:(v.light-seen[i].light)/full}))
  const worst=steps.reduce((a,b)=>Math.abs(b.change)>Math.abs(a.change)?b:a)
  // The flames themselves flicker by up to an eighth from one picture to the next (flameFlicker).
  assert(Math.abs(worst.change)<.125,`the tower changes by ${(worst.change*100).toFixed(0)}% of its light in the picture at ${worst.t.toFixed(2)} s`)
  // The trench has been burning since the first flash (S-4655), so the tower is lit before the engines push.
  assert(seen.find(v=>v.t>-4.5)!.light>.2*full)
  assert.equal(seen[0].light,0)
})
test('the smoke of the first separation thins until it cannot be seen before it is gone',()=>{
  const depth=+effects.match(/exp\(-([\d.]+)\*depth\)/)![1]
  const f=new Frame(new Map())
  const brightness:number[]=[]
  for(let since=picture;since<5.5;since+=picture){
    f.reset();f.cam.eye.set(0,0,400);f.cam.target.set(0,0,0);f.cam.build(1.6)
    retroSmoke(f,M(),since)
    let clear=1
    for(let i=0;i<f.particles;i++)clear*=Math.exp(-depth*f.effects[i*20+3])
    brightness.push((1.25*(1-clear))**(1/2.2)) // as it shows on a screen, 1 for white, where all of it overlaps
  }
  const peak=Math.max(...brightness),top=brightness.indexOf(peak)
  assert(peak>.9)
  assert.equal(brightness.at(-1),0)
  // It is a full cloud for the first two seconds and still plain to see at three (S69-39957, S69-39958).
  assert(brightness[2/picture-1]>.85*peak&&brightness[3/picture-1]>.5*peak)
  const worst=Math.max(...brightness.slice(top+1).map((v,i)=>brightness[top+i]-v))
  assert(worst<.035,`the smoke loses ${(worst*100).toFixed(0)}% of white in one picture`)
  // Half its brightness goes over more than a second, not at the very end.
  const below=(level:number)=>brightness.findIndex((v,i)=>i>top&&v<level*peak)*picture
  assert(below(.05)-below(.5)>.6,'the last half goes in '+(below(.05)-below(.5)).toFixed(2)+' s')
})
