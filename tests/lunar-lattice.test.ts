import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lunarCap,capGrids,capHalf} from '../src/world/regolith.ts'

// Run the shader's own ringStep. Its body is also valid JavaScript.
const body=/fn ringStep\([^)]*\)->f32\{([\s\S]*?)\n\}/.exec(readFileSync('src/gpu/lunar.wgsl','utf8'))![1]
const ringStep=Function('a','n','shift','const {min,max}=Math;'+body) as (a:number,n:number,shift:number)=>number

test('the lunar grids fit into each other wherever the spacecraft is',()=>{
  for(const small of [true,false]){
    const n=capHalf(small),{vertices,indices}=lunarCap(small)
    const p=new Float32Array(vertices.buffer)
    const cells=Array.from({length:capGrids},()=>[] as number[])
    for(let k=0;k<indices.length;k+=3)cells[p[6*indices[k]+1]%16].push(k)
    for(const shiftX of [-1,0,1])for(const shiftZ of [-1,0,1])for(const order of [0,1,capGrids-1]){
      // Count how often the two triangles of each lattice cell are drawn.
      const covered=new Uint8Array(4*n*n)
      for(const k of cells[order]){
        const t=[0,1,2].map(i=>{
          const at=6*indices[k+i]
          assert.equal(Math.floor(p[at+1]/16),n)
          return order?[ringStep(p[at],n,shiftX),ringStep(p[at+2],n,shiftZ)]:[p[at],p[at+2]]
        })
        const area=Math.abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[2][0]-t[0][0])*(t[1][1]-t[0][1]))
        if(!area)continue // closed spare column
        assert.equal(area,1)
        const x=Math.min(...t.map(q=>q[0])),z=Math.min(...t.map(q=>q[1]))
        covered[(z+n)*2*n+x+n]++
      }
      for(let z=-n;z<n;z++)for(let x=-n;x<n;x++){
        const hole=order>0&&x>=shiftX-n/2&&x<shiftX+n/2&&z>=shiftZ-n/2&&z<shiftZ+n/2
        assert.equal(covered[(z+n)*2*n+x+n],hole?0:2,`cell ${x},${z} of grid ${order}`)
      }
    }
  }
})
