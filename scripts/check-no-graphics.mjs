// A device that refuses WebGPU has to say so, in words that help, without
// covering a button. A device that refuses only the fast setting has to work.
import assert from 'node:assert/strict'
import {chromium,devices} from 'playwright'
const base=process.argv[2]??'http://127.0.0.1:4196/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const refuse={
  none:()=>{Object.defineProperty(Navigator.prototype,'gpu',{value:undefined})},
  adapter:()=>{GPU.prototype.requestAdapter=async()=>null},
  fast:()=>{const ask=GPU.prototype.requestAdapter;GPU.prototype.requestAdapter=async function(o){return o?null:ask.call(this)}}
}
for(const [kind,script] of Object.entries(refuse))for(const device of ['iPhone SE','iPhone 15','iPhone 15 landscape','Desktop Chrome']){
  const context=await browser.newContext({...devices[device]}),page=await context.newPage()
  await page.addInitScript(script)
  await page.goto(base)
  if(kind==='fast'){await page.waitForFunction(()=>document.documentElement.dataset.flight==='loaded',null,{timeout:90000});console.log(kind,device,'runs');await context.close();continue}
  const status=page.locator('#status')
  await status.filter({hasText:'('}).waitFor()
  const covered=await page.evaluate(()=>{
    const a=document.querySelector('#status').getBoundingClientRect()
    return [...document.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&Math.min(a.right,r.right)-Math.max(a.left,r.left)>2&&Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>2}).map(b=>b.textContent.trim()||b.title)
  })
  if(process.env.SHOT)await page.screenshot({path:process.env.SHOT+kind+'-'+device.replace(' ','')+'.png'})
  assert.deepEqual(covered,[],device+' covers buttons')
  await page.locator('.launch').click()
  assert.equal(await page.locator('.introduction').count(),0)
  assert(await status.isVisible())
  console.log(kind,device,await status.textContent())
  await context.close()
}
await browser.close()
