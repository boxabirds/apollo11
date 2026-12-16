import {windowOpenings} from './portReveals.mjs'
import {Vector3} from 'three'
import {cmJets,portRadius,scarf} from '../src/data/cmJets.ts'
import {arc} from './kit.mjs'

const sides=24, bore=portRadius+.002
const fmt=x=>+x.toFixed(6)
const vec=point=>'('+point.map(fmt).join(',')+')'
const pos=([x,y,z])=>[x,-z,y]

// Cut both skins along the thrust axis, then line each opening with
// the same scarfed extension. The dark inner surface meets a smaller
// throat inside the cabin wall. Figures 3 and 4 in NAA SID 65-299.
export function portedShell(d,profile){
  let shape='revolve(['+profile.map(vec).join(',')+'],segs=96)'
  for(const j of cmJets){
    const [x,y,z]=j.axis
    const rot=[Math.acos(y)*180/Math.PI,0,Math.atan2(x,z)*180/Math.PI]
    shape+=' | cut(cyl('+bore+',0.346,segs='+sides+') | rot'+vec(rot)+' | move'+vec(pos(j.exit))+')'
  }
  d.add('cm',shape+windowOpenings())
  for(const j of cmJets){
    const p=new Vector3(...j.exit),axis=new Vector3(...j.axis)
    const u=axis.clone().cross(new Vector3(0,1,0)).normalize()
    const v=axis.clone().cross(u)
    const ring=(r,level,trim=true)=>arc(sides,t=>{
      const q=p.clone().addScaledVector(u,r*Math.cos(2*Math.PI*t)).addScaledVector(v,r*Math.sin(2*Math.PI*t))
      return trim?scarf(q.toArray(),j.axis,level):q.addScaledVector(axis,level).toArray()
    })
    function strip(material,rows,thickness=.0012){
      // Avoid a topological seam in a closed ring of sheet faces.
      for(const mid of [0,sides/2])d.sheet(material,rows.map(row=>row.slice(mid,mid+sides/2+1)),thickness)
    }
    const throat=ring(.016,-.109,false),lip=ring(portRadius,.004)
    strip('gap',[throat,ring(.029,-.069,false),lip],.0022)
    strip('iron',[lip,ring(.044,.006),ring(.062,.003)],.0024)
    strip('darkMetal',[ring(.061,.004),ring(.066,.002)])
    const offset=t=>p.clone().addScaledVector(axis,t).toArray()
    d.rod('gap',offset(-.111),offset(-.106),.018,14)
  }
}
