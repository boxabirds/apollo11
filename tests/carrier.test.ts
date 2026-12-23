import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray} from 'three'
import {M,V} from '../src/gpu/geometry.ts'
import {goldVisorAt} from '../src/world/visor.ts'
import {SightMesh} from './sight-line.ts'

const {cap:form,capAt,capFits,capReach}=await import(new URL('../models/pressure.mjs',import.meta.url).href)
const capOf=new Map([['Commander','carrier'],['Lander','carrierLander'],['Pilot','carrierPilot']].map(([name,id])=>[name,SightMesh.read(id)] as const))
const crew=[...capOf.keys()],fitOf=(name:string)=>capFits[name.toLowerCase()]

test('the communications cap clears both eyes and brows on the packed face',()=>{
  // Every man has a cap of his own over his head (models/heads.json).
  for(const [name,suited] of capOf)for(const bare of [SightMesh.read('head'+name)])for(const side of [-1,1])for(let x=15;x<=51;x+=3){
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
  const mouth=111
  for(const [name,suited] of capOf)for(const side of [-1,1]){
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
  for(const [name,suited] of capOf){
    const bare=SightMesh.read('head'+name)
    for(const p of suited.points)if(p.z>.06&&p.y<.13&&Math.abs(p.x)<.075){
      const face=bare.firstHit(new Ray(V(p.x,p.y,.3),V(0,0,-1)))
      assert(!face||p.z>face.z,`${name}: the boom is in his cheek at ${p.toArray().map(q=>(q*1000).toFixed(0))}`)
    }
  }
})

// How far down the forehead each man wore it, from the brow to the middle of the white edge over
// brow to base of nose, read by eye on photographs: Armstrong 1.38 to 1.41 (6900844, 69PC-377), Aldrin
// .70 to .84 (69pc-362, 69pc-365, 6900843), Collins .71 to .94 (S69-38317, 6900845).
const worn={Commander:[1.25,1.45],Lander:[.68,.85],Pilot:[.75,.97]} as Record<string,number[]>
const brow={Commander:.1895,Lander:.187,Pilot:.188} as Record<string,number> // m, the middle of the eyebrows
const noseBase=.131
test('each man wears the cap as far down his forehead as in his photographs',()=>{
  for(const [name,cap] of capOf){
    const bare=SightMesh.read('head'+name),ahead=(mesh:SightMesh,x:number,y:number)=>mesh.firstHit(new Ray(V(x,y,.3),V(0,0,-1)))?.z??-1
    let edge=brow[name];while(edge<.3&&ahead(cap,0,edge)<ahead(bare,0,edge))edge+=.0005
    const ratio=(edge-brow[name])/(brow[name]-noseBase),[least,most]=worn[name]
    assert(ratio>least&&ratio<most,`${name}: the edge is ${ratio.toFixed(2)} of brow to nose above his brow`)
    // Below its edge, from one temple to the other, the forehead is bare.
    for(let x=-30;x<=30;x+=6)for(let y=brow[name]+.006;y<edge-.016;y+=.005)
      assert(ahead(cap,x/1000,y)<ahead(bare,x/1000,y),`${name}: the cap covers his forehead at ${x}, ${(y*1000).toFixed(0)} mm`)
    // KSC-69PC-347: beside the face the cloth shows about a quarter of the face's breadth, so
    // its outside is some 110 mm from the middle (estimate). The old cups reached 132 mm.
    for(const p of cap.points)assert(Math.abs(p.x)<.118,name+': the cap is '+(p.x*1000).toFixed(0)+' mm wide of the middle')
  }
})
// Degrees out from the ear. Nearer, the earphones hold the cloth well off the head (6900844).
const overEar=52
test('no head comes through the cap, and the cap keeps close to it',()=>{
  const middle=V(...form.centre as [number,number,number]),far=.4
  for(const [name,cap] of capOf){
    const bare=SightMesh.read('head'+name),fit=fitOf(name),snug:number[]=[]
    // Every place of the cloth but the last twentieth, which turns in to the skin.
    const places=[-1,1].flatMap(k=>Array.from({length:48},(_,i)=>7.5*i).flatMap(round=>[.2,.4,.6,.75,.9,.95].map(u=>[k,round,u*capReach(round,fit)])))
    for(let round=fit.front+fit.dip+3;round<form.back;round+=6)for(const off of [0,8,16])places.push([1,round,90-off],[-1,round,90-off])
    for(const [k,round,out] of places){
      const way=V(...capAt(k,round,out,0,fit) as [number,number,number]).sub(middle).normalize()
      const ray=new Ray(middle.clone().addScaledVector(way,far),way.clone().negate()),cloth=cap.firstHit(ray)!,skin=bare.firstHit(ray)!
      const gap=cloth.distanceTo(middle)-skin.distanceTo(middle)
      assert(gap>0,`${name} comes ${(-gap*1000).toFixed(1)} mm through the cap ${round} round and ${out.toFixed(0)} out from the ear`)
      if(out>overEar)snug.push(gap)
    }
    snug.sort((a,b)=>a-b)
    assert(snug[snug.length>>1]<.018,`${name}: away from the earphones the cloth stands ${(snug[snug.length>>1]*1000).toFixed(1)} mm off the head`)
  }
})
test('the cap clears the bubble and the visor assembly as the head turns in them',()=>{
  // Inside faces of models/pressure.mjs bubble (less 2 mm of shell) and of the black liner of models/leva.mjs.
  const shells=[{at:V(0,.149,.019),half:V(.184,.197,.209)},{at:V(0,.161,.018),half:V(.144,.154,.161)}]
  for(const [name,cap] of capOf)for(const [i,{at,half}] of shells.entries())for(const p of cap.points){
    if(p.y<.07)continue // the wires and the strap go on down into the ring
    const q=p.clone().sub(at).divide(half).length()
    assert(q<1,name+': '+(i?'visor assembly':'bubble')+' touched at '+p.toArray().map(x=>(x*1000).toFixed(0)))
  }
})
test('the cap clears the open helmet, and the gold visor as it turns up over it',()=>{
  const middle=V(0,.162,.021)
  for(const suited of capOf.values()){
    const cap=suited.points.filter(p=>p.y>.07)
    const clear=(name:string,at=M())=>{
      const shell=SightMesh.read(name),inverse=at.clone().invert()
      for(const p of cap){
        const way=p.clone().sub(middle),far=way.length()
        const hit=shell.firstHit(new Ray(middle.clone(),way.normalize()).applyMatrix4(inverse))?.applyMatrix4(at)
        assert(!hit||hit.distanceTo(middle)>far,name+' touched at '+p.toArray().map(x=>(x*1000).toFixed(0)))
      }
    }
    clear('openHelmet');clear('clearVisor')
    for(const up of [0,.5,.75,1])clear('goldVisor',goldVisorAt(M(),up))
  }
})
test('the chin strap goes under every jaw and through none',()=>{
  const strap=(p:{y:number,z:number})=>p.y<.085&&p.z>.02&&p.z<.07
  for(const [name,cap] of capOf){
    assert(cap.points.filter(strap).length>20,'no strap')
    const bare=SightMesh.read('head'+name)
    for(const p of cap.points.filter(strap)){
      const jaw=bare.firstHit(new Ray(V(p.x,.02,p.z),V(0,1,0)))
      assert(!jaw||p.y<jaw.y,`${name}: the strap is in his jaw at ${p.toArray().map(q=>(q*1000).toFixed(0))}, under ${(jaw!.y*1000).toFixed(0)}`)
    }
  }
})
test('the loose end of the chin strap is a strip of webbing from in front, not an edge, and hangs clear of the neck',()=>{
  // 6900844: it hangs on his left, its flat side showing. Edge-on it was a dark line down his neck.
  for(const [name,cap] of capOf){
    const bare=SightMesh.read('head'+name),end=(p:{x:number,y:number,z:number})=>p.x>.036&&p.y>.02&&p.y<.05&&p.z>.02
    for(const y of [.034,.039]){
      const seen:number[]=[]
      for(let x=.036;x<.07;x+=.0005){
        const hit=cap.firstHit(new Ray(V(x,y,.3),V(0,0,-1)))
        if(hit&&hit.z>.02)seen.push(x)
      }
      assert(seen.length*.0005>.006,`${name}: it shows ${(seen.length*.5).toFixed(1)} mm at ${y*1000} mm`)
    }
    for(const p of cap.points.filter(end)){
      const out=V(p.x,0,p.z).normalize(),skin=bare.firstHit(new Ray(V(0,p.y,0).addScaledVector(out,.3),out.clone().negate()))!
      assert(Math.hypot(p.x,p.z)>Math.hypot(skin.x,skin.z)+.002,name+': it is in his neck')
    }
  }
})
