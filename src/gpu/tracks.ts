import type {Print} from '../flight/state.ts'
import type {Cut,Frame} from './geometry.ts'

// SP-214, chapter 3 (figure 3-12) gives a 3 to 30 mm range in fine
// soil. The heading vector carries the model's sinkage in metres.
// Keep the original impact estimate for saves without contact forces.
export function treadPose(mark:Print,x:number,z:number){
  const c=Math.cos(mark.yaw),s=Math.sin(mark.yaw)
  const sink=mark.contact?.sink??.0072*(.82+.18*Math.min(1.7,mark.impact))
  const depth=Math.max(.003,Math.min(.03,sink))
  return [x+mark.x+.05*s,z+mark.z+.05*c,depth*c,depth*s]
}

const cells=512*512,tools=32,firstBoot=tools*2
type TerrainMarks=NonNullable<Frame['tracks']>

/** Each 125 mm cell heads a reverse chronological list. Keep the record
 * index and the link in separate words so neither field sets an EVA
 * duration limit. Survey coordinates disambiguate the 64 m wrap. Tool
 * slots precede the growing boot array so existing IDs never move. */
export class TrackIndex{
  atlas=new Uint32Array(cells+32768)
  poses=new Float32Array(4*(512+firstBoot))
  private tail?:Print
  private count=0
  private latest=-Infinity
  private lastX=NaN
  private lastZ=NaN
  private previous:Cut[]=[]
  private used=cells

  private insert(x:number,z:number,r:number,id:number,time:number){
    const east=Math.floor(8*(x+r)),south=Math.floor(8*(z+r))
    this.latest=time
    for(let y=Math.floor(8*(z-r));y<=south;y++){
      for(let u=Math.floor(8*(x-r));u<=east;u++){
        const cell=(y&511)*512+(u&511)
        if(this.used+2>this.atlas.length){
          const next=new Uint32Array(cells+2*(this.atlas.length-cells))
          next.set(this.atlas)
          this.atlas=next
        }
        this.atlas[this.used]=id
        this.atlas[this.used+1]=this.atlas[cell]
        this.atlas[cell]=this.used
        this.used+=2
      }
    }
  }

  rebuild(info:TerrainMarks){
    const cuts=info.cuts??[],marks=info.marks,n=cuts.length
    if(n>tools)throw Error('Lunar tool slot capacity exceeded')
    let reset=this.lastX!==info.x||this.lastZ!==info.z||this.previous.length!==n||
      this.count>marks.length||(this.count>0&&this.tail!==marks[this.count-1])
    let moved=false
    for(let j=0;j<n;j++){
      const {x,z,yaw,progress,time,meanDepth}=cuts[j],old=this.previous[j]
      if(!old||x!==old.x||z!==old.z||time!==old.time||yaw!==old.yaw||meanDepth!==old.meanDepth||
          (progress>0)!==(old.progress>0))reset=true
      if(!old||progress!==old.progress)moved=true
      this.poses.set([x,z,yaw,progress],j*4)
      this.poses.set([Math.sin(yaw),Math.cos(yaw),meanDepth??0,0],(tools+j)*4)
    }
    this.previous=cuts
    if(!reset&&this.count===marks.length)return moved?'tools':'unchanged'
    this.lastX=info.x;this.lastZ=info.z
    if((marks.length+firstBoot)*4>this.poses.length){
      const next=new Float32Array(Math.max((marks.length+firstBoot)*4,this.poses.length*2))
      next.set(this.poses)
      this.poses=next
    }
    // Normally just append a footfall. Rebuild when returning to an old
    // state, moving a tool or inserting a late contact under a newer one.
    for(let j=this.count;j<marks.length&&!reset;j++)if(marks[j].time<this.latest)reset=true
    if(reset){
      this.atlas.fill(0,0,cells)
      this.used=cells
      this.latest=-Infinity
      this.count=0
    }
    const events=[]
    for(let j=this.count;j<marks.length;j++){
      const mark=marks[j],id=firstBoot+j
      const pose=treadPose(mark,info.x,info.z),[x,z]=pose
      this.poses.set(pose,id*4)
      events.push({x,z,r:.203,id,time:mark.time})
    }
    if(reset)for(let j=0;j<n;j++){
      const {x,z,progress,time}=cuts[j]
      events.push({x,z,r:progress>0?.047:.279,id:j,time:time??Infinity})
    }
    this.tail=marks.at(-1)
    this.count=marks.length
    events.sort((a,b)=>a.time-b.time)
    for(const {x,z,r,id,time} of events)this.insert(x,z,r,id,time)
    return 'all'
  }
  get size(){return this.used}
  get records(){return (firstBoot+this.count)*4}
}

export class Tracks{
  private data=new TrackIndex()
  index:GPUBuffer
  records:GPUBuffer
  private storage(size:number){
    return this.device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.STORAGE})
  }
  constructor(readonly device:GPUDevice){
    this.index=this.storage(this.data.atlas.byteLength)
    this.records=this.storage(this.data.poses.byteLength)
  }
  /** True if the renderer needs to rebind resized buffers before drawing. */
  update(info:Frame['tracks']){
    if(!info?.marks.length)return false
    const data=this.data,changed=data.rebuild(info)
    let rebind=false
    if(changed==='all'){
      if(data.atlas.byteLength>this.index.size){
        this.index.destroy()
        this.index=this.storage(data.atlas.byteLength)
        rebind=true
      }
      if(data.poses.byteLength>this.records.size){
        this.records.destroy()
        this.records=this.storage(data.poses.byteLength)
        rebind=true
      }
      this.device.queue.writeBuffer(this.index,0,data.atlas,0,data.size)
      this.device.queue.writeBuffer(this.records,0,data.poses,0,data.records)
    }else if(changed==='tools'){
      this.device.queue.writeBuffer(this.records,0,data.poses,0,(info.cuts?.length??0)*4)
    }
    return rebind
  }
}
