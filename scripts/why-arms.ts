// Sorts the shake of elbows, wrists and hands in a recording by cause.
// node --import tsx scripts/why-arms.ts FILE [min age] [max age]
import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {Quaternion,Vector3} from 'three'
import {shake,type Track} from '../tests/shake.ts'
const [file,lo='0',hi='99999']=process.argv.slice(2)
type Line={w:number,a:number,r:number,l:string,men:({p:number[],c:number[],aim:(number[]|0)[]}|undefined|null)[]}
const lines:Line[]=[]
for await(const l of createInterface({input:createReadStream(file)})){
  if(!l.endsWith('}'))break
  // Not the stretch that the clock hurries through (rate above 1).
  const s=JSON.parse(l);if(s.a>=Number(lo)&&s.a<=Number(hi)&&s.r<=1.01)lines.push(s)
}
const seen=.0015
const tally=new Map<string,{seconds:number,sum:number,peak:number,at:number,n:number}>()
const inverse=new Quaternion(),chest=new Vector3()
for(const man of [0,1])for(const arm of [0,1]){
  const point=(l:Line,j:number)=>new Vector3().fromArray(l.men[man]!.p,j*3)
  const local=(l:Line,v:Vector3)=>v.sub(chest.fromArray(l.men[man]!.p,3)).applyQuaternion(inverse.fromArray(l.men[man]!.c).invert())
  let first=0
  while(first<lines.length){
    if(!lines[first].men[man]){first++;continue}
    let end=first
    const held=!!lines[first].men[man]!.aim[arm]
    while(end<lines.length&&lines[end].men[man]&&!!lines[end].men[man]!.aim[arm]===held)end++
    const run=lines.slice(first,end),wall=run.map(l=>l.w)
    const track=(p:(l:Line)=>Vector3):Track=>({wall,p:run.map(p)})
    if(run.length>12){
      const b=4+6*arm
      const elbow=shake(track(l=>local(l,point(l,b)))),wrist=shake(track(l=>local(l,point(l,b+1)))),hand=shake(track(l=>local(l,point(l,b+2))))
      const trunk=shake(track(l=>point(l,1))),world=shake(track(l=>point(l,b+2)))
      const aim=held?shake(track(l=>local(l,new Vector3(...l.men[man]!.aim[arm] as number[])))):undefined
      const asked=held?shake(track(l=>new Vector3(...l.men[man]!.aim[arm] as number[]))):undefined
      for(let i=1;i<run.length;i++){
        const size=Math.max(elbow[i].shake,wrist[i].shake,hand[i].shake)
        if(size<seen)continue
        const flip=Math.max(elbow[i].change,0)/60>.02
        let cause:string
        if(aim&&aim[i].shake>.5*size)cause=asked![i].shake>.5*aim[i].shake?'target moves in jolts':'trunk jolts under a steady hand'
        else if(held&&hand[i].shake>.6*size)cause='hand leaves its target'
        else if(!held&&hand[i].shake>.6*size)cause=trunk[i].shake>.5*size?'free arm, trunk jolts':'free arm jolts'
        else cause=(held?'':'free ')+'arm redundancy: '+(flip?'elbow flips':'elbow and wrist jitter')
        const t=tally.get(cause)??{seconds:0,sum:0,peak:0,at:0,n:0},dt=wall[i]-wall[i-1]
        t.seconds+=dt;t.sum+=size*dt;t.n++;if(size>t.peak){t.peak=size;t.at=run[i].a}
        tally.set(cause,t)
      }
    }
    first=end
  }
}
console.log('cause\tarm-seconds\tmm·s\tmean mm\tpeak mm\tat')
for(const [k,t] of [...tally].sort((a,b)=>b[1].sum-a[1].sum))console.log([k,t.seconds.toFixed(1),(t.sum*1000).toFixed(0),(t.sum/t.seconds*1000).toFixed(1),(t.peak*1000).toFixed(0),t.at.toFixed(2)].join('\t'))
