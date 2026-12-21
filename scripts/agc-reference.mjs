// Optional comparison with a separately built yaAGC. No game code loads
// this module. Only compile after all four pinned source digests match.
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {rmSync} from 'node:fs'
import {access,mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const revision='357ffb6a8e020c46e06df28e63cd9407fe25a968'
const sources={
  'agc_engine.c':'9c59728cdd968503caaaafe50a18ab3ed841f6176da3299c137f3a6a158fcbef',
  'agc_engine.h':'8faf37332826692acbfba6fa211d94439b0868800545e9cda6941454086450c2',
  'agc_engine_init.c':'7cc75c5f92b32a02e3553ee23cda10dc91e83ebdf4a9ca4d8a8248d6b33af4c1',
  'yaAGC.h':'7ec26c471ffaa9c279125ee7e6f55555df1dc509f6862853fb1c9203965680ed'
}
export async function buildReference(binaries,from){
  const include=process.env.NODE_INCLUDE_DIR||join(dirname(process.execPath),'../include/node')
  await access(join(include,'node_api.h'))
  const dir=await mkdtemp(join(tmpdir(),'moonlander-yaAGC-'))
  process.once('exit',()=>rmSync(dir,{force:true,recursive:true}))
  for(const [file,digest] of Object.entries(sources)){
    const url=`https://raw.githubusercontent.com/virtualagc/virtualagc/${revision}/yaAGC/${file}`
    const data=from?await readFile(join(from,'cpu26',file)):Buffer.from(await (await fetch(url)).arrayBuffer())
    assert.equal(createHash('sha256').update(data).digest('hex'),digest,file)
    await writeFile(join(dir,file),data)
  }
  for(const k of ['cm','lm','validation'])await writeFile(join(dir,k+'.bin'),binaries[k])
  const library=join(dir,'cpu.node')
  const adapter=fileURLToPath(new URL('./agc-reference.c',import.meta.url))
  const flags=process.platform==='darwin'?['-bundle','-undefined','dynamic_lookup']:['-shared','-fPIC']
  execFileSync(process.env.CC||'cc',['-O2',...flags,'-I'+include,'-I'+dir,adapter,
    'agc_engine.c','agc_engine_init.c','-o',library],{cwd:dir,stdio:'inherit'})
  const api=createRequire(import.meta.url)(library)
  return craft=>({api,ram:new Uint16Array(api.reset(join(dir,craft+'.bin')))})
}
