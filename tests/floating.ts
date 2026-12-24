import './cameraTrace.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {loadFlagVideo} from '../src/cloth/flag.ts'
import {Pouch} from '../src/cloth/pouch.ts'
import {SampleBag} from '../src/cloth/sampleBag.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {PocketBinding} from '../src/cloth/pocketBinding.ts'
import {Mission,type FieldStart} from '../src/flight/mission.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {lunarSurface} from '../src/flight/rocks.ts'
import {Frame,type Mesh} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {handBones} from '../src/world/glove.ts'
import {BodyWatch,type Known} from './bodies.ts'
import {bend,clothIndices,extent,shipped,Surface,type Shape,type Where} from './drawnContact.ts'
import {driven,eagle,faults as known,gapOf,kickable,line,scenery,soft,tieOf,tows,worn} from './floatingParts.ts'

// Nothing floats. On every picture, a thing moves only if
//  - the skin of a glove touches it, or a suit carries it,
//  - his boot is on it and pushes it, and it goes the way of the boot and no faster,
//  - it is a live body of the physics engine,
//  - it falls freely, or on its hinge, or
//  - it touches a thing that moves for one of these reasons, and goes along with it.
// Ropes and cloths give way and settle by themselves. And everything touches the ground,
// Eagle, a suit, a glove or a live body, itself or through other things, or else it falls.

/** Less than this is rest, or going along with another, m/s. */
const slow=.03
/** From the skin of a glove, from part to part, and above the ground as the physics has it, m. */
const gloveTouch=.01,partTouch=.01,soilTouch=.02
/** Between a part and what the table says it belongs to, m. */
const tieReach=.1
/** A drawn body is a part of a step behind the physics: this share of its way. */
const lag=.25
const moonGravity=1.62 // m/s²
const fallError=.5 // m/s², in a measured fall, downwards
const stillTurn=.002,clearTurn=.01 // sines of half a turn from picture to picture: none, and one whose axis is well known
/** Sideways: the middle of the box is not the centre of mass, and it turns, m/s². */
const driftError=1.5
const longestHandle=1.2 // m, from its middle to the joint
const slowing=1.05 // of its last way: a thing that swings on without a push goes no faster
const level=.0005 // m between two pictures: less is no rise
const lasting=.2 // s
const far=.03 // m
/** Further than this between two pictures it is another thing of the same name, m. */
const jump=.5
/** Gaps to report, m. */
const gaps=[.01,.015,.02,.03,.04,.05,.07,.1,.15,.2,.3]
const recordSize=24,poseSize=16,meshRow=18,clothRow=20,texel=3

export type Picture={
  wall:number,label:string
  names:readonly string[],count:number,instances:Float32Array,fabrics:Float32Array
  /** Free bodies of the physics engine, by name. */
  bodies:readonly {key:string,at:ArrayLike<number>}[]
}
type Kind='worn'|'eagle'|'loose'|'glove'
type Thing={
  key:string,name:string,kind:Kind,soft:boolean,surface:Surface,shape?:Shape
  at:Float64Array,prior?:Float64Array,before?:Float64Array
  lo:number[],hi:number[],corners:number[]
  /** Counts its movements, and the changes of its own form. */
  turn:number,version:number
  /** How far its furthest corner went since the last picture, and before that, m. */
  moved:number,last:number,seen:number
  /** What holds it up. */
  by?:Thing,root:boolean,checked:number,held:boolean,settled:number
  soil?:{turn:number,yes:boolean}
  /** Of a cloth or a glove, whose own corners move. */
  data?:Float32Array,points?:Float64Array,stale?:boolean
  /** The edge a door turns on, in its own frame and in that of what it hangs on. */
  edge?:{on:string,mine:Vector3,theirs:Vector3}
  touching:Map<Thing,{rel:Float64Array,a:number,b:number,turn:number,hit:boolean,most:number,where:Where}>
}
export type Fault={key:string,kind:'moves'|'hangs',label:string,from:number,to:number,path:number,gap:number,nearest:string,glove:number}

