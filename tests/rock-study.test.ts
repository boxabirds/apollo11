import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Ray} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Hardware,hardwareFor} from '../src/learn/hardware.ts'
import {Caliper} from '../src/learn/caliper.ts'
import {SightMesh} from './sight-line.ts'

test('the caliper measures in three dimensions through pan, tilt, aspect and zoom changes',()=>{
  const viewer=new Hardware(...hardwareFor('sample-10072'))
  const f=new Frame(new Map()),ruler=new Caliper()
  f.draw=()=>{}
  ruler.mark([-.006,0,0])
  assert.equal(ruler.length,undefined)
  ruler.mark([-.003,.004,.012])
  for(const aspect of [.46,1,1.65,2.17]){
    viewer.yaw=.2;viewer.pitch=-.1;viewer.zoom=aspect;viewer.panX=.1;viewer.panY=-.08
    viewer.draw(f,aspect)
    assert(Math.abs(ruler.length! - 13)<1e-6)
    const pair=ruler.project(f.cam)!
    const positions=[V(-.006,0,0),V(-.003,.004,.012)]
    for(const [i,mark] of [pair.a,pair.b!].entries()){
      const point=positions[i].applyMatrix4(f.cam.vp)
      assert(Math.abs(parseFloat(mark.x)-(point.x+1)*50)<1e-4)
      assert(Math.abs(parseFloat(mark.y)-(1-point.y)*50)<1e-4)
    }
  }
  ruler.mark([0,0,0])
  assert.equal(ruler.length,undefined)
  assert(!ruler.project(f.cam)?.b)
})

test('the specimen keeps its dimensions, fits in the study and has a real cavity under the lamp',()=>{
  const f=new Frame(new Map())
  let drawn=0
  f.draw=(id,m)=>{
    assert.equal(id,'sample10072')
    assert(m.equals(m.clone().identity()))
    drawn++
  }
  const viewer=new Hardware(...hardwareFor('sample-10072'))
  const rock=SightMesh.read('sample10072')
  const size=new Box3().setFromPoints(rock.points).getSize(V()).multiplyScalar(1000)
  assert(size.distanceTo(V(80,40,100))<.25)
  for(const [i,view] of viewer.shots.entries())for(const aspect of [.46,1.12,2.18]){
    viewer.setView(i,false)
    viewer.lampAngle=[0,22,48,87][i]
    viewer.draw(f,aspect)
    const c=f.cam
    assert(Math.abs(c.forward.clone().negate().angleTo(f.sun)*180/Math.PI-viewer.lampAngle)<1e-5)
    const centre=rock.firstHit(new Ray(c.eye,c.forward))
    assert(centre)
    if(view.name==='Cavity'){
      assert(Math.hypot(centre.x+.011,centre.z-.007)<.0015)
      assert(centre.y<.015,'the ray should hit the floor below the rim')
    }else{
      for(const p of rock.points){
        const q=c.ndc(p)
        assert(Math.abs(q.x)<.88&&Math.abs(q.y)<.83&&q.z>0&&q.z<1,view.name+' crops the specimen')
      }
    }
  }
  assert.equal(drawn,viewer.shots.length*3)
})

test('the packed specimen encloses its Sculta volume through all of the pore cuts',()=>{
  // Weld coincident positions across the separate smooth-normal groups.
  // Sculta can report a closed source solid even if the export removed
  // very small triangles. Measure what the player actually sees.
  const rock=SightMesh.read('sample10072')
  const welded=new Map<string,number>(),edges=new Map<number,number>()
  const vertex=(p:ReturnType<typeof V>)=>{
    const key=p.toArray().join(',')
    if(!welded.has(key))welded.set(key,welded.size)
    return welded.get(key)!
  }
  let volume=0
  const cross=V(),n=rock.points.length
  rock.forEachFace((a,b,c)=>{
    const ids=[vertex(a),vertex(b),vertex(c)]
    for(let i=0;i<3;i++){
      const u=ids[i],v=ids[(i+1)%3]
      assert.notEqual(u,v)
      const key=Math.min(u,v)*n+Math.max(u,v)
      const side=u<v?1:2
      const old=edges.get(key)??0
      assert.equal(old&side,0,'two faces traverse an edge in the same direction')
      edges.set(key,old|side)
    }
    volume+=a.dot(cross.crossVectors(b,c))/6
  })
  for(const mask of edges.values())assert.equal(mask,3,'open edge after GLB export')
  // Sculta reports 149565.39464 mm³ in the higher precision source.
  assert(Math.abs(volume*1e9-149565.39464)<.01)
})
