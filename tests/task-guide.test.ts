import './domShim.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type Difficulty,type Phase} from '../src/flight/state.ts'
import {pitchProgram} from '../src/flight/saturn.ts'
import {pitchMatch,untilMoment} from '../src/flight/handsOn.ts'
import {aligning} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {brief,type Brief} from '../src/ui/task.ts'
import {axes} from '../src/ui/axes.ts'
import {aim,advice,readout,shownGap,Trend} from '../src/ui/aim.ts'
// hud.ts reads the page as it loads, so it comes after the shim.
const {measurements,stepAction}=await import('../src/ui/hud.ts')
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const tick=1/60
const task=(m:Mission)=>brief(m,stepAction(m))
const rows=(m:Mission)=>measurements(m.s).map(([label])=>label)
function pitchTask(level:Difficulty){
  const m=Mission.start('tli',level)
  m.proceed()
  assert.equal(m.s.manualInjection,true)
  return m
}
const unit=/\d[\d,.]*\s*(m\/s|°|km|m)\b/

// The owner: "Task 'Match x.x deg…' needs more guidance, it's not clear."
test('the pitch task says in plain words what to do and which keys do it',()=>{
  for(const level of ['easy','medium'] as Difficulty[]){
    const m=pitchTask(level),b=task(m)!
    assert.doesNotMatch(b.goal,/^Match\b/,level)
    assert.doesNotMatch(stepAction(m)[1],/^Match\b/,level)
    for(const [key,name] of axes(m.s)){
      // The name is on the button everywhere; the key only on a keyboard.
      assert(b.goal.includes(name+' ('+key.toUpperCase()+')'),level+': '+b.goal+' lacks '+name)
      assert(b.detail.includes(name),level+': the instructions name '+name)
    }
    assert.match(b.goal,/pitch/i)
  }
})

test('the pitch readout gives the value, the target and the gap, and its needle leans toward the error',()=>{
  const m=pitchTask('medium'),s=m.s,goal=pitchProgram(s.time)
  for(const off of [-1,-.5,.5,1]){
    s.telemetry.pitch=goal+off
    const mark=aim(m)!
    assert(mark.match,'a number to match')
    assert.equal(mark.match.name,'Pitch')
    assert(Math.abs(mark.match.now-(goal+off))<1e-9&&Math.abs(mark.match.goal-goal)<1e-9)
    assert.equal(Math.sign(mark.at),Math.sign(off))
    assert.equal(mark.good,false)
    assert.equal(mark.match.matched,false)
    // The advice names the control that closes the gap: Nose up (D) or Nose down (A).
    assert.match(advice(mark.match),off<0?/Use Nose up \(D\)/:/Use Nose down \(A\)/)
    assert.match(advice(mark.match),off<0?/too low/:/too high/)
  }
  // Closer is nearer the middle.
  s.telemetry.pitch=goal+1;const far=aim(m)!.at
  s.telemetry.pitch=goal+.5;assert(aim(m)!.at<far)
})

// Matched is judged on the values as shown, to a tenth, so the numbers on the
// screen never disagree with the tick.
test('within the tolerance the pitch reads as matched',()=>{
  const m=pitchTask('medium'),s=m.s,goal=pitchProgram(s.time)
  s.telemetry.pitch=goal+pitchMatch*.5
  const mark=aim(m)!
  assert(mark.good&&mark.match!.matched)
  assert.match(advice(mark.match!),/^Matched/)
  for(const off of [-.35,.35,1]){
    s.telemetry.pitch=goal+off
    const x=aim(m)!.match!
    assert(!x.matched,String(off))
    assert(Math.abs(shownGap(x))>pitchMatch)
  }
  // The gap shown is the difference of the two values shown.
  for(const off of [.05,.15,.25,.28,-.27]){
    s.telemetry.pitch=goal+off
    const x=aim(m)!.match!,tenth=(v:number)=>Number(v.toFixed(1))
    assert.equal(shownGap(x),tenth(tenth(x.now)-tenth(x.goal)))
    assert.equal(x.matched,Math.abs(shownGap(x))<=pitchMatch,String(off))
  }
})