export class Watch{
  men?:BodyWatch
  readonly faults:Fault[]=[]
  /** Why each thing may move on this picture. For a closer look. */
  readonly why=new Map<string,string>()
  readonly unknown=new Set<string>()
  /** The game at the last picture. */
  state?:State
  all:Thing[]=[]
  private things=new Map<string,Thing>()
  private open=new Map<string,Fault>()
  private bodies=new Map<string,ArrayLike<number>>()
  /** What moved with a reason on the last picture. */
  private allowed=new Set<Thing>()
  private frame=0
  private last=NaN
  see(p:Picture){
    this.frame++
    const dt=p.wall-this.last,limit=slow*dt
    this.last=p.wall
    const all=this.all=this.read(p,limit),loose=all.filter(t=>t.kind==='loose')
    const gloves=all.filter(t=>t.kind==='glove'),suits=all.filter(t=>t.kind==='worn'),boots=suits.filter(t=>t.name==='boot')
    this.why.clear()
    const moving=loose.filter(t=>t.moved>limit),live=new Set<Thing>(),gripped=new Set<Thing>()
    const mayMove=new Set<Thing>()
    const accept=(t:Thing,why:string)=>{mayMove.add(t);this.why.set(t.key,why)}
    const isLive=(t:Thing)=>{
      const body=this.body(t,p.bodies,limit)
      if(body)live.add(t)
      return body
    }
    const inGlove=(t:Thing)=>{
      const yes=gloves.some(g=>this.touch(t,g,gloveTouch))
      if(yes)gripped.add(t)
      return yes
    }
    for(const t of moving){
      const other=driven.find(([n,when])=>n.test(t.name)&&when.test(p.label))
      if(other)accept(t,other[2])
      else if(inGlove(t))accept(t,'glove')
      else if(boots.some(b=>this.kicked(t,b,all)))accept(t,'boot')
      else if(t.soft)accept(t,'gives way')
      else if(this.falls(t,dt))accept(t,'falls')
      else{const body=isLive(t);if(body)accept(t,'body '+body)}
    }
    // The lines in his gloves, piece by piece from the one he holds, and how fast he draws them.
    const drawn=new Set([...gripped].filter(u=>line.test(u.name)))
    const pull=Math.max(0,...[...drawn].map(u=>u.moved),...gloves.filter(g=>[...drawn].some(u=>this.touch(u,g,gloveTouch))).map(g=>g.moved))
    this.spread([...drawn],loose.filter(t=>line.test(t.name)&&!drawn.has(t)),(t,u)=>{
      if(!this.joined(t,u,tieOf(t.name,u.name)??tieOf(u.name,t.name)))return false
      drawn.add(t);return true
    })
    // From touch to touch. The suits last: they are large, and few things hang on them.
    this.spread([...mayMove].filter(t=>!t.soft||gripped.has(t)),moving.filter(t=>!mayMove.has(t)||t.soft&&!gripped.has(t)),(t,u)=>{
      const tie=tieOf(t.name,u.name)
      if(tie==='door'){
        if(!this.joined(t,u,tie)||!this.turnsAt(t,u,limit))return false
        const tied=[...drawn].filter(v=>tieOf(t.name,v.name)==='worked'&&this.joined(t,v,'worked'))
        if(pull>limit&&tied.some(v=>paid(v)>0)&&tied.every(v=>paid(v)<=pull*(1+lag)+limit))accept(t,'worked by '+tied[0].key)
        else if(this.coasts(t,dt))accept(t,'falls on '+u.key)
        else return false
        return true
      }
      // What falls on its hinge does not take along what it hangs on.
      if(tieOf(u.name,t.name)==='hinge'&&this.why.get(u.key)?.startsWith('swings'))return false
      if(tie==='worked'){
        if(all.some(v=>tieOf(t.name,v.name)==='door'))return false
        // What turns on a hinge of its own goes round faster than the line is drawn in.
        const turns=()=>all.some(v=>v!==u&&!line.test(v.name)&&tieOf(t.name,v.name)==='hinge'&&this.joined(t,v,'hinge'))
        if(!drawn.has(u)||!this.joined(t,u,tie)||t.moved>pull*(1+lag)+limit&&!turns())return false
        accept(t,'worked by '+u.key);return true
      }
      if(tie==='squeezed'&&gripped.has(u)){accept(t,'worked by '+u.key);return true}
      if(tie==='led'){
        if(!gripped.has(u)||u.moved<=limit||!this.led(t,u))return false
        accept(t,'led by '+u.key);return true
      }
      if(tie==='strut'&&this.grounded(t)&&near(t,u,tieReach)){accept(t,'stands on its foot');return true}
      if(tie==='rail'&&this.joined(t,u,tie)&&this.allowed.has(t)&&t.moved<=t.last*slowing){accept(t,'runs on along '+u.key);return true}
      if(!tie&&this.outruns(t,u,limit))return false
      if(tie==='hinge'?!this.joined(t,u,tie)||u.moved<=limit&&!this.swings(t):this.against(t,u)>limit+(live.has(u)?lag*t.moved:0)||!this.joined(t,u,tie))return false
      accept(t,(tie==='hinge'?'swings on ':'with ')+u.key)
      return true
    },[...loose.filter(t=>t.moved<=limit),...suits])
    // What his glove moves, itself or by a line on it, takes along the lines tied to it, and those what hangs on them.
    // One such thing, not one after another.
    for(const v of loose.filter(v=>tows.test(v.name)&&v.moved>limit)){
      const led=gripped.has(v)||v.moved<=pull*(1+lag)+limit&&[...drawn].some(u=>tieOf(v.name,u.name)==='worked'&&this.joined(v,u,'worked'))
      if(!led)continue
      const lines=loose.filter(u=>line.test(u.name)&&!drawn.has(u)),towed=lines.filter(u=>tieOf(u.name,v.name)==='fast'&&this.joined(u,v,'fast'))
      this.spread(towed,lines.filter(u=>!towed.includes(u)),(t,u)=>{
        if(!this.joined(t,u,tieOf(t.name,u.name)??tieOf(u.name,t.name)))return false
        towed.push(t);return true
      })
      for(const t of moving)if(!mayMove.has(t)&&t.moved<=v.moved*(1+lag)+limit&&towed.some(u=>tieOf(t.name,u.name)==='worked'&&this.joined(t,u,'worked')))accept(t,'worked by '+v.key)
    }
    // The end of a tape or a line that nobody draws swings or falls with it, but gains nothing by itself.
    const lines=loose.filter(u=>line.test(u.name)),ends=moving.filter(t=>!mayMove.has(t)&&!t.soft&&this.coasts(t,dt)).filter(t=>{
      const u=lines.find(u=>['hinge','worked'].includes(tieOf(t.name,u.name)!)&&this.joined(t,u,tieOf(t.name,u.name)))
      if(u)accept(t,'swings on '+u.key)
      return !!u
    })
    this.spread(ends,moving.filter(t=>!mayMove.has(t)),(t,u)=>{
      if(this.against(t,u)>limit||!this.joined(t,u,tieOf(t.name,u.name)))return false
      accept(t,'with '+u.key)
      return true
    })
    // Support. What stands as it stood, on things that stand as they stood, needs no new look.
    const loosened=loose.filter(t=>!this.stands(t))
    const roots=loosened.filter(t=>{
      const why=this.why.get(t.key)
      const yes=why&&why!=='gives way'&&!why.startsWith('with')||gripped.has(t)||this.grounded(t)||inGlove(t)||!!isLive(t)
      if(yes){t.held=true;t.settled=t.turn;t.by=undefined;t.root=!!t.soil?.yes&&t.soil.turn===t.turn}
      return yes
    })
    const rest=loosened.filter(t=>!roots.includes(t))
    for(const t of rest){t.held=false;t.by=undefined;t.root=false}
    this.spread([...roots,...loose.filter(t=>t.held&&!roots.includes(t)),...all.filter(t=>t.kind==='eagle'),...gloves],rest,(t,u)=>{
      if(!this.joined(t,u,tieOf(t.name,u.name)))return false
      t.held=true;t.settled=t.turn;t.by=u
      return true
    },suits)
    for(const t of loose){
      const kind=!t.held?'hangs':t.moved>limit&&!mayMove.has(t)?'moves':undefined
      const e=this.open.get(t.key)
      if(e&&e.kind===kind){e.to=p.wall;e.path+=t.moved;continue}
      if(e)this.close(t.key)
      if(kind)this.open.set(t.key,{key:t.key,kind,label:p.label,from:p.wall-(dt||0),to:p.wall,path:t.moved,...this.nearest(t,all.filter(u=>u.kind!=='loose'||(kind==='hangs'?u.held:mayMove.has(u)||u.moved<=limit)))})
    }
    this.bodies=new Map(p.bodies.map(b=>[b.key,b.at]))
    this.allowed=mayMove
  }
  end(){
    for(const key of [...this.open.keys()])this.close(key)
    return this.faults.sort((a,b)=>a.from-b.from)
  }
  private close(key:string){
    const e=this.open.get(key)!
    this.open.delete(key)
    if(e.to-e.from>=lasting&&(e.kind==='hangs'||e.path>=far))this.faults.push(e)
  }
  /** Goes from each source to those that `takes` accepts, and on from there. */
  private spread(sources:Thing[],open:Thing[],takes:(t:Thing,u:Thing)=>boolean,later:Thing[]=[]){
    for(let i=0;open.length&&i<sources.length+later.length;i++){
      if(i===sources.length){sources=sources.concat(later);later=[]}
      const u=sources[i]
      open=open.filter(t=>{
        if(t===u||!near(t,u,tieReach)&&!tieOf(t.name,u.name)||!takes(t,u))return true
        sources.push(t)
        return false
      })
    }
  }
  private stands(t:Thing):boolean{
    if(t.kind==='eagle')return true
    if(!t.held||t.seen!==this.frame||t.settled!==t.turn)return false
    if(t.checked===this.frame)return true
    if(!t.root&&!(t.by&&t.by.kind!=='worn'&&t.by.kind!=='glove'&&this.stands(t.by)))return false
    t.checked=this.frame
    return true
  }
  private joined(t:Thing,u:Thing,tie?:string){
    const gap=gapOf(t.name,u.name)??gapOf(u.name,t.name)
    return tie==='in'?within(t,u):gap?this.touch(t,u,gap):tie?near(t,u,tieReach):this.touch(t,u,partTouch)
  }
  private against(t:Thing,u:Thing){return t.soft||u.soft?0:u.prior?shift(t,u.at,u.prior):Infinity}
  /** Webbing and cloth give way by themselves, but carry nothing that goes faster than they do, nor take
   * along what goes faster than the thing they touch. */
  private outruns(t:Thing,u:Thing,limit:number){return (t.soft||u.soft)&&t.moved>u.moved*(1+lag)+limit}
  private body(t:Thing,bodies:Picture['bodies'],limit:number){
    for(const {key,at} of bodies){
      const was=this.bodies.get(key)
      if(same(at,t.at)||t.prior&&was&&Math.hypot(at[12]-t.at[12],at[13]-t.at[13],at[14]-t.at[14])<1&&shift(t,at,was)<limit+(key.startsWith('part of')?lag*t.moved:0))return key
    }
  }
  /** A boot drives it. Both ways are taken at the middle of the boot, as if the thing were there. */
  private kicked(t:Thing,boot:Thing,all:Thing[]){
    if(!kickable.test(t.name)||!t.prior||!boot.prior||!this.touch(t,boot,gloveTouch))return false
    if(all.some(u=>tieOf(t.name,u.name)==='in'&&within(t,u)))return false
    const middle=new Vector3(...heart(boot,boot.at)),way=(u:Thing)=>middle.clone().sub(middle.clone()
      .applyMatrix4(new Matrix4().fromArray(u.at).invert()).applyMatrix4(new Matrix4().fromArray(u.prior!)))
    const push=way(boot),gone=way(t)
    return gone.dot(push)>0&&gone.length()<=push.length()*(1+lag)
  }
  /** The handle in his glove takes it along. Both ways are taken at the joint between them. */
  /** Whether its way on the other one is a turn about an edge where they meet. */
  private turnsAt(t:Thing,u:Thing,limit:number){
    if(!t.prior||!u.prior)return false
    const inU=(at:Float64Array,on:Float64Array)=>new Matrix4().fromArray(on).invert().multiply(new Matrix4().fromArray(at))
    const now=inU(t.at,u.at),way=now.clone().multiply(inU(t.prior,u.prior).invert())
    const q=new Quaternion().setFromRotationMatrix(way),axis=new Vector3(q.x,q.y,q.z),half=axis.length()
    const gone=new Vector3().setFromMatrixPosition(way)
    // Standing still on the other one, which itself moves.
    if(half<stillTurn)return shift(t,u.at,u.prior)<=limit
    axis.divideScalar(half)
    const along=axis.dot(gone)
    if(Math.abs(along)>limit)return false
    gone.addScaledVector(axis,-along)
    // The line that stays where it is, as he sees it in the frame of the other one.
    const edge=gone.clone().add(axis.clone().cross(gone).multiplyScalar(q.w/half)).multiplyScalar(.5)
    const mine=now.clone().invert()
    if(!crosses(t,edge.clone().applyMatrix4(mine),axis.clone().transformDirection(mine))||!crosses(u,edge,axis))return false
    // And it is the same edge as before.
    const gap=gapOf(t.name,u.name)!
    if(t.edge?.on===u.key)return t.edge.mine.clone().applyMatrix4(now).distanceTo(t.edge.theirs)<=gap
    if(half>clearTurn)t.edge={on:u.key,mine:edge.clone().applyMatrix4(mine),theirs:edge}
    return true
  }
  private led(t:Thing,handle:Thing){
    if(!t.prior||!handle.prior)return false
    const joint=new Vector3(...heart(t,t.at))
    if(joint.distanceTo(new Vector3(...heart(handle,handle.at)))>longestHandle)return false
    const way=(u:Thing)=>joint.clone().sub(joint.clone().applyMatrix4(new Matrix4().fromArray(u.at).invert()).applyMatrix4(new Matrix4().fromArray(u.prior!)))
    const pull=way(handle),gone=way(t)
    return gone.dot(pull)>0&&gone.length()<=pull.length()*(1+lag)
  }
  private falls(t:Thing,dt:number){
    const {at,prior,before}=t
    if(!prior||!before||!t.corners.length)return false
    const [a,b,c]=[at,prior,before].map(m=>heart(t,m)),[x,y,z]=[0,1,2].map(k=>(a[k]-2*b[k]+c[k])/dt**2)
    return Math.abs(y+moonGravity)<fallError&&Math.hypot(x,z)<driftError
  }
  /** Its height and its speed together do not grow: it rises only as it slows, and drops no faster than it falls. */
  private coasts(t:Thing,dt:number){
    if(!t.prior||!t.before)return false
    const [a,b,c]=[t.at,t.prior,t.before].map(m=>heart(t,m)),speed=(p:Float64Array,q:Float64Array)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/dt
    return (speed(a,b)**2-speed(b,c)**2)/2+moonGravity*(a[1]-c[1])/2<moonGravity*slow*dt
  }
  /** Without a push it goes down, or it goes no faster than it went. */
  private swings(t:Thing){
    if(!t.prior)return false
    const rise=heart(t,t.at)[1]-heart(t,t.prior)[1]
    return rise<level||t.moved<=t.last*slowing
  }
  private read(p:Picture,limit:number){
    const numbers=new Map<string,number>(),all:Thing[]=[],f=p.instances
    for(let k=0;k<p.count;k++){
      if(scenery.test(p.names[k]))continue
      const o=k*recordSize,w=f[o+clothRow+1],h=f[o+clothRow+2],cloth=w>0
      const name=cloth?clothName(p.names[k],h,numbers):p.names[k]
      if(name==='suit'||!f[o]&&!f[o+1]&&!f[o+2])continue
      const i=numbers.get(name)??0
      numbers.set(name,i+1)
      const glove=name==='glove'||name==='gripGlove'
      const key=glove?'glove '+f[o+meshRow-1]:name+(i?'#'+i:'')
      let t=this.things.get(key)
      if(!t){
        const model=cloth?undefined:shipped(glove?'gripGlove':name)
        if(!cloth&&!model){this.unknown.add(name);continue}
        const surface=cloth?new Surface(new Float64Array(3*w*h),clothIndices(w,h)):glove?model!.surface.copy():model!.surface
        t={key,name,kind:glove?'glove':worn.test(name)?'worn':eagle.test(name)?'eagle':'loose',soft:cloth||soft.test(name),surface,shape:model,
          at:new Float64Array(poseSize),lo:[],hi:[],corners:[],turn:0,version:0,moved:0,last:0,seen:-1,root:false,checked:-1,held:false,settled:-1,touching:new Map()}
        this.things.set(key,t)
      }
      all.push(t)
      const recent=t.seen===this.frame-1
      t.seen=this.frame
      t.last=t.moved;t.moved=0
      let still=recent
      for(let j=0;still&&j<poseSize;j++)still=t.at[j]===f[o+j]
      if(!recent)t.prior=t.held=undefined as never
      if(cloth||glove){
        const start=texel*f[o+(cloth?clothRow:meshRow)],size=cloth?3*w*h:3*4*handBones
        for(let j=0;still&&j<size;j++)still=t.data![j]===p.fabrics[start+j]
        if(!still)t.data=p.fabrics.slice(start,start+size)
      }
      if(still){t.before=t.prior;t.prior=t.at;continue}
      t.before=recent?t.prior:undefined;t.prior=recent?t.at:undefined
      t.at=Float64Array.from({length:poseSize},(_,j)=>f[o+j])
      t.turn++
      if(cloth){
        const past=t.points
        t.surface.refit(t.data!);t.points=carry(t.data!,t.at);t.version++
        const box=extent(t.points);t.lo=box.lo;t.hi=box.hi
        if(recent&&past)for(let j=0;j<past.length;j+=3)
          t.moved=Math.max(t.moved,Math.hypot(past[j]-t.points[j],past[j+1]-t.points[j+1],past[j+2]-t.points[j+2]))
      }else{
        const {lo,hi}=glove?bentGlove:t.shape!.box
        t.corners=[]
        for(let c=0;c<8;c++)t.corners.push(c&1?hi[0]:lo[0],c&2?hi[1]:lo[1],c&4?hi[2]:lo[2])
        const box=extent(carry(t.corners,t.at));t.lo=box.lo;t.hi=box.hi
        if(glove){t.version++;t.stale=true}
        t.moved=shift(t)
        if(t.moved>jump&&!glove&&t.kind==='loose'&&!this.body(t,p.bodies,limit))this.swap(t)
      }
    }
    return all
  }
  /** Things of one name can change places in the list of what is drawn. Look for this one's own past. */
  private swap(t:Thing){
    for(const u of this.things.values()){
      if(u===t||u.name!==t.name||!u.prior&&u.seen!==this.frame-1)continue
      const was=u.seen===this.frame?u.prior!:u.at
      const moved=shift({...t,prior:was})
      if(moved<t.moved&&moved<jump){t.moved=moved;t.prior=was;t.before=undefined}
    }
  }
  /** It stands on the soil or on a stone. */
  private grounded(t:Thing){
    const bed=(x:number,z:number)=>lunarSurface().height(x,z)
    if(t.soil?.turn!==t.turn){
      const top=bed((t.lo[0]+t.hi[0])/2,(t.lo[2]+t.hi[2])/2)+Math.hypot(t.hi[0]-t.lo[0],t.hi[2]-t.lo[2])/2+soilTouch
      let yes=false
      if(t.lo[1]<top){
        const points=t.points??carry(t.surface.points,t.at)
        for(let i=0;!yes&&i<points.length;i+=3)yes=points[i+1]<top&&points[i+1]-bed(points[i],points[i+2])<soilTouch
      }
      t.soil={turn:t.turn,yes}
    }
    return t.soil!.yes
  }
  /** Do these two touch? They keep the answer while they stand the same to one another. */
  private touch(t:Thing,u:Thing,most:number){
    if(!near(t,u,most))return false
    if(t.key>u.key)[t,u]=[u,t]
    let old=t.touching.get(u)
    if(!old)t.touching.set(u,old={rel:new Float64Array(12),a:-1,b:-1,turn:-1,hit:false,most,where:{i:-1,j:-1}})
    const turn=t.turn+u.turn
    if(old.a!==t.version||old.b!==u.version||old.turn!==turn||old.most!==most){
      const rel=relative(t.at,u.at)
      if(old.a!==t.version||old.b!==u.version||old.most!==most||!alike(rel,old.rel)){old.hit=this.meets(t,u,most,old.where);old.rel=rel}
      old.a=t.version;old.b=u.version;old.turn=turn;old.most=most
    }
    return old.hit
  }
  private meets(t:Thing,u:Thing,most:number,where?:Where){
    for(const g of [t,u])if(g.stale){
      // Bend the fingers only if something is near them.
      const points=g.points??=new Float64Array(g.shape!.surface.points.length)
      bend(g.shape!.surface.points,g.shape!.skin!,g.data!,points)
      g.surface.refit(points);g.stale=false
    }
    return t.surface.meets(t.at,u.surface,u.at,most,where)
  }
  /** The thing nearest to this one, and the gaps to it and to a glove, m. */
  private nearest(t:Thing,all:Thing[]){
    let nearest='',gap=Infinity,glove=Infinity
    for(const {u,d:least} of all.filter(u=>u!==t).map(u=>({u,d:boxGap(t,u)})).sort((a,b)=>a.d-b.d)){
      const best=u.kind==='glove'?glove:gap
      if(least>gaps.at(-1)!)break
      const d=least<best?gaps.find(d=>d>=best||d>=least&&this.meets(t,u,d)):undefined
      if(d===undefined||d>=best)continue
      if(u.kind==='glove')glove=d
      if(d<gap){gap=d;nearest=u.key}
    }
    return {gap,nearest,glove}
  }
}
/** Room for the glove in any pose about its wrist, m. */
const bentGlove={lo:[-.15,-.26,-.1],hi:[.15,.12,.2]}
/** The covers of the suits: a list of corners with no rows, and the pockets sewn to them. */
const clothName=(name:string,h:number,seen:Map<string,number>)=>
  name?name+'Cloth':h===1||h===9?'suit':seen.has('bulkBag')?'sampleBag':'bulkBag'
