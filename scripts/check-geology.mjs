import assert from 'node:assert/strict'
import {job} from '../src/flight/fieldwork.ts'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import {mkdirSync} from 'node:fs'

const browser=await chromium.launch({channel:'chrome',headless:true})
const ctx=await browser.newContext({viewport:{width:1512,height:924}})
const page=await ctx.newPage()
const issues=[]
page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())})
page.on('pageerror',e=>issues.push(String(e)))
const click=id=>page.locator('button[data-do="'+id+'"]').first().click({timeout:6000})
const wait=(fn,x,t=23000)=>page.waitForFunction(fn,x,{timeout:t})
const ready=()=>wait(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready')
mkdirSync('artifacts/checks',{recursive:true})
async function shot(name){
  await page.screenshot({path:'artifacts/checks/'+name+'.png'})
  console.log(name,await page.evaluate(()=>[flight.s.phase,flight.s.astronaut.work,+flight.s.astronaut.workAt.toFixed(2),world.mode]))
}
try{
  const url='http://127.0.0.1:'+(process.env.PORT||4196)+'/?diagnostics&eva='
  await directStart(page)
  await page.goto(url+'cores')
  await ready();await ctx.setOffline(true);await page.reload();await ready()
  await click('start')
  await wait(()=>flight?.s.phase==='eva')
  const key=()=>page.keyboard.press('Enter')
  const at=t=>wait(t=>flight.s.astronaut.workAt>=t,t)
  console.log('Offline',await page.evaluate(()=>[document.documentElement.dataset.bundle,flight.s.astronaut.done,document.querySelector('#act').textContent]))
  for(const id of [job.coreA,job.coreB]){
    await key()
    await wait(j=>flight.s.astronaut.work===j,id)
    await wait(()=>flight.s.hold)
    await shot('tube-'+id+'-press')
    await key()
    await wait(()=>flight.s.hold)
    await key()
    await at(14.61)
    await shot('tube-'+id+'-swing')
    await wait(()=>flight.s.hold)
    await key()
    await at(18.78)
    await shot('tube-'+id+'-invert')
    await at(25.78)
    await shot('tube-'+id+'-transfer')
    await at(30.05)
    await shot('tube-'+id+'-cap')
    await wait(j=>flight.s.astronaut.done===j,id)
  }
  assert.equal(await page.evaluate(()=>flight.s.astronaut.core),true)
  console.log('Both cores stowed',await page.evaluate(()=>flight.s.astronaut.sampleMass))
  assert.deepEqual(issues,[])
}finally{
  if(issues.length)console.error(issues)
  await browser.close()
}
