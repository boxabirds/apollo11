// A presentation opened from a link: sound starts by itself where the browser
// allows it. Otherwise one button (or any click or key) turns it on.
//   node scripts/check-present-sound.mjs http://127.0.0.1:4298/ [screenshot.jpg]
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const url=(process.argv[2]??'http://127.0.0.1:4197/')+'?present&eva=bulk',shot=process.argv[3]
// Headless Chrome never applies the policy. Reproduce it: suspended, and
// resume() does nothing until Chrome itself reports a user gesture.
const watch=blocked=>{
  const Real=window.AudioContext
  window.contexts=[]
  window.AudioContext=class extends Real{
    held=blocked
    constructor(...a){super(...a);window.contexts.push(this);if(blocked)void super.suspend()}
    get state(){return this.held?'suspended':super.state}
    async resume(){if(this.held&&!navigator.userActivation.hasBeenActive)return;this.held=false;return super.resume()}
  }
}
const running=p=>p.evaluate(()=>window.contexts.some(c=>c.state==='running'))
async function visit(blocked,run){
  const b=await chromium.launch({channel:'chrome',headless:true})
  try{
    const p=await b.newPage({viewport:{width:1280,height:800}});await p.addInitScript(watch,blocked)
    await p.goto(url);await p.waitForFunction(()=>window.contexts.length,null,{timeout:45000});await p.waitForTimeout(900)
    await run(p)
  }finally{await b.close()}
}
const button='.sound-prompt'
await Promise.all([
  visit(false,async p=>{assert(await running(p),'plays by itself');assert.equal(await p.locator(button).count(),0)}),
  visit(true,async p=>{
    assert(!await running(p));assert(await p.locator(button).isVisible())
    assert.equal(await p.locator(button).evaluate(e=>getComputedStyle(e).cursor),'pointer','the pointer shows')
    if(shot)await p.screenshot({path:shot,type:'jpeg',quality:80})
    await p.locator(button).click();await p.waitForTimeout(400)
    assert(await running(p),'the button starts the sound');assert.equal(await p.locator(button).count(),0)
  }),
  visit(true,async p=>{await p.keyboard.press('Enter');await p.waitForTimeout(400);assert(await running(p),'so does a key');assert.equal(await p.locator(button).count(),0)})
])
console.log('presentation sound checks passed')
