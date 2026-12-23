import {play} from './cameraTrace.ts'
import {clearance,partsOf} from './faceView.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../src/world/world.ts'
import type {Frame} from '../src/gpu/geometry.ts'
import {V} from '../src/gpu/geometry.ts'

// The moment of the 16 mm film, 109:35:08 to 109:35:43: the gold visor is up and
// Armstrong's face can be seen while he takes the handle off the sampler.
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const face=[met(109,35,34),met(109,35,55)] as const,after=met(109,36,18)
const leastRoom=.25 // m between the lens and anything that is not the man
const draw=World.prototype.draw
let frame:Frame|undefined
World.prototype.draw=function(this:World,f:Frame,...rest:unknown[]){frame=f;return (draw as Function).call(this,f,...rest)}
const shown=(f:Frame,p:ReturnType<typeof V>)=>{
  const c=f.cam,v=p.clone().sub(c.eye),depth=v.dot(c.forward),half=Math.tan(c.fov*Math.PI/360)
  return depth>0&&Math.abs(v.dot(c.up))<depth*half&&Math.abs(v.dot(c.right))<depth*half*c.aspect
}
test('his face and both gloves stay in the picture, and nothing stands in the lens',()=>{
  let seen=0,watched=0,least=Infinity,what=''
  for(const q of play({start:'eva',hz:30,until:s=>s.time>after})){
    if(q.time<face[0]||!frame)continue
    const parts=partsOf(frame),men=parts.filter(p=>p.owner===0)
    if(q.time<face[1]){
      const helmet=men.find(p=>p.name==='openHelmet')
      assert(helmet,'the gold visor is down at '+q.time)
      assert(shown(frame,V(0,.31,.03).applyMatrix4(helmet.at))&&shown(frame,V(0,.02,.12).applyMatrix4(helmet.at)),'his helmet is cut off at '+q.time.toFixed(1))
      const gloves=men.filter(p=>/^(glove|gripGlove)/.test(p.name))
      assert.equal(gloves.length,2)
      for(const g of gloves)assert(shown(frame,V().setFromMatrixPosition(g.at)),'a glove is out of the picture at '+q.time.toFixed(1))
      seen++
    }else if(watched++%3===0){
      const {wall}=clearance(frame.cam.eye,parts.filter(p=>p.owner!==0),1)
      if(wall.distance<least){least=wall.distance;what=wall.name+' at '+q.time.toFixed(1)}
    }
  }
  assert(seen>60)
  assert(least>leastRoom,`${(least*100).toFixed(0)} cm: ${what}`)
})
