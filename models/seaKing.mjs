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
  shell(d,'navyGray',false);shell(d,'navyWhite',true)
  // Engines and gearbox above the cabin.
  d.loft('navyWhite',[[-2.7,2.6,2.8,.2],[-1.2,2.6,3.6,.52],[.6,2.6,3.78,.64],[2.5,2.6,3.6,.62],[3.1,2.65,3.35,.5]].map(([x,low,high,w])=>{
    const side=high-.35*(high-low)
    return [x,[[-low,-w],[-low,w],[-side,w],[-high,w*.62],[-high,-w*.62],[-side,-w]]]
  }),[0,0,0],along)
  for(const k of sides){
    d.cyl('dark',[3.14,3.02,k*.27],.19,.1,20,[0,0,90])
    d.box('dark',[-.1,3.12,k*.62],[.75,.36,.12],.05)
    // Sponsons with their struts. The wheels are up.
    d.ball('navyGray',[.95,.62,k*1.98],[1.48,.36,.37],24,12)
    d.rod('navyWhite',[1.2,.86,k*1.8],[1.2,1.16,k*1.04],.07,8)
    d.rod('navyWhite',[.6,.86,k*1.8],[.6,1.16,k*1.04],.07,8)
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
  d.box('navyWhite',[-3.3,1.42,1.1],[1.3,1.72,.05],.03)
  d.box('steel',[-1.75,2.42,1.14],[1.9,.07,.08])
  d.rod('steel',[-.75,2.55,1.0],[-.75,2.62,1.75],.06,8) // hoist
  // Mast and hub.
  d.cone('dark',[0,3.88,0],.3,.16,.4,20)
  d.cyl('darkMetal',[0,4.16,0],.46,.17,28)
  d.ball('dark',[0,4.28,0],[.3,.12,.3],18,8)
  // Tail pylon, its orange cap, the stabiliser to starboard and the rotor hub to port.
  d.panel('navyWhite',[[-9.5,2.5],[-10.85,4.25],[-11.42,4.25],[-11.2,2.32],[-10.4,2.1]],0,.2)
  d.panel('orange',[[-10.83,4.22],[-10.95,4.5],[-11.4,4.5],[-11.43,4.22]],0,.18)
  d.box('navyWhite',[-11.02,4,.98],[.78,.07,1.85],.03)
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
  // Trunk in sections from the neck to the hips: station z, height, half width, half depth.
  const trunk=[[.31,.03,.07,.065],[.24,.01,.15,.085],[.14,-.02,.215,.115],[-.02,-.045,.2,.125],[-.2,-.07,.16,.11],[-.34,-.1,.165,.115],[-.46,-.13,.17,.115],[-.56,-.16,.1,.08]]
  d.loft('wetSuit',trunk.slice().reverse().map(([z,y,w,h])=>[z,arc(19,t=>[Math.sin(t*2*Math.PI*.95)*w,-y+Math.cos(t*2*Math.PI*.95)*h])]),[0,0,0],[90,0,0])
  d.cyl('dark',[0,.115,-.1],.075,.42,18,[90,0,0])
  d.ball('dark',[0,.115,.11],[.075,.075,.06],14,8)
  d.rod('black',[0,.115,.15],[.1,.09,.33],.014,6)
  // Weight belt and the orange pouch of the life vest (S68-49539).
  d.loft('black',[-.32,-.27].map(z=>[z,arc(19,t=>[Math.sin(t*2*Math.PI*.95)*.172,.09+Math.cos(t*2*Math.PI*.95)*.122])]),[0,0,0],[90,0,0])
  d.box('collarCloth',[.14,-.13,-.22],[.1,.08,.14],.025)
  for(const k of sides){
    d.ball('wetSuit',[k*.095,-.16,-.52],[.098,.1,.12],16,10)
    d.rod('wetSuit',[k*.095,-.17,-.54],[k*.13,-.25,-.95],.09,14,.062)
    d.ball('wetSuit',[k*.13,-.25,-.95],[.064,.064,.07],12,8)
    d.ball('wetSuit',[k*.135,-.275,-1.08],[.062,.066,.14],12,8)
    d.rod('wetSuit',[k*.13,-.25,-.95],[k*.145,-.35,-1.36],.058,14,.04)
    // The fin spreads from the heel to a wide blade that droops at the tip.
    const at=k*.15
    d.ball('swimFin',[at,-.38,-1.43],[.055,.05,.11],12,8)
    d.loft('swimFin',[[-2,.46,.115,.008],[-1.86,.44,.112,.01],[-1.66,.41,.09,.016],[-1.46,.385,.056,.035]].map(([z,y,w,h])=>[z,[[at-w,y-h],[at+w,y-h],[at+w,y+h],[at-w,y+h]]]),[0,0,0],[90,0,0])
    for(const e of [-1,1])d.rod('swimFin',[at+e*.058,-.385,-1.5],[at+e*.108,-.45,-1.93],.013,6,.008)
  }
}
/** His hood and mask, in the frame of a head (models/heads.json). The hood is
 * open from the brow to the chin, so the face shows in front of it. */
