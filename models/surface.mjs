// EVA equipment. The Early Apollo Scientific Experiments Package was
// hand-carried. Its two experiments have their own independent base frames.
import * as bulk from './bulkTools.mjs'
import * as equipment from './equipment.mjs'
import * as sampling from './sampling.mjs'
import {instruments} from './instruments.mjs'
// Irregular, angular fracture profiles. Each shape is an independent
// watertight Sculta loft, with the lower facets buried below the soil.
function lithic(seed){
  return d=>{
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
    d.loft('lunarRock',layers)
  }
}
export const surface={...bulk,...equipment,...sampling,...instruments,basalt:lithic(709),breccia:lithic(1331),scoria:lithic(5917)}
