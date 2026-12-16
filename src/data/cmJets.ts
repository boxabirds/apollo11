import {backShield,sideWall} from './cmHull.ts'

// Block II, NAA SID 65-299 figs. 3–4, SM2A-03-BLOCK II-(1) fig. 2.5-1.
// The early drawing numbers the jets 1...12. Use the operations handbook
// identifiers here. Map drawing axes (+X,+Y,+Z) to model (+Y,+X,-Z).
type Point=[number,number,number]
export type Port={id:number,exit:Point,axis:Point}
const inch=.0254,deg=Math.PI/180
export const portRadius=.033
export function shellRadius(y:number){
  const profile=y<.198?backShield:sideWall
  for(let i=1;i<profile.length;i++){
    const [r,z]=profile[i-1], [r1,z1]=profile[i]
    if(y<=z1)return r+(r1-r)*(y-z)/(z1-z)
  }
  return profile[profile.length-1][0]
}

// Carry each jet axis through the modelled shell. Reuse this for every
// point on the scarfed rim. Neither the port positions nor the thrust
// directions depend on the observer.
export function scarf(origin:Point,axis:Point,offset=0):Point{
  const [x,y,z]=origin,[u,v,w]=axis
  let lo=-.3,hi=.4
  for(let i=0;i<28;i++){
    const t=(lo+hi)/2
    if(Math.hypot(x+t*u,z+t*w)>shellRadius(y+t*v)+offset)hi=t
    else lo=t
  }
  return [x+u*hi,y+v*hi,z+w*hi]
}
function locations(){
  const ports:Port[]=[]
  const station=(x:number)=>inch*x+backShield[0][1]
  const add=(id:number,origin:Point,axis:Point)=>ports.push({id,exit:scarf(origin,axis),axis})
  const skew=3.5*deg,forward=(47+3/60+12.06/3600)*deg
  const radial=Math.sin(forward)*Math.cos(skew),rise=Math.cos(forward)
  const side=Math.sin(forward)*Math.sin(skew)
  for(const j of [0,1]){
    const sign=j?-1:1,sys=10+10*j,y=station(27.675)
    add(sys+3,[sign*4.4211*inch,y,72.2846*inch],[side*sign,rise,radial])
    add(sys+4,[sign*3.929*inch,station(85.12),35.5743*inch],[0,0,1])
    for(const k of [1,-1]){
      add(sys+(k===1?5:6),[k*72.2846*inch,y,sign*k*4.4211*inch],[radial*k,rise,side*sign*k])
    }
    // The specified G/H points are intersections of the two axes
    // outside the structural mould line. Match the sketch clearance on
    // the Sculta skin, which includes TPS, at this station. The radial
    // allowance is estimated. Retain the surveyed azimuth and angles.
    const level=station(32.30)
    const azimuth=Math.atan2(50.3454,51.9826)
    const r=shellRadius(level)+.075
    const cross:Point=[sign*r*Math.cos(azimuth),level,r*Math.sin(azimuth)]
    for(const n of [1,-1]){
      const theta=azimuth+(n>0?56+22/60+28.44/3600:-(46+24/60+9.82/3600))*deg
      add(sys+(n*sign>0?1:2),cross,[sign*Math.cos(theta),0,Math.sin(theta)])
    }
  }
  return ports.sort((a,b)=>a.id-b.id)
}
export const cmJets=locations()
