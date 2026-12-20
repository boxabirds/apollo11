import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compass} from '../src/flight/terrain.ts'
import {DEG} from '../src/flight/math.ts'
import {stationSite} from '../src/flight/mesa.ts'
import {job} from '../src/flight/jobs.ts'
import {tvStage,tvEnd} from '../src/flight/tvDeploy.ts'
import {reflectorSite} from '../src/flight/science.ts'
import {tvPicture,tvUpright,tvSite,tvField,tvInverted,tvFrame,nextView,closeupPlace,closeupRock,
  tvAvailable,dayField,wideField} from '../src/flight/television.ts'

const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const azimuth=(x:number,z:number)=>{const p=compass(x,z);return (Math.atan2(-p.west,p.north)/DEG+360)%360}

test('E07: the camera on the equipment bay sends its first picture upside down',()=>{
  // SP-4029: clear picture 109:22:00. ALSJ 109:22:11 "upside-down on our
  // monitor"; the picture is turned upright after 109:22:34.
  assert.equal(tvPicture,met(109,22,0))
  assert.equal(tvInverted(tvPicture-1),false)
  assert.equal(tvInverted(tvPicture+11),true)
  assert.equal(tvInverted(tvUpright+.1),false)
  // Wide-angle lens for the ladder, the 35° lunar day lens from 109:51.
  assert.equal(tvField(met(109,24,15)),wideField)
  assert.equal(tvField(met(109,52,0)),dayField)
  assert.equal(wideField,80)
  assert.equal(dayField,35)
  // In the bay until the commander takes it out (tvDeploy.ts), on the tripod after.
  assert.equal(tvStage({done:job.contingency,work:job.station,workAt:4,staging:false,tvAt:0}).camera,'bay')
  assert.equal(tvStage({done:job.flag,work:0,workAt:0,staging:false,tvAt:0}).camera,'tripod')
  assert.equal(tvField(tvEnd),dayField)
})

test('E24: the tripod stands 14.3 m from the flag, north-west of Eagle',()=>{
  // ALSJ photogrammetry 4.4.1: flag 10.7 m from Eagle's centre and 7.8 m
  // from the +Y (north) footpad, 4.256 m out. The flag is 14.3 m from
  // the tripod; the 2012 site map puts it NW, about 18 m from the bay.
  const pad=4.256,z=(10.7**2-7.8**2+pad**2)/(2*pad),flag={x:Math.sqrt(10.7**2-z*z),z}
  const d=Math.hypot(tvSite.x-flag.x,tvSite.z-flag.z)
  assert(Math.abs(d-14.3)<.4,'flag to tripod '+d)
  const a=azimuth(tvSite.x,tvSite.z)
  assert(a>300&&a<335,'azimuth '+a)
  const bay=stationSite()
  const fromBay=Math.hypot(tvSite.x-bay.x,tvSite.z-bay.z)
  assert(fromBay>17&&fromBay<23,'from the bay '+fromBay)
})

test('the television view is offered only once there is a picture',()=>{
  const s={phase:'eva',time:tvPicture-5} as Parameters<typeof tvAvailable>[0]
  assert.equal(tvAvailable(s),false)
  s.time=tvPicture+1
  assert.equal(tvAvailable(s),true)
  // Tracking, overhead, helmet, then television, and back.
  assert.deepEqual([0,1,2,3].map(m=>nextView(m,true)),[1,2,3,0])
  assert.deepEqual([0,1,2,3].map(m=>nextView(m,false)),[1,2,0,0])
})

test('the picture changes ten times a second, like the slow-scan camera',()=>{
  // Westinghouse lunar camera: 320 lines at 10 frames per second.
  const frames=new Set<number>()
  for(let t=0;t<1;t+=1/120)frames.add(tvFrame(t))
  assert.equal(frames.size,10)
})

test('E72: the close-up camera stands by the reflector, then under the bay',()=>{
  // ALSJ 110:59:28: left upright on a boulder about 2 m NE of the LRRR
  // (3 m in the note at 111:10:49). 111:22:34: "underneath the MESA".
  assert.equal(closeupPlace(met(110,50,0)),'stowed')
  assert.equal(closeupPlace(met(111,5,0)),'rock')
  assert.equal(closeupPlace(met(111,23,0)),'bay')
  const r=closeupRock(),d=Math.hypot(r.x-reflectorSite.x,r.z-reflectorSite.z)
  assert(d>1.9&&d<3.1,'from the reflector '+d)
  const a=azimuth(r.x-reflectorSite.x,r.z-reflectorSite.z)
  assert(Math.abs(a-45)<10,'bearing '+a)
})
