import test from 'node:test'
import assert from 'node:assert/strict'
import {StaticSurface} from '../src/flight/staticSurface.ts'
import {SupportVolume} from '../src/flight/surfaceContact.ts'
import {M,V,X,Y,Z} from '../src/gpu/geometry.ts'

const near=(a:number,b:number,e=1e-8)=>assert(Math.abs(a-b)<e,a+' vs '+b)
const slab={vertices:[V(-1,0,-1),V(-1,0,1),V(1,0,1),V(1,0,-1)],index:[0,1,2,0,2,3]}

test('a local query filters remote geometry and takes the highest surface over the bed',()=>{
  const field=new StaticSurface((x,z)=>.1*x-.21*z)
  const top=field.add({matrix:M(2,.491,0).multiply(Z(.1))},slab)
  field.add({matrix:M(2,.343,0)},slab)
  const other=field.add({matrix:M(6,.9,0)},slab)
  field.add({matrix:M(-6,-.8,0)},slab)
  const close=field.nearby(2,0)
  assert(close.includes(top)&&!close.includes(other))
  const swept=field.nearby(2,0,6)
  assert.equal(new Set(swept).size,swept.length)
  assert(swept.includes(other))
  near(field.height(2.3,0),.491+.3*Math.tan(.1))
  near(field.height(-6,0),-.6)
  near(field.height(4,-9),2.29)
})

test('gravity-parallel support clips broad faces, thin tips and tilted end sections',()=>{
  const flat=new StaticSurface(()=>0)
  flat.add({matrix:M(0,.37,0)},slab)
  const shoe=new SupportVolume([[0,.042,-.04,.14,.076]])
  const small=new SupportVolume([[.03,.07,-.12,.12,.073]])
  near(shoe.limit(flat,M()),.37)
  near(small.limit(flat,M(0,1,0)),.34)
  near(shoe.limit(flat,M(0,-1,0).multiply(X(.2))),.37+.216*Math.sin(.2))
  near(shoe.limit(flat,M().multiply(Y(.921)).multiply(Z(-.317))),.37+.076*Math.sin(.317))
  assert.equal(shoe.limit(flat,M(1.12,0,0)), -Infinity)
  const tip=new StaticSurface(()=>0)
  tip.add({matrix:M(.02,.067,.1)},{
    vertices:[V(),V(-.009,-.024,.011),V(.009,-.024,.011)],index:[0,2,1]})
  const pressure={side:0,along:0}
  near(shoe.limit(tip,M(),0,pressure),.067)
  near(pressure.side,.02);near(pressure.along,.1)
  near(shoe.limit(tip,M(),.08),.08)
})


test('a raised side remains a collision face where the cap misses the obstacle',()=>{
  const surface=new StaticSurface(()=>-.2),t=.31
  const band=new SupportVolume([[0,.16,-.08,.08,.02]])
  // The point is underneath the side, outside the cap in projection.
  // Its 80 mm local height contributes cos(t) * 80 mm to the gap.
  const y=.08,reach=.10*Math.cos(t)+y*Math.sin(t)
  const side=new StaticSurface(()=>0)
  side.add({matrix:M(0,0,reach)},{
    vertices:[V(),V(-.001,-.001,.002),V(.001,-.001,.002)],index:[0,1,2]})
  near(band.limit(side,X(t)),.10*Math.sin(t)-y*Math.cos(t))
  near(band.limit(surface,X(t),.03),.03)
})
