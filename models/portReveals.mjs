// The pressure panes are in ports.mjs. The old exterior had dark
// rectangles printed over a solid, unbroken heat shield. Cut the skin
// through to the same apertures and loft the returns onto the cone.
import {sides} from './kit.mjs'
export function windowOpenings(){
  let cut=''
  for(const k of sides){
    cut+=' | cut(box(1.11,.526,.526) | move('+k*1.462+',-.675,.924))'
    cut+=' | cut(box(.332,.546,1.32) | move('+k*.61+',-.944,1.807))'
  }
  return cut
}
const coneSlope=1.125/2.056
const radius=y=>1.908-coneSlope*(y-.389)
const edge=n=>Array.from({length:n},(_,i)=>{
  const t=4*i/n,r=2*(t-Math.floor(t))-1
  return t<1?[r,-1]:t<2?[1,r]:t<3?[-r,1]:[-1,-r]
})

function surround(d,k,forward){
  const perimeter=edge(40)
  function cone(u,v,rise=0){
    if(forward){
      const x=.61+u,z=.944+v
      return [k*x,.389+(1.908-Math.hypot(x,z))/coneSlope+rise,z]
    }
    const y=.924+v,z=.675+u
    return [k*(Math.sqrt(radius(y)**2-z*z)+rise),y,z]
  }
  const layer=(offset,h)=>perimeter.map(([u,v])=>cone(u*((forward?.166:.263)+offset),v*((forward?.273:.263)+offset),h))
  const corners=perimeter.map(([u,v])=>forward?[k*(.61+u*.111),1.302,.846+.167*v]:[k*1.069,.924+.166*v,.675+.166*u])
  const bezel=layer(.012,.017)
  function strip(name,a,b,h){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      d.sheet(name,[[a[i],a[j]],[b[i],b[j]]],h)
    }
  }
  strip('darkMetal',layer(.031,-.011),layer(.031,.014),.006)
  strip('titanium',layer(.033,.012),bezel,.005)
  strip('iron',bezel,layer(-.006,.014),.007)
  strip('rubber',layer(-.006,.014),layer(-.017,.011),.006)
  strip('insulation',layer(-.017,.011),corners,.005)
  for(let i=1;i<perimeter.length;i+=2){
    const [u,v]=perimeter[i]
    const end=cone(u*((forward?.166:.263)+.022),v*((forward?.273:.263)+.022),.018)
    const [x,y,z]=end
    d.rod('steel',end,[x+x*.0027,y+.0024,z+z*.0027],.0057,9)
  }
}
export function windowReveals(d){
  for(const k of sides){
    surround(d,k,false)
    surround(d,k,true)
  }
}
