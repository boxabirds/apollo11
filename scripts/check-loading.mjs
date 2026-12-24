// While the game loads, the start button has to show how far it is. A device
// that runs out of graphics memory has to say so in plain words, wherever in
// the load that happens. SHOT=<prefix> keeps pictures.
import assert from 'node:assert/strict'
import {chromium,devices} from 'playwright'
const base=process.argv[2]??'http://127.0.0.1:4196/'
const megabytesPerSecond=12,tolerance=.06
const browser=await chromium.launch({channel:'chrome',headless:true})
const shot=(page,name)=>process.env.SHOT&&page.screenshot({path:process.env.SHOT+name+'.png'})
async function open(device,script,arg){
  const context=await browser.newContext({...devices[device],userAgent:undefined}),page=await context.newPage()
  if(script)await page.addInitScript(script,arg)
  return {context,page}
}
async function progress(device,button){
  const {context,page}=await open(device)
  const network=await context.newCDPSession(page)
  await network.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:megabytesPerSecond*1e6,uploadThroughput:1e6})
  await page.goto(base+'?diagnostics')
  await page.locator(`[data-do="${button}"]`).click()
  if(button==='start')await page.locator('[data-do=begin]').click()
  const label=page.locator('.launch.loading span'),seen=new Set()
  await label.waitFor()
  // Changing the difficulty draws the menu again. The progress has to stay.
  await page.locator('[data-do="level:medium"]').click();await label.waitFor()
  await page.locator('[data-do="level:easy"]').click()
  for(let i=0;await label.count();i++){
    const text=await label.textContent({timeout:500}).catch(()=>null)
    if(text)seen.add(text)
    if(i===12)await shot(page,'loading-'+device.replaceAll(' ',''))
    await page.waitForTimeout(250)
  }
  await page.waitForFunction(()=>window.flight,null,{timeout:60000})
  const [bytes,expected]=await page.evaluate(()=>[loading.bytes,loading.expected])
  console.log(device,button,[...seen].join(' '),'|',(bytes/1e6).toFixed(1),'MB of',expected/1e6)
  assert(seen.size>8,'the progress moves')
  assert(Math.abs(bytes/expected-1)<tolerance,'loadBytes is out of date: '+bytes)
  await context.close()
}
async function refusal(device,kind,after){
  const {context,page}=await open(device,([kind,after])=>{
    let n=0
    const create=GPUDevice.prototype.createBuffer
    GPUDevice.prototype.createBuffer=function(d){
      const b=create.call(this,d)
      if(d.mappedAtCreation&&++n>=after){
        if(kind==='empty')b.getMappedRange=()=>new ArrayBuffer(0)
        else if(n===after)window.lose()
      }
      return b
    }
    const lost=new Promise(done=>{window.lose=()=>done({reason:'unknown',message:''})})
    if(kind==='lost')Object.defineProperty(GPUDevice.prototype,'lost',{get:()=>lost})
  },[kind,after])
  await page.goto(base)
  const status=page.locator('#status.broken')
  await status.waitFor({timeout:60000})
  await page.waitForTimeout(1500)
  const text=await status.textContent()
  await shot(page,`${kind}-${after}-${device.replaceAll(' ','')}`)
  assert.match(text,/doesn’t run on this device.*desktop computer/)
  const covered=await page.evaluate(()=>{
    const a=document.querySelector('#status').getBoundingClientRect()
    return [...document.querySelectorAll('button,h1 img')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&Math.min(a.right,r.right)-Math.max(a.left,r.left)>2&&Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>2}).map(b=>b.textContent.trim()||b.title||b.alt)
  })
  console.log(kind,after,device,text,'covers',covered.join()||'nothing')
  assert.deepEqual(covered,[],device)
  await context.close()
}
const first=1,early=3,middle=60,late=200
// In waves, so that a simple file server keeps up.
await Promise.all([progress('iPhone 15 Pro','start'),progress('Desktop Chrome','present')])
await Promise.all([...['iPhone SE','iPhone 15 Pro','iPhone 15 Pro Max'].map(d=>refusal(d,'empty',late)),refusal('iPhone 15 Pro','lost',late)])
await Promise.all([...[first,early,middle].map(n=>refusal('iPhone 15 Pro','empty',n)),refusal('iPhone 15 Pro landscape','lost',early)])
await browser.close()
