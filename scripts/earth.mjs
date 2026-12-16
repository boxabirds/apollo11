// Prepare NASA Blue Marble Next Generation topography for local WebGPU use.
// Coastlines wrap across the date line. A three-pixel overlap at each edge
// keeps bilinear samples continuous. Only +/-60 deg is needed in low orbit.
// Source https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/
import {mkdirSync,readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const src='scripts/inputs/world/blue-marble.jpg'
const out='public/assets/world'
mkdirSync(out+'/detail',{recursive:true})
function run(...args){execFileSync('gdal_translate',['-q',...args],{env:{...process.env,GDAL_PAM_ENABLED:'NO'}})}
run('-outsize','4096','2048','-r','lanczos','-of','WEBP','-co','QUALITY=94',src,out+'/earth.webp')
// The decoded image is 700 MB. Discard it as soon as its pixels are in memory.
const tmp=mkdtempSync(join(tmpdir(),'apollo-earth-'))
let rgb
try{
  run('-of','ENVI','-co','INTERLEAVE=BIP',src,tmp+'/marble.bin')
  rgb=readFileSync(tmp+'/marble.bin')
}finally{rmSync(tmp,{recursive:true,force:true})}
if(rgb.length!==21600*10800*3)throw Error('Use world.topo.200407.3x21600x10800.jpg')
const P=3,N=1800,D=N+2*P,W=21600
const slab=Buffer.alloc(D*D*3)
const head=Buffer.from('P6\n'+D+' '+D+'\n255\n')
for(let y=1;y<5;y++){
  for(let x=0;x<12;x++){
    for(let j=0;j<D;j++) {
      const offset=(y*N+j-P)*W
      const start=x*N-P
      const rows=[[start,P],[x*N,N],[(x+1)*N,P]]
      let to=j*D*3
      for(const [index,w] of rows){
        const pos=3*(offset+((index+W)%W))
        rgb.copy(slab,to,pos,pos+w*3)
        to+=w*3
      }
    }
    execFileSync('cwebp',['-quiet','-q','95','-m','3','-o',out+'/detail/'+(x+y*12)+'.webp','--','-'],{input:Buffer.concat([head,slab])})
  }
  console.log('Latitude band',y,'of 4')
}
