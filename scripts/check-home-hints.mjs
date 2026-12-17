// Checks in a real browser what node tests cannot see:
//   node scripts/check-home-hints.mjs [url] [out dir]   (a dev server must be running)
// 1. Home screen: Credits, GitHub and Discord are real links or buttons with
//    names, the links open a new tab, the Credits dialog scrolls on a phone
//    and lists Learn's references once loaded.
// 2. The pointer over the picture: hidden after W until the mouse moves,
//    hidden during a drag and back at release, visible over buttons.
// 3. The pointer at the Learn button: once, a few seconds in, under the
//    button, never takes a click, goes at a click and is saved. Never in a
//    presentation. Settings → Show hints again brings it back.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.argv[2]??'http://127.0.0.1:5173/'
const out=process.argv[3]??'artifacts/checks/home-hints/'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const report={}
const opened=async(page,flags='')=>{
  await page.goto(base+'?diagnostics'+flags)
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
}
const fly=async page=>{
  await page.locator('[data-do="start"]').click()
  await page.waitForFunction(()=>window.flight&&document.querySelector('.hud'),null,{timeout:120000})
}
const hidden=page=>page.evaluate(()=>({attr:document.documentElement.hasAttribute('data-hide-pointer'),cursor:getComputedStyle(document.querySelector('#viewport')).cursor}))
try{
  // 1. Home screen, desktop and phone.
  for(const phone of [false,true]){
    const context=await browser.newContext(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1280,height:800}})
    const page=await context.newPage()
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    await directStart(page,{looked:true})
    await opened(page)
    const links=await page.evaluate(()=>[...document.querySelectorAll('.home-links.outward a')].map(a=>({href:a.href,target:a.target,rel:a.rel,name:a.getAttribute('aria-label'),tab:a.tabIndex,box:a.getBoundingClientRect().toJSON()})))
    assert.equal(links.length,2)
    for(const l of links){assert.equal(l.target,'_blank');assert.equal(l.rel,'noopener noreferrer');assert(l.name);assert.equal(l.tab,0);assert(l.box.width>0&&l.box.right<=(phone?390:1280),'on screen')}
    await page.screenshot({path:out+(phone?'home-phone.png':'home.png')})
    const credits=page.locator('[data-do="credits"]')
    if(phone)await credits.tap();else await credits.click()
    await page.waitForFunction(()=>document.querySelectorAll('#learn-sources li').length>0,null,{timeout:60000})
    const panel=await page.evaluate(()=>{
      const main=document.querySelector('.credits .panel-main')
      const before=main.scrollTop;main.scrollTop=main.scrollHeight
      return {rows:document.querySelectorAll('.credits-list:not(.compact) li').length,learn:document.querySelectorAll('#learn-sources li').length,
        scrolls:main.scrollHeight>main.clientHeight,moved:main.scrollTop>before,width:document.querySelector('.credits').getBoundingClientRect().width,
        overflowX:main.scrollWidth>main.clientWidth,newTab:[...main.querySelectorAll('a')].every(a=>a.target==='_blank'&&a.rel==='noopener noreferrer')}
    })
    assert(panel.scrolls&&panel.moved&&!panel.overflowX&&panel.newTab,JSON.stringify(panel))
    await page.evaluate(()=>{document.querySelector('.credits .panel-main').scrollTop=0})
    await page.screenshot({path:out+(phone?'credits-phone.png':'credits.png')})
    report[phone?'phone':'desktop']={links,panel,errors}
    await context.close()
  }

  // 2 and 3 on a desktop with a mouse.
  const context=await browser.newContext({viewport:{width:1280,height:800}})
  const page=await context.newPage()
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  // The look hint is done with, so the Learn pointer is the only hint.
  await directStart(page,{looked:true})
  await opened(page,'&chapter=outward')
  await page.mouse.move(640,400)
  await fly(page)
  const t0=Date.now()
  await page.locator('#learn-hint:not([hidden])').waitFor({timeout:60000})
  const hint=await page.evaluate(()=>{
    const c=document.querySelector('#learn-hint'),b=document.querySelector('.hud-head .learn-tool').getBoundingClientRect(),h=c.getBoundingClientRect()
    return {text:c.innerText,events:getComputedStyle(c).pointerEvents,below:h.top-b.bottom,arrow:parseFloat(c.style.getPropertyValue('--arrow'))+h.left-(b.left+b.width/2),inside:h.left>=0&&h.right<=innerWidth,saved:JSON.parse(localStorage.getItem('apollo11:settings')).learnHint}
  })
  hint.after=(Date.now()-t0)/1000
  assert.equal(hint.events,'none');assert(hint.below>0&&hint.below<30);assert(Math.abs(hint.arrow)<1);assert(hint.inside);assert.equal(hint.saved,true)
  await page.waitForTimeout(600) // past its fade-in
  await page.screenshot({path:out+'learn-hint.png'})
  // A click on the picture: the hint goes, the click still reaches the game.
  await page.mouse.click(640,420)
  await page.locator('#learn-hint').waitFor({state:'hidden',timeout:2000})
  report.hint=hint

  // The pointer.
  const p={}
  p.start=await hidden(page)
  await page.keyboard.down('w');await page.waitForTimeout(150);await page.keyboard.up('w')
  p.afterW=await hidden(page)
  await page.mouse.move(640,421)
  p.afterMove=await hidden(page)
  await page.mouse.move(640,400);await page.mouse.down()
  await page.mouse.move(700,420,{steps:6})
  p.dragging=await hidden(page)
  await page.mouse.up()
  p.released=await hidden(page)
  await page.keyboard.press('d')
  p.overButton=await page.evaluate(()=>getComputedStyle(document.querySelector('.hud-head .learn-tool')).cursor)
  report.pointer=p
  assert(!p.start.attr&&p.afterW.attr&&p.afterW.cursor==='none'&&!p.afterMove.attr&&p.dragging.cursor==='none'&&!p.released.attr&&p.overButton==='pointer',JSON.stringify(p))

  // Once seen it never comes back, not even after a reload.
  await opened(page,'&chapter=outward')
  await fly(page)
  await page.waitForTimeout(15000)
  report.again=await page.locator('#learn-hint').isVisible()
  assert.equal(report.again,false)
  // Settings → Show hints again.
  await page.locator('.hud [data-do="settings"]').click()
  await page.locator('[data-do="hints"]').click()
  report.reset=await page.evaluate(()=>JSON.parse(localStorage.getItem('apollo11:settings')))
  assert.equal(report.reset.learnHint,false)
  await page.screenshot({path:out+'settings.png'})
  await page.keyboard.press('Escape')
  // Both hints are back, one at a time: "Drag to look around" first, then Learn.
  await page.locator('#look-hint:not([hidden])').waitFor({timeout:60000})
  report.oneAtATime=!await page.locator('#learn-hint').isVisible()
  await page.mouse.move(640,400);await page.mouse.down();await page.mouse.move(690,400,{steps:5});await page.mouse.up()
  await page.locator('#learn-hint:not([hidden])').waitFor({timeout:60000})
  assert(report.oneAtATime)
  // Opening Learn takes it away.
  await page.keyboard.press('k')
  await page.locator('#learn-hint').waitFor({state:'hidden',timeout:3000})
  await context.close()

  // A presentation never shows it.
  const shown=await browser.newContext({viewport:{width:1280,height:800}})
  const show=await shown.newPage()
  await directStart(show,{looked:true})
  await opened(show,'&chapter=outward')
  await show.locator('[data-do="present"]').click()
  await show.waitForFunction(()=>window.flight,null,{timeout:120000})
  await show.waitForTimeout(15000)
  report.presentation=await show.evaluate(()=>({visible:!!document.querySelector('#learn-hint:not([hidden])'),saved:JSON.parse(localStorage.getItem('apollo11:settings')).learnHint??false}))
  assert.deepEqual(report.presentation,{visible:false,saved:false})
  await shown.close()
  report.errors=errors
}finally{
  console.log(JSON.stringify(report,null,1))
  await browser.close()
}
