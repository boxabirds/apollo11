// Offline screenshots on either side of the high angular-speed events.
// Sample the same operation clock as a live flight, including guided walks.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {job} from '../src/flight/fieldwork.ts'
const {PORT,CHECK_DIR,ONLY}=process.env
const base=process.argv[2]??'http://127.0.0.1:'+(PORT??4197)+'/'
const dir=CHECK_DIR??'artifacts/checks/field-views'
const scenes={
  contingency:[[job.contingency,1.311,'flap'],[job.contingency,26.53,'cast'],[job.contingency,37.4,'secure'],[job.contingency,38.82,'leave-pocket']],
  bulk:[[job.bulk,23.47,'pour'],[job.bulk,24.7,'lift-pan'],[job.bulk,450.72,'latch'],[job.bulk,451.17,'release']],
  station:[[job.station,5.21,'open-bay']],
  science:[[job.fetch,1.91,'strip'],[job.reflector,32.92,'leave-array']],
  cores:[[job.coreA,3.21,'remove-core'],[job.coreA,31.55,'store-core'],[job.coreB,33.73,'leave-case']],
  basalt:[[job.tools,1.51,'rack'],[job.tools,2.72,'tongs'],[job.tools,3.16,'slide'],[job.tools,3.51,'unhook'],[job.seal,2.95,'carry'],[job.seal,3.51,'lower'],[job.seal,3.98,'stow'],[job.seal,4.87,'rim'],[job.seal,7.12,'levers'],[job.seal,10.35,'film'],[job.seal,11.42,'pack-film'],[job.seal,13.45,'lift-case']]
}
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
async function inspect(mobile){
  const tag=mobile?'phone':'desktop'
  const ctx=await browser.newContext({reducedMotion:'reduce',viewport:mobile?{width:390,height:844}:{width:1440,height:843},isMobile:mobile,hasTouch:mobile})
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(['warning','error'].includes(e.type()))errors.push(e.text().slice(0,196))})
  await page.addInitScript(()=>localStorage.setItem('apollo11:settings',JSON.stringify({
    quality:'high',audio:false,music:false,captions:false,shake:false,autoPlay:true})))
  const ready=()=>page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
  try{
    await page.goto(new URL('?diagnostics&eva=contingency',base).href)
    await ready();await ctx.setOffline(true);await page.reload();await ready()
    await page.locator('button.launch').click()
    await page.waitForFunction(()=>window.flight?.s.phase==='eva')
    await page.evaluate(()=>{
      flight.advance=()=>{}
      window.poses={}
      window.setView=async name=>{
        flight.s=structuredClone(poses[name])
        world.reset()
        for(let i=0;i<10;i++)await new Promise(requestAnimationFrame)
        const c=r.frame.cam
        return [...c.eye.toArray(),...c.target.toArray(),c.fov]
      }
    })
    for(const [scene,shots] of Object.entries(scenes)){
      if(ONLY&&!ONLY.split(',').includes(scene))continue
      await page.evaluate(([scene,shots])=>{
        const m=flight.constructor.field(scene,'easy','us')
        const s=m.s,a=s.astronaut
        m.setAutoPlay(true)
        for(const [id,t,name] of shots){
          for(let i=0;i<35000&&s.phase==='eva'&&(a.work!==id||a.staging||a.workAt<t);i++)
            m.advance(1/60,{x:0,y:0,z:0,jump:false,yaw:0})
          if(a.work!==id||Math.abs(a.workAt-t)>.035)throw Error('Missed '+name+' '+a.workAt)
          poses[name]=structuredClone(s)
        }
      },[scene,shots])
      for(const [,,name] of shots){
        const pose=await page.evaluate(name=>setView(name),name)
        assert(pose.every(Number.isFinite),name)
        await page.screenshot({path:dir+'/'+tag+'-'+name+'.jpg',quality:94})
      }
      console.log(tag,scene,shots.length)
    }
    assert.deepEqual(errors,[])
  }finally{await ctx.close()}
}
try{await inspect(false);await inspect(true)}finally{await browser.close()}
