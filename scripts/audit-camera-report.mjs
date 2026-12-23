// Rank the faults in recordings of scripts/audit-camera.mjs.
import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {Matrix4,Quaternion,Vector3} from 'three'
import {MotionMeter} from '../tests/cameraMotion.ts'
const matrix=e=>e?new Matrix4().fromArray(e):undefined
export async function* load(file){
  for await(const line of createInterface({input:createReadStream(file)})){
    const [wall,time,phase,label,rate,inside,map,eye,turn,tangent,distance,c,e,people,asked,near]=JSON.parse(line)
    yield {wall,time,phase,label,rate,inside:!!inside,map:!!map,eye:new Vector3(...eye),turn:new Quaternion(...turn),tangent,distance,columbia:matrix(c),eagle:matrix(e),people:people.map(p=>new Vector3(...p)),asked:asked||undefined,near:near?{name:near[0],distance:near[1]}:undefined}
  }
}
const get=t=>(t<0?'-':'')+[Math.abs(t)/3600,Math.abs(t)/60%60,Math.abs(t)%60].map((x,i)=>String(Math.floor(x)).padStart(i?2:3,'0')).join(':')
const top=Number(process.env.TOP??25)
if(process.argv[1].endsWith('audit-camera-report.mjs'))for(const file of process.argv.slice(2)){
  const meter=new MotionMeter(),rows=[]
  for await(const q of load(file)){const m=meter.add(q);if(m)rows.push(m)}
  const where=m=>[m.wall.toFixed(2).padStart(8),get(m.shot.time),m.shot.phase,m.shot.label,'×'+m.shot.rate.toPrecision(3),m.shot.inside?'inside':'',m.shot.map?'map':''].join(' ')
  const peaks=(key,gap=1.2)=>{
    const out=[]
    for(const m of [...rows].sort((a,b)=>key(b)-key(a))){
      if(out.every(o=>Math.abs(o.wall-m.wall)>gap))out.push(m)
      if(out.length>=top)break
    }
    return out
  }
  console.log('==',file,'frames',rows.length)
  const pct=(key,p)=>{const v=rows.map(key).sort((a,b)=>a-b);return v[Math.floor(p*(v.length-1))].toPrecision(3)}
  for(const [name,key] of [['push',m=>m.push],['twist',m=>m.twist],['jerk',m=>m.jerk],['speed',m=>m.speed]]){
    console.log('--',name,'median',pct(key,.5),'99%',pct(key,.99),'99.9%',pct(key,.999))
    if(name!=='speed'&&name!=='jerk')for(const m of peaks(key))console.log(key(m).toFixed(2).padStart(9),where(m))
  }
  // A short standstill between two moves.
  const stops=[]
  for(let i=1;i<rows.length;i++){
    if(!(rows[i].speed<.03&&rows[i-1].speed>=.03))continue
    let j=i;while(j<rows.length&&rows[j].speed<.03)j++
    const held=(j-i)/60
    if(j>=rows.length||held>1)continue
    const peak=(a,b)=>rows.slice(Math.max(0,a),b).reduce((x,m)=>Math.max(x,m.speed),0)
    const a=peak(i-60,i),b=peak(j,j+60)
    if(Math.min(a,b)>.15)stops.push([Math.min(a,b),held,rows[i]])
  }
  console.log('-- dead stops under 1 s',stops.length)
  for(const [v,held,m] of stops.sort((a,b)=>b[0]-a[0]).slice(0,top))console.log(v.toFixed(2).padStart(9),held.toFixed(2)+' s',where(m))
  // A change of direction that does not slow down.
  const corners=[]
  const w=6
  for(let i=w;i+w<rows.length;i++)for(const key of ['travel','turn']){
    const a=rows[i-w][key],b=rows[i+w][key],v=Math.min(a.length(),b.length())
    if(v<.12)continue
    corners.push({wall:rows[i].wall,m:rows[i],key,angle:a.angleTo(b)*180/Math.PI,score:a.angleTo(b)*v,v})
  }
  corners.sort((a,b)=>b.score-a.score)
  const kept=[];for(const c of corners){if(kept.every(o=>Math.abs(o.wall-c.wall)>1.2))kept.push(c);if(kept.length>=top)break}
  console.log('-- corners within 0.2 s')
  for(const c of kept)console.log((c.angle.toFixed(0)+'° at '+c.v.toFixed(2)).padStart(14),c.key,where(c.m))
}