const carry=(p:ArrayLike<number>,m:ArrayLike<number>)=>{
  const out=new Float64Array(p.length)
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2]
    out[i]=m[0]*x+m[4]*y+m[8]*z+m[12];out[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];out[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
  }
  return out
}
/** The middle of its box, for its centre of mass. */
const heart=({corners}:Thing,m:ArrayLike<number>)=>carry([0,1,2].map(k=>(corners[k]+corners[21+k])/2),m)
const same=(a:ArrayLike<number>,b:ArrayLike<number>)=>{for(let i=0;i<poseSize;i++)if(Math.abs(a[i]-b[i])>1e-4)return false;return true}
const alike=(a:Float64Array,b:Float64Array)=>{for(let i=0;i<12;i++)if(Math.abs(a[i]-b[i])>2e-4)return false;return true}
const near=(t:Thing,u:Thing,most:number)=>{
  for(let k=0;k<3;k++)if(t.lo[k]-u.hi[k]>most||u.lo[k]-t.hi[k]>most)return false
  return true
}
const boxGap=(t:Thing,u:Thing)=>Math.hypot(...[0,1,2].map(k=>Math.max(0,t.lo[k]-u.hi[k],u.lo[k]-t.hi[k])))
const within=(t:Thing,u:Thing)=>t.lo.every((x,k)=>(x+t.hi[k])/2>=u.lo[k]&&(x+t.hi[k])/2<=u.hi[k])
/** How the second stands to the first: the turn, and the way from one to the other. */
function relative(a:ArrayLike<number>,b:ArrayLike<number>){
  const out=new Float64Array(12),x=b[12]-a[12],y=b[13]-a[13],z=b[14]-a[14]
  for(let i=0;i<3;i++){
    const o=4*i,s=Math.hypot(a[o],a[o+1],a[o+2])||1
    for(let j=0;j<3;j++)out[3*i+j]=(a[o]*b[4*j]+a[o+1]*b[4*j+1]+a[o+2]*b[4*j+2])/s
    out[9+i]=(a[o]*x+a[o+1]*y+a[o+2]*z)/s
  }
  return out
}
/** The furthest any corner went, m: over the ground, or against another thing that went from `was` to `now`. */
/** How much longer or shorter this piece of a line got, m: what runs through the last ring before its end. */
const paid=(t:Thing)=>t.prior?Math.abs(Math.hypot(t.at[4],t.at[5],t.at[6])-Math.hypot(t.prior[4],t.prior[5],t.prior[6])):0
/** Whether a straight line, in its own frame, goes through its box, or as near as things on it touch it. */
function crosses(t:Thing,from:Vector3,way:Vector3){
  const box=t.shape?.box
  if(!box)return false
  let near=-Infinity,far=Infinity
  for(let i=0;i<3;i++){
    const lo=box.lo[i]-partTouch-from.getComponent(i),hi=box.hi[i]+partTouch-from.getComponent(i),d=way.getComponent(i)
    if(Math.abs(d)<1e-9){if(lo>0||hi<0)return false;continue}
    near=Math.max(near,Math.min(lo/d,hi/d));far=Math.min(far,Math.max(lo/d,hi/d))
  }
  return near<=far
}
function shift(t:Thing,now?:ArrayLike<number>,was?:ArrayLike<number>){
  if(!t.prior)return 0
  if(!t.corners.length)return t.moved
  const a=carry(t.corners,t.at),b=carry(t.corners,t.prior)
  let most=0
  for(let i=0;i<a.length;i+=3){
    let x=b[i],y=b[i+1],z=b[i+2]
    if(now&&was){
      // Into the frame of the other one as it was, and out again as it is now.
      const dx=x-was[12],dy=y-was[13],dz=z-was[14]
      const along=(o:number)=>(was[o]*dx+was[o+1]*dy+was[o+2]*dz)/(was[o]**2+was[o+1]**2+was[o+2]**2)
      const u=along(0),v=along(4),w=along(8)
      x=now[0]*u+now[4]*v+now[8]*w+now[12];y=now[1]*u+now[5]*v+now[9]*w+now[13];z=now[2]*u+now[6]*v+now[10]*w+now[14]
    }
    most=Math.max(most,Math.hypot(a[i]-x,a[i+1]-y,a[i+2]-z))
  }
  return most
}

