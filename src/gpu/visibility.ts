import type {Matrix4} from 'three'
import type {Mesh,Packet} from './geometry.ts'

/** chips: nothing but pebbles, sunk out of sight unless near (land.ts).
 * cobbles: nothing but stones and banks up to this size, m. */
export type Section=Bounds&{end:number,chips?:boolean,sunk?:boolean,cobbles?:number}
export type Bounds={x:number;y:number;z:number;dx:number;dy:number;dz:number}

/** Use the actual packed Sculta vertices. Generated fabric, lunar terrain
 * and particle surfaces have separate vertex paths and no static box. */
export function solidBounds(bytes:Uint8Array){
  const p=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
  let left=Infinity,low=Infinity,back=Infinity,right=-Infinity,high=-Infinity,front=-Infinity
  for(let i=0;i<p.length;i+=6){
    left=Math.min(left,p[i]);right=Math.max(right,p[i])
    low=Math.min(low,p[i+1]);high=Math.max(high,p[i+1])
    back=Math.min(back,p[i+2]);front=Math.max(front,p[i+2])
  }
  return {x:(left+right)/2,y:(low+high)/2,z:(back+front)/2,
    dx:(right-left)/2,dy:(high-low)/2,dz:(front-back)/2}
}

/** Clip each pass independently. In particular a caster behind the eye
 * can still project a shadow onto a visible part or appear in a visor.
 * Test the support point of the oriented box against each WebGPU plane.
 * Preserve instance indices for Learn, skinning, material and crew IDs. */
export class Visibility{
  private planes=new Float64Array(24)
  private covered?:{matrix:Matrix4,x:number,y:number,pitch?:number}
  set(matrix:Matrix4,covered?:{matrix:Matrix4,x:number,y:number,pitch?:number}){
    this.covered=covered
    const e=matrix.elements,p=this.planes
    for(let j=0;j<6;j++){
      const sign=j%2?-1:1,r=j>>1
      const i=4*j
      for(let k=0;k<4;k++){
        const u=4*k
        p[i+k]=(j===4?0:e[u+3])+sign*e[u+r]
      }
      const length=Math.hypot(p[i],p[i+1],p[i+2])
      // Slightly overestimate by 2 mm and a relative floating-point guard.
      p[i+3]+=length*.002+Math.abs(p[i+3])*.000002
    }
  }
  // The visor samples a cube centred just in front of the eyes. Leave
  // a margin so it is warm before the gold surface enters the picture.
  sphere({x,y,z}:{x:number,y:number,z:number},radius:number){
    const p=this.planes
    for(let j=0;j<24;j+=4){
      const u=p[j],v=p[j+1],w=p[j+2]
      const centre=u*x+v*y+w*z+p[j+3]
      if(centre<0&&centre*centre>radius*radius*(u*u+v*v+w*w))return false
    }
    return true
  }
  visible(b:Bounds,m:Float32Array,id:number,swept=false){
    const i=24*id,variant=m[i+17]
    if(!swept&&(m[i+21]>0||variant>=101&&variant<=105))return true
    const x=m[i]*b.x+m[i+4]*b.y+m[i+8]*b.z+m[i+12]
    const y=m[i+1]*b.x+m[i+5]*b.y+m[i+9]*b.z+m[i+13]
    const z=m[i+2]*b.x+m[i+6]*b.y+m[i+10]*b.z+m[i+14]
    const p=this.planes
    for(let j=0;j<24;j+=4){
      const u=p[j],v=p[j+1],w=p[j+2]
      const center=u*x+v*y+w*z+p[j+3]
      if(center>=0)continue
      const radius=b.dx*Math.abs(u*m[i]+v*m[i+1]+w*m[i+2])
        +b.dy*Math.abs(u*m[i+4]+v*m[i+5]+w*m[i+6])
        +b.dz*Math.abs(u*m[i+8]+v*m[i+9]+w*m[i+10])
      if(center+radius<0)return false
    }
    // The sun is orthographic. A wholly enclosed caster cannot shade
    // anything outside its projection, regardless of its distance.
    if(this.covered){
      const v=this.covered.matrix.elements
      for(let j=0;j<2;j++){
        const a=v[j],c=v[j+4],d=v[j+8]
        const edge=Math.abs(a*x+c*y+d*z+v[j+12])
          +b.dx*Math.abs(a*m[i]+c*m[i+1]+d*m[i+2])
          +b.dy*Math.abs(a*m[i+4]+c*m[i+5]+d*m[i+6])
          +b.dz*Math.abs(a*m[i+8]+c*m[i+9]+d*m[i+10])
        if(edge>=(j?this.covered.y:this.covered.x))return true
      }
      return false
    }
    return true
  }
  draw(pass:GPURenderPassEncoder,instances:Float32Array,packet:Packet,mesh:Mesh=packet.mesh){
    const b=mesh.swept??mesh.bounds
    let first=packet.start,last=first+packet.count
    if(b){
      // Adjacent sections of the tower share a draw. A conservative
      // contiguous slice avoids breaking it into many small draws.
      while(first<last&&!this.visible(b,instances,first,!!mesh.swept))first++
      if(first===last)return
      while(last>first+1&&!this.visible(b,instances,last-1,!!mesh.swept))last--
    }
    pass.setVertexBuffer(0,mesh.vertices)
    pass.setIndexBuffer(mesh.indices,'uint32')
    if(b&&last-first>64){
      // One contiguous slice works for a short row. In a field of
      // stones there can be several long invisible stretches between
      // visible rows. Split only where it can save substantial work.
      let begin=first
      for(let i=first+1;i<last;i++){
        if(this.visible(b,instances,i,!!mesh.swept))continue
        const end=i
        while(i<last&&!this.visible(b,instances,i,!!mesh.swept))i++
        if(i-end>=12){
          pass.drawIndexed(mesh.length,end-begin,0,0,begin)
          begin=i
        }
      }
      pass.drawIndexed(mesh.length,last-begin,0,0,begin)
      return
    }
    if(!mesh.sections){
      pass.drawIndexed(mesh.length,last-first,0,0,first)
      return
    }
    // Keep neighbouring visible wedges in one indexed draw. Each
    // shadow strip and view selects its own runs of the same terrain.
    let begin=-1,pos=0
    for(const part of mesh.sections){
      if(pos>=mesh.length)break
      // The outer strips of the Sun's map have texels wider than a pebble, and
      // the last one wider than a cobble.
      const lost=this.covered&&(part.chips||(this.covered.pitch??0)>(part.cobbles??Infinity))
      if(!part.sunk&&!lost&&this.visible(part,instances,first)){
        if(begin<0)begin=pos
      }else if(begin>=0){
        pass.drawIndexed(pos-begin,last-first,begin,0,first)
        begin=-1
      }
      pos=Math.min(mesh.length,part.end)
    }
    if(begin>=0)pass.drawIndexed(pos-begin,last-first,begin,0,first)
  }
}
