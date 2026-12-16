import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {dwell,request,routine} from '../src/flight/checklist.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral,type Phase} from '../src/flight/state.ts'
import {brief} from '../src/ui/task.ts'
import {axes,computerSteers} from '../src/ui/axes.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const fly=(m:Mission,seconds:number,until:()=>boolean=()=>false)=>{for(let i=0;i<seconds*20&&!until();i++)m.advance(.05,neutral())}

test('a step with nothing to decide shows no prompt and runs by itself',()=>{
  for(const [from,to] of [['loi','capture'],['pdi','brake'],['separate','transpose'],['service','orient']] as [Phase,Phase][])
    for(const level of ['easy','medium','hard'] as const){
      const m=Mission.start(from,level)
      assert(routine(m),from+' '+level)
      assert.equal(brief(m,['Do it','']),undefined)
      // Separation is ordered at once and happens at its recorded time.
      fly(m,60,()=>m.s.phase!==from||m.s.order)
      assert(m.s.phase===to||m.s.order,from+' '+level)
      assert(!m.autoPlay&&!m.s.failure)
    }
})
test('timing the stages and the parachutes stays with the player above Easy',()=>{
  for(const p of ['sic','sii','sivb','ready'] as Phase[]){
    assert(routine(Mission.start(p,'easy')),p)
    for(const level of ['medium','hard'] as const)assert(!routine(Mission.start(p,level)),p+' '+level)
  }
  const m=Mission.start('final','hard')
  assert(!routine(m)&&request(m)==='confirm')
})
test('on the Moon a job starts on arrival, but not while the player is still moving',()=>{
  const m=Mission.field('station','easy'),a=m.s.astronaut
  a.move=true
  fly(m,120,()=>!a.move)
  assert(routine(m)&&!a.work)
  for(let i=0;i<60;i++)m.advance(.05,{...neutral(),turn:.2})
  assert.equal(a.work,0)
  fly(m,dwell(m.s)+.2)
  assert(a.work>0)
})
test('the player still takes the first step and chooses where the flag goes',()=>{
  const m=Mission.start('eva','easy')
  fly(m,400,()=>m.s.hold&&!routine(m))
  assert(m.s.hold&&m.s.astronaut.ladder<1)
  assert.equal(brief(m,['Take the first step',''])?.kind,'confirm')
  const flag=Mission.field('flag','easy')
  flag.s.astronaut.move=true
  fly(flag,120,()=>!flag.s.astronaut.move)
  if(request(flag)==='confirm')assert(!routine(flag))
})
test('steering is offered only while it is a task',()=>{
  const m=Mission.start('tli','easy')
  assert.deepEqual(axes(m.s),[])
  m.s.manualInjection=true
  assert.deepEqual(axes(m.s).map(([,name])=>name),['Nose down','Nose up'])
  assert(!computerSteers(m.s))
  for(const p of ['sic','sii','sivb','capture','depart','rise','entry'] as Phase[]){
    const s={...m.s,phase:p}
    assert.deepEqual(axes(s),[],p)
    assert(computerSteers(s),p)
  }
})
test('messages along the bottom have no position of their own',()=>{
  const placed=/(^|;)\s*(position|top|bottom|left|right|transform)\s*:/
  for(const file of ['hud','chart','marble','playback','radio']){
    const css=readFileSync('src/ui/'+file+'.css','utf8').replace(/\/\*[\s\S]*?\*\//g,'')
    for(const [,selector,body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      for(const one of selector.split(/,(?![^(]*\))/))
        if(/(\.radio|\.time-cue|\.plot-caption)((\.[\w-]+|\[[^\]]*\]|:not\([^)]*\)))*$/.test(one.trim()))
          assert(!placed.test(body),file+'.css '+selector.trim()+'{'+body+'}')
  }
})
