// Apollo CSM News Reference, pp.69–70. The lighter in-flight garment
// comprised a shirt and trousers worn over the constant-wear garment.
// All dimensions here are an anthropometric fit to the simulated crew.
import {sides,arc} from './kit.mjs'
import patterns from '../src/data/garments.json' with {type:'json'}

function headset(d,clip=false){
  if(!clip){
    d.tube('steel',arc(40,t=>[.095*Math.cos(t*Math.PI),.165+.143*Math.sin(t*Math.PI),-.019+.024*Math.sin(3.14*t)]),.0021,10)
    d.box('mic',[.095,.188,-.02],[.014,.034,.025],.005)
    d.cyl('iron',[.103,.178,-.013],.009,.007,12,[0,0,90])
    d.box('rubber',[-.094,.171,-.006],[.011,.035,.038],.005)
    d.tube('mic',[[.097,.18,-.015],[.105,.162,.013],[.105,.141,.062],[.091,.131,.095],[.056,.121,.13],[.027,.118,.14]],.0026,9)
    d.box('darkMetal',[.027,.118,.143],[.032,.017,.016],.005,[0,12,0])
    d.box('mic',[.026,.118,.152],[.019,.011,.003],.001,[0,12,0])
    for(let j=-2;j<=2;j++)d.rod('steel',[.026+j*.003,.114,.154-j*.0007],[.026+j*.003,.122,.154-j*.0007],.00046,6)
  }else{
    d.box('blanket',[.092,.162,.018],[.003,.029,.033],.001,[19,0,0])
  }
  d.tube('cream',[[.089,.155,.01],[.096,.159,.012],[.1,.171,-.009],[.094,.17,-.024],[.092,.13,-.037],[.096,.09,-.036]],.0027,8)
  d.tube('mic',[[.096,.09,-.036],[.1,.059,-.028],[.106,.02,-.008],[.117,-.018,.022],[.124,-.041,.045]],.002,8)
}
function jacket(d){
  d.ball('suit',[0,.054,0],[.193,.179,.14],30,16)
  d.box('cloth',[0,.307,0],[.382,.554,.253],.112,undefined,5)
  for(const k of sides){
    d.ball('cloth',[.155*k,.463,.002],[.08,.09,.084],22,16) // fills the armhole, inside the sleeve's head
    d.box('suit',[.094*k,.362,.144],[.13,.138,.027],.009,[0,k*8,0])
    d.box('blanket',[.093*k,.407,.16],[.135,.048,.009],.004,[0,k*8,0])
    d.cyl('aluminium',[.093*k,.402,.166],.005,.003,12,[90,0,0])
  }
  d.box('badge',[-.094,.355,.165],[.069,.067,.004],.001,[0,-8,0])
  d.tube('blanket',[[0,.103,.15],[0,.239,.158],[0,.321,.157],[0,.452,.156],[0,.51,.155],[0,.552,.153],[0,.574,.141],[0,.584,.108],[0,.594,.083],[0,.615,.062]],.012,9)
  d.box('aluminium',[0,.459,.168],[.013,.022,.004],.001)
  neckline(d)
}
// The top of the jacket: a yoke over the shoulders, a shirt collar and the edge
// of the undershirt behind it. A suit technician in profile, KSC-69PC-377, scaled
// by 115 mm from eye to chin, has the edge of his collar 87 mm below the eyes at
// the nape and 156 mm in front. The widths follow the necks of scripts/heads.py.
const collarHeight={front:.645,back:.713} // m above the chest's origin
const neckRound={side:.078,front:.063,back:.075,middle:-.012} // m, inside the collar
const collarOpen={top:.17,point:.47} // radians from the middle to its front edges, which part downwards
const leaf={back:.038,front:.058}    // m, how far the collar turns down
// The hem of the yoke laps over the top of the coat cloth (src/cloth/garment.ts).
const yokeEdge={side:.201,front:.145,y:.537}
// Shares of the way out and down from the collar to that hem: steep beside the neck,
// flatter along the trapezius, and round over the point of the shoulder.
const shoulder=[[0,0],[.07,.15],[.18,.28],[.34,.385],[.52,.455],[.7,.505],[.85,.55],[.95,.605],[.99,.73],[1,1]]
const seam=.004       // radians, where the yoke and the shirt part under the zip
const lap=(a,b,t)=>a+(b-a)*t
const squared=(x,p)=>Math.sign(x)*Math.abs(x)**p // the coat's superellipse
function collarAt(a,out=0,down=0){
  const s=Math.sin(a),c=Math.cos(a),{side,front,back,middle}=neckRound
  return [(side+out)*s,lap(collarHeight.front,collarHeight.back,(1-c)/2)-down,middle+((c>0?front:back)+out)*c]
}
function neckline(d){
  const round=(n,open,fn)=>arc(n,t=>fn(lap(open,2*Math.PI-open,t)))
  d.sheet('cloth',shoulder.map(([reach,fall])=>round(48,seam,a=>{
    const [x,y,z]=collarAt(a,.004,.022),{side,front,y:low}=yokeEdge
    return [lap(x,side*squared(Math.sin(a),.65),reach),lap(y,low,fall),lap(z,front*squared(Math.cos(a),.61),reach)]
  })),.003)
  // The collar in one piece: up round the neck, over, and down to its points.
  const ahead=a=>((1+Math.cos(a))/2)**2
  d.sheet('cloth',[[.001,.034,0],[0,.018,0],[0,.004,0],[.004,0,0],[.008,.003,.06],[.011,0,.5],[.014,0,1]].map(([out,down,turned])=>
    round(48,lap(collarOpen.top,collarOpen.point,turned),a=>collarAt(a,out+.013*turned*ahead(a),down||lap(leaf.back,leaf.front,ahead(a))*turned))),.0032)
  // The undershirt behind it goes on down to the skin. The thinnest neck of the six leaves 20 mm there.
  d.tube('cap',arc(48,t=>collarAt(2*Math.PI*t,-.006,.013)),.0045,8)
  d.sheet('cap',[[.001,.034],[-.004,.016],[-.012,.02],[-.024,.034]].map(([out,down])=>round(48,seam,a=>collarAt(a,out,down))),.003)
}
// The crew's name tag. The team wore the NASA emblem there instead.
function jacketTag(d){d.box('chalk',[.095,.454,.146],[.115,.031,.011],.005)}
// First person only: closes the collar under the wearer's own chin.
function collarCap(d){d.ball('cloth',[0,.552,-.004],[.137,.077,.13],32,16)}
function flightSleeve(d){
  const contour=patterns.shirt.map(([s,r])=>[r,-s]).reverse()
  contour.at(-1)[1]=.009
  d.lathe('cloth',contour,24)
  // The head of the sleeve turns with the arm. An open tube showed its rim, and the ball inside, once the arm was up.
  d.ball('cloth',[0,-.01,0],[.0915,.077,.0915],28,16)
  d.ring('blanket',[0,-.505,0],.047,.008,26,6)
  d.cyl('blanket',[0,-.521,0],.048,.038,24)
  d.ring('cloth',[0,-.538,0],.046,.004,26,6)
  d.box('cap',[.047,-.517,.003],[.011,.029,.049],.005)
  d.cyl('iron',[.054,-.52,0],.005,.0028,10,[0,0,90])
}
function flightLeg(d){
  d.lathe('cloth',patterns.trousers.map(([s,r])=>[r,-s]).reverse(),26)
  // Beta cloth patch pockets on thigh and shin, with a sewn flap.
  for(const [y,z] of [[-.216,.101],[-.597,.079]]){
    d.box('suit',[0,y,z],[.139,.169,.052],.014)
    d.box('blanket',[0,y+.059,z+.026],[.138,.053,.016],.005)
    for(const k of sides)d.cyl('aluminium',[k*.049,y+.054,z+.035],.005,.003,10,[90,0,0])
  }
  d.ring('blanket',[0,-.787,0],.056,.007,26,6)
}
// Outline of a foot at one height, metres. The ankle stands over z=0 and the
// toe points along +Z. `toe` and `heel` are the ends, `wide` the ball of the foot.
const footRow=(y,toe,heel,wide,narrow)=>[y,arc(32,t=>{
  const a=t*2*Math.PI,c=Math.cos(a),s=Math.sin(a),mid=(toe+heel)/2,half=(toe-heel)/2
  const z=mid+half*c,forward=(c+1)/2
  // Fullest about a third of the way back from the toe, waisted at the arch.
  const width=narrow+(wide-narrow)*Math.sin(Math.PI*Math.min(1,.12+forward*.62))**1.5
  return [Math.sign(s)*Math.abs(s)**.72*width,z]
}).slice(0,-1)]
function footwear(d,suit=false){
  const tint=suit?'rubber':'blanket',upper=suit?'boot':'cap'
  // Moulded sole with a welt round its top edge, then the soft upper drawn in
  // over the instep to the ankle.
  // The core bears on the floor from heel to toe; the shaped sole stands round it.
  d.box(tint,[0,.018,.064],[.056,.031,.282],.015)
  d.loft(tint,[footRow(.0045,.186,-.064,.05,.034),footRow(.009,.199,-.073,.055,.038),footRow(.014,.206,-.077,.057,.039),footRow(.021,.207,-.078,.058,.040),footRow(.026,.204,-.075,.056,.038)])
  d.loft(upper,[footRow(.024,.199,-.071,.054,.037),footRow(.046,.202,-.075,.057,.041),footRow(.064,.192,-.075,.055,.042),
    footRow(.078,.168,-.073,.052,.043),footRow(.092,.134,-.070,.05,.045),footRow(.108,.103,-.067,.05,.049),footRow(.122,.082,-.065,.052,.052)])
  d.loft('suit',[footRow(.112,.09,-.064,.052,.051),footRow(.126,.076,-.064,.056,.054),footRow(.146,.066,-.063,.058,.057),footRow(.17,.063,-.062,.06,.059)])
  d.ring(tint,[0,.156,.002],.0615,.005,28,7)
  // Two straps across the instep, each with its buckle on the outer side.
  for(const [low,high,back,front] of [[.062,.112,.083,.102],[.086,.128,.046,.079]]){
    d.tube('blanket',arc(16,t=>{const a=Math.PI*(t-.5),c=Math.max(0,Math.cos(a))**.7;return [.0555*Math.sin(a),low+(high-low)*c,back+(front-back)*c]}),.006,8)
    d.box(suit?'iron':'cap',[.0545,low+.014,back+.004],[.009,.021,.024],.003,[0,0,14])
  }
  for(const x of [-.027,.027])d.box(tint,[x,.004,.062],[.026,.006,.219],.002)
}

