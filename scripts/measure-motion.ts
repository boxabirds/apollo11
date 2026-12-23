// Reads a recording by scripts/record-motion.ts and measures what a man in a
// pressure suit cannot do. node --import tsx scripts/measure-motion.ts FILE [detail]
import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {Quaternion,Vector3} from 'three'
import {joints} from '../tests/jointTrace.ts'
import {shake,type Track} from '../tests/shake.ts'

const [file,detail]=process.argv.slice(2)
type Line={w:number,t:number,a:number,r:number,l:string,k:number,men:({p:number[],g:number[],c:number[],aim:(number[]|0)[]}|undefined|null)[]}
const lines:Line[]=[]
for await(const l of createInterface({input:createReadStream(file)}))if(l)lines.push(JSON.parse(l))
const armJoint=(j:string)=>/^(elbow|wrist|hand)/.test(j)
type Row={label:string,man:string,joint:string,seconds:number,sum:number,peak:number,reversals:number,jumps:number,at:number}
const rows=new Map<string,Row>(),total=new Map<string,number>()
const names=['commander','pilot'],events:string[]=[]
for(const man of [0,1])for(const [j,joint] of joints.entries()){
  // An arm is judged from the chest it hangs on, and the rest in the world.
  let track:Track={wall:[],p:[]},first=0
  const flush=()=>{
    if(track.p.length>12){
      const m=shake(track)
      for(let i=0;i<m.length;i++){
        const line=lines[first+i],{shake:size,reversal,jump}=m[i],dt=line.w-(lines[first+i-1]?.w??line.w-1/60)
        const band=line.r>1.01?' at speed':''
        const label=line.l+band,key=label+'|'+names[man]+'|'+joint
        if(!j&&!man)total.set(label,(total.get(label)??0)+dt)
        let r=rows.get(key)
        if(!r)rows.set(key,r={label,man:names[man],joint,seconds:0,sum:0,peak:0,reversals:0,jumps:0,at:0})
        if(size>.0015){r.seconds+=dt;r.sum+=size*dt}
        if(size>r.peak){r.peak=size;r.at=line.a}
        r.reversals+=Number(reversal);r.jumps+=Number(jump)
        if(detail===joint&&size>.004)events.push([line.w.toFixed(2),line.a.toFixed(2),line.l,line.k.toFixed(2),names[man],line.r.toFixed(2),(size*1000).toFixed(1)].join(' '))
      }
    }
    track={wall:[],p:[]}
  }
  const chest=new Vector3(),q=new Quaternion()
  lines.forEach((l,i)=>{
    const m=l.men[man]
    if(!m)return flush()
    if(!track.p.length)first=i
    const v=new Vector3().fromArray(m.p,j*3)
    if(armJoint(joint)){chest.fromArray(m.p,3);q.fromArray(m.c).invert();v.sub(chest).applyQuaternion(q)}
    track.p.push(v);track.wall.push(l.w)
  })
  flush()
}
const all=[...rows.values()]
const wall=lines.at(-1)!.w
console.log('screen time',wall.toFixed(0),'s, frames',lines.length)
const show=(title:string,group:(r:Row)=>string,limit=40)=>{
  const g=new Map<string,Row>()
  for(const r of all){
    const k=group(r),t=g.get(k)
    if(!t)g.set(k,{...r});else{t.seconds+=r.seconds;t.sum+=r.sum;t.reversals+=r.reversals;t.jumps+=r.jumps;if(r.peak>t.peak){t.peak=r.peak;t.at=r.at}}
  }
  console.log('\n'+title+'\n'+['what','shaking s','size·time mm·s','mean mm','peak mm','at age','reversals','jumps'].join('\t'))
  for(const [k,r] of [...g].sort((a,b)=>b[1].sum-a[1].sum).slice(0,limit))
    console.log([k,r.seconds.toFixed(1),(r.sum*1000).toFixed(1),(r.sum/Math.max(1e-9,r.seconds)*1000).toFixed(1),(r.peak*1000).toFixed(0),r.at.toFixed(2),r.reversals,r.jumps].join('\t'))
}
show('by joint, at the clock\'s own speed',r=>r.label.endsWith(' at speed')?'(fast stretches)':r.joint)
show('by joint, in the fast stretches',r=>r.label.endsWith(' at speed')?r.joint:'(the rest)')
show('by joint',r=>r.joint.replace(/[RL]$/,''))
show('by job',r=>r.label+' ('+(total.get(r.label)??0).toFixed(0)+' s)')
show('job, man, joint',r=>[r.label,r.man,r.joint].join(' '),45)
if(detail)console.log(events.join('\n'))
