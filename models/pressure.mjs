import {sides,arc} from './kit.mjs'

// Intra-vehicular pressure helmet and communications carrier. The shell
// remains registered to the neck ring as the head turns inside it.
function bubble(d){
  d.ball('helmetShell',[0,.149,.019],[.186,.199,.211],48,32)
}
function pressureHelmet(d){
  d.ring('steel',[0,.004,0],.158,.014,38,10)
  d.ring('chrome',[0,.018,0],.154,.008,42,8)
  // Open: the lining of the suit and the wearer's neck show inside it.
  d.pipe('black',[0,.011,0],.151,.142,.021,36)
  // Feed port, vent strip, latch and locking tabs.
  d.ball('chalk',[0,.087,-.151],[.089,.062,.035],24,12)
  d.cyl('iron',[0,.083,-.182],.028,.017,22,[90,0,0])
  for(const k of sides) {
    d.box('aluminium',[k*.167,.009,.017],[.055,.042,.044],.01)
    d.cyl('blue',[k*.194,.012,.018],.014,.007,12,[0,0,90])
    d.box('iron',[k*.151,.019,.064],[.043,.027,.043],.006,[0,k*65,0])
  }
  d.box('red',[0,.02,.159],[.072,.022,.018],.006)
}
function carrier(d) {
  // Dimensions local to the base of the neck. The head inside is scripts/heads.py's.
  // Keep the back at −133 mm and draw the lower shell behind the
  // recessed sockets. The upper shell still meets the forehead band.
  d.ball('cap',[0,.205,-.022],[.098,.096,.111],36,23)
  d.ball('cap',[0,.234,-.008],[.087,.067,.124],34,20)
  d.tube('black',arc(24,t=>[.091*Math.sin((t-.5)*3.08),.239-.055*Math.sin((t-.5)*3.08)**2,.113*Math.cos((t-.5)*3.08)+.004]),.005)
  for(const k of sides) {
    d.ball('mic',[.075*k,.171,-.004],[.038,.096,.074],22,18)
    d.cyl('rubber',[k*.101,.174,0],.047,.035,22,[0,0,90])
    d.cyl('mic',[k*.12,.174,0],.039,.011,20,[0,0,90])
    d.cyl('black',[k*.126,.174,0],.022,.007,18,[0,0,90])
    d.cyl('chrome',[k*.13,.174,0],.01,.004,12,[0,0,90])
    d.tube('black',[[k*.084,.126,-.044],[k*.085,.101,-.062],[k*.083,.052,-.08],[k*.075,.017,-.082]],.005)
    // A thin boom from a grey block by the ear lobe to a microphone at the corner of the mouth,
    // level with it, as in AS11-37-5528 and KSC-69PC-319. The lips stay bare.
    d.box('gray',[k*.099,.124,.022],[.012,.026,.017],.002)
    d.tube('black',[[k*.104,.114,.026],[k*.101,.111,.047],[k*.09,.11,.067],[k*.073,.11,.082],[k*.054,.111,.0925]],.0018,8)
    d.tube('mic',[[k*.056,.111,.0915],[k*.047,.111,.096],[k*.038,.111,.0995]],.0045,12)
  }
}
export const pressure={pressureHelmet,bubble,carrier}
