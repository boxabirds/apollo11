// Build once from the 2019 NASA CGI Moon Kit ldem_16/lroc_color_poles_8k
// and the lunar swaths downloaded by scripts/selene.mjs.
// Individual height samples are known. Do not tone map or rescale them as images.
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readFileSync,writeFileSync,rmSync,mkdtempSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
const source='.source/moon/',out='public/assets/world/'
if (!process.argv.includes('--heights-only'))
  execFileSync('gdal_translate',['--config','GDAL_PAM_ENABLED','NO','-q','-of','WEBP','-co','QUALITY=91','scripts/inputs/world/lroc8.tif',out+'moon8.webp'])
rmSync(out+'moon8.webp.aux.xml',{force:true})

// Predict from the preceding point and the gradient of the row above.
// A 2-D predictor is cheaper than downloading raw float32 grids offline.
function pack(name,width,height,step,chunks){
  const stream=new Uint8Array(width*height*3)
  const above=new Int32Array(width)
  let at=0,count=0,lo=Infinity,hi=-Infinity
  for(const [file,stride,x0] of chunks){
    const input=readFileSync(file+'.f32')
    const values=new Float32Array(input.buffer,input.byteOffset,input.byteLength/4)
    for(let y=0;y<values.length;y+=stride){
      let left=0,diagonal=0
      for(let i=0;i<width;i++){
        const m=values[y+x0+i]*1000
        if(!Number.isFinite(m)||Math.abs(m)>12000)throw Error('Invalid height in '+file)
        lo=Math.min(lo,m);hi=Math.max(hi,m)
        const q=Math.round(m/step)
        const pred=left+((3*(above[i]-diagonal))>>2)
        const code=q-pred
        diagonal=above[i];above[i]=left=q
        let u=(code<<1)^(code>>31)
        while(u>=128){stream[at++]=(u&127)|128;u>>>=7}
        stream[at++]=u
        count++
      }
    }
  }
  if(count!==width*height)throw Error('Missing lunar survey rows')
  const data=gzipSync(stream.subarray(0,at),{level:7})
  console.log(name,width,height,Math.round(lo),Math.round(hi),data.byteLength)
  writeFileSync(out+name+'.bin',data)
}
const rows=(count,fn)=>Array.from({length:count},(_,i)=>fn(i))
const tmp=mkdtempSync(join(tmpdir(),'apollo-lola-'))
try{
  execFileSync('gdal_translate',['--config','GDAL_PAM_ENABLED','NO','-q','-of','ENVI','scripts/inputs/world/ldem.tif',tmp+'/global.f32'])
  pack('lola',5760,2880,4,[[tmp+'/global',5760,0]])
}finally{rmSync(tmp,{recursive:true,force:true})}
pack('equator',46080,768,1,rows(48,i=>[source+'E'+16*i,46080,0]))
pack('tranquility-approach',10240,896,.25,[
  ...rows(24,i=>[source+'N'+(736-32*i),23040,22*512]),
  ...rows(4,i=>[source+'S'+32*i,23040,22*512])
])
