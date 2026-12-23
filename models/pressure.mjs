import {sides,arc} from './kit.mjs'

// Intra-vehicular pressure helmet and communications carrier. The shell
// remains registered to the neck ring as the head turns inside it. The three wore orange-red
// rings: Armstrong and Collins on launch day (KSC-69PC-377, 69PC-373), Aldrin in the countdown
// test on 3 July (69PC-365). The blue ones of Armstrong's and Collins's portraits are other suits.
function bubble(d){
  d.ball('helmetShell',[0,.149,.019],[.186,.199,.211],48,32)
}
function pressureHelmet(d){
  d.ring('anodRed',[0,.004,0],.158,.014,38,10)
  d.ring('anodRed',[0,.018,0],.154,.008,42,8)
  // Open: the lining of the suit and the wearer's neck show inside it.
  d.pipe('black',[0,.011,0],.151,.142,.021,36)
  // Feed port, vent strip, latch and locking tabs.
  d.ball('chalk',[0,.087,-.151],[.089,.062,.035],24,12)
  d.cyl('iron',[0,.083,-.182],.028,.017,22,[90,0,0])
  for(const k of sides) {
    d.box('aluminium',[k*.167,.009,.017],[.055,.042,.044],.01)
    d.cyl('blue',[k*.194,.012,.018],.014,.007,12,[0,0,90])
    d.box('anodRed',[k*.151,.019,.064],[.043,.027,.043],.006,[0,k*65,0])
  }
  d.box('anodRed',[0,.02,.159],[.072,.022,.018],.006)
}
// The communications carrier, the soft "Snoopy" cap. Dark brown quilted cloth over the
// sides holds the earphones, a white strip edged with black tape goes over the top, and
// a chin strap closes it (KSC-69PC-377 in profile, KSC-69PC-347 and AS11-37-5528 from in
// front). Those are Armstrong, who wore it back to his hairline. On the other two the strip
// is wider in front, has a rolled edge and comes down the forehead (69PC-365, 6900845).
// Thicknesses, the back and the seams under the jaw are estimates.
export const cap={
  centre:[0,.185,-.01],     // m, in the frame of the base of the neck
  side:.098,up:.108,ahead:.125,behind:.103,nape:.098,jaw:.122, // m, half axes of the cloth
  phones:.01,              // m, how far the earphones push the cloth out
  back:226,                 // degrees round the head from level ahead, over the top, where the strip ends
  full:.011,                // m, how much squarer than an ellipsoid it is over the earphones (6900844)
  hem:.007,                 // m, turned in at the edge towards the skin
}
// How each man wears it. `front` and `dip`: degrees round the head at which the strip starts, at its
// corners, and how much higher in the middle. Measured on photographs from the brow to the middle
// of that edge, over brow to base of nose: Armstrong 1.4 (6900844, 69PC-377), Aldrin .7 to .84
// (69pc-362, 69pc-365, 6900843), Collins .71 and .94 (S69-38317, 6900845).
// `strip`: degrees from the middle to the edge of the strip, by degrees round the head.
// `edge`: where the cloth of one side ends, as degrees from the ear outwards, by degrees round the
// ear from level ahead: temple, strip, nape, jaw and the edge in front of the ear.
// `hug`: how far the cloth is drawn in at that edge, m: to the cheek, and round the angle of the jaw
// let out. Set so that it clears the closest of the heads by about 3 mm.
const nape=[[226,69.5],[238,64],[256,56],[274,55],[290,57],[303,57],[316,54],[331,49],[346,46.5],[360,46]]
const napeHug=[[210,.006],[240,-.0005],[249,-.0055],[256,-.0065],[270,-.0078],[285,-.0045],[300,-.0045],[315,.0005],[330,.0075],[345,.0115],[360,.012]]
export const capFits={
  commander:{front:47,dip:3.2,meet:50,strip:[[47,20.5],[226,20.5]],
    edge:[[0,46],[18,48],[32,55],[43,66],[50,69.5],...nape],hug:[[0,.012],[15,.012],[30,.007],[45,.006],...napeHug]},
  lander:{front:16.5,dip:6,rolled:true,meet:17,strip:[[16.5,27],[75,20.5],[226,20.5]],
    edge:[[0,46],[6,48],[11,54],[17,63],[75,69.5],...nape],hug:[[0,.012],[8,.009],[17,.003],[45,0],[80,.004],...napeHug]},
  pilot:{front:23.5,dip:6,rolled:true,meet:24,strip:[[23.5,27],[75,20.5],[226,20.5]],
    edge:[[0,46],[8,48],[17,54],[24,63],[75,69.5],...nape],hug:[[0,.012],[10,.009],[24,.003],[45,0],[80,.004],...napeHug]},
}
const deg=Math.PI/180,ease=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
const along=(table,x)=>{
  const i=Math.max(1,table.findIndex(p=>p[0]>=x)),[a,u]=table[i-1],[b,v]=table[i],t=(x-a)/(b-a)
  const slope=j=>{const p=table[Math.max(0,j-1)],q=table[Math.min(table.length-1,j+1)];return (q[1]-p[1])/(q[0]-p[0])*(b-a)}
  return u+(v-u)*t+t*(1-t)*((1-t)*(slope(i-1)-(v-u))-t*(slope(i)-(v-u)))
}
/** How far out the cloth of one side goes. */
export const capReach=(round,fit=capFits.commander)=>along(fit.edge,round)
/** A point of the cap: degrees round the ear, degrees out from it, and metres off the cloth. */
export function capAt(k,round,out,off=0,fit=capFits.commander){
  const x=Math.cos(out*deg),r=Math.sin(out*deg),y=r*Math.sin(round*deg),z=r*Math.cos(round*deg)
  const low=cap.nape+(cap.jaw-cap.nape)*ease(.5+z*1.1)
  let far=1/Math.hypot(x/cap.side,y/(y>0?cap.up:low),z/(z>0?cap.ahead:cap.behind))
  // Full over the earphones, close at the edge of the face and the neck, clear of the strip.
  const end=capReach(round,fit)
  far+=cap.phones*(1-ease((out-24)/30))+cap.full*Math.exp(-(((out-46)/12)**2))*ease((end-out)/14)-along(fit.hug,round)*ease((out/end-.62)/.38)*ease((68.5-end)/8)+off
  const [cx,cy,cz]=cap.centre
  return [cx+k*far*x,cy+far*y,cz+far*z]
}
function carrier(d,fit=capFits.commander){
  const at=(k,round,out,off=0)=>capAt(k,round,out,off,fit),reach=round=>capReach(round,fit)
  for(const k of sides){
    // The cloth in rings round the ear. Two sewn seams draw it in, and it puckers a little.
    const seam=out=>-.003*(Math.exp(-(((out-30)/2.6)**2))+Math.exp(-(((out-52)/2.6)**2)))
    // Over the head it is gathered between the seam and the strip.
    const gather=(a,out)=>.0011*Math.sin(a*deg*30)*ease((out-52)/5)*ease((reach(a)-out)/3)*ease((a-fit.meet)/12)*ease((cap.back-a)/12)
    const pucker=(a,out)=>.0009*Math.sin(a*deg*12+out*.13)*Math.sin(out*.19)*Math.min(1,out/20)+gather(a,out)
    const cloth=(a,out,lift=0)=>at(k,a,out,seam(out)+pucker(a,out)+.0025*Math.sin(Math.PI*out/reach(a))+lift)
    const rings=[.05,.12,.19,.26,.36,.42,.48,.56,.65,.71,.76,.81,.88,.95,1]
    // Two pieces, joined behind the jaw and over the ear.
    for(const from of [80,260]){
      const turn=fn=>arc(36,t=>fn((from-.3+180.6*t)%360))
      d.sheet('capCloth',[...rings.map(u=>turn(a=>cloth(a,u*reach(a)))),turn(a=>at(k,a,reach(a)+.6,-cap.hem))],.0016)
    }
    // The middle, where the rings would run together.
    d.sheet('capCloth',[-1,-.35,.35,1].map(p=>[-1,-.35,.35,1].map(q=>cloth((Math.atan2(p,q)/deg+360)%360,4.6*Math.hypot(p,q),.0004))),.0016)
    // Bound edge round the face and the neck.
    d.tube('capTape',arc(40,t=>{const a=cap.back+(360-cap.back+fit.meet)*t,q=a%360;return at(k,q,reach(q),-.0005)}),.0022,7)
    // The black tape between dark cloth and white strip.
    d.sheet('capTape',[-3.4,.6].map(w=>arc(30,t=>{const a=fit.front+(cap.back-fit.front)*t;return at(k,a,90-along(fit.strip,a)+w,.0022)})),.0016)
    // A grey block by the ear lobe, a black swivel under it, and a thin boom to a microphone at the
    // corner of the mouth, level with it, as in AS11-37-5528 and KSC-69PC-319. The lips stay bare.
    d.box('gray',at(k,307,43,.004),[.011,.025,.017],.002,[8,k*28,k*-24])
    d.ball('black',at(k,299,49,.003),[.009,.011,.013],12,8)
    d.tube('black',[at(k,303,48,.009),[k*.078,.1105,.052],[k*.071,.1105,.07],[k*.064,.1108,.083],[k*.054,.111,.0925]],.0018,8)
    d.tube('mic',[[k*.056,.111,.0915],[k*.047,.111,.096],[k*.038,.111,.0995]],.0045,12)
    // The wires leave the back of the cap together.
    d.tube('black',[at(k,234,58,-.002),[k*.058,.083,-.083],[k*.062,.05,-.086],[k*.066,.017,-.084]],.003)
  }
  // The strip, with its hem turned in over the hair.
  const across=fit.rolled?[-1,-.8,-.6,-.4,-.2,0,.2,.4,.6,.8,1]:[-1,-.72,-.4,0,.4,.72,1]
  const edge=t=>fit.front+(1-Math.abs(t)**(fit.rolled?2:1))*fit.dip // it comes down a little at its corners
  const strip=(u,t,off)=>{const a=edge(u)+(cap.back-edge(u))*t;return at(u<0?-1:1,a,90-Math.abs(u)*along(fit.strip,a),off)}
  d.sheet('cap',[[0,-cap.hem],...arc(26,t=>[t,.0006]),[1,-cap.hem]].map(([t,off])=>across.map(u=>strip(u,t,off))),.0018)
  if(fit.rolled)d.tube('cap',arc(24,t=>strip(2*t-1,0,.0012)),.0026,8)
  // The chin strap: under the jaw, clear of the lowest of the three. A dark cup lies on it
  // under the chin, and its loose end hangs on his left (6900844).
  const chin={x:.0705,y:.1,z:.034,under:.041,ahead:.02} // m, its ends inside the cap, its lowest point and how far it leads there
  const strap=(u,w,off=0)=>[chin.x*u,chin.under-off+(chin.y-chin.under)*Math.abs(u)**1.75,chin.z+chin.ahead*(1-u*u)+w]
  d.sheet('capStrap',[-.006,.006].map(w=>arc(20,t=>strap(2*t-1,w))),.0014)
  d.sheet('capCloth',[-.0115,-.005,.005,.0115].map(w=>arc(12,t=>strap((2*t-1)*.52,w*(1-.35*(2*t-1)**2),.0036-.0012*(2*t-1)**2))),.0016)
  // It turns as it hangs, so that its flat side faces ahead and to his left. Across, mm and degrees by eye.
  const loose=[[.62,0,0,0],[.65,.006,.003,14],[.665,.013,.0055,32],[.67,.021,.007,48],[.668,.03,.0075,58],[.662,.04,.0065,64]]
  d.sheet('capStrap',[-.0055,-.002,.002,.0055].map(w=>loose.map(([u,down,out,turned])=>{
    const [x,y,z]=strap(u,0,down),t=turned*deg
    return [x+out-w*Math.sin(t),y,z+out*.5+w*Math.cos(t)]
  })),.002)
}
export const pressure={pressureHelmet,bubble,carrier:d=>carrier(d),carrierLander:d=>carrier(d,capFits.lander),carrierPilot:d=>carrier(d,capFits.pilot)}
