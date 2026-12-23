import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray} from 'three'
import {V} from '../src/gpu/geometry.ts'
import {SightMesh} from './sight-line.ts'

test('the communications cap clears both eyes and brows on the packed face',()=>{
  // The cap is a mesh of its own over each man's head (models/heads.json).
  const suited=SightMesh.read('carrier')
  for(const name of ['Commander','Lander','Pilot'])for(const bare of [SightMesh.read('head'+name)])for(const side of [-1,1])for(let x=15;x<=51;x+=3){
    for(const y of [170,174,177,180,182,187,194,198]){
      const ray=new Ray(V(side*x/1000,y/1000,.3),V(0,0,-1))
      const face=bare.firstHit(ray),hit=suited.firstHit(ray)
      assert(face)
      assert(!hit||hit.z<face.z,'cap covers face at '+side*x+', '+y+' mm')
    }
  }
})

// AS11-37-5528, iris to iris taken as 63 mm: the two black microphones end 37 and 42 mm from the
// middle of Armstrong's mouth, at its corners and level with it. KSC-69PC-319 has them so from the side.
test('the microphones stop at the corners of the mouth and leave the lips bare',()=>{
  const suited=SightMesh.read('carrier'),mouth=111
  for(const name of ['Commander','Lander','Pilot'])for(const side of [-1,1]){
    const bare=SightMesh.read('head'+name)
    const over=(x:number,y:number)=>{
      const ray=new Ray(V(side*x/1000,y/1000,.3),V(0,0,-1)),face=bare.firstHit(ray)!,hit=suited.firstHit(ray)
      return hit&&hit.z>face.z?hit.z-face.z:0
    }
    for(let x=.5;x<=34;x+=1.5)for(let y=mouth-22;y<=mouth+22;y+=2)assert(!over(x,y),`${name}: a microphone hides his lip at ${side*x}, ${y} mm`)
    const front=over(42,mouth)
    assert(front>.004&&front<.024,`${name}: the microphone is ${(front*1000).toFixed(0)} mm proud of his cheek`)
  }
  // It does not go into a cheek on its way from the ear either.
  for(const name of ['Commander','Lander','Pilot']){
    const bare=SightMesh.read('head'+name)
    for(const p of suited.points)if(p.z>.06&&p.y<.13&&Math.abs(p.x)<.075){
      const face=bare.firstHit(new Ray(V(p.x,p.y,.3),V(0,0,-1)))
      assert(!face||p.z>face.z,`${name}: the boom is in his cheek at ${p.toArray().map(q=>(q*1000).toFixed(0))}`)
    }
  }
})