// The game's own physics steps, 60 a second, and a picture ten times a second. It leaves out what
// takes time and moves nothing but itself: the film of the suits and the bags, and the scenery.
const pictures=10 // a second
const still=()=>{}
class Buffers extends Map<string,Mesh>{override get(){return {} as Mesh}}
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
type Body={translation():{x:number,y:number,z:number},rotation():{x:number,y:number,z:number,w:number}}
type Physics={
  items:Map<string,{live:boolean}>,pose(key:string):Matrix4|undefined
  drawnPose:WeakMap<object,Matrix4>,chains?:Map<string,{bodies:Body[]}>
}
function* bodies(physics?:Physics){
  for(const [key,item] of physics?.items??[])if(item.live){
    // It is drawn between two steps, or after the last one once the hands have moved.
    yield {key,at:physics!.pose(key)!.elements}
    const drawn=physics!.drawnPose.get(item)
    if(drawn)yield {key:key+', between steps',at:drawn.elements}
  }
  for(const [key,{bodies}] of physics?.chains??[])for(const [i,b] of bodies.entries()){
    const p=b.translation(),q=b.rotation()
    yield {key:'part of '+key+' '+i,at:new Matrix4().makeRotationFromQuaternion(new Quaternion(q.x,q.y,q.z,q.w)).setPosition(p.x,p.y,p.z).elements}
  }
}
// Nor is the dust his boots raise followed, grain by grain.
const step=Mission.prototype.step
Mission.prototype.step=function(...given){
  step.apply(this,given)
  const {soil}=this.s.astronaut
  if(soil)soil.active.length=0
}
export async function play(start:FieldStart|'eva',until:number,look?:(w:Watch,p:Picture)=>void){
  PressureCover.prototype.update=still as never
  PocketBinding.prototype.update=still as never
  World.prototype.terrain=still as never
  for(const bag of [Pouch,SampleBag])Object.assign(bag.prototype,{relax:still,integrate:still})
  const mission=start==='eva'?Mission.start('eva','easy'):Mission.field(start,'easy')
  mission.setAutoPlay(true)
  const world=new World(device),frame=new Frame(new Buffers()),watch=new Watch()
  world.shake=false
  loadFlagVideo(Uint8Array.from(gunzipSync(readFileSync('public/assets/models/nylon.gv'))).buffer)
  const loose=world.loose,men=watch.men=new BodyWatch()
  await loose.prepare()
  mission.onSurfaceStep=s=>world.advanceSurface(s,frame)
  for(let n=1;;n++){
    const s=mission.s,a=s.astronaut,wall=n/pictures
    mission.advance(1/pictures,neutral())
    if(s.phase!=='eva'||a.done>=until)break
    frame.reset();frame.clock=wall
    world.draw(frame,s,1.6,wall,mission.speedFactor)
    const picture:Picture={wall,names:frame.names,count:frame.count,instances:frame.instances,fabrics:frame.fabrics,
      label:a.ladder<1?'ladder '+a.ladder.toFixed(2):a.work&&!a.staging?'job '+a.work+' at '+a.workAt.toFixed(1):'walk after '+a.done,
      bodies:[...bodies(loose.world as unknown as Physics|undefined)]}
    watch.see(picture)
    watch.state=s
    men.see(picture.label+', '+s.time.toFixed(1)+' s',1/pictures)
    look?.(watch,picture)
  }
  return watch
}
/** A list that can only shrink: a little more than these is a new fault, and one that is gone must go from it. */
const margin={share:.15,time:.25,path:.05} // of the size, s, m
const cm=(x:number)=>x===Infinity?'more than '+gaps.at(-1)!*100+' cm':'under '+Math.round(x*100)+' cm'
export const describe=(e:Fault)=>`${e.label}: ${e.key} ${e.kind==='moves'?'moves by itself':'hangs in mid-air'} for ${(e.to-e.from).toFixed(1)} s, `+
  `${e.path.toFixed(2)} m; nearest ${e.nearest||'thing'} ${cm(e.gap)}, glove ${cm(e.glove)}`
