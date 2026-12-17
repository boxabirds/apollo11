import type {Matrix4} from 'three'
import {Frame,V} from '../gpu/geometry.ts'
import {random,TAU} from '../flight/math.ts'
import g from '../data/spacecraft.json'
import {MOON_G} from '../flight/dynamics.ts'

// Loose material thrown off by staging, drawn as small tumbling plates lit by
// the Sun. Each piece is a flat flake: dull paint and ice scatter the light
// evenly, foil throws a glint as it turns through the mirror angle. A piece
// smaller than a pixel keeps its light and spreads it over one pixel, as a
// star does (sky.wgsl). The counts, speeds and sizes are estimates: no
// measurement of either cloud has been found.

type Piece={from:number[],v:number[],axis:number[],spin:number,phase:number,size:number,born:number,foil:number[]|null,albedo:number}
const sprite=8 // effects.wgsl: a disc with a soft edge
const smallest=1.2 // pixels across, for a piece too small to resolve

function unitVector(rng:()=>number){
  const z=2*rng()-1,a=TAU*rng(),r=Math.sqrt(1-z*z)
  return [r*Math.cos(a),z,r*Math.sin(a)]
}
// Rotate n about the unit axis by angle a (Rodrigues).
function turn(n:number[],axis:number[],a:number){
  const c=Math.cos(a),s=Math.sin(a),d=n[0]*axis[0]+n[1]*axis[1]+n[2]*axis[2]
  const x=[axis[1]*n[2]-axis[2]*n[1],axis[2]*n[0]-axis[0]*n[2],axis[0]*n[1]-axis[1]*n[0]]
  return [0,1,2].map(i=>n[i]*c+x[i]*s+axis[i]*d*(1-c))
}

// Light leaving a flat piece towards the eye, per unit of the surface
// shader's sunlight (surface.wgsl: radiance = sunColor × albedo × cos).
// Foil is a rough mirror: a Gaussian facet spread of about 9° for crinkled
// blanket film.
const facetSpread=.16
function shine(p:Piece,n:number[],sun:number[],eye:number[]){
  const ns=Math.abs(n[0]*sun[0]+n[1]*sun[1]+n[2]*sun[2])
  const rgb=[p.albedo*ns,p.albedo*ns,p.albedo*ns]
  if(p.foil){
    const h=[sun[0]+eye[0],sun[1]+eye[1],sun[2]+eye[2]],hl=Math.hypot(...h)||1
    const nh=Math.min(1,Math.abs(n[0]*h[0]+n[1]*h[1]+n[2]*h[2])/hl)
    const nv=Math.max(.05,Math.abs(n[0]*eye[0]+n[1]*eye[1]+n[2]*eye[2]))
    const angle=Math.acos(nh)
    const lobe=Math.exp(-angle*angle/(facetSpread*facetSpread))/(Math.PI*facetSpread*facetSpread)/(4*nv)
    for(let i=0;i<3;i++)rgb[i]=p.foil[i]*(.1*ns+lobe*ns)
  }
  return rgb
}
function drawPieces(f:Frame,frame:Matrix4,pieces:Piece[],t:number,gravity:number,limit:number){
  const sunColor=[1.53,1.455,1.372].map((c,i)=>c*f.light*f.params[128+i]*f.params[133])
  const sun=f.sun.toArray(),cam=f.cam,pixel=2*Math.tan(cam.fov*Math.PI/360)/Math.max(1,f.params[65]||900)
  for(const p of pieces){
    const age=t-p.born
    if(age<=0||age>limit)continue
    const y=p.from[1]+p.v[1]*age-.5*gravity*age*age
    if(gravity>0&&y<0)continue // landed and lost among the soil
    const at=V(p.from[0]+p.v[0]*age,y,p.from[2]+p.v[2]*age).applyMatrix4(frame)
    const toEye=cam.eye.clone().sub(at),range=toEye.length()
    if(range<.05)continue
    toEye.divideScalar(range)
    const spinAngle=p.phase+p.spin*age
    const n=V(...turn([1,0,0],p.axis,spinAngle) as [number,number,number]).transformDirection(frame)
    const light=shine(p,n.toArray(),sun,toEye.toArray()).map((c,i)=>c*sunColor[i])
    const least=smallest*pixel*range
    if(p.size>least){
      // Large enough to see its shape: the plate itself, foreshortened as it turns.
      const u=V(...turn([0,1,0],p.axis,spinAngle) as [number,number,number]).transformDirection(frame)
      const w=n.clone().cross(u)
      if(at.clone().sub(cam.eye).dot(cam.forward)>0)f.effect(at,u.multiplyScalar(p.size),w.multiplyScalar(p.size*.6),light,sprite,1,.5)
    }else{
      // A point: spread its light over the smallest image, as a star is.
      const cover=(p.size/least)**2
      puffAt(f,at,least,light,cover)
    }
  }
}
function puffAt(f:Frame,at:ReturnType<typeof V>,w:number,rgb:number[],alpha:number){
  const c=f.cam
  if(at.clone().sub(c.eye).dot(c.forward)<-w||alpha<=.001)return
  f.effect(at,c.right.clone().multiplyScalar(w),c.up.clone().multiplyScalar(w),rgb,sprite,alpha,.5)
}

