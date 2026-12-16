import type {State} from '../flight/state.ts'
import {cloud,landed,atHeight,type Soil} from '../flight/regolith.ts'
import type {Frame} from '../gpu/geometry.ts'

/** Translate the fixed-step population to compact world volumes. The
 * first integral of the kernel is one at every size. Visibility is
 * decided by per-pixel depth and illumination in regolith.wgsl. */
export function dust(f:Frame,s:State){
  const soil=s.astronaut.soil
  if(!soil)return
  for(const event of soil.active){
    const grains=cloud(event)
    for(let i=0;i<grains.length;i++){
      if(landed(event,i))continue
      const grain=grains[i]
      const t=s.age-event.start-grain.lag
      if(t<0)continue
      const x=t*grain.vx,z=t*grain.vz
      const fine=grain.um<=90
      // Kernel support spans unresolved neighbours in the expanding
      // front, not the aerodynamic growth of a smoke puff.
      const width=fine?.0098+.039*Math.sqrt(x*x+z*z):.0039+.014*Math.sqrt(x*x+z*z)
      const k=f.grainCount*8
      if(k>=f.grains.length)break
      const out=f.grains
      out[k]=grain.x+x;out[k+1]=atHeight(grain,t);out[k+2]=grain.z+z
      out[k+3]=width
      out[k+4]=grain.area
      out[k+5]=Number(fine)
      out[k+6]=event.mark.crew
      f.grainCount++
    }
  }
  if(f.grainCount)sunColumns(f)
}
// Encode a local distribution mask and integrated areal coverage in the
// unused fourth material parameter. Units are kg, m²/kg and m² respectively.
const coverage=(zone:number,mass:number,area:number,crossSection=24)=>
  mass>0?zone+Math.min(.998,1-Math.exp(-mass*crossSection/area)):0

export const legDust=(d:Soil,side:number)=>coverage(2,d.leg[side],.151)
export function coating(f:Frame,first:number,side:number,d:Soil){
  const boot=coverage(1,d.boot[side],.129,18)
  const leg=legDust(d,side)
  const glove=coverage(3,d.glove[side],.024)
  for(let i=first;i<f.count;i++){
    const name=f.names[i]
    if(name==='boot')f.instances[24*i+19]=boot
    else if(name==='leg')f.instances[24*i+19]=leg
    else if(name==='glove'||name==='gripGlove')f.instances[24*i+19]=glove
  }
}

export function equipmentDust(f:Frame,d:Soil){
  let tube=0,bit=0,shoe=0
  for(let i=0;i<f.count;i++){
    const name=f.names[i]
    let mark=0
    if(name==='fieldRing')mark=coverage(4,d.tools[0],.016)
    if(name==='bulkPan')mark=coverage(4,d.tools[1],.019)
    if(name==='bulkRim'||name==='bulkBase')mark=coverage(4,d.tools[2],.046)
    if(name==='coreBit')mark=coverage(4,d.tools[3+bit++],.028)
    if(name==='coreTube')mark=coverage(4,d.tools[3+tube++],.028)
    if(name==='shoe')mark=coverage(5,d.pads[shoe++],.24)
    if(mark)f.instances[24*i+19]=mark
  }
}

// Orthographic area integrals in the solar frame. Split by wearer so
// walking far apart never dilutes either shadow. The surface pool already
// holds per-frame scalar fields, including cloth and joint transforms.
// Each sample stores optical depth and its first moment along the ray.
// Dimensions match grainTransmission() in common.wgsl.
const width=144, height=104, fields=2
const words=4+width*height*fields
const planes=(n:number)=>Math.ceil(n/3)
export function sunColumns(f:Frame){
  const p=f.grains,a=f.fabrics
  const x=f.sun.x,y=f.sun.y,z=f.sun.z
  const q=Math.hypot(x,z),hx=q?z/q:1,hz=q?-x/q:0
  const vx=y*hz,vy=z*hx-x*hz,vz=-y*hx
  f.params[138]=hx;f.params[139]=hz
  for(let id=0;id<2;id++){
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(let i=0;i<f.grainCount*8;i+=8){
      if(p[i+6]!==id)continue
      const u=p[i]*hx+p[i+2]*hz, v=p[i]*vx+p[i+1]*vy+p[i+2]*vz,r=p[i+3]
      left=Math.min(left,u-r);right=Math.max(right,u+r)
      bottom=Math.min(bottom,v-r);top=Math.max(top,v+r)
    }
    const start=3*f.texels
    if(top<bottom||start+planes(words)*3>a.length)continue
    const pitch=Math.max(.0012,(right-left)/(width-6),(top-bottom)/(height-6))
    left-=3*pitch;bottom-=3*pitch
    f.params[136+id]=start+1
    f.texels+=planes(words)
    a[start]=left;a[start+1]=bottom;a[start+2]=1/pitch;a[start+3]=pitch
    const base=start+4
    a.fill(0,base,start+words)
    for(let i=0;i<f.grainCount*8;i+=8){
      if(p[i+6]!==id)continue
      const u=(p[i]*hx+p[i+2]*hz-left)/pitch
      const v=(p[i]*vx+p[i+1]*vy+p[i+2]*vz-bottom)/pitch
      const depth=p[i]*x+p[i+1]*y+p[i+2]*z
      const r=Math.max(p[i+3]/pitch,1.7)
      // Integral of the same compact 3D kernel used in regolith.wgsl.
      const tau=5*p[i+4]/(2*Math.PI*r*r*pitch*pitch)
      for(let j=Math.ceil(v-r);j<=v+r;j++){
        const dy=(j-v)/r
        for(let k=Math.ceil(u-r);k<=u+r;k++){
          const dx=(k-u)/r,h=1-dx*dx-dy*dy
          if(h<=0)continue
          const slot=base+fields*(j*width+k),column=tau*h*Math.sqrt(h)
          a[slot]+=column;a[slot+1]+=column*depth
        }
      }
    }
  }
}
