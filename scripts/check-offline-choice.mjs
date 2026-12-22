// Offline play is off until the player turns it on in Settings, and turning it
// off again removes what was saved. Needs a production build.
//   node scripts/check-offline-choice.mjs http://127.0.0.1:4197/
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url=process.argv[2]??'http://127.0.0.1:4197/'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await (await b.newContext({viewport:{width:1280,height:832}})).newPage()
  const saved=()=>page.evaluate(async()=>({
    workers:(await navigator.serviceWorker.getRegistrations()).length,
    caches:(await caches.keys()).filter(k=>k.startsWith('apollo-11-')).length,
    state:document.documentElement.dataset.offline}))
  const visit=async()=>{await page.goto(url+'?diagnostics');await page.waitForFunction(()=>window.r?.ready,null,{timeout:60000})}
  await visit();await page.waitForTimeout(1500)
  assert.deepEqual(await saved(),{workers:0,caches:0,state:'off'},'saved without asking')
  await page.locator('[data-do=settings]').first().click()
  const button=page.locator('[data-do=offline]')
  assert.equal(await button.textContent(),'Off')
  await page.screenshot({path:'offline-choice.png'})
  await button.click()
  await page.waitForFunction(()=>document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  assert.equal(await button.textContent(),'On')
  const on=await saved();assert.equal(on.workers,1);assert.equal(on.caches,1)
  await button.click();await page.waitForTimeout(1500)
  assert.deepEqual(await saved(),{workers:0,caches:0,state:'off'},'turning it off left files behind')
  await visit();await page.waitForTimeout(1500)
  assert.deepEqual(await saved(),{workers:0,caches:0,state:'off'},'came back after a reload')
  console.log('Offline play is a choice: off, on, off, and still off after a reload')
}finally{await b.close()}
