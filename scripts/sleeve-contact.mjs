// Signed radial overlap in metres with the horizontal section
// through the live garment's torso in chest coordinates. Preserve the
// shoulder cuts, the diagonal of each triangle and the moving waist.
export function column(q,coat){
  const x=q.x,y=q.y,z=q.z,length=Math.hypot(x,z)
  if(!length)return 0
  const u=x/length,v=z/length
  let overlap=-1
  const P=coat.p
  const tri=(a,b,c)=>{
    if((P[a+1]<y)===(P[b+1]<y)&&(P[b+1]<y)===(P[c+1]<y))return
    if((P[a+1]<y)===(P[b+1]<y))[a,c]=[c,a]
    else if((P[a+1]<y)===(P[c+1]<y))[a,b]=[b,a]
    const t=(y-P[a+1])/(P[b+1]-P[a+1]),s=(y-P[a+1])/(P[c+1]-P[a+1])
    const x0=P[a]+t*(P[b]-P[a]),z0=P[a+2]+t*(P[b+2]-P[a+2])
    const x1=P[a]+s*(P[c]-P[a]),z1=P[a+2]+s*(P[c+2]-P[a+2])
    const k0=x0*v-z0*u,k1=x1*v-z1*u
    if(k0*k1>0||k0===k1)return
    const f=k0/(k0-k1)
    const d=(x0+f*(x1-x0))*u+(z0+f*(z1-z0))*v
    overlap=Math.max(overlap,d-length)
  }
  for(const face of coat.strips[(y*128)|0]??[])tri(face.a,face.b,face.c)
  return overlap
}

import {PressureCover} from '../src/cloth/cover.ts'
import {reference} from '../src/cloth/coverShape.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {V} from '../src/gpu/geometry.ts'

function job(){
  const cover=new PressureCover(),faces=[]
  const {indices,uv}=cover.pattern
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j],b=indices[j+1],c=indices[j+2]
    if(!uv[a].panel&&!uv[b].panel&&!uv[c].panel)faces.push({a:3*a,b:3*b,c:3*c})
  }
  return {cover,faces,p:cover.p,strips:Array.from({length:80},()=>[]),
    free:new Float32Array(cover.p.length),scratch:new Float32Array(cover.p.length)}
}

const active=new Map()
export function auditSleeve(key,t,dt,rig,j,_upperToChest,record){
  const tag=key.slice(0,-1)
  if(!active.has(tag))active.set(tag,job())
  const coat=active.get(tag),{cover,p,free,strips}=coat
  if(coat.rig!==rig){
    coat.rig=rig
    cover.update(rig,true,dt,MOON_G)
    reference(coat.scratch,rig,true,free)
    for(const row of strips)row.length=0
    for(const f of coat.faces){
      const a=p[f.a+1],b=p[f.b+1],c=p[f.c+1]
      const end=Math.min(71,Math.floor(128*Math.max(a,b,c)))
      for(let row=Math.max(15,Math.floor(128*Math.min(a,b,c)));row<=end;row++)strips[row].push(f)
    }
  }
  const q=V(),r=V()
  const rows=cover.pattern.limb[j].arm
  let peak=0
  function measure(points){
    let worst=0
    // Omit the joined sleeve head, which is part of the torso outline.
    // Check from 154 mm down the arm to the edge of the cuff.
    for(let row=8;row<rows.length;row++)for(const id of rows[row]){
      const idx=3*id
      q.fromArray(points,idx)
      if(q.y<.124||q.y>.554||Math.abs(q.x)>.286||Math.abs(q.z)>.238)continue
      if(points===free)peak=Math.max(peak,q.distanceTo(r.fromArray(cover.support,idx)))
      worst=Math.max(worst,column(q,coat))
    }
    return worst*1000
  }
  record('rawSleeveMM',measure(free),key,t)
  record('maxCrushMM',peak*1000,key,t)
  record('sleeveMM',measure(p),key,t)
}
