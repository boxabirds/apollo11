import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
mkdirSync('artifacts/checks',{recursive:true})
async function run(mobile){
  const ctx=await browser.newContext({
    viewport:mobile?{width:835,height:393}:{width:1572,height:949},
    hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?1.5:1,reducedMotion:'reduce'
  })
  const page=await ctx.newPage()
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',q=>{if(['error','warning'].includes(q.type()))errors.push(q.text())})
  const ready=()=>page.waitForFunction(()=>document.documentElement.dataset.offline==='ready'&&window.r?.ready,null,{timeout:18000})
  await directStart(page)
  await page.goto(process.env.URL||'http://127.0.0.1:4196/?diagnostics')
  await ready()
  await ctx.setOffline(true)
  await page.reload();await ready()
  const check=await page.evaluate(()=>[document.documentElement.dataset.bundle,r.samples,r.frame.jetCount])
  console.log(check,mobile?'touch':'desktop')
  assert.equal(check[1],mobile?1:4)
  assert.equal(check[2],5)
  await page.locator('[data-do=start]').click()
  await page.waitForFunction(()=>!!flight)
  async function stage(id,seconds,name,kind,pan=0,tilt=0,zoom=1,framing=''){
    const output=await page.evaluate(async([id,seconds,pan,tilt,zoom,framing])=>{
      world.reset()
      const m=flight
      m.s=m.constructor.start(id,'easy').s
      m.onPhase(m.s)
      if(id==='orbit'){m.act();m.expedite()}
      if(id==='final')m.act()
      const stop=m.s.time+seconds
      while(m.s.time<stop-1.e-5&&m.s.running&&!m.s.hold&&!m.s.failure)m.step(1/60)
      Object.assign(world,{yaw:pan,pitch:tilt,zoom})
      const state=m.s
      state.running=false
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const f=r.frame
      const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      if(framing){
        const c=f.cam,axis=c.eye.clone().fromArray(f.jets,4)
        if(framing==='axis'){
          const dir=c.eye.clone().sub(c.target).normalize()
          world.yaw+=Math.atan2(axis.x,axis.z)-Math.atan2(dir.x,dir.z)
          world.pitch+=Math.asin(axis.y)-Math.asin(dir.y)
          await settle()
        }
        const scale=2*c.eye.distanceTo(c.target)*Math.tan(c.fov*Math.PI/360)
        const target=c.target.clone().fromArray(f.params,140).addScaledVector(axis,7).sub(c.target)
        world.panX=target.dot(c.right)/scale
        world.panY=target.dot(c.up)/scale
        await settle()
      }
      return [f.jetCount,f.jets[11],state.telemetry.thrust,state.failure,f.volumeCount,f.params[147],f.cam.forward.dot(f.cam.eye.clone().fromArray(f.jets,4))]
    },[id,seconds,pan,tilt,zoom,framing])
    if(kind){
      assert(output[0]>0&&output[1]===kind,name+': '+JSON.stringify(output))
    }else assert.equal(output[0],0)
    if(kind===2){
      assert.equal(output[4],1)
      if(framing==='axis')assert(output[6]<-.998,name+' not on axis')
      if(seconds>137){assert.equal(output[5],0);assert.equal(output[0],4)}
      if(seconds<135){assert(output[5]>.9);assert.equal(output[0],5)}
    }
    console.log(name,output)
    await page.waitForTimeout(214)
    if(name)await page.screenshot({path:'artifacts/checks/'+(mobile?'touch-':'')+name+'.png'})
  }
  if(!mobile){
    await stage('sic',29,'rp1',2)
    await stage('sic',121,'rp1-expansion',2)
    await stage('sic',44,'rp1-axis',2,0,0,3,'axis')
    await stage('sic',72,'rp1-wake',2,.11,.19,2.87,'bells')
    await stage('sic',38,'rp1-bells',2,1.71,-.44,.42,'bells')
    await stage('sic',134,'rp1-before',2,-.34,-.4,.4,'bells')
    await stage('sic',138,'rp1-after',2,-.34,-.4,.4,'bells')
    await stage('sii',123,'hydrogen',3)
    await stage('tli',42,'j2-forward',3,1.84,.71,.93)
    await stage('tli',14,'j2-side',3,.601,-.184,1.23)
    await stage('tli',11,'j2-axis',3,-.598,-.295,1.58)
    await stage('separate',0,'',0)
    await stage('doi',5,'night-descent',4)
    await stage('final',25,'dps',4)
  }
  await stage('tli',51,'pacific-night',3)
  await stage('orbit',6,'circularization',4)
  await ctx.close()
}
try{
  await run(false)
  await run(true)
  assert.deepEqual(errors,[])
}finally{
  console.log('Warnings',errors)
  await browser.close()
}
