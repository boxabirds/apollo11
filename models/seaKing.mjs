// Recovery helicopters, swimmers and flotation collar. Sikorsky SH-3D of Navy
// squadron HS-4: 16.7 m fuselage, 18.9 m main rotor. The shape and the paint
// follow KSC-69PC-466 (Helicopter 53 over Columbia) and S69-21036 (Helicopter
// 66 on Apollo 10). The collar follows S69-21698 and S69-21783. +X is the
// nose, +Y up and +Z starboard. The rotors are drawn as blurred disks.
import {sides,arc} from './kit.mjs'

const along=[0,0,-90] // a loft along local Y, laid along the fuselage
// Station x, keel, roof, half width.
const hull=[[5.35,1.05,1.36,.2],[5.05,.62,1.72,.66],[4.4,.32,2.3,.95],[3.5,.12,2.7,1.07],[2,.02,2.76,1.08],[-2.4,.04,2.74,1.08],
  [-4.2,.38,2.68,1],[-6.2,.98,2.62,.72],[-8.2,1.5,2.58,.45],[-10,1.95,2.6,.27],[-11,2.3,2.66,.15]]
const belt=([,low,high])=>Math.max(Math.min(1.25,high-.15),low+.38*(high-low))
const round=.6 // below 1 squares the corners of the cross-section
// Half width of the skin at a height.
function skin(station,y){
  const [,low,high,wide]=station,m=belt(station)
  const v=Math.min(1,y>m?(y-m)/(high-m):(m-y)/(m-low))
  return wide*Math.cos(Math.asin(v**(1/round)))**round
}
function at(x){
  let i=1
  while(i<hull.length-1&&hull[i][0]>x)i++
  const [a,b]=[hull[i-1],hull[i]],u=(x-a[0])/(b[0]-a[0])
  return a.map((v,j)=>v+(b[j]-v)*u)
}
const shell=(d,id,up)=>d.loft(id,hull.slice().reverse().map(s=>{
  const [x,low,high,wide]=s,m=belt(s),end=up?high:low
  return [x,arc(13,t=>{
    const a=Math.PI*t,c=Math.cos(a)
    return [-(m+(end-m)*Math.max(0,Math.sin(a))**round),-wide*Math.sign(c)*Math.abs(c)**round]
  })]
}),[0,0,0],along)
// Letters as strokes on a unit square.
const letters={N:[[0,0,0,1],[0,1,1,0],[1,0,1,1]],A:[[0,0,.5,1],[.5,1,1,0],[.2,.36,.8,.36]],V:[[0,1,.5,0],[.5,0,1,1]],Y:[[0,1,.5,.5],[1,1,.5,.5],[.5,.5,.5,0]]}
function stroke(d,[x0,y0,x1,y1],w,h,t){
  const dx=(x1-x0)*w,dy=(y1-y0)*h
  d.box('black',[(x0+x1-1)/2*w,(y0+y1-1)/2*h,0],[Math.hypot(dx,dy)+t*.7,t,.02],0,[0,0,Math.atan2(dy,dx)*180/Math.PI])
}
export function seaKing(d){
  shell(d,'gray',false);shell(d,'chalk',true)
  // Engines and gearbox above the cabin.
  d.loft('chalk',[[-2.7,2.6,2.8,.2],[-1.2,2.6,3.6,.52],[.6,2.6,3.78,.64],[2.5,2.6,3.6,.62],[3.1,2.65,3.35,.5]].map(([x,low,high,w])=>{
    const side=high-.35*(high-low)
    return [x,[[-low,-w],[-low,w],[-side,w],[-high,w*.62],[-high,-w*.62],[-side,-w]]]
  }),[0,0,0],along)
  for(const k of sides){
    d.cyl('dark',[3.14,3.02,k*.27],.19,.1,20,[0,0,90])
    d.box('dark',[-.1,3.12,k*.62],[.75,.36,.12],.05)
    // Sponsons with their struts. The wheels are up.
    d.ball('gray',[.95,.62,k*1.98],[1.48,.36,.37],24,12)
    d.rod('chalk',[1.2,.86,k*1.8],[1.2,1.75,k*1.03],.07,8)
    d.rod('chalk',[.6,.86,k*1.8],[.6,1.75,k*1.03],.07,8)
    d.box('window',[4.02,1.86,k*(skin(at(4.02),1.86)+.004)],[.62,.56,.03],.04,[0,k*-9,0])
    d.box('window',[2.55,1.84,k*(skin(at(2.5),1.84)+.004)],[.44,.5,.03],.06)
    // National insignia: blue roundel, white star, white bars.
    const z=skin(at(.95),1.62)+.012
    d.cyl('blue',[.95,1.62,k*z],.3,.02,24,[90,0,0])
    d.box('pearl',[.95,1.62,k*(z-.002)],[1.16,.17,.018])
    d.panel('pearl',Array.from({length:10},(_,i)=>[Math.sin(i*Math.PI/5)*(i%2?.11:.28),Math.cos(i*Math.PI/5)*(i%2?.11:.28)]),0,.03,[.95,1.62,k*z])
    // NAVY along the tail boom, read from the outside.
    ;[...'NAVY'].forEach((c,i)=>{
      const x=-5.35-.56*(k>0?3-i:i),s=at(x),y=s[1]+.66*(s[2]-s[1]),lean=Math.atan2(skin(at(x+.25),y)-skin(at(x-.25),y),.5)*180/Math.PI
      d.frame([x,y,k*(skin(s,y)+.02)],[0,k>0?-lean:180+lean,0],()=>letters[c].forEach(l=>stroke(d,l,.36,.5,.075)))
    })
  }
  // Windscreen across the nose.
  for(const z of [-.33,.33])d.box('window',[4.78,1.95,z],[.05,.56,.58],.02,[0,z>0?-18:18,35])
  // The open cargo door on the starboard side.
  d.box('gap',[-1.75,1.42,1.075],[1.75,1.72,.05],.03)
  d.box('chalk',[-3.3,1.42,1.1],[1.3,1.72,.05],.03)
  d.box('steel',[-1.75,2.42,1.14],[1.9,.07,.08])
  d.rod('steel',[-.75,2.55,1.0],[-.75,2.62,1.75],.06,8) // hoist
  // Mast and hub.
  d.cone('dark',[0,3.88,0],.3,.16,.4,20)
  d.cyl('darkMetal',[0,4.16,0],.46,.17,28)
  d.ball('dark',[0,4.28,0],[.3,.12,.3],18,8)
  // Tail pylon, its orange cap, the stabiliser to starboard and the rotor hub to port.
  d.panel('chalk',[[-9.5,2.5],[-10.85,4.25],[-11.42,4.25],[-11.2,2.32],[-10.4,2.1]],0,.2)
  d.panel('orange',[[-10.83,4.22],[-10.95,4.5],[-11.4,4.5],[-11.43,4.22]],0,.18)
  d.box('chalk',[-11.02,4,.98],[.78,.07,1.85],.03)
  d.cyl('dark',[-11.12,3.9,-.24],.13,.28,16,[90,0,0])
  d.rod('steel',[-4.5,.6,0],[-4.72,-.1,0],.06,8)
  for(const z of [-.1,.1])d.cyl('rubber',[-4.76,-.2,z],.21,.1,20,[90,0,0])
  d.ball('amber',[4.15,.26,0],[.14,.1,.14],14,8)
}
/** A unit stroke of the side number, one metre long and tall. */
export function sideStroke(d){d.box('black',[0,0,0],[1,1,.02])}

