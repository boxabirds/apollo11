// Allton, JSC-23454 figs. 40–42 and 101–103. Local +Z is the mouth of
// the pan and +Y the removable T handle. The handle is the same physical
// Sculta assembly used later with both core tubes.
import {sides} from './kit.mjs'
export function bulkPan(d){
  // 6061 aluminum, 390 mm with spigot. Faithful to the 93 × 152 × 152
  // envelope. The thin walls, stiffening flutes and rake are estimates.
  d.box('aluminium',[0,.001,-.002],[.092,.002,.148])
  d.box('steel',[0,.0011,.073],[.093,.0022,.006])
  d.box('aluminium',[0,.076,-.075],[.093,.152,.002])
  d.box('aluminium',[0,.151,-.023],[.093,.002,.104])
  d.box('steel',[0,.149,.028],[.093,.004,.004])
  d.box('steel',[0,.002,.072],[.092,.002,.006])
  for(const k of sides){
    d.rod('aluminium',[.024*k,.021,-.075],[.024*k,.131,-.075],.0023,10)
    d.box('aluminium',[.024*k,.003,-.01],[.003,.003,.103])
    for(const h of [.012,.141]){
      d.cyl('iron',[k*.038,h,-.076],.0027,.002,12,[90,0,0])
      d.cyl('steel',[k*.038,h,-.077],.0016,.002,10,[90,0,0])
    }
  }
  for(const k of sides){
    d.box('aluminium',[k*.0455,.076,-.023],[.002,.152,.104])
    // A diagonal front edge, with the lower corner extended as a lip.
    const end=.074
    d.loft('aluminium',[[.002,end],[.15,.029]].map(([y,z])=>[y,
      [[k*.0445,.027],[k*.0465,.027],[k*.0465,z],[k*.0445,z]]]))
    d.rod('steel',[k*.045,.001,.075],[k*.045,.15,.029],.0015,8)
    for(const y of [.03,.075,.119]){
      d.rod('aluminium',[k*.046,y,-.053],[k*.046,y,.025],.0021,10)
    }
    for(const j of [-1,1])d.cyl('iron',[k*.0464,.077+.044*j,-.059],.0028,.001,10,[0,0,90])
    d.rod('aluminium',[k*.039,.151,-.019],[k*.009,.182,-.019],.0035,10)
  }
  d.box('steel',[0,.155,-.019],[.042,.006,.045])
  d.cyl('aluminium',[0,.2475,-.019],.012,.181,18)
  d.cyl('steel',[0,.339,-.019],.0132,.033,16)
  d.cyl('titanium',[0,.372,-.019],.0119,.036,18)
  d.rod('steel',[-.0131,.373,-.019],[.0131,.373,-.019],.0024,8)
  for(const y of [.163,.324,.348])d.ring('iron',[0,y,-.019],.013,.001,16,6)
}
export function bulkClamp(d){
  // MESA support for the rectangular hoop. Tether on the outboard rail.
  for(const k of sides){
    const x=k*.113
    d.rod('steel',[x,0,.18],[x,0,.086],.0056,10)
    d.rod('aluminium',[x,0,.086],[x,.010,.086],.005,10)
    d.rod('steel',[x,-.038,.184],[x,-.019,.083],.0038,8)
    d.tube('titanium',[[x,.009,.094],[x,.012,.083],[x,.001,.077],[x,-.014,.076],[x,-.014,.063],[x,0,.062]],.003,8)
    d.box('iron',[x,-.011,.186],[.026,.045,.019],.003)
  }
}
// Two independent film hoops. The bulk bag gets two short handles so the
// entire folded frame fits sideways between the hard vacuum seals.
export function bulkRim(d){
  for(const k of sides){
    d.rod('aluminium',[k*.11,0,-.075],[k*.11,0,.075],.0024)
    d.rod('aluminium',[-.11,0,k*.075],[.11,0,k*.075],.0024)
    d.rod('blanket',[k*.11,-.003,-.07],[k*.11,-.003,.07],.0038)
    d.rod('blanket',[-.108,-.003,k*.075],[.108,-.003,k*.075],.0038)
    for(const l of sides)d.box('steel',[k*.11,0,l*.074],[.009,.009,.009],.002)
    d.tube('steel',[[k*.109,0,-.053],[k*.114,.008,-.038],[k*.114,.008,.038],[k*.109,0,.053]],.0032)
    d.rod('blanket',[k*.114,.008,-.041],[k*.114,.008,.041],.006,10)
  }
}
// Allton p. 69 lists a 70 g tether hook. Its folding, swivelling
// connection and glove-sized bail are inferred for this reconstruction.
export function bulkHook(d){
  d.rod('steel',[-.066,0,-.091],[.066,0,-.091],.0037)
  d.rod('blanket',[-.055,0,-.091],[.055,0,-.091],.0078,12)
  d.ball('steel',[0,0,0],[.007,.007,.007],16,9)
  d.rod('steel',[0,0,-.004],[0,0,-.014],.004)
  d.ring('steel',[0,0,-.01],.005,.0018,12,6,[90,0,0])
  for(const k of sides){
    d.tube('titanium',[[0,0,-.014],[k*.056,0,-.017],[k*.068,0,-.027],[k*.068,0,-.08],[k*.065,0,-.091]],.0029)
  }
  d.tube('iron',[[.066,0,-.083],[.068,0,-.067],[.079,0,-.059],[.085,0,-.066],[.081,0,-.075]],.002)
  d.rod('steel',[.081,0,-.074],[.068,0,-.079],.0012)
}
export function bulkBase(d){
  for(const k of sides){
    d.rod('aluminium',[k*.11,0,-.075],[k*.11,0,.075],.0024)
    d.rod('aluminium',[-.11,0,k*.075],[.11,0,k*.075],.0024)
    d.rod('blanket',[k*.11,-.003,-.07],[k*.11,-.003,.07],.0038)
    d.rod('blanket',[-.108,-.003,k*.075],[.108,-.003,k*.075],.0038)
  }
}
// One mass-bearing clod of fines. Its irregular central core and
// angular attached grains rotate as a unit until material breaks off.
// Drawing units are multiples of the equivalent contact radius.
function chip(d,x,y,z,r,rand){
  const polygon=(size)=>Array.from({length:4},(_,i)=>{
    const a=(i+.61*rand())*Math.PI/2,v=r*size*(.85+.31*rand())
    return [x+Math.sin(a)*v,z+Math.cos(a)*v]
  })
  d.loft('lunarRock',[[y-r*.86,polygon(.51)],[y,polygon(1)],[y+r*.84,polygon(.61)]])
}
export function looseGrain(d){
  let seed=143164
  chip(d,0,0,0,1,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
}
export function soilCharge(d){
  let seed=691011
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  chip(d,0,0,0,.88,rnd)
  for(let i=0;i<15;i++){
    const a=(2.399963*i+.3*rnd()),y=(2*i+1)/15-1
    const w=Math.sqrt(1-y*y),r=.53+.25*rnd()
    chip(d,r*w*Math.cos(a),r*y,r*w*Math.sin(a),.284+.135*rnd(),rnd)
  }
}
// Apollo 11 Lunar Photography, NSSDC 70-06. NASA JSC-07210, sections
// 4.1–4.3 and 4.8, gives the type, control layout and handle envelope.
// +Z is the lens axis. The motor sits below the optical box.
const silver='cameraPaint',front=[90,0,0],side=[0,0,90]
export function filmBody(d){
  d.box(silver,[0,0,.001],[.091,.09,.098],.01)
  d.box('iron',[0,-.044,.006],[.086,.004,.097])
  d.box(silver,[0,-.064,.006],[.09,.04,.107],.005)
  d.box('gap',[0,0,-.048],[.084,.082,.003])
  d.box(silver,[0,-.061,.06],[.079,.031,.004],.0018)
  d.box('rubber',[0,-.062,.062],[.056,.021,.002])
  for(let i=-4;i<=4;i++)d.box('dark',[0,-.062+i*.0021,.063],[.052,.0007,.0005])
  for(const k of sides){
    // Side covers, scalloped motor caps and recessed sockets.
    d.box(silver,[k*.045,-.008,.002],[.002,.068,.077],.0008)
    d.cyl(silver,[k*.046,.007,.014],.029,.004,32,side)
    d.cyl('steel',[k*.048,.007,.014],.026,.0009,32,side)
    d.cyl(silver,[k*.0485,.007,.014],.025,.001,32,side)
    d.cyl('steel',[k*.045,-.062,-.026],.013,.003,20,side)
    d.cyl('rubber',[k*.047,-.062,-.026],.01,.002,18,side)
    d.cyl('iron',[k*.049,-.062,-.026],.006,.002,12,side)
    for(const z of [-.034,.036])for(const y of [-.073,-.053,-.036,.029]){
      d.cyl('steel',[k*.0458,y,z],.0018,.0015,10,side)
      d.box('iron',[k*.0467,y,z],[.0005,.00058,.002],0,[-29,0,0])
    }
  }
  d.box('steel',[0,.045,-.016],[.035,.004,.033],.0011)
  d.box('black',[0,.048,-.016],[.029,.003,.021],.001)
  d.cyl('darkMetal',[0,.048,-.033],.009,.006,16)
  // The 60 mm Biogon, with the projecting part of the barrel inside
  // the sunshade. Keep the front glass behind the lip.
  d.cyl('darkMetal',[0,0,.052],.041,.01,36,front)
  d.cyl('black',[0,0,.067],.0355,.027,40,front)
  for(const [z,r,m] of [[.057,.039,'black'],[.061,.038,'iron'],[.066,.039,'rubber'],[.071,.037,'black'],[.076,.039,'rubber'],[.081,.037,'iron']]){
    d.cyl(m,[0,0,z],r,.004,40,front)
  }
  for(const k of sides){
    const z=k<0?.066:.076
    d.box('iron',[k*.042,0,z],[.015,.009,.007],.001)
    d.box('black',[k*.05,.002,z],[.004,.025,.014],.0015)
    for(let j=-2;j<=2;j++)d.box('dark',[k*.052,j*.004+.002,z],[.001,.001,.012])
  }
  d.cone('black',[0,0,.104],.032,.039,.046,44,front)
  d.pipe('rubber',[0,0,.129],.041,.029,.012,44,front)
  d.pipe('iron',[0,0,.135],.041,.037,.002,44,front)
  d.pipe('gap',[0,0,.131],.037,.026,.004,44,front)
  d.ball('cameraGlass',[0,0,.127],[.027,.027,.0057],44,20)
  d.pipe('darkMetal',[0,0,.133],.033,.032,.0014,44,front)
  d.pipe('darkMetal',[0,0,.132],.027,.0258,.0034,44,front)
  d.box('iron',[0,.039,.127],[.012,.019,.006],.0012)
  d.cyl('steel',[0,.044,.13],.0019,.001,10,front)
  shutter(d)
}
// The shoe slides over the controller's tapered rails. The linkage
// runs up the front of the motor to the existing shutter button.
function shutter(d){
  d.box('steel',[0,-.085,.005],[.046,.006,.074],.002)
  d.box('darkMetal',[0,-.092,.01],[.052,.011,.08],.002)
  d.box('titanium',[0,-.102,-.019],[.031,.011,.136],.002)
  d.box('iron',[-.005,-.127,-.0865],[.032,.068,.006],.0015,[-4,0,0])
  d.rod('steel',[0,-.103,-.065],[0,-.143,-.086],.006,10)
  d.box('rubber',[-.022,-.041,.058],[.016,.012,.009],.003)
  d.rod('steel',[-.022,-.04,.064],[-.022,-.09,.072],.0045,10)
  d.rod('iron',[-.022,-.09,.072],[0,-.101,.05],.0055,10)
  d.rod('steel',[0,-.104,.052],[0,-.149,.041],.005,10)
  d.box('black',[0,-.136,.047],[.027,.036,.007],.002,[14,0,0])
  // 132 × 32 × 51 mm including the top attachment and thumb wheel.
  d.cyl('steel',[0,-.109,.015],.016,.009,20)
  d.box('black',[0,-.165,.015],[.032,.108,.043],.008)
  for(let j=0;j<11;j++){
    d.box('rubber',[0,-.125-j*.008,.015],[.033,.003,.045],.001)
  }
  d.cyl('iron',[0,-.218,.015],.015,.009,20)
  d.cyl('dark',[0,-.226,.015],.011,.019,16)
  d.cyl('black',[0,-.235,.015],.015,.005,16)
}
export function filmBack(d){
  d.box(silver,[0,-.006,0],[.088,.088,.067],.009)
  d.box('cameraChart',[0,.0385,-.004],[.063,.001,.046])
  for(const k of sides){
    d.cyl('iron',[k*.031,.038,.023],.002,.0015,12)
    d.cyl(silver,[k*.031,.039,.023],.0014,.001,12)
    d.box('steel',[k*.039,.035,0],[.001,.004,.055])
  }
  d.box('iron',[0,-.005,.034],[.089,.084,.004],.002)
  d.box('dark',[0,-.005,.036],[.069,.063,.002])
  // Flown magazine S. ALSJ A11MagS-1 to 3 show the label, gate,
  // counter and orange chart. The dark slide was stowed inside Eagle.
  d.box('magazineLabel',[0,.019,-.034],[.03,.010,.001],.0004)
  d.cyl('darkMetal',[0,.039,.025],.004,.003,16)
  d.cyl('steel',[0,.041,.025],.002,.001,12)
  for(const k of sides){
    d.box(silver,[k*.043,-.006,0],[.004,.08,.06],.0016)
    d.cyl(silver,[k*.045,.006,.003],.016,.005,28,side)
    d.cyl('iron',[k*.048,.006,.003],.013,.002,28,side)
    d.cyl('rubber',[k*.049,.006,.003],.011,.002,24,side)
    for(const z of [-.023,.023])d.cyl('steel',[k*.045,-.036,z],.0019,.0015,12,side)
  }
  d.box('iron',[0,-.003,-.034],[.029,.018,.002],.0009)
  d.box('black',[0,-.003,-.035],[.019,.012,.001],.0004)
  for(let j=-1;j<=1;j++)d.rod('darkMetal',[-.009,-.003+j*.003,-.036],[.009,-.003+j*.003,-.036],.0009)
  // The gate and its lock move independently. Attach the conveyor near
  // the upper bend, behind the magazine, clear of the exposure chart.
  d.tube('steel',[[-.016,-.016,-.034],[-.016,.009,-.051],[-.014,.011,-.053],[.014,.011,-.053],
    [.016,.009,-.053]],.0019,10)
  d.tube('steel',[[.016,.009,-.053],[.016,-.016,-.034],[-.016,-.016,-.034]],.0019,10)
  d.cyl('steel',[0,-.016,-.036],.0028,.021,12,side)
  d.box('caution',[0,-.043,-.033],[.036,.007,.001])
}
export function filmSnap(d){
  // Keep the open side of the wire form clear. A11MagS-1 shows
  // one long side, the lower return, and the fabric pull. The hinge
  // action when unlocked is reconstructed.
  d.cyl('steel',[.014,.011,-.053],.0026,.006,12,side)
  d.tube('steel',[[.016,.011,-.053],[.016,-.025,-.053],[.014,-.027,-.053],
    [-.014,-.027,-.053],[-.016,-.025,-.053]],.0019,10)
  d.box('cap',[0,-.0215,-.0445],[.012,.002,.020],.0006,[-33,0,0])
  d.cyl('steel',[0,-.027,-.053],.0025,.013,12,side)
}
export function filmLock(d){
  d.cyl('aluminium',[0,0,0],.0034,.007,14,side)
  d.box('iron',[0,-.003,-.002],[.005,.006,.003],.001)
}
