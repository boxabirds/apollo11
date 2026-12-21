import {test} from 'node:test'
import assert from 'node:assert/strict'
import {regolith} from '../src/world/regolith.ts'

const n=1024,field=regolith(n)
const at=(x:number,z:number)=>4*((x+n)%n+(z+n)%n*n)
const elevation=(x:number,z:number)=>12*(field[at(x,z)+2]/255-.5)

test('grain heights and normals agree on both axes, including the periodic seams',()=>{
  let clipped=0,worst=0
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=at(x,z)
    if(!field[i+2]||field[i+2]===255)clipped++
    const h=(dx:number,dz:number)=>elevation(x+dx,z+dz)
    for(const [k,d] of [[0,h(-1,0)-h(1,0)],[1,h(0,-1)-h(0,1)]]){
      const heightNormal=Math.min(1,Math.max(0,.5+.46*d))
      worst=Math.max(worst,Math.abs(heightNormal-field[i+k]/255))
    }
  }
  assert(clipped<field.length*.0002,String(clipped))
  assert(worst<1/255+.00001,String(worst))
})

test('the same clods throw short shadows under high light and longer shadows under low light',()=>{
  function blocked(slope:number){
    let count=0
    for(let z=0;z<n;z+=3)for(let x=0;x<n;x+=3){
      const h=elevation(x,z)
      for(let d=1;d<=12;d++)if(elevation(x-d,z)>h+.021+slope*d){
        count++
        break
      }
    }
    return count
  }
  const low=blocked(.26),high=blocked(1.2)
  assert(low>1100&&low<22000&&low>4*high,[low,high].join(','))
})
