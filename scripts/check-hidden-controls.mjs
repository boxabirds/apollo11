// Tab hides the controls. The flight path stays, being part of the picture,
// and "You have control" comes up again and again while it is the player's turn.
// node scripts/check-hidden-controls.mjs [http://127.0.0.1:4197/] [folder for pictures]
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const page=process.argv[2]??'http://127.0.0.1:4197/',out=process.argv[3]
const watched=13000,every=150 // ms, a little more than one cycle of the label
const b=await chromium.launch({channel:'chrome',headless:true})
const failed=[]
const check=async(name,run)=>{try{await run();console.log('ok',name)}catch(e){failed.push(name);console.log('FAILED',name,e.message.slice(0,200))}}
const open=async query=>{
  const p=await b.newPage({viewport:{width:1200,height:750}})
  await p.addInitScript(()=>localStorage.setItem('apollo11:settings',JSON.stringify({flightBriefing:false,walkBriefing:false})))
  await p.goto(page+'?diagnostics&'+query)
  await p.waitForFunction(()=>window.r?.ready,null,{timeout:30000})
  if(!await p.evaluate(()=>!!window.flight))await p.click('.launch')
  await p.waitForFunction(()=>window.flight,null,{timeout:15000})
  return p
}
try{
  await check('the flight path stays when the controls are hidden',async()=>{
    // On the way to the Moon, N starts the crossing on the map.
    const p=await open('chapter=outward')
    await p.keyboard.press('n')
    await p.waitForFunction(()=>+(document.querySelector('.flight-chart .plot')?.style.opacity??0)>.9,null,{timeout:30000})
    await p.keyboard.press('Tab');await p.waitForTimeout(400)
    if(out)await p.screenshot({path:out+'/hidden-orbit.jpg',type:'jpeg',quality:86})
    const seen=await p.evaluate(()=>({bare:!!document.querySelector('.hud.bare'),path:!!document.querySelector('.flight-chart svg .planned')?.getClientRects().length,
      others:[...document.querySelectorAll('.hud-head,.hud-foot,.readouts,.plot-caption')].filter(e=>e.getClientRects().length).length}))
    await p.close()
    assert(seen.bare,'the controls did not hide');assert(seen.path,'no flight path');assert.equal(seen.others,0,'a control is still there')
  })
  await check('"You have control" comes up briefly, more than once',async()=>{
    const p=await open('chapter=final&level=medium')
    await p.waitForFunction(()=>document.querySelector('.hud.yours'),null,{timeout:20000})
    await p.keyboard.press('Tab')
    const seen=[]
    for(let t=0;t<watched;t+=every){
      const q=await p.evaluate(()=>{const e=document.querySelector('.bare-turn');return e?.getClientRects().length?[e.textContent,+getComputedStyle(e).opacity]:['',0]})
      if(out&&q[1]>.95&&!seen.some(s=>s[1]>.95))await p.screenshot({path:out+'/hidden-turn.jpg',type:'jpeg',quality:86})
      seen.push(q);await p.waitForTimeout(every)
    }
    await p.close()
    const up=seen.map(q=>q[1]>.5),times=up.filter((u,i)=>u&&!up[i-1]).length
    assert(times>=2,'it came up '+times+' times');assert(up.filter(Boolean).length<up.length*.4,'it stays up too long')
    assert(seen.some(q=>/control/i.test(q[0])))
  })
}finally{await b.close()}
if(failed.length)process.exit(1)
