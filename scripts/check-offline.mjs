// Verify the built distribution on a fresh loopback origin. The second
// release exists in memory only. Hold back one file and corrupt another
// to prove the old application survives a failed install.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {createServer} from 'node:http'
import {chromium} from 'playwright'

const root=resolve('dist')
const worker=await readFile(root+'/sw.js','utf8')
const page1=await readFile(root+'/index.html','utf8')
const [head,first,records]=worker.match(/^const bundle="([\da-f]+)",checks=(.+)/)
const next=createHash('sha256').update(first).digest('hex').slice(0,15)
const checks=JSON.parse(records)
const page2=page1.replace('data-bundle="'+first+'"','data-bundle="'+next+'"')
const checksum=text=>'sha256-'+createHash('sha256').update(text).digest('base64')
const probes={'lab/broken.bin':'complete replacement','lab/verified.bin':'keep during interruption','lab/partial.bin':'all the bytes'}
for(const [p,body] of Object.entries({...probes,'index.html':page2}))checks[p]=checksum(body)
const worker2='const bundle="'+next+'",checks='+JSON.stringify(checks)+worker.slice(head.length)
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.mp3':'audio/mpeg',
  '.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'}
let update=false,interrupt=false
const count={}
const server=createServer(async(req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost/').pathname).slice(1)||'index.html'
  const path=resolve(root,name)
  if(!path.startsWith(root+sep)){res.writeHead(404);res.end();return}
  count[name]=(count[name]||0)+1
  if(interrupt&&name==='lab/broken.bin'){res.writeHead(503);res.end();return}
  try{
    const bytes=Buffer.from(update&&name==='sw.js'?worker2:update&&name==='index.html'?page2:
      update&&Object.hasOwn(probes,name)?(interrupt&&name==='lab/partial.bin'?'incorrect bytes':probes[name]):await readFile(path))
    res.writeHead(200,{'Cache-Control':'no-cache','Content-Length':bytes.length,'Content-Type':types[extname(name)]||'application/octet-stream'})
    res.end(bytes)
  }catch{res.writeHead(404);res.end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const ctx=await browser.newContext({viewport:{width:971,height:652}})
  const page=await ctx.newPage()
  page.on('pageerror',console.error)
  const load=async(name,version)=>{
    if(process.env.DEBUG_CACHE)console.log('starting',name,new Date())
    await page.goto(origin+'?diagnostics&learn=rcu')
    if(process.env.DEBUG_CACHE)console.log(name,'nav',await page.evaluate(async()=>[document.documentElement.dataset.bundle,...await Promise.all((await caches.keys()).map(async n=>{
      const v=await caches.open(n)
      return [n.split('#').at(-1),!!await v.match('__offline-receipt__'),(await (await v.match('index.html'))?.text())?.slice(35,75)]
    }))]),count['index.html'],count['sw.js'])
    await page.waitForFunction(()=>window.study?.equipment&&window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:14000}).catch(async e=>{
      console.error(await page.evaluate(async()=>[document.body.innerText.slice(-125),document.documentElement.dataset.bundle,document.documentElement.dataset.offline,await caches.keys()]))
      throw e
    })
    const stats=await page.evaluate(async()=>{
      const build=document.documentElement.dataset.bundle
      const store=await caches.open('apollo-11-'+location.origin+'/#'+build)
      return [build,(await store.keys()).length,!!navigator.serviceWorker.controller]
    })
    console.log(name,...stats)
    assert.equal(stats[0],version)
    assert.equal(stats[1],Object.keys(checks).length+1-(version===first?3:0))
    assert(stats[2])
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.rehearsal),'loaded')
  }
  const range=async(spec,expected)=>{
    const part=await page.evaluate(async spec=>{
      const r=await fetch('listen/height-a.mp3',{headers:{Range:spec}})
      return [r.status,r.headers.get('content-range'),[...new Uint8Array(await r.arrayBuffer())]]
    },spec)
    const file=await readFile(root+'/listen/height-a.mp3')
    if(!expected){assert.deepEqual(part,[416,'bytes */'+file.length,[]]);return}
    const [lo,hi]=expected.map(x=>x<0?file.length+x:x)
    assert.deepEqual(part,[206,'bytes '+lo+'-'+hi+'/'+file.length,[...file.subarray(lo,hi+1)]])
  }
  await load('initial',first)
  const rehearsal=await page.getAttribute('meta[name=rehearsal]','content')
  const large=['assets/world/moon8.webp','assets/world/apollo11-earth.webp',rehearsal]
  const initial=large.map(path=>count[path])
  assert(initial.every(n=>n>0))
  interrupt=update=true
  await load('interrupted',first)
  assert(count['lab/broken.bin']>=1&&count['lab/partial.bin']>=1)
  assert.equal(count['lab/verified.bin'],1)
  const partialKey='apollo-11-'+origin+'#'+next
  const partial=await page.evaluate(async key=>{
    const cache=await caches.open(key)
    return Promise.all(['__offline-receipt__','lab/broken.bin','lab/partial.bin','lab/verified.bin'].map(async p=>!!await cache.match(p)))
  },partialKey)
  assert.deepEqual(partial,[false,false,false,true])
  await ctx.setOffline(true)
  await load('old build without network',first)
  await range('bytes=19-115',[19,115]);await range('bytes=-32',[-32,-1]);await range('bytes=88888888-')
  interrupt=false
  await ctx.setOffline(false)
  if(process.env.DEBUG_CACHE)console.log('reconnection',new Date(),await page.evaluate(()=>[document.documentElement.dataset.offline,navigator.onLine]))
  // Navigate at the reconnection itself, before the new worker has
  // claimed the page. It must not serve stale HTML with the new models.
  if(process.env.DEBUG_CACHE)console.log('receipt',new Date(),await page.evaluate(async()=>[(await navigator.serviceWorker.getRegistration())?.installing?.state,document.documentElement.dataset.offline]))
  await load('updated',next)
  assert.equal(count['lab/verified.bin'],1,'should resume, not fetch the same file twice')
  large.forEach((path,i)=>assert.equal(count[path],initial[i],path+' was downloaded again'))
  // A deleted cache entry must be repaired even if the name still exists.
  await page.evaluate(async key=>(await caches.open(key)).delete('lab/broken.bin'),partialKey)
  await load('repaired',next)
  assert.equal(await page.evaluate(()=>fetch('lab/broken.bin').then(r=>r.text())),probes['lab/broken.bin'])
  await ctx.setOffline(true)
  await load('updated without network',next)
  await range('bytes=11-17',[11,17])
  const app=await page.evaluate(async()=>{
    const url=document.querySelector('link[rel=manifest]').href
    const req=await fetch(url)
    const m=await req.json()
    const sizes=[]
    for(const ico of [...m.icons,{src:document.querySelector('link[rel=apple-touch-icon]').href}]){
      const img=new Image()
      img.src=new URL(ico.src,url).href
      await img.decode()
      sizes.push([img.naturalWidth,img.naturalHeight])
    }
    const pages=[]
    for(const item of m.shortcuts){
      const res=await fetch(new URL(item.url,url))
      pages.push([res.status,(await res.text()).includes('<title>')])
    }
    return {type:req.headers.get('content-type'),home:new URL(m.start_url,url).href,sizes,pages}
  })
  assert.equal(app.type,'application/manifest+json')
  assert.equal(app.home,origin)
  assert.deepEqual(app.sizes,[[192,192],[512,512],[512,512],[180,180]])
  assert.deepEqual(app.pages,[[200,true],[200,true],[200,true]])
  await page.goto(origin+'listen.html')
  await page.waitForSelector('.pick')
  await page.click('header a.id')
  await page.waitForFunction(()=>document.querySelector('#viewport')?.width>800&&document.documentElement.dataset.offline==='ready',null,{timeout:25000})
  assert.equal(page.url(),origin)
  console.log('Resume, integrity, reuse, repair, ranged audio, app icons and offline shortcuts passed')
}finally{
  await browser.close()
  server.close()
}
