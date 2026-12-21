// Kodak Apollo Lunar Surface Close-Up Camera. Reference for the
// telescoping post, pistol grip, hood, cover and the two red pulls:
// https://avpreservation.si.edu/object/nasm_A19720842000
// The span of the exposed post is estimated to fit the shelf under
// MESA. The post is partway between the museum's two measured stops.
// The cassette and catches are functional estimates from Apollo 11
// Final Lunar Surface Procedures, p. 3-44 (PDF p. 83).
const sides=[-1,1]
export function closeupCamera(d){
  d.pipe('iron',[0,.017,0],.075,.069,.034,32)
  d.cyl('black',[0,.034,0],.069,.005,32)
  for(const k of sides){
    d.cyl('chrome',[k*.016,.032,0],.012,.006,14)
    d.cyl('darkMetal',[k*.016,.029,0],.009,.003,14)
  }
  d.cyl('aluminium',[0,.127,0],.074,.19,32)
  d.cyl('steel',[0,.222,0],.078,.014,32)
  d.cyl('black',[0,.228,0],.071,.006,32)
  // Two latches on the waist of the collapsible housing.
  for(const k of sides){
    d.box('chalk',[k*.057,.134,-.049],[.029,.139,.017],.003)
    d.box('iron',[k*.057,.181,-.062],[.017,.094,.014],.004)
    d.rod('chrome',[k*.057-.016,.216,-.065],[k*.057+.016,.216,-.065],.005,10)
    d.rod('black',[k*.057,.178,-.066],[k*.057,.12,-.081],.006,10)
    d.rod('titanium',[k*.057,.178,-.073],[k*.057,.144,-.084],.003,8)
    d.box('betaTape',[k*.053,.113,.053],[.037,.123,.015],.005,[0,k*42,0])
  }
  d.box('chalk',[0,.089,-.074],[.056,.044,.003],.001)
  for(let i=0;i<5;i++)d.box('iron',[-.005,.103-.005*i,-.076],[i===1?.043:.034,.001,.001])
  // Handle centred on the existing right or left glove grip.
  const x=-.094,z=-.045
  d.box('steel',[-.068,.204,z],[.053,.036,.04],.004)
  d.cyl('aluminium',[x,.145,z],.027,.231,20)
  d.cyl('copper',[x,.334,z],.025,.166,20)
  d.cyl('turnMetal',[x,.422,z],.027,.022,20)
  d.cyl('brass',[x,.564,z],.018,.283,20)
  for(const y of [.241,.411,.672,.699])d.cyl('chrome',[x,y,z],.022,.009,16)
  d.rod('gray',[x-.008,.725,z],[.082,.725,z],.023,20)
  d.rod('rubber',[-.061,.725,z],[.091,.725,z],.018,20)
  d.rod('steel',[.089,.725,z],[.106,.725,z],.025,16,.028)
  d.box('gray',[x,.716,z],[.05,.054,.044],.009)
  d.rod('black',[-.062,.712,z],[-.018,.69,z],.008,10)
  d.rod('iron',[-.065,.668,z],[-.006,.668,z],.003,8)
  d.rod('iron',[-.006,.668,z],[.001,.709,z],.003,8)
}
export function goldCover(d){
  d.pipe('chalk',[0,.08,0],.077,.072,.16,32)
  d.cyl('cream',[0,.16,0],.077,.007,32)
  d.pipe('aluminium',[0,.005,0],.08,.071,.01,32)
  for(const k of sides){
    d.rod('cream',[k*.042,.16,0],[k*.042,.206,0],.007,10)
    d.rod('cream',[k*.042,.206,0],[k*.034,.215,0],.007,10)
    d.box('chrome',[k*.077,.01,0],[.01,.016,.021],.002)
    d.tube('red',[[k*.077,.011,-.006],[k*.094,-.006,-.016],[k*.097,-.039,-.018],[k*.094,-.056,.004],[k*.082,-.038,.023],[k*.077,.011,.007]],.002,7)
  }
  d.rod('cream',[-.035,.215,0],[.035,.215,0],.007,10)
}
export function goldCassette(d){
  // Take-up spool for 35 mm film and the light seal at its mouth.
  d.cyl('steel',[0,0,0],.023,.052,24)
  d.box('black',[.022,-.002,0],[.016,.04,.019],.002)
  d.box('cream',[0,0,-.023],[.023,.031,.003],.001)
  for(const k of sides)d.cyl('darkMetal',[0,.026*k,0],.026,.005,20)
  d.cyl('chrome',[0,.032,0],.013,.01,14)
  d.cyl('brass',[0,.038,0],.016,.006,14)
  for(const k of sides)d.rod('aluminium',[k*.014,.035,0],[k*.014,.063,0],.003,8)
  d.rod('aluminium',[-.014,.063,0],[.014,.063,0],.003,8)
}
export function goldKnife(d){
  d.cyl('iron',[0,0,0],.009,.064,14)
  d.rod('chrome',[0,.032,0],[.026,.032,0],.005,10)
  d.rod('red',[.026,.032,0],[.026,.057,0],.007,12)
}
export function goldCatch(d){
  d.rod('steel',[0,-.019,0],[0,0,0],.005,10)
  d.rod('chrome',[0,0,0],[.045,0,0],.004,10)
  d.rod('rubber',[.043,0,0],[.063,0,0],.006,10)
}

// The fitted utility pocket on the FRONT of the pilot's left thigh.
// S69-38930, AS11-40-5903 and CSD-A-789(1) Rev V fig. 2-1.
// https://apollojournals.org/alsj/EMUf2-1.gif
export function utilityPocket(d){
  d.box('canvas',[0,-.108,0],[.182,.218,.008],.003)
  d.box('clothLight',[0,-.213,.036],[.178,.009,.073],.003)
  d.box('beta',[0,-.108,.071],[.18,.209,.007],.003)
  for(const k of sides){
    for(const j of [0,1])d.box('canvas',[k*.084,-.109,.019+.033*j],[.008,.21,.04],.002,[0,(j?1:-1)*k*15,0])
    d.rod('stitch',[k*.086,-.006,.074],[k*.086,-.211,.074],.0025,8)
    // Pen and penlight sleeves sewn to the pouch front.
    d.box('betaTape',[k*.049,-.133,.079],[.043,.139,.013],.005)
    d.box('stitch',[k*.049,-.069,.086],[.042,.012,.003],.001)
  }
  d.rod('betaTape',[-.089,-.004,.072],[.089,-.004,.072],.004,10)
  d.box('warmStitch',[0,-.044,.075],[.145,.034,.003])
}
export function utilityFlap(d){
  d.box('clothLight',[0,0,.039],[.19,.01,.079],.004)
}
export function utilityTab(d){
  d.box('beta',[0,-.031,.002],[.19,.069,.009],.003)
  d.box('betaTape',[0,-.061,.008],[.184,.009,.004],.002)
  for(const k of sides)d.box('stitch',[k*.091,-.032,.007],[.006,.065,.004],.001)
  d.box('clothLight',[0,-.078,.012],[.031,.042,.008],.003)
  d.rod('betaTape',[-.015,-.095,.014],[.015,-.095,.014],.005,10)
}
