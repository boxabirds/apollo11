// Exercise real controls on the offline WebGPU client. For the viewport
// matrix, stop the clock at a chapter checkpoint so only layout can change.
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
const env=process.env
const base=process.argv[2]??'http://127.0.0.1:'+(env.PORT??4197)+'/'
const dir=env.CHECK_DIR??'artifacts/checks/tasks'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const failures=[],problems=[]
async function exercise(mobile){
  const viewport=mobile?{width:412,height:892}:{width:1280,height:832}
  const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  const pg=await ctx.newPage()
  pg.setDefaultTimeout(14000)
  const ready=()=>pg.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
  const wait=f=>pg.waitForFunction(f)
  const capture=(name)=>pg.screenshot({path:dir+'/'+(mobile?'phone-':'desktop-')+name+'.jpg',quality:91})
  const tap=selector=>mobile?pg.tap(selector):pg.click(selector)
  pg.on('pageerror',err=>problems.push(err.message))
  pg.on('console',msg=>{if(['warning','error'].includes(msg.type()))problems.push(msg.text().slice(0,200))})
  await directStart(pg)
  await pg.goto(new URL('?diagnostics&chapter=final',base).href)
  await ready()
  await ctx.setOffline(true)
  await pg.reload()
  await ready()
  if(env.STYLE)for(const file of env.STYLE.split(','))await pg.addStyleTag({content:readFileSync(file,'utf8')})
  await tap('.launch')
  await wait(()=>window.flight?.s.hold&&document.querySelector('#task')&&!document.querySelector('#task').hidden)
  assert.match(await pg.locator('#task').innerText(),/your turn/i)
  assert.equal(await pg.locator('[data-do=play]').getAttribute('data-mode'),'Play')
  await tap('#task')
  await pg.waitForSelector('[data-do=task-act]')
  await capture('landing-instructions')
  await tap('[data-do=task-act]')
  await wait(()=>!flight.s.hold)
  await tap('[data-do=settings]')
  await pg.locator('#auto-play').check()
  await tap('.dialog-actions [data-do=close]')
  await wait(()=>flight.autoPlay&&document.querySelector('#task').hidden&&!document.querySelector('#take-control').hidden)
  await tap('#take-control')
  await wait(()=>!flight.autoPlay&&!document.querySelector('#task').hidden)
  await pg.evaluate(()=>{
    flight.advance=()=>{}
    window.layoutCase=which=>{
      const station=['walk','intro','core','bulk','rock','align'].includes(which)
      const ss=flight.constructor
      const s=flight.s=station?ss.field(which==='walk'||which==='rock'?'basalt':which==='core'?'cores':which==='bulk'?'bulk':which==='align'?'science':'contingency','easy').s:ss.start(which,'easy').s
      const a=s.astronaut
      if(which==='walk'||which==='intro'){
        Object.assign(a,{ladder:1,move:false,staging:false,work:0,printAt:s.age-7,x:14,z:12})
        s.hold=false
      }
      if(station&&which!=='walk'&&which!=='intro'){
        const [work,workAt]=({core:[7,8.5],bulk:[4,12.5],rock:[10,8.86],align:[6,18.271]})[which]
        Object.assign(a,{work,workAt,done:work-1,staging:false,move:false})
        s.hold=which!=='bulk'
      }
      if(which==='transpose'||which==='dock'){
        Object.assign(s.docking,{range:5.26,x:0,y:0,closing:.24,roll:0})
      }
      world.reset()
      flight.onPhase(s)
    }
  })
  const sizes=mobile?[[320,640],[375,667],[412,892],[568,320],[667,375],[844,390]]:
    [[1061,724],[1122,710],[1280,832],[1536,900]]
  const cases=(env.CASES??'intro walk bulk core rock align arm final dock transpose').split(' ')
  for(const name of cases){
    await pg.evaluate(which=>layoutCase(which),name)
    if(name==='intro')await pg.waitForSelector('#task .walk-intro')
    if(name==='walk')await pg.waitForSelector('.jump')
    await pg.waitForTimeout(220)
    if(name==='dock'||name==='transpose'){
      const readings=await pg.evaluate(()=>[...document.querySelectorAll('.readouts div')].map(n=>[n.querySelector('span').innerText,n.querySelector('b').innerText]))
      const i=readings.findIndex(row=>row[0].toLowerCase()==='closing')
      assert(i>=0)
      assert.deepEqual(readings[i+1].map(v=>v.toLowerCase()),['target speed',name==='dock'?'0.19 m/s':'0.13 m/s'])
    }
    for(const [width,height] of sizes){
      await pg.setViewportSize({width,height})
      await pg.waitForTimeout(116)
      const issues=await pg.evaluate(()=>{
        const list=['.playback','.phase','#cockpit','.tools','.readouts','.target','#task','#act','#objective','.inputs','.route','.fuel','.spec-notes','.optics']
        if(matchMedia('(pointer:coarse)').matches&&document.querySelector('#steer')){
          list.splice(list.indexOf('.inputs'),1,'#steer','.jump','.sidesteps')
        }
        const visible=[]
        const failures=[]
        const fmt=b=>[b.x,b.y,b.width,b.height].map(Math.round).join(',')
        for(const q of list){
          const e=document.querySelector(q)
          if(!e)continue
          const b=e.getBoundingClientRect(),css=getComputedStyle(e)
          if(!b.width||!b.height||css.visibility==='hidden'||css.opacity==='0')continue
          if(b.left<-.2||b.top<-.2||b.right>innerWidth+.2||b.bottom>innerHeight+.2||e.scrollWidth>e.clientWidth+1)failures.push([q,'edge',fmt(b),e.scrollWidth])
          for(const [k,a] of visible){
            const w=Math.min(a.right,b.right)-Math.max(a.left,b.left)
            const h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
            if(w>1&&h>1)failures.push([k,q,fmt(a),fmt(b)])
          }
          visible.push([q,b])
        }
        return failures
      })
      if(issues.length){failures.push({name,width,height,issues});console.error('LAYOUT',JSON.stringify({name,width,height,issues}))}
      if((env.SHOTS&&issues.length)||(!env.FAST&&(mobile?[412,568]:[1122]).includes(width)))await capture(name+'-'+width)
    }
    console.log(mobile?'touch':'desktop',name,'issues',failures.filter(k=>k.name===name).length)
  }
  await ctx.close()
}
try{
  if(!env.DESKTOP)await exercise(true)
  if(!env.TOUCH)await exercise(false)
  assert.deepEqual(problems,[])
  assert.equal(failures.length,0)
}finally{await browser.close()}
