// The hills must keep still while the spacecraft flies over them. Draws the
// lunar relief into a map fixed to the Moon, with the game's own shader,
// buffers and flight, and follows the height of each map point over a second
// of play. The change is given in pixels of the picture at that distance.
// node scripts/check-lunar-motion.mjs http://127.0.0.1:4197/
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {directStart} from './flight-start.mjs'

const url=new URL('?diagnostics&chapter=pdi',process.argv[2]??'http://127.0.0.1:4197/')
const swingLimit=.25 // pixels in one second at 1x, 95 of 100 points
const stepLimit=.5 // pixels from one frame to the next at any speed, 99 of 100 points
const shapeLimit=8 // pixels from the survey itself, 95 of 100 points
// Phase, seconds into it, and the clock rate. Zero is the automatic speed.
const cases=[['undock',60,1],['low',2500,1],['low',2500,0],['brake',60,1],['brake',60,0],['rise',100,1],['rise',300,0],['rendezvous',100,1]]
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1280,height:832},deviceScaleFactor:2})
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
page.on('console',e=>{if(e.type()==='error')issues.push(e.text().slice(0,250))})
try{
  await directStart(page,{quality:'high',audio:false,radio:false,music:false})
  // Take over the display clock, so that each frame is exactly 1/60 s.
  await page.addInitScript(()=>{
    const real=requestAnimationFrame.bind(window)
    let held=[],now=0
    window.requestAnimationFrame=f=>window.stepped?held.push(f):real(t=>{now=t;if(window.stepped)held.push(f);else f(t)})
    window.nextFrame=(ms=1000/60)=>{now+=ms;const run=held;held=[];for(const f of run)f(now)}
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.r?.ready,null,{timeout:120000})
  await page.click('.launch')
  await page.waitForFunction(()=>window.flight)
  await page.evaluate(async()=>{
    window.stepped=true
    await new Promise(done=>setTimeout(done,300))
    const source=async name=>(await import('/src/gpu/'+name+'.wgsl?raw')).default
    const size=window.mapSize=128,d=r.device
    const module=d.createShaderModule({code:await source('common')+await source('lunar')+`
override lon:f32;override lat:f32;override width:f32;
struct Drawn{@builtin(position) at:vec4f,@location(0) p:vec3f}
@vertex fn chart(@location(0) q:vec3f)->Drawn{
  let p=lunarVertex(q,false);
  let uv=lunarUV(normalize(p+vec3f(0.,lunarR+g.flight.x,0.)));
  return Drawn(vec4f((fract(uv.x-lon/TAU)*TAU-PI)/width,((.5-uv.y)*PI-lat)/width,.5,1.),p);
}
@fragment fn height(v:Drawn)->@location(0) vec4f{
  let y=v.p.y+g.flight.x;let a=dot(v.p.xz,v.p.xz)+y*y+2.*lunarR*y;
  return vec4f(a/(sqrt(a+lunarR*lunarR)+lunarR),1.,0.,0.);
}
@fragment fn survey(@builtin(position) at:vec4f)->@location(0) vec4f{
  let c=(at.xy/${size}.*2.-1.)*vec2f(1.,-1.)*width+vec2f(lon,lat);
  return vec4f(relief(locate(vec2f(fract(c.x/TAU+.5),.5-c.y/PI)),vec2f(0.),-2.),1.,0.,0.);
}`})
    const target=d.createTexture({size:[size,size],format:'rgba32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
    const run=async(pipe,mesh)=>{
      const buffer=d.createBuffer({size:size*size*16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const enc=d.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store'}]})
      pass.setPipeline(pipe);pass.setBindGroup(0,r.commands);pass.setBindGroup(1,r.surfaceMoon)
      if(mesh){pass.setVertexBuffer(0,mesh.vertices);pass.setIndexBuffer(mesh.indices,'uint32');pass.drawIndexed(mesh.length)}else pass.draw(3)
      pass.end();enc.copyTextureToBuffer({texture:target},{buffer,bytesPerRow:size*16},[size,size]);d.queue.submit([enc.finish()])
      await buffer.mapAsync(GPUMapMode.READ)
      const out=new Float32Array(buffer.getMappedRange().slice(0));buffer.destroy();return out
    }
    window.groundMap=async(lon,lat,width)=>{
      const make=(vertex,fragment)=>d.createRenderPipelineAsync({layout:r.scene,vertex,fragment:{module,entryPoint:fragment,targets:[{format:'rgba32float'}],constants:fragment==='survey'?{lon,lat,width}:{}}})
      const buffers=[{arrayStride:24,attributes:[{format:'float32x3',offset:0,shaderLocation:0}]}]
      const drawn=await make({module,entryPoint:'chart',buffers,constants:{lon,lat,width}},'height')
      return {lon,lat,width,survey:await run(await make({module,entryPoint:'fullscreen'},'survey')),read:()=>run(drawn,r.frame.meshes.get('lunarRelief'))}
    }
    // Vertical pixel of a ground point, from the double-precision camera.
    window.rowOf=(lon,lat,h)=>{
      const f=r.frame,D=Math.PI/180,R=1737400,a=lon-f.longitude*D,b=f.latitude*D,c=Math.cos(lat),q=R+h,m=f.cam.vp.elements
      const x=-Math.sin(a)*c*q,z=(Math.cos(b)*Math.sin(lat)-Math.sin(b)*Math.cos(a)*c)*q
      const y=h-f.params[120]-2*q*(Math.sin((lat-b)/2)**2+Math.cos(b)*c*Math.sin(a/2)**2)
      const w=m[3]*x+m[7]*y+m[11]*z+m[15],u=(m[0]*x+m[4]*y+m[8]*z+m[12])/w,v=(m[1]*x+m[5]*y+m[9]*z+m[13])/w
      return w>0&&Math.abs(u)<1&&Math.abs(v)<1?.5*r.target.height*(1-v):NaN
    }
  })
  let failed=0
  for(const item of cases){
    const out=await page.evaluate(async([phase,age,rate])=>{
      flight.s=flight.constructor.start(phase,'easy','us').s
      flight.onPhase(flight.s);world.reset()
      const s=flight.s
      while(s.phase===phase&&s.age<age){s.running=true;flight.step(Math.min(1/60,age-s.age))}
      flight.rate=rate
      nextFrame()
      // Look down at the ground where the view of that moment shows the sky.
      const up=r.frame.cam.forward.y
      if(up>-.15)world.pitch=.28+Math.asin(up)
      for(let i=0;i<20;i++)nextFrame()
      const f=r.frame,D=Math.PI/180,lon=f.longitude*D,lat=f.latitude*D
      const limb=Math.acos(1737400/(1737400+f.altitude)),{x,z}=f.cam.forward,l=Math.hypot(x,z)
      const maps=[]
      for(const part of [.4,.7,.95]){
        const a=part*limb,s=Math.sin(a),c=Math.cos(a),north=z/l,east=-x/l
        maps.push(await groundMap(lon+Math.atan2(s*east,Math.cos(lat)*c-Math.sin(lat)*s*north),
          Math.asin(Math.sin(lat)*c+Math.cos(lat)*s*north),Math.max(.04*limb,.0015)))
      }
      const steps=[],swings=[],errors=[],rates=[]
      let holes=0
      const n=mapSize,state=maps.map(()=>Array.from({length:n*n},()=>({last:NaN,low:1e9,high:-1e9,seen:0})))
      for(let i=0;i<60;i++){
        nextFrame();rates.push(flight.speedFactor)
        for(const [k,map] of maps.entries()){
          const drawn=await map.read()
          for(let j=0;j<n*n;j+=3){
            if(!drawn[4*j+1]){holes++;continue}
            const u=map.lon+((j%n+.5)/n*2-1)*map.width,v=map.lat-((Math.floor(j/n)+.5)/n*2-1)*map.width
            const e=rowOf(u,v,map.survey[4*j])-rowOf(u,v,drawn[4*j]),p=state[k][j]
            if(e!==e){p.last=NaN;continue}
            errors.push(Math.abs(e))
            if(p.last===p.last)steps.push(Math.abs(e-p.last))
            p.last=e;p.low=Math.min(p.low,e);p.high=Math.max(p.high,e);p.seen++
          }
        }
      }
      for(const p of state.flat())if(p.seen>=30)swings.push(p.high-p.low)
      const at=(a,k)=>a.sort((x,y)=>x-y)[Math.floor(k*a.length)]??0
      return {phase:flight.s.phase,altitude:Math.round(f.altitude),rate:Math.max(...rates),points:steps.length,holes,
        step:at(steps,.99),swing:at(swings,.95),shape:at(errors,.95)}
    },item)
    const [phase,,rate]=item
    assert.equal(out.phase,phase);assert(out.points>10000,'No ground in view in '+phase)
    const bad=out.holes>0||out.step>stepLimit||rate===1&&out.swing>swingLimit||out.shape>shapeLimit
    failed+=Number(bad)
    console.log(bad?'FAIL':'ok  ',phase,out.altitude+' m','x'+out.rate.toFixed(0),'step '+out.step.toFixed(4),'swing '+out.swing.toFixed(3),'from survey '+out.shape.toFixed(2),'holes '+out.holes)
  }
  assert.deepEqual(issues,[])
  assert.equal(failed,0,failed+' views where the ground moves')
}finally{await browser.close()}
