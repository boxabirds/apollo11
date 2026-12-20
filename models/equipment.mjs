// MESA reconstruction in its lowered position. Y=0 is work height,
// +Z runs into the quadrant. Keep the rails and tool clips on the
// descent stage when the folding work surface swings out beneath them.
const sides=[-1,1]
export function mesa(d){
  for(const k of sides){
    d.rod('steel',[k*.716,-.46,.214],[k*.716,.992,.214],.021,10)
    d.box('gold',[k*.724,.529,.289],[.074,1.117,.25],.012)
    d.box('iron',[k*.723,.992,.219],[.08,.085,.091],.009)
    d.box('steel',[k*.543,-.042,.113],[.044,.092,.102],.009)
    d.rod('steel',[k*.501,-.054,.101],[k*.585,-.054,.101],.024,16)
  }
  d.box('dark',[0,.313,.632],[1.44,1.262,.11],.024)
  d.box('foil',[0,.392,.547],[1.408,1.041,.073],.018)
  for(let i=0;i<4;i++){
    const a=i*.351-.5265
    d.box('insulation',[a,.759,.169],[.318,.26,.077],.009)
    d.box(i===0?'foil':i===1?'kapton':i===2?'blanket':'gold',[a,.762,.089],[.313,.236,.143],.019)
    d.box('webbing',[a,.77,.012],[.315,.034,.009])
    d.box('titanium',[a+.04,.77,.004],[.063,.053,.017],.004)
    d.rod('aluminium',[a-.167,.625,.126],[a-.167,.921,.126],.008)
    d.box('aluminium',[a,.632,.231],[.346,.014,.556],.005)
    if(i>=2){
      d.cyl('iron',[a,.719,.084],.092,.228,20,[90,0,0])
      d.cyl('titanium',[a,.719,-.034],.086,.01,20,[90,0,0])
      d.cyl('aluminium',[a,.719,-.049],.036,.035,12,[90,0,0])
      d.cyl('darkMetal',[a,.719,-.068],.022,.006,12,[90,0,0])
    }
  }
  for(const y of [.95,.006,-.288])d.rod('steel',[-.728,y,.144],[.728,y,.144],.014)
  d.tube('blanket',[[-.652,.11,.202],[-.642,.73,.132],[-.535,.916,.101],[-.14,.965,.146]],.016)
  d.tube('iron',[[.673,.136,.125],[.664,.797,.098],[.436,.947,.059]],.009)
  for(const x of [-.695,-.445,-.108,.064,.391,.571,.668]){
    d.box('aluminium',[x,.022,-.024],[.034,.054,.348],.004)
    d.box('darkMetal',[x,.032,-.201],[.04,.052,.018],.004)
  }
  // The extension, scoop, hammer and tongs each have a separate clip.
  d.box('iron',[-.113,.01,-.13],[1.689,.031,.042],.005)
  for(const [x,z,h] of [[-.936,-.174,.247],[-.79,-.206,.29],[-.721,-.206,-.239],[-.601,-.394,-.246],[.551,-.108,.272],[.704,-.324,.276]]){
    const leg=Math.abs(z+.179)>.015?[[x,.014,-.13],[x,.014,z+.049]]:[[x,.014,z+.049]]
    d.tube('steel',[...leg,[x,h-Math.sign(h)*.018,z+.049],[x,h,z+.026],[x,h,z+.014]],.007)
    for(const k of sides)d.rod('titanium',[x+k*.014,h,z+.014],[x+k*.014,h,z-.007],.003)
  }
  // Blanket rail, drive tape eyes and pull-tab patches. The curtain
  // never shares the box hinge. A stowed cam cannot turn behind it.
  for(const x of [-.024,.49]){
    d.rod('aluminium',[x,.932,.117],[x,.933,-.279],.009)
    d.rod('steel',[x,.933,-.279],[x,.853,-.285],.008)
    d.cyl('iron',[x,.852,-.285],.039,.017,19,[0,0,90])
  }
  for(const x of [-.651,-.366]){
    d.box('darkMetal',[x,-.029,-.23],[.028,.039,.164],.003)
    d.cyl('iron',[x,-.026,-.312],.017,.056,16,[0,0,90])
    for(const k of sides)d.cyl('steel',[x+.027*k,-.026,-.312],.021,.005,16,[0,0,90])
  }
  // Two stand-off clips for the flat foil sleeve on the pilot’s side.
  for(const y of [.445,.612]){
    d.rod('steel',[-.685,y,.153],[-.685,y,-.054],.004)
    d.rod('aluminium',[-.689,y,-.058],[-.611,y,-.058],.005)
    for(const k of sides)d.rod('steel',[-.651+.047*k,y,-.058],[-.651+.047*k,y,-.082],.002)
  }
  // Fixed guide channels and inboard stops for the two holders.
  for(const [x,y] of [[-.544,.407],[-.329,.407],[.128,.333],[.3,.333]]){
    d.box('iron',[x,y,.334],[.021,.012,.444],.003)
    d.box('steel',[x,y+.008,.333],[.007,.004,.44])
    d.box('aluminium',[x,y+.017,.517],[.027,.036,.014],.002)
  }
}
export function mesaRack(d){
  for(const x of [.128,.3])d.box('steel',[x,.346,.114],[.022,.009,.079],.003)
  // Two fingers support the empty folded weigh bag. Each is clear of
  // the two grabs along the short sides of its upper hoop.
  for(const x of [.128,.3]){
    d.rod('aluminium',[x,.347,.132],[x,.347,-.234],.004,8)
    d.rod('steel',[x,.343,-.234],[x,.363,-.234],.003,8)
    d.tube('steel',[[x,.279,.128],[x,.343,-.034],[x,.343,-.174]],.003)
  }
}
export function swcRack(d){
  for(const x of [-.544,-.329])d.box('steel',[x,.419,.11],[.022,.01,.07],.003)
  d.box('titanium',[-.434,.47,.14],[.025,.258,.026],.004)
  // Solar Wind Composition Experiment. Two separate keeper tapes and
  // a shallow saddle support the intact instrument above the SRC.
  for(const y of [.439,.59]){
    d.box('aluminium',[-.443,y,.002],[.308,.038,.252],.004)
    d.box('darkMetal',[-.443,y,-.128],[.298,.035,.008])
    d.box('webbing',[-.369,y,-.138],[.128,.03,.012])
    d.box('aluminium',[-.556,y,-.149],[.023,.051,.049],.003)
    d.cyl('steel',[-.556,y,-.175],.006,.052,12)
  }
  d.box('titanium',[-.434,.344,-.023],[.074,.012,.304],.003)
  for(const k of sides)d.box('steel',[-.434+k*.029,.37,-.15],[.01,.041,.042],.002)
}
export function sampleTable(d){
  // Hinge lies on local X through the origin.
  d.box('aluminium',[0,0,-.168],[1.046,.022,.336],.005)
  for(const [x,w] of [[-.429,.187],[.249,.475]]){
    d.box('aluminium',[x,0,-.421],[w,.022,.17],.004)
    d.box('titanium',[x,-.011,-.506],[w,.038,.013],.002)
    for(const k of sides){
      d.box('steel',[x+k*(w/2-.007),.01,-.411],[.014,.022,.187])
      d.cyl('iron',[x+k*(w/2-.029),.011,-.485],.006,.002,10)
    }
  }
  for(const k of sides){
    d.rod('titanium',[k*.51,-.009,-.331],[k*.51,-.009,-.004],.013)
    d.cyl('iron',[k*.5,0,0],.025,.043,16,[0,0,90])
  }
  d.rod('steel',[-.531,-.008,-.336],[.537,-.008,-.336],.014,12)
  d.rod('titanium',[-.666,0,-.335],[-.519,0,-.335],.009)
  for(let i=-4;i<=4;i++)d.box('steel',[i*.115,-.012,-.191],[.007,.008,.26])
  // Separate the outer bag hoop from the working envelope above
  // the cutter tray. The wire returns through a gusset at the lip.
  d.rod('titanium',[.516,-.008,-.336],[.765,-.008,-.336],.009,12)
  d.rod('titanium',[.514,-.009,-.139],[.762,-.009,-.334],.007,10)
  d.tube('steel',[[.714,-.008,-.336],[.748,-.008,-.336],[.765,.009,-.336],
    [.765,.232,-.336],[.765,.302,-.264],[.765,.302,-.163],[.765,.333,-.155]],.007,12)
  d.box('aluminium',[.763,.224,-.336],[.021,.024,.021],.002)
  d.cyl('titanium',[.765,.333,-.155],.0075,.005,12)
  // Four positions on a slotted carrier (JSC-23454, fig. 12).
  // Spacing, standoffs and mounting on the leaf are reconstructed.
  d.box('aluminium',[.630,-.018,-.439],[.262,.004,.039],.0017)
  for(const x of [.515,.662]){
    d.box('aluminium',[x,-.019,-.379],[.033,.005,.111],.002)
    d.cyl('iron',[x,-.014,-.411],.0035,.005,10)
    d.box('darkMetal',[x,-.016,-.365],[.018,.001,.006],.0004)
  }
  for(const [x,z,bit]of [[.515,-.439,true],[.564,-.439,true],[.661,-.434,false],[.743,-.439,false]]){
    d.cyl('titanium',[x,-.014,z],.0156,.004,18)
    d.pipe('iron',[x,-.010,z],.013,.009,.005,18)
    d.cyl('aluminium',[x,.033,z],bit?.003:.0022,.089,12)
    const seat=bit?.078:.0775
    d.cyl('titanium',[x,seat-.003,z],.008,.004,18)
    d.cyl('steel',[x,seat-.001,z],bit?.014:.0125,.002,20)
    if(bit){
      d.pipe('webbing',[x,seat+.003,z],.0175,.0147,.011,20)
      d.cyl('insulation',[x,seat-.0007,z],.014,.0016,16)
    }
  }
}
export function mesaBar(d){
  d.rod('aluminium',[-.248,0,0],[.248,0,0],.011,19)
  for(const x of [-.159,.159]){
    d.tube('blanket',[[x-.067,0,0],[x-.061,0,-.071],[x-.051,0,-.08],[x+.051,0,-.08],[x+.061,0,-.071],[x+.067,0,0]],.008,11)
    for(const k of sides)d.cyl('iron',[x+k*.066,0,0],.015,.012,12,[0,0,90])
  }
}
export function mesaBlanket(d){
  d.box('blanketBlack',[0,.5,0],[.496,1,.004])
  for(const k of sides)d.box('blanket',[k*.242,.5,-.0031],[.012,1,.0027])
  for(let n=1;n<9;n++){
    d.box('insulation',[0,n*.111,-.003],[.484,.007,.002])
    for(const x of [-.19,.19])d.box('webbing',[x,n*.111,-.005],[.034,.005,.002])
  }
}
export function mesaRoll(d){
  d.cyl('blanketBlack',[0,0,0],.034,.495,28,[0,0,90])
  for(const x of [-.231,.231])d.cyl('blanket',[x,0,0],.0345,.014,28,[0,0,90])
  d.box('insulation',[0,.033,0],[.488,.005,.008])
}
export function mesaTape(d){
  d.box('blanket',[0,.5,0],[.028,1,.0026])
  for(const k of sides)d.box('webbing',[k*.012,.5,0],[.003,1,.003])
}
export function mesaTab(d){
  d.box('red',[0,0,0],[.044,.047,.006],.002)
  d.box('blanket',[0,-.009,-.002],[.038,.006,.004])
  d.rod('steel',[-.027,.011,0],[.027,.011,0],.0042,10)
}
export function swcStrap(d){
  // Remains connected to the hinge at x=0 when peeled away.
  d.box('blanket',[.109,0,0],[.218,.03,.003])
  for(const k of sides)d.box('webbing',[.107,k*.012,0],[.214,.002,.004])
  d.box('iron',[.004,0,0],[.011,.043,.012],.002)
  d.box('red',[.223,0,0],[.049,.034,.007],.003)
  d.tube('blanket',[[.203,0,0],[.206,0,-.023],[.226,0,-.031],[.247,0,-.023],[.247,0,0]],.005,10)
}


