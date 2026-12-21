import type {Library,Photo,Reference} from './types.ts'
export {controlTopic} from './controlHits.ts'

const tex=String.raw
const flight='Flight instruments',nav='Guidance and control',power='Electrical power',cabin='Life on board',voice='Communications'
const ref=(label:string,url:string):Reference=>({label,url})
const journal='https://apollojournals.org/alsj/'
const csm=(topic:string,page:number)=>ref('CSM News Reference, '+topic,
  'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page='+page)
const lm=(topic:string,page:number)=>ref('Grumman, LM guidance and control, '+topic,
  journal+'LM08_Guidance-Navigation-Control_ppGN1-48.pdf#page='+page)
const program=(title:string,page:number)=>ref('Cherry and Eyles, Luminary 1A, '+title,
  'https://www.ibiblio.org/apollo/Documents/CherryEyles-UsersGuideToLuminary1A_text.pdf#page='+page)
const report=(title:string,page:number)=>ref('Apollo 11 Mission Report, '+title,
  'https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page='+page)
const ntrs=(title:string,id:number,page=1)=>ref(title,
  'https://ntrs.nasa.gov/api/citations/'+id+'/downloads/'+id+'.pdf#page='+page)
const land=(title:string,page:number)=>ref('NASA, Apollo Lunar Landing Experience, '+title,
  'https://www.nasa.gov/wp-content/uploads/2023/06/eppler-slides-apollo-lunar-landing-experience-report-20070-r4.pdf#page='+page)
const handbook=ref('Apollo Operations Handbook, Block II, figure 3-1 (controls and displays)',
  'https://www.apollojournals.org/afj/aoh/aoh-v1-3-cont-disp.pdf#page=293')
const main=csm('main console and panel groups',94)
const gear=csm('crew couches and restraints',81)
const gnc=csm('guidance and control',235)
const display=csm('computer display and keyboard',262)
const lmCabin=ref('LM Operations Handbook, crew compartment and windows',
  'https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=23')
const panels=ref('Lunar Surface Journal, LM tapemeters',journal+'alsj-Tapemeters.html')
const dsky=lm('display and keyboard',41)
const p64=program('approach phase',9)
const p66=program('terminal descent',14)
const final=ref('Lunar Surface Journal, The First Lunar Landing',journal+'a11/a11.landing.html')
const cells=csm('fuel cell power plants',145)
const current=report('electrical power',133)
const tanks=report('cryogenics',134)
const consumables=report('consumables',156)
const batteries=ntrs('NASA, Apollo electrical power systems',19850005601,31)
const oxygen=csm('environmental control',163)
const radio=csm('communications',222)
const archive=(id:string,caption:string,extra=''):Photo=>({
  file:'controls/'+id+'.jpg',caption,credit:'NASA · '+id.replace(/^ap11-/,'')+extra,
  url:journal+'a11/'+id+'.jpg'
})
const nasa=(id:string,caption:string):Photo=>({
  file:'controls/'+id+'.jpg',caption,credit:'NASA · '+id,url:'https://images.nasa.gov/details/'+id
})
const drawing=(key:string,page:number,figure:string,caption:string):Photo=>({
  file:'controls/'+key+'.png',caption,credit:'North American Rockwell / NASA · '+figure,url:csm(figure,page).url
})
const panel=nasa('S67-23078','Looking up from the feet of the crew in command module 101 during ground tests in 1967.')
const seats=nasa('S75-22747','Three places beneath one panel in a later Apollo trainer, during the Apollo–Soyuz programme.')
const station=nasa('S69-38317','Apollo 11 command module training. The hatch and tunnel connect the two workspaces after docking.')
const optics=archive('AS11-36-5388','The green digits of the second computer display in Columbia’s lower equipment bay, behind the crewman.')
const tunnel=archive('AS11-36-5385','A camera in the passage between the two spacecraft during Apollo 11.')
const sight=archive('AS11-37-5527','Sunlit regolith through Eagle’s small triangular window. The alignment sight is silhouetted against the surface.')
const commCap=archive('AS11-37-5528','In Eagle after the moonwalk. The cap carries earphones and a pair of boom microphones.')
const hatch=archive('AS11-40-5862','The small opening in Eagle’s forward wall with the hatch swung into the cabin.')
const consoleLM=archive('ap11-69-H-134','Look for the white square with two crossing needles just above the round attitude display at right.',' · scan by Frederic Artner')
const nightLM=archive('ap11-69-H-135','Eagle’s family of instrument lights in a preflight photograph under dark conditions.',' · scan by Frederic Artner')
const training=archive('ap11-KSC-69P-590','The two lunar crew stations during training on 11 July 1969.',' · scan by Kipp Teague')
const sidewall=archive('ap11-KSC-69PC-319','Inside the lunar module trainer, the environmental control equipment sits at right, within reach of a suited crew member.',' · scan by Kipp Teague')
const simulator=nasa('S69-19981','An Apollo 9 lunar module simulation. The crew stand at the windows with both hands near the controls.')
const practice=archive('ap11-S69-38677','Apollo 11 simulator practice in Houston.')
const rehearsal=archive('ap11-S69-39274','The Apollo 11 crew rehearses lunar module procedures in Houston.')
const capcom=nasa('S69-39601','The spacecraft communicators at Mission Control during Apollo 11.')
const condenser=nasa('GRC-1964-C-68129','Testing the condenser for an Apollo fuel cell at NASA’s Lewis Research Center.')
const antenna=archive('ap11-S69-31059','The deployable S-band antenna during training. The landing crew left this backup stowed on Apollo 11.')

