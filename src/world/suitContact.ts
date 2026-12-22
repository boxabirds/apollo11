import {ports,suitHoses} from '../data/umbilicals.ts'
import {M,V,X} from '../gpu/geometry.ts'
import {controller} from '../data/rcu.ts'
import {block,drum,tubeBetween,type Fixture} from './contactGeometry.ts'
import type {Matrix4,Vector3} from 'three'

export const suitShell=[
  block(.184,.237,.127,M(0,.316,.015)),
  block(.225,.316,.133,M(0,.344,-.256)),
  block(controller.width/2,controller.height/2,controller.depth/2,M(0,controller.y,controller.z)),
  block(.019,.049,.005,M(-.005,.444,.288)),
  block(.106,.021,.031,M(0,.461,.251))
]

// One geometry for the arm search, Rapier and the hose jacket. Resolve
// tight bends to 0.7 mm and let a long straight section use a single
// capsule. Include the sewn bead and the folds in backpack.mjs.
type Link={a:Vector3,d:Vector3,inv:number,r:number}
const segments:Link[]=[]
const cell=.084,margin=.125
const index=(x:number,y:number,z:number)=>x+32*(y+32*z)
const buckets=new Map<number,Link[]>()
export const hoseParts:Fixture[]=[]
for(const {path,radius} of suitHoses()){
  const length=path.getLength()
  function span(u:number,v:number,a:Vector3,b:Vector3){
    const t=(u+v)*.5,m=path.getPointAt(t)
    if(length*(v-u)>.104||a.clone().lerp(b,.5).distanceToSquared(m)>.0007**2){
      span(u,t,a,m)
      span(t,v,m,b)
      return
    }
    const r=radius*1.106+.003
    hoseParts.push(tubeBetween(a,b,r))
    const d=b.clone().sub(a),link={a,d,r,inv:1/d.lengthSq()}
    segments.push(link)
    const lo=a.clone().min(b).addScalar(-r-margin).divideScalar(cell).floor()
    const hi=a.clone().max(b).addScalar(r+margin).divideScalar(cell).floor()
    for(let x=lo.x;x<=hi.x;x++)for(let y=lo.y;y<=hi.y;y++)for(let z=lo.z;z<=hi.z;z++){
      const key=index(x,y,z)
      const list=buckets.get(key)
      if(list)list.push(link)
      else buckets.set(key,[link])
    }
  }
  span(0,1,path.getPointAt(0),path.getPointAt(1))
}
export const couplings=Object.entries(ports).flatMap(([key,[x,y,z]])=>{
  const r=key==='water'||key==='electrical'?.03:.034
  return [drum(r,.01,M(x,y,z+.003).multiply(X(Math.PI/2))),drum(r-.006,.018,M(x,y,z+.03).multiply(X(Math.PI/2)))]
})

/** Point clearance in chest coordinates. There can be hundreds of
 * elbow candidates for one grip. Only visit the nearby jacket links. */
export function hoseGap(p:Vector3){
  const links=buckets.get(index(Math.floor(p.x/cell),Math.floor(p.y/cell),Math.floor(p.z/cell)))
  if(!links)return margin
  let gap=margin
  for(let i=0;i<links.length;i++){
    const {a,d,r,inv}=links[i]
    const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z
    const t=Math.min(1,Math.max(0,(d.x*x+d.y*y+d.z*z)*inv))
    const d2=(x-t*d.x)**2+(y-t*d.y)**2+(z-t*d.z)**2
    if(r+gap>0&&d2<(r+gap)**2)gap=Math.sqrt(d2)-r
  }
  return gap
}

const upper=V()
export function hoseStandOff(toPocket:Matrix4,back:number,bottom:number,top:number,edge:number){
  let gap=0
  for(const {a,d,r} of segments){
    // Only a chord reaching the inner wall can load the webbing.
    const e=toPocket.elements
    const max=e[0]*a.x+e[4]*a.y+e[8]*a.z+e[12]+Math.max(0,e[0]*d.x+e[4]*d.y+e[8]*d.z)
    if(max+back+1.5*r<=gap)continue
    const n=Math.ceil(d.length()/.009)
    for(let i=0;i<=n;i++){
      upper.copy(a).addScaledVector(d,i/n).applyMatrix4(toPocket)
      const {x,y,z}=upper
      const height=Math.max(0,bottom-y,y-top),side=Math.max(0,Math.abs(z)-edge)
      const length=height*height+side*side
      const radius=r+.001
      const dist=length<.5*radius**2?Math.sqrt(radius**2-length):Math.SQRT2*radius-Math.sqrt(length)
      gap=Math.max(gap,x+back+dist)
    }
  }
  return gap
}
