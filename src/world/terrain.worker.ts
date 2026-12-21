import {withPebbles} from './pebbles.ts'
import {setTerrain} from '../flight/terrain.ts'
import {landscape,regolith,lunarCap} from './regolith.ts'
self.onmessage=({data})=>{
  const {dtm,mobile,x=0,z=0,micro=false}=data
  if(dtm)setTerrain(dtm)
  const coarse=landscape(mobile?3.8:3.15,x,z)
  const main=withPebbles(landscape(mobile?1.69:1,x,z,micro),x,z,mobile)
  const grain=dtm?regolith(1024):undefined
  const cap=dtm?lunarCap(mobile):undefined
  self.postMessage({coarse,main,grain,cap},{transfer:[coarse.vertices.buffer,coarse.indices.buffer,main.vertices.buffer,main.indices.buffer,...grain?[grain.buffer]:[],...cap?[cap.vertices.buffer,cap.indices.buffer]:[]]})
}
