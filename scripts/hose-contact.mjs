import {suitHoses} from '../src/data/umbilicals.ts'
import {Box3,Vector3} from 'three'
const paths=suitHoses().map(({path,radius},id)=>{
  // Maximum chord length 14 mm along the flight-model centreline.
  const count=Math.ceil(path.getLength()/.014)
  const v=path.getSpacedPoints(count)
  const bounds=new Box3().setFromPoints(v).expandByScalar(.106+radius*1.08)
  const pieces=v.slice(1).map((b,i)=>{
    const a=v[i],d=b.clone().sub(a)
    return {i,a,d,u:1/d.lengthSq()}
  })
  return {id,count,bounds,pieces,radius:radius*1.08}
})
const entries=new Map()
const n=new Vector3(),pt=n.clone(),rel=n.clone()
const fmt=pt=>pt.toArray().map(x=>Math.round(x*1000))
function probe(key,t,joint,p,r){
  for(const {id,count,bounds,pieces,radius} of paths){
    if(!bounds.containsPoint(p))continue
    let min=(r+radius+.012)**2,u=0
    for(const {a,d,u:s,i} of pieces){
      n.copy(p).sub(a)
      const v=Math.max(0,Math.min(1,n.dot(d)*s))
      n.addScaledVector(d,-v)
      if(n.lengthSq()<min){min=n.lengthSq();pt.copy(a).addScaledVector(d,v);u=(v+i)/count}
    }
    const depth=1e3*(r+radius-Math.sqrt(min))
    if(depth<=-10)continue
    const label=[id,key,joint].join('/')
    const row=entries.get(label)
    if(!row||depth>row.d)entries.set(label,{d:depth,id,key,joint,t,u,limb:fmt(p),hose:fmt(pt),count:(row?.count||0)+1})
    else row.count++
  }
}
export function auditHose(key,t,s,e,w,g){
  probe(key,t,'upper',rel.copy(s).lerp(e,.65),.092)
  probe(key,t,'elbow',e,.088)
  probe(key,t,'fore1',rel.copy(e).lerp(w,.333),.082)
  probe(key,t,'fore2',rel.copy(e).lerp(w,.667),.079)
  probe(key,t,'wrist',w,.067)
  probe(key,t,'palm',rel.set(0,-.078,.015).applyMatrix4(g),.060)
  probe(key,t,'fingers',rel.set(0,-.15,.063).applyMatrix4(g),.052)
}

export function reportHose(){
  // Positive intrusion means compression of a conservative soft
  // envelope. Negative means separation. Omit gaps over 10 mm.
  for(const q of [...entries.values()].sort((a,b)=>b.d-a.d)){
    console.log(JSON.stringify({hose:q.id,arm:q.key,probe:q.joint,
      intrusionMM:+q.d.toFixed(3),seconds:+q.t.toFixed(4),lengthFraction:+q.u.toFixed(4),
      hoseMM:q.hose,limbMM:q.limb,nearFrames:q.count}))
  }
}