export function noFloating(start:FieldStart|'eva',until:number,part:number,atEnd?:(w:Watch)=>void,bodies:readonly Known[]=[]){
  test('nothing moves or hangs by itself on the walk from '+start+' to job '+until,async()=>{
    const watch=await play(start,until),mine=known.filter(k=>k.part===part),met=new Set<typeof known[number]>()
    assert.deepEqual([...watch.unknown],[],'every drawn thing has a mesh')
    const fresh=watch.end().filter(e=>{
      const k=mine.find(k=>k.kind===e.kind&&k.what.test(e.key)&&k.where.test(e.label)&&
        e.to-e.from<=k.seconds*(1+margin.share)+margin.time&&e.path<=k.metres*(1+margin.share)+margin.path)
      if(k)met.add(k)
      return !k
    })
    assert.deepEqual(fresh.map(describe),[],'new or worse than the list in floatingParts.ts')
    assert.deepEqual(mine.filter(k=>!met.has(k)).map(k=>k.why),[],'mended: take these off the list in floatingParts.ts')
    const {fresh:inside,mended}=watch.men!.end(bodies)
    assert.deepEqual(inside,[],'a limb inside a body')
    assert.deepEqual(mended,[],'mended: take these off the list')
    atEnd?.(watch)
  })
}
