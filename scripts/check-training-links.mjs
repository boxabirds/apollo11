// Exercise the public start links with untouched preferences and the
// first-flight briefing enabled. Each context owns a disposable save.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
const root=process.argv[2]||'http://127.0.0.1:4197/'
const dir=process.env.CHECK_DIR||'artifacts/training-links'
mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
  for(const [name,q] of Object.entries({medium:'chapter=loi&level=medium',hard:'chapter=loi&level=hard&cabin=1',cm:'computer=cm',lm:'computer=lm',walk:'eva=inspection'})){
    const ctx=await b.newContext({viewport:{width:1280,height:832}})
    const page=await ctx.newPage()
    const snap=n=>page.screenshot({path:dir+'/'+name+'-'+n+'.jpg',type:'jpeg',quality:90})
    page.setDefaultTimeout(40000)
    page.on('pageerror',e=>issues.push(e.message))
    page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text())})
    try{
      await page.goto(root+'?'+q)
      await page.waitForFunction(()=>document.documentElement.dataset.offline==='ready'&&document.documentElement.dataset.flight==='loaded',null,{timeout:120000})
      const bundle=await page.evaluate(()=>document.documentElement.dataset.bundle)
      await ctx.setOffline(true)
      if(name==='cm'||name==='lm'){
        const unit=await page.locator('#agc-unit').innerText()
        assert(unit.includes(name==='cm'?'Comanche 055':'Luminary 099'))
        console.log(bundle,name,unit,await page.locator('#agc-lesson option').count())
      }else{
        const start=page.locator('.launch[data-do=start]')
        const label=await start.innerText()
        assert.match(label,/Fly/)
        if(name==='hard')assert(await page.locator('#cabin-controls').isChecked())
        await snap('home')
        await start.click()
        await page.locator('[data-do=begin]').click()
        if(name==='walk'){
          await page.locator('[data-do=begin]').click()
          await page.waitForTimeout(1400)
          await page.keyboard.press('c')
        }else{
          await page.locator('#insert-keys button').first().waitFor()
          const key=await page.locator('#insert-keys button').first().innerText()
          assert(key.includes(name==='medium'?'PRO':'VERB'),key)
        }
        console.log(bundle,name,label)
      }
      await page.waitForTimeout(900)
      await snap('open')
      assert.deepEqual(issues,[])
    }catch(ex){
      await snap('failed')
      console.log(name,issues)
      throw ex
    }finally{await ctx.close()}
  }
}finally{await b.close()}
