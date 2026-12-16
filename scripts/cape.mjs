// The National Map, USGS Imagery Only (NAIP, Florida). Service returns
// georectified UTM Zone 17N raster data. No requests from the game.
// This writes present-day ground. Run scripts/cape1969.py afterwards to
// lay the December 1969 photograph over it, which is what the game ships.
import {existsSync,mkdirSync,statSync,renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const base='https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?'
const dir='scripts/inputs/world'
mkdirSync(dir,{recursive:true})
mkdirSync('public/assets/world',{recursive:true})
for(const [name,r,n] of [['pad',3072,4096],['coast',40960,3072]]){
  const bounds=[538715-r,3164664-r,538715+r,3164664+r].join(',')
  const url=base+'bbox='+bounds+'&bboxSR=32617&imageSR=32617&size='+n+','+n+'&format=jpg&f=image'
  const input=dir+'/'+name+'-utm.jpg'
  if(!existsSync(input)){
    execFileSync('curl',['--connect-timeout','6','--max-time','70','--retry','6','--retry-max-time','140','--retry-all-errors','-fsSL',url,'-o',input+'.tmp'])
    const meta=JSON.parse(execFileSync('gdalinfo',['-json',input+'.tmp']))
    if(meta.size[0]!==n||meta.size[1]!==n)throw Error('Invalid dimensions')
    renameSync(input+'.tmp',input)
  }
  console.log(input,statSync(input).size,bounds)
  execFileSync('gdal_translate',['--config','GDAL_PAM_ENABLED','NO','-q','-of','WEBP','-co','QUALITY=90',input,'public/assets/world/'+name+'.webp'])
}
