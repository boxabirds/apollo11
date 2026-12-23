import {test} from 'node:test'
import assert from 'node:assert/strict'
import {play} from './cameraTrace.ts'
import {job} from '../src/flight/fieldwork.ts'

// The picture begins 45 mm from the lens (geometry.ts). In the corners of the
// widest close-up, 55 degrees high and 16:9, that is 66 mm from the lens: what is
// nearer than that can be cut open. Measured to the faces of the real meshes, and to
// the flag and the other cloths as they hang.
const room=.07 // m
// The flag is a fine foreground, but he must be seen past it. Its own job is about the flag.
const most=.5 // of the picture
const hz=12
for(const trueClock of [false,true])test('nothing comes within 7 cm of the lens on the walk or hides half the picture, '+(trueClock?'on one clock':'at the usual pace'),()=>{
  const near=new Map<string,{seconds:number,least:number}>(),hidden=new Map<string,{seconds:number,share:number}>()
  for(const s of play({start:'eva',hz,seconds:4200,trueClock,touch:room,veil:true,until:s=>s.phase!=='eva'})){
    const place=s.label.replace(/ at .*/,'')
    for(const [name,share] of s.veil??[]){
      if(share<most||place==='job '+job.flag)continue
      const n=hidden.get(place+' '+name)??{seconds:0,share:0}
      n.seconds+=1/hz;n.share=Math.max(n.share,share)
      hidden.set(place+' '+name,n)
    }
    if(!s.touch)continue
    const key=place+' '+s.touch.name,n=near.get(key)??{seconds:0,least:room}
    n.seconds+=1/hz;n.least=Math.min(n.least,s.touch.distance)
    near.set(key,n)
  }
  assert.deepEqual([...near].map(([key,n])=>`${key}: ${n.seconds.toFixed(2)} s, ${n.least.toFixed(3)} m`),[])
  assert.deepEqual([...hidden].map(([key,n])=>`${key}: ${n.seconds.toFixed(2)} s, ${(100*n.share).toFixed(0)}%`),[])
})
