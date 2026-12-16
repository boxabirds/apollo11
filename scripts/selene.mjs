// Download only the equatorial and descent DEM rows, independently resumable.
// Barker et al. (2016), Icarus 273. doi:10.1016/j.icarus.2015.07.039
import {mkdirSync,statSync,renameSync,readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {basename} from 'node:path'
import {promisify} from 'node:util'
import {execFile}from 'node:child_process'
const run=promisify(execFile)
const root='.source/moon/'
const width=23040,bpl=width*4,block=32
if(!process.argv.includes('--check'))mkdirSync(root,{recursive:true})
const chunks=[]
for(const [hemisphere,name,lines] of [['N','00N_30N',768],['S','30S_00S',128]])for(let j=0;j<lines;j+=block){
const url='https://imbrium.mit.edu/DATA/SLDEM2015/TILES/FLOAT_IMG/SLDEM2015_512_'+name+'_000_045_FLOAT.IMG'
const offset=hemisphere==='N'?15360-j-block:j
const left=offset*bpl,right=left+block*bpl-1
chunks.push({left,right,url,file:root+hemisphere+j+'.f32'})
}
// A belt spanning 3 degrees on either side of the equator covers
// the low-inclination orbit. Higher latitude coverage uses global LOLA.
const globalUrl='https://imbrium.mit.edu/DATA/SLDEM2015/GLOBAL/FLOAT_IMG/SLDEM2015_128_60S_60N_000_360_FLOAT.IMG'
for(let j=0;j<768;j+=16){
 const left=(57*128+j)*46080*4
 chunks.push({left,right:left+16*46080*4-1,url:globalUrl,file:root+'E'+j+'.f32'})
}
// LROC WAC 643 nm reflectance, 76 ppd in flight and 304 ppd on approach.
// North and south files meet at the equator. Skip the extra terminal
// line in the northern Hapke product and the single PDS label record.
const wac='https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/MDR/'
for(const side of ['N','S']){
  const north=side==='N'
  for(const lon of ['0450','1350','2250','3150']){
    const url=wac+'WAC_HAPKE/WAC_HAPKE_643NM_E350'+side+lon+'.IMG'
    for(let j=0;j<512;j+=64){
      const left=(1+(north?5321-512:0)+j)*27360
      chunks.push({left,right:left+64*27360-1,url,file:root+'hapke'+lon+side+j+'.f32'})
    }
  }
  const url=wac+'WAC_EMP/WAC_EMP_643NM_E300'+side+'0450_304P.IMG'
  for(let j=0;j<(north?480:96);j+=24){
    const left=(1+(north?18240-480:0)+j)*109440
    chunks.push({left,right:left+24*109440-1,url,file:root+'wac'+side+j+'.f32'})
  }
}
// These versioned PDS and SLDEM products are each much larger than the
// needed swaths. Pin each byte range, even if a mirror returns HTTP 206.
const manifest=JSON.parse(readFileSync(new URL('inputs/lunar-swaths.json',import.meta.url)))
if(chunks.length!==Object.keys(manifest).length||chunks.some(c=>!manifest[basename(c.file)]))throw Error('Missing lunar swath digest')
function verified(path,file){
  return createHash('sha256').update(readFileSync(path)).digest('hex')===manifest[basename(file)]
}
const offline=process.argv.includes('--check')
async function worker(){
 while(chunks.length){
  const {file,url,left,right}=chunks.shift()
  if(existsSync(file)&&statSync(file).size===right-left+1&&verified(file,file))continue
  if(offline)throw Error('Missing or damaged swath '+file+'. Run node scripts/selene.mjs to restore it.')
  const range=left+'-'+right
  try{
    await run('curl',['-sSLf','--connect-timeout','4','--max-time','32','--retry','8','--retry-max-time','180','--retry-all-errors','--max-filesize',String(block*bpl),'-r',range,'-D',file+'.hdr',url,'-o',file+'.part'])
    if(!readFileSync(file+'.hdr','utf8').toLowerCase().includes('content-range: bytes '+range+'/')||statSync(file+'.part').size!==right-left+1)throw Error(file+' bad range')
    if(!verified(file+'.part',file))throw Error('Unexpected digest for '+file)
    renameSync(file+'.part',file)
    console.log('got',file)
  }catch(e){console.log(e.message);process.exitCode=1}
 }
}
await Promise.all([worker(),worker()])
