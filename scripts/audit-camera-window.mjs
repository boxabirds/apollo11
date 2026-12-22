// Print the motion around one moment: FILE FROM TO [every]
import {load} from './audit-camera-report.mjs'
import {MotionMeter} from '../tests/cameraMotion.ts'
const [file,from,to,every=3]=process.argv.slice(2),meter=new MotionMeter()
let i=0
for await(const q of load(file)){
  if(q.wall<from-.5)continue
  if(q.wall>to)break
  const m=meter.add(q)
  if(!m||m.wall<from||i++%every)continue
  const n=(x,k=2)=>x.toFixed(k).padStart(7)
  console.log(m.wall.toFixed(2),m.shot.label.padEnd(18),'×'+m.shot.rate.toFixed(1),'travel',n(m.travel.length()),'turn',n(m.turn.length()),'zoom',n(m.zoom),'push',n(m.push),'twist',n(m.twist),'D',n(m.shot.distance),'fov',n(Math.atan(m.shot.tangent)*360/Math.PI,0),'eye',m.shot.eye.toArray().map(x=>n(x)).join(' '),'roll',n(m.roll))
}
