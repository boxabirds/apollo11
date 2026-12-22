const captions:Record<string,string>={
  installing:'Saving for offline play…',checking:'Checking files…',ready:'Ready',
  incomplete:'Incomplete · reconnect to retry',unavailable:'Unavailable',updating:'Update in progress',refresh:'Update ready · reload to play',
  off:'Off · saves about 260 MB'
}
export const offlineLabel=()=>captions[document.documentElement.dataset.offline??'']??'Unavailable'
function mark(value:string){
  document.documentElement.dataset.offline=value
  const label=document.querySelector('#offline-status')
  if(label)label.textContent=offlineLabel()
}

type Receipt={bundle:string;ready:boolean}

// A navigation can receive a complete build just before its worker
// takes control. During that handover some requests bypass both workers.
// Read this document's verified files directly until the controller
// confirms the same build. A missing file still goes through fetch.
let starting:Cache|undefined
export async function assetResponse(url:string){
  if(starting){
    const hit=await starting.match(url).catch(()=>undefined)
    if(hit)return hit
  }
  return fetch(url)
}

// A cache name is allocated at the start of installation. Only the
// controlling worker can report that its full set of files is present.
function status(worker:ServiceWorker){
  return new Promise<Receipt|undefined>(resolve=>{
    const channel=new MessageChannel()
    const timer=setTimeout(()=>finish(),4000)
    function finish(check?:Receipt){
      channel.port1.close();clearTimeout(timer);resolve(check)
    }
    channel.port1.onmessage=event=>finish(event.data)
    try{worker.postMessage('check-offline',[channel.port2])}catch{finish()}
  })
}

// The whole game is about 260 MB, so saving it for offline play is the
// player's choice and starts off. A browser that already holds a saved copy
// from an earlier version keeps it, and keeps it up to date.
const choiceKey='apollo11:offline'
function choice(){
  try{return localStorage.getItem(choiceKey)}catch{return null}
}
export const wantsOffline=(chosen:string|null,saved:boolean)=>chosen===null?saved:chosen==='true'
export const offlineSupported=()=>import.meta.env.PROD&&'serviceWorker' in navigator
export const offlineOn=()=>offlineSupported()&&wantsOffline(choice(),!!navigator.serviceWorker.controller)

/** Turns offline play on or off. Off also frees the space the copy took. */
export async function setOffline(on:boolean){
  try{localStorage.setItem(choiceKey,String(on))}catch{/* Holds for this visit only. */}
  if(on)return offline(true)
  const scope=new URL(import.meta.env.BASE_URL,location.href).href
  starting=undefined
  mark('off')
  const registration=await navigator.serviceWorker.getRegistration(scope)
  await registration?.unregister()
  for(const name of await caches.keys())if(name.startsWith('apollo-11-'+scope+'#'))await caches.delete(name)
}

export async function offline(asked=false){
  if(!offlineSupported())return
  if(!asked&&!offlineOn()){mark('off');return}
  const workers=navigator.serviceWorker,html=document.documentElement
  const build=html.dataset.bundle
  if(!build)return
  const scope=new URL(import.meta.env.BASE_URL,location.href)
  const verify=async()=>{
    const worker=workers.controller
    if(!worker||choice()==='false')return
    const check=await status(worker)
    if(worker!==workers.controller||!check)return
    if(check.ready&&check.bundle===build)starting=undefined
    mark(!check.ready?'incomplete':check.bundle===build?'ready':'refresh')
  }
  const register=async()=>{
    const reg=await workers.register(new URL('sw.js',scope),{updateViaCache:'none'})
    const pending=reg.installing
    pending?.addEventListener('statechange',()=>{
      if(pending.state==='redundant'&&!workers.controller)mark('incomplete')
    })
    return reg
  }
  workers.addEventListener('controllerchange',verify)
  // A partly filled store survives a dropout. Resume on reconnect
  // without reloading the page or interrupting a running mission.
  window.addEventListener('online',()=>{
    if(choice()==='false')return
    void register().then(async reg=>{
      await verify()
      if(!reg.installing&&!reg.waiting)await reg.update()
    }).catch(()=>{})
  })
  try{
    const controller=workers.controller
    mark(controller?'checking':'installing')
    const registration=await register()
    // Returning from the original, network-first service worker can
    // deliver new HTML before the matching models and atlas are ready.
    const name='apollo-11-'+scope.href+'#'+build
    if(controller&&controller===workers.controller&&!await caches.has(name)){
      mark('updating')
      await new Promise<void>(resolve=>{
        const timeout=setTimeout(done,8500)
        function done(){
          clearTimeout(timeout)
          workers.removeEventListener('controllerchange',done)
          resolve()
        }
        workers.addEventListener('controllerchange',done)
        if(workers.controller!==controller)done()
        else if(!registration.installing&&!registration.waiting)void registration.update().catch(done)
      })
    }else if(controller&&(registration.installing||registration.waiting||registration.active!==controller)){
      const store=await caches.open(name)
      if(await store.match(new URL('__offline-receipt__',scope)))starting=store
    }
    void workers.ready.then(verify).catch(()=>{})
  }catch{
    // Local loopback and the normal HTTP cache work without SW permission.
    mark('unavailable')
    if(workers.controller)void verify()
  }
}