// Sliding sections are annular. The innermost clear bore is 32 mm.
// The red witness bands emerge at the stops. No solid core runs
// through either the nested staff or its stored collector.
export function windPole(d){
  d.pipe('aluminium',[0,.196,0],.020,.01945,.336,32)
  d.cone('iron',[0,.014,0],.0007,.020,.028,24)
  for(const y of [.048,.119,.355])d.pipe('steel',[0,y,0],.0208,.020,.011,28)
  d.pipe('red',[0,.118,0],.02094,.0208,.004,26)
  d.tube('titanium',[[-.02,.298,0],[-.05,.298,0],[-.057,.304,0],[-.057,.318,0]],.0027)
  d.box('steel',[-.035,.299,0],[.031,.007,.017],.002)
}
export function windSection(d){
  d.pipe('aluminium',[0,-.17,0],.0192,.01877,.339,26)
  d.pipe('red',[0,-.295,0],.01928,.0192,.012,26)
  d.pipe('steel',[0,-.00375,0],.02022,.01920,.0075,26)
  d.ring('darkMetal',[0,-.00375,0],.02022,.00069,22)
}
export function windHead(d){
  d.pipe('aluminium',[0,0,0],.018,.0162,.012,28)
  d.pipe('red',[0,.005,0],.0183,.018,.002,28)
  for(const k of sides){
    d.box('aluminium',[-.019,.008,k*.011],[.006,.019,.005],.002)
    d.cyl('steel',[-.019,.013,k*.015],.0043,.003,13,[90,0,0])
  }
}
export function windReel(d){
  d.rod('aluminium',[0,0,-.16],[0,0,.16],.013,24)
  d.rod('iron',[0,0,-.168],[0,0,.168],.004,12)
  for(const k of sides){
    d.cyl('red',[0,0,.154*k],.0144,.003,20,[90,0,0])
    d.cyl('steel',[0,0,.159*k],.014,.006,18,[90,0,0])
  }
}
// The free edge of the foil terminates in a narrow strip. The centre eye
// seats on the staff hook. Stowed width must fit inside the bore.
export function windFoot(d){
  d.rod('steel',[0,0,-.15],[0,0,.15],.00145,10)
  for(const k of sides)d.box('aluminium',[0,0,k*.033],[.0018,.009,.032])
  d.tube('steel',[[0,0,-.021],[0,-.005,-.016],[0,-.005,.016],[0,0,.021]],.00082)
}
export function swcPivot(d){
  d.box('titanium',[0,0,0],[.006,.009,.027],.001)
  for(const k of sides){
    d.rod('aluminium',[0,0,k*.012],[-.014,0,k*.012],.0029)
    d.rod('titanium',[-.014,0,k*.012],[-.014,.016,k*.012],.0026)
    d.rod('steel',[-.014,.016,k*.012],[-.03,.016,k*.012],.0025)
  }
  d.box('red',[-.014,.015,0],[.007,.004,.024])
}


