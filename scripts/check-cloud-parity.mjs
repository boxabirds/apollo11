// The launch cloud is the cloud lab's code (src/gpu/cloudLook/); this checks
// the one thing that differs, the game's host: given the lab's own inputs
// (its Sun and sky, its fire lights, its camera, its scene distance), the
// game's cloud pass must give the lab's cloud pass.
//   node scripts/check-cloud-parity.mjs [url] [out dir]   (a dev server must be running)
// For the film and KSC-69PC-442 cameras at T+2, 5 and 10 s, at the owner's
// settings with the start of each ray not jittered (one frame is then the
// lab's settled image), it compares
// 1. the input block (head.wgsl U) the game fills with the lab's,
// 2. the cloud image, light in kcd/m² and transmission, pixel by pixel,
// then draws the game's cloud from its own Sun, sky, fires and scene at the
// same camera and time and reports what changes. Fails when the cloud at the
// lab's inputs differs from the lab's by more than float rounding.
import {chromium} from 'playwright'
import {writeFileSync,mkdirSync} from 'node:fs'
import {Buffer} from 'node:buffer'
import {directStart} from './flight-start.mjs'
const base=process.argv[2]??'http://127.0.0.1:5173/'
const out=process.argv[3]??'artifacts/cloud-parity'
mkdirSync(out,{recursive:true})
const cameras=[
  {key:'film',eye:[0,-25,1500],target:[0,57,0],fov:7.7,viewport:{width:1024,height:768}},
  {key:'442',eye:[-253,-30,212],target:[0,58,0],fov:25,viewport:{width:708,height:900}},
]
const times=[2,5,10]
const rounding=1e-3          // share of the lab's light: float rounding, and nothing else
// Fields of the input block filled per draw by the lab's page (frame, sizes, exposure, bands): not inputs.
const drawOnly=new Set([11,16,17,18,19,90,91,132,133,134,135,136,137,138,139,140,141,142,143])
const browser=await chromium.launch({channel:'chrome',headless:true})
const rows=[],failures=[]
// Mean of each channel over the pixels where the lab draws cloud, and the 95th percentile of the absolute difference.
function compare(lab,game,white){
  const idx=[]
  for(let i=0;i<lab.length/4;i++)if(1-lab[4*i+3]>.01)idx.push(i)
  const stat=c=>{
    const a=idx.map(i=>lab[4*i+c]),b=idx.map(i=>game[4*i+c])
    const mean=x=>x.reduce((s,v)=>s+v,0)/x.length
    const d=a.map((v,k)=>Math.abs(v-b[k])).sort((x,y)=>x-y)
    const scale=c<3?white:1
    return {lab:+(mean(a)/scale).toFixed(5),game:+(mean(b)/scale).toFixed(5),p95:+(d[Math.floor(.95*d.length)]/scale).toFixed(6)}
  }
  return {pixels:idx.length,r:stat(0),g:stat(1),b:stat(2),transmission:stat(3)}
}
try{
  for(const cam of cameras){
    const labPage=await (await browser.newContext({viewport:cam.viewport,deviceScaleFactor:1})).newPage()
    const errors=[]
    labPage.on('pageerror',e=>errors.push(e.message))
    await labPage.goto(base+'lab/cloud.html')
    await labPage.waitForFunction(()=>window.lab?.ready,null,{timeout:180000})
    await labPage.evaluate(()=>{lab.preset('Owner v1 (17 Dec)');lab.panel(false);lab.reference('off')})
    const game=await (await browser.newContext({viewport:cam.viewport,deviceScaleFactor:1})).newPage()
    game.on('pageerror',e=>errors.push(e.message))
    game.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    await directStart(game,{quality:'high'})
    await game.goto(base+'?diagnostics&chapter=ready')
    await game.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
    await game.locator('[data-do="start"]').click()
    await game.waitForFunction(()=>window.flight?.s.phase==='ready',null,{timeout:60000})
    await game.evaluate(cam=>{
      flight.advance=()=>{};world.shake=false;flight.act()
      // The lab's camera, in site axes.
      const draw=world.draw.bind(world)
      world.draw=(f,s,aspect,...rest)=>{
        const result=draw(f,s,aspect,...rest)
        if(f.cloud){
          const m=f.cloud.matrix,c=f.cam
          c.eye.set(...cam.eye).applyMatrix4(m);c.target.set(...cam.target).applyMatrix4(m)
          c.vertical.set(0,1,0).transformDirection(m);c.fov=cam.fov;c.shift=0;c.build(aspect)
        }
        return result
      }
    },cam)
    await game.waitForFunction(()=>!!r.cloud.solved,null,{timeout:60000})
    for(const t of times){
      // The lab's settled image of one frame, unjittered.
      await labPage.evaluate(([cam,t])=>{lab.view(cam.eye,cam.target,cam.fov);lab.set({time:t,jitter:0,accumulate:0})},[cam,t])
      await labPage.waitForTimeout(500)
      await labPage.waitForFunction(()=>lab.state==='idle',null,{timeout:300000,polling:250})
      const L=await labPage.evaluate(()=>lab.read())
      const result=await game.evaluate(async([L,t,cam])=>{
        const s=flight.s,frame=()=>new Promise(requestAnimationFrame)
        s.running=true
        while(s.time<t-1e-7){if(s.hold||s.phase!=='count'&&!s.order&&flight.pending<10)flight.act();flight.step(Math.min(t-s.time,1/60))}
        s.running=false
        const c=r.cloud
        const {ownerLook,deflectorTop}=await import('/src/world/cloudHost.ts')
        const {earlyClimb,thrustLevel,trenchFeed}=await import('/src/world/launchCloud.ts')
        const derived=(await import('/lab/derived.json')).default
        // The lab's camera basis (lab/cloud.ts cameraBasis), its Sun and sky, its fires.
        const f=cam.target.map((x,i)=>x-cam.eye[i]),fl=Math.hypot(...f),fw=f.map(x=>x/fl)
        let rt=[-fw[2],0,fw[0]];const rl=Math.hypot(...rt)||1;rt=rt.map(x=>x/rl)
        const up=[rt[1]*fw[2]-rt[2]*fw[1],rt[2]*fw[0]-rt[0]*fw[2],rt[0]*fw[1]-rt[1]*fw[0]]
        const climb=earlyClimb(t)
        const labInputs={eye:cam.eye,right:rt,up,forward:fw,tanHalf:Math.tan(cam.fov*Math.PI/360),aspect:L.u[7],
          size:[L.u[16],L.u[17],L.width,L.height],frame:0,sun:derived.sun,beam:derived.beam,normal:derived.measured.normal,diffuse:derived.measured.diffuse,
          top:[0,climb,0],bottom:[0,Math.max(climb-ownerLook.flameLength,deflectorTop),0],thrust:thrustLevel(t),feed:trenchFeed(t),show:[1,1,1,1],
          look:{...ownerLook,jitter:0},exact:true,time:L.u[27]}
        // The lab's scene distance under each cloud pixel (lab/cloud.wgsl fastPass: the scene pixel at its centre).
        const scene=new Float32Array(L.width*L.height*4)
        for(let y=0;y<L.height;y++)for(let x=0;x<L.width;x++){
          const gx=Math.min(L.sceneWidth-1,Math.floor((x+.5)*L.sceneWidth/L.width)),gy=Math.min(L.sceneHeight-1,Math.floor((y+.5)*L.sceneHeight/L.height))
          scene[4*(y*L.width+x)+3]=L.geo[4*(gy*L.sceneWidth+gx)+3]
        }
        const grab=async()=>{for(let i=0;i<20;i++)await frame();const img=await c.read();return {u:Array.from(c.u),img:img&&{width:img.width,height:img.height,data:Array.from(img.data)}}}
        c.inputs=labInputs;c.scene=scene
        const parity=await grab()
        // The game's own Sun, sky, fires and scene, same camera and time; the cloud still in kcd/m².
        c.inputs={size:labInputs.size,look:{...ownerLook,jitter:0},exact:true};c.scene=undefined
        const own=await grab()
        c.inputs=undefined
        return {parity,own,level:c.governor.level}
      },[L,t,cam])
      // 1. The input block, field by field.
      const fields=[]
      for(let i=0;i<L.u.length;i++){
        if(drawOnly.has(i))continue
        const a=L.u[i],b=result.parity.u[i]
        if(Math.abs(a-b)>1e-4*Math.max(1,Math.abs(a)))fields.push({index:i,vector:Math.floor(i/4),lane:'xyzw'[i%4],lab:a,game:b})
      }
      const white=1/L.u[112]
      const parity=compare(L.fast,result.parity.img.data,white),own=compare(L.fast,result.own.img.data,white)
      const ownFields=[]
      for(let i=0;i<L.u.length;i++){if(drawOnly.has(i))continue;const a=L.u[i],b=result.own.u[i];if(Math.abs(a-b)>1e-3*Math.max(1,Math.abs(a)))ownFields.push([i,+a.toFixed(4),+b.toFixed(4)])}
      const row={camera:cam.key,t,inputBlock:fields.length?fields:'equal',parity,own,ownInputs:ownFields}
      // The three cloud images, light in kcd/m² and transmission, for pictures (float32, width by height by 4).
      for(const [name,data] of [['lab',L.fast],['parity',result.parity.img.data],['own',result.own.img.data]])
        writeFileSync(out+'/'+name+'-'+cam.key+'-T'+t+'-'+L.width+'x'+L.height+'.f32',Buffer.from(new Float32Array(data).buffer))
      row.white=white
      rows.push(row)
      console.log(JSON.stringify({camera:cam.key,t,inputBlock:fields.length,parity:{pixels:parity.pixels,r:parity.r,g:parity.g,b:parity.b,transmission:parity.transmission}}))
      console.log(JSON.stringify({camera:cam.key,t,own:{r:own.r,g:own.g,b:own.b,transmission:own.transmission},inputs:ownFields.length}))
      if(fields.length)failures.push(cam.key+' T+'+t+': input block differs at '+JSON.stringify(fields.slice(0,6)))
      for(const ch of ['r','g','b','transmission'])if(!(parity[ch].p95<=rounding))failures.push(cam.key+' T+'+t+' '+ch+': p95 '+parity[ch].p95)
    }
    if(errors.length)failures.push(cam.key+': '+errors.join('\n'))
    await labPage.context().close();await game.context().close()
  }
}finally{await browser.close()}
writeFileSync(out+'/cloud-parity.json',JSON.stringify(rows,null,1))
if(failures.length){console.error(failures.join('\n'));process.exit(1)}
console.log('the game\'s cloud pass gives the lab\'s at the lab\'s inputs')
