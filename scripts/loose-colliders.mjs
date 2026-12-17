// node --import tsx scripts/loose-colliders.mjs
// Convex pieces of Eagle's lower stage, and the jettison bag, for the
// live loose-object world (src/world/looseWorld.ts). Each hull is taken
// from the very vertices the renderer draws, in the frame the mesh is
// drawn in (lander.ts, jettison.ts).
// Pieces that are two struts in one mesh are split at x=0 so that the
// hull does not fill the space between them. The engine bell is split
// from the stage body so the body's hull does not reach down to it.
import {writeFileSync} from 'node:fs'
import {ConvexHull} from 'three/examples/jsm/math/ConvexHull.js'
import {geometry} from './contact-mesh.mjs'

const bellTop=.9 // m above the stage datum; the octagonal body starts here
const pieces={
  bell:['descent',v=>v.y<bellTop],
  body:['descent',v=>v.y>=bellTop],
  strut:['strut'],piston:['piston'],shoe:['shoe'],stair:['stair'],
  trussLeft:['truss',v=>v.x<=0],trussRight:['truss',v=>v.x>=0],
  pairLeft:['strutPair',v=>v.x<=0],pairRight:['strutPair',v=>v.x>=0],
  // A loose object whose drawn mesh is near enough one convex solid.
  jettBag:['jettBag']
}
// Moving objects are tested against the ground every step: keep their
// hulls to the points that stick out furthest in a few dozen directions.
const lean={jettBag:32}
function support(points,count){
  const golden=Math.PI*(3-Math.sqrt(5)),out=new Set()
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),a=golden*i
    const d={x:r*Math.cos(a),y,z:r*Math.sin(a)}
    out.add(points.reduce((best,p)=>p.x*d.x+p.y*d.y+p.z*d.z>best.x*d.x+best.y*d.y+best.z*d.z?p:best))
  }
  return [...out]
}
const out={}
for(const [name,[mesh,keep=()=>true]] of Object.entries(pieces)){
  const all=geometry(mesh).map(v=>v.p).filter(keep),points=lean[name]?support(all,lean[name]):all
  // Only the hull's corners are kept, in whole millimetres.
  const corners=new Set()
  for(const face of new ConvexHull().setFromPoints(points).faces){
    let edge=face.edge
    do{corners.add(edge.head().point.toArray().map(v=>Math.round(v*1000)).join());edge=edge.next}while(edge!==face.edge)
  }
  out[name]=[...corners].flatMap(c=>c.split(',').map(Number))
  console.log(name,mesh,points.length,'->',corners.size)
}
writeFileSync(new URL('../src/data/looseColliders.json',import.meta.url),JSON.stringify(out)+'\n')