// C29. The SLA panels blow off at separation and paint, ice and scraps of
// insulation drift out of the opened adapter: "Look at that trash" at
// 003:17:03, "things occasionally come scooting out" at 003:22:46 (Flight
// Journal). AS11-36-5311 shows a loose cloud of specks around the stage.
// Release from the opened adapter, between the panel hinges and its top
// (stack metres, data/spacecraft.json), then a slow trickle from the stage.
const burst=360,trickle=90,trickleSpan=600 // pieces; seconds of trickle
const separation=(()=>{
  const rng=random(30317),list:Piece[]=[]
  for(let i=0;i<burst+trickle;i++){
    const late=i>=burst,a=TAU*rng(),r=g.adapterRadius*(.4+.6*Math.sqrt(rng()))
    const out=unitVector(rng)
    // Mostly slow: the pyrotechnic shock and the panels' push, then venting.
    const speed=(late?.15+.6*rng():.04+.7*rng()*rng())
    const v=[Math.cos(a)*.6+out[0]*.8,out[1]*.5-.15*rng(),Math.sin(a)*.6+out[2]*.8].map(x=>x*speed)
    const level=late?g.adapterHinge-2-6*rng():g.adapterHinge+(g.adapterTop-g.adapterHinge)*rng()
    list.push({from:[r*Math.cos(a),level,r*Math.sin(a)],v,axis:unitVector(rng),
      spin:.5+3*rng(),phase:TAU*rng(),size:.008+.04*rng()*rng(),born:late?3+trickleSpan*rng():.2*rng(),
      foil:rng()<.15?[.92,.9,.88]:null,albedo:.55+.35*rng()})
  }
  return list
})()
/** Debris around the S-IVB from panel jettison. `stage` is the S-IVB's
 * frame (vehicles.ts booster) and `since` the seconds since the panels left. */
export function separationDebris(f:Frame,stage:Matrix4,since:number){
  if(since<=0)return
  drawPieces(f,stage,separation,since,0,trickleSpan+900)
}

// M80. The ascent engine's exhaust strips the insulation blanket off the
// descent stage's top deck: "Look at that stuff (insulation from the
// descent stage) go all over the place", 124:22:02 (Surface Journal).
// Gold Kapton and black or silver film, thrown out over the first seconds.
const deck=1.7 // metres above the descent stage's datum, top of the blankets
const scrapCount=600
const scraps=(()=>{
  const rng=random(12422),list:Piece[]=[]
  for(let i=0;i<scrapCount;i++){
    const a=TAU*rng(),r=.4+1.6*rng(),speed=4+22*rng()*rng(),rise=.15+.6*rng()
    const gold=rng()<.6
    list.push({from:[r*Math.cos(a),deck+.3*rng(),r*Math.sin(a)],
      v:[Math.cos(a)*speed,rise*speed,Math.sin(a)*speed],axis:unitVector(rng),spin:4+14*rng(),phase:TAU*rng(),
      size:.015+.14*rng()*rng(),born:.05+2.5*rng()*rng(),foil:gold?[.95,.66,.3]:rng()<.5?[.85,.85,.88]:[.08,.08,.08],albedo:gold?.45:.3})
  }
  return list
})()
/** Insulation scraps at lunar liftoff. `stage` is the descent stage's frame on
 * the ground and `since` the seconds since ascent engine ignition. */
export function liftoffDebris(f:Frame,stage:Matrix4,since:number){
  if(since<=0||since>40)return
  drawPieces(f,stage,scraps,since,MOON_G,40)
}
export const debrisCount={separation:burst+trickle,liftoff:scraps.length}
