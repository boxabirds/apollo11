import {M,V,VERTEX_FORMAT} from './geometry.ts'
import type { Renderer } from './renderer.ts'
import common from './common.wgsl?raw'
import exhaust from './exhaust.wgsl?raw'
import erosion from './erosion.wgsl?raw'

const width=13
const rowBytes=256 // 16 rgba32float pixels, padded to a WebGPU copy row
const label='Inspect flight scene'
const target:GPUTextureFormat='rgba32float'
const depth:GPUDepthStencilState={format:'depth24plus',depthCompare:'greater',depthWriteEnabled:true}

const gasID=`
@fragment fn identifyJet(v:Volume)->@location(0) vec4f{
  let uv=g.lightVP[3].xy+v.pos.xy*g.lightVP[3].zw;
  let rgba=integrateJet(v,ray(uv),0);
  if(rgba.w<.067&&max(max(rgba.x,rgba.y),rgba.z)<.092){discard;}
  // The bore distinguishes the engines sharing the hypergolic shader.
  if(v.side.w==4.){return vec4f(v.base.w,v.gas.x,v.axis.w,-104.);}
  return vec4f(v.base.xyz,-100.-v.side.w);
}
`
const soilID=`
@fragment fn identifyEjecta(@builtin(position) p:vec4f)->@location(0) vec4f{
  let uv=g.lightVP[3].xy+p.xy*g.lightVP[3].zw;
  let tau=pathThroughSoil(p,ray(uv)).x;
  // Keep the bed selectable where less than 18% of direct light is lost.
  if(tau<.19845){discard;}
  return vec4f(tau,0.,0.,-106.);
}
`
/** A positive code packs an instance and a material. Negative codes
 * identify the sky, ocean or a translucent effect, including its type. */
export interface Hit {
  id:string
  kind:number
  index:number
  variant:number
  local:[number,number,number]
  position:[number,number,number]
  u:number
  v:number
}
type Pipelines=Awaited<ReturnType<Picker['compile']>>

/** Inspect a tiny off-axis frustum on demand. Reusing the render vertex
 * programs lets the user select the actual cloth, displaced terrain and
 * water. This class is loaded with the guide and allocates no per-frame
 * resources while flying. */
