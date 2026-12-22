// EVA equipment. The Early Apollo Scientific Experiments Package was
// hand-carried. Its two experiments have their own independent base frames.
import * as bulk from './bulkTools.mjs'
import * as equipment from './equipment.mjs'
import * as sampling from './sampling.mjs'
import {instruments} from './instruments.mjs'
import {dressed,fieldMetal} from './kit.mjs'
// Irregular, angular fracture profiles. Each shape is an independent
// watertight Sculta loft, with the lower facets buried below the soil. These
// three are what boots and tools meet (scripts/rock-shapes.mjs) and what is
// drawn far off. Changing them moves every step the crew take over a rock.
function sections(seed){
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const n=7+Math.floor(rand()*5)
  const basal=Array.from({length:n},(_,j)=>{
    const a=(j+.4*rand())/n*2*Math.PI
    const r=.58+.53*rand()
    return [Math.sin(a)*r,Math.cos(a)*r]
  })
  const layers=[[-.53,.51],[-.16,.98],[.21,1],[.57,.77],[.76,.38]].map(([y,w],j)=>{
    const offset=.23*rand()-.069
    return [y,basal.map(([x,z])=>[x*w*(.84+.33*rand())+offset+.04*j,z*w*(.9+.25*rand())+offset])]
  })
  return layers
}
const lithic=seed=>d=>d.loft('lunarRock',sections(seed))
// The same stone as seen close to: broken by a few flat fractures, its
// shoulders worn round, and never outside the shape that boots meet nor more
// than 'most' of its radius inside, so soles still rest on what is drawn.
const most=.2
function worn(seed,variant,{planes,wear}){
  return d=>{
    const layers=sections(seed),n=layers[0][1].length
    let state=(seed*31+variant*7919)>>>0
    const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
    for(let i=0;i<4;i++)rand()
    const cuts=Array.from({length:planes},()=>{
      const y=1.3*rand()-.3,a=2*Math.PI*rand(),r=Math.sqrt(Math.max(.05,1-y*y))
      return {n:[Math.sin(a)*r,y,Math.cos(a)*r],at:.62+.26*rand()}
    })
    const top=layers.at(-1)[0],low=layers[0][0],sides=12
    // A seam down every corner of the outer shape, or the corner is cut off
    // however little is worn away. The rest split the longest edges. A seam is
    // a corner and how far it lies toward the next.
    const middle=layers[2][1],seams=middle.map((_,j)=>[j,0]),cut=new Set()
    const edge=j=>Math.hypot(middle[(j+1)%n][0]-middle[j][0],middle[(j+1)%n][1]-middle[j][1])
    for(const j of middle.map((_,j)=>j).sort((a,b)=>edge(b)-edge(a)).slice(0,sides-n))cut.add(j)
    for(const j of cut)seams.push([j,.35+.3*rand()])
    seams.sort((a,b)=>a[0]+a[1]-b[0]-b[1])
    // Through every ring of the outer shape, for the same reason.
    d.loft('lunarRock',[0,.287,.574,.72,.853,.95,1].map(level=>{
      const y=low+level*(top-low),dome=1-most*Math.max(0,(level-.6)/.4)**2
      const k=Math.max(0,Math.min(layers.length-2,layers.findLastIndex(([h])=>h<=y)))
      const [lo,a]=layers[k],[hi,b]=layers[k+1],t=(y-lo)/(hi-lo)
      const ring=a.map(([x,z],j)=>[x+t*(b[j][0]-x),z+t*(b[j][1]-z)])
      return [y,seams.map(([j,u])=>{
        const [ax,az]=ring[j],[bx,bz]=ring[(j+1)%n],px=ax+u*(bx-ax),pz=az+u*(bz-az)
        let sum=1
        for(const {n:[x,h,z],at} of cuts)sum+=Math.max(0,(x*px+h*(y+.1)+z*pz)/at)**wear
        const inner=Math.max(1-most,Math.min(dome,sum**(-1/wear)))
        return [px*inner,pz*inner]
      })]
    }))
  }
}
/** Three looks to each kind. */
const looks=Object.fromEntries([['basalt',709,{planes:9,wear:15}],['breccia',1331,{planes:7,wear:7}],['scoria',5917,{planes:12,wear:10}]]
  .flatMap(([kind,seed,style])=>[1,2,3].map(k=>[kind+k,worn(seed,k,style)])))
export const surface={...dressed(fieldMetal,{...bulk,...equipment,...sampling,...instruments}),basalt:lithic(709),breccia:lithic(1331),scoria:lithic(5917),...looks}
