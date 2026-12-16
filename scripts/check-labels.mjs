// Open Learn in scenes from launch to splashdown and check the labels: how soon
// they appear, that they sit clear of each other and that each opens its article.
// node scripts/check-labels.mjs [url] [scene,scene] with CHECK_DIR for the images
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import {directStart} from './flight-start.mjs'
const base=process.argv[2]||'http://127.0.0.1:4197/',only=process.argv[3]?.split(',')
const out=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(out,{recursive:true})
const scenes={
  arm:'chapter=arm',ready:'chapter=ready',park:'chapter=park','park-cabin':'chapter=park&view=cockpit',separate:'chapter=separate',
  outward:'chapter=outward',loi:'chapter=loi',pdi:'chapter=pdi','pdi-cabin':'chapter=pdi&view=cockpit',final:'chapter=final',landed:'chapter=landed',
  contingency:'eva=contingency',flag:'eva=flag',science:'eva=science',basalt:'eva=basalt',return:'chapter=return',inward:'chapter=inward',
  service:'chapter=service',splash:'chapter=splash'
}
const slowest=1000 // ms
const browser=await chromium.launch({channel:'chrome',headless:true})
let failures=0
for(const phone of [false,true])for(const [name,query] of Object.entries(scenes)){
  if(only&&!only.includes(name))continue
  const viewport=phone?{width:390,height:844}:{width:1280,height:800}
  const ctx=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1})
  const page=await ctx.newPage(),issues=[]
  page.setDefaultTimeout(150000) // a late chapter first computes the flight up to it
  page.on('pageerror',e=>issues.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text())})
  try{
    await directStart(page,{autoPlay:true})
    await page.goto(base+'?diagnostics&'+query)
    await page.waitForFunction(()=>window.r?.ready,null,{timeout:90000})
    await page.locator('.launch').click()
    await page.waitForTimeout(2500)
    // The flight runs on while the guide loads, so this includes the click, the module and the pipelines.
    const open=()=>page.evaluate(()=>new Promise(done=>{
      const t=performance.now()
      dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true}))
      const look=()=>document.querySelector('.marker')?done(Math.round(performance.now()-t)):performance.now()-t>8000?done(-1):requestAnimationFrame(look)
      look()
    }))
    const first=await open()
    await page.waitForTimeout(700)
    await page.screenshot({path:`${out}/labels-${phone?'phone':'desktop'}-${name}.jpg`,quality:88})
    const state=await page.evaluate(()=>{
      const box=e=>e.getBoundingClientRect(),cut=(a,b)=>a.x<b.right&&b.x<a.right&&a.y<b.bottom&&b.y<a.bottom
      const all=[...document.querySelectorAll('.marker')].filter(e=>e.style.visibility!=='hidden'),bad=[]
      const others=[...document.querySelectorAll('.inspect-mode,.inspect-status,.inspect-actions button,.study')]
      all.forEach((e,i)=>{
        const a=box(e)
        if(e.scrollWidth>e.clientWidth+1)bad.push(e.innerText+' wider than its box')
        for(const b of [...all.slice(i+1),...others])if(cut(a,box(b)))bad.push(e.innerText+' over '+(b.innerText||b.className).slice(0,30))
        if(a.x<0||a.y<0||a.right>innerWidth)bad.push(e.innerText+' outside')
        if(matchMedia('(pointer:coarse)').matches&&(a.width<43.99||a.height<43.99))bad.push(e.innerText+' too small '+a.width+'×'+a.height)
      })
      const grid=study.survey?.grid??[]
      return {names:all.map(e=>e.innerText.trim()),list:[...document.querySelectorAll('.study-scene button')].map(e=>e.innerText.trim()),bad,
        blank:Math.round(100*grid.filter(s=>!s).length/grid.length),kinds:new Set(grid).size}
    })
    // A label that would touch the header is hidden. Its name stays in the list.
    if(String(state.names)!==String(state.list.filter(name=>state.names.includes(name)))||state.list.length-state.names.length>1)state.bad.push('list differs '+state.list)
    // What the mouse is told must be what a click opens.
    const wrong=await page.evaluate(async()=>{
      const bad=[],b=document.querySelector('#viewport').getBoundingClientRect()
      for(const [u,v] of [[.5,.5],[.2,.3],[.8,.4],[.35,.7],[.65,.6],[.1,.5]]){
        document.querySelector('#viewport').dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',pointerId:9,clientX:b.x+u*b.width,clientY:b.y+v*b.height,bubbles:true}))
        const said=study.hovered,r=await study.inspect(u,v)
        if(!r?.slug||said&&said!==r.slug)bad.push([u,v,said,r?.slug])
      }
      return bad
    })
    const opened=await page.evaluate(()=>[...document.querySelectorAll('.marker')].filter(e=>{const s=e.dataset.marker;e.click();return document.querySelector('.study-scroll').dataset.article!==s}).map(e=>e.innerText))
    await page.keyboard.press('k')
    await page.waitForTimeout(300)
    const again=await open()
    const ok=first>0&&first<slowest&&!state.bad.length&&!wrong.length&&!opened.length&&!issues.length
    if(!ok)failures++
    console.log(ok?'ok  ':'FAIL',phone?'phone':'desktop',name,`first ${first} ms, again ${again} ms, ${state.blank}% blank, ${state.names.length} of ${state.kinds}:`,state.names.join(' · '),...state.bad,...wrong.map(String),...opened,...issues.slice(0,3))
  }catch(e){failures++;console.log('FAIL',phone?'phone':'desktop',name,String(e).slice(0,200),issues.slice(0,3))}
  await ctx.close()
}
await browser.close()
process.exitCode=failures?1:0