export class Picker{
  private pipelines:Promise<Pipelines>
  constructor(private r:Renderer){
    this.pipelines=this.compile()
  }
  async compile(){
    const {device:d,scene,water,shaders:{bg,fg,fx,noise}}=this.r
    const make=(layout:GPUPipelineLayout,module:GPUShaderModule,vert:string,frag:string,ds:GPUDepthStencilState|undefined,buffers?:GPUVertexBufferLayout[])=>d.createRenderPipelineAsync({
      label:label+' / '+frag,layout,
      vertex:{module,entryPoint:vert,buffers},
      fragment:{module,entryPoint:frag,targets:[{format:target}]},
      primitive:{cullMode:frag==='identifyJet'?'front':'none'},depthStencil:ds
    })
    const gas=d.createShaderModule({label:'Inspect engine jets',code:common+exhaust.replace('texture_depth_multisampled_2d','texture_depth_2d')+gasID})
    const soil=d.createShaderModule({label:'Inspect descent soil',code:common+erosion.replace('texture_depth_multisampled_2d','texture_depth_2d')+soilID})
    const opaque=d.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'depth'}}]})
    const jets=d.createPipelineLayout({bindGroupLayouts:[this.r.frameLayout,noise,opaque]})
    const ground=d.createPipelineLayout({bindGroupLayouts:[this.r.frameLayout,this.r.erosion.layout,opaque]})
    const readOnly={...depth,depthWriteEnabled:false}
    const [objects,sky,particles,plumes,ocean,spray,ejecta]=await Promise.all([
      make(scene,fg,'surface','identify',depth,[VERTEX_FORMAT]),
      make(scene,bg,'fullscreen','identifySky',{...readOnly,depthCompare:'greater-equal'}),
      make(scene,fx,'sprite','identifyParticle',readOnly),
      make(jets,gas,'hull','identifyJet',undefined,[{arrayStride:64,stepMode:'instance',
        attributes:[0,1,2,3].map(shaderLocation=>({shaderLocation,offset:shaderLocation*16,format:'float32x4' as const}))}]),
      make(water.layout,water.material,'polar','identifyWave',depth),
      make(water.layout,water.material,'eject','identifySpray',readOnly),
      make(ground,soil,'fullscreen','identifyEjecta',undefined)
    ])
    return {objects,sky,particles,plumes,ocean,spray,opaque,ejecta}
  }
  async read(u:number,v:number,touch=false):Promise<Hit>{
    const pipes=await this.pipelines
    const r=this.r,f=r.frame,d=r.device,t=r.target!
    const size=[width,width]
    // Reach a few CSS pixels on desktop and a wider area under a fingertip.
    const step=touch?1.68:.74
    const du=step/r.canvas.clientWidth,dv=step/r.canvas.clientHeight
    const sx=1/(du*width),sy=1/(dv*width)
    const world=f.outside??f
    const names=f.names.slice(0,f.count),poses=f.instances.slice(0,f.count*24)
    // The cabin has its own coordinate system. Use the same two cameras
    // as the main pass, so a ray through clear glass reaches the outside.
    const uniforms:GPUBuffer[]=[]
    const bind=(frame:typeof f)=>{
      const camera=M((1-2*u)*sx,(2*v-1)*sy,0).scale(V(sx,sy,1)).multiply(frame.cam.vp)
      frame.pack(t.width,t.height,r.quality)
      const data=frame.params.slice()
      data.set(camera.elements)
      data.set([u-du*width/2,v-dv*width/2,du,dv],28)
      const uniform=d.createBuffer({size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
      uniforms.push(uniform)
      d.queue.writeBuffer(uniform,0,data)
      return d.createBindGroup({layout:r.frameLayout,entries:[uniform,r.items,r.fx,r.fabric].map((buffer,binding)=>({binding,resource:{buffer}}))})
    }
    const cabin=bind(f),cameraBind=f.outside?bind(world):cabin
    const ids=d.createTexture({label,size,format:target,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
    const z=d.createTexture({label,size,format:depth.format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
    const read=d.createBuffer({label,size:width*rowBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    try{
      const enc=d.createCommandEncoder({label})
      const color=ids.createView(),solid=z.createView()
      const scene=enc.beginRenderPass({label,colorAttachments:[{view:color,loadOp:'clear',storeOp:'store'}],
        depthStencilAttachment:{view:solid,depthClearValue:0,depthLoadOp:'clear',depthStoreOp:'store'}})
      scene.setPipeline(pipes.objects)
      for(const frame of f.outside?[f,world]:[f]){
        const materials=frame.params[127]===2?r.lmInterior:frame.mode===2||frame.mode===3?r.surfaceMoon:r.surfaces
        scene.setBindGroup(0,frame===f?cabin:cameraBind)
        scene.setBindGroup(1,materials)
        for(const list of [frame.draws,frame.domes])for(const {mesh,exterior,start,count} of list){
          if(exterior||names[start]==='commandPanes')continue
          scene.setVertexBuffer(0,mesh.vertices)
          scene.setIndexBuffer(mesh.indices,'uint32')
          scene.drawIndexed(mesh.length,count,0,0,start)
        }
      }
      if(world.water){
        r.water.draw(scene,pipes.ocean)
        scene.setBindGroup(1,r.surfaces)
      }
      scene.setPipeline(pipes.sky)
      const photos=r.skyImages(world)
      if(photos)scene.setBindGroup(1,photos)
      scene.draw(3)
      if(world.water)r.water.drawSpray(scene,pipes.spray)
      if(f.particles){
        scene.setBindGroup(0,cabin)
        scene.setBindGroup(1,r.surfaces)
        scene.setPipeline(pipes.particles)
        scene.draw(6,f.particles)
      }
      scene.end()
      if(world.jetCount||world.erosion){
        const pass=enc.beginRenderPass({colorAttachments:[{view:color,loadOp:'load',storeOp:'store'}]})
        const cover=d.createBindGroup({layout:pipes.opaque,entries:[{binding:0,resource:solid}]})
        if(world.jetCount){
          pass.setPipeline(pipes.plumes)
          pass.setBindGroup(0,cameraBind)
          pass.setBindGroup(1,r.turbulence)
          pass.setBindGroup(2,cover)
          pass.setVertexBuffer(0,r.volumes)
          pass.draw(14*12,world.volumeCount)
        }
        if(world.erosion){
          pass.setPipeline(pipes.ejecta)
          pass.setBindGroup(0,cameraBind)
          pass.setBindGroup(1,r.erosion.bind)
          pass.setBindGroup(2,cover)
          pass.draw(3)
        }
        pass.end()
      }
      enc.copyTextureToBuffer({texture:ids},{buffer:read,bytesPerRow:rowBytes},size)
      d.queue.submit([enc.finish()])
      await read.mapAsync(GPUMapMode.READ)
      const pixels=new Float32Array(read.getMappedRange())
      const c=(width-1)/2,at=(x:number,y:number)=>rowBytes/4*y+x*4
      let pixel=at(c,c),best=Infinity
      let ix=0,iy=0
      // Keep precise selections on the solid surface. Snap only background
      // hits to a narrow strut, rope or tool inside the pick area's circle.
      for(let j=-c;j<=c;j++)for(let i=-c;i<=c;i++){
        const k=at(i+c,j+c),code=pixels[k+3],d2=i*i+j*j
        const terrain=code>0&&[19,43].includes(code&255)
        const score=d2+(code<=0||terrain?c*c+.01:0)
        if(score<best){pixel=k;best=score;ix=i;iy=j}
      }
      const code=Math.round(pixels[pixel+3])
      const index=code>0?(code>>>8)-1:-1
      const p=V().fromArray(pixels,pixel),local=p.toArray()
      if(index>=0)p.applyMatrix4(M().fromArray(poses,index*24))
      return {id:names[index]??'',kind:code>0?code&255:code,index,local,position:p.toArray(),
        variant:index<0?0:poses[index*24+17],u:u+ix*du,v:v+iy*dv}
    }finally{
      read.destroy();ids.destroy();z.destroy();for(const u of uniforms)u.destroy()
    }
  }
}
