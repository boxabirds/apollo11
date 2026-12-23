// NASA SP-214, fig. 4-8 and S69-38748 / S69-38755. The gold-tinted
// surfaces are anodised tubing. The dull sections are grit blasted.
import {carrier as c,staff,lowerBands,upperBand} from '../src/data/flagKit.ts'
import patterns from '../src/data/garments.json' with {type:'json'}
import {arc,sides} from './kit.mjs'

const {height,radius,socket,crown,seat}=staff
function tubing(d,start,end,bands){
  const piece=(id,a,b)=>d.pipe(id,[0,(a+b)*.5,0],radius,socket,b-a,staff.facets)
  let y=start
  for(const [a,b] of bands){
    piece('goldTube',y,a)
    piece('goldGrip',a,b)
    y=b
  }
  piece('goldTube',y,end)
}
function flagpole(d){
  // The section view is annular. Interpret the hardened point from the
  // assembly history as a short bevel within the depicted envelope.
  d.lathe('steel',[[radius-.00052,0],[radius,.0013],[radius,.006],
    [socket,.006],[socket,0],[radius-.00052,0]],staff.facets)
  tubing(d,.006,staff.lower,lowerBands)
}
function flagTop(d){
  // The rounded end of the upper section plugs into the lower tube.
  // Two short bearing lands guide the shaft. The collar is the stop.
  const {spigot,bearing,collar}=staff
  d.lathe('goldTube',[[0,0],[.0045,.00091],[.0077,.0026],[.0094,.0053],
    [spigot,.008],[spigot,seat],[0,seat],[0,0]],32)
  for(const y of [.011,seat-.0045])
    d.pipe('goldTube',[0,y,0],bearing,spigot-.00005,.0024,32)
  d.cyl('goldGrip',[0,seat+collar*.5,0],radius+.00035,collar,32)
  tubing(d,seat+collar,height-.008,[upperBand])
  // Stitched white loop attaching the lower hoist corner to the mast.
  const tie=height-patterns.flag.hoist,tieEnd=c.bar-staff.tieOffset
  d.pipe('cloth',[0,tie,0],radius+.00093,radius-.00007,.022,24)
  d.sheet('cloth',[[[.011,tie-.010,0],[.011,tie+.010,0]],
    [[tieEnd,tie-.002,0],[tieEnd,tie+.013,0]]],.0013)
  for(const k of sides)d.rod('stitch',[.011,tie+.008*k,.0006],[tieEnd,tie+.005+.006*k,.0006],.00045,7)
  d.cyl('goldTube',[0,height-.005,0],radius+.00031,.011,32)
  d.ball('goldTube',[0,height+.002,0],[radius,crown-.002,radius],24,12)
  for(const k of sides){
    d.box('goldGrip',[.017,height,.0108*k],[.043,.024,.0034],.0016)
    d.cyl('goldTube',[c.bar,height,.0123*k],.006,.0035,20,[90,0,0])
    d.ball('alloy',[c.bar,height,.014*k],[.0038,.0038,.0015],12,6)
    d.cyl('iron',[.02,height-.006,.0125*k],.0013,.001,10,[90,0,0])
  }
}
function flagHinge(d){
  const {outer,bore,reach,sleeve}=staff
  d.cyl('goldGrip',[0,0,0],.00827,.018,20,[90,0,0])
  d.cyl('steel',[0,0,0],.0036,.025,16,[90,0,0])
  d.pipe('goldTube',[(reach+.005)*.5,0,0],outer,bore,reach-.005,26,[0,0,-90])
  d.pipe('goldGrip',[reach-.012,0,0],.00865,bore,.024,24,[0,0,-90])
  const start=.039,end=reach-.024
  d.pipe('cloth',[(start+end)*.5,0,0],sleeve,outer,end-start,22,[0,0,-90])
  for(const x of [start+.005,end-.005])d.ring('stitch',[x,0,0],sleeve,.00064,20,5,[0,0,90])
  // The hinge can pass over centre before the catch takes the load.
  d.box('goldTube',[.023,-.0087,0],[.039,.004,.008],.0014)
  d.rod('iron',[.012,-.011,-.006],[.012,-.011,.006],.0024,12)
}
function flagSlide(d){
  const {nose,rod,rodLength}=staff
  d.pipe('goldTube',[-rodLength*.5,0,0],rod,rod-.00085,rodLength,22,[0,0,-90])
  d.rod('goldTube',[0,0,0],[nose-.004,0,0],.00735,18)
  d.pipe('goldGrip',[.0038,0,0],.0087,.0073,.0076,20,[0,0,-90])
  d.ball('goldTube',[nose-.007,0,0],[.007,.0086,.0086],18,8)
}
function flagBracket(d){
  const H=c.height
  // Ladder struts are on the back of the rail. Keep both channels
  // open at the front, including the ends after the shell is removed.
  for(const y of [.215,1.202]){
    d.box('steel',[0,y,-.083],[.044,.037,.095],.004)
    d.rod('iron',[0,y-.071,-.048],[0,y,-.118],.0085)
    d.box('titanium',[0,y,-.056],[.159,.054,.013],.005)
    for(const x of [-.058,.058])d.cyl('iron',[x,y,-.047],.004,.016,12,[90,0,0])
    // A split clamp round the left rail of the ladder and the arm to it, at both ends:
    // AS11-40-5863 and 5866 show the upper one, S69-38755 the lower. Sizes are estimates.
    d.box('steel',[c.railX,y,(c.railZ-.061)/2+c.railRadius/2],[.018,.032,-.061-c.railZ-c.railRadius],.003)
    d.pipe('steel',[c.railX,y,c.railZ],c.railRadius+.005,c.railRadius,.044,26)
    d.box('steel',[c.railX,y,c.railZ-c.railRadius-.011],[.012,.03,.018],.002)
    d.rod('iron',[c.railX-.013,y,c.railZ-c.railRadius-.012],[c.railX+.013,y,c.railZ-c.railRadius-.012],.004,10)
  }
  // End brackets with an open centre between the mounts. The flexible
  // insulation is stripped off before the gloves reach behind the poles.
  for(const [a,b] of [[.004,.33],[.812,H-.005]]){
    const y=(a+b)*.5,h=b-a
    d.box('steel',[0,y,-.044],[.16,h,.009],.003)
    d.box('insulation',[0,y,-.035],[.157,h-.003,.009],.003)
    d.box('gold',[0,y,-.029],[.155,h-.005,.003],.001)
  }
  d.box('steel',[.071,.571,-.097],[.02,.508,.013],.003)
  for(const y of [c.pinY,c.secondY])d.box('steel',[.071,y,-.062],[.017,.021,.073],.002)
  d.box('steel',[c.upperX,.346,-.04],[.058,.074,.012],.001)
  d.box('titanium',[c.upperX,.361,-.027],[.054,.028,.016],.003)
  for(const y of [.011,H-.011]){
    d.box('titanium',[0,y,.006],[.156,.019,.094],.004)
    d.box('insulation',[0,y,.006],[.158,.009,.087],.003)
  }
  // Blocks at the ends keep the rolled packet away from hot brackets.
  d.box('insulation',[0,.025,.006],[.145,.009,.079],.002)
  d.box('insulation',[0,H-.033,.006],[.145,.025,.079],.002)
  // The pip pin crosses an eye on the stationary rail. The boss stays
  // behind when the shell and its captive release pin move outwards.
  for(const y of [c.pinY,c.secondY])d.pipe('steel',[c.pinX,y,.011],.0085,.0049,.079,20,[90,0,0])
  for(const x of [c.upperX,c.lowerX]){
    for(const y of c.springY){
      const spread=x===c.upperX?c.bar:0
      d.box('titanium',[x-spread*.5,y,-.026],[.047+spread,.021,.004],.0012)
      d.box('insulation',[x-spread*.5,y,-.011],[.018+spread,.018,.012],.003)
    }
  }
}
function flagSpring(d){
  d.rod('steel',[0,-.01,0],[0,.01,0],.0035,12)
  for(let k=1;k<c.leaf.length;k++){
    const [x,z]=c.leaf[k-1],[a,b]=c.leaf[k]
    d.sheet('titanium',[[[x,-.008,z],[x,.008,z]],[[a,-.008,b],[a,.008,b]]],.0014)
  }
  const [x,z]=c.leaf.at(-1)
  d.rod('iron',[x,-.008,z],[x,.008,z],.0022,14)
}
function flagWrap(d){
  const H=c.height
  // A removable three-sided steel shroud, insulating core, aluminium
  // liner and a quilted inner blanket. No attachment at the top edge.
  function panel(material,width,z,t){
    const edge=width/2,x=c.pinX,slot=.006
    let prev=0
    for(const y of [c.pinY,c.secondY]){
      d.box(material,[0,(y-slot+prev)/2,z],[width,y-slot-prev,t])
      d.box(material,[(x-slot-edge)/2,y,z],[edge+x-slot,2*slot,t])
      d.box(material,[(x+slot+edge)/2,y,z],[edge-x-slot,2*slot,t])
      prev=y+slot
    }
    d.box(material,[0,(H+prev)/2,z],[width,H-prev,t])
  }
  panel('steel',.181,.075,.004)
  panel('insulation',.17,.07,.006)
  panel('aluminium',.168,.0655,.003)
  panel('gold',.166,.061,.006)
  for(const k of sides){
    d.box('steel',[.088*k,H/2,.017],[.005,H,.12],.002)
    d.box('blanket',[.0835*k,H/2,.012],[.0035,H-.008,.106],.0016)
    d.rod('iron',[k*.088,.006,-.041],[k*.088,H-.006,-.041],.0029,8)
    d.rod('aluminium',[k*.085,.006,.076],[k*.085,H-.006,.076],.0023,10)
    for(let j=0;j<9;j++){
      const y=.041+j*(H-.082)/8
      d.cyl('iron',[k*.074,y,.078],.0039,.0024,9,[90,0,0])
    }
  }
  const x=c.handleX,y=c.handleY
  for(const a of [-1,1]){
    d.box('aluminium',[x,y+.094*a,.082],[.042,.034,.009],.003)
    d.cyl('iron',[x,y+.094*a,.088],.005,.004,12,[90,0,0])
  }
  const handle=arc(22,t=>[x,y+.085*Math.cos(t*Math.PI),.087+.076*Math.sin(t*Math.PI)**.48])
  d.sheet('betaTape',handle.map(([a,b,z])=>[[a-.014,b,z],[a+.014,b,z]]),.003)
  for(const k of sides)d.tube('stitch',handle.map(([a,b,z])=>[a+.012*k,b,z]),.0013,6)
  for(const y of [c.pinY,c.secondY])d.pipe('iron',[c.pinX,y,.083],.013,.0049,.021,28,[90,0,0])
  // Small legible game cues. The wording and sequence numbers are
  // interpretive, not a transcription of lettering on the flown package.
  const glyph={P:[6,5,6,4,4],U:[5,5,5,5,7],L:[4,4,4,4,7],1:[2,6,2,2,7],2:[7,1,7,4,7]}
  for(const [order,y] of [c.pinY,c.secondY].entries()){
    const x=-.011
    d.box('cream',[x,y,.078],[.078,.095,.002],.001)
    d.box('red',[x,y+.038,.0793],[.068,.006,.0005])
    for(const [i,letter] of [...('PULL'+(order+1))].entries()){
      const digit=i===4,unit=digit?.0055:.0042
      const x0=digit?x-.023:x+(i-1.5)*.017
      const y0=y+(digit?-.018:.014)
      for(const [row,mask] of glyph[letter].entries()){
        for(let m=0;m<3;m++)if(mask & (4>>m)){
          d.box('black',[x0+unit*(m-1),y0+unit*(2-row),.0793],[unit,unit,.00051])
        }
      }
    }
    for(let n=-4;n<=4;n++){
      const len=.003*(5-Math.abs(n))
      d.box('red',[x+.014+len/2,y-.018+.003*n,.0793],[len,.003,.0005])
    }
    d.box('red',[x+.0049,y-.018,.0793],[.02,.008,.0005])
  }
}
function flagStrip(d){
  // Folded Beta cloth loop on the thermal pouch. Origin on the stitch.
  const u=arc(27,t=>{
    const a=(.052+.896*t)*Math.PI*2
    return [.028*Math.sin(a),-.054+.054*Math.cos(a),.042*(1-Math.cos(a))]
  })
  d.sheet('betaTape',u.map(([x,y,z])=>[[x,y-.008,z-.009],[x,y+.008,z+.009]]),.0026)
  for(const k of sides)d.tube('stitch',u.map(([x,y,z])=>[x,y+.006*k,z+.007*k]),.001,6)
  d.box('betaTape',[0,.001,0],[.043,.035,.006],.002)
}
function flagPin(d){
  d.rod('titanium',[0,0,-.074],[0,0,.015],.0044,22)
  d.cyl('steel',[0,0,.015],.009,.014,16,[90,0,0])
  d.rod('steel',[-.011,0,.024],[.011,0,.024],.004,12)
  // A return bend at each end leaves room for the pressurised fingers.
  const bow=sides.flatMap(k=>arc(19,t=>[0,k*(c.run+c.loop*Math.sin(Math.PI*t)),c.hub+k*c.loop*Math.cos(Math.PI*t)]))
  d.tube('steel',[...bow,bow[0]],.0039,9)
  d.box('red',[0,0,.103],[.01,.082,.019],.003)
  d.box('red',[0,.003,.017],[.011,.02,.012],.003)
}
export const banner={flagpole,flagTop,flagHinge,flagSlide,flagWrap,flagBracket,flagSpring,flagPin,flagStrip}
