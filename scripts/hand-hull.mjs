// Run with node --import tsx scripts/hand-hull.mjs after rebaking Sculta gloves.
// Keep support vertices for each joint and several cuff/palm cross sections.
// Coordinates use tenths of a millimetre. Weights match the packed GPU mesh.
import {writeFileSync} from 'node:fs'
import {geometry} from './contact-mesh.mjs'
const byZone=new Map()
for(const v of geometry('glove')){
  const {p,bone}=v
  const section=bone<=1?Math.floor((p.y+.13)/.023):Math.floor(v.blend*2)
  const key=bone*32+section
  if(!byZone.has(key))byZone.set(key,[])
  byZone.get(key).push(v)
}
const result=[]
for(const zone of byZone.values()){
  const hull=new Set()
  for(let i=-6;i<66;i++){
    const phi=i*2.39996323,z=(i+.5)/33-1,d=Math.sqrt(Math.max(0,1-z*z))
    let x=d*Math.cos(phi),y=d*Math.sin(phi),u=z
    if(i<0){
      const basis=[0,0,0]
      basis[Math.floor((-1-i)/2)]=i%2?-1:1
      ;[x,y,u]=basis
    }
    let best=-Infinity,index=0
    zone.forEach(({p},n)=>{
      const projection=p.x*x+p.y*y+p.z*u
      if(projection>best){best=projection;index=n}
    })
    const {p,bone,blend}=zone[index]
    hull.add([...p.toArray().map(v=>Math.round(v*10000)),bone*2048+Math.round(blend*2048)].join(','))
  }
  // Narrow clevis pins can touch between the support vertices.
  // Retain a 3 mm sample of the creased palmar and finger surfaces too.
  const points=new Set()
  for(const {p,bone,blend} of zone){
    if(bone===0||bone===1&&p.z<0)continue
    const sample=p.toArray().map(c=>Math.round(c/.003)).join(',')
    if(points.has(sample))continue
    points.add(sample)
    hull.add([...p.toArray().map(v=>Math.round(v*10000)),bone*2048+Math.round(blend*2048)].join(','))
  }
  const row=[...hull].flatMap(a=>a.split(',').map(Number))
  result.push(row.length,...row)
}
writeFileSync(new URL('../src/data/gloveHull.json',import.meta.url),JSON.stringify(result)+'\n')
console.log(byZone.size,'regions,',(result.length-byZone.size)/4,'contact points')
