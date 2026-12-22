import {largest} from './cobbles.ts'
import type {Section} from '../gpu/visibility.ts'
import type {Bed} from './pebbles.ts'

// The bed is already in radial order. A linear bucket pass groups
// neighbouring wedges, keeping the index limit for each metre of chips.
// No resampling. The light and every camera can clip independently.
export function terrainPatches({vertices,indices,rings,bands=[]}:Bed,x:number,z:number){
  const p=new Float32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength/4)
  const sections:Section[]=[]
  const sorted=new Uint32Array(indices.length)
  const slices=32
  const key=new Uint8Array(indices.length/3)
  const ends=new Uint32Array(slices)
  let first=0
  for(const stop of [...bands,...rings]){
    ends.fill(0)
    for(let i=first;i<stop;i+=3){
      const k=indices[i]*6
      const a=Math.atan2(p[k]-x,p[k+2]-z)
      const j=Math.floor((.5+a/(2*Math.PI))*slices)%slices
      key[i/3]=j;ends[j]+=3
    }
    let total=first
    for(let i=0;i<slices;i++){
      const size=ends[i]
      ends[i]=total;total+=size
    }
    for(let i=first;i<stop;i+=3){
      const j=key[i/3],a=ends[j]
      sorted[a]=indices[i];sorted[a+1]=indices[i+1];sorted[a+2]=indices[i+2]
      ends[j]+=3
    }
    for(const last of ends)while(first<last){
      const end=Math.min(first+3*1536,last)
      let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity
      for(let i=first;i<end;i++){
        const k=6*sorted[i]
        ax=Math.min(ax,p[k]);bx=Math.max(bx,p[k])
        ay=Math.min(ay,p[k+1]);by=Math.max(by,p[k+1])
        az=Math.min(az,p[k+2]);bz=Math.max(bz,p[k+2])
      }
      // Enclose the pad prints, tool cuts and sinking chips. Beyond
      // the local mesh the shader blends into orbital relief, which
      // also moves vertices horizontally along the lunar radius.
      const hx=Math.max(-ax,bx),hz=Math.max(-az,bz)
      const far=hx*hx+hz*hz>700*700
      sections.push({end,chips:first>=rings[0],...(bands.length&&first>=bands[0]&&first<rings[0]?{cobbles:largest}:{}),x:(ax+bx)*.5,y:(ay+by)*.5,z:(az+bz)*.5,
        dx:(bx-ax)*.5+(far?hx*.02:0),dy:(by-ay)*.5+(far?43000:.34),
        dz:(bz-az)*.5+(far?hz*.02:0)})
      first=end
    }
  }
  if(first!==indices.length)throw new Error('Incomplete terrain rings')
  indices.set(sorted)
  return sections
}
