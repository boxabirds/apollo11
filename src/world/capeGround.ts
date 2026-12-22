import {Mesh,Vertices} from '../gpu/geometry.ts'
import {padGround} from './launchCloud.ts'

// Ground meshes of Pad 39A in site axes (+X north, +Y up, +Z east, metres).
// The plain itself is flat: they give it depth, so the launch cloud, the
// tower and the flames can shade and light it, and carry what a photograph
// from 5 km up cannot, the edges of roads and the height of the scrub.
// Finishes are those of src/gpu/capeGround.wgsl.
const LAND=165,ROCK=167,ROAD=168,PLANT=171,STEEL=172
const earth=6371000
// Beyond this the sky pass draws the ground. The launch cloud's shadow and
// the glow of the engines are gone well inside it.
export const landRadius=2900
const landRings=[0,120,260,480,800,1250,1900,landRadius],landSpokes=72
const bulge=(r:number)=>r*r/(2*earth)

type Raw={vertices:Uint8Array<ArrayBuffer>,indices:Uint32Array<ArrayBuffer>}
class Soup{
  p:number[]=[];n:number[]=[];c:number[]=[];uv:number[]=[];k:number[]=[];i:number[]=[]
  get count(){return this.k.length}
  add(x:number,y:number,z:number,nx:number,ny:number,nz:number,rgb:number,kind:number,u=0,v=0){
    this.p.push(x,y,z);this.n.push(nx,ny,nz);this.c.push(rgb);this.k.push(kind);this.uv.push(u,v)
    return this.count-1
  }
  pack():Raw{
    const out=new Vertices(this.count)
    for(let i=0;i<this.count;i++){
      out.position(i,this.p[3*i],this.p[3*i+1],this.p[3*i+2])
      out.normal(i,this.n[3*i],this.n[3*i+1],this.n[3*i+2])
      out.paint(i,this.c[i],this.k[i],this.uv[2*i],this.uv[2*i+1])
    }
    return {vertices:out.bytes,indices:new Uint32Array(this.i)}
  }
}
export function landMesh():Raw{
  const s=new Soup()
  for(const r of landRings)for(let j=0;j<landSpokes;j++){
    const a=j/landSpokes*2*Math.PI
    s.add(r*Math.cos(a),padGround-bulge(r),r*Math.sin(a),0,1,0,0x808080,LAND)
  }
  for(let i=1;i<landRings.length;i++)for(let j=0;j<landSpokes;j++){
    const n=(j+1)%landSpokes,a=(i-1)*landSpokes+j,b=(i-1)*landSpokes+n,c=i*landSpokes+j,d=i*landSpokes+n
    if(i>1)s.i.push(a,b,c)
    s.i.push(b,d,c)
  }
  return s.pack()
}
// Middle of the perimeter road and the roads inside it, [north, east], read
// from USDA frame CYS-1KK-113 (1969) on the pad map.
type Path=[number,number][]
export const perimeter:Path=[[400,-215],[400,205],[372,250],[322,325],[270,412],[232,441],[90,443],[-30,424],
  [-150,352],[-300,276],[-352,224],[-386,155],[-386,-172],[-352,-235],[-300,-282],[-150,-362],[-30,-424],[60,-443],[225,-441],[330,-320]]
