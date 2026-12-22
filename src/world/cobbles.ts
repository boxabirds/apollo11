import {ground} from '../flight/terrain.ts'
import {random,TAU} from '../flight/math.ts'
import {VERTEX_BYTES,Vertices} from '../gpu/geometry.ts'
import {cobble,drawn,seat,type Bed} from './pebbles.ts'
import type {Landscape} from './regolith.ts'

// Stones of 3 to 7 cm, between the pebbles and the rocks of flight/rocks.ts,
// and the soil banked against the foot of those rocks. Both belong to the
// terrain mesh and are only looked at: nothing stands on them.
export const largest=.07 // m, where rocks.ts begins
// Per square metre between those sizes. rocks.ts has 0.44 over 7 cm. Carried
// down Surveyor V's slope (SP-163, fig. 3-29) that is 3.5 over 3.2 cm, between
// the lines of Surveyor V (1.3) and Surveyor III (about 5) in the same figure.
export const cobbleDensity=3.06
const edge=1/Math.sqrt(cobbleDensity),reach=40,nearReach=26,clear=4.8 // m
const ringWidth=8 // m
const near={sides:6,tiers:2},far={sides:4,tiers:1}
/** Outline of a rock where it meets the soil: numbers to a rock. */
export const outline=12,rockWords=3+outline
/** Rocks this wide get a bank, m, out to this distance. */
export const bankedRock=.14,bankReach=27
const bankShare=.24,bankLimit=.06 // of the rock's height, and m
const bankRun=2.8                 // length of the slope for its height
const bankSunk=.008               // m, the toe goes under the soil

/** rocks: x, z, height above the soil, then the radius of the outline all
 * round. benches: x, z and radius of ground the crew chose clear. */
