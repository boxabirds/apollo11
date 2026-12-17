// The crumpled film on Eagle, one tile that repeats in both directions. Used
// twice: scripts/foil.mjs bakes its slopes into the shading map, and the
// blanket meshes are displaced by it, so silhouette and reflections agree.
//
// Thin film cannot stretch, so it takes a load by breaking into nearly flat
// facets that meet at sharp creases. In AS11-40-5864 the facets behind the
// ladder are a hand wide, and narrow pleats fan out from the places where the
// film is tied. The tile is therefore a net of triangles over scattered
// points, with fans round the ties. Each facet bends a little, as real ones
// do, so a reflection curves across it. All lengths are in metres.
let seed=19690720
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const between=(a,b)=>a+(b-a)*rand()

/** Side of the tile. */
export const tile=1.8
const facets=[.07,.21]    // spacing of the broad facets: a hand, more or less
const facetRise=.19       // how far their corners stand in or out, over the spacing
// Where the film is tied, and which way its pleats run from there (degrees).
const ties=[[.3,.16,75],[1.25,.5,200],[.72,1.0,110],[1.6,1.22,20],[.3,1.5,300],[1.05,1.6,80],[.1,.8,0]]
const fanSpread=200,fanRise=.015
const dent=.04,dentRise=.0007 // finger-wide creases, in patches only
const belly=.006          // how far the middle of a facet bulges
const sagRise=.008         // slow billow between the ties
const bow=.035             // how far creases wander from straight
const softFold=4.5           // grid cells a fold is rounded over where the film is slack

