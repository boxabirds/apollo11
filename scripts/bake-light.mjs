// Bake the light of Columbia's cabin, Eagle's cabin and the White Room:
//   node scripts/bake-light.mjs [room ...]
// Writes public/assets/light. Run it again after any change to a mesh named in `placed`
// (src/gpu/rooms.ts), to a lamp, or to where the game draws one of them. A sidecar made for
// another mesh is ignored by the game, which then lights that part from the room's grid, and
// tests/room-light.test.ts names it.
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,unlinkSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {Worker} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {register} from 'tsx/esm/api'
import {buildTree} from './light-tracer.mjs'
register()
const {rooms,placed,meshHash,cutLevel,cutMesh,encodeLight,writeSidecar,gridSize,lampPoints,lampSoftness,WORDS,GRID_SIGNATURE}=await import('../src/gpu/rooms.ts')
const {scenery}=await import('./light-scenes.ts')

const models='public/assets/models/',out='public/assets/light/'
const LAMP_POINTS=20,RAYS=256,GRID_RAYS=512,BOUNCES=4
const LEVELS=7,SHORTEST=.02 // m: edges are halved down to between 10 and 20 mm
const CUT_LIGHT=.11,CUT_OPEN=.13 // difference between an edge's middle and the mean of its ends
const LONGEST=.12            // m, no edge that could hide a whole shadow
const OUTRIGHT=.25           // m, cut whatever the budget: a flat panel lit at its corners alone takes on their shadow
const BROAD=.08              // m, an error on a shorter edge counts for less, by length
const BURIED=.3              // share of rays that meet the inside of a solid
const MOST=12000             // vertices added to one assembly
// Eagle's cabin is dark, and drawn on top of the whole Moon: fewer and longer edges there.
const DIM={eagle:{shortest:.04,most:5000}}
const PANEL_CODES=[35,45],PANEL_ALBEDO=.05 // the legend picture is much darker than its base colour
const GLASS=[70,71],METAL=[1,2,3,8,113,114,115,116,117] // the last five bare metal of materials.wgsl
mkdirSync(out,{recursive:true})

const linear=x=>x*(x*(x*.305306+.682171)+.012523)
const read=id=>{const b=gunzipSync(readFileSync(models+id+'.mesh')),a=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),[,n,m]=new Uint32Array(a,0,3)
  return {vertices:new Uint8Array(a.slice(16,16+24*n)),indices:new Uint32Array(a.slice(16+24*n,16+24*n+4*m))}}
const shared=(T,n)=>new T(new SharedArrayBuffer(n*T.BYTES_PER_ELEMENT))

const pool=Array.from({length:Math.max(1,Math.min(8,availableParallelism()-4))},()=>new Worker(new URL('./light-tracer.mjs',import.meta.url),{workerData:{tracer:true}}))
let ticket=0
/** Run a job over all points, in slices, on every worker. */
async function run(job,data,n,width){
  const result=new Float32Array(n*width),slice=Math.max(64,Math.min(1500,Math.ceil(n/pool.length/6)))
  let next=0
  await Promise.all(pool.map(async w=>{
    while(next<n){
      const from=next,to=Math.min(n,from+slice);next=to
      const id=ticket++
      const values=await new Promise((done,fail)=>{const on=m=>{if(m.id===id){w.off('message',on);w.off('error',fail);done(m.out)}};w.on('message',on);w.once('error',fail);w.postMessage({id,job,data:{...data,from,to}})})
      result.set(values,from*width)
    }
  }))
  return result
}
/** Points and normals of a mesh at a place, six numbers each. */
function placePoints(mesh,m,list){
  const f=new Float32Array(mesh.vertices.buffer),nn=new Int8Array(mesh.vertices.buffer),n=list?list.length:mesh.vertices.length/24,p=shared(Float32Array,6*n)
  for(let j=0;j<n;j++){
    const i=list?list[j]:j,x=f[6*i],y=f[6*i+1],z=f[6*i+2],a=nn[24*i+12],b=nn[24*i+13],c=nn[24*i+14],l=Math.hypot(a,b,c)||1
    for(let k=0;k<3;k++){p[6*j+k]=m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12];p[6*j+3+k]=(m[k]*a+m[k+4]*b+m[k+8]*c)/l}
  }
  return p
}
function sceneOf(room,parts){
  let nt=0,nv=0
  for(const p of parts){p.base=nv;nv+=p.mesh.vertices.length/24;nt+=p.mesh.indices.length/3}
  const tri=new Float32Array(9*nt),corners=shared(Uint32Array,3*nt),albedo=shared(Float32Array,3*nt),glow=shared(Uint8Array,nt),glass=shared(Uint8Array,nt)
  let t=0
  for(const p of parts){
    const points=placePoints(p.mesh,p.matrix),{vertices:v,indices:idx}=p.mesh
    for(let i=0;i<idx.length;i+=3,t++){
      for(let c=0;c<3;c++){corners[3*t+c]=p.base+idx[i+c];for(let k=0;k<3;k++)tri[9*t+3*c+k]=points[6*idx[i+c]+k]}
      const at=24*idx[i],code=v[at+19]
      for(let k=0;k<3;k++)albedo[3*t+k]=PANEL_CODES.includes(code)?PANEL_ALBEDO:linear(v[at+16+k]/255)*(METAL.includes(code)?.7:.92)
      glow[t]=Number(room.glow.includes(code));glass[t]=Number(GLASS.includes(code))
    }
  }
  return {tree:buildTree(tri),corners,albedo,glow,glass,softness:lampSoftness,open:room.id==='whiteRoom',count:nv,
    lamps:room.lamps.map(l=>({power:l.power,colour:l.colour,facing:l.facing,points:lampPoints(l,LAMP_POINTS)}))}
}
/** Triangles whose vertices lie inside another solid take the light of their nearest open neighbours. */
function fillBuried(mesh,light,buried){
  const n=buried.length,idx=mesh.indices,good=Uint8Array.from(buried,x=>x>BURIED?0:1)
  // Corners shared by position, so that values cross from one flat facet to the next only along a facet.
  for(let pass=0;pass<40;pass++){
    const sum=new Map()
    for(let i=0;i<idx.length;i+=3)for(let c=0;c<3;c++){
      const a=idx[i+c];if(good[a])continue
      for(const b of [idx[i+(c+1)%3],idx[i+(c+2)%3]])if(good[b]){
        let s=sum.get(a);if(!s)sum.set(a,s=new Float64Array(10))
        for(let k=0;k<9;k++)s[k]+=light[10*b+k];s[9]++
      }
    }
    if(!sum.size)break
    for(const [a,s] of sum){for(let k=0;k<9;k++)light[10*a+k]=s[k]/s[9];good[a]=1}
  }
  return n
}

