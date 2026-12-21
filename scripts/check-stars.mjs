// Measure light from isolated catalogue stars across a sub-pixel camera pan.
// Read the actual WebGPU canvas through the game's full tone mapping and
// adaptive-resolution path, with the catalogue, view and exposure held fixed.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const directory=process.env.CHECK_DIR??'artifacts/checks/starlight'
mkdirSync(directory,{recursive:true})
const raw=readFileSync('public/assets/world/stars.bin')
const cat=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2)
const size=Number(process.env.SIZE??1)
const width=1024*size,height=640*size,fov=46,focal=height/(2*Math.tan(fov*Math.PI/360))
const all=[]
for(let i=0;i<cat.length;i+=5){
  if(cat[i+1]>=0)continue
  const x=width/2-focal*cat[i]/cat[i+1],y=height/2+focal*cat[i+2]/cat[i+1]
  if(x>18&&x<width-18&&y>18&&y<height-18)all.push({i:i/5,x,y,m:cat[i+3]/1000})
}
const stars=all.filter(a=>all.every(b=>a===b||Math.hypot(a.x-b.x,a.y-b.y)>18)).sort((a,b)=>a.m-b.m)
const browser=await chromium.launch({channel:'chrome',headless:true})
const touch=process.env.TOUCH==='1'
const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:touch,isMobile:touch})
const page=await ctx.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const pct=(a,f)=>a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*f)]
const variation=a=>(Math.max(...a)-Math.min(...a))*a.length/a.reduce((u,v)=>u+v,0)
const round=n=>Math.round(n*1000)/1000
try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT??4197)+'/?diagnostics')
  await page.waitForFunction(()=>window.r?.ready&&document.documentElement.dataset.offline==='ready',null,{timeout:60000})
  await ctx.setOffline(true)
  // Drain the preview frame already on the browser queue before taking
  // over the scene. A busy tab can miss a fixed timeout.
  await page.evaluate(()=>new Promise(resolve=>{
    const next=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=()=>0
    next(()=>next(()=>resolve(true)))
  }))
  for(const scale of [1,.76,.54]){
    const result=await page.evaluate(async({width,height,fov,focal,scale,stars})=>{
      const f=r.frame
      f.reset();f.mode=7;f.air=0;f.menu=false;f.clock=1
      f.earth.set(0,0,1);f.moon.set(0,0,1);f.sun.set(0,0,1);f.earthSize=f.moonSize=0
      f.cam.eye.set(0,0,0);f.cam.fov=fov
      r.quality=scale
      r.resize(width,height,scale)
      const canvas=document.createElement('canvas')
      canvas.width=width;canvas.height=height
      const ctx=canvas.getContext('2d',{willReadFrequently:true})
      const samples=[],frames=[]
      for(let j=-1;j<=24;j++){
        if(f.mode!==7||f.count)throw Error('Preview overwrote the isolated sky')
        const dx=Math.max(0,j)/8,dy=dx*.73
        f.cam.shift=2*dx/width
        f.cam.target.set(0,dy/focal,-1)
        f.cam.build(width/height)
        r.render()
        ctx.drawImage(r.canvas,0,0)
        const pixels=ctx.getImageData(0,0,width,height).data
        if(j===0||j===5)frames.push(canvas.toDataURL('image/png').split(',')[1])
        const luma=(x,y)=>{const k=4*(y*width+x);return .2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2]}
        samples.push(stars.map(({x,y})=>{
          const i=Math.floor(x+dx),k=Math.floor(y+dy)
          let peak=0,flux=0,background=0,count=0,n=0
          for(let y=k-8;y<=k+8;y++)for(let x=i-8;x<=i+8;x++){
            const light=luma(x,y)
            if(Math.max(Math.abs(y-k),Math.abs(x-i))>6){background+=light**2.2;count++}
            else{peak=Math.max(peak,light);flux+=light**2.2;n++}
          }
          return [peak,flux-n*background/count]
        }))
        await r.device.queue.onSubmittedWorkDone()
      }
      return {samples,frames,msaa:r.samples}
    },{width,height,fov,focal,scale,stars})
    const {samples,frames}=result
    frames.forEach((d,i)=>writeFileSync(directory+'/'+scale+'-'+i+'.png',Buffer.from(d,'base64')))
    assert.equal(result.msaa,touch?1:4)
    const data=stars.map((a,j)=>{
      const peaks=samples.map(s=>s[j][0]),flux=samples.map(s=>s[j][1])
      return {...a,peak:pct(peaks,.5),peakChange:variation(peaks),flux:pct(flux,.5),lightChange:variation(flux),still:Math.abs(peaks[0]-peaks[1]),peaks,light:flux}
    })
    writeFileSync(directory+'/'+scale+'.json',JSON.stringify(data))
    const use=data.filter(a=>a.m<=5.4)
    console.log('scale',scale,'samples',result.msaa,'stars',use.length,'of',stars.length,'still',Math.max(...data.map(a=>a.still)))
    for(const key of ['peak','peakChange','flux','lightChange'])console.log(key,'p50/p95',...[.5,.95].map(q=>round(pct(use.map(a=>a[key]),q))))
    // Faint V=6 stars may use only a handful of display levels. Check
    // both contrast and total light on a fixed bright subset at every scale.
    const bright=use.filter(a=>a.m<=4)
    const peak=pct(bright.map(a=>a.peakChange),.5),light=pct(bright.map(a=>a.lightChange),.5)
    console.log('V <= 4',bright.length,'median peak change',round(peak),'light change',round(light))
    assert(bright.length>=12&&bright.every(a=>a.peak>=9))
    assert(peak<(scale===1?.06:.11)&&light<.115,'Excessive fluctuation during the pan')
    assert(use.length>30&&use.every(a=>a.flux>0&&a.still===0))
  }
  assert.deepEqual(errors,[])
}finally{if(errors.length)console.error(errors);await browser.close()}
