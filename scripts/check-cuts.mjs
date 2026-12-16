// Find cuts by comparing consecutive pictures, independent of the changes
// of coordinate frame between vehicles. A cut is one frame that differs far
// more than the frames on both sides of it. Writes a before/after sheet.
// SKIP=1 presses N wherever the game offers it. Otherwise Auto play flies.
// CHAPTER=loi and UNTIL=dock limit the part of the mission that is flown.
// node scripts/check-cuts.mjs http://127.0.0.1:4197/
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {directStart} from './flight-start.mjs'

const {SKIP,CHAPTER='arm',UNTIL='complete',CHECK_DIR='artifacts/checks/cuts'}=process.env
const base=process.argv[2]??'http://127.0.0.1:4197/'
const name=CHAPTER+(SKIP?'-skip':'-auto')
const limit=60*60e3,pollEvery=400,skipEvery=2600
mkdirSync(CHECK_DIR,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:960,height:600}})
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
page.on('console',e=>{if(e.type()==='error')issues.push(e.text().slice(0,250))})
try{
  await directStart(page,{autoPlay:true})
  await page.goto(new URL('?diagnostics&chapter='+CHAPTER,base).href)
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:90000})
  await page.click('.launch')
  await page.waitForFunction(()=>window.flight)
  await page.evaluate(()=>{
    const W=48,H=30,jump=26,ratio=5,settle=3
    const small=document.createElement('canvas');small.width=W;small.height=H
    const g=small.getContext('2d',{willReadFrequently:true})
    const thumb=()=>{const c=document.createElement('canvas');c.width=320;c.height=200;c.getContext('2d').drawImage(r.canvas,0,0,320,200);return c}
    const cuts=window.cuts=[],recent=[]
    let before,previous
    const render=r.render.bind(r)
    r.render=()=>{
      const out=render()
      if(!window.flight||document.querySelector('#overlay')?.childElementCount)return out
      g.drawImage(r.canvas,0,0,W,H)
      const data=g.getImageData(0,0,W,H).data
      let d=0
      if(previous)for(let i=0;i<data.length;i+=4)d+=Math.abs(data[i]-previous[i])+Math.abs(data[i+1]-previous[i+1])+Math.abs(data[i+2]-previous[i+2])
      d/=W*H*3
      previous=data
      const s=flight.s,now={d,phase:s.phase,time:s.time,mode:world.mode,work:s.astronaut.work,picture:thumb(),rate:flight.speedFactor}
      recent.push(now)
      // Wait for the frames after it before judging a candidate.
      if(recent.length>2*settle+1)recent.shift()
      const c=recent[settle]
      if(recent.length===2*settle+1&&c.d>jump){
        const around=Math.max(...recent.filter(x=>x!==c).map(x=>x.d))
        if(c.d>ratio*around||c.d>2*jump&&c.d>2*around)cuts.push({...c,from:recent[settle-1],around})
      }
      return out
    }
  })
  const start=Date.now()
  let skipped=0,phase=''
  while(Date.now()-start<limit){
    const s=await page.evaluate(()=>({phase:flight.s.phase,failure:flight.s.failure,modal:!!document.querySelector('#overlay')?.childElementCount,skip:(()=>{const b=document.querySelector('[data-do=skip]');return !!b&&!b.hidden})()}))
    if(s.failure)throw Error(s.failure)
    if(s.phase!==phase){phase=s.phase;console.log(new Date().toISOString().slice(11,19),phase)}
    if(phase===UNTIL||s.modal&&phase==='complete')break
    if(SKIP&&s.skip&&Date.now()-skipped>skipEvery){await page.keyboard.press('n');skipped=Date.now()}
    await page.waitForTimeout(pollEvery)
  }
  const {rows,url}=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=660;c.height=Math.max(1,cuts.length)*220
    const g=c.getContext('2d');g.font='14px sans-serif'
    cuts.forEach((q,i)=>{g.drawImage(q.from.picture,0,i*220+20);g.drawImage(q.picture,330,i*220+20);g.fillStyle='#000';g.fillRect(0,i*220,660,20);g.fillStyle='#fff'
      g.fillText(`${i} ${q.from.phase} > ${q.phase}  mode ${q.from.mode} > ${q.mode}  work ${q.work}  T ${q.from.time.toFixed(1)} > ${q.time.toFixed(1)}  x${q.rate.toFixed(0)}`,4,i*220+15)})
    return {url:c.toDataURL('image/jpeg',.8),rows:cuts.map(q=>({phase:q.from.phase+'>'+q.phase,mode:q.from.mode+'>'+q.mode,work:q.work,from:+q.from.time.toFixed(1),to:+q.time.toFixed(1),diff:+q.d.toFixed(1),around:+q.around.toFixed(1)}))}
  })
  writeFileSync(CHECK_DIR+'/'+name+'.jpg',Buffer.from(url.split(',')[1],'base64'))
  writeFileSync(CHECK_DIR+'/'+name+'.json',JSON.stringify(rows,null,1))
  for(const q of rows)console.log(JSON.stringify(q))
  console.log(rows.length+' cuts, ended in '+phase,issues.slice(0,4))
}finally{await browser.close()}