export function withCobbles(bed:Bed,land:Landscape,x0:number,z0:number,rocks:Float32Array,benches:Float32Array,mobile:boolean):Bed{
  const left=Math.floor((x0-reach)/edge),bottom=Math.floor((z0-reach)/edge),across=Math.ceil(2*reach/edge)+1
  const present=new Uint8Array(across*across),at=new Float64Array(across*across*3)
  const seed=(n:number)=>Math.imul(left+n%across,83492791)^Math.imul(bottom+Math.floor(n/across),39916801)^0x2c1b
  for(let n=0;n<present.length;n++){
    const r=random(seed(n)),x=(left+n%across+.06+.88*r())*edge,z=(bottom+Math.floor(n/across)+.06+.88*r())*edge
    if(Math.hypot(x-x0,z-z0)>(mobile?nearReach:reach)||Math.hypot(x,z)<clear)continue
    let free=true
    for(let i=0;i<benches.length&&free;i+=3)free=Math.hypot(x-benches[i],z-benches[i+1])>benches[i+2]
    if(!free)continue
    at.set([x,z,drawn(r(),cobble,largest)/2],3*n);present[n]=1
  }
  const old=bed.vertices.length/VERTEX_BYTES,count=present.reduce((a,b)=>a+b,0),banks=rocks.length/rockWords
  const most=near.sides*near.tiers+1
  const mesh=new Vertices(old+count*most+banks*outline*3)
  mesh.bytes.set(bed.vertices)
  const extra=new Uint32Array(3*(count*near.sides*(2*near.tiers-1)+banks*outline*4))
  let used=old,end=0,high=bed.high
  const face=(a:number,b:number,c:number)=>{extra[end++]=a;extra[end++]=b;extra[end++]=c}
  seat(land,{left,bottom,edge,across},present,n=>[at[3*n],at[3*n+1]],(n,y,sx,sz)=>{
    const x=at[3*n],z=at[3*n+1],radius=at[3*n+2],r=random(seed(n)+1)
    const {sides,tiers}=Math.hypot(x-x0,z-z0)<nearReach?near:far
    const angle=TAU*r(),ca=Math.cos(angle),sa=Math.sin(angle),breadth=.6+.38*r()
    // Over cobbleRise (surface.wgsl) in height, so that they stay up from afar.
    const rise=radius*(.58+.42*r()),lean=.5*(r()-.5)
    const grey=Math.round(134+50*r()),colour=(grey+2)*65536+(grey+1)*256+grey-1
    const point=(a:number,b:number,dy:number,nx:number,ny:number,nz:number)=>{
      const dx=radius*(a*ca-b*sa*breadth),dz=radius*(a*sa+b*ca*breadth)
      mesh.position(used,x+dx,y+dy+sx*dx+sz*dz,z+dz)
      mesh.normal(used,nx*ca-nz*sa/breadth-sx*ny,ny,nx*sa+nz*ca/breadth-sz*ny)
      mesh.paint(used++,colour,19,rise,dy>0?dy/rise:0)
    }
    const start=used
    for(let j=0;j<sides;j++){
      const a=(j+.5*(r()-.5))*TAU/sides,c=Math.cos(a),s=Math.sin(a),k=.8+.28*r(),q=.34+.42*r()
      point(c*k,s*k,-.45*radius,c,.25,s)
      if(tiers>1)point(c*k*q+lean*.3,s*k*q,rise*(.62+.3*r()),c,.8+.7*r(),s)
      const i=start+j*tiers,o=start+(j+1)%sides*tiers,top=start+sides*tiers
      if(tiers>1){face(i,i+1,o);face(o,i+1,o+1);face(i+1,top,o+1)}
      else face(i,top,o)
    }
    point(lean*.5,.2*(r()-.5),rise,lean,1,0)
    high=Math.max(high,y+rise)
  },x0,z0,reach)
  // The bank takes the colour of the soil it is made of.
  const soil=soilColour(land)
  for(let k=0;k<banks;k++){
    const o=k*rockWords,x=rocks[o],z=rocks[o+1],r=random(Math.round(x*971)^Math.round(z*577))
    const height=Math.min(bankLimit,bankShare*rocks[o+2]),swell=TAU*r(),start=used
    for(let j=0;j<outline;j++){
      const a=j*TAU/outline,c=Math.cos(a),s=Math.sin(a),edgeAt=rocks[o+3+j]
      const h=height*(.75+.3*Math.sin(a+swell)+.35*(r()-.5)),run=h*bankRun
      for(const [out,up,slope] of [[edgeAt*.8,h,.62],[edgeAt+run*.35,h*.4,.45],[edgeAt+run,-bankSunk,.12]]){
        const px=x+c*out,pz=z+s*out
        mesh.position(used,px,ground(px,pz)+up,pz)
        mesh.normal(used,c*slope,1,s*slope)
        mesh.paint(used++,soil,19)
      }
      const i=start+3*j,q=start+3*((j+1)%outline)
      for(const t of [0,1]){face(i+t,q+t,i+t+1);face(q+t,q+t+1,i+t+1)}
    }
  }
  // Between the bare ground and the pebbles, which are cut off by distance.
  // In rings, so that the Sun and each camera take only what they can see.
  const first=bed.rings[0],p=new Float32Array(mesh.bytes.buffer),rows=Math.ceil((reach+largest)/ringWidth)+1
  const ring=(i:number)=>Math.min(rows-1,Math.floor(Math.hypot(p[extra[i]*6]-x0,p[extra[i]*6+2]-z0)/ringWidth))
  const ends=new Uint32Array(rows),sorted=new Uint32Array(end)
  for(let i=0;i<end;i+=3)ends[ring(i)]+=3
  for(let i=0,sum=0;i<rows;i++){const n=ends[i];ends[i]=sum;sum+=n}
  for(let i=0;i<end;i+=3){const k=ring(i);sorted.set(extra.subarray(i,i+3),ends[k]);ends[k]+=3}
  const indices=new Uint32Array(bed.indices.length+end)
  indices.set(bed.indices.subarray(0,first));indices.set(sorted,first)
  indices.set(bed.indices.subarray(first),first+end)
  return {bands:[first,...Array.from(ends,n=>first+n)],rings:bed.rings.map(n=>n+end),high,vertices:mesh.bytes.subarray(0,used*VERTEX_BYTES),indices}
}
const soilColour=({vertices:v}:Landscape)=>v[16]*65536+v[17]*256+v[18]