test('flying it: holding the key the advice names brings the pitch to matched',()=>{
  const m=pitchTask('medium'),s=m.s
  const nose=(x:number,seconds:number)=>{for(let i=0;i<seconds/tick;i++)m.advance(tick,{...neutral(),x})}
  nose(-1,5)
  let mark=aim(m)!
  assert(!mark.match!.matched,'pushed off the target')
  const key=advice(mark.match!).match(/Use Nose \w+ \((\w)\)/)![1].toLowerCase()
  const x=key==='d'?1:-1
  let matched=false
  for(let i=0;i<60*20&&!matched;i++){m.advance(tick,{...neutral(),x});matched=aim(m)!.match!.matched}
  assert(matched,'reached the target pitch')
  assert.equal(s.phase,'tli')
})

test('the advice says so when the gap is growing',()=>{
  const t=new Trend()
  assert.equal(t.update(.5,0),false)
  assert.equal(t.update(.6,.5),true,'the gap grew')
  assert.equal(t.update(.4,1),false,'the gap closed')
  assert.equal(t.update(.4,1.1),false,'too soon to judge')
  assert.equal(t.update(-.6,1.6),true,'grew through the other side')
  // A gap that holds still is not going anywhere: no input, the nose holds.
  assert.equal(t.update(-.61,2.1),false,'steady after growing')
  const m=pitchTask('medium');m.s.telemetry.pitch=pitchProgram(m.s.time)+1
  assert.match(advice(aim(m)!.match!,true),/wrong way.*Nose down \(A\)/i)
})

// Seen in headless Chrome at three frames a second: the gap rounded to a tenth
// stepped from 0.2 to 0.3 with nothing pressed, and that read as the wrong way.
test('the readout judges the trend on the true gap, not the rounded one',()=>{
  const m=pitchTask('medium'),s=m.s,goal=pitchProgram(s.time),trend=new Trend()
  // Either side of the step where the shown pitch goes from +0.2 to +0.3 above the shown target.
  const shownGoal=Math.round(goal*10)/10
  let t=s.time,steps=new Set<number>()
  for(const off of [.248,.252,.249,.251,.248,.252]){
    s.telemetry.pitch=shownGoal+off;t+=.5
    const x=aim(m)!.match!,line=readout(x,trend,t)
    steps.add(shownGap(x))
    assert.equal(line.away,false,'off '+off+': '+line.advice)
  }
  assert.equal(steps.size,2,'the shown gap crossed a step')
  s.telemetry.pitch=goal+.6;t+=.5
  assert.equal(readout(aim(m)!.match!,trend,t).away,true)
  s.telemetry.pitch=goal-.04
  const line=readout(aim(m)!.match!,trend,t+.5)
  assert.equal(line.now,(goal-.04).toFixed(1)+'°')
  assert.equal(line.gap,'On target')
  s.telemetry.pitch=-.03
  assert.equal(readout(aim(m)!.match!,trend,t+1).now,'0.0°','no minus zero')
})

