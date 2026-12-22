// The lamps of the three rooms and the packed form of their baked light. Shared by
// scripts/bake-light.mjs, which writes public/assets/light, and roomLight.ts, which reads it.
// Light falls into three groups so that its level can change without a new bake:
//   flood  the lamps, in colour      panel  the glow of the instrument panel, one number
//   sky    daylight through the windows or the open door, one number
// All of them are irradiance over pi, so that light times diffuse albedo is radiance.

export type Lamp={
  at:[number,number,number]       // m, room frame
  along:[number,number,number]    // half length of the tube
  across:[number,number,number]   // half width of the fitting
  colour:[number,number,number]
  power:number                    // irradiance over pi at 1 m, facing it
  facing?:[number,number,number]  // a fitting with a housing shines one way only
}
export type Room={
  id:string
  mode:number                     // frame.mode in which the room is lit
  min:[number,number,number],max:[number,number,number],cell:number // m, light grid for the crew and moving parts
  feather:number                  // m, over which it fades at the walls of that box
  lamps:Lamp[]
  glow:number[]                   // finish codes that shine with the panel group
  panelAxis:[number,number,number],skyAxis:[number,number,number] // where those two groups come from, on the whole
}
// Softens the inverse square close to a fitting, whose size the samples do not resolve.
export const lampSoftness=.03 // m2
const white:[number,number,number]=[.96,.937,.86],warm:[number,number,number]=[1,.8,.58],tube:[number,number,number]=[1,.93,.82]
const both=[-1,1] as const
// Places of the floodlights: the two at the panel's upper corners and the row by the headrests
// stand where the first cabin shader put them (estimates, not from a drawing). The trainer in
// NASA S75-22747 shows such lamps in housings between the couches, turned to the panel, with the
// walls beside the crew mid grey and the space behind the panel dark. The pair at the crew's
// feet is an estimate that keeps that space from going black.
export const columbia:Room={id:'columbia',mode:6,
  min:[-1.36,.28,-1.2],max:[1.36,2.44,1.72],cell:.08,feather:.1,
  lamps:[...both.map((k):Lamp=>({at:[k*.762,1.46,.61],along:[.194,-k*.277,0],across:[.03,.02,.03],colour:white,power:.75})),
    {at:[0,.883,1.02],along:[.71,0,0],across:[0,.03,.03],colour:warm,power:1.7,facing:[0,.75,-.66]},
    ...both.map((k):Lamp=>({at:[k*.5,1.1,-.62],along:[.15,0,0],across:[0,.02,.02],colour:white,power:1}))],
  glow:[35,37],panelAxis:[0,.866,-.5],skyAxis:[0,.6,.8]}
// Eagle: the two overhead fittings that lmCabin.mjs draws in warm glass.
export const eagle:Room={id:'eagle',mode:3,
  min:[-1.1,-1.76,-.76],max:[1.1,.44,.92],cell:.08,feather:.06,
  lamps:both.map((k):Lamp=>({at:[k*.532,.186,-.387],along:[.1,0,0],across:[0,0,.02],colour:warm,power:.7,facing:[0,-1,0]})),
  glow:[45],panelAxis:[0,.2,-.98],skyAxis:[0,-.35,-.94]}
// The White Room: two ceiling panels of three tubes behind a louvre (whiteRoom.mjs).
export const whiteRoom:Room={id:'whiteRoom',mode:5,
  min:[-18.1,0,-2.08],max:[-12.9,3.06,2.08],cell:.11,feather:.3,
  lamps:both.map((k):Lamp=>({at:[-15.017,2.795,.91*k],along:[.746,0,0],across:[0,0,.12],colour:tube,power:4,facing:[0,-1,0]})),
  glow:[],panelAxis:[0,1,0],skyAxis:[.98,.2,0]}
export const rooms=[columbia,eagle,whiteRoom]
/** Assemblies that keep their place in a room, and so get light of their own at every vertex. */
export const placed:Record<string,string[]>={
  columbia:['coverLiner','cabinHull','portFrames','couch','armrests','instrumentPanel','hatchFrame','hatchDoor','cabinHatch'],
  eagle:['cabinLM','lmFront','consoleLM'],
  whiteRoom:['whiteRoom']
}

export const gridSize=(r:Room)=>r.min.map((a,i)=>Math.max(2,Math.round((r.max[i]-a)/r.cell)+1)) as [number,number,number]