export const roads:{path:Path,width:number}[]=[
  {path:[[398,76],[262,76]],width:7},
  {path:[[72,80],[118,150],[232,352]],width:8},
  {path:[[-2,80],[-48,150],[-155,352]],width:8},
  {path:[[345,-285],[205,-212]],width:8},
  {path:[[205,-360],[105,-150]],width:7},
  {path:[[-100,82],[-230,64],[-372,52]],width:7}
]
// Median of the crawlerway from the foot of the ramp to the fork for Pad 39B.
const crawlerway:Path=[[-416,0],[-450,-6],[-500,-9],[-550,-17],[-600,-37],[-650,-76],[-690,-125],[-718,-190],[-748,-255],[-800,-345],[-955,-700],[-1205,-1270]]
const lane=15.1,laneWidth=12.2,rockColour=0xa3937d   // metres from the median, wide
const roadColour=0x8d877a,roadWidth=9
const lift=.07   // metres a road lies above the plain, so that it wins the depth test
function strip(s:Soup,path:Path,width:number,closed:boolean,kind=ROAD,rgb=roadColour){
  const n=path.length,first=s.count
  const at=(i:number)=>closed?path[(i+n)%n]:path[Math.max(0,Math.min(n-1,i))]
  // The mesh is a little wider than the road: its ragged edge fades inside it.
  const half=kind===ROAD?width*.62:width/2
  for(let i=0;i<n+Number(closed);i++){
    const [x,z]=at(i),[px,pz]=at(i-1),[qx,qz]=at(i+1)
    let ax=x-px,az=z-pz,bx=qx-x,bz=qz-z
    const la=Math.hypot(ax,az)||1,lb=Math.hypot(bx,bz)||1
    ax/=la;az/=la;bx/=lb;bz/=lb
    const tx=ax+bx,tz=az+bz,t=Math.hypot(tx,tz)
    // Mitre: keep the width through the turn.
    const miter=half/Math.max(.5,la===1||lb===1?1:t/2)
    for(const side of [-1,1])s.add(x-side*tz/t*miter,padGround+lift,z+side*tx/t*miter,0,1,0,rgb,kind,(side+1)/2,Number(kind===ROCK))
  }
  const segments=closed?n:n-1
  for(let i=0;i<segments;i++){const a=first+2*i;s.i.push(a,a+1,a+2,a+1,a+3,a+2)}
}
function post(s:Soup,x:number,z:number,h:number,r:number,rgb:number){
  for(let j=0;j<4;j++){
    const a=j*Math.PI/2,nx=Math.cos(a),nz=Math.sin(a)
    const b=s.count
    for(const [u,y] of [[-1,0],[1,0],[-1,h],[1,h]])s.add(x+r*(nx-u*nz),padGround+y,z+r*(nz+u*nx),nx,0,nz,rgb,STEEL)
    s.i.push(b,b+1,b+2,b+1,b+3,b+2)
  }
}
const fenceGap=9,fencePost=2.5,fenceSpacing=9.2   // metres outside the road, high, and apart. Estimates.
/** Roads, and the fence along the outside of the perimeter road. */
export function roadMesh():Raw{
  const s=new Soup()
  strip(s,perimeter,roadWidth,true)
  for(const {path,width} of roads)strip(s,path,width,false)
  for(const side of [-1,1])strip(s,crawlerway.map(([x,z],i)=>{
    const [ax,az]=crawlerway[Math.max(0,i-1)],[bx,bz]=crawlerway[Math.min(crawlerway.length-1,i+1)],l=Math.hypot(bx-ax,bz-az)
    return [x+side*lane*(bz-az)/l,z-side*lane*(bx-ax)/l]
  }),laneWidth,false,ROCK,rockColour)
  const out=perimeter.map(([x,z])=>{const r=Math.hypot(x,z),k=(r+fenceGap)/r;return [x*k,z*k]})
  for(let i=0;i<out.length;i++){
    const [ax,az]=out[i],[bx,bz]=out[(i+1)%out.length]
    const length=Math.hypot(bx-ax,bz-az),n=Math.round(length/fenceSpacing)
    for(let j=0;j<n;j++)post(s,ax+(bx-ax)*j/n,az+(bz-az)*j/n,fencePost,.07,0xa3a39c)
    // Rails, as two-sided ribbons.
    const nx=(bz-az)/length,nz=-(bx-ax)/length
    for(const y of [1.1,2.4])for(const k of [-1,1]){
      const b=s.count
      for(const [x,z] of [[ax,az],[bx,bz]])for(const dy of [-.035,.035])s.add(x,padGround+y+dy,z,nx*k,0,nz*k,0xa3a39c,STEEL)
      s.i.push(b,b+1,b+2,b+1,b+3,b+2)
    }
  }
  return s.pack()
}
// Scrub near the pad: palmetto, wax myrtle and scrub oak as low clumps. They
// stand where the 1969 photograph is dark and dry, in its own colour.
export type Photo={pixels:ArrayLike<number>,size:number}
export const mapWidth=6144          // metres, as in cape.wgsl
const datum=[-9.9,16.95],turn=.00331
const plantReach=1100,plantClear=465
export const maxPlants=11000
const palmShare=.035                // cabbage palms among the scrub, an estimate
const plantStep=6                   // metres between tries
const hash=(n:number)=>{n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);return ((n^n>>>15)>>>0)/4294967296}
const linear=(x:number)=>x*(x*(x*.305306+.682171)+.012523)
/** East and south on the map to north and east from the vehicle. */
export const fromMap=(east:number,south:number)=>{
  const e=east-datum[0],n=-(south-datum[1]),c=Math.cos(-turn),s=Math.sin(-turn)
  return [s*e+c*n,c*e-s*n]
}
export function placePlants({pixels,size}:Photo){
  const out:{x:number,z:number,h:number,r:number,palm:boolean,rgb:number}[]=[]
  const cells=Math.ceil(plantReach/plantStep)
  for(let j=-cells;j<cells;j++)for(let i=-cells;i<cells;i++){
    const seed=(j+cells)*4096+i+cells+1
    const east=(i+hash(seed))*plantStep,south=(j+hash(seed+7e6))*plantStep
    const [x,z]=fromMap(east,south),far=Math.hypot(x,z)
    if(far>plantReach||far<plantClear)continue
    const px=Math.floor((east/mapWidth+.5)*size),py=Math.floor((south/mapWidth+.5)*size),q=4*(py*size+px)
    const r=pixels[q]/255,g=pixels[q+1]/255,b=pixels[q+2]/255
    if(b>g-.01)continue   // water
    const tone=.2126*linear(r)+.7152*linear(g)+.0722*linear(b)
    // Dark ground is thick with scrub, bright ground bare. Thin out with distance.
    const cover=Math.max(0,Math.min(1,(.15-tone)/.09))*(1-.55*far/plantReach)
    if(hash(seed+3e6)>cover)continue
    const big=hash(seed+5e6)
    const shade=.8+.5*hash(seed+9e6)
    const paint=[r*.86,g*.98,b*.84].map(c=>Math.min(255,Math.max(26,Math.round(c*255*shade))))
    out.push({x,z,h:1+2.2*big*big*big+.8*hash(seed+1e6),r:1.1+1.7*hash(seed+2e6)+1.3*big,palm:hash(seed+11e6)<palmShare,rgb:paint[0]<<16|paint[1]<<8|paint[2]})
  }
  if(out.length>maxPlants)out.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z)).length=maxPlants
  return out
}
const palmHeight=[3.5,8.5]   // metres to the crown
const lobes=8,fronds=9
function palm(s:Soup,x:number,y:number,z:number,h:number,seed:number,rgb:number){
  const lean=.5*(hash(seed+5)-.5),tx=x+lean*h*.3,tz=z+lean*h*.2
  for(const [nx,nz] of [[1,0],[0,1]]){
    const b=s.count
    for(const k of [-1,1]){
      s.add(x+k*.2*nx,y,z+k*.2*nz,nz,.1,nx,0x6b6353,PLANT,0,.5)
      s.add(tx+k*.16*nx,y+h,tz+k*.16*nz,nz,.1,nx,0x6b6353,PLANT,0,.7)
    }
    s.i.push(b,b+2,b+1,b+2,b+3,b+1)
  }
  for(let j=0;j<fronds;j++){
    const a=(j+hash(seed+j*13))/fronds*6.283,c=Math.cos(a),n=Math.sin(a)
    const long=1.5+.7*hash(seed+j*29),rise=.9*hash(seed+j*41)
    const b=s.add(tx,y+h,tz,c*.3,.9,n*.3,rgb,PLANT,0,.6)
    s.add(tx+c*long*.6-n*.5,y+h+rise,tz+n*long*.6+c*.5,c*.3,.9,n*.3,rgb,PLANT,0,1)
    s.add(tx+c*long*.6+n*.5,y+h+rise,tz+n*long*.6-c*.5,c*.3,.9,n*.3,rgb,PLANT,0,1)
    s.add(tx+c*long,y+h+rise-.9,tz+n*long,c*.6,.7,n*.6,rgb,PLANT,0,.7)
    s.i.push(b,b+1,b+2,b+1,b+3,b+2)
  }
}
export function plantMesh(photo:Photo){
  const plants=placePlants(photo)
  // Order by bearing, so that a view draws only the wedges it can see.
  const wedges=24,wedge=(p:{x:number,z:number})=>Math.floor((Math.atan2(p.z,p.x)/(2*Math.PI)+.5)*wedges)%wedges
  plants.sort((a,b)=>wedge(a)-wedge(b))
  const s=new Soup(),sections:NonNullable<Mesh['sections']>=[]
  let at=-1,lo=[0,0],hi=[0,0],high=0
  const close=()=>{if(at>=0)sections.push({end:s.i.length,x:(lo[0]+hi[0])/2,z:(lo[1]+hi[1])/2,y:padGround+high/2,dx:(hi[0]-lo[0])/2,dz:(hi[1]-lo[1])/2,dy:high/2+1})}
  for(const [i,p] of plants.entries()){
    if(wedge(p)!==at){close();at=wedge(p);lo=[Infinity,Infinity];hi=[-Infinity,-Infinity];high=0}
    lo=[Math.min(lo[0],p.x-6),Math.min(lo[1],p.z-6)];hi=[Math.max(hi[0],p.x+6),Math.max(hi[1],p.z+6)];high=Math.max(high,p.palm?palmHeight[1]+3:p.h*1.5)
    const y=padGround-bulge(Math.hypot(p.x,p.z)),spin=hash(i+11)*6.283
    if(p.palm){palm(s,p.x,y,p.z,palmHeight[0]+(palmHeight[1]-palmHeight[0])*hash(i+55),i*97,p.rgb);continue}
    const top=s.add(p.x+.3*p.r*(hash(i+77)-.5),y+p.h,p.z+.3*p.r*(hash(i+99)-.5),0,1,0,p.rgb,PLANT,0,1)
    for(const [ring,height] of [[.72,.72],[1,.12]])for(let j=0;j<lobes;j++){
      const a=spin+(j+.5*Number(ring===1))/lobes*6.283,k=ring*p.r*((j&1?.62:1)+.45*(hash(i*31+j*7+ring*1e3)-.5)),c=Math.cos(a),n=Math.sin(a)
      s.add(p.x+c*k,y+p.h*(height+.55*(hash(i*17+j)-.5)*Number(ring<1)),p.z+n*k,c*.8,ring<1?.75:.25,n*.8,p.rgb,PLANT,0,height)
    }
    for(let j=0;j<lobes;j++){
      const n=(j+1)%lobes,a=top+1+j,b=top+1+n,c=top+1+lobes+j,d=top+1+lobes+n
      s.i.push(top,b,a,a,b,c,b,d,c)
      // Fronds that break the outline: a dome alone reads as a boulder.
      const f=hash(i*53+j*19),t=spin+(j+f)/lobes*6.283,reach=p.r*(.9+.35*f),wide=.4*p.r,ct=Math.cos(t),nt=Math.sin(t),from=.3*p.r
      const tip=s.add(p.x+ct*reach,y+p.h*(.55+.85*f),p.z+nt*reach,ct*.7,.7,nt*.7,p.rgb,PLANT,0,1)
      for(const k of [-1,1])s.add(p.x+ct*from-k*nt*wide,y+p.h*.55,p.z+nt*from+k*ct*wide,ct*.6,.8,nt*.6,p.rgb,PLANT,0,.6)
      s.i.push(tip,tip+1,tip+2)
    }
  }
  close()
  return {...s.pack(),sections,count:plants.length}
}
/** The pad map at reduced size, to place plants from. */
async function readPhoto(blob:Blob):Promise<Photo>{
  const size=1536
  const image=await createImageBitmap(blob,{resizeWidth:size,resizeHeight:size,resizeQuality:'medium',colorSpaceConversion:'none'})
  const canvas=new OffscreenCanvas(size,size),c=canvas.getContext('2d',{willReadFrequently:true})!
  c.drawImage(image,0,0);image.close()
  return {pixels:c.getImageData(0,0,size,size).data,size}
}
export async function buildCape(device:GPUDevice,meshes:Map<string,Mesh>,photo?:Blob){
  const add=(name:string,{vertices,indices}:Raw)=>{const m=new Mesh(device,vertices,indices);meshes.set(name,m);return m}
  add('capeLand',landMesh())
  add('capeRoads',roadMesh())
  if(photo){const plants=plantMesh(await readPhoto(photo));add('capePlants',plants).sections=plants.sections}
}
