import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin} from '../src/world/fieldKit.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

test('a landing is taken on bent legs, never on the knees, at any pace and point in the stride',()=>{
  for(const hz of [30,60,120])for(const [name,z,run,keepGoing] of [
    ['standing',0,false,false],['walking',-1,false,true],['loping',-1,true,true],['loping then stopping',-1,true,false],['backing',1,false,true]
  ] as const)for(const phase of hz===60?[0,.17,.34,.51]:[0]){
    const m=Mission.field('science','hard'),s=m.s,a=s.astronaut
    a.x=20;a.z=0;a.heading=Math.PI/2;a.feet=null
    let rig:Skeleton|undefined,air=false,landed=-1,hip=9,knee=9
    const jump=4+phase
    for(let i=0;i<(jump+4.5)*hz;i++){
      const t=i/hz
      m.step(1/hz,{...neutral(),z:keepGoing||t<jump+.1?z:0,run,yaw:a.heading-Math.PI,jump:t>=jump&&t<jump+.1})
      if(t<jump-.2)continue
      const p=lead(s)
      rig=solvePose(p.frame,p.pose,s.age,rig,1/hz)
      if(a.h>0)air=true
      else if(air&&landed<0)landed=t
      if(landed<0)continue
      const ground=p.frame.elements[13]
      hip=Math.min(hip,...rig.limbs.map(l=>origin(l.leg.upper).y-ground))
      knee=Math.min(knee,...rig.limbs.map(l=>origin(l.leg.lower).y-ground))
    }
    const label=[hz,name,phase,'lowest hip',hip.toFixed(2),'knee',knee.toFixed(2)].join(' ')
    assert.equal(a.jumps,1,label)
    assert(hip>.57&&knee>.24,label)
  }
})