// Three words for a vertex or a grid point. Luminance on a logarithmic scale in 16 bits,
// colour as shares of it, the main direction with how much of the light comes from there,
// then the panel, the sky and how far the point is valid.
export const WORDS=3
const lumaRange=16,lumaFloor=-12     // powers of two
export const chromaScale=2.5         // the largest share of one channel
const weights=[.299,.587,.114]
export type Light={rgb:ArrayLike<number>,dir:ArrayLike<number>,directed:number,panel:number,sky:number,valid:number}
const byte=(x:number)=>Math.max(0,Math.min(255,Math.round(255*x)))
export function encodeLight(v:Light,out:Uint32Array,at:number){
  const {rgb,dir}=v
  const luma=weights[0]*rgb[0]+weights[1]*rgb[1]+weights[2]*rgb[2]
  const level=luma>0?Math.max(1,Math.min(65535,Math.round((Math.log2(luma)-lumaFloor)/lumaRange*65535))):0
  out[at]=(level|byte(luma>0?rgb[0]/luma/chromaScale:.4)<<16|byte(luma>0?rgb[2]/luma/chromaScale:.4)<<24)>>>0
  // Octahedral direction.
  const s=Math.abs(dir[0])+Math.abs(dir[1])+Math.abs(dir[2])||1
  let x=dir[0]/s,y=dir[1]/s
  if(dir[2]<0){const a=(1-Math.abs(y))*(x<0?-1:1),b=(1-Math.abs(x))*(y<0?-1:1);x=a;y=b}
  out[at+1]=(byte(.5+.5*x)|byte(.5+.5*y)<<8|byte(v.directed)<<16|byte(Math.sqrt(v.panel))<<24)>>>0
  out[at+2]=(byte(Math.sqrt(v.sky))|byte(v.valid)<<8)>>>0
}

/** Identifies the exact mesh a sidecar was made for. */
export function meshHash(vertices:Uint8Array,indices:Uint32Array){
  let h=0x811c9dc5
  const words=new Uint32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength>>2)
  for(let i=0;i<words.length;i++)h=Math.imul(h^words[i],0x01000193)^h>>>15
  for(let i=0;i<indices.length;i++)h=Math.imul(h^indices[i],0x01000193)^h>>>15
  return h>>>0
}

const STRIDE=24
/** Cut triangles where a shadow edge would otherwise have no vertex to fall on. Each level
 * holds one bit per edge, in the order in which the triangles first name them, and only
 * edges longer than `shortest` are named. The sidecar stores the bits, not the new mesh. */
export function cutLevel(vertices:Uint8Array<ArrayBuffer>,indices:Uint32Array<ArrayBuffer>,shortest:number,split:(edge:number,a:number,b:number)=>boolean){
  const f=new Float32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength>>2),count=vertices.byteLength/STRIDE
  const limit=Math.fround(shortest)**2 // as the sidecar keeps it, or an edge at the limit falls on the other side
  const long=(a:number,b:number)=>{const p=6*a,q=6*b,x=f[p]-f[q],y=f[p+1]-f[q+1],z=f[p+2]-f[q+2];return x*x+y*y+z*z>limit}
  const middle=new Map<number,number>(),pairs:number[]=[]
  let edges=0
  const mid=(a:number,b:number)=>{
    if(!long(a,b))return -1
    const lo=Math.min(a,b),hi=Math.max(a,b),key=lo*0x2000000+hi
    let at=middle.get(key)
    if(at===undefined){
      at=split(edges++,lo,hi)?count+pairs.length/2:-1
      if(at>=0)pairs.push(lo,hi)
      middle.set(key,at)
    }
    return at
  }
  const out:number[]=[]
  for(let i=0;i<indices.length;i+=3){
    let a=indices[i],b=indices[i+1],c=indices[i+2]
    let x=mid(a,b),y=mid(b,c),z=mid(c,a)
    const n=Number(x>=0)+Number(y>=0)+Number(z>=0)
    if(!n){out.push(a,b,c);continue}
    if(n===3){out.push(a,x,z,x,b,y,z,y,c,x,y,z);continue}
    // Turn the triangle until the first edge is cut, and with two cuts the third is not.
    while(x<0||n===2&&z>=0){[a,b,c]=[b,c,a];[x,y,z]=[y,z,x]}
    if(n===1)out.push(a,x,c,x,b,c)
    else out.push(x,b,y,a,x,y,a,y,c)
  }
  const added=pairs.length/2
  const v=new Uint8Array((count+added)*STRIDE)
  v.set(vertices)
  const p=new Float32Array(v.buffer),n=new Int8Array(v.buffer),uv=new Uint16Array(v.buffer)
  for(let k=0;k<added;k++){
    const a=pairs[2*k],b=pairs[2*k+1],to=count+k
    for(let i=0;i<3;i++)p[6*to+i]=(p[6*a+i]+p[6*b+i])/2
    let l=0
    for(let i=0;i<3;i++)l+=(n[STRIDE*a+12+i]+n[STRIDE*b+12+i])**2
    const s=127/Math.sqrt(l||1)
    for(let i=0;i<3;i++)n[STRIDE*to+12+i]=Math.round((n[STRIDE*a+12+i]+n[STRIDE*b+12+i])*s)
    for(let i=16;i<20;i++)v[STRIDE*to+i]=v[STRIDE*a+i] // finish and colour do not vary within a part
    for(let i=10;i<12;i++)uv[12*to+i]=(uv[12*a+i]+uv[12*b+i])>>1
  }
  return {vertices:v,indices:new Uint32Array(out),edges}
}

