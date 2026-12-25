import {Matrix4,Vector3} from 'three'
import {clamp,mix,smooth} from '../flight/math.ts'
import {job} from '../flight/fieldwork.ts'
import {Aside} from './aside.ts'
import type {Frame} from '../gpu/geometry.ts'

/** The flag and the foil of the wind collector stand where the lens passes. A lens that goes
 * through a sheet cannot give way to one face of it: it goes round, past the free edge, past
 * the pole, or under. The way is chosen as it comes near and kept until it has gone by. The
 * further from the sheet, the less it is moved, so it leaves its path and comes back in a curve. */
export type Way='free'|'pole'|'under'
type Sheet={corner:Vector3,across:Vector3,down:Vector3,normal:Vector3,wide:number,tall:number}
export const clearOf=.4 // m from an edge of the sheet: the nylon is not flat, and it must not fill the picture
const striding=.8 // m, on the way from job to job and round Eagle: the lens comes past faster, and the free end waves
const firm=.25 // share: up to here the shot may still change its mind about the way
const swing=.8 // s, from one way to the other
const beside=.3,begin=2 // m from the sheet: all the way round, and not yet
const above=.7 // m over or below the sheet: past this it is in nobody's way
const well=.5,wellAway=2 // m past an end
const bend=.25 // m: over the start of the give
const settle=1 // s: a sheet that has just been let go is taken up in this time
const rolled=.5 // m: a sheet less tall than this is rolled up, or nearly
const longest=1 // s without a picture: the way aside starts afresh
const moving=.002 // m between two pictures: he still has it in his hand
const names=['flag','windFoil'],flag=0,record=24,cloth=20
/** In these shots the lens comes low, and is nearly under it by itself. */
const chosen:Readonly<Record<number,Readonly<Record<string,Way>>>>={[job.bulk]:{flag:'under'},[job.coreA]:{flag:'under'},[job.coreB]:{flag:'under'}}
// The foil is narrow: the nearer end. The shots draw back past the flag towards its free end; only from
// behind, swinging in after him, do they come by the pole, and as job 4 begins, when they set out from over its free part.
const half=1/2,polePart=.4,freePart=.6
const begun=1,arrived=2 // s of a job: the lens is still on its way, and has slowed down
function choose(n:number,work:number,workAt:number,wide:number,u:number,behind:number):Way{
  if(n)return u<wide*half?'pole':'free'
  if(work===job.bulk&&workAt<begun)return u>wide*freePart?'pole':'free'
  return chosen[work]?.[names[n]]??(u<-well||behind>0&&u<wide*polePart?'pole':'free')
}
const shot=new Vector3(),at=new Vector3(),pose=new Matrix4(),corner=new Vector3()
export class FlagRoom{
  private readonly sheets:(Sheet|undefined)[]=names.map(()=>undefined)
  private readonly strength=names.map(()=>0)
  private readonly ways:(Way|undefined)[]=names.map(()=>undefined)
  private readonly sides:number[]=names.map(()=>0) // 0 the pole, 1 the free end
  private readonly steady=names.map(()=>false)
  private clock=NaN
  private first=true // picture since a jump in time
  /** `leader`: the rule for the shot, if this one is for the lens. Both take the same way round. */
  constructor(private readonly leader?:FlagRoom){}
  private readonly found=names.map(()=>false)
  reset(){this.first=true;this.found.fill(false);this.strength.fill(0);this.ways.fill(undefined);this.sheets.fill(undefined);this.clock=NaN}
  /** Remember the sheets of the last picture. The flag counts once it is planted. `foil`: it stands
   * too, in nobody's hands. */
  note(f:Frame,planted:boolean,foil=false){
    for(let n=0;n<names.length;n++){
      const k=n||planted?f.names.indexOf(names[n]):-1
      if(k<0||k>=f.count){this.sheets[n]=undefined;this.steady[n]=false;continue}
      const o=k*record,start=f.instances[o+cloth],w=f.instances[o+cloth+1],h=f.instances[o+cloth+2]
      pose.fromArray(f.instances,o)
      const point=(i:number,to:Vector3)=>to.fromArray(f.fabrics,(start+i)*3).applyMatrix4(pose)
      const s=this.sheets[n]??={corner:new Vector3(NaN),across:new Vector3(),down:new Vector3(),normal:new Vector3(),wide:0,tall:0}
      point(0,corner)
      // After a jump in time there is no picture before this one. What stands counts at once.
      const known=this.first&&(n===flag||foil)
      const still=known||corner.distanceTo(s.corner)<moving
      s.corner.copy(corner)
      point(w-1,s.across).sub(corner);point((h-1)*w,s.down).sub(corner)
      this.fit(s)
      this.steady[n]=still&&s.tall>rolled
      if(known)this.found[n]=this.steady[n]
    }
    this.first=false
  }
  private fit(s:Sheet){
    s.wide=s.across.length();s.tall=s.down.length()
    s.across.divideScalar(s.wide||1)
    s.down.addScaledVector(s.across,-s.down.dot(s.across)).normalize()
    s.normal.crossVectors(s.across,s.down)
  }
  /** For tests: a sheet by its corner and two edges. */
  stand(n:number,corner:Vector3,across:Vector3,down:Vector3){
    const s={corner:corner.clone(),across:across.clone(),down:down.clone(),normal:new Vector3(),wide:0,tall:0}
    this.fit(s);this.sheets[n]=s;this.steady[n]=true;this.strength[n]=1
  }
  /** Lead the shot round them, before the weight of the camera, which rounds off the way.
   * True if one is there for the first time after a jump: the camera starts from here. */
  clear(eye:Vector3,{work,workAt}:{work:number,workAt:number},clock:number){
    const found=this.found.includes(true)
    if(found)for(let n=0;n<names.length;n++)if(this.found[n]){this.found[n]=false;this.strength[n]=1}
    const dt=clamp(clock-this.clock,0,1)||0
    this.clock=clock
    for(let n=0;n<names.length;n++){
      this.strength[n]=clamp(this.strength[n]+(this.steady[n]?dt:-dt)/settle)
      this.lead(eye,n,work,workAt,dt)
    }
    return found
  }
  private readonly aside=new Aside()
  private guarded=NaN // s, the clock of the last picture
  /** The same for the lens itself, after the operator, who cuts the corners. Nothing rounds off this way
   * any more, so it has a weight of its own. `amount`: 0 in a time lapse. */
  guard(eye:Vector3,astronaut:{work:number,workAt:number},clock:number,amount:number){
    const dt=clock-this.guarded,fresh=this.first||!(dt>=0&&dt<longest)
    this.guarded=clock
    shot.copy(eye)
    this.clear(eye,astronaut,clock)
    eye.sub(shot).multiplyScalar(amount)
    if(fresh)this.aside.set(eye)
    else this.aside.toward(eye,dt)
    eye.copy(shot).add(this.aside.off)
  }
  private lead(eye:Vector3,n:number,work:number,workAt:number,dt:number){
    const s=this.sheets[n]
    if(!s||!this.strength[n]){this.ways[n]=undefined;return}
    at.copy(eye).sub(s.corner)
    const u=at.dot(s.across),v=at.dot(s.down),behind=at.dot(s.normal)
    const near=1-smooth(beside,begin,Math.abs(behind))
    if(!near){this.ways[n]=undefined;return}
    const before=this.ways[n]
    const way=this.ways[n]=this.leader?.ways[n]??(before&&near>firm?before:choose(n,work,workAt,s.wide,u,behind))
    const side=way==='free'?1:0
    this.sides[n]=before&&before!=='under'?this.sides[n]+clamp(side-this.sides[n],-dt/swing,dt/swing):side
    const room=n?clearOf:!work||work===job.inspection?striding:mix(striding,clearOf,smooth(begun,arrived,workAt))
    const share=near*smooth(0,1,this.strength[n])
    if(way==='under'){
      const beyond=Math.max(-u,u-s.wide)
      eye.addScaledVector(s.down,share*(1-smooth(room,above+room,beyond))*give(s.tall+room-v))
    }else{
      const past=Math.max(-v,v-s.tall)
      const free=smooth(0,1,this.sides[n]),over=share*(1-smooth(room/2,above,past))
      // Well past the other end it is not in the way.
      const toFree=give(s.wide+room-u)*(1-smooth(well,wellAway,-u)),toPole=-give(u+room)*(1-smooth(well,wellAway,u-s.wide))
      eye.addScaledVector(s.across,over*(free*toFree+(1-free)*toPole))
    }
  }
}
/** What is lacking, taken up without a corner. */
const give=(lack:number)=>lack<=-bend?0:lack<bend?(lack+bend)**2/(4*bend):lack
