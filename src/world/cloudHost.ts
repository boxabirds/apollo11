import {launchCloud,padTop,trenchMouth,trenchNorth,type SmokeFrame} from './launchCloud.ts'
import {defaults,type Values} from './cloudParams.ts'
import {blackbody as planckColour,skyScale,luminance} from './cloudLight.ts'
import owner from '../data/owner-lighting-v1.json' with {type:'json'}

// The input block of the cloud lab's shader (src/gpu/cloudLook/head.wgsl,
// struct U), filled the way the lab fills it (lab/cloud.ts fill), from
// inputs a host gives: the camera, the Sun and the sky, the fires, the size
// of the image. The shading code is the lab's, unchanged; only this differs
// between the lab and the game. Units are the lab's: radiance in kcd/m²,
// irradiance in klux.
type V3=readonly [number,number,number]|number[]
export const uniformFloats=(36+16)*4         // head.wgsl U: 36 vectors and 16 for the lights
// The look: the lab's defaults with the owner's values over them, both read
// from the shared files (src/world/cloudParams.ts, src/data/owner-lighting-v1.json).
export const ownerLook:Readonly<Values>=Object.freeze({...defaults,...owner.values})
// From lab/cloud.ts, the lab's constants for the fires and the air.
export const mouthOut=22                 // metres beyond each trench end where its fire is centred
export const blazeDepth=8                // metres below the pad surface
export const deflectorTop=-20            // where the lab cuts its column while over the trench (estimate)
export const ambientKelvin=303           // air at the pad on a July morning, about 30 °C (estimate)
const kilo=1e-3
// The lab's sums, kept between frames: each is a loop of hundreds or
// thousands of terms on the main thread every frame (about a millisecond on
// an M2), for inputs that change slowly or not at all.
const colours=new Map<number,[number,number,number,number]>()
const blackbody=(kelvin:number)=>{let c=colours.get(kelvin);if(!c){c=planckColour(kelvin);colours.set(kelvin,c)};return c}
let skyMemo:{sun:number[],blue:number,unit:{zenith:number,mean:number[]}}|undefined
// The sky's scale is linear in the irradiance; its shape follows only the Sun and the sky's blue.
// Exact by default; with a tolerance, kept until the Sun has moved that far (a unit vector).
function sky(sun:V3,horizontal:number,blue:number,tolerance:number){
  if(!(tolerance>0))return skyScale(sun as number[],horizontal,blue)
  const m=skyMemo
  if(!m||m.blue!==blue||Math.hypot(sun[0]-m.sun[0],sun[1]-m.sun[1],sun[2]-m.sun[2])>tolerance)skyMemo={sun:Array.from(sun),blue,unit:skyScale(sun as number[],1,blue)}
  const u=skyMemo!.unit
  return {zenith:u.zenith*horizontal,mean:u.mean.map(x=>x*horizontal)}
}
export const mouths=[[-trenchMouth-mouthOut,padTop-blazeDepth,0],[trenchNorth+mouthOut,padTop-blazeDepth,0]]
export type CloudInputs={
  /** The camera in site axes (+X north, +Y up from the deck, +Z east): place, unit right, up and forward, tan of half the vertical field, aspect. */
  eye:V3,right:V3,up:V3,forward:V3,tanHalf:number,aspect:number
  /** Full image width and height, cloud image width and height. */
  size:V3|number[]
  /** Frame number for the start of each ray (jitter). */
  frame:number
  frames:readonly SmokeFrame[],time:number
  /** Unit vector to the Sun, transmission of the direct beam per linear RGB channel, direct normal and diffuse horizontal irradiance in W/m². */
  sun:V3,beam:V3,normal:number,diffuse:number
  /** The engine column: engine exits, the end of the flame, thrust share (0 when off). */
  top:V3,bottom:V3,thrust:number
  /** Share of the full flow feeding the fires at the trench ends. */
  feed:number
  /** Sun, sky, fire and glow terms drawn, 1 each in play. */
  show:V3|number[]
  /** Look values with the quality multipliers applied (steps, step size, layers). */
  look:Readonly<Values>
  /** How far the Sun may move (unit vector) before the sky's integral is taken again; 0 every frame. */
  skyTolerance?:number
}
/** Radiance of a white Lambertian horizontal surface under this Sun and sky, kcd/m²: the lab's exposure divides by it. */
export const whiteLuminance=(i:Pick<CloudInputs,'sun'|'normal'|'diffuse'>)=>(i.normal*defaults.sunEfficacy*i.sun[1]+i.diffuse*defaults.skyEfficacy)*kilo/Math.PI
/** Fill u as lab/cloud.ts fill does. Returns the number of fire lights. */
export function fillCloud(u:Float32Array,i:CloudInputs){
  const s=i.look,t=i.time
  const cloud=launchCloud(i.frames,t)
  const A=i.frames[cloud.a],B=i.frames[cloud.b],late=cloud.a===cloud.b
  // The column: K lights along its bright core, below the film-cooled band.
  const axis=[0,1,2].map(k=>i.bottom[k]-i.top[k]),length=Math.hypot(...axis)||1
  const reach=Math.min(length,s.flameLength)
  const dir=axis.map(x=>x/length)
  const bottom=[0,1,2].map(k=>i.top[k]+dir[k]*reach)
  const coreLen=Math.max(0,reach-s.sheathLength)
  const thrust=i.thrust
  const coreRad=blackbody(s.coreT).slice(0,3).map(x=>x*s.flameEmissivity*thrust)
  const sheathRad=blackbody(s.sheathT).slice(0,3).map(x=>x*s.flameEmissivity*thrust)
  const list:number[][]=[]
  if(thrust>0&&coreLen>0)for(let k=0;k<s.columnLights;k++){
    const along=s.sheathLength+(k+.5)/s.columnLights*coreLen
    // A column of radius r and length L seen side on: radiance times 2 r L, shared among the lights.
    const power=2*s.flameRadius*coreLen/s.columnLights*s.fireScale
    list.push([...dir.map((x,j)=>i.top[j]+x*along),s.flameRadius,...coreRad.map(x=>x*power),0])
  }
  if(s.trenchLights&&i.feed>0&&s.trenchArea>0){
    const rad=blackbody(s.trenchT).slice(0,3).map(x=>x*s.trenchEmissivity*s.trenchArea*s.fireScale*i.feed)
    const radius=Math.sqrt(s.trenchArea/Math.PI)
    for(const m of mouths)list.push([m[0],m[1],m[2],radius,...rad,0])
  }
  const beamTint=Array.from(i.beam,x=>x/luminance(i.beam))
  const sunE=beamTint.map(x=>x*i.normal*s.sunEfficacy*kilo*s.sunScale)
  const diffuse=i.diffuse*s.skyEfficacy*kilo*s.skyScale
  const skyS=sky(i.sun,diffuse,s.skyBlue,i.skyTolerance??0)
  const groundRad=s.groundAlbedo*(luminance(sunE)*i.sun[1]+diffuse)/Math.PI
  const at=(k:number,...x:number[])=>u.set(x,k*4)
  at(0,...i.eye,i.tanHalf)
  at(1,...i.right,i.aspect)
  at(2,...i.up,i.frame)
  // Split: the fast renderer alone.
  at(3,...i.forward,-1)
  at(4,...i.size)
  at(5,...cloud.lo,cloud.mix)
  at(6,...cloud.size,t)
  at(7,...(late?cloud.lo:A.lo),cloud.since)
  at(8,...(late?cloud.size:A.size),late?0:A.speed)
  at(9,...(late?cloud.lo:B.lo),cloud.until)
  at(10,...(late?cloud.size:B.size),late?0:B.speed)
  at(11,...i.sun,s.advect)
  at(12,...sunE,s.skyBlue)
  // The majorant bounds extinction everywhere, the fine noise's gain included.
  at(13,skyS.zenith,i.sun[1],s.groundAlbedo,Math.max(s.steamExt,s.sootExt)*(1+s.fineStrength)*1.0001)
  at(14,...skyS.mean,0)
  at(15,groundRad,groundRad,groundRad,diffuse)
  at(16,s.steamAlbedo,s.sootAlbedo,s.steamExt,s.sootExt)
  at(17,s.shareFloor,s.densityPower,s.steamGain,s.sootHeat)
  at(18,s.gForward,s.gBack,s.phaseBlend,s.octaves)
  at(19,s.msA,s.msB,s.msC,s.powder)
  at(20,s.gasT,s.heatPower,s.emission,ambientKelvin)
  at(21,s.stepSize,s.stepGrowth,s.maxSteps,s.jitter)
  at(22,s.lightSteps,s.bounces,0,0)
  at(23,...i.show)
  at(24,...i.top,thrust>0?s.flameRadius:0)
  at(25,bottom[1],s.sheathLength,i.top[1],list.length)
  at(26,...coreRad,thrust)
  at(27,...sheathRad,0)
  at(28,1/whiteLuminance(i),0,0,0)
  at(29,s.fireTaps,s.litSide,s.litReach,s.litSlope)
  at(30,s.sharpen,s.msModel,s.skip,0)
  at(31,s.cubic,s.gameDetail,s.detailErosion,s.detailSharpen)
  at(32,s.profileFloor,s.fineStrength,s.fineScale,s.fineWarp)
  // The cloud image only: no scene image of the lab's own. The game gives a distance per cloud pixel.
  at(33,i.size[2],i.size[3],i.size[2],i.size[3])
  at(34,i.size[2],i.size[3],i.size[2],i.size[3])
  at(35,0,i.size[3],0,0)
  u.fill(0,36*4)
  list.forEach((l,k)=>u.set(l,(36+2*k)*4))
  return {lights:list.length,a:cloud.a,b:cloud.b,cloud}
}
