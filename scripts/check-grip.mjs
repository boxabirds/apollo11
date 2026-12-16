// Exercise Learn on a full production build with the network disconnected.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {indexAngles} from '../src/learn/hardware.ts'

const url=process.argv[2]||'http://127.0.0.1:4197/'
const dir=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function run(touch){
  const viewport=touch?{width:390,height:844}:{width:1300,height:818}
  const profile=touch?'phone':'desktop'
  const ctx=await browser.newContext({isMobile:touch,hasTouch:touch,viewport,reducedMotion:'reduce'})
  const pg=await ctx.newPage()
  const errors=[]
  pg.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,290))})
  pg.on('pageerror',m=>errors.push(String(m)))
  const check=(fn,arg,timeout=6500)=>pg.waitForFunction(fn,arg,{timeout})
  const select=async slug=>{
    await pg.goto(new URL('?diagnostics&learn='+slug,url).href)
    await check(id=>window.study?.slug===id&&study.equipment&&window.r?.ready&&document.documentElement.dataset.offline==='ready',slug,60000)
  }
  const action=async cmd=>{
    const button=pg.locator('[data-guide="'+cmd+'"]').first()
    if(touch)await button.tap({timeout:5000})
    else await button.click({timeout:5000})
  }
  const shot=async name=>{
    await pg.waitForTimeout(155)
    const overflow=await pg.evaluate(()=>{
      const area=document.querySelector('.study-scroll')
      return Math.max(document.documentElement.scrollWidth-innerWidth,area.scrollWidth-area.clientWidth)
    })
    assert(overflow<2,name+' overflowed by '+overflow)
    await pg.screenshot({path:dir+'/gear-'+profile+'-'+name+'.jpg',quality:92})
  }
  const pose=async(curl,size)=>{
    await pg.locator('#grip-curl').fill(String(curl))
    await pg.locator('#grip-size').fill(String(size))
    await check(([c,d])=>study.equipment.curl===c&&study.equipment.diameter===d,[curl/100,size])
    const deg=await pg.locator('.grip-lab dd').allTextContents()
    assert.deepEqual(deg,indexAngles(curl/100,size).map(x=>Math.round(x)+'°'))
    assert.deepEqual(errors,[])
  }
  const pick=async xyz=>{
    await pg.waitForTimeout(140)
    const [x,y]=await pg.evaluate(p=>{
      const c=r.frame.cam,uv=c.ndc(c.eye.clone().fromArray(p)),box=r.canvas.getBoundingClientRect()
      return [box.left+box.width*(1+uv.x)/2,box.top+box.height*(1-uv.y)/2]
    },xyz)
    if(touch)await pg.touchscreen.tap(x,y)
    else await pg.mouse.click(x,y)
  }
  try{
    await select('glove')
    await ctx.setOffline(true)
    await select('glove')
    await pose(0,20.8);await shot('open')
    await pick([.081,-.093,.066])
    await check(()=>study.slug==='grip-test')
    await action('angle-0')
    await pose(100,21);await shot('grip')
    await pose(100,40);await shot('wide')
    await action('angle-3');await shot('fingers')
    await action('angle-2');await shot('card')
    await action('crew');await check(()=>study.equipment.pilot);await shot('card-pilot')
    await action('assembly');await check(()=>study.equipment.model==='helmet')
    await shot('visor')
    await action('angle-1');await shot('pivot')
    await action('angle-2');await shot('rear')
    await action('angle-3');await shot('collar')
    await select('overshoe');await shot('boot')
    await action('angle-2');await shot('clasp')
    await action('angle-1');await shot('sole')
    await action('assembly');await check(()=>study.equipment.model==='glove')
    await action('return-scene');await check(()=>!study.equipment)
    await action('close');await check(()=>!window.study)
    await select('grip-test')
    await check(()=>study.equipment.index===0)
    assert.deepEqual(errors,[])
    console.log(profile,await pg.evaluate(()=>document.documentElement.dataset.bundle),'offline grip, size, hand, card, linked hardware and return passed')
  }catch(e){
    await pg.screenshot({path:dir+'/gear-'+profile+'-error.jpg'})
    console.error(errors.slice(0,4),await pg.evaluate(()=>document.body.innerText.slice(0,250)))
    throw e
  }finally{await ctx.close()}
}
try{await run(false);await run(true)}finally{await browser.close()}
