import {unpackRehearsal} from '../src/flight/rehearsal.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {State} from '../src/flight/state.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {onScoop,onHandle,pullAside,turnRight} from '../src/flight/cableSnags.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'
import {lastRig} from '../src/world/tvDeploy.ts'
import {solvePose} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
function play(m:Mission){
  const s=m.s,a=s.astronaut
  if(s.hold||Math.round(s.age*60)%60===0&&!a.move&&!a.work)m.act()
  m.step(1/60)
}
const plain=(s:State)=>JSON.parse(JSON.stringify(s))
for(const first of [true,false]){
  const when=first?onScoop:onHandle
  // Independent anchors. ALSJ a11.mobility.html 110:22:41, :46, :51,
  // :55 and a11.clsout.html 111:15:57, 16:03, :04, :10, :11, :13.
  const times=first?[[0,1358],[1.04,1361],[3.13,1366],[4.68,1371],[6.69,1375],[11.14,1385],[20.2,1408]]:
    [[0,957],[5.62,963],[6.517,964],[11.364,970],[12.24,971],[13.42,973],[14.6,975]]
  const base=(first?110:111)*3600
  const stage=first?'bulk':'cores'
  test('the commander’s right boot, the TV cable and the '+(first?'scoop':'core handle'),()=>{
    const m=Mission.field(stage,'easy'),s=m.s,a=s.astronaut
    const f=new Frame(new Map())
    const q:State[]=[]
    let t0=s.time,before=0,lift=0,relief=0
    for(let i=0;i<60*300;i++){
      play(m)
      assert(s.time>=t0,'clock went back on '+stage+' at '+s.time)
      t0=s.time
      if(!when(a)){
        if(q.length)break
        continue
      }
      const t=first?a.wire!.scoop:a.wire!.core
      if(q.length<times.length&&t>=times[q.length][0]){
        const expected=base+times[q.length][1]
        assert(Math.abs(s.time-expected)<.25,'expected GET '+expected+' at '+t+' got '+s.time)
        q.push(structuredClone(s))
      }
      if(i%3)continue
      const c=lead(s),p=assistant(s)!
      f.clock=s.age
      const field=equipment(s,f,c,p)
      const rig=lastRig(s)!,line=rig.cable
      assert(line.at(-1)!.distanceTo(pos(rig.camera,0,0,-.15))<.001)
      let length=0
      for(let j=1;j<line.length;j++)length+=line[j].distanceTo(line[j-1])
      assert(length<=30.48&&length>22,'cable length '+length)
      const loop=line.slice(1,-1)
      const cable=a.wire!.line!
      assert(cable)
      assert(line[0].distanceTo(pos(field.station.table,.66,-.25,-.1))<.001)
      for(let j=1;j<=cable.lengths.length;j++){
        const point=line[j]
        assert(point.y-ground(point.x,point.z)>=.00499,'through soil at '+t)
        assert(point.distanceTo(line[j-1])<cable.lengths[j-1]*1.05,'stretched link '+j+' at '+t)
      }
      // Both tools stay in the same gloves throughout the second snag.
      if(!first){
        const pilot=solvePose(p.frame,p.pose,s.age)
        for(const [j,h] of [p.pose.right!,p.pose.left!].entries()){
          const actual=pos(pilot.limbs[j].glove,0,-.093,.066)
          assert(actual.distanceTo(h)<.02,'loose tool '+j+' at '+t)
        }
      }
      const sole=solvePose(c.frame,c.pose,s.age).limbs[0].sole
      const boot=pos(sole,0,.07,first?.144:-.099)
      if(first?t>1.7&&t<3.1:t>5.49&&t<6.19){
        const h=boot.y-ground(boot.x,boot.z)
        assert(h>.16,'boot did not lift at '+t)
        const gap=boot.distanceTo(line[first?cable.toe:cable.heel])
        assert(gap<.135,'missed boot by '+gap+' at '+t)
        before++
      }
      if(first?t>10.42&&t<11.053:t>11.37&&t<12.214){
        const point=first?origin(field.bulk!.pan):pos(field.core.handle,0,.61,0)
        assert(Math.min(...loop.map(v=>point.distanceTo(v)))<.09,'missed tool at '+t)
        lift++
      }
      if(first&&t>11.4&&t<16.34){
        const hand=pos(solvePose(p.frame,p.pose,s.age).limbs[1].glove,0,-.093,.066)
        assert(Math.min(...loop.map(v=>hand.distanceTo(v)))<.04,'loose grip at '+t)
        relief++
      }
    }
    assert.equal(q.length,times.length)
    assert(before&&lift&&(!first||relief))
    assert.equal(first?a.wire!.scoop:a.wire!.core,first?pullAside:turnRight)
    for(const hz of [30,120]){
      const copy=new Mission('easy')
      copy.s=structuredClone(q[0])
      const actor=copy.s.astronaut
      let count=0
      while(when(actor)&&count<hz*22){
        copy.step(1/hz)
        const l=actor.wire!.line!
        const p=l.p
        for(let j=3;j<p.length;j+=3){
          const gap=Math.hypot(p[j]-p[j-3],p[j+1]-p[j-2],p[j+2]-p[j-1])
          assert(gap<1.05*l.lengths[j/3-1],'stretched at '+hz+' Hz, frame '+count+' link '+j/3)
          assert(p[j+1]-ground(p[j],p[j+2])>=.00499,'below soil at '+hz+' Hz')
        }
        count++
      }
      assert(Math.abs(count/hz-(first?pullAside:turnRight))<.09)
    }
    const archive=new FlightArchive([q[0]])
    for(const n of [3,1,4,2,5]){
      const replay=archive.seek(q[n].time,'easy','us',Infinity)
      let r=replay.next()
      while(!r.done)r=replay.next()
      assert.deepEqual(r.value.astronaut.wire,q[n].astronaut.wire)
    }
    const saved=unpackSave(JSON.parse(JSON.stringify(packSave({s:q[2],checkpoint:q[0]}))))
    const restored=new Mission('easy')
    restored.s=saved.s
    for(let i=0;i<60*23&&when(restored.s.astronaut);i++)play(restored)
    assert.deepEqual(plain(restored.s),plain(s))
  })
}

test('the offline route stores a settled cable just once and rejects a missing one',()=>{
  const a={prints:[],wire:{scoop:pullAside,core:0,line:0}}
  const step={descent:{gravityModel:2},astronaut:a}
  const line={p:[0,1,2,3,4,5],previous:[0,1,2,3,4,5],lengths:[5],join:1}
  const route={lines:[line],prints:[],chapters:{},field:{},clock:[{...step,time:1},{...step,time:2}]}
  const {clock}=unpackRehearsal(JSON.stringify(route))
  assert.equal(clock[0].astronaut.wire!.line,clock[1].astronaut.wire!.line)
  assert.deepEqual(clock[0].astronaut.wire!.line,line)
  assert.throws(()=>unpackRehearsal(JSON.stringify({...route,lines:[]})),/Missing cable/)
})
