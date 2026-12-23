// Finds the input behind each jolt of the trunk and each shake of an arm.
// node --import tsx scripts/why-motion.ts [hz] [from s] [to s]
// For the trunk: the previous frame's stance is solved again with one input
// at a time taken from the new frame. The input that moves it most is named.
import {Matrix4,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {solveTrunk,type Pose} from '../src/world/body.ts'
import {watch,type Man} from '../tests/jointTrace.ts'

const [hz='60',from='0',to='99999']=process.argv.slice(2)
const copy=(v:any,depth=0):any=>{
  if(v===null||typeof v!=='object')return v
  if(v instanceof Vector3||v instanceof Matrix4)return v.clone()
  if(depth>5)return v
  if(Array.isArray(v))return v.map(x=>copy(x,depth+1))
  if(Object.getPrototypeOf(v)!==Object.prototype)return v
  return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x,depth+1)]))
}
const skip=new Set(['panels','rightPanels','facesLeft','facesRight','obstaclesLeft','obstaclesRight','utilityCloth','utilityFrame','guards','partnerChest','camera','nearCameras','lift','contacts','takeLeft','takeRight','pocketFrame'])
const snap=(p:Pose)=>Object.fromEntries(Object.entries(p).filter(([k])=>!skip.has(k)).map(([k,v])=>[k,copy(v)])) as unknown as Pose
type Then={pose:Pose,base:Matrix4,age:number,move:number,pelvis:Vector3,helmet:Vector3}
const place=(t:Then,pose=t.pose,base=t.base,age=t.age,move=t.move)=>{
  const {pelvis,helmet}=solveTrunk(base,{...pose,move},age)
  return [new Vector3().setFromMatrixPosition(pelvis),new Vector3().setFromMatrixPosition(helmet)]
}
let start:State|undefined
if(Number(from)){
  const m=Mission.start('eva','easy');m.setAutoPlay(true)
  while(m.s.phase==='eva'&&m.s.age<Number(from))m.advance(1/60,neutral())
  start=m.s
}
const least=.008 // m a frame of sudden change
const last:(Then|undefined)[]=[],speed:(Vector3[]|undefined)[]=[]
const tally=new Map<string,{n:number,sum:number,peak:number,at:number}>()
for await(const s of watch({frame:1/Number(hz),from:start,until:s=>s.age>=Number(to)})){
  s.men.forEach((m:Man|undefined,i)=>{
    const o=last[i]
    if(!m){last[i]=speed[i]=undefined;return}
    const now:Then={pose:snap(m.pose),base:m.base.clone(),age:s.age,move:(s.world.crew[i] as any).motion,pelvis:m.points[0],helmet:m.points[2]}
    last[i]=now
    if(!o){speed[i]=undefined;return}
    const v=[now.pelvis.clone().sub(o.pelvis),now.helmet.clone().sub(o.helmet)],w=speed[i]
    speed[i]=v
    if(!w)return
    const d=Math.max(v[0].distanceTo(w[0]),v[1].distanceTo(w[1]))
    // Only the first of the pair: the frame that leaves the smooth path.
    if(d<least||Math.max(v[0].length(),v[1].length())<Math.max(w[0].length(),w[1].length()))return
    const was=place(o),moved=(pose:Pose,base=o.base,age=o.age,move=o.move)=>{const p=place(o,pose,base,age,move);return Math.max(p[0].distanceTo(was[0]),p[1].distanceTo(was[1]))}
    const why:[string,number][]=[['frame',moved(o.pose,now.base)],['clock',moved(o.pose,o.base,now.age)],['speed',moved(o.pose,o.base,o.age,now.move)]]
    for(const k of new Set([...Object.keys(o.pose),...Object.keys(now.pose)]) as Set<keyof Pose>)if(k!=='move'){
      const mixed={...o.pose,[k]:now.pose[k]}
      try{why.push([k,moved(mixed)])}catch{}
    }
    why.sort((a,b)=>b[1]-a[1])
    const top=why.slice(0,4).filter(x=>x[1]>.002).map(([k,x])=>k+' '+(x*1000).toFixed(0)).join(', ')
    console.log(s.age.toFixed(3),s.label,s.state.astronaut.workAt.toFixed(2),i?'pilot':'commander',(d*1000).toFixed(0)+' mm','<-',top)
    const key=why[0][0],t=tally.get(key)??{n:0,sum:0,peak:0,at:0}
    t.n++;t.sum+=d;if(d>t.peak){t.peak=d;t.at=s.age}
    tally.set(key,t)
  })
}
for(const [k,t] of [...tally].sort((a,b)=>b[1].sum-a[1].sum))console.log('TOTAL',k,t.n,'times, sum',(t.sum*1000).toFixed(0),'mm, peak',(t.peak*1000).toFixed(0),'at',t.at.toFixed(2))
