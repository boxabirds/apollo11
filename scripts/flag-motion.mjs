// Encode the folding, raising, seating and settling solution. The live
// pins use the actual support geometry, including on a seek during setup.
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {LunarFlag,flagStep,flagDuration,flagBoundary} from '../src/cloth/flag.ts'
import {CosineFrame,GeometryVideo} from '../src/cloth/geometryVideo.ts'

const flag=new LunarFlag()
const {w,h,p}=flag
const reference=p.slice()
const dct=new CosineFrame(w,h,false)
const rate=90,stride=Math.round(1/(rate*flagStep)),interval=180
const samples=[],frames=[],count=flagDuration*rate+1
for(let n=0;n<=(count-1)*stride;n++){
  samples.push(p.slice())
  if(n%stride===0){
    const frame=p.map((v,i)=>v-reference[i])
    dct.transform(frame,frame)
    frames.push(frame)
  }
  flag.tick()
}
function encode(step){
  const header=Buffer.alloc(20+4*count)
  header.write('GV11')
  ;[w,h,count,rate,interval].forEach((x,i)=>header.writeUInt16BE(x,4+i*2))
  header.writeFloatBE(step,16)
  const bytes=[],history=new Int32Array(p.length)
  function put(n){
    while(n>=128){bytes.push((n&127)|128);n>>>=7}
    bytes.push(n)
  }
  let written=0
  for(let n=0;n<frames.length;n++){
    header.writeUInt32BE(header.length+bytes.length,20+4*n)
    const values=frames[n]
    if(n%interval===0)history.fill(0)
    let last=-1
    for(let i=0;i<values.length;i++){
      // Close the feedback loop on quantised coefficients, so residual
      // rounding errors never accumulate into positional drift.
      const error=values[i]/step-history[i]
      if(Math.abs(error)<.81)continue
      const delta=Math.round(error)
      history[i]+=delta
      put(i-last-1);put((delta<<1)^(delta>>31))
      last=i;written++
    }
  }
  const raw=Buffer.concat([header,Buffer.from(bytes)])
  const player=new GeometryVideo(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),w,h)
  const point=p.slice()
  let max=0,sum=0
  for(let j=0;j<samples.length;j++){
    player.sample(j*flagStep,point,reference,flagBoundary)
    const ideal=samples[j]
    for(let i=0;i<p.length;i+=3){
      const error=(point[i]-ideal[i])**2+(point[i+1]-ideal[i+1])**2+(point[i+2]-ideal[i+2])**2
      max=Math.max(max,error)
      sum+=error
    }
  }
  const gz=gzipSync(raw,{level:9})
  console.log({step,width:w,height:h,rate,count,sparse:1-written/(count*p.length),bytes:gz.length,
   ratio:count*p.byteLength/gz.length,rmsMM:1000*Math.sqrt(sum/(w*h*samples.length)),maxMM:Math.sqrt(max)*1000})
  return gz
}
if(process.argv.includes('--measure'))for(const q of [.00048,.00065,.00075,.00125,.00175,.0025,.00375,.00525])encode(q)
else writeFileSync('public/assets/models/nylon.gv',encode(.00048))
