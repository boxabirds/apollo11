// Offline Learn inspection and in-flight first-step camera checks.
// Optional TIMES is a comma-separated list of mission times during EVA.
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport:{width:1440,height:900}})
const page=await ctx.newPage(),out=process.env.CHECK_DIR??'artifacts/checks/overshoe'
const base=process.argv[2]??'http://127.0.0.1:'+(process.env.PORT??4197)+'/'
const issues=[]
mkdirSync(out,{recursive:true})
page.on('pageerror',e=>issues.push(e.message))
page.on('console',e=>{if(['error','warning'].includes(e.type()))issues.push(e.text().slice(0,160))})
await directStart(page,{quality:'high',learnHint:false})
try{
  await page.goto(base+'?diagnostics')
  await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:75000})
  await ctx.setOffline(true)
  if(!process.env.TIMES){
    await page.goto(base+'?diagnostics&learn=overshoe')
    await page.waitForFunction(()=>window.study?.slug==='overshoe'&&study.equipment&&window.r?.ready)
    for(const [index,shot] of ['side','sole','clasp','heel'].entries()){
      await page.click('[data-guide=angle-'+index+']')
      await page.waitForFunction(i=>study.equipment.index===i&&!study.equipment.last,index)
      await page.screenshot({path:out+'/learn-'+shot+'.png'})
    }
    await page.click('[data-guide=angle-0]')
    await page.waitForFunction(()=>study.equipment.index===0&&!study.equipment.last)
    await page.evaluate(()=>{study.equipment.yaw=-1.04;study.equipment.pitch=.18})
    await page.waitForTimeout(180)
    await page.screenshot({path:out+'/learn-toe.png'})
    await page.click('[data-guide=angle-0]')
    await page.waitForFunction(()=>study.equipment.index===0&&!study.equipment.last)
    const bend=async(deg,label)=>{
      await page.locator('#boot-angle').fill(String(deg))
      await page.waitForFunction(degrees=>{
        const i=r.frame.names.indexOf('boot')
        return i>=0&&study.equipment.ankle===degrees&&
          document.querySelector('output[for=boot-angle]').textContent===degrees+'°'&&
          Math.abs(r.frame.instances[24*i+20]-degrees*Math.PI/180)<1e-6
      },deg)
      assert(await page.evaluate(()=>{
        const el=document.querySelector('.study-scroll')
        return el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1
      }))
      await page.screenshot({path:out+'/learn-'+label+'.png'})
    }
    await bend(45,'forward')
    await bend(-20,'back')
    await page.setViewportSize({width:390,height:844})
    await bend(35,'narrow')
    await page.setViewportSize({width:1440,height:900})
  }
  // Cover both transfers, first contact, high steps on the traverse
  // and the return climb through the hatch.
  const cases=['109:17:15.65','109:19:03','109:20:13.93','109:22:52',
    '109:24:13.4','109:24:15','109:24:16.5','109:24:17.6','109:24:28.6',
    '109:28:30','109:42:57','110:15:07.3','110:52:32.87',
    '111:26:52','111:37:41']
  for(const t of (process.env.TIMES?.split(',')??cases)){
    await page.goto(base+'?present&diagnostics&t='+t)
    await page.waitForFunction(()=>window.flight?.s.phase==='eva'&&r.frame.names.slice(0,r.frame.count).includes('boot'),null,{timeout:32000})
    await page.keyboard.press('h')
    await page.waitForSelector('.photo-factor')
    const scan=await page.evaluate(()=>{
      const frame=r.frame,names=frame.names.slice(0,frame.count)
      return {legs:names.filter(id=>id==='leg').length,
        boots:names.flatMap((id,i)=>id==='boot'?[Array.from(frame.instances.slice(i*24+17,i*24+23))]:[])}
    })
    assert.equal(scan.legs,0,'A rigid pressure leg would cross the EVA cover')
    assert(scan.boots.length>=2&&scan.boots.every(([id,side,,x,,z])=>
      id===105&&Math.abs(side)===1&&Math.hypot(x,z)<.921),JSON.stringify(scan))
    const state=await page.evaluate(()=>[flight.s.time.toFixed(2),flight.s.astronaut.exitTime.toFixed(3),world.mode,world.fieldView,r.frame.cam.fov.toFixed(1)])
    if(['109:24:15','109:24:16.5','109:24:17.6'].includes(t)){
      const result=await page.evaluate(()=>{
        const {cam,names,count,instances}=r.frame
        const boots=[]
        for(let i=0;i<count;i++)if(names[i]==='boot'){
          const offset=i*24
          if(instances[offset+17]!==105||instances[offset+18]!==1)continue
          const sole=cam.vp.clone().fromArray(instances,offset)
          const swing=cam.eye.clone().fromArray(instances,offset+20)
          const angle=swing.length(),axis=swing.normalize()
          const marks=[[0,0,-.115],[0,0,.215],[0,.233,-.1],[0,.233,.091]].map(([x,y,z])=>{
            const p=cam.eye.clone().set(x,y,z)
            if(y>.23){
              p.y-=.128
              p.applyAxisAngle(axis,angle)
              p.y+=.128
            }
            return cam.ndc(p.applyMatrix4(sole)).toArray()
          })
          const distance=cam.eye.clone().setFromMatrixPosition(sole).distanceTo(cam.eye)
          boots.push({angle,distance,marks})
        }
        return boots.sort((a,b)=>a.distance-b.distance)[0]
      })
      assert(result?.angle>.25&&result.angle<.921,JSON.stringify(result))
      assert(result.marks.every(([x,y,z])=>Math.max(Math.abs(x),Math.abs(y))<.98&&z>0&&z<1),
        'Heel, toe or cuff cropped at '+t+' '+JSON.stringify(result))
    }
    const download=async(label)=>{
      const wait=page.waitForEvent('download',{timeout:12000})
      await page.click('[data-photo=save]')
      const d=await wait
      await d.saveAs(out+'/'+t.replaceAll(':','-')+label+'.png')
    }
    console.log(t,...state)
    await download('')
    if(t.startsWith('109:24')){
      await page.mouse.move(720,439)
      await page.mouse.wheel(0,-375)
      await page.waitForFunction(()=>parseFloat(document.querySelector('.photo-factor').textContent)>1.8)
      await download('-detail')
    }
  }
  assert.deepEqual(issues,[])
}finally{if(issues.length)console.error(issues);await browser.close()}
