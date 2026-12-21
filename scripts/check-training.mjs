// Exercise the real keyboard on an offline build. No clock or memory edits.
// CHECK_DIR=artifacts/training [TOUCH=1] [ALL=1]
// node --import tsx scripts/check-training.mjs http://127.0.0.1:4197/
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {lessons,operation} from '../src/agc/lessons.ts'
import {directStart} from './flight-start.mjs'

const e=process.env,touch=!!e.TOUCH,out=e.CHECK_DIR||'artifacts/training/'+(touch?'touch':'keys')
const root=process.argv[2]??'http://127.0.0.1:4197/'
const viewport=e.VIEWPORT?{width:+e.VIEWPORT.split('x')[0],height:+e.VIEWPORT.split('x')[1]}:touch?{width:390,height:844}:{width:1280,height:832}
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport,hasTouch:touch,deviceScaleFactor:+e.DPR||1})
const page=await ctx.newPage(),issues=[],checks=[]
page.setDefaultTimeout(10000)
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
page.on('pageerror',ex=>issues.push(String(ex)))
const wait=(fn,arg,timeout=20000)=>page.waitForFunction(fn,arg,{timeout})
const delay=t=>page.waitForTimeout(t)
const click=q=>touch?page.locator(q).tap():page.locator(q).click()
const action=q=>click('[data-train="'+q+'"]')
const stage=n=>wait(n=>document.querySelector('.computer-panel')?.dataset.stage===n,String(n),50000)
const select=(craft,id)=>page.selectOption('#agc-lesson',String(lessons(craft).findIndex(l=>l.id===id)))
const press=key=>page.keyboard.press(key)
const keys={VERB:'v',NOUN:'n',ENTR:'Enter',RSET:'r',CLR:'Backspace','KEY REL':'k','−':'-',PRO:'p'}
const send=async ks=>{
  for(const k of typeof ks==='string'?operation(ks):ks){
    if(touch||k==='LR 1')await click('[data-key="'+k+'"]')
    else await press(keys[k]||k)
  }
}
const state=()=>page.evaluate(()=>{
  const $=q=>document.querySelector(q)
  const b=$('.computer-panel'),p=$('.panel-main')
  if(!b)return {label:$('h2')?.innerText}
  const clipped=[b,p,$('.agc-face'),$('.agc-info'),$('.agc-guide')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className)
  return {stage:b.dataset.stage,label:$('#agc-goal').innerText,msg:$('#agc-message').innerText,
    panel:['prog','verb','noun','r1','r2','r3'].map(id=>$('#agc-'+id).dataset.value),
    lamps:Array.from(b.querySelectorAll('[data-lamp].lit'),el=>el.dataset.lamp),clipped}
})
async function snap(name){
  const s=await state()
  checks.push({name,...s})
  console.log(name,s.stage,s.label,s.panel?.join('/'),s.lamps)
  if(!e.QUIET)await page.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:90})
  if(s.stage)assert.deepEqual(s.clipped,[],name)
}
const exit=()=>touch?click('.computer-panel [data-do="close"]'):press('Escape')
async function fly(){
  await click('#cabin-controls')
  await click('[data-do=start]')
  await wait(()=>window.flight?.s.cabin&&world.mode===2)
  await click('.tools [data-do=pause]')
  const s=await page.evaluate(()=>JSON.stringify(flight.s))
  await click('.panel [data-do=computer]')
  await stage(0)
  await send('V35E')
  await stage(1)
  await exit()
  await page.locator('.panel [data-do=computer]').waitFor()
  assert.equal(await page.evaluate(s=>JSON.stringify(flight.s)===s,s),true)
}
try{
  await directStart(page,{looked:true,learnHint:true})
  await page.goto(root+'?diagnostics&chapter=loi&level=hard')
  await wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,120000)
  await ctx.setOffline(true)
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  console.log('bundle',await page.evaluate(()=>document.documentElement.dataset.bundle),viewport)
  await snap('home')
  await click('[data-do=computer]')
  await stage(0)
  await snap('start')
  assert.equal(await page.locator('.agc-key').count(),19)
  await send('V2')
  await snap('wrong')
  assert.match((await state()).msg,/Check/)
  await action('retry')
  await send('V35E')
  await stage(1)
  if(touch)await action('freeze')
  else await press('Space')
  await snap('lights')
  assert.equal((await state()).panel[3],'+88888')
  assert.equal(await page.locator('#agc-mode').innerText(),'Paused')
  await action('freeze')
  await stage(2)
  if(touch)await action('detail')
  else await press('?')
  assert.equal(await page.locator('.agc-key.suggested').count(),0)
  await send('V06N36E')
  await stage('done')
  assert.equal(await page.locator('#agc-mode').innerText(),'Complete')
  await snap('done')
  const [hours,minutes,centis]=(await state()).panel.slice(3).map(Number)
  assert.equal(hours,0)
  assert(minutes>=0&&minutes<60&&centis>=0&&centis<6000)
  await action('retry')
  await stage(2)
  await action('back')
  await stage(1)
  await action('start')
  await action('detail')
  await action('show')
  await stage(1)
  await action('free')
  await stage('free')
  await send('V16N65E')
  await wait(()=>document.querySelector('#agc-noun').dataset.value==='65')
  await delay(600)
  await snap('free')
  await action('free')
  const run=async(craft,id)=>{
    await action(craft)
    await select(craft,id)
    const {steps}=lessons(craft).find(l=>l.id===id)
    for(const [i,step] of steps.entries()){
      await stage(i)
      if(id==='1202'&&i===2||id==='entry'&&i===2||step.keys[0]==='LR 1'||i===0&&['target','ascent','descent'].includes(id))await snap(craft+'-'+id+'-'+i)
      if(id==='ignite-descent'&&i===1){
        await snap('descent-99')
        await wait(()=>document.querySelector('#agc-mode').innerText==='Missed')
        await snap('descent-missed')
        assert.equal(await page.locator('#agc-clock').textContent(),'T−0.0 s')
        await action('retry')
        await wait(()=>document.querySelector('#agc-mode').innerText!=='Missed')
        // Retry restores the computer to the request, including its
        // half-cycle of blank digits. Catch the next lit interval.
        await wait(()=>document.querySelector('#agc-verb').dataset.value==='99'&&
          document.querySelector('#agc-noun').dataset.value==='62',null,1500)
        assert.match((await state()).panel[4],/^−00 0[345]$/)
        await snap('descent-retry')
      }
      await send(step.keys)
    }
    await stage('done')
    assert.equal(await page.locator('#agc-mode').innerText(),'Complete')
    await snap(craft+'-'+id)
  }
  if(e.ALL){
    for(const craft of ['cm','lm'])for(const l of lessons(craft))await run(craft,l.id)
  }else await run('lm','1202')
  await exit()
  await click('[data-do=computer]')
  await stage(0)
  assert.match(await page.locator('#agc-lesson option').first().textContent(),/✓/)
  await exit()
  await fly()
  assert.deepEqual(issues,[])
  console.log('passed training',viewport)
}catch(error){
  console.error('issues',issues.slice(0,8),'state',await state().catch(()=>null))
  await page.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:90}).catch(()=>{})
  throw error
}finally{
  writeFileSync(out+'/trace.json',JSON.stringify({viewport,issues,checks},null,2))
  await browser.close()
}
