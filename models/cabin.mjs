import {portFrames,commandPanes,hatchDoor,boostMasks} from './ports.mjs'
import {lmCabin} from './lmCabin.mjs'
// Apollo CSM, Spacecraft News Reference, vol. H, pp. 71–73, 83–96.
// The main console is almost 7 ft wide x 3 ft high. Its plane is separate
// from the couches and cabin, and has its own millimetre layout in console.mjs.
import {sides,around,arc,bareMetal,dressed} from './kit.mjs'
import {place,scale,outlines,bolts,dials,tapes,wheels,readouts,lamps,dsky,dskyKeys} from './console.mjs'
const normal=[90,0,0],lateral=normal,across=[0,0,90]
function fastener(d,x,y,z,r=.0045){
  d.cyl('aluminium',[x,y,z],r,.0042,9,normal)
  d.box('iron',[x,y,z+.0021],[r*1.46,.001,.0007],0,[0,0,(x+y)*813])
}
function toggle(d){
  d.cyl('black',[0,0,.002],.011,.006,12,normal)
  d.cyl('chrome',[0,0,.006],.008,.005,6,normal)
  d.ball('iron',[0,0,.01],[.005,.005,.006],10,6)
  d.rod('chrome',[0,0,.008],[0,.011,.025],.0021,8)
  d.rod('cream',[0,.01,.023],[0,.019,.034],.0036,8,.0048)
}
function guard(d){
  toggle(d)
  for(const k of sides)d.tube('aluminium',[[.015*k,-.021,.002],[.015*k,-.021,.024],[.015*k,-.018,.027],[.015*k,.017,.027],[.015*k,.021,.023],[.015*k,.021,.002]],.0016,7)
}
function selector(d){
  d.cyl('titanium',[0,0,.003],.015,.006,24,normal)
  d.cyl('black',[0,0,.01],.013,.015,14,normal)
  d.box('black',[0,0,.022],[.011,.031,.015],.004)
  d.box('cream',[0,.009,.029],[.0026,.014,.002])
}
function flightBall(d){
  d.cyl('black',[0,0,.008],.1,.023,48,normal)
  d.pipe('consoleRim',[0,0,.023],.103,.093,.028,48,normal)
  d.pipe('black',[0,0,.027],.094,.085,.033,48,normal)
  d.ring('darkMetal',[0,0,.037],.09,.005,48,8,normal)
  d.ball('scaleBall',[0,0,.018],[.087,.087,.056],48,26)
  for(const k of sides){
    d.box('caution',[k*.023,0,.075],[.025,.002,.003])
    d.box('caution',[k*.01,-.002,.075],[.002,.006,.003])
    d.box('dark',[0,k*.08,.047],[.103,.006,.009])
    d.box('dark',[k*.081,0,.049],[.005,.092,.009])
    for(let j=-5;j<=5;j++){
      d.box('cream',[j*.008,k*.081,.053],[.0015,j%2===0?.006:.003,.002])
      d.box('cream',[k*.081,j*.008,.054],[j%2===0?.006:.003,.0014,.003])
    }
  }
  around(12,t=>fastener(d,.096*Math.cos(t*Math.PI/180),.096*Math.sin(t*Math.PI/180),.04))
}
function meterNeedle(d){
  d.box('cream',[0,.002,.009],[.021,.003,.002])
  d.box('orange',[.007,.002,.011],[.006,.003,.002])
}
// Columbia's own switches. The guards between neighbours are part of each switch,
// so a row of them reads as the continuous run of loops in photograph S67-23078.
const pitch=33.5*scale/1000 // spacing of neighbouring switches
function switchMount(d){
  d.cyl('darkMetal',[0,0,.0025],.0098,.005,6,normal)
  d.cyl('chrome',[0,0,.0065],.0062,.004,10,normal)
  for(const k of sides)d.tube('aluminium',[[k*pitch/2,-.0145,0],[k*pitch/2,-.0145,.019],[k*pitch/2,-.0115,.0225],[k*pitch/2,.0115,.0225],[k*pitch/2,.0145,.019],[k*pitch/2,.0145,0]],.0013,5)
}
const lever=(d,lean)=>{
  const tip=.021*Math.cos(lean),side=.021*Math.sin(lean)
  d.rod('chrome',[0,0,.006],[0,side*.7,.006+tip*.7],.0022,7)
  d.box('pearl',[0,side*.88,.006+tip*.88],[.0088,.0034,.0105],.0012,[-lean*180/Math.PI,0,0],1)
}
function cmToggle(d){switchMount(d);lever(d,.44)}
function cmCentre(d){switchMount(d);lever(d,0)}
// Hinged covers keep the pyrotechnic and engine switches from being knocked.
function cover(d,striped){
  d.box('consoleRim',[0,.0045,.0115],[.0205,.027,.023],.002,undefined,1)
  for(const k of sides)d.box('consoleRim',[k*.0092,-.014,.008],[.0022,.014,.016])
  d.box('dark',[0,-.0105,.0125],[.0135,.005,.012])
  d.box('aluminium',[0,-.0135,.0165],[.011,.0022,.004])
  if(striped)for(let i=0;i<4;i++)d.box(i%2?'black':'caution',[0,-.0055+i*.0066,.0232],[.0205,.0066,.0008])
}
function cmCover(d){cover(d,false)}
function cmStripedCover(d){cover(d,true)}
function cmKnob(d){
  d.cyl('consoleRim',[0,0,.0015],.0255,.003,32,normal)
  d.panel('interior',[[-.0035,.0215],[.0035,.0215],[.0088,.004],[.0058,-.024],[-.0058,-.024],[-.0088,.004]],.011,.016)
  d.box('black',[0,.0145,.0193],[.0013,.012,.0008])
}
function cmNeedle(d){
  d.panel('pearl',[[-.0012,-.006],[.0012,-.006],[.0007,.0205],[-.0007,.0205]],.0022,.0012)
  d.cyl('black',[0,0,.002],.0036,.004,12,normal)
}
// Two pointers meet in each vertical meter, one from either side.
function cmPointer(d){d.panel('orange',[[-.004,-.0028],[.0035,0],[-.004,.0028]],.0016,.0014)}
function lens(d){d.box('lens',[0,0,.0012],[1,1,.0016])}
// Figure 3-1 of the Apollo Operations Handbook. Legends come from scripts/panel.mjs.
function instrumentPanel(d){
  const mm=v=>v/1000
  const at=(panel,x,y)=>place(panel,x,y).map(mm)
  for(const ring of outlines){
    const xy=ring.map(p=>p.map(mm))
    d.panel('face',xy,-.004,.008)
    d.panel('rubber',xy,-.046,.076)
  }
  // Structure behind the seams between the three panels.
  for(const x of [-.452,.448])d.box('rubber',[x,-.09,-.05],[.07,.66,.06])
  for(const {x,y} of bolts){
    d.cyl('aluminium',[mm(x),mm(y),.0012],.0058,.0024,10,normal)
    d.cyl('black',[mm(x),mm(y),.0026],.0026,.0008,6,normal)
  }
  for(const {x,y,r} of dials)d.ring('consoleRim',[mm(x),mm(y),.002],mm(r+2),.0034,28,6,normal)
  for(const {x,y,w,h} of tapes)for(const k of sides){
    d.box('consoleRim',[mm(x+k*(w/2+1.6)),mm(y),.004],[.003,mm(h+6),.008],.0009,undefined,1)
    d.box('consoleRim',[mm(x),mm(y+k*(h/2+1.6)),.004],[mm(w),.003,.008],.0009,undefined,1)
  }
  for(const {x,y} of wheels)d.cyl('rubber',[mm(x),mm(y),-.004],.0115,.0105,20,[0,0,90])
  for(const {x,y,w,h} of Object.values(readouts))for(const k of sides){
    d.box('darkMetal',[mm(x),mm(y+k*(h/2+1.2)),.002],[mm(w+4),.0024,.004])
    d.box('darkMetal',[mm(x+k*(w/2+1.2)),mm(y),.002],[.0024,mm(h),.004])
  }
  // Push-button lights stand proud of the panel. Their legends are printed on the caps.
  for(const {x,y,w,h,round,id} of lamps)if(!round&&h>14&&id!=='NO AUTO ABORT')d.box('face',[mm(x),mm(y),.0025],[mm(w),mm(h),.005],.0008,undefined,1)
  {
    const x=mm(dsky.x),y=mm(dsky.y)
    for(const k of sides){
      d.box('darkMetal',[x+k*.0885,y,.003],[.003,.206,.006])
      d.box('darkMetal',[x,y+k*.1035,.003],[.18,.003,.006])
    }
    for(const [u,v] of dskyKeys){
      const [X,Y]=at(2,u,v);d.box('face',[X,Y,.0035],[.022,.0215,.007],.0012,undefined,1)
    }
  }
  { // Entry monitor: the scroll unit and its cover plate.
    const [x,y]=at(1,1491,566)
    for(const k of sides){
      d.box('consoleRim',[x,y+k*.066,.003],[.114,.003,.006])
      d.box('consoleRim',[x+k*.0565,y,.003],[.003,.132,.006])
    }
    const [u,v]=at(1,1592,532);d.box('face',[u,v,.004],[.031,.055,.008],.001,undefined,1)
  }
  { // Post-landing vent valve handle.
    const [x,y]=at(2,2490,385)
    d.box('interior',[x,y,.018],[.019,.088,.02],.006);d.cyl('darkMetal',[x,y,.006],.011,.014,16,normal)
  }
  { // Large guarded lever of the direct-on engine switch.
    const [x,y]=at(1,1113,1106)
    for(const k of sides)d.tube('aluminium',[[x+k*.018,y-.022,0],[x+k*.018,y-.022,.026],[x+k*.018,y+.022,.026],[x+k*.018,y+.022,0]],.0017,6)
    d.cyl('darkMetal',[x,y,.004],.0125,.008,6,normal)
    d.rod('chrome',[x,y,.006],[x,y-.011,.026],.0036,10)
    d.rod('pearl',[x,y-.009,.022],[x,y-.016,.035],.005,10,.0065)
  }
}
function dskyDigit(d){d.box('greenDigits',[0,0,0],[.012,.016,.002])}
function warningLight(d){d.box('annunciator',[0,0,.003],[.052,.006,.004])}
// Heat-shield datum. +Y is the launch axis, +Z the unified-hatch side.
// Armalon pans span steel tubing. The restraint and side supports follow
// the three folding couches illustrated on p.72.
// A cloth sling between the couch's side tubes: hemmed round each tube, slack in
// the middle and drawn into shallow puckers at the hem. `rows` are [y, z] along
// the couch, metres; `back` faces the sling forward instead of up. Estimates.
const slingHalf=.232,slingSag=.007,slingPucker=.0025,slingCloth=.004
const slingAcross=[-1.13,-1.12,-1.06,-.97,-.82,-.55,-.2,.2,.55,.82,.97,1.06,1.12,1.13]
function sling(d,rows,back){
  const [uy,uz]=back?[-.12,.99]:[1,.08]
  d.sheet('cabinCloth',rows.map(([y,z],i)=>slingAcross.map(t=>{
    const a=Math.abs(t),over=Math.max(0,a-1)/.13
    // Past the tube's crown the hem turns down its outer side.
    const rise=.012-slingSag*Math.max(0,1-a*a)-.034*over**2+slingPucker*(i%2?1:-1)*a**6*(1-over)
    return [slingHalf*t,y+uy*rise,z+uz*rise]
  })),slingCloth)
}
// A stuffed pad: round at the corners in plan, and fuller in the middle than at
// its seams, which run round it at half its height.
const padPuff=[[-1,.62],[-.93,.36],[-.7,.13],[-.33,.015],[0,0],[.33,.015],[.7,.13],[.93,.36],[1,.62]] // height, inset, as shares of half the height
const padCorner=7 // points to a corner
function cushion(d,id,p,[w,h,l],corner,rot){
  const half=h*.5
  d.loft(id,padPuff.map(([y,inset])=>{
    const e=inset*half,reach=Math.min(w,l)*.5-e,r=Math.min(corner,reach*.96),x=w*.5-e-r,z=l*.5-e-r
    return [y*half,[0,1,2,3].flatMap(q=>Array.from({length:padCorner},(_,i)=>{
      const a=(q+i/(padCorner-1))*Math.PI/2
      return [(q===0||q===3?x:-x)+r*Math.cos(a),(q<2?z:-z)+r*Math.sin(a)]
    }))]
  }),p,rot)
}
// The headrest carries the back of the pressure helmet. For an entry without suits, pads 5 x 13 x 2 in
// raise the bare head to the eye position it has in the helmet (Apollo Operations Handbook, Block II,
// volume 1, 2.12.5.4.9). So the bare headrest is lower than a bare head by the thickness of the pad. m.
const restTop=.5145,restAt=.868,entryPad=[.33,.051,.127]
/** Black sponge, with a pocket at each end that slips over the headrest. */
function headrestPad(d){
  const [w,h,l]=entryPad,pocket=.045,wall=.006 // m, the pockets by eye
  cushion(d,'rubber',[0,restTop+h/2,restAt],[w,h,l],.02)
  for(const k of sides){
    d.box('rubber',[k*(w/2-wall/2),restTop-.018,restAt],[wall,.05,l*.9],.002)
    d.box('rubber',[k*(w/2-pocket/2),restTop-.043,restAt],[pocket,wall,l*.9],.002)
  }
}
function couch(d){
  for(const k of sides){
    const x=k*.247
    d.tube('steel',[[x,.426,.979],[x,.46,.733],[x,.53,-.051],[x,.582,-.146],[x,.892,-.192],[x,.952,-.236],[x,.948,-.564],[x,.894,-.621]],.021,12)
    d.box('consoleRim',[x,.527,-.088],[.044,.134,.185],.022)
    for(const z of [-.114,.619]){
      d.cyl('darkMetal',[x,.517,z],.049,.065,18,across)
      d.cyl('aluminium',[x,.517,z],.026,.079,12,across)
    }
  }
  // The seat and back are cloth slings laced round the side tubes, not slabs.
  sling(d,[[.873,.475],[.733,.493],[.54,.512],[.341,.532],[.141,.548],[-.04,.563]].map(([z,y])=>[y,z]),false)
  for(const s of sides)cushion(d,'rubber',[s*.185,.569,.378],[.057,.069,.592],.028,[5.2,0,0])
  cushion(d,'rubber',[0,restTop-.049,.844],[.312,.042,.312],.05)
  cushion(d,'cabinCloth',[0,restTop-.0325,restAt],[.31,.065,.286],.055)
  sling(d,[[.592,-.142],[.668,-.153],[.746,-.165],[.824,-.176],[.888,-.186]],true)
  cushion(d,'cabinCloth',[0,.928,-.393],[.45,.058,.376],.05)
  d.box('interior',[0,.967,-.676],[.479,.226,.063],.023)
  for(const z of [.745,.04,-.13,-.624])d.cyl('titanium',[0,z<-.3?.901:.471,z],.019,.534,12,across)
}
// Only the outer two couches carry controller armrests. The shoulder
// webbing and lap belt meet at a common lever-operated release.
function armrests(d) {
  for(const k of sides){
    const x=k*.247
    d.cyl('steel',[x,.619,.168],.029,.225,12)
    d.box('cabinCloth',[x,.736,.126],[.084,.067,.301],.026)
    d.box('consoleRim',[x,.738,-.068],[.079,.13,.09],.025)
    d.cyl('iron',[x,.863,-.067],.022,.194,16)
    d.box('rubber',[x,.949,-.065],[.061,.141,.067],.027,[12,0,0])
    d.box('red',[x,.997,-.024],[.029,.029,.024],.009)
  }
}
function harness(d){
  for(const k of sides){
    const across=(points,width,axis)=>d.sheet('webbing',points.map(([x,y,z])=>sides.map(i=>[k*x+(axis?0:i*width),y,z+(axis?i*width:0)])),.006)
    across([[.145,.528,.594],[.161,.611,.602],[.189,.733,.588],[.18,.836,.525],[.179,.89,.456],[.186,.927,.332],[.179,.964,.232],[.111,.979,.161],[.037,.963,.089]],.022,false)
    across([[.239,.567,.019],[.267,.696,.024],[.236,.865,.053],[.192,.921,.066],[.132,.943,.073],[.032,.961,.076]],.027,true)
    d.box('aluminium',[.174*k,.85,.533],[.061,.016,.027],.002,[32,0,0])
    d.box('iron',[.174*k,.859,.533],[.041,.011,.013],.003,[32,0,0])
    d.box('aluminium',[.047*k,.966,.097],[.046,.012,.029],.004)
    d.pipe('darkMetal',[.094*k,.952,.076],.015,.009,.014,14)
  }
  d.box('darkMetal',[0,.967,.082],[.104,.026,.071],.006)
  d.cyl('aluminium',[0,.981,.082],.032,.018,16)
  d.box('red',[0,.996,.074],[.074,.014,.029],.006)
}
// Undone, the four straps of the harness hang by themselves (couchLines.ts): one metre of webbing,
// which is stretched over each piece, the adjuster of a shoulder strap and the release.
function strapPiece(d){d.box('webbing',[0,0,0],[1,1,1])}
function strapAdjuster(d){
  d.box('aluminium',[0,0,0],[.061,.027,.016],.002)
  d.box('iron',[0,0,.009],[.041,.013,.011],.003)
}
function strapRelease(d){
  d.box('darkMetal',[0,0,0],[.104,.071,.026],.006)
  d.cyl('aluminium',[0,0,.014],.032,.018,16,[90,0,0])
  d.box('red',[0,.008,.029],[.074,.029,.014],.006)
}
function cabinHull(d){
  d.cyl('dark',[0,.248,0],1.74,.04,48)
  d.cyl('interior',[0,.283,0],1.685,.034,48)
  for(const k of sides){
    d.cyl('iron',[0,.376,.715*k],.038,2.164,16,across)
    for(const j of sides){
      d.rod('steel',[k*.994,.42,j*.68],[k*1.433,.389,j*.763],.044)
      d.rod('chrome',[k*.93,.42,j*.669],[k*1.221,.40,j*.731],.028)
      d.rod('darkMetal',[k*.95,.448,j*.691],[k*.975,.277,j*.691],.042)
    }
    d.box('interior',[k*1.208,.85,-.192],[.297,1.08,1.203],.044)
    for(let j=0;j<4;j++){
      const z=-.641+.293*j
      d.box('consoleRim',[k*1.055,.823,z],[.037,.979,.279],.009)
      for(let l=0;l<3;l++){
        d.box('cabinPaint',[k*1.024,.518+.298*l,z],[.049,.278,.245],.017)
        d.box('dark',[k*.999,.58+.298*l,z],[.025,.039,.127],.011)
        d.cyl('aluminium',[k*.976,.581+.298*l,z],.008,.124,9,lateral)
        d.box('steel',[k*.995,.521+.298*l,z],[.018,.019,.071])
      }
    }
    // Wings and remote breaker banks wrap around the outer crew.
    d.box('consoleRim',[k*.988,1.137,-.251],[.094,.462,1.026],.028,[0,0,11*k])
    for(let j=0;j<6;j++)for(let i=0;i<9;i++){
      const y=1.021+j*.053,z=-.643+i*.055
      d.cyl('steel',[(.949-.01*j)*k,y,z],.014,.043,10,across)
      d.cyl((i+j)%7?'black':'cream',[(.918-.01*j)*k,y,z],.009,.031,10,across)
    }
    d.cyl('iron',[k*.982,.79,.425],.019,.923,12)
    d.box('interior',[k*.738,.816,-.974],[.52,.993,.336],.061)
    d.box('consoleRim',[k*.739,.947,-.775],[.429,.579,.082],.036)
    for(let i=0;i<7;i++)d.box('dark',[k*.734,.721+i*.069,-.732],[.38,.029,.019])
    for(let j=-1;j<=1;j++)d.cyl('steel',[k*.724+j*.122,.617,-.798],.052,.056,20,normal)
    // Curved cabin insulation and side window recesses.
    d.box('porcelain',[k*.767,.681,1.143],[.396,.879,.15],.051,[-15,0,0])
    d.box('consoleRim',[k*.779,.713,1.035],[.325,.414,.034],.016)
    for(let j=0;j<10;j++){
      d.box('dark',[k*.779,.567+j*.033,1.014],[.287,.012,.044])
    }
    d.rod('cabinGrey',[k*.854,1.274,.979],[k*.857,1.24,.594],.027,12)
    d.rod('lamp',[k*.838,1.201,.928],[k*.839,1.201,.653],.009,12)
    d.rod('steel',[k*1.079,1.243,.01],[k*1.091,1.893,.013],.022,10)
    d.box('cabinPaint',[k*.901,1.213,.654],[.184,.13,.467],.031)
  }
  for(let j=-2;j<=2;j++)d.cyl('aluminium',[j*.401,.368,.137],.015,1.835,8,lateral)
  d.box('interior',[0,1.394,-.67],[1.764,.403,.388],.062)
  d.box('iron',[0,.91,-1.254],[1.139,1.3,.319],.043)
  d.box('consoleRim',[0,.857,-1.069],[.91,.913,.158],.012)
  for(const k of sides){
    d.pipe('steel',[k*.124,1.056,-.908],.085,.056,.202,24,normal)
    d.pipe('rubber',[k*.124,1.056,-.79],.074,.043,.068,24,normal)
    d.cyl('glass',[k*.124,1.056,-.817],.043,.017,24,normal)
    for(let i=0;i<8;i++)d.box('dark',[.201*k,.494+i*.041,-.979],[.343,.017,.013])
  }
  // The forward bulkhead and the tunnel to Eagle, 0.82 m across. The tunnel's far end
  // is left dark: the men who go up it are out of sight from the couches by then.
  d.pipe('interior',[0,2.306,0],.736,.43,.211,32)
  d.pipe('steel',[0,2.182,0],.543,.398,.062,40)
  d.pipe('interior',[0,2.81,0],.47,.41,.8,32)
  d.cyl('dark',[0,3.22,0],.47,.02,32)
}
// The forward hatch, drawn apart from the hull because it is taken out for the visits
// to Eagle and stowed (cabin.ts).
function cabinHatch(d){
  d.cyl('porcelain',[0,2.182,0],.392,.048,40)
  d.ring('dark',[0,2.154,0],.355,.012,32,6)
  d.circle(8,()=>d.cyl('iron',[0,2.147,.321],.018,.026,8))
}
function coverLiner(d) {
  // Hollow pressure shell. The cut follows the side hatch. Keep this mesh
  // separate so the external tower can be omitted in the onboard camera.
  let layer='cone(1.821,.676,2.273,segs=56) | cut(cone(1.792,.641,2.287,segs=56)) | cut(box(1.039,1.5,.961) | rot(-26.5,0,0) | move(0,-1.496,-.275))'
  for(const k of sides){
    layer+=' | cut(box(.504,.725,1.122) | move('+(k*.635)+',-.914,.397))'
    layer+=' | cut(box(1.03,.57,.612) | move('+(k*1.55)+',-.673,-.487))'
  }
  d.add('interior',layer,[0,1.4,0])
  // Each reveal is closed against the conical pressure shell. Without
  // the intersection a nearby aperture can leak a sightline *behind*
  // the opposite window, or vignette the 35° index on the near pane.
  const trim=' | intersect(cone(1.809,.667,2.276,segs=56))'
  for(const k of sides){
    d.add('cabinGrey','box(.552,.774,1.174) | cut(box(.485,.701,1.201)) | move('+(k*.635)+',-.914,.435)'+trim,[0,1.4,0])
    d.add('cabinGrey','box(1.141,.612,.652) | cut(box(1.171,.54,.593)) | move('+(k*1.563)+',-.673,-.487)'+trim,[0,1.4,0])
  }
  // The hatch frame is one member, with no seams in it. Its forward corners are cut
  // back to the inner edges of the round windows (.48 m, ports.ts), which they covered.
  d.add('cabinPaint','box(1.12,.359,1.055) | cut(box(.852,.51,.758))'+
    sides.map(k=>' | cut(box(.2,.6,.5) | move('+(k*.575)+',0,.45))').join(''),[0,1.05,1.412],[-28.8,0,0])
  d.pipe('interior',[0,.282,0],1.832,1.661,.055,64)
}
// Columbia's painted structure is the grey-green of S75-22747 (a trainer).
const columbia={...bareMetal,interior:'cabinPaint',consoleRim:'cabinGrey',porcelain:'cabinPaint'}
// Armalon is Teflon-impregnated glass cloth.
const seat={...columbia,cabinCloth:'armalon',interior:'upholstery',consoleRim:'upholstery'}
// Its large faces are sheets screwed to the frame behind them.
const walls={...columbia,interior:'cabinPanel',consoleRim:'greyPanel'}
export const cabin={...lmCabin,...dressed(columbia,{portFrames,hatchDoor,cabinHatch}),...dressed(walls,{cabinHull,coverLiner}),
  ...dressed(seat,{couch,headrestPad,armrests,harness,strapPiece,strapAdjuster,strapRelease}),commandPanes,boostMasks,toggle,guard,selector,flightBall,meterNeedle,instrumentPanel,cmToggle,cmCentre,cmCover,cmStripedCover,cmKnob,cmNeedle,cmPointer,lens,dskyDigit,warningLight}