// Every task with a number to reach names the rows of the sidebar it is about.
const watched:[string,()=>Mission][]=[
  ['departure pitch, Easy',()=>pitchTask('easy')],
  ['departure pitch, Medium',()=>pitchTask('medium')],
  ['departure pitch, Hard',()=>pitchTask('hard')],
  ['lunar orbit insertion cutoff',()=>{
    const m=Mission.start('capture','medium')
    for(let i=0;i<60*900&&untilMoment(m.s)>8;i++)m.advance(tick,neutral())
    return m
  }],
  ['the landing, flown by hand',()=>{
    const m=Mission.start('final','medium')
    m.proceed();for(let i=0;i<60;i++)m.advance(tick,neutral())
    return m
  }],
  ['the landing, last metres',()=>{
    const m=Mission.start('final','medium')
    m.proceed();m.s.descent.h=10
    return m
  }],
  ['docking',()=>Mission.start('dock','medium')],
  ['the heat shield turn',()=>{
    const m=Mission.start('orient','medium')
    for(let i=0;i<60*14;i++)m.advance(tick,neutral())
    return m
  }],
  ['the reflector',()=>{
    const m=Mission.field('science','medium'),s=m.s,a=s.astronaut
    for(let i=0;i<40000&&!aligning(s);i++){
      if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
      m.step(tick)
    }
    assert(aligning(s))
    return m
  }]
]
const seen=new Map<string,{m:Mission,b:Brief}>()
for(const [name,make] of watched)test('watched rows exist: '+name,()=>{
  const m=make(),b=task(m)
  assert(b,'a task is shown')
  seen.set(name,{m,b})
  assert(b.watch.length>0,'names the rows it is about: '+b.goal)
  for(const label of b.watch)assert(rows(m).includes(label),label+' is not among '+rows(m).join(', '))
})

test('a goal with a number in it always names a row, and a plain confirmation names none',()=>{
  const plain:[Phase,Difficulty][]=[['loi','medium'],['pdi','medium'],['outward','medium'],['tli','easy']]
  for(const [p,level] of plain){
    const m=Mission.start(p,level),b=task(m)
    if(!b)continue
    if(!unit.test(b.goal))assert.deepEqual(b.watch,[],p)
  }
  assert(seen.size>0)
  for(const [name,{b}] of seen)if(unit.test(b.goal))assert(b.watch.length,name)
})

// The emphasis is blue, never orange (orange is "yours"), it does not pulse,
// and the text in and around it keeps WCAG AA contrast on the panel.
test('the emphasis keeps its contrast and stands still',()=>{
  const css=readFileSync('src/ui/hud.css','utf8').replace(/\/\*[\s\S]*?\*\//g,'')
  const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([,sel])=>/watch|aim-/.test(sel))
  assert(rules.length>0)
  const hex=(c:string)=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)
  // Orange: a strong, bright colour with a hue between red-orange and amber.
  const orange=(c:number[])=>{
    const max=Math.max(...c),min=Math.min(...c),[r,g,b]=c
    if(max<.5||max-min<.4*max||max!==r)return false
    const hue=60*(g-b)/(max-min)
    return hue>=12&&hue<=48
  }
  assert(orange(hex('#ff7b3a'))&&!orange(hex('#ffffff'))&&!orange(hex('#ff8f9e'))&&!orange(hex('#7cc8ff')))
  for(const [,sel,body] of rules){
    assert.doesNotMatch(body,/animation|transition/,sel)
    assert.doesNotMatch(body,/var\(--yours/,sel)
    for(const [c] of body.matchAll(/#[0-9a-f]{6}/gi))assert(!orange(hex(c)),sel+' uses orange '+c)
  }
  const lin=(v:number)=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4
  const lum=(c:number[])=>.2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2])
  const ratio=(a:number[],b:number[])=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)}
  const over=(c:number[],alpha:number,bg:number[])=>c.map((v,i)=>v*alpha+bg[i]*(1-alpha))
  const panel=hex('#07111e')
  const colour=(sel:string)=>{
    const rule=rules.find(([,s])=>s.trim()===sel)
    assert(rule,sel);return hex(rule[2].match(/color:(#[0-9a-f]{6})/i)![1])
  }
  const dim=Number(rules.find(([,s])=>s.includes(':not(.watched)'))![2].match(/opacity:([\d.]+)/)![1])
  assert(ratio(colour('.readouts .watched b'),panel)>=4.5)
  assert(ratio(colour('.readouts .watched span'),panel)>=4.5)
  assert(ratio(over(hex('#d1deed'),dim,panel),panel)>=4.5,'dimmed labels')
  assert(ratio(colour('#aim .aim-fix.matched'),panel)>=4.5)
})
