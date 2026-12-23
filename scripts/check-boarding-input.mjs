// A player who flies may cut the way into the couch short: any new key or click
// carries the camera on. Real input, through controls.ts and main.ts. A key that
// is still down from the walk along the arm does not count, nor does input in Watch.
// node scripts/check-boarding-input.mjs [http://127.0.0.1:4197/]
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
const page=process.argv[2]??'http://127.0.0.1:4197/'
const inputAt=3,soon=4,whole=11 // s of the game's clock: the input, the most it may take from there, the least without it
const b=await chromium.launch({channel:'chrome',headless:true})
const failed=[]
// Walks through the hatch with the key down, as a player does, then waits for the move to end.
async function board(input,{watch=false,release=true}={}){
  const p=await b.newPage({viewport:{width:800,height:500}})
  try{
    await directStart(p,{autoPlay:watch,quality:'low'})
    await p.goto(page+'?diagnostics&chapter=arm')
    await p.waitForFunction(()=>window.r?.ready,null,{timeout:90000})
    if(!await p.evaluate(()=>!!window.flight))await p.click('.launch')
    await p.waitForFunction(()=>window.flight?.s.phase==='arm',null,{timeout:30000})
    await p.waitForTimeout(500)
    await p.evaluate(()=>{flight.s.armPosition=15.2})
    if(!watch)await p.keyboard.down('w')
    await p.waitForFunction(()=>{
      if(flight.s.phase!=='hatch')return false
      window.entered??=r.frame.clock
      return true
    },null,{timeout:30000,polling:'raf'})
    if(!watch&&release)await p.keyboard.up('w')
    await p.waitForFunction(t=>r.frame.clock-window.entered>t,inputAt,{polling:'raf'})
    assert(await p.evaluate(()=>!!world.boarding.start),'the move is not under way')
    await input(p)
    const from=await p.evaluate(()=>r.frame.clock-window.entered)
    await p.waitForFunction(()=>!world.boarding.start,null,{timeout:60000,polling:'raf'})
    const end=await p.evaluate(()=>r.frame.clock-window.entered)
    return {from,end,phase:await p.evaluate(()=>flight.s.phase)}
  }finally{await p.close()}
}
const check=async(name,run,sound)=>{
  try{const q=await run();const said=name+': input at '+q.from.toFixed(1)+' s, in the couch at '+q.end.toFixed(1)+' s, '+q.phase
    assert(sound(q),said);console.log('ok',said)}
  catch(e){failed.push(name);console.log('FAILED',e.message.slice(0,300))}
}
const quick=q=>q.end-q.from<soon,slow=q=>q.end>whole
try{
  await check('no input',()=>board(async()=>{}),slow)
  await check('a key',()=>board(p=>p.keyboard.press('d')),quick)
  await check('a click on the picture',()=>board(p=>p.mouse.click(400,220)),quick)
  await check('a key held since the arm',()=>board(async()=>{},{release:false}),slow)
  await check('a key in Watch',()=>board(p=>p.keyboard.press('d'),{watch:true}),slow)
}finally{await b.close()}
if(failed.length)process.exit(1)
