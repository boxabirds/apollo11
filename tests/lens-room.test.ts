import {test} from 'node:test'
import assert from 'node:assert/strict'
import {play} from './cameraTrace.ts'

// The picture begins 45 mm from the lens (geometry.ts). In the corners of the
// widest close-up, 55 degrees high and 16:9, that is 66 mm from the lens: what is
// nearer than that can be cut open. Measured to the faces of the real meshes.
const room=.07 // m
const hz=12
for(const trueClock of [false,true])test('nothing solid comes within 7 cm of the lens on the walk, '+(trueClock?'on one clock':'at the usual pace'),()=>{
  const near=new Map<string,{seconds:number,least:number}>()
  for(const s of play({start:'eva',hz,seconds:4200,trueClock,touch:room,until:s=>s.phase!=='eva'})){
    if(!s.touch)continue
    const key=s.label.replace(/ at .*/,'')+' '+s.touch.name,n=near.get(key)??{seconds:0,least:room}
    n.seconds+=1/hz;n.least=Math.min(n.least,s.touch.distance)
    near.set(key,n)
  }
  assert.deepEqual([...near].map(([key,n])=>`${key}: ${n.seconds.toFixed(2)} s, ${n.least.toFixed(3)} m`),[])
})
