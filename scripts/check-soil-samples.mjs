// node scripts/check-soil-samples.mjs [URL] [desktop|mobile]
// Real WebGPU, disposable browser profiles. Use the mission clock to
// reach each position. No fabricated poses or replacement render code.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const directory='artifacts/checks/samples'
mkdirSync(directory,{recursive:true})
const url=new URL(process.argv[2]??'http://127.0.0.1:4196/')
url.searchParams.set('diagnostics','1')
url.searchParams.set('eva','contingency')
const browser=await chromium.launch({headless:true,channel:'chrome'})

async function prepare(){
  const live=window.flight
  live.s.running=false
  const frames=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)}
  await frames(78)
  const marks={}
  for(const [scene,list] of [
    ['contingency',[['ring',9.37],['pouch',19.91]]],
    ['bulk',[['first',12.593],['raise',13.419],['pre',22.056],['pour',23.177],['impact',23.469],['settled',26.553],['last',435.28],['pack',438.9],['sealed',450.71]]]
  ]){
    const m=live.constructor.field(scene,'easy','us')
    const s=m.s,a=s.astronaut
    m.act()
    for(const [name,t] of list){
      for(let i=0;i<31000&&a.workAt<t;i++){
        if(s.hold)m.act()
        m.step(1/60)
        if(s.failure)throw Error(s.failure)
      }
      if(Math.abs(a.workAt-t)>.017)throw Error(name+' missed the selected time')
      marks[name]=structuredClone(s)
    }
  }
  function report(){
    const f=r.frame
    let fine=0,clods=0,other=0,ring=0,pan=0,rim=-1,floor=-1
    for(let i=0;i<f.count;i++){
      const id=f.names[i]
      if(id==='fieldRing')ring++
      if(id==='bulkPan')pan++
      if(id==='bulkRim')rim=i*24+12
      if(id==='bulkBase')floor=i*24+12
      if(id==='looseGrain'){
        const j=24*i,a=f.instances
        if(Math.hypot(a[j],a[j+1],a[j+2])<.002)fine++
        else other++
      }
      if(id==='soilCharge')clods++
    }
    if(!f.instances.subarray(0,f.count*24).every(Number.isFinite))throw Error('Invalid instance transform')
    const a=f.instances
    const gap=Math.hypot(a[rim]-a[floor],a[rim+1]-a[floor+1],a[rim+2]-a[floor+2])
    const dropMM=rim>=0&&floor>=0?+(1000*gap-420).toFixed(3):null
    return {clods,other,fine,pan,ring,count:f.count,draws:f.draws.length,dropMM}
  }
  window.showCut=async name=>{
    live.s=structuredClone(marks[name]);live.s.running=false
    world.reset()
    await frames(15)
    await r.device.queue.onSubmittedWorkDone()
    return report()
  }
  window.measurePour=async()=>{
    await window.showCut('pre')
    live.rate=1
    live.s.running=true
    if(live.s.hold)live.act()
    const start=live.s.astronaut.workAt
    const before=performance.now()
    let peak=0,n=0,draws=0,occupied=0
    while(live.s.astronaut.workAt<start+1.75&&n<195){
      await frames(1)
      const q=report()
      peak=Math.max(peak,q.fine);draws=Math.max(draws,q.draws)
      occupied=Math.max(occupied,q.count)
      n++
    }
    live.s.running=false
    await r.device.queue.onSubmittedWorkDone()
    return {frames:n,hz:+(n*1000/(performance.now()-before)).toFixed(2),peak,draws,occupied,
      duration:+(live.s.astronaut.workAt-start).toFixed(3)}
  }
}

async function verify(mode){
  const mobile=mode==='mobile'
  const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
    viewport:mobile?{width:412,height:898}:{width:1536,height:900}})
  try{
    const errors=[]
    p.on('pageerror',m=>errors.push(String(m)))
    p.on('console',m=>{if(m.type()==='error'||/ValidationError|invalid command|out of bounds/i.test(m.text()))errors.push(m.text())})
    await directStart(p,{quality:'high',audio:false,music:false,radio:false,captions:false,shake:false})
    await p.goto(url.href)
    await p.waitForFunction(()=>navigator.gpu&&window.r?.ready,null,{timeout:45000})
    const button=p.locator('button[data-do="start"]').first()
    if(mobile)await button.tap()
    else await button.click()
    await p.waitForFunction(()=>window.flight?.s.phase==='eva',null,{timeout:45000})
    await p.evaluate(prepare)
    const rows={}
    for(const name of ['ring','pouch','first','raise','pour','impact','settled','last','pack','sealed','first']){
      const data=await p.evaluate(name=>window.showCut(name),name)
      assert(data.pan&&data.ring)
      assert(data.count<6144)
      if(rows[name]){
        assert.equal(data.clods,rows[name].clods)
        continue
      }
      rows[name]=data
      await p.screenshot({path:directory+'/'+mode+'-'+name+'.png'})
    }
    console.table(rows)
    assert(rows.first.clods>10&&rows.raise.clods>rows.first.clods)
    assert(rows.ring.fine>0&&rows.pour.fine>150&&rows.last.fine>150)
    assert(Math.abs(rows.pour.dropMM)<.02&&rows.impact.dropMM>1)
    assert(Math.abs(rows.settled.dropMM-.736)<.02&&rows.last.dropMM>8)
    assert(Math.abs(rows.sealed.dropMM)<.02)
    const motion=await p.evaluate(()=>window.measurePour())
    console.log(mode,motion)
    assert(motion.peak>=200&&motion.duration>=1.74)
    assert.deepEqual(errors,[])
  }finally{await p.close()}
}

try{
  for(const mode of process.argv[3]?[process.argv[3]]:['desktop','mobile'])await verify(mode)
}finally{
  await browser.close()
}

