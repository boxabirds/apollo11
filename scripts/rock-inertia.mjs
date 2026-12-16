// Recover the volume, uniform-density inertia and support points from
// the same Sculta positions and indices submitted to WebGPU. The hull
// cannot enter a flat support sooner than the underlying concave rock.
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {ConvexHull} from 'three/addons/math/ConvexHull.js'

export function specimenProperties(bytes){
  const mesh=gunzipSync(bytes)
  if(mesh.toString('ascii',0,4)!=='SCL1')throw Error('Invalid rock mesh')
  const count=mesh.readUInt32LE(4),indices=mesh.readUInt32LE(8)
  const vertex=Array.from({length:count},(_,i)=>{
    const start=16+i*24
    return new Vector3(mesh.readFloatLE(start),mesh.readFloatLE(start+4),mesh.readFloatLE(start+8))
  })
  const at=i=>vertex[mesh.readUInt32LE(16+count*24+4*i)]
  let volume=0
  const center=new Vector3(),sum=new Vector3(),cross=new Vector3()
  const second=Array(9).fill(0)
  for(let i=0;i<indices;i+=3){
    const a=at(i),b=at(i+1),c=at(i+2)
    const v=a.dot(cross.crossVectors(b,c))/6
    volume+=v
    sum.copy(a).add(b).add(c)
    center.addScaledVector(sum,v/4)
    // For a uniform tetrahedron (0, a, b, c), integrate x_i x_j
    // using E[lambda_i lambda_j]=(1+delta_ij)/20.
    for(const p of [a,b,c,sum])for(let u=0;u<3;u++)for(let w=0;w<3;w++)
      second[u*3+w]+=v*p.getComponent(u)*p.getComponent(w)/20
  }
  if(!(volume>0))throw Error('Invalid rock winding')
  center.divideScalar(volume)
  for(let i=0;i<9;i++)second[i]=second[i]/volume-center.getComponent(Math.floor(i/3))*center.getComponent(i%3)
  const trace=second[0]+second[4]+second[8]
  const inertia=second.map((a,i)=>(i%4?0:trace)-a)
  const hull=new ConvexHull().setFromPoints(vertex),support=new Set()
  for(const face of hull.faces){
    let edge=face.edge
    do{support.add(edge.head().point);edge=edge.next}while(edge!==face.edge)
  }
  const clean=v=>+v.toPrecision(10)
  const points=Array.from(support,p=>p.toArray().map(clean)).sort(([x,y,z],[a,b,c])=>x-a||y-b||z-c)
  return {volume:clean(volume),center:center.toArray().map(clean),inertia:inertia.map(clean),points}
}