export function frogmanHood(d){
  d.ball('rubber',[0,.19,-.03],[.094,.142,.098],24,16)
  d.ball('rubber',[0,.262,-.005],[.09,.062,.104],24,12)
  d.cyl('rubber',[0,.03,-.014],.078,.15,20)
  d.box('black',[0,.172,.094],[.156,.078,.03],.014)
  d.box('glass',[0,.174,.11],[.128,.054,.006],.003)
  d.box('black',[0,.141,.114],[.046,.046,.05],.014) // the pocket for the nose, deep enough for the largest of the men
}
/** Upper arm from the shoulder along +Z to the elbow, then the forearm and hand. */
export function frogmanArm(d){
  d.ball('wetSuit',[0,0,0],[.075,.075,.08],14,10)
  d.rod('wetSuit',[0,0,0],[0,0,.3],.06,14,.048)
  d.ball('wetSuit',[0,0,.3],[.049,.049,.052],12,8)
}
export function frogmanHand(d){
  d.rod('wetSuit',[0,0,0],[0,0,.26],.047,14,.033)
  d.ball('complexion',[0,-.004,.295],[.041,.022,.05],12,8)
  // Fingers bent over an edge, thumb below it.
  for(const [i,x] of [-.03,-.01,.01,.03].entries()){
    const long=i===0||i===3?.028:.036
    d.rod('complexion',[x,0,.33],[x,-.006,.33+long],.0095,8)
    d.rod('complexion',[x,-.006,.33+long],[x,-.036,.335+long],.009,8)
  }
  d.rod('complexion',[.036,-.008,.3],[.045,-.034,.335],.0105,8)
}
export const collarPieces=8
/** One eighth of the inflated collar, round the spacecraft's own Y axis. */
export function collarPiece(d){
  const ring=2.24,half=23.1*Math.PI/180
  const run=(r,y,n=11)=>arc(n,t=>[Math.sin((2*t-1)*half)*r,y,Math.cos((2*t-1)*half)*r])
  d.tube('collarCloth',run(ring,0),.27,22)
  d.tube('collarStripe',run(ring+.262,.05),.035,6)
  d.ring('black',[0,0,ring],.273,.016,20,5,[0,0,90])
  // Triangular tabs that hold the collar up against the hull, about one to every 45
  // degrees. Counted and scaled from S69-21698 and S68-49539.
  d.panel('collarCloth',[[-.19,0],[.19,0],[.03,.33],[-.03,.33]],0,.014,[0,.15,ring-.17],[-27,0,0])
}
export const recoveryForce={seaKing,sideStroke,frogman,frogmanHood,frogmanArm,frogmanHand,collarPiece}
