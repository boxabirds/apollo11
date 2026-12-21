// Use a fresh, offline Chrome profile. No injected inputs or clock changes.
// CHECK_DIR=artifacts/insertion [HARD=1] [TOUCH=1 | MOUSE=1] [CREW=1] [SHORT=1]
// [GUIDE=Automatic|Guided|Hints|Checklist] [DEMO=1] [VIEWPORT=390x844]
// node --import tsx scripts/check-insertion.mjs http://127.0.0.1:4197/
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {GET} from '../src/flight/transfer.ts'
import {controlById,keyId,cm} from '../src/flight/cabinControls.ts'
import {targetControl,targetAction} from '../src/flight/cabinJob.ts'
import {readDisplay} from '../src/agc/computer.ts'
import {directions,neighbour} from '../src/ui/cabinGuide.ts'
import {panelPoint} from '../src/world/cabinAim.ts'
import {lunarOrbit} from '../src/flight/handsOn.ts'

const e=process.env,hard=!!e.HARD,level=hard?'hard':'medium',touch=!!e.TOUCH,crew=!!e.CREW
const pointer=touch||!!e.MOUSE,guide=e.GUIDE||'Automatic',manual=hard&&['Hints','Checklist'].includes(guide)
const root=process.argv[2]??'http://127.0.0.1:4197/',out=e.CHECK_DIR||'artifacts/insertion/'+[level,touch?'touch':'keys',crew?'crew':'fly'].join('-')
const viewport=e.VIEWPORT?{width:+e.VIEWPORT.split('x')[0],height:+e.VIEWPORT.split('x')[1]}:touch?{width:390,height:844}:{width:1280,height:832}
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport,hasTouch:touch,deviceScaleFactor:+e.DPR||1})
const page=await ctx.newPage(),issues=[],checks=[]
page.setDefaultTimeout(10000)
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
page.on('pageerror',ex=>issues.push(String(ex)))
const wait=(fn,arg,timeout=30000)=>page.waitForFunction(fn,arg,{timeout})
const delay=t=>page.waitForTimeout(t)
const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click()
const action=(name,scope='')=>click(scope+' [data-do="'+name+'"]')
const press=key=>page.keyboard.press(key)
const current=()=>page.evaluate(()=>{
  const m=flight,s=m.s,j=s.cabin
  const marker=document.querySelector('#cab-focus')
  return {time:s.time,phase:s.phase,stage:j?.stage,crew:j?.crew,mode:world.mode,handover:j?.handover,line:j?.line,cursor:j?.cursor,
    done:j?.pilotSteps,assist:j?.crewSteps,errors:j?.errors,check:[j?.pitchChecked,j?.yawChecked],failure:s.failure,
    id:!marker?.hidden&&marker?.dataset.controlId,goal:document.querySelector('#task-goal')?.textContent,
    page:document.querySelector('#insert-meta:not([hidden]) span')?.textContent.split(' · ')[0],
    message:document.querySelector('#insert-state')?.innerText,notice:document.querySelector('.panel h2')?.innerText}
})
const dsky=()=>page.evaluate(()=>flight.s.cabin.flight.computer).then(readDisplay)
async function snap(name){
  const state=await current()
  checks.push({name,state})
  if(name==='start')assert.equal(state.page,hard?'F5-2':'F5-4')
  if(name==='authorise')assert.equal(state.page,'F5-5')
  if(name.startsWith('orbitCheck-'))assert.equal(state.page,'F5-6')
  if(name.startsWith('confirmOrbit-')||name.startsWith('idle-'))assert.equal(state.page,'F5-7')
  console.log(new Date().toISOString().slice(11,19),name,(state.time-GET.loi).toFixed(1),state.stage,state.id||'-',state.mode,state.failure||'')
  if(!e.QUIET)await page.screenshot({path:out+'/'+name+'.jpg',quality:91,type:'jpeg'})
}
async function stage(stage,timeout=130000){
  await wait(stage=>flight.s.failure||flight.s.cabin?.stage===stage,stage,timeout)
  const state=await current()
  assert.equal(state.failure,'',stage+' '+JSON.stringify(state))
  assert.equal(state.stage,stage)
}
const canvasTarget=async(id)=>{
  await wait(id=>{
    const t=document.querySelector('#cab-focus')
    return !t.hidden&&t.dataset.controlId===id
  },id,5000)
  return settled(id,()=>page.evaluate(()=>{
    const rect=document.querySelector('#cab-focus').getBoundingClientRect()
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2,el=document.elementFromPoint(x,y)
    return {x,y,width:rect.width,tag:el?.tagName,top:el?.outerHTML.slice(0,96)}
  }))
}
// On the cut back from the exterior the switch travels up through the
// bottom card. Test a stationary target, and fail if the card stays on top.
async function settled(id,read){
  const start=Date.now()
  let p=await read()
  while(Date.now()-start<4200){
    await delay(110)
    const last=p
    p=await read()
    if(p.tag==='CANVAS'&&last.tag==='CANVAS'&&Math.hypot(p.x-last.x,p.y-last.y)<2)return p
  }
  assert.fail(id+' never settled clear of the controls at '+JSON.stringify(p))
}
// Compute the contact from the actual view-projection matrix. This
// also works when a checklist leaves the target unmarked.
async function projected(id){
  const v=controlById.get(id)
  return settled(id,()=>page.evaluate(([a,b,c])=>{
    const d=r.frame.cam.vp.elements
    const row=i=>a*d[i]+b*d[i+4]+c*d[i+8]+d[i+12]
    const rect=document.querySelector('#viewport').getBoundingClientRect()
    const x=rect.left+rect.width*.5*(1+row(0)/row(3))
    const y=rect.top+rect.height*.5*(1-row(1)/row(3))
    const el=document.elementFromPoint(x,y)
    return {x,y,tag:el?.tagName,top:el?.outerHTML.slice(0,146)}
  },panelPoint(v.x,v.y,v.key?.007:.022).toArray()))
}
async function arrows(id){
  if(!(await current()).id){
    await press('ArrowRight')
    await wait(()=>!document.querySelector('#cab-focus').hidden)
  }
  const from=controlById.get((await current()).id)
  const walk=new Map([[from,[]]])
  for(const [v,path] of walk){
    if(v.id===id){
      for(const k of path)await press(k)
      await canvasTarget(id)
      return
    }
    for(const k in directions){
      const next=neighbour(v,k)
      if(!walk.has(next))walk.set(next,[...path,k])
    }
  }
  throw Error('Cannot reach '+id+' from '+from.id)
}
async function tapControl(id){
  const {x,y}=await projected(id)
  if(touch)await page.touchscreen.tap(x,y)
  else await page.mouse.click(x,y)
}
async function commandCopy(){
  const original=await page.evaluate(()=>JSON.stringify([flight.s,flight.checkpoint]))
  await action('computer','.task-panel')
  await page.locator('.computer-panel').waitFor()
  const stage=n=>wait(n=>document.querySelector('.computer-panel')?.dataset.stage===n,n,40000)
  const training=key=>click('.computer-panel [data-train="'+key+'"]')
  await stage('0')
  assert(await page.locator('#agc-lesson').isHidden())
  await snap('copy')
  await training('show')
  await stage('done')
  assert.equal(await page.locator('#agc-mode').innerText(),'Demonstrated')
  await training('retry')
  await stage('0')
  const command=hard?['VERB','3','7','ENTR','4','0','ENTR']:['PRO']
  for(const key of command)await click('.computer-panel [data-key="'+key+'"]')
  await stage('done')
  assert.equal(await page.locator('#agc-mode').innerText(),'Complete')
  await snap('copy-flown')
  await training('next')
  await page.locator('.task-panel').waitFor()
  assert(await page.evaluate(before=>before===JSON.stringify([flight.s,flight.checkpoint]),original),'paused copy changed the flight')
}
async function checkHelp(){
  if(touch)await action('task','#insert-tools')
  else await press('?')
  await page.locator('.task-panel').waitFor()
  const t=(await current()).time
  if(hard){
    assert.equal(await page.locator('#cabin-help').inputValue(),'Automatic')
    if(guide!=='Automatic'){
      await page.selectOption('#cabin-help',guide)
      assert.equal(await page.locator('#cabin-help').inputValue(),guide)
    }
    if(!e.SHORT){
      await action('control-learn','.task-panel')
      await wait(()=>window.study?.slug==='agc')
      await snap('learn')
      await press('Escape')
      await page.locator('.task-panel').waitFor()
    }
  }
  if(e.COPY)await commandCopy()
  await delay(410)
  await snap('help')
  assert.equal((await current()).time,t)
  if(!pointer)await press('l')
  else await action('task-act','.task-panel')
  await wait(()=>world.mode===2&&!document.querySelector('.task-panel'))
}
async function start(){
  await directStart(page,{looked:true,learnHint:true})
  await page.goto(root+'?diagnostics&chapter=loi&level='+level)
  await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,120000)
  await ctx.setOffline(true)
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  console.log('bundle',await page.evaluate(()=>document.documentElement.dataset.bundle),level,viewport)
  if(hard){
    assert.equal(await page.locator('#cabin-controls').isChecked(),false)
    await click('#cabin-controls')
    assert.equal(await page.locator('#cabin-controls').isChecked(),true)
  }else assert.equal(await page.locator('#cabin-controls').count(),0)
  if(!e.QUIET)await page.screenshot({path:out+'/home.jpg',quality:89,type:'jpeg'})
  await action('start')
  await wait(()=>window.flight?.s.cabin&&world.mode===2&&!document.querySelector('#insertion').hidden)
  await delay(1250)
  await snap('start')
  await canvasTarget(hard?keyId('VERB'):keyId('PRO'))
  await checkHelp()
  if(!pointer){
    await press('c')
    await wait(()=>world.mode!==2)
    await delay(850)
    await snap('outside')
    await press('l')
    await wait(()=>world.mode===2)
    await delay(900)
    await snap('locate')
    await press('Space')
    await delay(150)
    const t=(await current()).time
    await delay(390)
    assert.equal((await current()).time,t,'Space freezes the countdown')
    await press('Space')
    await wait(t=>flight.s.time>t,t)
  }
}
async function enter(test=false){
  if(pointer){
    if(test)await tapControl(keyId('PRO'))
    else await action('act','#insert-keys')
  }else await press('Enter')
}
async function missAndRetry(){
  await stage('authorise')
  const a=await current()
  assert(a.time-GET.loi< -9)
  await enter()
  await wait(()=>/Wait/.test(flight.s.cabin.message))
  assert.equal((await current()).stage,'authorise')
  assert.equal(await page.locator('#insert-keys .due').count(),0)
  await snap('early')
  await wait(()=>flight.s.cabin.handover==='request')
  await snap('prompt')
  const d=await dsky()
  assert.equal(d.verb+d.noun,'9940')
  await wait(()=>flight.s.failure&&document.querySelector('.panel [data-do=retry]'))
  await snap('missed')
  const miss=await current()
  assert.equal(miss.time,GET.loi)
  assert.equal(miss.phase,'loi')
  assert.match(miss.failure,/Ignition missed/)
  await action('retry','.panel')
  await wait(()=>!flight.s.failure&&flight.s.cabin.stage==='authorise')
  const b=await current()
  assert(b.time-GET.loi< -10)
  assert.deepEqual(b.check,[true,true])
  await snap('retry')
  if(!touch){
    await action('pause','.tools')
    await action('quit','.panel')
    await click('.resume')
    await wait(()=>window.flight?.s.cabin?.stage==='authorise'&&world.mode===2)
    const c=await current()
    assert(c.time-GET.loi< -8)
    assert.deepEqual(c.check,[true,true])
    await snap('resumed')
  }
}
async function authorise(){
  if(manual&&!pointer)await arrows(keyId('PRO'))
  await wait(()=>flight.s.cabin.handover==='request',null,100000)
  if(!hard)await page.locator('#insert-keys .due').waitFor({timeout:1500})
  await snap('authorise')
  await enter(pointer)
  await stage('ready',4000)
  if(!hard){
    await wait(()=>world.mode===0,null,2500)
    assert((await current()).time<GET.loi,'Medium releases the view before ignition')
  }
  await stage('burn',9000)
  await delay(650)
  await snap('ignition')
  assert.equal((await current()).phase,'capture')
}
async function medium(){
  const d=await dsky()
  assert.equal(d.verb+d.noun,'5025')
  assert.equal(d.registers[0].trim(),'00204')
  await enter(true)
  await stage('stroke',4500)
  await delay(1300)
  await snap('steering')
  await stage('enable')
  await snap('crew')
  if(!e.SHORT)await missAndRetry()
  else await stage('authorise')
  await authorise()
  await wait(()=>world.mode===0,null,8000)
  await delay(3200)
  await snap('burn')
  await stage('secure')
  await delay(950)
  await snap('secure')
}
async function operate(id,to,j){
  const v=controlById.get(id)
  if(v.key){
    if(pointer)await tapControl(id)
    else await press('Enter')
    return
  }
  if(pointer){
    await tapControl(id)
    if(v.kind!=='wheel'){
      const index=to==='OPEN'?0:v.positions.indexOf(to)
      await action('panel:choose.'+index,'#insert-keys')
      return
    }
  }
  const n=to==='OPEN'?0:v.positions.indexOf(to)-v.positions.indexOf(j.control.position[id])
  const due=async action=>{
    if(!manual&&v.kind==='wheel')await page.locator('#insert-keys .due[data-do="'+action+'"]').waitFor({timeout:1500})
  }
  for(let k=0;k<Math.abs(n);k++){
    await due(n<0?'panel:up':'panel:down')
    if(pointer)await action(n<0?'panel:up':'panel:down','#insert-keys')
    else await press(n<0?'Shift+ArrowUp':'Shift+ArrowDown')
  }
  await due('act')
  await enter()
}
async function hardJob(){
  if(!e.SHORT&&!pointer){
    await press('ArrowDown')
    await wait(()=>document.querySelector('#cab-focus').classList.contains('selected'))
    await press('l')
    await canvasTarget(keyId('VERB'))
    await press('Enter')
    await press('2')
    await wait(()=>flight.s.cabin.wrongEntry)
    await snap('wrong')
    await action('retry','#insert-tools')
    await wait(()=>flight.s.cabin.cursor===0&&!flight.s.cabin.wrongEntry)
    await delay(800)
  }
  const seen=new Set()
  let last='',since=Date.now(),count=0
  while(Date.now()-since<345000){
    const state=await current()
    assert(!state.failure,JSON.stringify(state))
    assert(!await page.evaluate(()=>flight.s.cabin.wrongEntry),'unexpected rejected entry at '+state.stage)
    if(state.stage==='done')break
    if(state.stage==='authorise'){
      await authorise()
      count++
      continue
    }
    const j=await page.evaluate(()=>{
      const j=flight.s.cabin
      return {stage:j.stage,level:j.level,line:j.line,cursor:j.cursor,control:j.control,handover:j.handover,acceptedAt:j.acceptedAt}
    })
    const id=targetControl(j),to=targetAction(j)
    const mark=[j.stage,j.line,j.cursor,id,to].join('/')
    if(!id||mark===last){
      if(!seen.has(j.stage)&&['count','stroke'].includes(j.stage)){
        await delay(1100);await snap(j.stage);seen.add(j.stage)
      }
      await delay(190)
      continue
    }
    last=mark
    const v=controlById.get(id)
    await delay(v.key&&j.cursor>0?240:id===cm.he1||id===cm.limit||id===cm.ems||id===cm.bankB&&to==='OPEN'?1350:900)
    // A camera glide can outlast the display change. Never operate
    // an earlier line on a newly selected panel.
    if(!await page.evaluate(([stage,line,cursor])=>{
      const next=flight.s.cabin
      return next?.stage===stage&&next.line===line&&next.cursor===cursor
    },[j.stage,j.line,j.cursor]))continue
    if(manual&&!pointer)await arrows(id)
    else if(!manual)await canvasTarget(id)
    else await projected(id)
    if(e.EACH||!seen.has(j.stage)||[cm.trimP,cm.he1,cm.bankA,cm.bankB].includes(id)){
      await snap(j.stage+'-'+j.line+'-'+(to==='OPEN'?'guard':'step'))
      seen.add(j.stage)
    }
    if(v.key==='PRO'&&['secure','residuals'].includes(j.stage)){
      for(let n=0;n<20;n++){
        const display=await dsky()
        if(display.flash&&display.noun===(j.stage==='secure'?'40':'85'))break
        await delay(230)
      }
    }
    if(e.DEMO&&id===cm.pitch)await action('panel:show','#insert-tools')
    else await operate(id,to,j)
    count++
    if(!v.key||j.cursor>0){
      await delay(120)
      const after=await current()
      if(after.errors>0)throw Error(id+' '+to+' '+JSON.stringify(after))
    }
  }
  assert(count>40,'single control inputs '+count)
  console.log(count,'controls operated')
}
async function complete(){
  await stage('done',180000)
  await snap('orbit')
  assert.equal((await current()).mode,0,'Director opens the view for the resulting orbit')
  const s=await page.evaluate(()=>flight.s)
  const j=s.cabin
  assert.equal(s.phase,'orbit')
  assert(Math.abs(j.cutoff-GET.loi-357.54)<.12,'burn '+(j.cutoff-GET.loi))
  assert(Math.abs(j.ems+6.8)<.55,'EMS '+j.ems)
  const {low,high}=lunarOrbit(s.orbit)
  assert(low>100000&&low<120000&&high>290000&&high<337000)
  assert.equal(j.errors,0)
  if(crew)assert.equal(j.pilotSteps,0)
  else if(hard)assert.equal(j.pilotSteps,e.DEMO?41:42)
  else assert.equal(j.pilotSteps,2)
  assert.equal(readDisplay(j.flight.computer).program,'00')
  console.log(Math.round(low),Math.round(high),j.remaining,j.heights,j.ems.toFixed(1)+' ft/s EMS',j.pilotSteps,'player steps')
  if(!crew){
    await wait(()=>document.querySelector('#control-label').textContent==='Computer has control',null,6500)
    await snap('result')
    await action('pause','.tools')
    // The clock runs during the screenshot and the pointer travel to the menu.
    const original=await page.evaluate(()=>JSON.stringify(flight.s))
    await action('practice','.panel')
    await snap('practice')
    const list=page.locator('.practice .menu-list button')
    assert.equal(await list.filter({hasText:'Test engine steering'}).count(),1)
    if(hard)assert(await list.count()>30,'Each switch and operation can be repeated')
    const button=page.locator('.practice .menu-list button').filter({hasText:'Authorise ignition'})
    assert.equal(await button.count(),1)
    if(touch)await button.tap()
    else await button.click()
    await wait(()=>world.mode===2&&flight.s.cabin.stage==='authorise')
    assert((await current()).time-GET.loi< -9)
    await snap('again')
    await action('pause','.tools')
    await action('returnFlight','.panel')
    await wait(()=>flight.s.cabin?.stage==='done')
    assert(await page.evaluate(state=>JSON.stringify(flight.s)===state,original),'restore clock, computer and flight')
  }
}
try{
  await start()
  if(e.START_ONLY)console.log('checked start and help')
  else if(crew){
    if(pointer)await click('#hand-over')
    else await press('Escape')
    await wait(()=>flight.autoPlay&&flight.s.cabin.crew)
    await snap('handed-back')
  }else if(hard)await hardJob()
  else await medium()
  if(!e.START_ONLY)await complete()
  assert.deepEqual(issues,[])
  console.log('passed',level,viewport,crew?'handover':'player')
}catch(error){
  console.error('issues',issues.slice(0,6))
  console.error('state',await current().catch(()=>null))
  await page.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:90}).catch(()=>{})
  throw error
}finally{
  writeFileSync(out+'/trace.json',JSON.stringify({viewport,issues,checks},null,2))
  await browser.close()
}
