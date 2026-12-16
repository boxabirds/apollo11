// node scripts/foil.mjs
// Bakes models/crumple.mjs into public/assets/models/foil.webp: R and G are
// the normal's two tangent parts and B the height, for shading hollows. It
// also prints how much slope each mip level averages away, which the shader
// (lmFoilLost in surface.wgsl) turns into a wider highlight. Alpha is left
// opaque because browsers premultiply when they resize.
import {crumple} from '../models/crumple.mjs'
import {deflateSync,crc32} from 'node:zlib'
import {writeFileSync,mkdirSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

const size=512
/** Height of the tallest fold over the width of the tile. */
export const relief=.028
const h=new Float32Array(size*size),nx=new Float32Array(size*size),ny=new Float32Array(size*size)
let lo=Infinity,hi=-Infinity
for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const v=h[j*size+i]=crumple((i+.5)/size,(j+.5)/size)
  lo=Math.min(lo,v);hi=Math.max(hi,v)
}
const at=(i,j)=>h[((j+size)%size)*size+(i+size)%size]
const rows=Buffer.alloc(size*(size*4+1))
for(let j=0;j<size;j++){
  const row=j*(size*4+1)
  for(let i=0;i<size;i++){
    const sx=(at(i+1,j)-at(i-1,j))*.5*size*relief,sy=(at(i,j+1)-at(i,j-1))*.5*size*relief
    const k=1/Math.hypot(sx,sy,1),o=row+1+i*4
    rows[o]=Math.round(127.5-127.5*sx*k)
    rows[o+1]=Math.round(127.5-127.5*sy*k)
    rows[o+2]=Math.round(255*(at(i,j)-lo)/(hi-lo))
    rows[o+3]=255
    nx[j*size+i]=-sx*k;ny[j*size+i]=-sy*k
  }
}
// Mean square tilt at each level, as the shader recovers it from the
// averaged normal, less what level 0 holds.
const tilt2=level=>{
  const n=size>>level,step=1<<level
  let sum=0
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let x=0,y=0
    for(let b=0;b<step;b++)for(let a=0;a<step;a++){x+=nx[(j*step+b)*size+i*step+a];y+=ny[(j*step+b)*size+i*step+a]}
    x/=step*step;y/=step*step
    sum+=(x*x+y*y)/Math.max(1-x*x-y*y,.06)
  }
  return sum/(n*n)
}
const full=tilt2(0)
console.log('lost tilt by level:',Array.from({length:8},(_,l)=>(full-tilt2(l)).toFixed(3)).join(','),'of',full.toFixed(3))
const chunk=(type,data)=>{
  const body=Buffer.concat([Buffer.from(type),data]),out=Buffer.alloc(body.length+8)
  out.writeUInt32BE(data.length);body.copy(out,4);out.writeUInt32BE(crc32(body),body.length+4)
  return out
}
const head=Buffer.alloc(13)
head.writeUInt32BE(size,0);head.writeUInt32BE(size,4);head.set([8,6,0,0,0],8)
mkdirSync('artifacts/models',{recursive:true})
writeFileSync('artifacts/models/foil.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))]))
// Lossless: a lossy codec would shorten the normals and read as roughness.
execFileSync('cwebp',['-quiet','-lossless','-exact','-z','9','artifacts/models/foil.png','-o','public/assets/models/foil.webp'])
console.log('foil.webp',Math.ceil(statSync('public/assets/models/foil.webp').size/1024)+' KiB, height range',lo.toFixed(2),hi.toFixed(2))