/** A swimmer of Underwater Demolition Team 11 in a black wetsuit, lying along
 * +Z with the waterline at zero. The arms are separate. */
export function frogman(d){
  d.ball('rubber',[0,.1,.36],[.115,.14,.14],18,12)
  d.ball('complexion',[0,.07,.45],[.085,.085,.07],14,10)
  d.box('glass',[0,.12,.5],[.17,.08,.06],.02)
  d.ball('rubber',[0,-.04,-.02],[.23,.15,.36],20,12)
  d.ball('rubber',[0,-.12,-.42],[.18,.13,.26],18,10)
  d.cyl('steel',[0,.14,-.12],.09,.5,16,[90,0,0])
  for(const k of sides){
    d.rod('rubber',[k*.1,-.15,-.5],[k*.13,-.26,-.95],.085,10,.06)
    d.rod('rubber',[k*.13,-.26,-.93],[k*.15,-.3,-1.36],.062,10,.045)
    d.box('black',[k*.16,-.33,-1.6],[.2,.03,.46],.01,[8,0,0])
  }
}
export function frogmanArm(d){
  d.ball('rubber',[0,0,0],[.075,.075,.075],12,8)
  d.rod('rubber',[0,0,0],[0,0,.3],.056,10,.045)
  d.rod('rubber',[0,0,.29],[0,-.03,.58],.044,10,.034)
  d.ball('complexion',[0,-.03,.64],[.04,.025,.08],10,8)
}
export const collarPieces=12
/** One twelfth of the inflated collar, round the spacecraft's own Y axis. */
export function collarPiece(d){
  const ring=2.24,half=15.6*Math.PI/180
  const run=(r,y,n=7)=>arc(n,t=>[Math.sin((2*t-1)*half)*r,y,Math.cos((2*t-1)*half)*r])
  d.tube('orange',run(ring,0),.27,14)
  d.tube('grass',run(ring+.262,.05),.035,6)
  d.ring('black',[0,0,ring],.273,.016,20,5,[0,0,90])
  // The triangular ties that climb the hull.
  d.panel('orange',[[-.2,0],[.2,0],[0,.5]],0,.02,[0,.13,ring-.22],[-18,0,0])
}
export const recoveryForce={seaKing,sideStroke,frogman,frogmanArm,collarPiece}
