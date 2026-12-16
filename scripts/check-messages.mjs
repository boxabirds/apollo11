// No message along the bottom may cover another, a button or a gauge, in any
// scene, at any size of screen, and the player's camera must answer in all.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
const base=process.argv[2]??'http://127.0.0.1:4196/'
const sizes=[[1440,900],[1024,700],[390,844,true],[844,390,true]].filter(([w])=>!process.argv[3]||w===+process.argv[3])
const scenes=['chapter=arm','chapter=ready','chapter=park','chapter=separate','chapter=loi','chapter=final','chapter=landed','eva=contingency','eva=cores','eva=basalt','chapter=return','chapter=tei','chapter=service','chapter=splash',
  // The tasks that come later in these chapters, as they are asked and once the player has them.
  'chapter=loi&task','chapter=return&task','chapter=tei&task','chapter=service&task'].filter(s=>!process.argv[4]||s.endsWith(process.argv[4]))
const browser=await chromium.launch({channel:'chrome',headless:true})
const faults=[]
for(const [width,height,phone] of sizes)for(const scene of scenes){
  const page=await browser.newPage({viewport:{width,height},hasTouch:!!phone,isMobile:!!phone}),name=scene+' '+width+'x'+height
  page.on('pageerror',e=>faults.push(name+' '+e.message))
  await directStart(page)
  page.setDefaultTimeout(240000) // a late chapter is flown from the pad on a development server
  await page.goto(base+'?diagnostics&'+scene)
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
  await page.locator('.launch').click()
  await page.waitForFunction(()=>window.flight)
  if(scene.endsWith('&task'))await page.evaluate(()=>{
    const still={x:0,y:0,z:0,jump:false,yaw:0},s=flight.s,turn=()=>s.phase==='orient'&&s.age>13
    const due=()=>turn()||['capture','depart'].includes(s.phase)&&s.target-s.time<14||s.phase==='return'&&s.order&&s.target-s.time<14
    for(let i=0;i<40000&&!due()&&!s.failure;i++)flight.advance(1/20,still)
    if(!due())throw Error('The task never came in '+s.phase+' '+s.failure)
  })
  for(let i=0;i<9;i++){
    await page.waitForTimeout(700)
    if(i===3&&/(loi|return|tei)&task/.test(scene))await page.evaluate(()=>flight.proceed())
    const found=await page.evaluate(force=>{
      // Radio calls are rare in a short visit. Hold a long one on screen.
      const radio=document.querySelector('#radio')
      if(force){radio.hidden=false;if(!radio.textContent.trim())radio.innerHTML='<strong>Tape · McCandless</strong><span>Apollo 11, this is Houston. You are Go for staging, and everything is looking good here.</span>'}
      hud.place()
      const seen=[...document.querySelectorAll('.stack>*,.order>*,.inputs>*,.fuel>*,.readouts,.target,.route,.hud-head .tools')].flatMap(el=>{
        const r=el.getBoundingClientRect(),css=getComputedStyle(el)
        if(!r.width||!r.height||css.visibility==='hidden'||!+css.opacity)return []
        if(el.closest('.stack')&&(r.left<-1||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1))return [{el,r,off:true}]
        return [{el,r}]
      })
      const order=document.querySelector('.order').getBoundingClientRect()
      if(order.height&&Math.abs(order.left+order.right-innerWidth)>innerWidth*.02)return ['instructions not in the middle']
      const label=x=>(x.el.id||x.el.className||x.el.tagName)+''
      const out=seen.filter(x=>x.off).map(x=>label(x)+' off screen')
      for(const [i,a] of seen.entries())for(const b of seen.slice(i+1)){
        if(!a.el.closest('.stack')&&!b.el.closest('.stack'))continue
        const w=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left),h=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)
        if(w>2&&h>2)out.push(label(a)+' over '+label(b)+' '+w.toFixed(0)+'x'+h.toFixed(0))
      }
      return out
    },i%3!==0)
    for(const f of found){faults.push(name+' '+f);console.log('FAULT',name,f)}
  }
  if(width===1440){
    // Half a turn and a zoom have to move the camera in every scene.
    const turned=await page.evaluate(async()=>{
      const next=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      if(world.mode===2)return 99
      const at=()=>[...r.frame.cam.right] // turns by the whole angle even when looking down
      const a=at(),o=world.orbitInput;o.yaw+=1.2;await next();await next()
      const b=at()
      o.yaw-=1.2
      return Math.acos(Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2]))*57.3
    })
    console.log(name.padEnd(28),'camera turned',turned.toFixed(0)+'°')
    if(turned<40)faults.push(name+' camera turned only '+turned.toFixed(0)+'° of 69°')
  }
  console.log('done',name)
  await page.screenshot({path:'/tmp/msg-'+name.replace(/\W+/g,'-')+'.png'})
  await page.close()
}
await browser.close()
const counted=Object.entries(faults.reduce((n,f)=>({...n,[f.replace(/ \d+x\d+$/,m=>/over/.test(f)?'':m)]:(n[f.replace(/ \d+x\d+$/,m=>/over/.test(f)?'':m)]??0)+1}),{}))
for(const [f,n] of counted)console.log(n+'×',f)
assert.equal(faults.length,0,counted.length+' kinds of fault')
