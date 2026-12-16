// Convert LROC NAC_DTM_APOLLO11.TIF into the georeferenced 2 m tile used for
// both collision and rendering. Requires GDAL. Elevations store cm above -1927m.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
// The tracked crop contains exactly the 1024 × 1024 samples from the full
// LROC raster. A full replacement DTM can still be supplied as argv[2].
const window=process.argv[2]?['-srcwin','1017','8014','1024','1024',process.argv[2]]:['scripts/inputs/world/tranquility.tif']
const tmp=mkdtempSync(join(tmpdir(),'apollo-site-'))
let data
try{
  execFileSync('gdal_translate',['-q','-of','ENVI',...window,tmp+'/sector.f32'],{env:{...process.env,GDAL_PAM_ENABLED:'NO'}})
  const bytes=readFileSync(tmp+'/sector.f32')
  if(bytes.length!==1024*1024*4)throw Error('Unexpected LROC sector size')
  data=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
}finally{rmSync(tmp,{recursive:true,force:true})}
const height=Int16Array.from(data,v=>{
  const cm=Math.round((v+1927)*100)
  if(!Number.isFinite(v)||Math.abs(cm)>32767)throw new Error('Invalid elevation')
  return cm
})
writeFileSync('public/assets/world/tranquility.bin',new Uint8Array(height.buffer))
