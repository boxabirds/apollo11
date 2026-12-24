import {Matrix4,Vector3} from 'three'
import {smooth} from '../flight/math.ts'
import {job} from '../flight/fieldwork.ts'
import {exchangingFilm} from '../flight/goldFilm.ts'
import type {State} from '../flight/state.ts'
import type {Frame} from '../gpu/geometry.ts'

/** Room round the lens in the close-ups of the walk. The picture begins 45 mm
 * from the lens, and 66 mm away in the corners of the widest close-up: what is
 * nearer is cut open. The shots are composed round the work, but a door, a tool
 * or a pole swings past, and the weight of the camera cuts a corner. The lens
 * gives way and keeps its aim: `ElbowRoom` for what moves about, `detours` for
 * what passes at a known moment. */
export const room=.08 // m
type Axis='x'|'y'|'z'
/** A thing that comes past: its bounds in its own frame, m, and the one way on which the
 * lens gives way, along an axis of that frame. One way, because the nearest side changes
 * as the thing goes by and the lens would jump from one to the other. */
export type Passing={low:readonly [number,number,number],high:readonly [number,number,number],axis:Axis,side:1|-1}
const thing=(low:Passing['low'],high:Passing['high'],axis:Axis,side:1|-1):Passing=>({low,high,axis,side})
const walking=0
export const passing:Readonly<Record<number,Readonly<Record<string,Passing>>>>={
  [walking]:{flagHinge:thing([-.01,-.01,-.01],[1.13,.01,.01],'y',-1),flagTop:thing([-.01,0,-.02],[.04,1.2,.02],'z',1)},
  [job.contingency]:{flagWrap:thing([-.09,0,-.04],[.09,1.28,.16],'z',1)},
  [job.station]:{flag:thing([0,0,0],[1.55,.91,0],'z',-1)},
  [job.bulk]:{hammer:thing([-.09,0,-.02],[.07,.41,.02],'z',-1)},
}
// The shelf over the equipment table, in the frame of the table: the lens looks
// down from in front of it (-Z is away from Eagle). To the latches under it.
const shelf=thing([-.9,.6,-.07],[.9,1.04,.4],'z',-1)
const atTable:readonly number[]=[job.coreA,job.coreB,job.tools,job.seal]
/** A way round for the lens where a man or a tool passes through its place at one known
 * moment of a job: out from the first to the second time, back from the third to the
 * fourth, s of `clock`; `by` is in the field's axes, m. It is added after the
 * weight of the camera, so it is there on time. Fitted to the drawn shapes. */