/** Even out what the samples left on long thin triangles, where it shows as streaks. Light that
 * differs by more than EDGE is a shadow and stays. Vertices that share a place and a normal count as one. */
const EDGE=.3,SMOOTHINGS=4
function smooth(mesh,light){
  const f=new Float32Array(mesh.vertices.buffer),nn=new Int8Array(mesh.vertices.buffer),n=mesh.vertices.length/24
  const ids=new Map(),spot=new Uint32Array(n)
  for(let i=0;i<n;i++){
    const key=[0,1,2].map(k=>Math.round(f[6*i+k]*2e4)+','+Math.round(nn[24*i+12+k]/12)).join()
    let id=ids.get(key);if(id===undefined)ids.set(key,id=ids.size);spot[i]=id
  }
  const m=ids.size,value=new Float64Array(9*m),count=new Uint32Array(m)
  for(let i=0;i<n;i++){count[spot[i]]++;for(let k=0;k<9;k++)value[9*spot[i]+k]+=light[10*i+k]}
  for(let i=0;i<m;i++)for(let k=0;k<9;k++)value[9*i+k]/=count[i]
  const luma=(v,i)=>.3*v[9*i]+.6*v[9*i+1]+.1*v[9*i+2]+1e-5
  for(let pass=0;pass<SMOOTHINGS;pass++){
    const sum=value.slice(),total=new Float64Array(m).fill(1)
    for(let t=0;t<mesh.indices.length;t+=3)for(let c=0;c<3;c++){
      const a=spot[mesh.indices[t+c]],b=spot[mesh.indices[t+(c+1)%3]];if(a===b)continue
      const d=Math.log(luma(value,a)/luma(value,b))/EDGE,w=.5*Math.exp(-d*d)
      if(w<.01)continue
      for(let k=0;k<9;k++){sum[9*a+k]+=w*value[9*b+k];sum[9*b+k]+=w*value[9*a+k]}
      total[a]+=w;total[b]+=w
    }
    for(let i=0;i<m;i++)for(let k=0;k<9;k++)value[9*i+k]=sum[9*i+k]/total[i]
  }
  for(let i=0;i<n;i++)for(let k=0;k<9;k++)light[10*i+k]=value[9*spot[i]+k]
}

