import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {Visibility} from '../src/gpu/visibility.ts'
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

test('a wider strip omits only casters fully covered by the finer light grid, clear of the whole filter',()=>{
  const clip=new Visibility(),instances=new Float32Array(24)
  const box={x:0,y:0,z:0,dx:.09,dy:.11,dz:.12}
  const m=instances
  m[0]=m[5]=m[10]=m[15]=1
  for(const dim of [1024,2048]){
    const tiles=moonShadows(origin,sun,zrange,dim)
    for(const [i,tile] of tiles.entries()){
      clip.set(tile.vp,tile.covered)
      m.set(origin.toArray(),12)
      assert.equal(clip.visible(box,m,0),i===0)
      if(!i)continue
      const near=tiles[i-1],inv=near.vp.clone().invert()
      for(const sign of [-1,1])for(const axis of ['x','y'] as const){
        const y=axis==='y'
        const limit=.78-6*tile.pitch/(near.pitch*(y?near.height:dim)/2)
        for(let k=-40;k<=20;k++){
          const q=v(0,0,.5)
          q[axis]=sign*(limit+k*.005)
          m.set(q.applyMatrix4(inv).toArray(),12)
          if(clip.visible(box,m,0))continue
          for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
            const p=v(m[12]+x*box.dx,m[13]+y*box.dy,m[14]+z*box.dz).applyMatrix4(near.vp)
            assert.ok(Math.abs(p[axis])<limit,'missing caster at blend')
          }
        }
      }
      m.set(origin.toArray(),12)
      m[17]=103
      assert.ok(clip.visible(box,m,0),'unbounded skinned geometry')
      m[17]=0
      clip.set(tile.vp)
      assert.ok(clip.visible(box,m,0),'normal camera inherited the shadow exclusion')
    }
  }
})
