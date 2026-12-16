// Use the visible canvas in both profiles. A picked triangle and its
// local coordinates must survive the same path as an actual tap.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {ports} from '../src/data/umbilicals.ts'

const base=process.argv[2]||'http://127.0.0.1:4197/'
const dir=process.env.CHECK_DIR||'artifacts/checks'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function session(touch){
  const name=touch?'phone':'desktop'
  const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1290,height:811},
    isMobile:touch,hasTouch:touch,reducedMotion:'reduce'})
  const pg=await ctx.newPage(),warnings=[]
  pg.on('pageerror',e=>warnings.push(String(e)))
  pg.on('console',s=>{if(['error','warning'].includes(s.type()))warnings.push(s.text())})
  const tap=sel=>touch?pg.tap(sel,{timeout:4500}):pg.click(sel,{timeout:4500})
  const check=(fn,arg,timeout=5000)=>pg.waitForFunction(fn,arg,{timeout})
  const ready=()=>check(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,55000)
  const frames=()=>pg.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(0)))))
  const capture=async key=>{
    await frames()
    await pg.screenshot({path:dir+'/hardware-'+name+'-'+key+'.jpg',quality:92})
  }
  const press=async cmd=>{await tap('[data-guide="'+cmd+'"]');await frames()}
  const pick=async(xyz,label,slug)=>{
    await frames()
    const [x,y]=await pg.evaluate(point=>{
      const c=r.frame.cam,p=c.ndc(c.eye.clone().fromArray(point)),box=r.canvas.getBoundingClientRect()
      return [box.left+box.width*(1+p.x)/2,box.top+box.height*(1-p.y)/2]
    },xyz)
    if(touch)await pg.touchscreen.tap(x,y)
    else await pg.mouse.click(x,y)
    await check(([name,slug])=>study.slug===slug&&document.querySelector('.study-coordinates')?.textContent===name,[label,slug],2200)
      .catch(async e=>{
        console.error(name,label,await pg.evaluate(()=>[study.slug,document.querySelector('.study-coordinates')?.textContent,document.querySelector('.inspect-status').innerText]))
        throw e
      })
  }
  await directStart(pg)
  await pg.goto(new URL('?diagnostics&learn=rcu',base).href)
  await ready()
  await ctx.setOffline(true)
  await pg.reload()
  await ready()
  await check(()=>window.study?.equipment)
  await capture('controller')
  await pick([.051,.498,.266],'Suit pressure flag','rcu')
  await pick([.009,.496,.25],'Primary oxygen','oxygen-dial')
  await press('technical')
  assert(await pg.locator('.study-copy .katex').count()>5)
  await capture('needle')
  await pick([-.056,.507,.256],'Radio mode selector','suit-radio')
  await press('angle-2')
  await pick([-.015,.328,.251],'Dual volume control','suit-radio')
  await press('assembly')
  await capture('pack')
  await press('angle-3')
  await capture('ports')
  const labels=['Communications connector','Cooling water','Emergency oxygen inlet','Primary oxygen inlet','Purge valve','Gas return']
  for(const [i,[x,y,z]] of Object.values(ports).entries()){
    await pick([x,y,z+.023],labels[i],'suit-hoses')
  }
  await press('angle-2')
  await capture('hoses')
  const bounds=await pg.evaluate(()=>{
    const scroll=document.querySelector('.study-scroll'),bar=document.querySelector('.hardware-bar')
    return [scroll.scrollWidth-scroll.clientWidth,bar.scrollWidth-bar.clientWidth]
  })
  assert(bounds.every(v=>v<=1),'sidebar overflow '+bounds)
  await press('return-scene')
  await check(()=>!world.studyOrbit&&!study.equipment&&r.frame.mode!==8)
  await press('close')
  await pg.goto(new URL('?diagnostics&eva=station',base).href)
  await ready()
  await tap('[data-do=start]')
  await check(()=>window.flight&&r.frame.mode===3)
  await tap((await pg.isVisible('.menu-list')?'.menu-list ':'')+'[data-do=learn]')
  await check(()=>window.study)
  const snapshot=()=>pg.evaluate(()=>JSON.stringify([flight.s,flight.checkpoint,world.yaw,world.pitch,world.panX,world.panY,world.zoom]))
  const before=await snapshot()
  await press('library')
  await pg.fill('#study-query','RCU')
  await tap('[data-topic="rcu"]')
  await press('equipment')
  const needle=()=>pg.evaluate(()=>{
    const f=r.frame,p=f.names.indexOf('rcuNeedle')*24
    return [f.instances[p],f.instances[p+2]]
  })
  const first=await needle()
  await press('crew')
  assert.notDeepEqual(await needle(),first)
  await check(()=>document.querySelector('.inspect-mode span').textContent.includes('Pilot'))
  await capture('pilot')
  await press('in')
  await press('angle-1')
  await press('return-scene')
  assert.equal(await snapshot(),before)
  await press('close')
  await check(()=>!window.study&&!world.studyOrbit)
  assert.deepEqual(warnings,[])
  console.log(name,await pg.evaluate(()=>[document.documentElement.dataset.bundle,navigator.onLine,r.frame.mode]),'checked six ports, radio, flags, live O₂, camera restore')
  await ctx.close()
}
try{await session(false);await session(true)}finally{await browser.close()}
