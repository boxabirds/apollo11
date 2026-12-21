// Measure the actual EVA draw loop in a fresh browser context. Use
// presentation links so the frame includes both crew, gear and HUD.
// node scripts/measure-eva.mjs [origin] [hh:mm:ss ...]
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {directStart} from './flight-start.mjs'

const base=process.argv[2]??'http://127.0.0.1:4197/'
const targets=process.argv.length>3?process.argv.slice(3):['110:07:19','109:53:49','109:36:27']
const seconds=Number(process.env.SECONDS_EVA||14)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const context=await browser.newContext({viewport:{width:1280,height:832},deviceScaleFactor:2})
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await directStart(page,{quality:'auto',learnHint:false})
  for(const t of targets){
    await page.goto(base+'?diagnostics&present&t='+encodeURIComponent(t))
    await page.waitForFunction(()=>window.flight?.s.phase==='eva'&&world?.loose?.world&&r?.frame.count>5,null,{timeout:90000})
    const {samples,device,build}=await page.evaluate(async seconds=>{
      const w=world,m=flight,g=r
      const device=g.adapter.info.device||g.adapter.info.architecture||g.adapter.info.vendor
      const samples=[],now=()=>performance.now()
      let cost={},last=now(),start=last,prep=last
      const measure=(obj,key)=>{
        const call=obj[key].bind(obj)
        obj[key]=(...args)=>{
          const t=now()
          if(key==='draw')prep=t
          const result=call(...args)
          const end=now()
          cost[key]=end-t
          if(key==='render'){
            if(end-start>3000&&cost.draw){
              samples.push({...cost,age:m.s.age,work:m.s.astronaut.work,ms:end-last,scale:g.internalScale,
                cpu:cost.draw+(cost.advance??0)+cost.render,submit:end-prep+(cost.advance??0)})
            }
            cost={};last=end
          }
          return result
        }
      }
      measure(w,'draw')
      measure(m,'advance')
      measure(g,'render')
      await new Promise(resolve=>setTimeout(resolve,seconds*1000))
      return {samples,device,build:document.documentElement.dataset.bundle}
    },seconds)
    assert.ok(samples.length>15,'need at least 16 rendered frames')
    console.log(build,device,t,samples.length,'frames at',samples[0].age.toFixed(1),'to',samples.at(-1).age.toFixed(1),'s, internal scale',samples[0].scale,'to',samples.at(-1).scale)
    for(const key of ['advance','draw','render','cpu','submit','ms']){
      const a=samples.map(row=>row[key]??0).sort((a,b)=>a-b)
      const mean=a.reduce((sum,t)=>sum+t)/a.length
      const dist=[mean,a[a.length>>1],a[Math.floor(.95*a.length)],a.at(-1)]
      console.log(key,'mean median p95 max (ms)',dist.map(v=>v.toFixed(2)).join(' '),key==='ms'?(1000/mean).toFixed(1)+' fps':'')
    }
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
}
