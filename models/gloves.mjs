// EVA outer glove. See EMU Handbook CSD-A-789 §2.3.1.6 and NASM
// A19730040002. Left-hand rest geometry in metres, thumb toward -X,
// palm toward +Z. A single indexed mesh carries the skin through every
// grip. The close and distant versions use the same pivots.
import {arc,finishes} from './kit.mjs'
import shape from '../src/data/glove.json' with {type:'json'}

Object.assign(finishes,{
  glvPalm:['958c82',63],glvWelts:['ab9f91',63],glvBinding:['787069',63],
  glvGauntlet:['f1efe8',65],glvCord:['d8c9ab',65],glvTape:['e7e0d2',65],
  glvCue:['f3efe5',66],glvSeal:['282627',4],glvLatch:['a7a4a1',1],
})
for(let i=0;i<5;i++){
  finishes['glv'+i+'Weave']=['968d84',63]
  finishes['glv'+i+'Tip']=['b4bddb',64]
  finishes['glv'+i+'Welt']=['b5a797',63]
}
const {sin,cos,PI,abs}=Math,tau=2*PI
const clip=t=>Math.max(0,Math.min(1,t))
const ease=t=>clip(t)**2*(3-2*clip(t))
const sq=(v,n=.86)=>Math.sign(v)*abs(v)**n
const around=(n,fn)=>Array.from({length:n},(_,i)=>fn(tau*i/n))
const run=(d,id,points,r,n=5)=>d.tube(id,points,r,n)