export const controls:Library={
  'cm-console':{
    title:'Finding your way around Columbia',category:flight,
    plain:[
      'Panel 1 faces the left couch. It holds the steering controls, the altimeter, the entry monitor and the lights for the Saturn V. Panel 2, in the middle, has the computer display under the second attitude ball, then the warning lights and the tank gauges. Panel 3, on the right, has the fuel cells, the electrical meters and the radios.',
      'Three people could reach different parts of this panel while strapped in. During a burn one could watch the clock and read numbers while another checked the direction of thrust. A checklist kept them on the same step.'
    ],
    technical:[
      'The main display grouped controls by task. Metal loops between the switches stopped a knee or a glove from moving them. Hinged covers guarded the ones that fired explosives or armed the main engine. Panels 4 to 10 wrapped round the outer couches, and more controls filled the lower equipment bay.',
      tex`In the reconstruction the main face is about $2.12\times0.88\,\mathrm m$. The three couch centrelines are $0.61\,\mathrm m$ apart. The two attitude balls share one input. Their agreement here is no independent navigation check.`
    ],
    model:'Panels 1, 2 and 3 follow the handbook drawing for Columbia and its sister ships. The side panels and the lower bay are simplified. Some gauges rest at fixed readings. Choose Hard and enable Cabin controls to use the switches for entering lunar orbit. In Medium you operate PRO and the crew handles the switches. Other jobs use the usual flight commands.',
    photo:panel,sources:[handbook,main,csm('flight data file',93)],related:['launch-controls','fdai','dsky','meters','couch']
  },
  'lm-console':{
    title:'Standing at Eagle’s windows',category:flight,
    plain:[
      'There are no seats. The commander stands on the left to fly and see the landing point. The pilot stands on the right to check the systems and call out height, speed and fuel as the ground comes up.',
      'Look between them for the computer. Beside the commander are two moving scales. The needles crossing each other show motion along the ground. Watching the window and those instruments together makes sideways drift much easier to spot.'
    ],
    technical:[
      'The stations combine forward windows, a docking window above the commander, shared digital readouts and separate attitude indicators. Restraints let the crew stay on the floor during thrust changes and use the controllers as the cabin accelerated.',
      tex`In the model the two viewing stations are $1.07\,\mathrm m$ apart. The commander’s design eye lies $5.318\,\mathrm m$ above the nominal footpad plane. That offset enters the window sight calculation and matters most near touchdown.`
    ],
    model:'The left window looks directly out over the terrain used for landing. Console spacing and some side panels are condensed.',
    photo:simulator,sources:[lmCabin,lm('crew displays and controls',13),final],related:['lpd','lm-tape','lm-pointer','lm-stick','lander']
  },
  couch:{
    title:'A couch for the heavy parts of flight',category:cabin,
    plain:[
      'During launch the rocket pushes the crew into their backs. During entry the heat shield faces the oncoming air, so braking pushes them into the couches again. A wide surface spreads the load over the body.',
      'In orbit the centre couch could pivot out of the way so the crew could get to the equipment underneath. The outer couches carried the armrests for the hand controls.'
    ],
    technical:[
      tex`Take a crew member and equipment with total mass $m=95\,\mathrm{kg}$ at an indicated load $n=4$. The couch must supply about $F=mng_0=3.73\,\mathrm{kN}$ with $g_0=9.80665\,\mathrm{m/s^2}$. Weightlessness corresponds to very little supporting force, even in a strong gravitational field.`,
      tex`At a hypothetical contact area of $0.35\,\mathrm{m^2}$ the mean pressure is $10.6\,\mathrm{kPa}$. The real load is uneven. Head support, strap geometry, the seat pan and the couch struts all change it.`
    ],
    model:'The crew trade the outer couches for the dockings and the entry. On the long coasts they float free, in places chosen for the game. The couch frames stay fixed. Pressure distribution and impact stroke are illustrative.',
    photo:{...drawing('couch',81,'P-84',
      'The hinge at the knee changes the angle of the leg support. Follow the support beams out to the struts that carry loads into the cabin.'),label:'Supports'},
    alternatives:[{...seats,label:'Trainer'}],sources:[gear,csm('folding positions',82)],related:['harness','loads','rcs-controls','cm-console']
  },
  harness:{
    title:'Lap belt, shoulder straps and boot restraints',category:cabin,
    plain:[
      'The belt kept the hips against the couch. Shoulder straps kept the upper body in place, and a fitting at the foot pan caught each boot heel. A single release let the astronaut get clear of the belt and both shoulder straps.',
      'The fit changed during the flight. A pressure garment takes up more space than the light clothing worn in the cabin on the way home.'
    ],
    technical:[
      tex`For a symmetric pair of straps each at angle $\theta$ to the direction of restraint, $2T\cos\theta=F$. A forward force of $600\,\mathrm N$ would require about $346\,\mathrm N$ per strap at $30^\circ$, rising to $600\,\mathrm N$ at $60^\circ$.`,
      'This isolated balance neglects load shared by the lap belt, friction and stretching. The acceleration pressing the back into the couch acts in the opposite direction to the example.'
    ],
    model:'The webbing follows the assigned clothing. The belts are fastened for burns, dockings and entry, and undone on the long coasts. The simulation does not compute strap tension or injury loads.',
    photo:{file:'controls/harness.png',caption:'Pulling one buckle released the hip and shoulder straps. Apollo’s folding couches kept the harness design shown here for the earlier fixed couch.',
      credit:'NASA · TN D-7440, figure 5',url:ntrs('Crew restraints',19730023036,11).url},sources:[gear,csm('three-point release',82),ntrs('NASA TN D-7440, restraint system on the folding couches',19730023036,16)],related:['couch','suit','loads']
  },
  'cabin-lights':{
    title:'Reading a panel beside a black sky',category:cabin,
    plain:[
      'The crew could dim illuminated lettering and control the floodlights separately. A bright panel made a checklist easy to read. It also threw reflections into a window when someone needed to see a faint star.',
      'Try toggling the cabin lights in the systems panel. Watch the current as well as the light on the instruments.'
    ],
    technical:[
      'Electroluminescent panel lighting made legends readable. Floodlighting illuminated nearby objects. A caution lamp had a separate purpose and still needed to stand out against its surroundings.',
      tex`The model assigns one active cabin an extra $P=54\,\mathrm W$. At $29.4\,\mathrm V$ this is roughly $I=P/V=1.84\,\mathrm A$. Ten hours at that setting consumes $0.54\,\mathrm{kWh}$. The actual current also shifts as the bus voltage changes.`
    ],
    model:'One light setting controls both cabins. The 54 W is an estimate. Individual dimmers, glare adaptation and lamp ageing are omitted.',
    photo:nightLM,sources:[csm('lighting controls',117),current],related:['dc-bus','inverter','sextant','annunciator']
  },
  fdai:{
    title:'The moving attitude ball',category:flight,
    plain:[
      'The ball shows how the spacecraft is turned in a chosen reference frame. Picture a tiny spacecraft fixed to the glass with a globe rolling behind it. Pitch tips the nose, yaw swings it sideways and roll turns the view around the nose.',
      'A spacecraft can be pointing backwards while moving forward. That is often exactly what you want when the engine has to slow you down.'
    ],
    technical:[
      tex`The flight director attitude indicator combined an attitude sphere with attitude-error and body-rate indications. Pointing error is an angle. Rate is its change per second. At $2^\circ/\mathrm s$, correcting a $12^\circ$ error takes at least 6 s if acceleration and braking time are ignored.`,
      tex`The angle between the velocity and thrust directions is $\alpha=\cos^{-1}(\hat{\mathbf v}\cdot\hat{\mathbf T})$. The contribution to speed change is $(T/m)\cos\alpha$. At $\alpha=180^\circ$ the entire thrust opposes the motion.`
    ],
    model:'During lunar orbit insertion the balls follow the engine axis in the computer’s reference frame. The flight model tracks the commanded attitude exactly. FDAI SCALE changes how far the needles move. At 50/15 the pitch and yaw scales cover 15° of error and 10° per second of rotation. Roll covers 50° and 50° per second. On the crossings both balls follow the slow thermal roll. Eagle shows pitch and roll.',
    photo:drawing('fdai',242,'P-245',
      'The ball gives the attitude. The short pointers at the rim show how fast it changes. The longer needles show how far the crew should turn.'),sources:[ref('Apollo Operations Handbook, FDAI scale, panel 1 J-15','https://www.apollojournals.org/afj/aoh/aoh-v1-3-cont-disp.pdf#page=59'),csm('attitude indicators',238),csm('display sources',242),lm('reference axes',8)],related:['imu','gdc','scs','burn','lm-programs']
  },
  dsky:{
    title:'Reading the green digits',category:flight,
    plain:[
      'The display and keyboard was called the DSKY, pronounced “dis-key”. PROG tells you which routine is running. VERB says what to do. NOUN names the set of quantities. The same three number rows can mean different things after a program change.',
      'Watch Eagle during approach. Two small groups share the top row. One counts down the time left to change the landing aim. The other points to a marking on the commander’s window.'
    ],
    technical:[
      tex`Verb 06 displays decimal data. In Eagle’s P64, noun 64 uses the top register for seconds and a window angle in degrees. The second row shows signed vertical speed in tenths of a foot per second. A reading of $-00050$ means $-5.0\,\mathrm{ft/s}=-1.524\,\mathrm{m/s}$. The third row shows altitude in feet.`,
      tex`In the simulated Columbia display, noun 62 gives speed and radial speed in ft/s, then height in tenths of a nautical mile. A final row of $+01000$ gives $100\,\mathrm{nmi}=185.2\,\mathrm{km}$. Always check the noun before interpreting scale or sign.`
    ],
    model:'Use Computer training under Hard to operate either keypad. During lunar orbit insertion in Medium or Hard with Cabin controls, the command module computer drives these digits and responds to the keys. In other scenes the flight model supplies selected readings, including noun 62 during launch and the injection burn and noun 43 under the parachutes.',
    photo:optics,sources:[display,dsky,p64,p66],related:['agc','lm-programs','lpd','velocity']
  },
  agc:{
    title:'Two guidance computers, two jobs',category:nav,
    plain:[
      'Columbia carried one Apollo Guidance Computer and Eagle carried another. The machines were closely related, but Columbia had to guide a return through the atmosphere and Eagle had to steer a powered landing.',
      'Most instructions were fixed before flight in a web of wires threaded through magnetic cores. A much smaller writable memory held changing numbers such as the spacecraft’s position, speed and time.'
    ],
    technical:[
      tex`The Block II computer had 36,864 fixed words and 2,048 erasable words. Each carried 15 information bits plus parity. The erasable information content was $2{,}048\times15/8=3{,}840$ conventional bytes. Number formats, scaling and memory banks mattered more to the programmer than a byte count.`,
      'The executive scheduled jobs by priority. Interrupts could temporarily take control of the processor. During overload, protected work could restart from recorded points while less critical work was discarded.'
    ],
    model:'Computer training runs the original programs for Columbia and Eagle, Comanche 055 and Luminary 099. During the first lunar orbit burn in Medium or Hard with Cabin controls, Comanche checks the steering, waits for permission to light the engine and commands cutoff using the simulated accelerometer pulses. The simulation supplies the initial navigation values and the spacecraft dynamics. Other live mission phases use their own guidance models.',
    photo:{file:'controls/core-rope.jpg',caption:'A simplified memory circuit. At the first core, only the top wire passes through the ring. The four wires store the pattern 1000.',
      credit:'NASA · Computers in Spaceflight, figure 2-1',url:'https://www.nasa.gov/wp-content/uploads/static/history/computers/Ch2-5.html'},sources:[ntrs('MIT, Characteristics of the Apollo Guidance Computer',19660019469,120),csm('onboard computer',263),lm('LM guidance computer',39)],related:['dsky','imu','lm-alarm','ags']
  },
  imu:{
    title:'A reference that stays put as you turn',category:nav,
    plain:[
      'Inside the inertial measurement unit, three gyros helped keep a small platform pointed the same way while the spacecraft turned around it. Three accelerometers on the platform measured the push from engines, drag or contact.',
      'In a coasting orbit gravity accelerates the spacecraft and everything inside it together. The accelerometers then read close to zero. The computer still has to add gravity when it predicts the next position.'
    ],
    technical:[
      tex`A pulsed integrating pendulous accelerometer, or PIPA, reports increments of velocity along one instrument axis. Navigation transforms the three measured components into a common frame and adds an estimate of gravity. In compact form, $\dot{\mathbf v}=\mathbf C\mathbf f+\mathbf g$, with orientation matrix $\mathbf C$ and measured specific force $\mathbf f$.`,
      tex`A fixed error of $10^{-4}\,\mathrm{m/s^2}$ sustained for one hour would add $0.36\,\mathrm{m/s}$ of velocity error and about 648 m of position error in a simple straight-line calculation. External observations help bound that growth.`
    ],
    model:'The simulated instruments use the propagated vehicle state. Sensor bias, platform drift and gyro torquing are omitted.',
    photo:drawing('imu',259,'P-261',
      'With part of the casing removed, the rings that let the platform stay steady as the spacecraft turns are visible inside.'),sources:[csm('stable platform',252),csm('inertial sensors',258),lm('inertial reference',34)],related:['sextant','gdc','agc','gravity']
  },
  gdc:{
    title:'A second way to keep track of attitude',category:nav,
    plain:[
      'The gyro display coupler could drive Columbia’s attitude balls from gyros mounted to the cabin. Those gyros turned with the spacecraft. Their rates could be accumulated to keep a running estimate of which way the crew were facing.',
      'The ALIGN control gave that running estimate a starting direction. Compare two independent references before deciding which one to trust.'
    ],
    technical:[
      tex`In a pure roll about one fixed axis, $\phi(t)=\phi_0+\int_0^t p\,dt$, where $p$ is the measured roll rate. A bias of only $0.01^\circ/\mathrm s$ would create a $6^\circ$ error over ten minutes. This example illustrates drift. The assumed bias is hypothetical.`,
      'Combined manoeuvres require transforming all three body rates into the chosen reference. Independent angle additions fail because the body axes themselves turn. The coupler could also provide rate information without converting it into Euler angles.'
    ],
    model:'The selector and alignment markings illustrate the backup path. The two attitude balls share a common input.',
    photo:drawing('gdc',244,'P-246',
      'Start at the two gyro assemblies at lower left. Follow their signals up to the gyro display coupler and across to the two attitude displays.'),sources:[csm('gyro display coupler',243),csm('gyro selections',100)],related:['fdai','imu','scs']
  },
  sextant:{
    title:'Steering by stars and landmarks',category:nav,
    plain:[
      'In Columbia’s lower bay the navigator first found a star in a wide telescope. A narrow sextant could then bring the star and a second object into the same view. Marking the instant they lined up gave the computer an angle at a known time.',
      'Eagle used a different optical instrument. Its alignment telescope looked up through the cabin roof. Star crossings on its marked eyepiece helped the crew establish direction even while parked on the Moon.'
    ],
    technical:[
      tex`Columbia’s scanning telescope had a $60^\circ$ field. The sextant magnified 28 times across a $1.8^\circ$ field. Two unit sight vectors $\mathbf a,\mathbf b$ give the included angle $\cos^{-1}(\mathbf a\cdot\mathbf b)$.`,
      tex`At distance $R$, a small angular error $\delta$ in radians shifts a sight line by about $R\delta$. At $100\,\mathrm{km}$, one arcminute corresponds to 29 m. Actual navigation uncertainty depends on the geometry of several observations, timing and the map.`
    ],
    model:'These sights are visible cabin details. Star selection and optical navigation fixes are outside the playable checklist.',
    photo:drawing('sextant',255,'P-257',
      'The two eyepieces of the optical station at upper left, with a second keyboard at right. The assembly is in a test stand arranged like the lower equipment bay.'),sources:[csm('telescope and sextant',253),lm('alignment optical telescope',37)],related:['stars','imu','dsky']
  },
  scs:{
    title:'Stopping an unwanted turn',category:nav,
    plain:[
      'Let go during a turn in space and the cabin can go on turning. Columbia’s stabilisation and control system could sense that motion and pulse small jets to slow it. The crew could choose how much assistance to use.',
      'A little freedom around the desired angle saved propellant. If every tiny wobble demanded a correction, the jets could spend the whole coast firing against one another.'
    ],
    technical:[
      tex`A simple damping law is $\tau=-K\omega$, with angular rate $\omega$, gain $K>0$ and opposing torque $\tau$. A single rigid axis with inertia $J$ then has time constant $J/K$. This continuous law explains the sign of damping. Flight jets fired in discrete pulses.`,
      tex`For a deadband of $\pm1^\circ$, an initial drift of $0.05^\circ/\mathrm s$ takes 20 s to move from the centre to a limit. Sensor noise, minimum impulse and rate limits change the correction pattern.`
    ],
    model:'At lunar orbit insertion the drive switches select a working motor for each axis. Turn the controls to AUTO for backup. Other steering assistance depends on mission phase and difficulty. The analogue circuits are simplified.',
    photo:drawing('scs',246,'P-247',
      'The gyro assemblies report the rate of turn. Follow the path across the diagram to the switching electronics and the small jets at right.'),sources:[csm('deadband and rate controls',99),csm('attitude control',245),lm('manual attitude control',32)],related:['gdc','rcs-controls','fdai','thrust-control']
  },
  'thrust-control':{
    title:'Aim the force as well as the cabin',category:nav,
    plain:[
      'TVC means thrust vector control. Swivelling an engine changes where its push goes. If the line of thrust misses the centre of mass the spacecraft also starts to turn. As tanks empty, that centre moves.',
      'Columbia could steer its main engine in pitch and yaw. Eagle’s descent engine could throttle and swivel. Its ascent engine had fixed thrust and direction, so the small jets had to steer the climbing cabin.'
    ],
    technical:[
      tex`For thrust $\mathbf T$ applied at a displacement $\mathbf r$ from the mass centre the moment is $\boldsymbol\tau=\mathbf r\times\mathbf T$. A $0.05\,\mathrm m$ perpendicular miss at $40\,\mathrm{kN}$ produces $2{,}000\,\mathrm{N\,m}$.`,
      tex`Eagle’s simulated meter displays $T/(mg_\mathrm{Moon})$. A value of 1 balances lunar weight only upright. At tilt $\theta$, the vertical component is $T\cos\theta$, so steady hover at $30^\circ$ requires a ratio of $1.155$ neglecting roll and curvature.`
    ],
    model:'At lunar orbit insertion in Medium or Hard with Cabin controls, P40 commands the test excursions. Watch the two indicators swing about two degrees either way. During the burn the flight model supplies attitude and thrust direction. The actuators and moving propellant inside the tanks are simplified.',
    photo:drawing('thrust-control',247,'P-248',
      'A small hand movement tilts the engine. The pitch example is above and the yaw example below. The tilt in each drawing shows how the thrust changes direction.'),sources:[csm('thrust vector control',248),lm('descent engine control',21),lm('ascent steering',10)],related:['sps-controls','descent-engine','ascent-engine','lm-stick']
  },
  'rcs-controls':{
    title:'Turn in place or slide sideways',category:nav,
    plain:[
      'Put a hand on Columbia’s rotation controller to turn the nose. Move the translation controller to slide the whole spacecraft. At docking, pointing the probe at the target and stopping a sideways slide are separate jobs.',
      'On panel 2, the rows marked A to D group the small engines by their four clusters on the service module. Once that module is gone, a different set of jets on the capsule controls the bank during entry.'
    ],
    technical:[
      tex`Two opposed parallel forces $F$ separated by perpendicular distance $d$ form a couple. The resultant force vanishes and the torque is $Fd$. Two equal forces in the same direction give $2F$ of translation if their moments cancel.`,
      tex`For a net $800\,\mathrm N$ pulse lasting $0.25\,\mathrm s$ on a $30{,}000\,\mathrm{kg}$ spacecraft, $\Delta v=F\Delta t/m=6.67\,\mathrm{mm/s}$. That small speed would carry it 0.4 m in a minute if uncorrected.`
    ],
    model:'The gauges switch from a shared manoeuvring reserve to a separate entry reserve. All the cluster isolation and valve circuits are condensed.',
    photo:drawing('rcs-controls',240,'P-241',
      'The rotation controller on the armrest. The intersecting lines show the pitch, roll and yaw axes around which the grip could move.'),sources:[csm('hand controls',238),csm('reaction control',193),lm('attitude and translation',46)],related:['rcs','docking','bank','scs']
  },
  'launch-controls':{
    title:'Watching the Saturn V from the left couch',category:flight,
    plain:[
      'The LV labels stand for launch vehicle. The five engine lights came on about four minutes before liftoff. Each went out as its engine passed 90% of full thrust, and came on again if the thrust fell. Watch number 5 at 2 minutes 15 seconds, when the centre engine shuts down early.',
      'The Saturn’s own guidance equipment steered the climb. The crew followed its progress with instruments in Columbia and looked for agreement between the timer, the change in acceleration and the engine indications.'
    ],
    technical:[
      tex`The apparent load during a nearly vertical climb is roughly $n=(T-D)/(mg_0)$, with thrust $T$, drag $D$ and mass $m$. At $n=1.2$, the ground-relative acceleration is only about $0.2g_0$ near the surface. The remaining support force balances weight.`,
      'At staging the thrust drops briefly. The vehicle retains its velocity while the load through the couch falls. The launch vehicle, emergency detection system and command module used distinct logic to steer, identify faults and separate the crew if necessary.'
    ],
    model:'Checklist actions represent crew decisions. The guards and engine labels give their location. The simulation does not reproduce the full abort logic or every lamp sequence. The five engine lamps follow the thrust of each engine in the flight model. LV RATE and LV GUID stay dark because nothing fails.',
    photo:drawing('launch-controls',97,'P-103',
      'On the right of the attitude ball, five numbered lamps repeat the layout of the five F-1 engines. The centre lamp is number 5.'),sources:[csm('launch indicators',98),handbook,ref('Apollo 11 Flight Journal, engine lights at T−4 min 10 s','https://www.apollojournals.org/afj/ap11fj/01launch.html'),csm('emergency detection system',185),gnc],related:['emergency-detection','cm-console','annunciator','loads']
  },
  annunciator:{
    title:'What a warning light can tell you',category:flight,
    plain:[
      'A master alarm drew attention to a problem. The smaller named light helped locate it. A crewman could silence the alarm and still have a fault to investigate.',
      'For a safe check during a launch hold, switch off one fuel cell in the systems panel. Look for the FC light with the same number, high in the middle of the panel, and a lower bus voltage. Restore all three before the countdown.'
    ],
    technical:[
      tex`Columbia’s simulated MN BUS A and MN BUS B UNDERVOLT lights use $V<25.5\,\mathrm V$. The panel itself needs more than $22\,\mathrm V$ for illuminated indications. With all supplies dead the lamps go dark too. A dark panel cannot establish that every system is healthy.`,
      'Eagle has distinct landing radar, computer and power indications. The same master warning may accompany quite different causes. In particular a programme alarm during descent can coexist with valid control commands.'
    ],
    model:'The lights show selected conditions. During the climb the left MASTER ALARM stays dark, as it did with the caution system set to BOOST, so that it could not be mistaken for ABORT. Master reset, audio latching, test circuits and hardware voting are omitted.',
    photo:drawing('annunciator',101,'P-106',
      'Two banks of labelled warning lights above the switches. A lit square narrowed the search for the fault when the master alarm sounded.'),sources:[main,csm('caution and warning indications',102),report('lunar descent events',62)],related:['dc-bus','fuel-cell','lm-alarm','lm-radar']
  },
  meters:{
    title:'Reading pairs of needles',category:flight,
    plain:[
      'First read the label, then the scale, then the two pointers. A pair might compare a command with its response or let the crew check related quantities together. A pointer near the bottom can mean almost empty, almost zero or simply no electrical power.',
      'In lunar orbit insertion, set LV/SPS IND to GPI. Find pitch and yaw on the paired gauges. The test moves each pair about two degrees either side of zero. Check that both come back.',
      'Watch the two markers beside the left attitude ball during a steering correction. The right one shows where the trim is being sent. The left one takes time to catch up.'
    ],
    technical:[
      tex`The reconstruction maps each value to a fraction $u$ of a vertical scale. Values saturate at the ends. The round DC VOLTS meter reads from 20 to 45 V over $238^\circ$, so $29.4\,\mathrm V$ puts its needle $29^\circ$ left of the top. DC AMPS reads fuel cell 1, a third of the total when all three share the load.`,
      'Propellant and cryogenic gauges use fractions of their simulated initial loads. On this panel both needles then show one shared quantity. A disagreement between two actual tank transmitters cannot be inferred here.'
    ],
    model:'Most pairs show one combined reading twice. Live gauges are cabin pressure, propellant, hydrogen, oxygen, volts, amps, load, engine pressure and altitude. Temperatures, flows, tank pressures and carbon dioxide rest at fixed readings.',
    photo:drawing('meters',241,'P-244',
      'This instrument did two jobs. It showed tank pressures during launch and later how far the service engine tilted in pitch and yaw.'),sources:[main,csm('propulsion and quantity meters',106),csm('electrical meters',111)],related:['sps-controls','rcs-controls','cabin-pressure','dc-bus']
  },
  'sps-controls':{
    title:'Getting the main engine ready for a burn',category:flight,
    plain:[
      'SPS is the service propulsion system. Before a burn the astronauts checked the fuel and oxidiser supplies, tank pressure, the position of the steerable engine and the start time. The engine had to light again after long stretches of weightlessness.',
      'The entry monitor (EMS) also checks burns. The crew set its counter to 2,910.8 ft/s. Select NORMAL when the computer countdown goes blank. The counter falls as the engine slows Columbia. A little thrust continues after the valves close, so the crew allowed for a small negative reading. Collins reported −6.8 ft/s.',
      'Helium pushed the liquids towards the engine. The two propellants ignited on contact. A short push from the smaller thrusters could settle floating liquid against the outlets before the main burn.'
    ],
    technical:[
      tex`The nominal engine has thrust $T=91.19\,\mathrm{kN}$ and specific impulse $I_\mathrm{sp}=314.5\,\mathrm s$. Its mass flow at steady thrust is $\dot m=T/(I_\mathrm{sp}g_0)=29.57\,\mathrm{kg/s}$. A 20 s burn would consume about 591 kg, before start and stop transients.`,
      tex`Dividing by the initial model load of $18{,}508\,\mathrm{kg}$ gives a change of about 3.2 percentage points on the two counters. The fitted insertion burn uses $94.17\,\mathrm{kN}$ and $315.07\,\mathrm s$ to match the recorded consumption and velocity change. A fuel or oxidiser shortage in a real tank could limit a burn earlier than this combined reading suggests.`
    ],
    model:'The game uses a common propellant mass for this engine. Both counters show that one figure. Tank pressures and mixture imbalance are simplified. The EMS counts the simulated thrust impulse independently of the computer. The model includes the final impulse in the burn total.',
    photo:drawing('sps-controls',110,'Panel 3A',
      'Panel 3A on the right side of the command module. Look for the two rows of digits below the pressure meters showing how much propellant remains.'),sources:[csm('SPS panel',110),csm('service propulsion',205),ref('Flight Journal, LOI-1 data at 072:53:54','https://www.apollojournals.org/afj/ap11fj/11day4-approach.html'),ref('Flight Journal, engine cutoff and EMS reading','https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html')],related:['sps','burn','thrust-control','capture']
  },
  lpd:{
    title:'The landing point on the glass',category:flight,
    plain:[
      'The ladder of marks on the left window is the Landing Point Designator. Line up the markings on the two panes to put your eye in the right place. Then find the number from the computer’s top row. The ground behind that mark is where the guidance is aiming.',
      'Look beyond the mark for boulders and crater rims. A change of aim while still high costs much less sideways acceleration than the same move in the last few seconds.',
      'On Apollo 11, program alarms kept the crew busy. Armstrong asked Aldrin for the designator angle, then took manual control and flew past a boulder field to a smoother site.'
    ],
    technical:[
      tex`Let $x$ be distance ahead, $h$ the drop from the vehicle datum to the aim point with a curvature correction, and $\theta$ tilt from upright. In the model the forward and downward components are $f=x\cos\theta-h\sin\theta-z_e$ and $b=h\cos\theta+x\sin\theta+y_e$. The sight reads $\operatorname{atan2}(b,f)$ below the forward reference. The eye offsets in the cabin are $z_e=1.324\,\mathrm m$ and $y_e=5.318\,\mathrm m$.`,
      tex`Two marks in the model are separated in depth by 26 mm at a nominal 408 mm viewing distance. A 5 mm lateral head displacement shifts the nearer sight line by roughly $0.70^\circ$. The relative displacement of the two marks reveals the error.`
    ],
    model:'The scale is projected through the modelled panes onto the same terrain used for landing. The sight calculation simplifies lateral drift and roll.',
    photo:sight,sources:[p64,land('landing point designator',38),lmCabin],related:['lm-programs','dsky','lm-stick','lm-pointer']
  },
  'lm-tape':{
    title:'Height and descent rate on moving tapes',category:flight,
    plain:[
      'Two printed strips travel past fixed index marks beside the commander’s window. During landing read height on the left and vertical speed on the right. The pale part of the speed strip shows descent.',
      'Watch how much height is left as well as how fast it is disappearing. Near the surface even a modest descent rate can leave only a few seconds to slow down.'
    ],
    technical:[
      tex`The scales use feet and feet per second. At $60\,\mathrm{ft}$ with a descent of $5\,\mathrm{ft/s}$, a constant-speed projection gives $t=h/|v|=12\,\mathrm s$. To stop within 30 ft at constant net upward acceleration needs $a=v^2/(2d)=0.417\,\mathrm{ft/s^2}$ in addition to balancing weight.`,
      tex`The game changes major spacing from 1,000 to 100 to 10 ft as altitude falls through 3,000 and 300 ft. Rate spacing changes from 100 to 20 to 5 ft/s at magnitudes of 180 and 30 ft/s. The fixed index stays in place as the scale changes.`
    ],
    model:'These tapes read the flight solution directly. The three scale pitches approximate the hardware’s changing spacing. They do not reproduce radar noise or servo lag.',
    photo:{file:'controls/lm-tape.png',credit:'Grumman / NASA · R-50A',
      url:lm('primary guidance displays',13).url,
      caption:'At the top the same pair of tapes can take readings from two different sources. For landing, follow the line up from the computer to the display.'},sources:[panels,lm('landing radar outputs',21),p66],related:['lm-pointer','lm-radar','altitude','lunar-contact']
  },
  'lm-pointer':{
    title:'Catching a sideways slide',category:flight,
    plain:[
      'The crossed needles show movement across the surface. Look for the direction each needle has moved away from the centre. It is possible to be almost stationary on one axis and still be sliding quickly on the other.',
      'A tilt against drift slows the slide. Ease the tilt out as the needles approach the centre or the lander will start sliding back.'
    ],
    technical:[
      tex`With forward and lateral speeds $v_f,v_\ell$, total horizontal speed is $\sqrt{v_f^2+v_\ell^2}$. Readings of 0.6 and 0.8 m/s give 1 m/s. Keeping that speed for 8 s moves the landing point by 8 m.`,
      tex`In the reconstructed instrument, each pointer moves up to 36 mm for a component of $\pm6\,\mathrm{m/s}$. With vertical thrust balancing weight, a $5^\circ$ tilt yields $g_\mathrm{Moon}\tan5^\circ\simeq0.142\,\mathrm{m/s^2}$ sideways. Arresting 1 m/s would take roughly 7 s before allowing for the turn.`
    ],
    model:'The two displays use the same ground-relative velocity components in a fixed local frame. The simulated full scale and clipping are display choices.',
    photo:consoleLM,sources:[lm('landing radar display channels',21),lm('flight displays',13),final],related:['lm-stick','lm-radar','thrust-control','lunar-contact']
  },
  'lm-stick':{
    title:'Two hands on the lunar landing',category:nav,
    plain:[
      'The cream grip under the commander’s right hand turns Eagle. The shorter T-handle below the left window has two jobs. In orbit it commands small movements sideways, up and down or fore and aft. On descent, a lever lets the pilot use its up and down motion as a throttle.',
      'In the last part of Apollo 11’s landing, the commander steered around hazards. A separate switch asked the computer to change the descent rate. That’s why the engine can change thrust while the T-handle stays still. Try Lift or Sink, then select Direct throttle to move the handle and control engine power yourself.'
    ],
    technical:[
      tex`The attitude controller (ACA) sensed rotations about three axes. The thrust and translation controller (TTCA) used detent switches for translation and a proportional signal for manual throttle. A soft stop after $53^\circ$ separated the fine part of the lever’s travel from its final $10^\circ$. During automatic descent the computer varied thrust independently of the hand control.`,
      tex`In P66, the real rate-of-descent switch changed the request in steps of about $1\,\mathrm{ft/s}=0.3048\,\mathrm{m/s}$. The 1969 Luminary guide gives the approximate vertical command $a_T=g+(v_\mathrm{set}-v)/(1.5\,\mathrm s)$, updated once per second. Positive velocity is upward.`,
      tex`For centre distance $r$ and horizontal inertial speed $w$, the game requests the outward thrust acceleration`,
      tex`$$a_T=\frac{\mu_M}{r^2}-\frac{w^2}{r}+\Delta a$$`,
      tex`The correction $\Delta a=0.92\,\mathrm{s^{-1}}(v_\mathrm{set}-v)$ is limited to $-0.55$ through $+0.74\,\mathrm{m/s^2}$. If the lander is sinking 0.5 m/s faster than requested, that adds $0.46\,\mathrm{m/s^2}$. Full input changes the requested rate by up to $1.25\,\mathrm{m/s}$ per second. In direct mode full input changes demanded throttle by 8.5 percentage points per second.`
    ],
    model:'With the rate of descent switch the stick changes a speed over the ground, which Eagle then holds, much as attitude hold did. In Easy the commander flies the recorded run unless you take over, and letting go of the stick brings Eagle to a stop. Hard starts at takeover with direct control.',
    photo:training,sources:[ref('NASA · Hand controller development, figures 11–12','https://ntrs.nasa.gov/api/citations/19750010202/downloads/19750010202.pdf#page=17'),ref('NASA · Apollo 16 TTCA closeout photograph',journal+'a16/LM11-co22.jpg'),lm('hand controllers',45),program('P66 and P67',16),program('vertical control law',15)],related:['lm-programs','lm-pointer','lm-tape','thrust-control']
  },
  'lunar-contact':{
    title:'Contact light before the pads touch',category:flight,
    plain:[
      'Three long feelers hang below the footpads. The ladder leg has none so the first astronaut has a clear path down. When one of the others touches soil, the crew can see a blue light even while the pads are still above the ground.',
      'That cue tells the commander to stop the descent engine. The remaining distance, the speed already built up and the fading push of the engine all affect the impact.'
    ],
    technical:[
      tex`A 68-inch probe has length $1.7272\,\mathrm m$. The nominal vertical reach in this model is $1.6122\,\mathrm m$ below the pad plane after allowing for the mounting point. Terrain, leg orientation and compression affect the true gap.`,
      tex`With hypothetical instant thrust cutoff and $0.5\,\mathrm{m/s}$ already downwards, free fall through $1.61\,\mathrm m$ gives $v=\sqrt{v_0^2+2gh}\simeq2.34\,\mathrm{m/s}$. This is sensitive to cutoff delay. Continuing to thrust through part of the gap changes the result substantially.`
    ],
    model:'The lamp and pad contact are separate cues. The flight simulation ends powered descent at pad contact and omits individual probe switch dynamics.',
    photo:{...archive('AS11-40-5870','Eagle’s north footpad. The long probe bent as the leg settled, leaving a trail in the soil to the left of the pad.'),label:'Footpad'},
    alternatives:[{...archive('AS11-40-5917','A closer view of the same footpad. Part of the probe lies buried under the lunar soil.'),label:'Probe'}],sources:[ntrs('NASA TN D-6850, lunar module landing gear',19720018253),final,report('landing event sequence',62)],related:['footpad','ladder','lm-tape','descent-engine']
  },
  'lm-alarm':{
    title:'Why the crew kept flying through five alarms',category:nav,
    plain:[
      'During landing the guidance computer fell behind. Repeated inputs from the rendezvous radar were taking time that the computer needed for other work. It sounded an alarm and restarted selected tasks. The crew still had control.',
      'Houston checked the kind of alarm and whether the guidance was recovering. The decision to continue depended on that recovery. A stream of alarms with no time to finish the steering calculations would have been much more serious.'
    ],
    technical:[
      'Code 1202 meant the executive could find no free core set for another job. Code 1201 indicated no free vector accumulator area. The rendezvous radar interface could generate repeated counter activity when two AC references were out of phase. The overload exposed scheduling limits while the descent code was busy.',
      tex`The mission report lists 1202, 1202, 1201, 1202 and 1202 at approximately 317, 357, 553, 578 and 593 s after ignition. The smallest gap was 15 s. Recorded computer times and times when the crew spoke the codes can differ by several seconds.`
    ],
    model:'The MASTER and PROG lamps replay five events, with a five-second display interval each. For those five seconds the computer display shows Verb 05 Noun 09 with the code in the top row, as Aldrin keyed it. In Computer training, choose Eagle and a 1201 or 1202 exercise. The instructor occupies the corresponding computer resources in orbit. A new job then triggers the original executive’s alarm and restart. The practice load omits the radar fault that caused the historical overload.',
    photo:{file:'controls/lm-alarm.png',credit:'Grumman / NASA · R-71A',
      url:lm('keyboard and display',42).url,
      caption:'Find PROG in the right column of lights. It warned that the computer had a program alarm. The numbers in this drawing illustrate a display layout.',label:'Panel'},
    alternatives:[{...capcom,label:'Houston'}],sources:[report('table 5-I, lunar descent event times',62),ref('Lunar Surface Journal, 1201 and 1202 alarms',journal+'a11/a11.1201-fm.html'),final],related:['agc','dsky','lm-radar','annunciator']
  },
  'lm-programs':{
    title:'From braking to the last few metres',category:nav,
    plain:[
      'P63 brakes out of orbit. The feet and engine point roughly along the direction of travel, so the thrust pushes backwards. During braking the lander turns around that axis. P64 tips the cabin up and brings the landing area into view.',
      'In P66 the commander chooses a rate of descent and steers while the computer handles the throttle. Direct manual throttle corresponds to P67. P68 confirms landing. The crew used P66 for Apollo 11’s final approach.'
    ],
    technical:[
      tex`Ignition came at mission time 102 h 33 min 05 s. The reported P64 transition was 507 s later. The commander went to attitude hold at 608 s and P66 followed at 617 s. Landing came at about 755 s. The game hands you the controls at 608 s. Piloting changes what follows.`,
      tex`In a local vertical plane let $\theta$ be tilt from upright toward braking. At thrust $T$ and mass $m$, the acceleration against travel is $(T/m)\sin\theta$ and the outward component is $(T/m)\cos\theta$. Rotating around the thrust axis can move the windows without changing these two components.`
    ],
    model:'At ignition the simulation adjusts three pitch commands and one throttle command to reach the approach gate. The gate targets include a height of 7,129 ft and a descent rate of 125 ft/s. On the assisted final approach the game also flies the commander’s part: the speeds and sink rates of the real run, taken from the pilot’s readings on the tape.',
    photo:practice,sources:[program('P63 braking',2),p64,p66,report('lunar descent events',62)],related:['lm-stick','lpd','dsky','lm-alarm','doi']
  },
  'lm-radar':{
    title:'Four beams down, another radar looking up',category:flight,
    plain:[
      'One beam measured the distance to the ground. Three more looked at the surface from different angles. Motion shifted the frequency of their echoes and revealed which way the lander was moving.',
      'The dish above the cabin had a different job. It tracked Columbia for rendezvous. A crew returning early would need to find the orbiting ship even if the landing attempt had failed.'
    ],
    technical:[
      tex`The landing radar used a 9.58 GHz altimeter and three 10.51 GHz Doppler beams. For radial speed $v_r$ small compared with light speed $c$, the two-way frequency shift has magnitude $2|v_r|f/c$. At 10 m/s along one beam this is about 701 Hz.`,
      tex`For a level plane at height $h$ below the antenna, slant range is $h/\cos\beta$ at angle $\beta$ from vertical. A $30^\circ$ sight line to ground 1 km below measures 1.155 km. Vehicle attitude and surface slope affect the conversion.`
    ],
    model:'ALT and VEL replay the first data acquisition and two short recorded losses. Height and velocity displays keep the integrated flight solution. The game does not trace radio beams through terrain.',
    photo:rehearsal,sources:[lm('radar specifications',4),lm('landing radar beams',21),lm('rendezvous radar',23),report('table 5-I, radar data quality',62)],related:['lm-pointer','lm-tape','lm-alarm','rendezvous']
  },
  ags:{
    title:'An independent route back to orbit',category:nav,
    plain:[
      'Eagle had a second set of navigation sensors and a separate computer. The Abort Guidance System could guide the crew back towards Columbia if the primary system failed. The pilot kept it aligned and checked its answers against the main system.',
      'It had its own small keyboard and display. A crew member could ask for a number by its address and compare the result with the primary guidance readout.'
    ],
    technical:[
      tex`The backup computer had 4,096 words of 18 bits, half fixed and half erasable. Its data entry and display assembly used a three-digit address and a signed numerical field. The separate sensor assembly measured rotations and acceleration in the moving body frame.`,
      tex`A starting tilt error of $0.1^\circ$ in a thrust acceleration of $3\,\mathrm{m/s^2}$ projects about $0.0052\,\mathrm{m/s^2}$ into the wrong direction. Held for 100 s that error would give about $0.52\,\mathrm{m/s}$ of velocity discrepancy. Alignment before separation was therefore important.`
    ],
    model:'The selector and warning labels mark this independent path. A second guidance solution and abort trajectory are outside the current flight model.',
    photo:{file:'controls/ags.png',credit:'Grumman / NASA · R-63',
      url:lm('ascent engine control',31).url,
      caption:'Two keyboards at left feed separate computers. Follow the middle path from the backup keypad through the abort electronics to the ascent engine.'},sources:[lm('abort guidance hardware',3),lm('backup computer and display',19),report('alignment during descent',62)],related:['agc','imu','lm-radar','rendezvous']
  },
  battery:{
    title:'The reserve that comes home',category:power,
    plain:[
      'Columbia leaves the fuel cells behind with the service module. Three silver oxide–zinc batteries in the capsule then supply the instruments, controls and recovery equipment. Their condition matters all the way to the ocean.',
      'On the way out the crew could recharge these batteries. After separation every light, radio call and pump draws from a finite reserve.'
    ],
    technical:[
      tex`Each entry battery had a nominal 40 Ah rating. Charge is the current integrated over time, with $1\,\mathrm{Ah}=3{,}600\,\mathrm C$. The mission report gives more than 103 Ah remaining at separation. The simulation starts the entry reserve at this lower bound.`,
      tex`For a load $P$ and terminal voltage $V$, charge used is $\int (P/V)\,dt/3600$ in Ah when $t$ is in seconds. A nominal simulated entry consumes about 44.3 Ah and reaches the water with 58.7 Ah. Continuing recovery loads reduce that further.`
    ],
    model:'The three batteries share one charge state. Discharge voltage and recovery pump loads are estimates. Charging, temperature and individual faults are omitted.',
    photo:station,sources:[csm('entry and post-landing batteries',147),current],related:['dc-bus','fuel-cell','uprighting']
  },
  'lm-power':{
    title:'Six batteries share two power buses',category:power,
    plain:[
      'At the start of the landing burn, all six batteries helped keep Eagle running. Four were in the lower stage. The other two carried the load when the crew flew back to lunar orbit. When the astronauts left the Moon, they left the four lower batteries behind, with charge still in them.',
      'Each side of the cabin had its own power bus. These lines carried electricity from the batteries to the equipment. A pair of breakers could connect the two sides to share the work. Look at the currents during the moonwalk, then jump to five minutes before liftoff. Only batteries 5 and 6 should still be supplying the cabin.',
      'The solar panels left on the surface powered the seismic experiment. They never charged Eagle.'
    ],
    technical:[
      tex`The pilot’s bus normally draws from 1, 2 and 5. The commander’s draws from 3, 4 and 6. Either pair of lower batteries can work alongside an upper battery. For source $i$, the current $I_i=(E_i-V)/R_i$ depends on its effective voltage $E_i$, the bus voltage $V$ and its path resistance $R_i$. The bus supplies $P=V\sum_i I_i$.`,
      tex`At descent ignition the simulation draws about 81 A across both buses at roughly 30.5 V. That is $2.47\,\mathrm{kW}$. Even if two batteries start with the same charge, differences in resistance change their currents. At staging the reported differences within the lower pairs were 2 Ah and 23 Ah.`,
      tex`By staging Eagle had used 1,055 of 1,600 Ah below. By jettison it had used 336 of 592 Ah above. The report’s later total of 680 Ah from batteries 5 and 6 illustrates the margin beyond their nominal ratings.`
    ],
    model:'The schedule follows the crew’s calls and checklists. Average demand and relative resistances are fitted to the peak, stage totals and pair differences. The report gives no sign for either difference. Individual readings are estimates.',
    photo:{file:'power-banks.jpg',caption:'The two ascent batteries sat beside the cabin. The lower drawing shows the descent-stage battery mounts.',credit:'NASA · J. B. Trout, figure 2',url:ntrs('Battery locations',19720024228,4).url},
    sources:[report('LM electrical power',159),ntrs('NASA, LM battery performance',19720024228,16),
      ref('Grumman, LM-6 power distribution','https://www.ibiblio.org/apollo/Documents/aoh_lm-6_vol1.pdf#page=372'),
      ref('Flight Journal, ascent feeds on for descent','https://apollojournals.org/afj/ap11fj/17day5-undock-doi.html#1020833'),
      ref('Surface Journal, prelaunch transfer',journal+'a11/a11.launch.html#1235621')],
    related:['silver-zinc','battery','dc-bus','solar-panel','lander']
  },
  'silver-zinc':{
    title:'Why use only 17 of 20 cells?',category:power,
    plain:[
      'A fresh silver–zinc battery can deliver too much voltage for the equipment it powers. Each of Eagle’s four lower batteries had a connection partway along its row of cells. It let the crew begin with 17 cells, then bring the last three into circuit as the voltage fell.',
      'During checkout, Buzz Aldrin watched the voltage approach 27 volts. Houston had enough data, so he could switch off without using the high taps. Later on the Moon, he noticed different voltages on the two upper batteries. Both were recovering after use.'
    ],
    technical:[
      tex`In potassium hydroxide electrolyte, the positive plate first reduces silver oxide $\mathrm{AgO}$ to $\mathrm{Ag_2O}$, then to silver. Cell voltage has two plateaus near 1.86 and 1.6 V. In the upper state, 20 cells in series could approach 37 V. A tap at cell 17 gives about 31.6 V before load losses.`,
      tex`A simplified main-plateau reaction is $\mathrm{Ag_2O+Zn\to 2Ag+ZnO}$. Each zinc atom yields two electrons. A 400 Ah discharge transfers $Q=1.44\times10^6\,\mathrm C$. At perfect utilisation that takes $Q/(2F)=7.46$ mol of zinc per cell, with $F=96{,}485\,\mathrm{C/mol}$. The same current passes through all series cells.`,
      tex`NASA’s measured curves show how greater current lowers battery voltage. The midrange descent model gives $31.28\,\mathrm{V}-(0.046\,\Omega)I$. At 20 A that gives 30.36 V at the battery, before feeder losses.`
    ],
    model:'A loaded voltage curve and a charge budget approximate each battery. The game uses a separate low-tap checkout voltage. It leaves out idle voltage recovery, temperature history and individual electrode reactions.',
    photo:{file:'power-curves.jpg',caption:'Battery voltage against current for the ascent and descent stages. Upward triangles mark flight data from LM-5, Eagle.',credit:'NASA · J. B. Trout, figure 15',url:ntrs('Battery characteristics',19720024228,16).url},
    sources:[ntrs('NASA, primary battery chemistry',19950010146,33),ntrs('NASA, battery construction and checks',19720024228,14),
      ref('Flight Journal, low taps in checkout','https://apollojournals.org/afj/ap11fj/15day4-eagle-checkout.html#0832626'),
      ref('Surface Journal, battery voltage readings',journal+'a11/a11.postland.html#1042547')],
    related:['lm-power','battery','fuel-cell']
  },
  'fuel-cell':{
    title:'Electricity and water from the same reaction',category:power,
    plain:[
      'A fuel cell gives hydrogen and oxygen a route to combine while sending electrons around an outside circuit. Those electrons power Columbia. The reaction also makes water for the crew and heat that must leave the spacecraft.',
      'Three stacks share the work. Switch one off during a hold and the remaining two each carry more current. Once the clock runs, watch the hydrogen and oxygen reserves fall and the water total climb.'
    ],
    technical:[
      tex`Each stack has 31 cells in series. The net reaction is $\mathrm{H_2+\tfrac12O_2\to H_2O}$. Two moles of electrons pass through each cell for every mole of water. With total current $I$ across the parallel stacks and Faraday constant $F=96{,}485.33\,\mathrm{C/mol}$, the total production rate is`,
      tex`$$\dot n_\mathrm{water}=\frac{31I}{2F}.$$`,
      tex`At $68.7\,\mathrm A$ this is about $0.716\,\mathrm{kg/h}$. At $29.4\,\mathrm V$, electrical power is 2.02 kW. Relative to a liquid-water reaction enthalpy of 285.83 kJ/mol, the remaining energy rate is about 1.13 kW. Actual stack conditions alter the heat balance.`
    ],
    model:'The model integrates electrical work, reactants, water and excess heat. It assumes equal current sharing and estimates cabin oxygen use separately.',
    photo:condenser,sources:[cells,current,ref('NIST, Faraday constant','https://pml.nist.gov/cuu/pdf/JPCRD2018CODATA.pdf#page=46'),ref('NIST, thermochemistry of water','https://webbook.nist.gov/cgi/cbook.cgi?Name=water&cTC=on')],related:['cryogenics','dc-bus','cabin-water','glycol']
  },
  'dc-bus':{
    title:'Where the spacecraft draws its power',category:power,
    plain:[
      'Think of a bus as the common conductor feeding a group of devices. Voltage is the electrical push available there. Current tells you how much charge is moving each second. The crew could move supplies between buses to keep essential equipment working.',
      'A heavy load pulls voltage down. With fewer fuel cells online, each has to supply more current. Look for the change on DC VOLTS when you switch a cell off.'
    ],
    technical:[
      tex`The model represents the source by voltage $E$ in series with resistance $R$. Terminal voltage is $V=E-IR$. For a load demanding fixed power $P=VI$, the higher-voltage operating point is`,
      tex`$$V=\frac{E+\sqrt{E^2-4RP}}{2}.$$`,
      tex`For $n$ connected stacks the calibrated values are $E=30.43\,\mathrm V$ and $R=0.045/n\,\Omega$. At 2,049 W the panel receives 29.38 V from three stacks and 28.83 V from two. Demand beyond $E^2/(4R)$ cannot be sustained at constant power.`
    ],
    model:'A single equivalent source feeds the two indicated main buses. A short on one bus, separate feeder losses and switching transients are outside this model.',
    photo:drawing('dc-bus',160,'P-159',
      'Follow the three fuel cells at the top through their switches to buses A and B. The batteries lower down supplied the command module after separation.'),sources:[cells,current,csm('bus controls',112)],related:['meters','fuel-cell','inverter','battery','lm-power']
  },
  inverter:{
    title:'Why a DC spacecraft needs AC',category:power,
    plain:[
      'The fuel cells and batteries provide current in one direction. Some motors, instruments and electronics need alternating power. Three inverters in Columbia converted the main supply so the crew had another unit to select if one failed.',
      'The two AC buses let the crew distribute that power. A healthy DC reading alone could not prove that a particular instrument was getting the supply it needed.'
    ],
    technical:[
      tex`Columbia’s inverters supplied three-phase power at 400 Hz, around 115 V. One cycle takes $1/f=2.5\,\mathrm{ms}$. A $120^\circ$ phase separation corresponds to about 0.833 ms between matching points on successive phases.`,
      tex`For an illustrative 300 W AC load, 90% efficiency and 28 V DC input, the source current is $300/(0.9\times28)=11.9\,\mathrm A$. Roughly 33 W would emerge as heat in the converter. Actual efficiency varies with load.`
    ],
    model:'The motor and inverter loads are folded into estimated total power. Independent AC voltages, phase and failure switching are omitted.',
    photo:drawing('inverter',161,'P-160',
      'The three inverters at left feed two AC buses. Each output has three phases, shown as a group of three lines.'),sources:[csm('inverters',146),csm('AC power routing',113),lm('AC supply to instruments',3)],related:['dc-bus','cabin-lights','imu']
  },
  cryogenics:{
    title:'Cold stores for hydrogen and oxygen',category:power,
    plain:[
      'Two insulated tanks held hydrogen and two held oxygen in the service module. Keeping these fluids extremely cold let the spacecraft carry a great deal of mass in a small volume. Heaters maintained pressure as the crew drew from the tanks.',
      'Hydrogen went to the fuel cells. Oxygen also went to life support. The two percentages on the panel can therefore fall at different rates even when all three fuel cells share the load perfectly.'
    ],
    technical:[
      tex`At launch the report gives 54.1 lb of hydrogen and 615 lb of oxygen. With $1\,\mathrm{lb}=0.45359237\,\mathrm{kg}$ these are 24.54 and 278.96 kg. Reacting 1 kg of hydrogen consumes approximately $15.9994/2.01588=7.94$ kg of oxygen.`,
      tex`The nominal simulation uses 15.62 kg of hydrogen and 158.85 kg of oxygen before service module separation. About 34.85 kg of that oxygen represents cabin demand and other losses. The report lists roughly 15.83 and 160.57 kg used in total.`
    ],
    model:'The paired needles show each combined inventory. Tank mixing, heaters, fan operation, pressure and purge losses are lumped or absent.',
    photo:drawing('cryogenics',149,'P-144',
      'A hydrogen tank cut open to show the gap between the shells. Heaters and fans inside helped control pressure and mix the contents.'),sources:[csm('reactant storage',146),tanks,consumables],related:['fuel-cell','cabin-pressure','suit-loop','meters']
  },
  'cabin-water':{
    title:'Drinking water from the power plant',category:cabin,
    plain:[
      'The same reaction that ran Columbia’s lights supplied drinking water. The crew could take cool water to drink or add hot water to a food packet. A flexible bladder squeezed liquid from the tank without relying on gravity.',
      'The fuel cells could make more than the crew needed. There were separate stores for drinking water and waste water, and the crew sometimes discharged excess water overboard.'
    ],
    technical:[
      tex`The Apollo 11 water balance lists 315 lb, or 142.88 kg, from the fuel cells. The model produces about 139.62 kg, roughly 2.3% less. For every mole of hydrogen reacted, one mole of water is formed. This corresponds to $18.01528/2.01588=8.94$ kg of water per kg of hydrogen.`,
      tex`For a drinking-water inventory, $\dot m_\mathrm{tank}=\dot m_\mathrm{in}-\dot m_\mathrm{drink}-\dot m_\mathrm{transfer}-\dot m_\mathrm{dump}$. Water recovered from the suit circuit entered the waste system. The production total alone cannot give the potable level.`
    ],
    model:'The systems display counts cumulative water production in Columbia. Eagle carries its own water. Drinking, dumping and both spacecraft’s tank levels are outside the calculation.',
    photo:drawing('cabin-water',175,'P-175',
      'Start at the fuel cells in the top right. Follow the water to the drinking supply tank, then down to the filter and food preparation unit.'),sources:[csm('water management',165),csm('potable water tank',175),report('water balance',157)],related:['fuel-cell','glycol','suit-loop']
  },
  'cabin-pressure':{
    title:'Why the pressure falls on the way up',category:cabin,
    plain:[
      'On the pad Columbia held a mixture of oxygen and nitrogen near sea-level pressure. As the rocket climbed, the cabin vented gas. Oxygen gradually replaced the mixture. The crew could then live at a much lower total pressure.',
      'Before the astronauts opened Eagle’s front hatch on the Moon, they sealed their suits and emptied the cabin of gas. Even a small pressure across a large door can make it very hard to open.'
    ],
    technical:[
      tex`The pad cabin mixture was about 60% oxygen and 40% nitrogen at $14.7\,\mathrm{psia}$. The spaceflight target was about $5\,\mathrm{psia}=34.5\,\mathrm{kPa}$ with an oxygen-rich atmosphere. The “a” denotes pressure measured from vacuum. For an ideal mixture $p_{\mathrm{O_2}}=x_{\mathrm{O_2}}p$ with mole fraction $x$.`,
      tex`A difference of just $1\,\mathrm{psi}=6.895\,\mathrm{kPa}$ across $0.5\,\mathrm{m^2}$ gives $F=\Delta p A\simeq3.45\,\mathrm{kN}$. Pressure equalisation changes the force far more than an astronaut’s grip can.`
    ],
    model:'The cabin gauge follows a smooth 0.99 to 0.335 atmosphere profile and ambient pressure on return. Its companion needle, for the suits, repeats it. No individual leak or regulator flow is solved.',
    photo:{...drawing('cabin-pressure',168,'P-167',
      'Inside Columbia’s pressure regulator, the flexible capsule at the top responds to cabin pressure and acts on the oxygen valve below.'),label:'Regulator'},
    alternatives:[{...hatch,label:'Eagle’s hatch'}],sources:[csm('atmosphere control',164),lmCabin,ref('Apollo 11 Lunar Surface Journal, preparations for EVA',journal+'a11/a11.evaprep.html')],related:['suit-loop','cryogenics','helmet','eva']
  },
  'suit-loop':{
    title:'Breathing inside the spacecraft',category:cabin,
    plain:[
      'A hose brought conditioned gas into each pressure suit. Another carried warm, moist gas away. A fan kept it circulating through filters and a cooler. Fresh oxygen replaced the part the crew used.',
      'For much of the coast the crew could take off their pressure garments. During the moonwalk the life support backpack took over for the hoses and machinery inside Eagle.'
    ],
    technical:[
      tex`Columbia’s suit compressor circulated about $30\,\mathrm{ft^3/min}$, roughly $14.2\,\mathrm{L/s}$. For an ideal gas at 34.5 kPa and 295 K that volume contains $p\dot V/(RT)\simeq0.20\,\mathrm{mol/s}$ of circulating gas, using $R=8.314\,\mathrm{J/(mol\,K)}$.`,
      'The same molecules pass through the compressor many times. Fresh oxygen consumption is much smaller than circulation. Carbon dioxide absorption, condensation, humidity control and deliberate venting each affect a different part of the balance.'
    ],
    model:'Crew clothing follows a mission timetable. Oxygen demand is aggregated and suit pressure, humidity and each astronaut’s breathing rate are simplified.',
    photo:tunnel,sources:[csm('pressure suit circuit',164),csm('compressor and heat exchanger',166),csm('debris trap and moisture removal',174)],related:['scrubber','suit','plss','glycol']
  },
  scrubber:{
    title:'Where the exhaled carbon dioxide goes',category:cabin,
    plain:[
      'A cabin can have plenty of oxygen and still be unsafe to breathe if carbon dioxide builds up. Air carried the crew’s exhaled gas through a cartridge containing lithium hydroxide. It trapped carbon dioxide as a solid carbonate.',
      'Replacing the cartridge renewed the supply of absorbent. A separate charcoal layer helped remove odours. The fan mattered too, since the cartridge could only treat air that reached it.'
    ],
    technical:[
      tex`For dry lithium hydroxide the net reaction is`,
      tex`$$2\,\mathrm{LiOH}+\mathrm{CO_2}\rightarrow\mathrm{Li_2CO_3}+\mathrm{H_2O}.$$`,
      tex`Two moles of LiOH, about 47.9 g, bind one mole of carbon dioxide, about 44.0 g. The theoretical capacity is therefore $0.919\,\mathrm{kg}$ of carbon dioxide per kilogram of pure LiOH. Water content, packing, incomplete reaction and gas bypass reduce practical performance.`
    ],
    model:'The indicator identifies a real life-support function. Carbon dioxide concentration, cartridge changes and breakthrough are outside the simulation.',
    photo:{...drawing('scrubber',167,'P-165',
      'The command module’s twin cartridge housing with the cover removed. A valve routed air from the suits through one cartridge at a time.'),label:'Cartridges'},
    alternatives:[{...sidewall,label:'LM trainer'}],sources:[csm('absorber cartridges',166),csm('suit gas processing',172)],related:['suit-loop','plss','cabin-pressure']
  },
  glycol:{
    title:'Getting heat out into space',category:cabin,
    plain:[
      'Warm air cannot drift out of a sealed cabin. A pump circulated a mixture of water and glycol past heat exchangers and hot equipment. The fluid carried heat to panels on the service module where it could leave as infrared radiation.',
      'When radiators alone were insufficient, an evaporator could spend water to carry away more heat. Turning on equipment therefore affected both the power supply and the cooling system.'
    ],
    technical:[
      tex`A flowing coolant carries heat at roughly $\dot Q=\dot m c_p\Delta T$. If a mixture with heat capacity $3.5\,\mathrm{kJ/(kg\,K)}$ warms by 5 K at $0.05\,\mathrm{kg/s}$ it carries 875 W. These example inputs depend on composition and temperature.`,
      tex`A surface facing a cold sky radiates $\epsilon\sigma A T^4$ with emissivity $\epsilon$, area $A$ and temperature $T$ in kelvin. At 300 K and $\epsilon=0.85$, a square metre emits roughly 390 W. Sunlight, planetary radiation and view obstruction reduce net cooling.`
    ],
    model:'The electrical calculation tracks reference fuel cell waste heat. It does not solve individual coolant loops, cabin temperature or radiator view factors.',
    photo:drawing('glycol',178,'P-179',
      'Trace the cooling loop from the pumps in the centre to the radiator panels on the far right and back past the cabin heat exchangers at left.'),sources:[oxygen,csm('water-glycol circuit',177),csm('radiator control',180)],related:['fuel-cell','cabin-water','suit-loop','ptc']
  },
  intercom:{
    title:'Who hears the astronaut speak?',category:voice,
    plain:[
      'The soft cap held the earphones and microphones close even while the astronaut turned inside a helmet. The crew could talk on the cabin intercom or route a message out over the radio. Houston used a designated spacecraft communicator, called CAPCOM, to speak for the flight controllers.',
      'Listen for the two brief tones around calls from the ground. They came from equipment on Earth that switched remote transmitters on and off.'
    ],
    technical:[
      tex`The Quindar system used a 2,525 Hz opening tone and a 2,475 Hz closing tone, each about 250 ms. Their separation is only 50 Hz. A filter could remove both tones from speech circuits that did not need to hear them.`,
      tex`In the game, local speech passes through filters with corners at 235 and 4,070 Hz. The ground path uses 340 and 2,960 Hz. The narrower path removes more bass and high-frequency consonant detail. Added noise follows the voice gate.`
    ],
    model:'With authentic voices on, the game plays short cuts of the recorded calls. Its own guidance lines are captions or labelled AI voices. With them off, scripted lines use local synthetic voices. The game adds the opening and closing beeps, each 250 ms.',
    photo:commCap,sources:[csm('intercommunication equipment',224),csm('voice switching',226),ref('Lunar Surface Journal, Quindar tones','https://www.apollojournals.org/alsj/quindar.html')],related:['vhf','s-band','helmet','telemetry']
  },
  vhf:{
    title:'The short radio hop back to Eagle',category:voice,
    plain:[
      'On the surface a voice had to get from a backpack to the lander before it could continue towards Earth. Very high frequency radio handled the nearby links. Eagle relayed the conversation and suit information to the ground network.',
      'A vacuum carries radio waves perfectly well. Outside the helmet there is too little gas for a shout to carry from one astronaut to the other.'
    ],
    technical:[
      tex`The lunar surface communications plan used VHF A at 296.8 MHz, B at 259.7 MHz and C at 279 MHz in the two-person relay configuration. The associated wavelengths $\lambda=c/f$ are about 1.01, 1.15 and 1.07 m respectively.`,
      tex`A signal over 30 m takes about $0.10\,\mathrm{\mu s}$. The signal from the Moon to Earth takes more than a second. Squelch suppresses noise when there is no usable signal. It cannot eliminate propagation time.`
    ],
    model:'The game distinguishes nearby speech and ground calls. It does not model terrain masking, separate suit radio channels or individual antenna patterns.',
    photo:{file:'controls/vhf.png',caption:'Arrows labelled VHF carry the two voices between the suits and Eagle. The separate lines marked USB carry the combined signal to the tracking network on Earth.',
      credit:'NASA · Apollo 11 Flight Plan, figure 1-4',url:'https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf#page=38'},sources:[ref('Apollo 11 Flight Plan, EVA communications diagram','https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf#page=38'),csm('VHF and intercom',224)],related:['intercom','s-band','plss','beacon']
  },
  's-band':{
    title:'A conversation across the Earth–Moon gap',category:voice,
    plain:[
      'Apollo combined speech, data and ranging on radio links in the S band. A directional antenna put more energy towards Earth. Ground stations handed the conversation from one site to another as Earth turned.',
      'Behind the Moon there was no direct path to those stations. The crew had to complete important manoeuvres on their own and report the outcome when Earth came back into view.'
    ],
    technical:[
      tex`At representative distance $d=384{,}400\,\mathrm{km}$ the one-way light time $d/c$ is 1.282 s. A reply cannot reach the speaker in less than about 2.56 s even before processing and reaction time. The actual distance changes through the flight.`,
      tex`For a clear free-space path, geometric loss is $20\log_{10}(4\pi d/\lambda)$ in decibels. At 2.3 GHz across that distance the loss is about 211 dB. Antenna gain, transmitter power, receiver noise and pointing determine how much information can get through.`
    ],
    model:'The game gates remote calls by signal availability. Dialogue timing follows the mission events. Radio propagation, noise statistics and antenna pointing are simplified.',
    photo:antenna,sources:[radio,csm('S-band electronics',231),csm('antenna beamwidths and gain',234),ref('Apollo 11 image library, antenna training',journal+'a11/images11.html')],related:['vhf','telemetry','blackout','earthrise']
  },
  telemetry:{
    title:'How Houston saw the instruments',category:voice,
    plain:[
      'Pressure, temperature, switch positions and many other readings travelled to Earth as numbers. Each value occupied a known place in a repeating sequence, so a flight controller could follow one measurement over time.',
      'Downlink sent measurements home. The up-data link carried information the other way, including updates to the spacecraft computer. Some information could be recorded for playback after a gap in contact.'
    ],
    technical:[
      tex`Columbia’s pulse-code modulation system supported 51.2 and 1.6 kilobits per second. At the higher rate, one minute carries $51{,}200\times60/8=384{,}000$ bytes in modern units before subtracting synchronisation and other overhead. The lower rate carries a thirty-second of that data.`,
      tex`An eight-bit conversion of a 0–5 V signal divides the span into 256 levels, about 19.5 mV per interval. Sensor calibration, sampling frequency and noise all limit the precision of a reconstructed trace.`
    ],
    model:'The panel and head-up readings use the local simulation state. Radio bandwidth, sampling frames and ground computer updates are explained here and omitted from the display pipeline.',
    photo:drawing('telemetry',225,'P-229',
      'The PCM equipment gathers readings for transmission. Follow the line to the data recorder, which could save measurements through a gap in radio contact.'),sources:[csm('pulse-code modulation and recording',229),csm('up-data link',230)],related:['s-band','agc','meters','intercom']
  }
}
