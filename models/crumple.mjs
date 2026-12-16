// Crumpled blanket relief, one tile that repeats in both directions. Used
// twice: scripts/foil.mjs bakes it into the shading map, and the blanket
// meshes are displaced by it, so folds on the silhouette match the surface.
// A fold is a cusp ridge or valley along a tapered line. The film is tied at
// its fasteners, so long folds run mostly one way (the tile's u axis), as in
// AS11-40-5868 and 5927. Heights are relative: the largest fold is about 1.
let seed=20261216
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const folds=[]
function scatter(count,[l0,l1],[w0,w1],amp,along){
  for(let i=0;i<count;i++){
    // `along` of the folds lie within about 25° of the u axis.
    const a=rand()<along?(rand()-.5)*.9:rand()*Math.PI
    const len=l0+(l1-l0)*rand(),k=amp*(.45+.55*rand())*(rand()<.5?-1:1)
    folds.push([rand(),rand(),Math.cos(a),Math.sin(a),1/(len*len),1/(w0+(w1-w0)*rand()),k,len])
  }
}
// A fold must die away within half a tile or the repeat would show.
scatter(46,[.12,.19],[.02,.045],1,.8)
scatter(150,[.05,.12],[.008,.02],.42,.6)
scatter(420,[.018,.05],[.005,.011],.1,.35)
const bulges=Array.from({length:18},()=>[rand(),rand(),1/(.08+.09*rand())**2,(rand()-.5)*1.1])
const wrap=x=>x-Math.round(x)
/** Relative height at tile coordinates (u, v), period 1. */
export function crumple(u,v){
  let h=0
  for(const [x,y,c,s,taper,sharp,k,len] of folds){
    const dx=wrap(u-x),dy=wrap(v-y),t=dx*c+dy*s
    if(Math.abs(t)>2.6*len)continue
    const d=Math.abs(dy*c-dx*s)*sharp
    if(d>7)continue
    h+=k*Math.exp(-d-t*t*taper)
  }
  for(const [x,y,r,k] of bulges){
    const dx=wrap(u-x),dy=wrap(v-y)
    h+=k*Math.exp(-(dx*dx+dy*dy)*r)
  }
  return h
}
