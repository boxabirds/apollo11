import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {moonShadows} from '../src/gpu/moonShadows.ts'

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const sun=v(-.94564,.25372,-.20342).normalize()
const origin=v(3.645,.24,3.33)
const zrange=410
const eps=1e-6

test('Eagle, the TV, both walkers and Little West remain in sunlight coverage on either side of the site',()=>{
  for(const dim of [1024,2048])for(const focus of [v(),v(-66,0,-5),v(-1,1,-31),v(5,1,17)]){
    const tiles=moonShadows(focus,sun,zrange,dim)
    const wide=tiles.at(-1)!
    for(const target of [v(),v(0,7),v(5,1,17),v(-1,2,-31),v(-66,-5,-5),v(27,.2,5)]){
      const p=target.applyMatrix4(wide.vp)
      assert(Math.max(Math.abs(p.x),Math.abs(p.y))<.94&&p.z>0&&p.z<1)
    }
    assert(tiles[0].pitch<=.005*2048/dim)
    assert(tiles.at(-1)!.y+wide.height===2*dim)
  }
})

test('each atlas slice projects the same ray at the same depth, including across a blend',()=>{
  for(const dim of [1024,2048]){
    const tiles=moonShadows(origin,sun,zrange,dim)
    let bottom=0
    for(const {vp,transform:[x,y,dx,dy],height,y:top,pitch} of tiles){
      assert.equal(top,bottom)
      bottom+=height
      for(let k=-60;k<=60;k+=.37){
        const p=v(k*.13,Math.sin(k)*4,k)
        const q=p.clone().applyMatrix4(tiles[0].vp)
        const hit=p.clone().applyMatrix4(vp)
        assert(Math.abs(hit.x-q.x*x-dx)<eps&&Math.abs(hit.y-q.y*y-dy)<eps&&Math.abs(hit.z-q.z)<eps)
        const along=p.addScaledVector(sun,7).applyMatrix4(vp)
        assert(Math.hypot(along.x-hit.x,along.y-hit.y)<eps&&along.z<hit.z)
        assert(Math.abs((hit.z-along.z)*(zrange-.05)-7)<eps)
      }
      assert(Math.abs(vp.elements[0]**2+vp.elements[4]**2+vp.elements[8]**2-(2/(pitch*dim))**2)<eps)
    }
  }
})

test('a walking subject changes the raster only by whole shadow texels',()=>{
  for(const dim of [1024,2048]){
    const base=moonShadows(origin,sun,zrange,dim)
    for(let i=0;i<201;i++){
      const tiles=moonShadows(origin.clone().add(v(i*.0007,0,-i*.0013)),sun,zrange,dim)
      for(const [id,t] of tiles.entries()){
        const delta=v().applyMatrix4(t.vp).sub(v().applyMatrix4(base[id].vp))
        for(const n of [delta.x*dim*.5,delta.y*t.height*.5])assert(Math.abs(n-Math.round(n))<eps)
      }
    }
  }
})
