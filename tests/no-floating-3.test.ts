import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {DEG} from '../src/flight/math.ts'
import {lunarSurface} from '../src/flight/rocks.ts'
import {leveled} from '../src/flight/science.ts'
import {SITE,fromCompass} from '../src/flight/terrain.ts'
import {noFloating} from './floating.ts'

const onItsFeet=.03 // m, from the lowest point of the pallet to the soil under it
const aimed=2 // degrees from the mean place of the Earth: `leveled` allows him the rest
noFloating('science',7,3,watch=>{
  const thing=(key:string)=>{const t=watch.all.find(t=>t.key===key);assert(t,key+' is not there');return t}
  const pallet=thing('reflector'),at=new Matrix4().fromArray(pallet.at)
  let gap=Infinity
  const {points}=pallet.surface
  for(let i=0;i<points.length;i+=3){
    const p=new Vector3(points[i],points[i+1],points[i+2]).applyMatrix4(at)
    gap=Math.min(gap,p.y-lunarSurface().height(p.x,p.z))
  }
  assert(Math.abs(gap)<onItsFeet,`the reflector ends ${(gap*100).toFixed(1)} cm from the soil`)
  const a=watch.state!.astronaut
  assert(a.laser&&leveled(a),'it is set and aimed')
  // The Earth stands about over the middle of the near side.
  const lat=SITE.lat*DEG,lon=SITE.lon*DEG
  const flat=fromCompass(Math.sin(lon),-Math.sin(lat)*Math.cos(lon))
  const earth=new Vector3(flat.x,Math.cos(lat)*Math.cos(lon),flat.z).normalize()
  const face=new Vector3(0,1,0).transformDirection(new Matrix4().fromArray(thing('laserPanel').at))
  const off=face.angleTo(earth)/DEG,allowed=aimed+(Math.abs(a.reflectorYaw)+Math.abs(a.laserSlope))/DEG
  assert(off<allowed,`the array looks ${off.toFixed(1)} degrees past the Earth, ${allowed.toFixed(1)} allowed`)
})