// Local hand frame is attached at the wrist. +Z is the palm normal,
// -Y is extension along the metacarpals. Mirror about X for the left hand.
function hand(d,closed,glove=false,fist=false){
  // The gloves worn inside Columbia were black, under white cuffs with dark
  // stripes (KSC-69PC-399, KSC-69P-639).
  const skin=glove?'rubber':'handSkin',fold=glove?'black':'knuckle',nail=glove?'rubber':'nail'
  const allowance=glove?.0038:0
  if(glove){
    d.cyl('cloth',[0,.03,0],.069,.104,30)
    // The sleeve of a straight arm comes down over the upper stripe and the ring. Keep both
    // stripes of the fist below its hem.
    for(const y of fist?[-.012,.024]:[-.012,.056])d.cyl('rubber',[0,y,0],.0705,.017,30)
    if(!fist)d.ring('aluminium',[0,.076,0],.066,.005,28,7)
    d.cyl('rubber',[0,-.028,.002],.052,.029,26)
  }else{
    d.ball(skin,[0,.003,0],[.036,.058,.026],26,14)
    d.ball(fold,[.029,-.003,-.008],[.011,.015,.012],14,9)
  }
  d.ball(skin,[0,-.056,.001],[.047+allowance,.061,.021+allowance],26,16)
  d.ball(skin,[.027,-.061,.009],[.016+allowance,.043,.021+allowance],20,11,[-11,0,12])
  d.ball(fold,[-.026,-.036,.016],[.023,.044,.019+allowance],19,14,[-10,0,-13])
  // Each digit uses three tapered phalanges and a separate terminal pad.
  function digit(root,angles,lengths,r,splay){
    let from=root
    for(let n=0;n<angles.length;n++){
      const len=lengths[n],bend=angles[n]
      const pad=r*(1-.124*n)
      const to=[from[0]+splay*len,from[1]-len*Math.cos(bend),from[2]+len*Math.sin(bend)]
      d.ball(fold,from,[pad*1.02,pad*1.1,pad*1.075],13,8)
      d.rod(skin,from,to,pad*1.053,13,pad*.914)
      if(n===lengths.length-1){
        d.ball(skin,to,[pad*.93,pad*.998,pad*.98],14,9)
        d.ball(nail,[to[0],to[1]+Math.cos(bend)*.004-pad*.84*Math.sin(bend),to[2]-Math.sin(bend)*.004-pad*.84*Math.cos(bend)],[pad*.767,pad*.802,.00155],14,8,[-bend*180/Math.PI,0,0])
      }
      from=to
    }
  }
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.021
    const root=[x,-[.088,.092,.088,.079][j],.006]
    const lengths=[[.042,.027,.022],[.046,.031,.023],[.044,.03,.022],[.036,.022,.02]][j]
    const flex=closed?[.478,.477,.54,.581][j]:.054+j*.127
    // The fist wraps a bar of 13 mm radius at `fist` in src/world/body.ts.
    const angles=fist?[.75,2.2,2.9]:closed?[flex,1.374,2.231]:[flex,flex+.37,flex+.538]
    digit(root,angles,lengths,.0117-.00049*j+allowance,closed?0:(j-1.5)*.059)
    if(!glove)d.rod(skin,[x*.61,-.007,-.018],[x,root[1]+.001,-.006],.0027,8,.0044)
  }
  digit([-.036,-.037,.021],fist?[1.35,1.2,.25]:closed?[1.34,1.11,.728]:[.86,.573,.525],[.033,.031,.026],.0152+allowance,fist?.15:closed?-.177:-.359)
}
export const flightWear={
  jacket,jacketTag,collarCap,headset,headsetClip:d=>headset(d,true),flightSleeve,flightLeg,
  bootie:d=>footwear(d),cabinBoot:d=>footwear(d,true),
  hand:d=>hand(d,false),handGrip:d=>hand(d,true),ivaGlove:d=>hand(d,false,true),ivaGrip:d=>hand(d,true,true),
  handFist:d=>hand(d,true,false,true),ivaFist:d=>hand(d,true,true,true)
}
