import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion} from 'three'
import {play} from './cameraTrace.ts'

// On the way home the line to the Moon passes 2 degrees from straight below the
// couch, where a picture kept upright by the cabin turns over in five pictures.
const hz=60,seconds=14
const most=7 // rad/s, in the cabin. The way through the window reaches 5.
for(const start of ['inward','outward'] as const)test('from the couch the picture never spins, '+start,()=>{
  let last:Quaternion|undefined,looked=0
  const fast:string[]=[]
  for(const s of play({start,hz,seconds})){
    if(!s.inside||!s.columbia){last=undefined;continue}
    const cabin=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(s.columbia))
    const turn=cabin.invert().multiply(s.turn)
    if(last){
      looked++
      const rate=last.angleTo(turn)*hz
      if(rate>most)fast.push(s.wall.toFixed(2)+' s: '+rate.toFixed(1)+' rad/s')
    }
    last=turn
  }
  assert(looked>hz,'looked out for '+looked/hz+' s')
  assert.deepEqual(fast,[])
})