// Sidecar of one assembly: words, little endian.
//   signature, mesh hash, vertices after the cuts, places, levels, shortest edge (float)
//   per level: edges, then their bits      per place: room index, matrix (16 floats)
//   then per place, the light of each vertex, byte planes in turn, each as differences.
export const LIGHT_SIGNATURE=0x3154474c // 'LGT1'
export type Place={room:number,matrix:number[],light:Uint32Array<ArrayBuffer>}
export type Sidecar={hash:number,count:number,shortest:number,levels:{edges:number,bits:Uint32Array}[],places:Place[]}
export const planes=WORDS*4-2 // the last two bytes are not used
export function packWords(light:Uint32Array){
  const n=light.length/WORDS,b=new Uint8Array(light.buffer,light.byteOffset,light.byteLength),out=new Uint8Array(n*planes)
  for(let k=0;k<planes;k++)for(let i=0,last=0;i<n;i++){const x=b[i*WORDS*4+k];out[k*n+i]=x-last;last=x}
  return out
}
export function unpackWords(data:Uint8Array,n:number){
  const light=new Uint32Array(n*WORDS),b=new Uint8Array(light.buffer)
  for(let k=0;k<planes;k++)for(let i=0,last=0;i<n;i++)b[i*WORDS*4+k]=last=last+data[k*n+i]&255
  return light
}
export function writeSidecar(s:Sidecar){
  const head:number[]=[LIGHT_SIGNATURE,s.hash,s.count,s.places.length,s.levels.length,0]
  const f=new Float32Array(1),u=new Uint32Array(f.buffer),bits=(x:number)=>{f[0]=x;return u[0]}
  head[5]=bits(s.shortest)
  for(const {edges,bits:b} of s.levels)head.push(edges,...b)
  for(const p of s.places)head.push(p.room,...p.matrix.map(bits))
  const words=new Uint32Array(head),out=new Uint8Array(words.byteLength+s.places.length*s.count*planes)
  out.set(new Uint8Array(words.buffer))
  s.places.forEach((p,i)=>out.set(packWords(p.light),words.byteLength+i*s.count*planes))
  return out
}
export function readSidecar(data:ArrayBuffer):Sidecar|undefined{
  const u=new Uint32Array(data,0,data.byteLength>>2),f=new Float32Array(data,0,data.byteLength>>2)
  if(u[0]!==LIGHT_SIGNATURE)return
  const count=u[2],shortest=f[5],levels:Sidecar['levels']=[]
  let at=6
  for(let i=0;i<u[4];i++){const edges=u[at++],n=Math.ceil(edges/32);levels.push({edges,bits:u.subarray(at,at+n)});at+=n}
  const heads=Array.from({length:u[3]},()=>{const room=u[at],matrix=Array.from(f.subarray(at+1,at+17));at+=17;return {room,matrix}})
  const places=heads.map((h,i)=>({...h,light:unpackWords(new Uint8Array(data,at*4+i*count*planes,count*planes),count)}))
  return {hash:u[1],count,shortest,levels,places}
}
export function cutMesh(vertices:Uint8Array<ArrayBuffer>,indices:Uint32Array<ArrayBuffer>,s:Pick<Sidecar,'shortest'|'levels'>){
  let mesh={vertices,indices}
  for(const {bits} of s.levels)mesh=cutLevel(mesh.vertices,mesh.indices,s.shortest,i=>(bits[i>>5]>>>(i&31)&1)===1)
  return mesh
}
export const GRID_SIGNATURE=0x31444752 // 'RGD1'

/** Lamp points for a shadow test, and the light one of them gives at a place without shadow. */
export function lampPoints(l:Lamp,n:number){
  return Array.from({length:n},(_,i)=>{
    const u=2*(i+.5)/n-1,v=2*((i*.618034+.5)%1)-1
    return l.at.map((x,k)=>x+u*l.along[k]+v*l.across[k]) as [number,number,number]
  })
}
/** Without any bake: the lamps reach every point of the room and there are no shadows. */
export function openGrid(r:Room){
  const [nx,ny,nz]=gridSize(r),out=new Uint32Array(nx*ny*nz*WORDS)
  const fill=.07 // estimate for the light the walls return
  let at=0
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,at+=WORDS){
    const p=[x,y,z].map((v,i)=>r.min[i]+v*r.cell),rgb=[0,0,0],sum=[0,0,0]
    for(const l of r.lamps){
      const samples=lampPoints(l,4)
      for(const q of samples){
        const d=q.map((v,i)=>v-p[i]),d2=d[0]**2+d[1]**2+d[2]**2,len=Math.sqrt(d2)||1
        const cos=l.facing?Math.max(0,-(d[0]*l.facing[0]+d[1]*l.facing[1]+d[2]*l.facing[2])/len):1
        const reach=l.power/(lampSoftness+d2)/samples.length,e=reach*cos
        // The walls' return also gets behind a fitting that shines one way.
        for(let i=0;i<3;i++){rgb[i]+=(.25*e+fill*reach)*l.colour[i];sum[i]+=.5*e*d[i]/len}
      }
    }
    const luma=weights[0]*rgb[0]+weights[1]*rgb[1]+weights[2]*rgb[2],v=Math.hypot(...sum)
    encodeLight({rgb,dir:sum,directed:Math.min(1,v/Math.max(1e-6,2*luma)),panel:.12,sky:.02,valid:1},out,at)
  }
  return out
}
