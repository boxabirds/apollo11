import {Mesh,Vertices} from '../gpu/geometry.ts'
import {TAU} from '../flight/math.ts'

// Index space is the material, not the skeleton. In particular, the
// inside of each upper leg and the waist meet on *one* eight-edge
// saddle. A garment has just five boundaries (neck, wrists and ankles).
export const columns=40,waist=25,seat=35,armRows=28,legRows=36,arches=8
export const hipWidth=columns/2+arches
/** How the cloth is drawn for a man who never wears the backpack, `plainCover` in surface.wgsl. */
export const plainCover=2
export const shoulderRow=8,shoulderW=4,shoulderH=5
export type Ring=number[]
type Side=-1|1
export const sides:Side[]=[-1,1]
export type ArmPattern={side:Side,arm:Ring[],leg:Ring[]}
export type UV={panel:number,u:number,v:number}
export class SuitPattern{
  readonly coat:Ring[]=[]
  readonly saddle:Ring=[]
  readonly limb:ArmPattern[]=[]
  readonly uv:UV[]=[]
  readonly indices:Uint32Array<ArrayBuffer>
  readonly neighbors:Uint16Array<ArrayBuffer>
  readonly edge:Uint16Array<ArrayBuffer>
  constructor(){
    const uv=this.uv
    const vertex=(panel:number,u:number,v:number)=>uv.push({panel,u,v})-1
    const ring=(n:number,fn:(i:number)=>number)=>Array.from({length:n},(_,i)=>fn(i))
    const cycle=(p:Ring,i:number)=>p[(i+p.length)%p.length]
    const tri:number[]=[]
    const strip=(a:Ring,b:Ring,k=1)=>{
      const add=(i:number,j:number,l:number)=>k>0?tri.push(i,j,l):tri.push(i,l,j)
      for(let i=0;i<a.length;i++){
        const p=a[i],q=cycle(a,i+1)
        if(p<0||q<0)continue
        if(a.length===b.length){
          const r=b[i],s=cycle(b,i+1)
          if(r<0||s<0)continue
          add(p,r,q);add(r,s,q)
        }else{
          // Balanced reduction from the thirty-six point armhole
          // to eighteen samples round the pressure sleeve.
          const r=b[i>>1],s=cycle(b,(i>>1)+1)
          if(i%2){add(p,r,s);add(p,s,q)}
          else add(p,r,q)
        }
      }
    }
    // The band at each shoulder is cut before sewing. No face or
    // interior roll of fabric is left inside the arm.
    for(let j=0;j<=seat;j++){
      const row=ring(columns,i=>{
        if(Math.abs(i%20-10)<shoulderW&&Math.abs(j-shoulderRow)<shoulderH)return -1
        return vertex(0,i/columns,j/seat)
      })
      if(j)strip(this.coat[j-1],row)
      this.coat.push(row)
    }
    const hem=this.coat[seat]
    this.saddle=ring(arches+1,i=>!i?hem[0]:i===arches?hem[20]:vertex(5,i/arches,.5))
    for(const k of sides){
      const arm:Ring[]=[[]]
      const center=20+10*k
      const add=(i:number,j:number)=>arm[0].push(this.coat[shoulderRow+k*j][center+k*i])
      const w=shoulderW,h=shoulderH
      for(let j=0;j<h;j++)add(w,j)
      for(let i=w;i>-w;i--)add(i,h)
      for(let j=h;j>-h;j--)add(-w,j)
      for(let i=-w;i<w;i++)add(i,-h)
      for(let j=-h;j<0;j++)add(w,j)
      for(let j=1;j<=armRows;j++){
        const width=j<6?36:18
        const row=ring(width,i=>vertex(k>0?1:2,i/width,j/armRows))
        strip(arm[j-1],row)
        arm.push(row)
      }
      const leg:Ring[]=[ring(hipWidth,i=>i<=20?cycle(hem,20+k*i):this.saddle[i-20])]
      for(let j=1;j<=legRows;j++){
        const row=ring(hipWidth,i=>vertex(k>0?3:4,i/hipWidth,j/legRows))
        strip(leg[j-1],row,k)
        leg.push(row)
      }
      this.limb.push({side:k,arm,leg})
    }
    this.indices=Uint32Array.from(tri)
    const n=uv.length
    if(n>=8192)throw Error('Cover index exceeds 13-bit shader range')
    // Sort the fan around each vertex. Use diametrically opposite
    // neighbours for the two tangents at a sewn seam as well as in a
    // panel. Open cuffs use one-sided differences.
    const stars=Array.from({length:n},()=>new Map<number,number>())
    const ends:number[]=[]
    for(let i=0;i<tri.length;i+=3)for(let j=0;j<3;j++){
      const a=tri[i+j],b=tri[i+(j+1)%3],c=tri[i+(j+2)%3]
      if(stars[a].has(b))throw Error('Two panels sewn in the same direction')
      stars[a].set(b,c)
    }
    this.neighbors=new Uint16Array(4*n)
    for(let a=0;a<n;a++){
      const fan=stars[a]
      const used=new Set(fan.values())
      const start=[...fan.keys()].find(b=>!used.has(b))
      let p=start??fan.keys().next().value!
      const loop=[p]
      while(fan.has(p)){
        const q=fan.get(p)!
        if(a<p||!stars[p].has(a))ends.push(a,p)
        if(q===loop[0])break
        loop.push(q);p=q
        if(loop.length>fan.size+1)throw Error('Broken shoulder fan')
      }
      const l=loop.length
      if(l!==fan.size+Number(start!=null)||l<2)throw Error('Disconnected panel')
      this.neighbors.set(start==null?[loop[0],loop[Math.round(.5*l)],loop[Math.round(.25*l)],loop[Math.floor(.75*l)]]:
        l===2?[loop[0],a,loop[1],a]:[loop[0],loop[l-1],loop[l>>1],a],4*a)
    }
    this.edge=Uint16Array.from(ends)
  }
  // Static neighbour addresses encode four 13-bit integers, the panel
  // and vertex ID. Each float stays below 2^24, exact on mobile GPUs.
  // Split texture islands at their seams, preserving one displacement
  // and one normal fan for each pair of joined boundaries.
  atlas(rest:Float32Array){
    const n=this.neighbors
    const edges:Map<number,UV>[]=[]
    for(const {arm,leg,side} of this.limb)for(const loop of [arm,leg]){
      const panel=loop===arm?(side>0?1:2):(side>0?3:4)
      edges[panel]=new Map(loop[0].map((id,i)=>[id,{panel,u:i/loop[0].length,v:0}]))
    }
    const vertices=new Map<number,number>()
    const ids:number[]=[],tex:UV[]=[]
    const triangles=new Uint32Array(this.indices.length)
    for(let j=0;j<this.indices.length;j+=3){
      let panel=0
      for(let k=j;k<j+3;k++){
        const part=this.uv[this.indices[k]].panel
        if(part&&part<5)panel=part
      }
      const coords=(k:number)=>edges[panel]?.get(this.indices[k])??this.uv[this.indices[k]]
      const wrap=coords(j).u>.5||coords(j+1).u>.5||coords(j+2).u>.5
      for(let k=j;k<j+3;k++){
        const {u,v}=coords(k),id=this.indices[k]
        const end=wrap&&u===0
        const key=16*id+2*panel+Number(end)
        let index=vertices.get(key)
        if(index===undefined){
          index=vertices.size;vertices.set(key,index)
          ids.push(id);tex.push({u:end?1:u,v,panel})
        }
        triangles[k]=index
      }
    }
    const v=new Vertices(ids.length)
    function restSpan(a:number,b:number){
      a*=3;b*=3
      const r=Math.hypot(rest[a]-rest[b],rest[a+1]-rest[b+1],rest[a+2]-rest[b+2])
      return Math.round(127*Math.min(1,r/.196))
    }
    tex.forEach(({panel,u,v:y},i)=>{
      const id=ids[i],a=n[4*id],b=n[4*id+1],c=n[4*id+2],d=n[4*id+3]
      const high=(a>>12)+2*(b>>12)+4*(c>>12)+8*(d>>12)
      v.position(i,(a&4095)+4096*(b&4095),(c&4095)+4096*(d&4095),high+16*panel+256*id)
      v.n[i*24+12]=restSpan(a,b)
      v.n[i*24+13]=restSpan(c,d)
      v.paint(i,0xfaf9f4,17,u,y)
    })
    return {vertices:v,triangles}
  }
  mesh(device:GPUDevice,rest:Float32Array){
    const {vertices,triangles}=this.atlas(rest)
    return new Mesh(device,vertices.bytes,triangles)
  }
}
let pattern:SuitPattern|undefined
export const thermalPattern=()=>pattern??=new SuitPattern()
export const azimuth=(i:number,n:number)=>TAU*(i/n-.5)
export const inseamAngle=(i:number)=>TAU*(i-(20-hipWidth/2)*.5)/hipWidth
