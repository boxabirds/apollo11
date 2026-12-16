const $=s=>document.querySelector(s)
const list=$('#speakers'), session=$('#session'), status=$('#status'), volume=$('#volume')
const names=['Original tape','AI recreation','AI guidance','Default intercom']
const mark=shape=>'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="'+shape+'"/></svg>'
const triangle=mark('M5 2.5L18 10 5 17.5Z'),bars=mark('M4 3h4v14H4zM12 3h4v14h-4z')
const double=mark('M1 3L10 10 1 17ZM10 3L19 10 10 17Z'),stop=mark('M3 3h14v14H3Z')
const pairButtons=Array.from(document.querySelectorAll('.pair'))
let collection=[],speaker=-1,reels=[],ctx,gain,source,sequence=0,active=-1,which=0,pair=-1,clock=0
const raw=new Map(),decoded=new Map()
const buf=path=>{
  let promise=raw.get(path)
  if(!promise){
    promise=fetch('./listen/'+path).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()})
    raw.set(path,promise)
    promise.catch(()=>raw.delete(path))
  }
  return promise
}
function levels(){
  $('output').textContent=Math.round(+volume.value*100)+'%'
  if(gain)gain.gain.setTargetAtTime(+volume.value,ctx.currentTime,.01)
  try{localStorage.setItem('apollo11:listener',volume.value)}catch{}
}
try{volume.value=localStorage.getItem('apollo11:listener')??volume.value}catch{}
levels()
volume.oninput=levels
function show(i){
  const t=reels[i],at=Math.max(0,Math.min(t.length,t.pos))
  t.el.querySelector('.wave').style.setProperty('--pos',(100*at/t.length)+'%')
  t.seek.value=String(at)
  t.el.querySelector('.time').textContent=at.toFixed(1)+' / '+t.length.toFixed(1)+' s'
}
function setControls(){
  for(const [i,t] of reels.entries()){
    const live=i===active
    t.el.classList.toggle('active',live)
    t.play.innerHTML=live?bars:triangle
    t.play.setAttribute('aria-label',(live?'Pause ':'Play ')+names[i])
    show(i)
  }
  for(const b of pairButtons){
    const live=pair===+b.dataset.pair
    b.innerHTML=live?stop+'Stop pair':double+'Play both'
    b.setAttribute('aria-pressed',String(live))
    b.setAttribute('aria-label',(live?'Stop ':'Play ')+(+b.dataset.pair?'game dialogue':'mission recording')+' pair')
  }
}
function pause(reset=false){
  const i=active,old=source
  sequence++
  if(old){
    old.onended=null
    reels[i].pos=Math.min(ctx.currentTime-clock,reels[i].length)
    old.stop();old.disconnect()
    source=undefined
  }
  if(reset)for(const t of reels)t.pos=0
  pair=-1;active=-1
  setControls()
}
async function start(i,offset=0,stand= -1){
  pause()
  const id=sequence,t=reels[i]
  which=active=i;pair=stand
  for(const r of reels)if(t!==r&&stand===-1)r.pos=0
  t.pos=offset>=t.length-.018?0:offset
  status.textContent=''
  setControls()
  try{
    if(!ctx){
      ctx=new (window.AudioContext||window.webkitAudioContext)()
      gain=ctx.createGain();gain.gain.value=+volume.value
      gain.connect(ctx.destination)
    }
    if(ctx.state!=='running')await ctx.resume()
    let data=decoded.get(t.file)
    if(!data){
      data=await ctx.decodeAudioData((await buf(t.file)).slice(0))
      decoded.set(t.file,data)
    }
    if(sequence!==id)return
    const node=source=ctx.createBufferSource()
    node.buffer=data
    t.seek.max=String(t.length=data.duration)
    node.connect(gain)
    clock=ctx.currentTime-t.pos
    node.onended=()=>{
      if(sequence!==id)return
      node.disconnect();source=undefined
      t.pos=t.length
      active=-1;setControls()
      if(stand===i){
        setTimeout(()=>{if(sequence===id)void start(i+1,0,i)},370)
      }else{pair=-1;setControls()}
    }
    node.start(0,t.pos)
    function tick(){
      if(id!==sequence||active!==i)return
      t.pos=Math.min(ctx.currentTime-clock,t.length)
      show(i)
      requestAnimationFrame(tick)
    }
    tick()
  }catch(error){
    if(sequence===id){pause();status.textContent='This take could not play. Press play to try again.';console.error(error)}
  }
}
function play(i){
  if(active===i)pause()
  else void start(i,reels[i].pos)
}
function row(t,i){
  const el=document.createElement('div')
  el.className='track '+['original','clone','guide','stock'][i]
  const p=t.bars.map((v,k)=>'M'+(k*3+1)+' '+(50-v/2)+'v'+Math.max(1.6,v)).join('')
  const wave=(kind)=>'<svg class="'+kind+'" viewBox="0 0 '+(3*t.bars.length)+' 100" preserveAspectRatio="none" aria-hidden="true"><path d="'+p+'" stroke="currentColor" stroke-width="2.08"/></svg>'
  el.innerHTML='<button class="play"></button><div class="track-body"><div class="track-head"><b><kbd>'+(i+1)+'</kbd>'+names[i]+'</b><span class="time"></span></div><div class="wave">'+wave('rest')+wave('done')+'<input type="range" min="0" step=".001" max="'+t.length+'" value="0" aria-label="Seek '+names[i]+'"></div></div>'
  document.querySelector(i<2?'#history':'#game').append(el)
  t={...t,pos:0,el,play:el.querySelector('.play'),seek:el.querySelector('input')}
  t.play.onclick=()=>play(i)
  let resume=false
  t.seek.oninput=()=>{
    const value=+t.seek.value
    if(active>=0||pair!==-1){resume=active===i;pause()}
    which=i;t.pos=value;show(i)
  }
  t.seek.onchange=()=>{
    if(resume)void start(i,t.pos)
    resume=false
  }
  void buf(t.file)
  return t
}
function choose(i){
  if(speaker===i)return
  pause(true);speaker=i;which=0
  const r=collection[i]
  for(const [k,b] of [...list.children].entries())b.setAttribute('aria-pressed',String(i===k))
  $('#history').replaceChildren()
  $('#game').replaceChildren()
  $('#phase').textContent=r.phase
  $('#source').href=r.source
  $('#source').textContent='T+'+r.met+' ↗'
  $('#portrait').href='https://images.nasa.gov/details/'+r.img
  $('#portrait').textContent='NASA '+r.img+' ↗'
  $('#spoken').textContent='“'+r.line+'”'
  $('#written').textContent='“'+r.guide+'”'
  status.textContent=''
  reels=r.tracks.map(row)
  setControls()
  session.hidden=false
  try{history.replaceState(null,'','#'+r.role.toLowerCase())}catch{}
}
for(const btn of pairButtons)btn.onclick=()=>{
  const i=+btn.dataset.pair
  if(pair===i)pause(true)
  else{pause(true);void start(i,0,i)}
}
document.addEventListener('keydown',ev=>{
  if(ev.metaKey||ev.ctrlKey||ev.altKey||!reels.length||ev.repeat)return
  if(ev.key==='Escape'){pause(true);return}
  if(ev.target instanceof HTMLInputElement&&ev.key.startsWith('Arrow'))return
  if(ev.key===' '&&ev.target instanceof HTMLButtonElement&&ev.target.matches(':focus-visible'))return
  if(ev.key===' ')play(which)
  else if(/^[1234]$/.test(ev.key))play(+ev.key-1)
  else if(ev.key==='ArrowLeft'||ev.key==='ArrowRight'){
    choose((speaker+collection.length+(ev.key==='ArrowLeft'?-1:1))%collection.length)
    if(list.contains(document.activeElement))list.children[speaker].focus()
  }else return
  ev.preventDefault()
})
window.addEventListener('pagehide',()=>pause())
try{
  collection=await (await fetch('./listen/reels.json')).json()
  for(const [i,r] of collection.entries()){
    const item=document.createElement('button')
    item.className='pick'
    item.innerHTML='<img alt="" src="./listen/'+r.img+'.jpg"><div><span class="name">'+r.speaker+'</span><small>'+r.title+'</small></div>'
    item.onclick=()=>choose(i)
    list.append(item)
  }
  choose(Math.max(0,collection.findIndex(r=>r.role.toLowerCase()===location.hash.slice(1))))
}catch(error){status.textContent='The local recordings are unavailable. Reload to try again.';console.error(error)}