// Glove clearance on the SRC closure levers. Fixed span with a flexible
// loop that folds flat once the latch or lid has reached its stop.
export function mesaLoop(d){
  for(const k of sides)d.rod('blanket',[k*.024,0,0],[k*.054,0,-.079],.0037,9)
  d.rod('webbing',[-.055,0,-.079],[.055,0,-.079],.007,12)
  d.rod('red',[-.017,0,-.079],[.017,0,-.079],.0074,12)
}

// Westinghouse lunar television camera: 269 mm along the lens axis,
// 165 mm wide, 86 mm deep, 3.29 kg. White top cover with the field-of-
// view marks, polished case, lens on the short face (69-H-152 and the
// Smithsonian unit). Origin at the centre of the case, lens along +z.
const tvLength=.269,tvWidth=.165,tvDepth=.086
export function tvCamera(d){
  d.box('chrome',[0,-.006,0],[tvWidth-.006,tvDepth-.014,tvLength-.006],.006)
  d.box('chalk',[0,tvDepth/2-.007,0],[tvWidth,.014,tvLength],.004)
  d.box('dark',[.03,tvDepth/2+.001,-.04],[.04,.004,.05],.001)
  d.cyl('chrome',[0,-.004,tvLength/2+.021],.034,.042,28,[90,0,0])
  d.cyl('iron',[0,-.004,tvLength/2+.047],.03,.012,28,[90,0,0])
  d.cyl('glass',[0,-.004,tvLength/2+.054],.024,.004,24,[90,0,0])
  d.cyl('iron',[0,-.01,-tvLength/2-.01],.013,.022,16,[90,0,0])
}
// Television tripod: a mast with three short legs hinged near its foot,
// as it stands in AS11-40-5907 and in training photograph S69-33922. The
// legs fold up along the mast for stowage in the equipment bay (S69-31569).
// Its build is not documented: the head height of about one metre is read
// from the window panorama AS11-37-5510 to 5517, against the flag in the
// same frames; the rest are estimates. Feet at y=0; legs drawn apart
// (tvTripodLeg) so that they can fold (src/world/tvDeploy.ts).
const tripodHead=1,legHinge=.22,legLength=.4
export function tvTripod(d){
  d.cyl('aluminium',[0,(.17+tripodHead-.015)/2,0],.012,tripodHead-.015-.17,16)
  d.cyl('aluminium',[0,legHinge,0],.03,.04,20)
  d.cyl('aluminium',[0,tripodHead-.03,0],.02,.03,16)
  d.cyl('iron',[0,tripodHead-.0075,0],.045,.015,24)
}
/** One leg, from its hinge along +y. */
export function tvTripodLeg(d){
  d.rod('aluminium',[0,.005,0],[0,legLength-.01,0],.008,10)
  d.cyl('iron',[0,legLength-.006,0],.016,.012,12)
}
// Apollo Lunar Surface Close-up (Gold) Camera standing on its hood.
// Proportions are scaled from AS11-40-5952, where it stands beyond the
// reflector: a box about 30 cm tall under a handle of about 40 cm.
export function closeupCamera(d){
  d.box('iron',[0,.025,0],[.15,.05,.15],.004)
  d.box('aluminium',[0,.19,0],[.12,.28,.12],.006)
  d.box('red',[0,.13,.061],[.121,.012,.004])
  d.box('chalk',[0,.335,0],[.13,.016,.13],.003)
  d.rod('chrome',[0,.34,-.045],[0,.72,-.045],.009,12)
  d.rod('black',[-.07,.725,-.045],[.07,.725,-.045],.013,12)
}
// The plaque's cover: a curved, hinged sheet of stainless steel over the
// plaque on the ladder strut (ALSJ note at 109:52:27; S69-39193 shows it
// held open on a hinge at the plaque's left edge, a latch at the other).
// Built about its hinge line so that one turn opens it. The plaque is a
// 9 by 7 5/8 inch sheet bent to a 4 inch radius (landingGear.mjs); the
// cover stands 6 mm off it and overlaps each edge by 4 mm (estimates).
const plaqueCoverShape={bend:.1016,gap:.006,half:.1183,high:.2017}
export function plaqueCover(d){
  const {bend,gap,half,high}=plaqueCoverShape,r=bend+gap,a0=-half/r
  const hinge=[r*Math.sin(a0),0,r*Math.cos(a0)-bend]
  d.sheet('steel',Array.from({length:5},(_,i)=>Array.from({length:25},(_,j)=>{
    const a=a0+2*half/r*j/24
    return [r*Math.sin(a)-hinge[0],high*(i/4-.5),r*Math.cos(a)-bend-hinge[2]]
  })),.0012)
  // Hinge knuckles at the left edge, the latch tab at the right.
  for(const y of [-.07,.07])d.cyl('steel',[0,y,0],.004,.03,8)
  const b=-a0
  d.box('steel',[r*Math.sin(b)-hinge[0]+.006,0,r*Math.cos(b)-bend-hinge[2]+.004],[.014,.03,.004],.001)
}
