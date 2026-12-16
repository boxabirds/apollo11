// Generate an atomic offline cache from the actual distribution. Incomplete
// cache installs never replace the previous working service worker.
import {mkdirSync,copyFileSync,readdirSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname,relative,join} from 'node:path'
const root='.local/publish/'
const files=readdirSync(root,{recursive:true,withFileTypes:true})
.filter(d=>d.isFile()&&d.name!=='sw.js'&&!d.name.startsWith('.'))
.map(d=>relative(root,join(d.parentPath,d.name))).sort()
const worker=readFileSync(new URL('./offline-worker.js',import.meta.url),'utf8')
const hash=createHash('sha256').update(worker)
const checks={}
const digest=(bytes)=>'sha256-'+createHash('sha256').update(bytes).digest('base64')
for(const p of files){
  const sum=checks[p]=digest(readFileSync(root+p))
  hash.update(p).update(sum)
}
const bundle=hash.digest('hex').slice(0,15)
const html=readFileSync(root+'index.html','utf8').replace('<html lang="en">','<html lang="en" data-bundle="'+bundle+'">')
writeFileSync(root+'index.html',html)
checks['index.html']=digest(html)
const serviceWorker='const bundle='+JSON.stringify(bundle)+',checks='+JSON.stringify(checks)+'\n'+worker
writeFileSync(root+'sw.js',serviceWorker)
console.log('Offline cache',bundle,files.length,'files')

// Publish the index last. A failed build never uninstalls the previous game.
const release=[...files.filter(file=>file!=='index.html'),'sw.js','index.html']
for(const file of release){
  const final='dist/'+file
  mkdirSync(dirname(final),{recursive:true})
  copyFileSync(root+file,final+'.new')
  renameSync(final+'.new',final)
}

// Keep staging intact on publication failure. After a successful install,
// release only the copies we published, leaving other local files alone.
for(const file of release)unlinkSync(root+file)