// Use the existing unorm16 pair. High five bits select the first of
// two adjacent transforms. Eleven bits blend across the crease. The
// other channel carries occlusion inside the stitched finger webs.
export function gloveWeights(name,pt,out,off){
  const digit=Number(name[3])
  let pair=0,weight=0,shade=1
  if(Number.isInteger(digit)){
    const {base:[,y],segments:[a,b]}=shape.fingers[digit]
    const t=y-pt.y,band=digit===4?.017:.012
    const joint=t<a*.5?0:t<a+.5*b?1:2
    pair=2+digit*4+joint
    weight=ease(.5+.5*(t-[0,a,a+b][joint])/band)
    shade=.64+.36*ease((t+.006)/.033)
  }else if(/^glv(Palm|Welts|Binding)/.test(name)){
    weight=ease((.004-pt.y)/.041)
    shade=1-.17*ease((-pt.y-.086)/.035)
  }
  out.writeUInt16LE(pair*2048+Math.round(weight*2048),off)
  out.writeUInt16LE(Math.round(shade*65535),off+2)
}
function finger(d,index,far){
  const {base:[x,y,z],segments:[a,b,c],radius:r}=shape.fingers[index]
  const n=far?10:22,k='glv'+index,cap=a+b-.0024
  // Swollen pressure bladder under a slightly loose metallic overshell.
  // Each transverse pleat has a wandering ridge. The silicone tip folds
  // under the turned cloth lip at the last phalanx.
  const at=(t,u)=>{
    const q=t/(a+b),pulse=1.84*sin(2*u+index*1.7+t*42)+.79*sin(u*4-t*68+.4)
    const h=1.09-.13*clip(q)+.21*clip(1-t*57)
    const fold=(.054*sin(t*638+pulse)+.036*sin(t*922+.5*pulse)+.032*cos(u*4+t*326))*ease((cap-t)/.007)
    return [x+r*(h+fold)*sin(u),y-t,z+r*(h+fold)*cos(u)*1.022]
  }
  const zones=far?11:43
  d.loft(k+'Weave',arc(zones,s=>{
    const t=cap-s*(cap+.012)
    return [y-t,around(n,u=>{const [x,,z]=at(t,u);return [x,z]})]
  }))
  const end=a+b+c
  const upper=arc(far?4:9,s=>{
    const u=1.51*(1-s)
    return [end-r*(1-sin(u)),.948*cos(u)]
  })
  upper.push([cap+.003,.984],[cap-.002,.951],[cap-.009,.815])
  d.loft(k+'Tip',upper.map(([t,v])=>[y-t,around(n,u=>[x+sin(u)*r*v,z+r*v*cos(u)*1.028])]))
  d.ring(k+'Welt',[x,y-cap+.0007,z],.988*r,far?.0014:.00131,n,5)
  if(far)return
  d.ring(k+'Weave',[x,y-cap+.003,z],.99*r,.00108,n,5)
  for(const u of [-1.68,1.68]){
    run(d,k+'Welt',arc(18,s=>at(.002+s*(cap-.0035),u+.073*sin(s*6+index))),.00079)
  }
}
function palm(d,far){
  // The heel envelops the disconnect. Across the knuckles the dorsal flap
  // is broader and flatter, ending in a rounded set of four finger webs.
  const rings=[
    [-.124,.046,.011,.024],[-.119,.055,.017,.02],[-.111,.058,.021,.019],
    [-.104,.06,.025,.017],[-.095,.061,.029,.015],[-.084,.061,.032,.014],
    [-.071,.062,.035,.012],[-.056,.062,.039,.009],[-.04,.06,.045,.005],
    [-.029,.058,.049,.002],[-.018,.058,.054,.001],[-.01,.057,.056,0],[.008,.055,.055,0],
  ]
  const at=(t,u)=>{
    const i=Math.min(rings.length-2,Math.floor(t))
    const [y,w,h,z]=rings[i].map((p,j)=>p+(rings[i+1][j]-p)*(t-i))
    // The palmar side is cut flatter under the transverse gripping
    // fold. Leave room beneath the leather reinforcement and its
    // two welt cords for the 20 mm radius solar wind staff.
    const saddle=.0042*ease((y+.116)/.026)*ease((-.047-y)/.029)*ease(cos(u))
    const a=sin(u*5+t*1.34+.5*sin(t))+sin(u*9-t*1.68)+.85*sin(3*u+4*t)
    const q=.00076*a+.00071*cos(6*u+t*4.4)
    return [sq(sin(u),.87)*(w+q),y,z+sq(cos(u),.8)*(h+q)-saddle]
  }
  const n=far?16:40
  d.loft('glvPalm',arc(far?12:34,s=>{
    const t=s*12
    return [at(t,0)[1],around(n,u=>{const [x,,z]=at(t,u);return [x,z]})]
  }))
  // Separate palm reinforcement and the dorsal restraint access cover.
  for(const [a,b,flip] of [[4.7,9.33,0],[5.2,9.84,PI]]){
    const patch=(x,y)=>{
      const u=flip+(x-.5)*2.27
      const [px,py,pz]=at(a+(b-a)*y+.18*(2*x-1),u)
      return [px+.0028*sin(u),py,pz+.0028*cos(u)]
    }
    d.sheet('glvPalm',arc(far?3:9,y=>arc(far?6:18,x=>patch(x,y))),.00128)
    for(const s of [0,1]){
      run(d,'glvBinding',arc(far?7:24,x=>patch(x,s)),.00142)
      if(!far){
        run(d,'glvWelts',arc(24,x=>patch(x,.058+s*.883)),.00078)
        run(d,'glvBinding',arc(10,y=>patch(s,y)),.00129)
      }
    }
  }
  // The reinforced thenar gusset bridges the heel and the opposed
  // thumb. It fans out around the metacarpal instead of ending at a ring.
  const web=[
    [-.079,-.039,.019,.013,.025],[-.067,-.042,.024,.017,.026],
    [-.055,-.043,.025,.022,.023],[-.046,-.042,.026,.027,.02],
    [-.037,-.042,.024,.028,.017],[-.028,-.039,.022,.028,.014],
    [-.021,-.038,.015,.024,.01],[-.009,-.033,.01,.018,.009]
  ]
  d.loft('glv4Weave',web.map(([y,x,w,h,z])=>[y,around(far?10:24,u=>[
    x+w*sin(u),z+h*cos(u)+.00094*sin(5*u+242*y)
  ])]))
  if(!far){
    for(const [i,start] of [2.83,4.01].entries()){
      const fold=arc(21,u=>at(start+u*(i?-1.7:1.44),2.05+u*2.21))
      run(d,i?'glvBinding':'glvWelts',fold,.00141)
    }
  }
  if(!far)for(const u of [1.49,-1.55]){
    run(d,'glvWelts',arc(22,s=>at(1.67+9.17*s,u+.052*sin(s*6))),.0017)
    run(d,'glvBinding',arc(22,s=>at(1.67+9.17*s,u+.067+.052*sin(s*6))),.00093)
  }
}
function cuff(d,far){
  // The ITMG cuff overlaps the quick disconnect and lower sleeve.
  const n=far?20:44
  d.pipe('glvSeal',[0,-.004,0],.056,.046,.035,n)
  d.pipe('glvLatch',[0,-.017,0],.058,.052,.004,n)
  const radius=(s,u)=>{
    const pleat=sin(5.9*u+4*s)+.78*sin(11*u+3*s)+.88*sin(3*u-31*s+.82*sin(7*u))
    const pinch=sin(7*u+24*s)+.5*sin(13*u-38*s)
    return .061+.012*ease(s*1.13)+.001*s+.0014*pleat+.0012*pinch*ease((1-s)*5)
  }
  const point=(s,u,h=0)=>{
    const r=radius(s,u)+h
    return [sin(u)*r,-.018+.148*s,cos(u)*r]
  }
  // The lip, sleeve pull and stitching stand proud of the covered wrist joint.
  d.loft('glvGauntlet',arc(far?9:30,s=>[point(s,0)[1],around(n,u=>{
    const [x,,z]=point(s,u)
    return [x,z]
  })]))
  for(const s of [0,.051,.941,.998]){
    const id=s===0||s>.99?'glvTape':'glvCord'
    for(const offset of [0,PI])run(d,id,arc(n/2,t=>point(s,offset+t*PI)),s>.99||s===0?.00225:.00112)
  }
  for(const a of [.31,-2.78]){
    const seam=arc(far?7:27,s=>point(.039+.911*s,a-.049*sin(5*s)))
    run(d,'glvTape',seam,.0017)
  }
  // A sewn task card on the thumb side of the left gauntlet. The
  // opposite hand uses unprinted Beta cloth in the same panel.
  const patch=(x,y)=>point(.105+.784*x,-2.23+1.33*y,far?.0034:.0022)
  d.sheet('glvCue',arc(far?8:16,t=>arc(far?12:21,s=>patch(s,t))),.00106)
  for(const x of [0,1]){
    for(const points of [arc(far?8:28,y=>patch(x,y)),arc(far?10:28,y=>patch(y,x))])
      run(d,'glvCord',points,.00157)
  }
}
export function glove(d,far=false){
  palm(d,far)
  cuff(d,far)
  shape.fingers.forEach((_,i)=>finger(d,i,far))
}
