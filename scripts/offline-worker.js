// scripts/offline.mjs prepends this distribution's bundle and SHA-256s.
const base=self.registration.scope
const prefix='apollo-11-'+base+'#'
const version=prefix+bundle
const receipt=new URL('__offline-receipt__',base).href
const index=new URL('index.html',base).href
const inventory=new Map(Object.entries(checks).map(([path,sum])=>[new URL(path,base).href,sum]))
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))

async function completed(){
  const found=[]
  for(const name of (await caches.keys()).reverse()){
    if(!name.startsWith(prefix)||name===version)continue
    const store=await caches.open(name)
    const hit=await store.match(receipt)
    if(hit)found.push({name,store,checks:await hit.json()})
  }
  return found
}
async function missing(store){
  const have=new Set((await store.keys()).map(req=>req.url))
  return [...inventory.keys()].filter(url=>!have.has(url))
}
// Integrity checks the full response before it can enter the new cache.
// Save each success independently, including when a later fetch fails.
async function acquire(store,url,prior){
  const integrity=inventory.get(url)
  let response
  if(prior?.checks[url]===integrity)response=await prior.store.match(url)
  if(!response){
    response=await fetch(url,{cache:'no-store',integrity})
    if(!response.ok)throw Error('Unable to save '+url)
  }
  await store.put(url,response)
}
async function fill(store,prior){
  const todo=await missing(store)
  const load=async()=>{
    while(todo.length){
      const url=todo.shift()
      try{await acquire(store,url,prior)}catch{
        await delay(215)
        try{await acquire(store,url)}catch{/* Keep other verified assets available for the next attempt. */}
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(todo.length,12)},load))
  return !(await missing(store)).length
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const store=await caches.open(version)
  const [prior]=await completed()
  if(!await fill(store,prior))throw Error('Offline update incomplete')
  await store.put(receipt,new Response(JSON.stringify(Object.fromEntries(inventory))))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // A tab using the previous build may still need a lazy-loaded JS chunk.
  const [prior]=await completed()
  await self.clients.claim()
  for(const name of await caches.keys()){
    if(name.startsWith(prefix)&&name!==version&&name!==prior?.name)await caches.delete(name)
  }
})()))
let checking
async function verify(){
  const store=await caches.open(version)
  if(!await fill(store))return false
  if(!await store.match(receipt))await store.put(receipt,new Response(JSON.stringify(Object.fromEntries(inventory))))
  return true
}
self.addEventListener('message',event=>{
  if(event.data!=='check-offline'||!event.ports[0])return
  checking??=verify().catch(()=>false).finally(()=>checking=undefined)
  event.waitUntil(checking.then(ready=>event.ports[0].postMessage({bundle,ready})))
})
async function nextPage(build){
  const cacheName=prefix+build
  const read=async()=>{
    if(await caches.match(receipt,{cacheName}))return caches.match(index,{cacheName})
  }
  const ready=await read()
  if(ready)return ready
  // A reconnect can start a background update just as the tab requests a
  // new page. An update from this worker can then queue behind a new
  // worker taking control of this very navigation. Wait for the receipt,
  // which is written after integrity checks but before activation.
  let failed=false
  const registration=self.registration
  const observe=worker=>{
    if(worker){
      const changed=()=>{if(worker.state==='redundant')failed=true}
      worker.addEventListener('statechange',changed)
      changed()
    }
  }
  if(registration.installing)observe(registration.installing)
  else registration.update().then(()=>observe(registration.installing)).catch(()=>{failed=true})
  const until=Date.now()+5900
  while(!failed&&Date.now()<until){
    await delay(110)
    const page=await read()
    if(page)return page
  }
  return read()
}
async function navigate(store,req){
  const saved=await store.match(index)
  if(!saved)return fetch(req)
  try{
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),1800)
    const page=await fetch(req,{cache:'no-store',signal:controller.signal}).finally(()=>clearTimeout(timeout))
    if(page.ok){
      const build=(await page.text()).match(/data-bundle="([a-f0-9]+)"/)?.[1]
      if(build&&build!==bundle){
        const next=await nextPage(build)
        if(next)return next
      }
    }
  }catch{/* The installed page also understands chapter and mission URLs. */}
  return saved
}
async function audioRange(range,hit){
  // Streamed music and recordings issue a single byte range, particularly
  // when resuming on touch devices. Keep the full file in Cache Storage.
  const pair=/^bytes=(\d*)-(\d*)$/i.exec(range)
  if(!pair||!(pair[1]||pair[2]))return hit
  const body=await hit.blob(),size=body.size
  const start=pair[1]?Number(pair[1]):Math.max(0,size-Number(pair[2]))
  const end=pair[1]&&pair[2]?Math.min(Number(pair[2]),size-1):size-1
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  const headers=new Headers(hit.headers)
  headers.delete('Content-Encoding')
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
  headers.set('Content-Length',String(end+1-start))
  headers.set('Accept-Ranges','bytes')
  return new Response(body.slice(start,end+1),{status:206,headers})
}
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||!req.url.startsWith(base))return
  const url=new URL(req.url)
  url.search='';url.hash=''
  const key=url.href
  event.respondWith((async()=>{
    const store=await caches.open(version)
    if(key===base||key===index)return navigate(store,req)
    let hit=await store.match(key)
    if(!hit&&inventory.has(key)){
      await acquire(store,key)
      hit=await store.match(key)
    }
    if(!hit&&/\.(js|css)$/.test(url.pathname)){
      const [prior]=await completed()
      hit=await prior?.store.match(key)
    }
    if(!hit)return fetch(req)
    const range=req.headers.get('Range')
    // Any audio format the music folders accept (src/sound/music.ts).
    return range&&/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(url.pathname)?audioRange(range,hit):hit
  })())
})
