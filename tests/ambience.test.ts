import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ambienceMix,quietMix,sceneOf,Contacts} from '../src/sound/ambience.ts'
import {freshGame,type Phase} from '../src/flight/state.ts'
import {packsAt,BTU} from '../src/flight/lifeSupport.ts'

const at=(phase:Phase,time=0)=>{const s=freshGame('easy','us');s.phase=phase;s.time=time;return s}
const hms=(h:number,m:number,s=0)=>3600*h+60*m+s
const mixOf=(s:ReturnType<typeof at>,inside=true,busy=false,distance=155)=>ambienceMix(s,inside,busy,distance,quietMix())

test('each view gets its own scene, and outside views in space stay silent',()=>{
  assert.equal(sceneOf(at('eva'),false),'suit')
  assert.equal(sceneOf(at('eva'),true),'suit')
  assert.equal(sceneOf(at('outward'),true),'columbia')
  assert.equal(sceneOf(at('landed'),true),'eagle')
  assert.equal(sceneOf(at('rise'),true),'eagle')
  for(const p of ['outward','landed','orbit','tei','entry'] as const)assert.equal(sceneOf(at(p),false),'none',p)
  assert.equal(sceneOf(at('arm'),false),'pad')
  // Parachutes and the sea keep their own sounds.
  for(const p of ['drogue','mains','splash','complete'] as const)assert.equal(sceneOf(at(p),true),'none',p)
})
test('the pad falls quiet once the engines light',()=>{
  const s=at('count');s.telemetry.thrust=3e7
  assert.equal(sceneOf(s,false),'none')
})
test('Eagle: cabin fan 1 stops before depressurisation; the glycol pump never does',()=>{
  const before=mixOf(at('landed',hms(108,20)))
  const after=mixOf(at('landed',hms(108,23)))
  assert.equal(before.lmCabinFan,1);assert.equal(after.lmCabinFan,0)
  assert.equal(after.lmGlycol,1)
  assert.equal(mixOf(at('return',hms(112,0))).lmCabinFan,1)
})
test('Columbia: cabin fans off from T-1:34 through the climb; machines follow the bus',()=>{
  assert.equal(mixOf(at('arm',-hms(2,0))).cmFans,1)
  assert.equal(mixOf(at('ready',-hms(1,30))).cmFans,0)
  const coast=at('outward',hms(30,0))
  assert.equal(mixOf(coast).cmFans,1)
  coast.power.main=25.2
  assert(Math.abs(mixOf(coast).cmSpeed-.9)<1e-9)
  coast.power.main=0
  const dead=mixOf(coast)
  assert.equal(dead.cmCompressor+dead.cmGlycol+dead.cmFans,0)
})
test('the helmet muffles the cabin at launch and not in the coast',()=>{
  assert.equal(mixOf(at('sic',10)).helmet,1)
  assert.equal(mixOf(at('outward',hms(30,0))).helmet,0)
})
test('breathing in the suit follows the metabolic rate of the life support model',()=>{
  const s=at('eva',hms(109,30))
  s.astronaut.support=packsAt(s.time)
  s.astronaut.support.crew[0].watts=675*BTU/3600
  const rest=mixOf(s,false)
  s.astronaut.support.crew[0].watts=1600*BTU/3600
  const work=mixOf(s,false)
  assert(work.breathHz>rest.breathHz*1.8,'faster')
  assert(work.breath>rest.breath,'deeper')
  assert(Math.abs(rest.breathHz*60-12)<.01)
  assert.equal(rest.plssFan,1);assert.equal(rest.plssPump,1)
  // No cabin machines and no pad air reach a suit in vacuum.
  assert.equal(rest.lmGlycol+rest.cmCompressor+rest.wind+rest.vent,0)
})
test('radio hiss only between calls, and none without a signal',()=>{
  const s=at('outward',hms(30,0))
  assert.equal(mixOf(s).hiss,1)
  assert.equal(mixOf(s,true,true).hiss,0)
  s.signal=false
  assert.equal(mixOf(s).hiss,0)
  assert.equal(mixOf(at('outward',hms(30,0)),false).hiss,0)
})
test('pad: venting is louder close to the rocket, and the open hatch lets the air in',()=>{
  assert(mixOf(at('arm'),false,false,30).vent>mixOf(at('arm'),false,false,400).vent)
  const open=mixOf(at('hatch'),true)
  assert(open.wind>0&&open.air===0)
  const closed=at('ready');closed.hatch=true
  assert.equal(mixOf(closed,true).wind,0)
})
test('only the commander\'s own steps are felt, each once, when the boot lands',()=>{
  const s=at('eva');s.age=10
  const c=new Contacts(),heard:number[]=[]
  const knock=(v:number)=>heard.push(v)
  const print=(time:number,crew:number,impact:number)=>s.astronaut.prints.push({x:0,z:0,yaw:0,foot:1,crew,impact,time})
  print(9,0,.5)
  c.update(s,knock)
  assert.deepEqual(heard,[],'old prints are not replayed')
  print(10.02,0,.8);print(10.03,1,.9);print(10.5,0,.7)
  s.age=10.1;c.update(s,knock)
  assert.deepEqual(heard,[.8],'the pilot is silent; a future print waits')
  s.age=10.6;c.update(s,knock)
  assert.deepEqual(heard,[.8,.7])
  c.update(s,knock)
  assert.deepEqual(heard,[.8,.7])
  // A seek backwards starts again without a burst.
  s.astronaut.prints.length=0;print(3,0,1);s.age=3.5
  c.update(s,knock)
  assert.deepEqual(heard,[.8,.7])
})