const wrap=d=>d-tile*Math.round(d/tile)
/** A smooth random field from 0 to 1 that repeats with the tile. */
function patches(waves){
  const set=Array.from({length:9},()=>[Math.round(between(-waves,waves)),Math.round(between(-waves,waves)),rand()*7,between(.5,1)])
  const total=set.reduce((s,w)=>s+w[3]**2,0)
  return (x,y)=>Math.min(1,Math.max(0,.5+.45*set.reduce((s,[a,b,c,k])=>s+k*Math.sin(2*Math.PI*(a*x+b*y)/tile+c),0)/Math.sqrt(total/2)))
}
/** Scatter points no closer than `gap` there, keeping clear of those given. */
function scatter(gap,rise,clear=()=>false){
  const out=[]
  for(let misses=0;misses<900;){
    const x=rand()*tile,y=rand()*tile,g=gap(x,y)
    if(clear(x,y)||out.some(p=>Math.hypot(wrap(p[0]-x),wrap(p[1]-y))<g)){misses++;continue}
    misses=0
    out.push([x,y,rise*g*between(-1,1)])
  }
  return out
}
/** Delaunay triangles of points repeated round the tile (Bowyer-Watson). */
function net(points){
  const margin=.9,all=[]
  for(const [x,y,h] of points)for(const i of [-1,0,1])for(const j of [-1,0,1]){
    const a=x+i*tile,b=y+j*tile
    if(a>-margin&&a<tile+margin&&b>-margin&&b<tile+margin)all.push([a,b,h])
  }
  const n=all.length,far=40
  const p=[...all,[-far,-far,0],[far,-far,0],[0,far,0]]
  const make=(a,b,c)=>{
    const [ax,ay]=p[a],bx=p[b][0]-ax,by=p[b][1]-ay,cx=p[c][0]-ax,cy=p[c][1]-ay,d=2*(bx*cy-by*cx)
    const x=(cy*(bx*bx+by*by)-by*(cx*cx+cy*cy))/d,y=(bx*(cx*cx+cy*cy)-cx*(bx*bx+by*by))/d
    return {v:[a,b,c],x:ax+x,y:ay+y,r:x*x+y*y}
  }
  let mesh=[make(n,n+1,n+2)]
  for(let i=0;i<n;i++){
    const [x,y]=p[i],edges=new Map(),keep=[]
    for(const t of mesh){
      if((t.x-x)**2+(t.y-y)**2>=t.r){keep.push(t);continue}
      for(let k=0;k<3;k++){
        const a=t.v[k],b=t.v[(k+1)%3],key=Math.min(a,b)*65536+Math.max(a,b)
        if(edges.has(key))edges.delete(key)
        else edges.set(key,[a,b])
      }
    }
    for(const [a,b] of edges.values())keep.push(make(a,b,i))
    mesh=keep
  }
  return mesh.filter(t=>t.v.every(v=>v<n)).map(t=>t.v.map(v=>p[v]))
}
const cells=1024
/** Add a net to the height grid, each facet bulged by up to `bulge`. */
function lay(grid,triangles,bulge,weight=()=>1){
  for(const [a,b,c] of triangles){
    const d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    const size=Math.sqrt(Math.abs(d)/2)/.15,swell=27*bulge*Math.min(1.4,size)*between(-1,1)
    const at=v=>v*cells/tile-.5,lo=k=>Math.max(0,Math.ceil(at(Math.min(a[k],b[k],c[k])))),hi=k=>Math.min(cells-1,Math.floor(at(Math.max(a[k],b[k],c[k]))))
    for(let j=lo(1);j<=hi(1);j++)for(let i=lo(0);i<=hi(0);i++){
      const x=(i+.5)*tile/cells,y=(j+.5)*tile/cells
      const u=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/d,v=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/d,w=1-u-v
      // Half open, so an edge belongs to one facet only.
      if(u<0||v<0||w<=0)continue
      grid[j*cells+i]=(w*a[2]+u*b[2]+v*c[2]+swell*u*v*w)*weight(x,y)
    }
  }
}
function build(){
  const pleats=[]
  const fans=ties.map(([x,y,way])=>{
    const count=Math.round(between(12,17)),arms=[]
    pleats.push([x,y,-.012])
    for(let k=0;k<count;k++){
      // A pleat is a ridge or a valley in turn, opening and flattening outwards.
      const a=(way+fanSpread*((k+between(-.35,.35))/(count-1)-.5))*Math.PI/180,side=k%2?1:-1,reach=between(.1,.36)
      for(const [r,h] of [[.22,.35],[.6,.9],[1,.8]]){
        const d=reach*r
        pleats.push([(x+d*Math.cos(a)+tile)%tile,(y+d*Math.sin(a)+tile)%tile,side*h*fanRise*between(.4,1.2)])
      }
      arms.push([x+reach*.6*Math.cos(a),y+reach*.6*Math.sin(a),reach*.5])
    }
    return arms
  }).flat()
  const inFan=(x,y)=>fans.some(([a,b,r])=>Math.hypot(wrap(x-a),wrap(y-b))<r)
  const coarse=patches(2),slack=patches(3),bowX=patches(3),bowY=patches(3)
  const broad=new Float64Array(cells*cells),fine=new Float64Array(cells*cells)
  lay(broad,net([...pleats,...scatter((x,y)=>facets[0]+(facets[1]-facets[0])*coarse(x,y),facetRise,inFan)]),belly)
  // Only some of the film is crushed small. The rest stays a clean mirror.
  const crushed=Array.from({length:15},()=>[rand()*tile,rand()*tile,between(.1,.24)])
  lay(fine,net(scatter(()=>dent,dentRise/dent)),dentRise*.6,(x,y)=>Math.min(1,.12+crushed.reduce((s,[a,b,r])=>s+Math.exp(-(wrap(x-a)**2+wrap(y-b)**2)/(r*r)),0)))
  const billow=Array.from({length:14},()=>[rand()*tile,rand()*tile,between(.2,.34),sagRise*between(-1,1)])
  const bent=(x,y)=>sample(broad,x/tile,y/tile),sharp=new Float64Array(cells*cells)
  let mean=0
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
    const x=(i+.5)*tile/cells,y=(j+.5)*tile/cells
    let h=fine[j*cells+i]+bent(x+bow*(bowX(x,y)-.5),y+bow*(bowY(x,y)-.5))
    for(const [a,b,r,k] of billow)h+=k*Math.exp(-(wrap(x-a)**2+wrap(y-b)**2)/(r*r))
    sharp[j*cells+i]=h;mean+=h
  }
  mean/=cells*cells
  // A crease has a radius: film folds over about 2 mm, not over nothing.
  // Where the film is slack it rolls over instead of creasing.
  const crisp=blur(sharp,1.1),rolled=blur(sharp,softFold)
  return crisp.map((h,k)=>{
    const s=.9*slack((k%cells+.5)*tile/cells,(Math.floor(k/cells)+.5)*tile/cells),loose=s*s*(3-2*s)
    return h+(rolled[k]-h)*loose-mean
  })
}
function blur(from,width){
  const reach=Math.ceil(2.5*width),kernel=Array.from({length:2*reach+1},(_,k)=>Math.exp(-.5*((k-reach)/width)**2)),sum=kernel.reduce((a,b)=>a+b)
  for(const step of [1,cells]){
    const to=new Float64Array(cells*cells)
    for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
      let h=0
      for(let k=-reach;k<=reach;k++)h+=kernel[k+reach]*(step===1?from[j*cells+(i+k+cells)%cells]:from[(j+k+cells)%cells*cells+i])
      to[j*cells+i]=h/sum
    }
    from=to
  }
  return from
}
function sample(grid,u,v){
  const x=(u-Math.floor(u))*cells-.5,y=(v-Math.floor(v))*cells-.5,i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j
  const at=(i,j)=>grid[(j+cells)%cells*cells+(i+cells)%cells]
  return (at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t
}
const heights=build()
/** Height in metres at tile coordinates (u, v), period 1. */
export const crumple=(u,v)=>sample(heights,u,v)
