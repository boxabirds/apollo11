import {terrainPatches} from './terrainPatches.ts'
import {withPebbles} from './pebbles.ts'
import {withCobbles} from './cobbles.ts'
import {setTerrain} from '../flight/terrain.ts'
import {landscape,refinePads,regolith,lunarCap} from './regolith.ts'
self.onmessage=({data})=>{
  const {dtm,mobile,x=0,z=0,micro=false,pads=[],rocks,benches}=data
  if(dtm)setTerrain(dtm)
  const coarse=landscape(mobile?3.8:3.15,x,z)
  const bed=landscape(mobile?1.69:1,x,z,micro)
  const local=pads.length&&Math.hypot(x-pads[0][0],z-pads[0][1])<25
  const land=local?refinePads(bed,pads,mobile):bed
  const main=withCobbles(withPebbles(land,x,z,mobile),land,x,z,rocks,benches,mobile)
  const sections=terrainPatches(main,x,z)
  const grain=dtm?regolith(1024):undefined
  const cap=dtm?lunarCap(mobile):undefined
  self.postMessage({coarse,main,grain,cap,sections},{transfer:[coarse.vertices.buffer,coarse.indices.buffer,main.vertices.buffer,main.indices.buffer,...grain?[grain.buffer]:[],...cap?[cap.vertices.buffer,cap.indices.buffer]:[]]})
}
