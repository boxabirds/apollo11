import { Mesh, Vertices,gridIndices } from '../gpu/geometry.ts'
import type { Fabric } from './fabric.ts'

/** Only the UVs and the static panel colours are stored in the vertex buffer.
 * The shadow pass fetches one point. The lit pass reconstructs its normal. */
export function grid(device:GPUDevice,surface:Fabric,kind:number,paint:(i:number,j:number)=>number=()=>0xffffff,
  aperture?:(i:number,j:number)=>boolean){
  const w=surface.w+Number(surface.wrap),h=surface.h
  const v=new Vertices(w*h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)v.paint(j*w+i,paint(i,j),kind,i/(w-1),j/(h-1))
  const triangles=gridIndices(w,h,true)
  if(!aperture)return new Mesh(device,v.bytes,triangles)
  // Remove whole quads before upload. Stitched edges and the shadow
  // and picking passes all use this same topology.
  let end=0
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
    if(aperture(i,j))continue
    const src=6*(j*(w-1)+i)
    if(src!==end)triangles.copyWithin(end,src,src+6)
    end+=6
  }
  return new Mesh(device,v.bytes,triangles.subarray(0,end))
}
