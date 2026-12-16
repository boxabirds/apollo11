import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {migrateLadder} from '../src/flight/eva.ts'
import {fieldClock} from '../src/flight/operations.ts'
import {job,boardSite,buddyReturn} from '../src/flight/fieldwork.ts'
import {pilotPorch,pilotInside,recoverFilm,lockFilm,secondPorch,secondLanding,secondExit} from '../src/flight/closeout.ts'
import {dropAt,firstPad,exitCrawl,jumpTime,ladderTime,padApproach,repeatAt,rungPhase} from '../src/flight/ladder.ts'
import {egress,testAt,leftAt,padAt,mesaPause,lineAt,rightAt,offAt} from '../src/flight/firstStep.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {V} from '../src/gpu/geometry.ts'
import {assistant,lead} from '../src/world/moonwalk.ts'
import {surfaceFrame} from '../src/world/lander.ts'
import {solvePose} from '../src/world/body.ts'
import access from '../src/data/egress.json' with {type:'json'}
import type {Matrix4} from 'three'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const pos=(m:Matrix4)=>V().setFromMatrixPosition(m)
const close=(x:number,y:number,e=1e-7)=>assert(Math.abs(x-y)<e,[x,y,e].join(' '))

test('a hand stays planted while the other changes grips and each boot clears the porch separately',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut,d=s.descent
  const inv=surfaceFrame(d.x,d.floor,d.z).invert()
  const treads=new Set<number>()
  let previous:ReturnType<typeof lead>|undefined,rig:ReturnType<typeof solvePose>|undefined
  let still=0,travel=0
  for(let i=0;i/60<=dropAt+mesaPause-exitCrawl;i++){
    s.age=a.exitTime=exitCrawl+i/60
    const q=lead(s),p=q.pose
    assert(p.treads&&p.left&&p.right)
    const old=previous?.pose
    if(old){
      const planted=(u:Matrix4,index:number)=>pos(u).distanceTo(pos(old.treads![index]))<1e-7
      assert(p.treads.some(planted))
      if(p.treads.every(planted))still++
      else travel++
      const supported=(q:number|undefined,d:number)=>(q??1)>.989&&d<1e-6
      assert(supported(p.gripRight,p.right.distanceTo(old.right!))||
        supported(p.gripLeft,p.left.distanceTo(old.left!)),'support at '+s.age)
    }
    for(const boot of p.treads){
      const u=pos(boot).applyMatrix4(inv)
      const j=Math.round((u.y-access.bottom)/access.rise)
      if(j>=0&&j<9&&Math.abs(u.y-access.bottom-access.rise*j)<1e-6)treads.add(j)
    }
    const last=rig
    rig=solvePose(q.frame,p,s.age,rig,1/60)
    if(last){
      assert(pos(last.chest).distanceTo(pos(rig.chest))<1.2/60)
      for(const [j,arm] of rig.limbs.entries()){
        const prev:ReturnType<typeof solvePose>['limbs'][number]=last.limbs[j]
        assert(pos(prev.sole).distanceTo(pos(arm.sole))<1.5/60)
        assert(pos(prev.leg.lower).distanceTo(pos(arm.leg.lower))<2.6/60)
      }
    }
    previous=q
  }
  assert.equal(treads.size,9)
  assert(still>60&&travel>9*42)
  assert.equal(rungPhase(dropAt,true,false).steps,9)
})

test('the pilot repeats a short check and the commander clears the lower two rungs on return',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut,d=s.descent
  const frame=surfaceFrame(d.x,d.floor,d.z),inv=frame.clone().invert()
  Object.assign(a,{ladder:1,exitTime:offAt,pilotAt:73,done:job.contingency,partnerX:buddyReturn.x,partnerZ:buddyReturn.z,
    partnerAngle:-Math.PI/2,x:boardSite.x,z:boardSite.z,heading:-Math.PI/2})
  const boot=(t:number)=>{
    s.age=a.pilotAt+t
    const boots=assistant(s)!.pose.treads!
    return pos(boots[0]).lerp(pos(boots[1]),.5)
  }
  const pad=boot(firstPad)
  const topBoot=boot(repeatAt+2.1)
  const top=firstPad+.461+Math.sqrt(2*(topBoot.y-.0254-pad.y)/MOON_G)
  close(boot(top).y,topBoot.y-.0254)
  close(topBoot.applyMatrix4(inv).y,access.bottom)
  a.work=job.board
  s.age=900
  for(const pilot of [false,true]){
    const y=(t:number)=>{
      a.workAt=(pilot?padApproach:secondExit)+t
      const actor=(pilot?assistant(s):lead(s))!
      return actor.pose.treads!.map(m=>pos(m))
    }
    const dt=1/120
    for(let t=.1;t<jumpTime(pilot)-.12;t+=.17){
      const p=y(t-dt),q=y(t),r=y(t+dt)
      for(const i of [0,1])close((p[i].y-2*q[i].y+r[i].y)/(dt*dt),-MOON_G)
    }
    for(const h of y(jumpTime(pilot)))close(h.applyMatrix4(inv).y,access.bottom+(pilot?0:2)*access.rise)
  }
})

test('mission time advances during the pilot descent and GET seeks fire on the exact frame',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut
  a.work=job.station
  a.workAt=4.21
  a.pilotAt=32
  let last=0
  for(let j=0;j<ladderTime*60;j++){
    s.age=a.pilotAt+j/60
    const now=fieldClock(s)
    assert(now>last)
    last=now
  }
  s.age=a.pilotAt+ladderTime
  close(fieldClock(s),109*3600+43*60+16)
  a.work=0
  const heard:string[]=[]
  for(const t of [leftAt,lineAt,rightAt]){
    a.exitTime=t-.031
    egress(s,.031-2e-12,line=>{heard.push(line)})
    assert.equal(a.exitTime,t)
  }
  assert.equal(a.prints.length,2)
  assert.deepEqual(heard,['smallStep','firstDust'])
})

test('saved ladder progress, user holds, the second climb and both film actions map once',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut
  for(const [t,now] of [[3.48,exitCrawl],[8.53,padAt],[14.93,testAt]]){
    Object.assign(a,{ladderVersion:0,exitTime:t,ladder:t/36.06})
    migrateLadder(s)
    assert.equal(a.exitTime,now)
    assert.equal(a.ladder,now/offAt)
  }
  for(const [t,now] of [[10.27,pilotPorch],[17.91,pilotInside],[24.78,recoverFilm],[35,lockFilm],[54.44,secondExit],[62.97,secondPorch],[70.61,secondLanding]]){
    Object.assign(a,{ladderVersion:0,ladder:1,exitTime:36.06,work:job.board,workAt:t,pilotAt:90})
    s.age=300
    migrateLadder(s)
    assert.equal(a.workAt,now)
    assert.equal(a.exitTime,offAt)
    assert(s.age-a.pilotAt>ladderTime)
    const snapshot=structuredClone(a)
    migrateLadder(s)
    assert.deepEqual(a,snapshot)
  }
})