export type Detour={clock:'work'|'opening'|'film',times:readonly [number,number,number,number],by:readonly [number,number,number],trueClock?:true}
export const detours:Readonly<Record<number,readonly Detour[]>>={
  [job.station]:[
    {clock:'opening',times:[26.52,29.43,29.44,30.74],by:[.01,-.011,.106]}, // his pack, by the TV camera
    {clock:'work',times:[6.52,7.98,8.12,9.43],by:[.155,.003,-.121]}, // his pack
    {clock:'work',times:[11.48,12.35,12.89,14.26],by:[.003,.004,-.012]}, // his helmet
  ],
  [job.bulk]:[
    {clock:'work',times:[13.34,14.04,14.3,15],by:[-.014,.117,-.131],trueClock:true}, // his sleeve, first scoop
    {clock:'work',times:[63.55,64.74,64.82,66.2],by:[.294,0,.191],trueClock:true}, // the pole of the flag
    {clock:'work',times:[108.75,109.25,109.5,110.3],by:[0,0,-.09],trueClock:true}, // the pole again
    {clock:'work',times:[159.4,160.64,160.68,161.6],by:[-.21,0,-.136],trueClock:true}, // the free edge of the flag
    {clock:'work',times:[440.59,442.21,442.96,444.33],by:[0,.002,-.026],trueClock:true}, // his helmet
    {clock:'work',times:[448.29,450.39,450.47,452.56],by:[-.019,.015,-.071]}, // his helmet
  ],
  [job.inspection]:[
    // The free edge of the flag. The lens lags behind the way round it (flagRoom.ts) and cuts the corner.
    {clock:'work',times:[24.3,25.8,26.7,28.6],by:[-.249,0,-.168]},
    {clock:'work',times:[31,32.1,32.8,34.2],by:[-.331,0,-.224]},
  ],
  [job.fetch]:[
    {clock:'work',times:[.4,1.05,1.2,1.9],by:[0,.1,.1]}, // his arm
    {clock:'work',times:[.45,1.23,1.26,2.14],by:[-.035,.003,.061]}, // his arm and pack
    {clock:'work',times:[9.52,12,12.42,14.02],by:[-.003,-.075,-.014]}, // the open door
    {clock:'work',times:[18.71,19.97,20.2,21.33],by:[.046,-.132,-.1]}, // under the open door
    {clock:'work',times:[20.25,20.95,22.06,22.76],by:[.005,-.036,-.02]},
  ],
  [job.coreA]:[
    {clock:'work',times:[25.2,26.1,26.3,27.2],by:[0,.07,0]}, // the shelf of the table
    {clock:'work',times:[28.63,31.4,31.87,33.58],by:[.065,.016,-.06]}, // his glove
    {clock:'work',times:[30.82,32.7,32.93,34.1],by:[-.038,-.011,.061]}, // his pack
  ],
  [job.coreB]:[
    {clock:'work',times:[25.2,26.1,26.3,27.2],by:[0,.07,0]},
    {clock:'work',times:[29.44,31.33,32.39,34.06],by:[.084,.029,-.085]},
    {clock:'work',times:[30.24,32.11,32.99,34.16],by:[-.071,-.037,.1]},
  ],
  [job.tools]:[
    {clock:'work',times:[2.1,2.95,3.1,3.9],by:[.07,0,-.07]}, // the magazine of the film camera
  ],
  [job.seal]:[
    {clock:'work',times:[0,.66,.67,1.5],by:[-.16,0,-.104]}, // the free edge of the flag, as the lens leaves for the table
    {clock:'work',times:[.2,1.33,1.5,2.9],by:[-.045,.3,-.045]}, // his pack and helmet
    {clock:'film',times:[.15,2.36,3,4.45],by:[-.246,.195,.185]}, // over his shoulder
  ],
}
const openingAt=4.21 // s: job 2 waits here for the plaque and then the TV camera, on clocks of their own
const sameMoment=1e-9 // s
/** Take the lens round what is known to pass, in the automatic view. */
export function detour(eye:Vector3,a:State['astronaut']){
  const list=a.staging?undefined:detours[a.work]
  if(!list)return
  const opening=a.work===job.station&&Math.abs(a.workAt-openingAt)<sameMoment,film=!opening&&exchangingFilm(a)
  const clock=opening?'opening':film?'film':'work',t=opening?a.plaqueAt+a.tvAt:film?a.filmAt!:a.workAt
  // On one clock the job goes on 16 s ahead after a step aside (bulkStep). Let go during the step.
  const stay=1-smooth(0,1,a.sideStep??0)
  for(const d of list){
    if(d.clock!==clock||d.trueClock&&!a.trueClock)continue
    const [out,there,back,home]=d.times,share=stay*smooth(out,there,t)*(1-smooth(back,home,t))
    eye.x+=d.by[0]*share;eye.y+=d.by[1]*share;eye.z+=d.by[2]*share
  }
}
const aside=.25 // m: beside a thing the lens has begun to give way by this far off
const bend=.08 // m: over the start of the give
const past=.1 // m: this far beyond the middle of a thing it is left alone
const reach=2.5 // m from the lens: nothing longer is on the list
const matrix=16,record=24 // floats of a drawn thing's pose, and of all that is kept of it
const most=16 // things
const axes:readonly Axis[]=['x','y','z']
const pose=new Matrix4(),back=new Matrix4(),at=new Vector3()
export class ElbowRoom{
  // The men and what they hold are drawn after the lens is placed. So all of
  // this is where it was in the last picture.
  private readonly poses=new Float32Array(most*matrix)
  private readonly things:Passing[]=[]
  private count=0
  reset(){this.count=0}
  /** Remember what stands near the lens at the end of a picture, in this job (0: on the way). */
  note(f:Frame,eye:Vector3,work:number){
    this.count=0
    const list=passing[work],table=atTable.includes(work),all=f.instances
    if(!list&&!table)return
    for(let k=0,p=0;k<f.count&&this.count<most;k++,p+=record){
      const known=table&&f.names[k]==='mesa'?shelf:list?.[f.names[k]]
      if(!known||Math.abs(all[p+12]-eye.x)>reach||Math.abs(all[p+13]-eye.y)>reach||Math.abs(all[p+14]-eye.z)>reach)continue
      for(let i=0;i<matrix;i++)this.poses[this.count*matrix+i]=all[p+i]
      this.things[this.count++]=known
    }
  }
  /** Move `eye` clear of them. */
  clear(eye:Vector3){
    for(let k=0;k<this.count;k++){
      pose.fromArray(this.poses,k*matrix)
      if(!pose.determinant())continue
      at.copy(eye).applyMatrix4(back.copy(pose).invert())
      const {low,high,axis,side}=this.things[k]
      let near=1,over=0
      for(let i=0;i<axes.length;i++){
        const a=axes[i],v=at[a]
        if(a!==axis)near*=1-smooth(room,aside,Math.max(low[i]-v,v-high[i]))
        else{
          const out=side>0?high[i]-v:v-low[i],middle=(high[i]-low[i])/2
          near*=1-smooth(middle,middle+past,out)
          over=out+room
        }
      }
      if(!near||over<=-bend)continue
      at[axis]+=side*near*(over<bend?(over+bend)**2/(4*bend):over)
      eye.copy(at.applyMatrix4(pose))
    }
  }
}
