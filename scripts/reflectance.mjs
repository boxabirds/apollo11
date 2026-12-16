// Build a single linear scalar field, preserving the photometric solution
// of the Hapke-normalized 643 nm band. The empirically normalized mosaic
// has a different reference angle. Apply only its within-cell contrast.
import { readFileSync,writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const width=6912,height=4672
const map=new Uint8Array(width*height)
const dir='.source/moon/'
const file=name=>new Float32Array(readFileSync(dir+name+'.f32').buffer)
const cols=['0450','1350','2250','3150']
const hapke=new Float32Array(27360*1024)
const encode=n=>Math.round(Math.min(Math.max(n,0),.12)*2125)
for(const [i,lon] of cols.entries()){
  for(let j=0;j<1024;j+=64){
    const values=file('hapke'+lon+(j>=512?'S':'N')+j%512)
    for(let y=0;y<64;y++){
      hapke.set(values.subarray(6840*y,6840*(y+1)),27360*(y+j)+i*6840)
    }
  }
}
let missing=0
for(let i=0;i<hapke.length;i++){
  if(hapke[i]>0&&hapke[i]<1)continue
  missing++
  hapke[i]=i&&hapke[i-1]>0?hapke[i-1]:.036
}
if(missing>hapke.length*.001)throw Error('Incomplete WAC reflectance grid')
for(let j=0;j<height-576;j++){
  const start=(j%1024)*27360
  for(let i=0;i<width;i++)map[j*width+i]=encode(hapke[start+((j>>10)*6840+i-36+27360)%27360])
}
// 304 ppd local patch from 21.25 to 43.75 east. For each row,
// interpolate the reference reflectance on the coarse grid before applying
// a high pass detail term. This also avoids square 4 x 4 support boundaries.
const src=new Float32Array(576*6840)
for(let j=0;j<576;j+=24){
  const values=file('wac'+(j>=480?'S':'N')+(j<480?j:j-480))
  for(let y=0;y<24;y++){
    const start=27360*y+21.25*304
    src.set(values.subarray(start,start+6840),(y+j)*6840)
  }
}
const at=(x,y)=>src[Math.min(575,Math.max(0,y))*6840+Math.min(6839,Math.max(0,x))]
const valid=n=>n>0&&n<1
for(let j=0;j<576;j++){
  const y=512+(j+.5-480)/4-.5,r=Math.floor(y),ty=y-r
  for(let i=0;i<6840;i++){
    const x=21.25*76+(i+.5)/4-.5,c=Math.floor(x),tx=x-c
    const p=r*27360+c
    const low=(hapke[p]*(1-tx)+hapke[p+1]*tx)*(1-ty)+(hapke[p+27360]*(1-tx)+hapke[p+27361]*tx)*ty
    const v=at(i,j)
    let value=low
    if(valid(v)){
      let sum=0,w=0
      for(let t=-3;t<=3;t++)for(let u=-3;u<=3;u++){
        const d=at(i+u,j+t)
        if(valid(d)){
          const weight=(4-Math.abs(u))*(4-Math.abs(t))
          sum+=d*weight;w+=weight
        }
      }
      value*=Math.max(.66,Math.min(1.56,v*w/sum))
    }
    map[(4096+j)*width+i+36]=encode(value)
  }
}
for(let j=0;j<map.length;j+=width){
  for(let x=j+width-1;x>j;x--)map[x]-=map[x-1]
}
const data=gzipSync(map,{level:7})
console.log('Calibrated WAC belt, missing pixels',missing,'bytes',data.byteLength)
writeFileSync('public/assets/world/wac.bin',data)
