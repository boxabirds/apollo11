import {Matrix4,type Vector3} from 'three'
import {Camera,V,type Frame} from './geometry.ts'
import {rooms} from './rooms.ts'
import {RoomLight,type LitRoom} from './roomLight.ts'
import blurCode from './roomCube.wgsl?raw'

export const ROOM_LAYER=12           // the first face, after the two visors
const FACES=6,NEAR=.02               // m
const settled=.04                    // change in a lamp's level that asks for a new picture
/** What metal, glass and gloss paint reflect inside a room: one picture of its fixed parts from
 * the middle, in the room's own frame so that it turns with the spacecraft. Taken when the
 * room is entered, then only when its lamps or window covers change, one face in a frame. */
export class RoomCube{
  readonly levels:number
  private pipe!:GPURenderPipeline
  private binds:GPUBindGroup[]=[]
  private faces:GPUTextureView[]=[]
  private shown=[NaN,NaN,NaN,NaN]
  private next=FACES                 // the face due, or FACES when all are done
  private camera=new Camera()
  private turn=new Matrix4()
  constructor(private readonly d:GPUDevice,private readonly cube:GPUTexture){this.levels=cube.mipLevelCount}
  async compile(){
    const module=this.d.createShaderModule({label:'Room reflections',code:blurCode})
    this.pipe=await this.d.createRenderPipelineAsync({label:'Room reflections',layout:'auto',
      vertex:{module,entryPoint:'corner'},fragment:{module,entryPoint:'soften',targets:[{format:this.cube.format}]}})
    const sampler=this.d.createSampler({minFilter:'linear',magFilter:'linear'})
    for(let level=1;level<this.levels;level++)for(let face=0;face<FACES;face++){
      const data=this.d.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
      this.d.queue.writeBuffer(data,0,new Float32Array([face,this.cube.width>>level,0,0]))
      this.faces.push(this.cube.createView({dimension:'2d',baseArrayLayer:ROOM_LAYER+face,arrayLayerCount:1,baseMipLevel:level,mipLevelCount:1}))
      this.binds.push(this.d.createBindGroup({layout:this.pipe.getBindGroupLayout(0),entries:[
        {binding:0,resource:this.cube.createView({dimension:'cube',baseArrayLayer:ROOM_LAYER,arrayLayerCount:FACES,baseMipLevel:level-1,mipLevelCount:1})},
        {binding:1,resource:sampler},{binding:2,resource:{buffer:data}}]}))
    }
  }
  /** The room that holds the camera. */
  static around(f:Frame):LitRoom|undefined{
    const p=V()
    return f.rooms.find(lit=>{
      const {min,max}=rooms[lit.room]
      p.copy(f.cam.eye).applyMatrix4(new Matrix4().copy(lit.matrix).invert())
      return p.x>min[0]&&p.x<max[0]&&p.y>min[1]&&p.y<max[1]&&p.z>min[2]&&p.z<max[2]
    })
  }
  /** Take the pictures that are due, with the renderer's own way to draw one face. */
  run(enc:GPUCommandEncoder,f:Frame,draw:(face:number,camera:Camera,wanted:(name:string)=>boolean)=>void){
    const lit=RoomCube.around(f)
    if(!lit){f.reflecting=undefined;return}
    const now=[lit.room,lit.flood,lit.panel,lit.open],fresh=now[0]!==this.shown[0]
    if(this.next===FACES&&(fresh||now.some((x,i)=>Math.abs(x-this.shown[i])>settled))||fresh){this.next=0;this.shown=now}
    f.reflecting=lit.room
    if(this.next===FACES)return
    const {min,max}=rooms[lit.room],cam=this.camera
    const axes:Vector3[]=[V(1),V(-1),V(0,1),V(0,-1),V(0,0,-1),V(0,0,1)]
    this.turn.extractRotation(lit.matrix)
    const last=fresh?FACES:this.next+1
    for(;this.next<last;this.next++){
      const i=this.next
      cam.eye.set((min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2).applyMatrix4(lit.matrix)
      cam.target.copy(cam.eye).add(axes[i].applyMatrix4(this.turn))
      cam.vertical.set(0,i===2||i===3?0:1,i===2?1:i===3?-1:0).applyMatrix4(this.turn)
      cam.fov=90;cam.near=NEAR;cam.build(1)
      draw(ROOM_LAYER+i,cam,name=>RoomLight.takes(name))
    }
    if(this.next===FACES)for(let i=0;i<this.binds.length;i++){
      const pass=enc.beginRenderPass({label:'Room reflections',colorAttachments:[{view:this.faces[i],loadOp:'clear',storeOp:'store'}]})
      pass.setPipeline(this.pipe);pass.setBindGroup(0,this.binds[i]);pass.draw(3);pass.end()
    }
  }
}
