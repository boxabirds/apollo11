import {strict as assert} from 'node:assert'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {lessons,type Lesson} from '../src/agc/lessons.ts'
import {School} from '../src/agc/school.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {displayReady,readDisplay} from '../src/agc/computer.ts'
import {engineOn} from '../src/flight/loiComputer.ts'
import {keys} from '../src/agc/dsky.ts'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

function through(s:School,i:number,crew=false,tick=.05){
  assert.equal(s.step,i)
  if(crew)assert.ok(s.show())
  else for(const name of s.current!.keys)assert.ok(s.input(name))
  for(let j=0;s.step===i&&j*tick<32;j++)s.tick(tick)
  assert.equal(s.step,i+1,s.lesson.id+' at '+i+' '+s.status+' '+JSON.stringify(s.panel))
  assert.ok(displayReady(s.computer))
  assert.deepEqual(s.panel,readDisplay(s.computer))
}
function fly(l:Lesson,crew:boolean){
  const s=new School(l)
  for(let i=0;i<l.steps.length;i++)through(s,i,crew,crew?.031:.05)
  assert.ok(s.complete)
  return s
}
for(const craft of ['cm','lm'] as const){
  const course=lessons(craft)
  test(craft+' has distinct lessons and the full keypad',()=>{
    const used=new Set(course.flatMap(l=>l.steps.flatMap(t=>t.keys)))
    if(craft==='cm')for(const k of keys)assert.ok(used.has(k),k)
    assert.equal(new Set(course.map(l=>l.id)).size,course.length)
  })
  test(craft+' reads all three clock rows after the eights test before reporting success',()=>{
    for(const dt of [.05,.009,.023,.0167]){
      const s=new School(course[0])
      through(s,0,false,dt)
      through(s,1,false,dt)
      through(s,2,false,dt)
      const [h,m,cs]=s.panel.registers
      assert.equal(h,'+00000')
      assert.equal(m,'+00000')
      assert.ok(Number(cs)>0&&Number(cs)<6000)
    }
  })
  for(const l of course)test(craft+' · '+l.title+' · real key inputs and a crew demonstration',()=>{
    const pilot=fly(l,false),crew=fly(l,true)
    assert.equal(pilot.demonstrated,undefined)
    assert.equal(crew.demonstrated,l.steps.findIndex(t=>t.keys.length))
    assert.equal(crew.panel.program,pilot.panel.program)
    assert.equal(crew.panel.noun,pilot.panel.noun)
    const result=structuredClone(pilot.computer)
    assert.ok(pilot.retry())
    through(pilot,l.steps.length-1)
    assert.deepEqual(pilot.computer,result)
    assert.ok(pilot.restore(0))
    assert.equal(pilot.step,0)
    assert.ok(!pilot.complete)
    assert.ok(!pilot.restore(1))
  })
}
for(const craft of ['cm','lm'] as const)for(const lesson of lessons(craft)){
  if(!lesson.countdown)continue
  test(craft+' '+lesson.id+' · wait, miss twice, recover from the exact request and repeat ignition',()=>{
    const s=new School(lesson)
    assert.equal(s.input('PRO'),false)
    assert.match(s.status,/Wait/)
    through(s,0)
    const prompt=structuredClone(s.computer)
    const left=s.countdown!
    assert.ok(left>3.5&&left<5,lesson.id+' '+left)
    assert.equal(s.panel.verb,'99')
    assert.equal(s.panel.flash,true)
    assert.ok(!s.panel.lights.includes('PROG'))
    for(let n=0;n<2;n++){
      for(let i=0;i<600&&!s.failed;i++)s.tick(.017)
      assert.equal(s.failed,true)
      assert.equal(s.countdown,0)
      assert.equal(s.input('PRO'),false)
      assert.equal(engineOn(s.computer),false)
      assert.match(s.status,/missed/)
      const time=s.computer.core.cycles
      s.tick(.1)
      assert.equal(s.computer.core.cycles,time)
      assert.ok(s.retry())
      assert.deepEqual(s.computer,prompt)
      assert.equal(s.countdown,left)
    }
    through(s,1,false,.017)
    assert.ok(engineOn(s.computer))
    assert.ok(s.retry())
    assert.deepEqual(s.computer,prompt)
    through(s,1,true,.027)
    assert.ok(engineOn(s.computer))
  })
}
test('typing a displayed verb is not the same as sending it to the computer',()=>{
  const s=new School(lessons('cm').find(l=>l.id==='align')!)
  through(s,0)
  for(const k of ['VERB','2','2'] as const){
    s.input(k)
    for(let i=0;i<20;i++)s.tick(.05)
  }
  assert.equal(s.panel.verb,'22')
  assert.equal(s.step,1)
  assert.equal(s.next,'ENTR')
  s.input('ENTR')
  for(let i=0;i<20;i++)s.tick(.05)
  assert.equal(s.step,2)
})
test('a mistake, pause and exact restore do not affect progress in another module',()=>{
  const a=new School(lessons('lm')[0]),b=new School(lessons('cm')[0])
  const first=structuredClone(a.computer),other=structuredClone(b.computer)
  a.input('NOUN')
  a.input('3')
  a.input('5')
  a.input('ENTR')
  for(let i=0;i<110;i++)a.tick(.01)
  assert.ok(a.wrong)
  assert.equal(a.step,0)
  a.paused=true
  const changed=structuredClone(a.computer)
  a.tick(9)
  assert.deepEqual(a.computer,changed)
  assert.ok(a.retry())
  assert.deepEqual(a.computer,first)
  assert.deepEqual(b.computer,other)
  through(a,0)
})
test('free practice allows arbitrary keys, even a command unrelated to the selected lesson',()=>{
  const s=new School(lessons('lm')[0],true)
  for(const k of ['VERB','0','5','NOUN','0','9','ENTR'] as const)assert.ok(s.input(k))
  s.tick(2)
  assert.equal(s.panel.verb,'05')
  assert.equal(s.panel.noun,'09')
  assert.ok(!s.complete&&!s.current)
  assert.ok(s.retry())
  assert.equal(s.panel.program,'00')
})

test('repeat from the first demonstration to finish an exercise unaided',()=>{
  const s=new School(lessons('cm').find(l=>l.id==='release')!)
  through(s,0)
  through(s,1,true)
  through(s,2,true)
  through(s,3)
  assert.ok(s.complete)
  assert.equal(s.demonstrated,1)
  assert.ok(s.retry())
  assert.equal(s.step,1)
  through(s,1)
  through(s,2)
  through(s,3)
  assert.ok(s.complete)
  assert.equal(s.demonstrated,undefined)
})