const wanted=process.argv.slice(2),sidecars=new Map(),report=[]
const started=Date.now(),log=(...a)=>console.log(((Date.now()-started)/1000).toFixed(0).padStart(4)+' s',...a)
const loaded=new Map(),raw=id=>{if(!loaded.has(id))loaded.set(id,read(id));return loaded.get(id)}
for(const [roomIndex,room] of rooms.entries()){
  if(wanted.length&&!wanted.includes(room.id))continue
  const drawn=scenery(room.id)
  const parts=drawn.filter(d=>existsSync(models+d.name+'.mesh')).map(d=>({...d,mesh:raw(d.name)}))
  const fixed=placed[room.id]
  for(const name of fixed)if(!parts.some(p=>p.name===name))throw Error(room.id+' no longer draws '+name)
  let scene=sceneOf(room,parts)
  log(room.id,parts.length,'parts',scene.glass.length,'triangles')
  const {shortest,most}=DIM[room.id]??{shortest:SHORTEST,most:MOST}
  // Where to cut.
  for(const name of fixed){
    const original=raw(name),places=parts.filter(p=>p.name===name),levels=[]
    let mesh=original
    const known=places.map(()=>new Map())
    for(let level=0;level<LEVELS;level++){
      const pairs=[]
      cutLevel(mesh.vertices,mesh.indices,shortest,(e,a,b)=>{pairs.push(a,b);return false})
      if(!pairs.length)break
      const f=new Float32Array(mesh.vertices.buffer),count=mesh.vertices.length/24,cut=new Uint8Array(pairs.length/2),strength=new Float32Array(cut.length)
      // Let the cutter make every middle, then measure ends and middles together.
      const full=cutLevel(mesh.vertices,mesh.indices,shortest,()=>true)
      for(const [w,place] of places.entries()){
        const need=[],seen=known[w]
        const ask=i=>{if(!seen.has(i)){seen.set(i,undefined);need.push(i)}}
        for(const i of pairs)ask(i)
        const mids=Array.from({length:pairs.length/2},(_,k)=>count+k)
        const q=await run('quick',{scene,points:placePoints(full,place.matrix,[...need,...mids])},need.length+mids.length,2)
        need.forEach((i,k)=>seen.set(i,[q[2*k],q[2*k+1]]))
        for(let k=0;k<cut.length;k++){
          const a=seen.get(pairs[2*k]),b=seen.get(pairs[2*k+1]),m=[q[2*(need.length+k)],q[2*(need.length+k)+1]]
          const p=6*pairs[2*k],r=6*pairs[2*k+1],len=Math.hypot(f[p]-f[r],f[p+1]-f[r+1],f[p+2]-f[r+2])
          const inside=v=>v[0]<0
          if(inside(a)&&inside(b)&&inside(m))continue
          const scale=.02+Math.max(a[0],b[0],m[0])
          let d=Math.max(Math.abs(m[0]-(a[0]+b[0])/2)/scale/CUT_LIGHT,Math.abs(m[1]-(a[1]+b[1])/2)/CUT_OPEN)
          if(inside(a)||inside(b)||inside(m))d=Math.max(d,1.01)
          if(len>LONGEST)d=Math.max(d,2)
          if(len>OUTRIGHT)d=Infinity
          // A small error on a short edge covers little of the picture.
          strength[k]=Math.max(strength[k],d*Math.min(1,len/BROAD))
        }
      }
      for(let k=0;k<cut.length;k++)cut[k]=Number(strength[k]>1)
      // Facets that meet have separate vertices. Cut both sides of a shared edge or neither.
      const spot=new Map(),key=(a,b)=>{const s=i=>[0,1,2].map(k=>Math.round(f[6*i+k]*2e4)).join();const x=s(a),y=s(b);return x<y?x+';'+y:y+';'+x}
      const keys=Array.from(cut,(_,k)=>key(pairs[2*k],pairs[2*k+1]))
      keys.forEach((x,k)=>{if(cut[k])spot.set(x,Math.max(spot.get(x)??0,strength[k]))})
      const room4=most-(count-original.vertices.length/24)+[...spot.values()].filter(d=>d===Infinity).length
      let chosen=keys.filter(x=>spot.has(x)).length,limit=1
      while(chosen>room4&&limit<1e3){limit*=1.25;chosen=keys.filter(x=>(spot.get(x)??0)>limit).length}
      const bits=new Uint32Array(Math.ceil(cut.length/32))
      let n=0
      keys.forEach((x,k)=>{if((spot.get(x)??0)>limit*(limit===1?.999:1)){bits[k>>5]|=1<<(k&31);n++}})
      if(!n)break
      // Middles get their place among the vertices in cutting order. Forget all but the old ones.
      levels.push({edges:cut.length,bits})
      mesh=cutLevel(mesh.vertices,mesh.indices,shortest,i=>(bits[i>>5]>>>(i&31)&1)===1)
    }
    const again=cutMesh(original.vertices,original.indices,{shortest,levels})
    if(again.vertices.length!==mesh.vertices.length)throw Error('Cuts do not repeat in '+name)
    for(const p of places)p.mesh=mesh
    sidecars.set(name,{hash:meshHash(original.vertices,original.indices),count:mesh.vertices.length/24,shortest,levels,places:[]})
    log(' ',name,places.length+'x',original.vertices.length/24,'->',mesh.vertices.length/24,'vertices')
  }
  scene=sceneOf(room,parts)
  // Passes of light: the lamps alone, then the light the walls return.
  const all=shared(Float32Array,6*scene.count);for(const p of parts)all.set(placePoints(p.mesh,p.matrix),6*p.base)
  const light=shared(Float32Array,5*scene.count)
  let values
  for(let pass=0;pass<=BOUNCES;pass++){
    values=await run('gather',{scene,points:all,light:pass?light:undefined,count:pass===BOUNCES?RAYS:96,flat:true},scene.count,10)
    if(pass)for(const p of parts){
      const n=p.mesh.vertices.length/24,part=values.subarray(10*p.base,10*(p.base+n))
      fillBuried(p.mesh,part,Float32Array.from({length:n},(_,i)=>part[10*i+9]))
      smooth(p.mesh,part)
    }
    for(let i=0;i<scene.count;i++)for(let k=0;k<5;k++)light[5*i+k]=values[10*i+k]
    log('  pass',pass)
  }
  const pack=(v,o,valid,to,at,turn)=>{
    let dir=[v[o+5],v[o+6],v[o+7]]
    if(turn)dir=turn(dir)
    encodeLight({rgb:[v[o],v[o+1],v[o+2]],dir,directed:v[o+8],panel:v[o+3],sky:v[o+4],valid},to,at)
  }
  for(const p of parts){
    if(!fixed.includes(p.name))continue
    const n=p.mesh.vertices.length/24,words=new Uint32Array(n*WORDS),m=p.matrix
    // Directions are kept in the mesh's own frame and turn with it.
    const back=d=>[0,1,2].map(k=>m[4*k]*d[0]+m[4*k+1]*d[1]+m[4*k+2]*d[2])
    for(let i=0;i<n;i++)pack(values,10*(p.base+i),1,words,WORDS*i,back)
    sidecars.get(p.name).places.push({room:roomIndex,matrix:p.matrix,light:words})
    let sum=0;for(let i=0;i<n;i++)sum+=values[10*(p.base+i)+1]
    report.push([room.id,p.name,(sum/n).toFixed(4)])
  }
  // The grid for the crew and everything that moves.
  const [nx,ny,nz]=gridSize(room),n=nx*ny*nz,points=shared(Float32Array,6*n)
  for(let z=0,i=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++,i++){points.set([room.min[0]+x*room.cell,room.min[1]+y*room.cell,room.min[2]+z*room.cell],6*i)}
  const grid=await run('gather',{scene,points,light,count:GRID_RAYS,flat:false},n,10)
  let good=Uint8Array.from({length:n},(_,i)=>grid[10*i+9]>.12?0:1)
  const valid=good.slice()
  const steps=[1,-1,nx,-nx,nx*ny,-nx*ny]
  for(let pass=0;pass<8;pass++){
    const next=good.slice()
    for(let i=0;i<n;i++)if(!good[i]){
      const from=steps.filter(s=>i+s>=0&&i+s<n&&good[i+s])
      if(!from.length)continue
      for(let k=0;k<9;k++)grid[10*i+k]=from.reduce((a,s)=>a+grid[10*(i+s)+k],0)/from.length
      next[i]=1
    }
    good=next
  }
  const words=new Uint32Array(3+3+n*WORDS)
  words.set([GRID_SIGNATURE,roomIndex,n,nx,ny,nz])
  const cells=new Uint32Array(n*WORDS)
  for(let i=0;i<n;i++)pack(grid,10*i,valid[i],cells,WORDS*i)
  words.set(cells,6)
  const file=gzipSync(Buffer.from(words.buffer),{level:9})
  writeFileSync(out+room.id+'.grid',file)
  log(' ',room.id+'.grid',nx,ny,nz,(file.length/1024).toFixed(0)+' KiB',valid.reduce((a,b)=>a+b,0)+' open')
}
// An assembly in two rooms would need both baked together.
for(const [name,s] of sidecars){
  const file=gzipSync(writeSidecar(s),{level:9})
  writeFileSync(out+name+'.light',file)
  log(name+'.light',s.count,'vertices',s.places.length,'places',(file.length/1024).toFixed(0)+' KiB')
}
const keep=new Set([...Object.values(placed).flat().map(n=>n+'.light'),...rooms.map(r=>r.id+'.grid')])
for(const f of readdirSync(out))if(!keep.has(f))unlinkSync(out+f)
for(const r of report)console.log(...r)
for(const w of pool)await w.terminate()
