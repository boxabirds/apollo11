// Convert LROC NAC_DTM_APOLLO11.TIF into the georeferenced 2 m tile used for
// both collision and rendering. Requires GDAL. Elevations store cm above -1927m.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
execFileSync('gdal_translate',['-q','-srcwin','1017','8014','1024','1024','-of','ENVI',process.argv[2] || '.source/apollo11.tif','.source/sector.f32'])
const data=new Float32Array(readFileSync('.source/sector.f32').buffer)
const height=Int16Array.from(data,v=>{
  const cm=Math.round((v+1927)*100)
  if(!Number.isFinite(v)||Math.abs(cm)>32767)throw new Error('Invalid elevation')
  return cm
})
writeFileSync('public/assets/world/tranquility.bin',new Uint8Array(height.buffer))
