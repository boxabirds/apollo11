// Frame rate of the launch in a real browser, in real time from the count:
//   node scripts/measure-launch-fps.mjs <url> [width height scale]
// Starts the flight at "ready", lets it run at 1x and records every animation
// frame with the mission time, then reports frames per second in windows around
// the launch: count, T+0 to 5, T+5 to 10, T+10 to 15 and T+25 to 35 seconds.
// Run with a window of the size and pixel ratio of the screen being judged.
// Frame limiting and vsync are switched off so that the figure shows what the
// machine can draw, not the screen's refresh rate (a 60 Hz screen caps what is seen).
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'
const url=process.argv[2]??'http://127.0.0.1:4196/'
const width=+(process.argv[3]??1280),height=+(process.argv[4]??832),scale=+(process.argv[5]??2)
const level=process.argv[6]===undefined?undefined:+process.argv[6]   // force a cloud quality level (0 is the full lab quality)
const slow=+(process.env.SLOW??1)   // draw the cloud's passes this many times: a slower GPU for the cloud (LaunchCloud.slow)
const quality=process.env.QUALITY??'high'   // the player's Graphics setting: high is Native, auto is Adaptive (the default)
const windows=[['count (T-10 to T0)',-10,0],['T+0 to +5',0,5],['T+5 to +10',5,10],['T+10 to +15',10,15],['T+25 to +35',25,35]]
const runSeconds=48
// PACED=1 keeps normal frame pacing in headless Chrome. VISIBLE=1 opens a
// visible window with normal pacing. TRACE=path.json records
// browser, renderer and GPU events with mission-time marks for long frames.
const visible=process.env.VISIBLE==='1',trace=process.env.TRACE
const paced=visible||process.env.PACED==='1'
const browser=await chromium.launch({channel:'chrome',headless:!visible,args:paced?[]:['--disable-frame-rate-limit','--disable-gpu-vsync']})
try{
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale})
  const page=await context.newPage()
  await directStart(page,{quality})
  await page.goto(url+'?diagnostics&chapter=ready')
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
  await page.locator('[data-do="start"]').click()
  await page.waitForFunction(()=>window.flight?.s.phase==='ready',null,{timeout:60000})
  await page.evaluate(([level,slow])=>{
    // The renderer sets the governor's floor every frame from the player's tier; this holds it lower.
    if(level!==undefined)r.cloud.lowest=level
    if(r.cloud)r.cloud.slow=slow
    flight.act()
  },[level,slow])
  // Uncapped Chrome can fill its trace buffer during countdown alone.
  if(trace){
    await page.waitForFunction(()=>flight.s.time>=-1.5,null,{timeout:60000})
    await browser.startTracing(page,{path:trace,categories:['toplevel','blink.user_timing','devtools.timeline','gpu']})
  }
  const samples=await page.evaluate(async ([seconds,tracing])=>{
    const out=[]
    let last=performance.now()
    const t0=last
    await new Promise(done=>{
      const tick=now=>{
        if(tracing&&now-last>100)performance.mark('launch gap '+Math.round(now-last)+' ms at T'+flight.s.time.toFixed(2))
        out.push([now-last,flight.s.time,r.cloud?.governor?.level??-1,r.cloud?.governor?.median??-1,r.internalScale??1,r.weather.map.width])
        last=now
        if(now-t0<seconds*1000&&(!tracing||flight.s.time<16))requestAnimationFrame(tick);else done()
      }
      requestAnimationFrame(tick)
    })
    return out
  },[runSeconds,!!trace])
  if(trace)await browser.stopTracing()
  console.log(url,visible?'visible':paced?'headless paced':'headless uncapped',width+'x'+height+' @'+scale+'x, quality '+quality+(slow>1?', cloud '+slow+' times slower':'')+', '+samples.length+' frames')
  for(const [name,a,b] of windows){
    const ms=samples.filter(([,t])=>t>=a&&t<b).map(([d])=>d).sort((x,y)=>x-y)
    if(!ms.length){console.log(name.padEnd(20),'no frames');continue}
    const mean=ms.reduce((x,y)=>x+y,0)/ms.length,p95=ms[Math.floor(.95*(ms.length-1))],worst=ms[ms.length-1]
    const levels=[...new Set(samples.filter(([,t])=>t>=a&&t<b).map(([,,l])=>l))]
    const weather=[...new Set(samples.filter(([,t])=>t>=a&&t<b).map(x=>x[5]))]
    console.log(name.padEnd(20),'weather width',weather.join(','),'frames',String(ms.length).padStart(5),' mean',mean.toFixed(1).padStart(6),'ms =',(1000/mean).toFixed(0).padStart(4),'fps   median',ms[ms.length>>1].toFixed(1).padStart(6),'ms =',(1000/ms[ms.length>>1]).toFixed(0).padStart(4),'fps   p95',p95.toFixed(1).padStart(6),'ms   worst',worst.toFixed(1).padStart(6),'ms   governor level',levels.join(','),' scale',[...new Set(samples.filter(([,t])=>t>=a&&t<b).map(x=>x[4].toFixed(2)))].join(','),' governor interval median',(samples.filter(([,t])=>t>=a&&t<b).map(x=>x[3]).filter(v=>v>=0).sort((x,y)=>x-y)[Math.floor(.5*Math.max(0,samples.filter(([,t])=>t>=a&&t<b).length-1))]??-1).toFixed(1),'ms')
  }
}finally{await browser.close()}
