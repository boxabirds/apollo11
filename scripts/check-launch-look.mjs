// Checks the launch cloud in a real browser (WebGPU) against the cloud lab
// at the owner's settings ("Owner v1", 17 December 2026):
//   node scripts/check-launch-look.mjs [url] [out dir]   (a dev server must be running)
// From the lab's two cameras for the photographs, film 255-S-4655 (1.5 km
// east, level with the pad) and KSC-69PC-442 (estimated pose), at T+2, 5
// and 10 s, it fails on
// 1. shader or GPU validation errors, or a cloud that could not be read,
// 2. a blank frame, or no cloud drawn,
// 3. a mean luminance where the lab draws cloud that is more than 5% from
//    the lab's own (scripts/launch-look-lab.json, measured from the lab).
// The pictures are written to the out dir as JPEG.
import {chromium} from 'playwright'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {directStart} from './flight-start.mjs'
const base=process.argv[2]??'http://127.0.0.1:5173/'
const out=process.argv[3]??'artifacts/launch-look'
mkdirSync(out,{recursive:true})
const lab=JSON.parse(readFileSync(new URL('./launch-look-lab.json',import.meta.url),'utf8'))
const [cellsX,cellsY]=lab.cells
const tolerance=.05           // share of the lab's mean luminance where it draws cloud
const blank={mean:.01,spread:.01}   // a frame darker or flatter than this shows nothing
const failures=[],rows=[]
/** Mean relative luminance (linear sRGB) of a PNG over the frame and over 32 x 24 cells. */
function stats(page,png){
  return page.evaluate(async([b64,cx,cy])=>{
    const bmp=await createImageBitmap(await (await fetch('data:image/png;base64,'+b64)).blob())
    const c=new OffscreenCanvas(bmp.width,bmp.height).getContext('2d')
    c.drawImage(bmp,0,0)
    const {data,width:w,height:h}=c.getImageData(0,0,bmp.width,bmp.height)
    const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}
    const cell=new Float64Array(cx*cy),count=new Float64Array(cx*cy)
    let sum=0,sq=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=4*(y*w+x),l=.2126*lin(data[i])+.7152*lin(data[i+1])+.0722*lin(data[i+2]),k=Math.floor(y*cy/h)*cx+Math.floor(x*cx/w)
      sum+=l;sq+=l*l;cell[k]+=l;count[k]++
    }
    const mean=sum/(w*h)
    return {mean,spread:Math.sqrt(Math.max(0,sq/(w*h)-mean*mean)),cells:Array.from(cell,(v,k)=>v/count[k])}
  },[png.toString('base64'),cellsX,cellsY])
}
const masked=(cells,mask)=>{
  const on=[...mask].flatMap((c,k)=>c==='1'?[cells[k]]:[])
  return on.reduce((a,b)=>a+b,0)/on.length
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const [key,cam] of Object.entries(lab.cameras)){
    const context=await browser.newContext({viewport:cam.viewport,deviceScaleFactor:1})
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{
      const text=e.text()
      if(e.type()==='error'||e.type()==='warning'&&/WGSL|WebGPU|[Ss]hader|[Vv]alidation|Launch (cloud|smoke)/.test(text))errors.push(text)
    })
    await directStart(page,{quality:'high'})
    await page.goto(base+'?diagnostics&chapter=ready')
    await page.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
    await page.locator('[data-do="start"]').click()
    await page.waitForFunction(()=>window.flight?.s.phase==='ready',null,{timeout:60000})
    // The picture alone, from the lab's camera in site axes.
    await page.addStyleTag({content:'body > *:not(#viewport){visibility:hidden !important}'})
    await page.evaluate(cam=>{
      flight.advance=()=>{};world.shake=false;flight.act()
      const draw=world.draw.bind(world)
      world.draw=(f,s,aspect,...rest)=>{
        const result=draw(f,s,aspect,...rest)
        if(f.cloud){
          const m=f.cloud.matrix,c=f.cam
          c.eye.set(...cam.eye).applyMatrix4(m)
          c.target.set(...cam.target).applyMatrix4(m)
          c.vertical.set(0,1,0).transformDirection(m)
          c.fov=cam.fov;c.shift=0
          c.build(aspect)
        }
        return result
      }
    },cam)
    await page.waitForFunction(()=>!!r.cloud.solved||!!r.cloud.failure,null,{timeout:60000})
    for(const [t,ref] of Object.entries(cam.times)){
      const drawn=await page.evaluate(async t=>{
        const s=flight.s,frame=()=>new Promise(requestAnimationFrame)
        s.running=true
        while(s.time<t-1e-7){if(s.hold||s.phase!=='count'&&!s.order&&flight.pending<10)flight.act();flight.step(Math.min(t-s.time,1/60))}
        s.running=false
        for(let i=0;i<30;i++)await frame()
        return {time:s.time,active:r.cloud.active,failure:r.cloud.failure,level:r.cloud.governor?.level}
      },+t)
      const png=await page.locator('#viewport').screenshot({type:'png'})
      writeFileSync(out+'/game-'+key+'-T'+t+'.jpg',await page.locator('#viewport').screenshot({type:'jpeg',quality:90}))
      const s=await stats(page,png)
      const cloudMean=masked(s.cells,ref.mask)
      const off=cloudMean/ref.cloudMean-1
      const row={camera:key,t:+t,time:+drawn.time.toFixed(3),level:drawn.level,mean:+s.mean.toFixed(4),labMean:ref.mean,cloudMean:+cloudMean.toFixed(4),labCloudMean:ref.cloudMean,off:+(100*off).toFixed(1)+'%'}
      rows.push(row);console.log(JSON.stringify(row))
      if(drawn.failure)failures.push(key+' T+'+t+': the cloud could not be read: '+drawn.failure)
      if(!drawn.active)failures.push(key+' T+'+t+': no cloud drawn')
      if(s.mean<blank.mean||s.spread<blank.spread)failures.push(key+' T+'+t+': blank frame '+JSON.stringify({mean:s.mean,spread:s.spread}))
      if(Math.abs(off)>tolerance)failures.push(key+' T+'+t+': luminance where the lab draws cloud '+cloudMean.toFixed(4)+', lab '+ref.cloudMean+' ('+row.off+')')
    }
    if(errors.length)failures.push(key+': '+errors.join('\n'))
    await context.close()
  }
}finally{await browser.close()}
writeFileSync(out+'/launch-look.json',JSON.stringify(rows,null,1))
if(failures.length){console.error(failures.join('\n'));process.exit(1)}
console.log('launch look checks passed')
