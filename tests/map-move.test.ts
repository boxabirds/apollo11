import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion} from 'three'
import type {Phase} from '../src/flight/state.ts'
import {play} from './cameraTrace.ts'

// From the ship to the map of its orbit is from metres to ten thousand
// kilometres. The turn is measured against the ship.
const hz=60
const fastest=7.6 // e-folds of the distance a second. It was 9 to 10.
const hardest=22 // rad/s2. It was 31. Any softer and the lens passes behind the edge of the Moon.
const runs:[Phase,number][]=[['orbit',90],['link',40],['tei',60]]
for(const [start,seconds] of runs)test('the camera goes out to the map of the orbit without a rush, '+start,()=>{
  let size:number|undefined,turn:Quaternion|undefined,rate:number|undefined
  let zoom=0,twist=0,zoomAt='',twistAt='',seen=0
  for(const s of play({start,hz,seconds,until:q=>!['orbit','link','tei'].includes(q.phase)})){
    if(!s.map){size=turn=rate=undefined;continue}
    seen++
    const now=Math.log(s.distance*s.tangent)
    if(size!==undefined&&Math.abs(now-size)*hz>zoom){zoom=Math.abs(now-size)*hz;zoomAt=s.wall.toFixed(2)}
    size=now
    const ship=s.columbia?new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(s.columbia)).invert():new Quaternion()
    const q=ship.multiply(s.turn)
    if(turn){
      const w=2*Math.acos(Math.min(1,Math.abs(turn.dot(q))))*hz
      if(rate!==undefined&&Math.abs(w-rate)*hz>twist){twist=Math.abs(w-rate)*hz;twistAt=s.wall.toFixed(2)}
      rate=w
    }
    turn=q
  }
  assert(seen>hz,'on the map for '+seen/hz+' s')
  assert(zoom<fastest,zoom.toFixed(1)+' e-folds/s at '+zoomAt+' s')
  assert(twist<hardest,twist.toFixed(1)+' rad/s2 at '+twistAt+' s')
})
