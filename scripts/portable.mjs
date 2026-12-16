// Make a private, offline copy of exactly one installed distribution.
// Vite retains old chunks in dist for clients still finishing an update.
// Select files by the worker manifest and verify every hash before packing.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const build=resolve(process.argv[2]||join(root,'dist'))
const destination=join(root,'artifacts')
const digest=data=>createHash('sha256').update(data)
const sw=readFileSync(join(build,'sw.js'),'utf8')
const manifest=sw.match(/^const bundle="([0-9a-f]+)",checks=(.+)/)
if(!manifest)throw Error('Missing the distribution index. Run npm run build first.')
const [,version,checks]=manifest
const files=Object.entries(JSON.parse(checks))
mkdirSync(destination,{recursive:true})
const tmp=mkdtempSync(join(destination,'.pack-'))
const name='Apollo 11',bundle=join(tmp,name),zip='Apollo-11-local.zip'
try{
  mkdirSync(join(bundle,'scripts'),{recursive:true})
  copyFileSync(join(root,'scripts','serve.mjs'),join(bundle,'scripts','serve.mjs'))
  for(const f of ['Play Apollo 11.command','docs/PLAY.txt'])copyFileSync(join(root,f),join(bundle,f.split('/').at(-1)))
  for(const [p,checksum] of files){
    const source=resolve(build,p),target=resolve(bundle,'dist',p)
    if(!source.startsWith(build+sep)||!target.startsWith(join(bundle,'dist')+sep))throw Error('Invalid asset path '+p)
    const data=readFileSync(source)
    if('sha256-'+digest(data).digest('base64')!==checksum)throw Error('Mismatched asset '+p+'. Retry when publishing has finished.')
    if(p==='index.html'&&!data.includes('data-bundle="'+version+'"'))throw Error('Incorrect index version')
    mkdirSync(dirname(target),{recursive:true})
    writeFileSync(target,data)
  }
  writeFileSync(join(bundle,'dist','sw.js'),sw)
  writeFileSync(join(bundle,'VERSION.txt'),version+'\n')
  execFileSync('zip',['-q','-X','-1','-r',zip,name],{cwd:tmp})
  execFileSync('unzip',['-tqq',zip],{cwd:tmp})
  const bytes=readFileSync(join(tmp,zip))
  const sha=digest(bytes).digest('hex')
  writeFileSync(join(tmp,zip+'.sha256'),sha+'  '+zip+'\n')
  for(const file of [zip,zip+'.sha256'])renameSync(join(tmp,file),join(destination,file))
  console.log('Verified',version,files.length,'assets,',(bytes.length/1024/1024).toFixed(1),'MiB',join(destination,zip))
}finally{
  rmSync(tmp,{recursive:true,force:true})
}
