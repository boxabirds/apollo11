import type { Library, Photo, Reference } from './types.ts'

const tex=String.raw
const report=(section:string,page:number):Reference=>({
  label:'Apollo 11 Mission Report, '+section,
  url:'https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page='+page
})
const ntrs=(label:string,id:string,page=1):Reference=>({
  label,url:'https://ntrs.nasa.gov/api/citations/'+id+'/downloads/'+id+'.pdf#page='+page
})
const news:Reference={label:'Apollo CSM News Reference, Earth landing system, pp. 94–99',url:'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf'}
const journal:Reference={label:'Apollo Flight Journal, day 9, entry and recovery',url:'https://apollojournals.org/afj/ap11fj/27day9-entry.html'}
const testing:Reference={label:'NASA History, Apollo parachute tests at El Centro',url:'https://www.nasa.gov/history/throwback-to-apollo-parachute-testing/'}
const timeline:Reference={label:'NASA SP-4029, Apollo 11 timeline',url:'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm'}
const flight=report('§7.5 and tables 7-I and 7-II',113)
const weights=report('table A-I, mass properties',335)
const thermal=ntrs('NASA TN D-7564, Apollo thermal protection','19740007423',16)
const lift=ntrs('NASA TN D-6725, table I, command module trim','19720013191',12)
const landing=ntrs('NASA, Earth landing system experience report','19740003586')
const canopies=ntrs('Northrop NVR-6431, parachute drag areas and loads','19740011560',30)
const afloat=ntrs('NASA TN D-7081, command module uprighting','19730010171')
const recovery:Reference={label:'NASA History, Hornet + 3, the recovery of Apollo 11',url:'https://www.nasa.gov/history/50-years-ago-hornet-3-the-recovery-of-apollo-11/'}
const splash=report('§§4.19–4.20, crew observations',49)

const image=(id:string,caption:string):Photo=>({
  file:'entry-'+id+'.jpg',caption,credit:'NASA Johnson Space Center · '+id.toUpperCase(),
  url:'https://images.nasa.gov/details/'+id
})
const plate=(key:string,caption:string,source:Reference):Photo=>({
  file:'entry-'+key+'.png',caption,credit:source.label,url:source.url
})
const forecast=(page:number):Reference=>({
  label:'NASA · Apollo 11 press kit, p. '+(page-4),
  url:'https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page='+page
})
const shield=image('S67-49447','A close look at the charred edge of the Apollo 4 heat shield after its uncrewed flight in 1967.')
const back=image('S69-21783','Columbia being hoisted aboard USS Hornet. The dark underside faced into the airflow during entry.')
const deck=image('S69-21294','Columbia on USS Hornet. The pale bags sit on the exposed forward deck above the hatch. Divers added the orange collar at sea.')
const raft=image('s69-21698','The Apollo 11 crew and a Navy swimmer await pickup beside Columbia. The spherical bags remain inflated.')
const packs:Photo={file:'entry-packs.png',caption:'Main parachute packs under the raised cover, left. A qualification drop over El Centro in June 1968, right.',credit:'NASA History',url:testing.url}
const drop:Photo={file:'entry-test.png',caption:'A modified C-133 carried test capsules. The right panel shows the first Apollo boilerplate parachute drop in May 1963.',credit:'NASA History',url:testing.url}

export const entry:Library={
  'trans-earth-injection':{
    title:'Leaving lunar orbit',category:'Earth return',
    plain:[
      'To get home, Columbia first had to go faster. On the far side of the Moon, the service engine fired for just over two and a half minutes. The extra speed turned a closed lunar orbit into an escape path.',
      'Timing mattered as much as speed. The Moon was already carrying Columbia around Earth. Leaving in the right direction cancelled much of that sideways motion so that Earth’s gravity could pull the crew home.'
    ],
    technical:[
      tex`For an engine with effective specific impulse $I_{sp}$ in seconds, the ideal velocity increment depends on the ratio of initial mass $m_0$ to final mass $m_f$. Standard gravity $g_0$ is $9.80665$ metres per second squared.`,
      tex`$$\Delta v = g_0 I_{sp}\ln(m_0/m_f)$$`,
      tex`The simulated mass falls from 16,767 to 12,153 kg. With an effective $I_{sp}$ of 316.64 s, that gives 999.44 m/s, the 3,279 ft/s listed for the burn. Two speedometer readings alone would miss part of the story. Gravity bends the flight path and the engine also steers the orbital plane.`
    ],
    model:'The engine and mass history are fitted to the report. An effective 5.62° yaw reduces the in-plane part of the thrust. At cutoff the solver places the orbit in three dimensions and tracks the pull of Earth, the moving Moon and the Sun.',
    photo:image('as11-44-6667','The Moon after departure, with Mare Crisium left of centre. The right side cannot be seen from Earth.'),
    sources:[report('tables 7-I and 7-VI',116),weights,{label:'JPL Horizons, lunar ephemerides',url:'https://ssd.jpl.nasa.gov/horizons/'}],
    related:['midcourse-correction','entry-interface']
  },
  'midcourse-correction':{
    title:'A walking-speed correction',category:'Earth return',
    plain:[
      'For the long trip home the crew needed just one course correction. Small attitude jets fired for about ten seconds. They changed Columbia’s velocity by roughly the speed of a brisk walk.',
      'More than 44 hours still separated the crew from the atmosphere. A tiny sideways change that early could move the arrival point by hundreds of kilometres.'
    ],
    technical:[
      tex`For a small velocity change $\delta v$ and a remaining flight time $\Delta t$, straight coasting gives an estimate of the displacement $\delta x$.`,
      tex`$$\delta x \simeq \delta v\,\Delta t$$`,
      tex`A change of $1.463\ \mathrm{m/s}$ over $160{,}388\ \mathrm{s}$ amounts to about 235 km. That shows the leverage of an early correction. The actual Earth–Moon trajectory curves, so a burn can change arrival time and entry angle together.`
    ],
    model:'The game varies all three components of the proposed burn. Each trial travels to the planned entry time. The solver adjusts the next attempt to bring Columbia closer to the target position. The jets draw propellant from the service module.',
    photo:image('as11-44-6689','A crescent Earth and a glint of sunlight over the ocean, photographed by the crew of Apollo 11.'),
    sources:[report('table 7-II, midcourse correction',117),report('table 7-VI, manoeuvres',119),timeline],
    related:['trans-earth-injection','entry-interface','bank']
  },
  'entry-interface':{
    title:'Crossing the entry interface',category:'Entry',
    plain:[
      'There is no sharp edge to the atmosphere. Apollo used 400,000 feet, or 121.92 kilometres, as a common line from which everyone could time the return.',
      'Crossing it, Columbia was already dropping more than a kilometre every second. The air was still so thin that the crew had to wait about 28 seconds before the guidance computer sensed enough drag to begin the next program.'
    ],
    technical:[
      tex`The flight path angle $\gamma$ is measured from the local geocentric horizontal. For inertial speed $v$, the radial component is`,
      tex`$$v_r=v\sin\gamma$$`,
      tex`At $v=11{,}032\ \mathrm{m/s}$ and $\gamma=-6.483^\circ$, $v_r$ is about $-1{,}246\ \mathrm{m/s}$. The minus sign means decreasing distance to Earth’s centre. The air co-rotates with Earth, reducing the speed relevant to heating here to about 10,675 m/s.`
    ],
    model:'The return trajectory supplies position, speed and direction. At entry the game resolves that velocity along local north, east and up and subtracts the eastward motion of the rotating Earth.',
    photo:plate('interface','Columbia’s entry record. The negative flight path angle shows the capsule heading down at 195 hours, 3 minutes and 5.7 seconds after liftoff.',
      report('table 7-VII',120)),
    sources:[flight,journal,thermal],related:['air-data','entry-guidance','heat-shield']
  },
  'heat-shield':{
    title:'Why the blunt end leads',category:'Entry',
    plain:[
      'When the service module falls away it uncovers the broad, gently rounded base of Columbia. That surface goes first into the atmosphere. A curved shock wave stands out in front of it, heating the compressed gas before it reaches the capsule.',
      'Most of the energy stays in the disturbed air. Some crosses the gap by convection and radiation. The dark underside in the recovery photograph shows where the heat shield took that punishment.'
    ],
    technical:[
      tex`An Apollo cold-wall estimate starts with the Detra–Kemp–Riddell correlation. Let $\rho$ be air density in kg/m³ and $V$ airspeed in m/s. The multiplier 0.27 accounts for the capsule shape. A wind-tunnel factor $F$ selects a position on the shield.`,
      tex`$$\dot q_c=53.97F\sqrt{\rho/1.225}\,(V/7924.8)^{3.15}\quad\mathrm{MW/m^2}$$`,
      tex`At $\rho=10^{-4}$ and $V=10{,}000$, a windward location with $F=1.12$ receives about 1.14 MW/m² of cold-wall convection. Raising speed by 10% at fixed density increases this by about 35%.`,
      tex`The wall warms up and releases gas, reducing convection. Radiation from the shock adds energy. Peak incident flux is the highest rate reached. Integrating the changing rate over time gives the incident heat load in MJ/m².`
    ],
    model:'Five columns represent the centre, windward face, windward shoulder, opposite side and lateral flanks. The windward face can get hotter than the shoulder even if the shoulder receives more energy over the whole flight. The game estimates shock radiation at the 3 m upper limit of the correlation. The energy absorbed around the aft shield also guides the colour and loss of reflective tape on the cone. Those marks are estimates. The game does not calculate heat flow on the cone itself.',
    photo:back,sources:[thermal,ntrs('NASA TN D-6792, Apollo heating measurements','19720016296',17),ntrs('NASA TM X-58091, radiation distribution','19720017314',41),{label:'Tauber and Sutton, shock-layer radiation',url:'https://ntrs.nasa.gov/citations/19910048758'}],
    related:['avcoat','plasma','entry-interface']
  },
  avcoat:{
    title:'Avcoat, the sacrificial layer',category:'Entry',
    plain:[
      'The heat shield contained a honeycomb filled with a resin mixture called Avcoat. As the outside heated up, the resin broke down. Gas escaped through a porous layer of char and carried energy away.',
      'The surface could also wear away. Look at the close-up of Apollo 4. Char can stay on the capsule long after landing. The depth that changed chemically and the thickness that was actually lost are two different measurements.'
    ],
    technical:[
      tex`A simple model tracks the fraction $f$ of unreacted material in each layer. Heat makes decomposition faster. An Apollo material model gives a reaction order of 2.5 and an activation temperature near 11,944 K. With absolute temperature $T$ in kelvins and rate constant $A$ in inverse seconds,`,
      tex`$$\frac{df}{dt}=-A f^{2.5}e^{-11944/T}$$`,
      tex`Hot char can oxidise only as fast as oxygen reaches the surface. For carbon reacting to form carbon monoxide, a simplified limit is $\dot m=(12/16)C_O\,q/\Delta H$. Here $C_O$ is oxygen mass fraction, $q$ is convective heat flux at the wall and $\Delta H$ is the boundary layer enthalpy difference.`,
      tex`With $C_O=0.233$, $q=1$ MW/m² and $\Delta H=45$ MJ/kg, the limit is 3.9 g per square metre each second. At a char density of 256 kg/m³, that is 15 micrometres of surface loss per second.`
    ],
    model:'Each of five columns has 49 temperature nodes. The nominal windward column starts 68.6 mm thick. Roughly 2.2 mm wear away and about 17.8 mm of equivalent char remain. The windward shoulder loses more. The model omits local cracks and carbon deposits in the pores.',
    photo:shield,sources:[thermal,ntrs('NASA TN D-5969, surface chemistry, equation 7','19700029061',24),ntrs('NASA RP-1289, Apollo ablative material models, §4','19930009576',41),{label:'NASA TPSX, Avcoat properties',url:'https://tpsx.arc.nasa.gov/Material?id=37'}],
    related:['heat-shield','plasma','loads']
  },
  plasma:{
    title:'Light outside the windows',category:'Entry',
    plain:[
      'Michael Collins recalled an orange and yellow centre with flashes of blue, green and violet around it. The film looked pale compared with what the crew saw through the windows.',
      'At lunar return speeds, collisions in the shock can break molecules apart and strip electrons from atoms. A gas with enough mobile electric charges to act collectively is called a plasma. Excited atoms and molecules emit light as they lose energy.'
    ],
    technical:[
      tex`A useful scale is the kinetic energy in each kilogram of incoming air. At speed $V$ relative to the capsule,`,
      tex`$$e_k=\tfrac12 V^2$$`,
      tex`At 10,675 m/s the result is about 57 MJ/kg. Ionisation, molecular breakup and radiation all consume part of that energy. Dividing the whole figure by the room-temperature heat capacity of air would give a misleading temperature.`
    ],
    model:'Speed, altitude and tilt set the distance from the shield to the shock. Gas leaving the shield feeds a bright layer around a dim pocket behind Columbia. The converging flow glows farther back. Its colour and extent are estimates. The game does not calculate the spectrum of every reacting gas.',
    photo:{...image('S69-15592','A tracking camera aboard an aircraft at 40,000 feet caught Apollo 8’s glowing wake on 27 December 1968.'),
      credit:'U.S. Air Force / NASA Johnson · S69-15592'},
    sources:[journal,thermal,ntrs('NASA, Apollo shock shape and standoff, figures 2–5','19720017314',27),ntrs('NASA, separated flow and wake heating','19660017765',164),{label:'Tauber and Sutton, radiative heating in entry flows',url:'https://ntrs.nasa.gov/citations/19910048758'}],
    related:['blackout','heat-shield','air-data']
  },
  blackout:{
    title:'When Houston goes quiet',category:'Entry',
    plain:[
      'The spacecraft can still steer while Houston cannot hear it. Radio waves must pass through the hot sheath around Columbia. Its free electrons can reflect or absorb enough of the signal to break the link.',
      'The glow and the silence have different clocks. Light can remain outside the windows after the crew is back on the air.'
    ],
    technical:[
      tex`For a uniform, cold plasma with negligible collisions, the electron plasma frequency $f_p$ in hertz is related to the number of free electrons $n_e$ per cubic metre by`,
      tex`$$f_p \simeq 8.98\sqrt{n_e}$$`,
      tex`For Columbia’s 2,287.5 MHz S-band downlink, equality occurs near $6.5\times10^{16}$ electrons/m³. The real signal crosses a layer of changing thickness and density. Antenna direction, collisions and the path to the ground station matter too.`
    ],
    model:'The simulation uses air density and a speed-dependent activation factor fitted to the estimated interval from 17 to 231 seconds after entry interface. It does not calculate electron density or signal propagation.',
    photo:plate('blackout','The shaded curve predicts where S-band radio contact breaks up. Points from earlier Apollo flights let engineers test that prediction at different speeds.',
      ntrs('NASA Goddard · X-550-69-277, figure 21','19690026881',34)),
    sources:[journal,ntrs('NASA, S-band blackout measurements on Apollo 6, 7 and 8','19690026881',6),ntrs('NASA, electron plasma frequency','19980228261',14)],
    related:['plasma','entry-guidance','beacon']
  },
  'entry-guidance':{
    title:'The computer flies the return',category:'Entry',
    plain:[
      'The guidance computer switched jobs as Columbia slowed. Program 63 set up entry. Program 64 managed the first rush of drag. Program 65 took the capsule back toward thinner air, then Program 67 steered toward the recovery area.',
      'Program 66 handled a longer coast above the atmosphere. Apollo 11’s small skip stayed low enough to go straight from 65 to 67.'
    ],
    technical:[
      tex`The first trigger was sensed acceleration of $0.05g$, about $0.49\ \mathrm{m/s^2}$. Another useful threshold was the local speed of a circular orbit. With Earth’s gravitational parameter $\mu$ in m³/s² and distance $r$ from Earth’s centre in metres,`,
      tex`$$v_\mathrm{circ}=\sqrt{\mu/r}$$`,
      tex`At about 60 km altitude, $v_\mathrm{circ}$ is near 7.87 km/s. The capsule passed below this speed on the first deceleration pulse. Lift could still stretch the range, but energy lost to the air was gone.`
    ],
    model:'The program numbers mark guidance phases. A fitted sequence of desired bank angles and an actual roll controller stand in for the original computer’s range-prediction software.',
    photo:image('S69-38323','Michael Collins in a command module trainer before the flight. The round tunnel above led toward the lunar module when docked.'),
    sources:[journal,splash,flight],related:['bank','lift','skip','loads']
  },
  loads:{
    title:'Two peaks in the g-load',category:'Entry',
    plain:[
      'The crew felt two distinct squeezes into their couches. The first reached about six and a half times ordinary weight. The second, several minutes later, reached about six.',
      'Between them, lift carried Columbia back into thinner air. That break in the pressure on the crew is a clue to the shape of the trajectory.'
    ],
    technical:[
      tex`An accelerometer responds to forces transmitted through the spacecraft. With drag $D$ and perpendicular lift $L$ in newtons, mass $m$ in kilograms and standard gravity $g_0=9.80665\ \mathrm{m/s^2}$, the aerodynamic load factor is`,
      tex`$$n=\frac{\sqrt{D^2+L^2}}{m g_0}$$`,
      tex`At $6.5g$, a 75 kg astronaut needs roughly 4.8 kN of support. Gravity is still acting. It also accelerates the astronaut in free fall, which is why it does not enter this accelerometer reading as a separate term.`
    ],
    model:'The game tracks the magnitude at the capsule’s centre of mass. Seat direction, restraint loads, local vibrations and individual physiology are outside the calculation. The two peaks were fit to the crew’s estimates.',
    photo:plate('loads','Apollo 11’s preflight plan. Read from left to right as the miles to splashdown count down. The two arrows mark the heaviest loads expected on the crew.',
      forecast(64)),
    sources:[splash,flight,lift],related:['skip','lift','air-data']
  },
  'cm-jets':{
    title:'Turning Columbia in space',category:'Entry',
    plain:[
      'After separation, Columbia had no big engine. Twelve small jets in the skin could turn it in any direction. Two independent sets of six meant that one set could keep the capsule under control.',
      'A short burst starts a turn. The capsule keeps turning in the quiet interval that follows. Another jet slows the turn. During entry the crew used this ability to steer by banking.',
      'On Apollo 11 a faulty electrical connection made one yaw jet weak under automatic control. The pilot found it still worked using the separate direct circuit. After the mains opened, ten of the jets burned the leftover propellant before the crew met the swimmers.'
    ],
    technical:[
      tex`A jet thrust $\mathbf F$ applied at offset $\mathbf r$ from the mass centre gives torque $\boldsymbol\tau$. If the torque acts about one principal axis for a short time $\Delta t$, the change of angular speed follows from angular impulse.`,
      tex`$$\boldsymbol\tau=\mathbf r\times\mathbf F,\qquad \Delta\omega=\frac{\tau\Delta t}{I}$$`,
      tex`With 415 N, a perpendicular arm of 1.63 m and roll inertia of about 8,478 kg m², a 0.10 s burst changes roll rate by roughly $0.46^\circ$ per second. The jet uses about 15.5 g of propellant in that interval at nominal steady flow.`,
      tex`The entry computer planned two firing intervals and a coast. It recalculated them every two seconds. A region of small errors called a dead zone kept the controller from wasting propellant on alternating corrections.`
    ],
    model:'The timed roll pulses change the simulated angular speed and fuel level. The earlier yaw manoeuvre uses an estimated firing history reconstructed from the turn. Pitch and yaw damping are estimates. The flashes are enhanced for visibility. The historical wiring fault is described here only.',
    photo:plate('cm-jets','The command module at left has two independent sets of jets, shown in black and white. The four clusters at right leave with the service module.',
      {label:'North American Rockwell / NASA · P-198',url:news.url+'#page=193'}),
    sources:[report('§8.7.2, the yaw jet fault',148),ntrs('Apollo 11 reaction control, flight performance','19720023208',107),
      {label:'North American Aviation, Block II jet mounting diagram',url:'https://www.ibiblio.org/apollo/Documents/SID%2065-299%20GFE%20Guidance%2C%20Navigation%2C%20and%20Control%20Performance%20and%20Interface%20Specification%20Block%20II.pdf#page=46'},
      {label:'MIT R-577, entry autopilot',url:'https://www.ibiblio.org/apollo/Documents/R577-section3-rev14.pdf#page=174'}],
    related:['bank','entry-guidance','main-chute']
  },
  bank:{
    title:'Steering by rolling',category:'Entry',
    plain:[
      'Columbia could steer while keeping its broad shield facing the wind. Small jets rolled the capsule, swinging the lift force around its direction of travel.',
      'Imagine holding a tilted plate in a strong breeze. Turning the plate sideways changes which way the breeze pushes it. Rolling Columbia could stretch the flight, shorten it or bend the ground track.'
    ],
    technical:[
      tex`Take $\sigma$ as bank measured from lift-up and $L$ as total lift in newtons. In the plane perpendicular to the wind, lift splits into an upward component and a cross-track component.`,
      tex`$$L_\mathrm{up}=L\cos\sigma,\qquad L_\mathrm{side}=L\sin\sigma$$`,
      tex`At $60^\circ$, half the lift remains in the upward direction and 87% goes sideways. A reversal to $-60^\circ$ preserves the vertical control and reverses the lateral steering. At $180^\circ$, the lift points down.`
    ],
    model:'The controller fires individual roll jets and accounts for their propellant. The guidance commands are fitted to reported events. Easy and Medium ease the trim towards zero. Hard keeps the pilot’s offset.',
    photo:plate('bank','Apollo 10 during entry. Compare the commanded and measured roll angles above with the two peaks in crew load below.',
      ntrs('NASA · TN D-6725, figure 12','19720013191',26)),
    sources:[journal,lift,report('§8.7, reaction control',136)],related:['lift','cm-jets','entry-guidance','loads']
  },
  lift:{
    title:'Lift without wings',category:'Entry',
    plain:[
      'The capsule looks almost perfectly round from below. Its centre of mass sits a little off the symmetry axis. The airflow naturally turns that unbalanced shape to a small tilt.',
      'At that tilt most of the air force still points backward. A smaller part acts across the flight path. This is the lift the crew could steer with.'
    ],
    technical:[
      tex`For dynamic pressure $q$ in pascals and reference area $S$ in square metres, the lift and drag coefficients $C_L$ and $C_D$ convert pressure into forces in newtons.`,
      tex`$$L=q S C_L,\qquad D=q S C_D$$`,
      tex`The high-speed Apollo table gives $C_L=0.38773$ and $C_D=1.2891$ at Mach 29.5. Their ratio is about 0.30. At 100 kN of drag the capsule would produce about 30 kN of lift under those conditions.`
    ],
    model:'The game interpolates wind-axis coefficients and trim angle from a Mach table. It assumes the capsule follows its stable pitch trim and explicitly integrates roll.',
    photo:plate('lift','The centre of gravity sits off the capsule’s axis. The left view shows lift across the flight path. The end view shows how rolling turns that lift.',
      ntrs('NASA · TN D-6725, figure 1','19720013191',12)),sources:[lift,weights,thermal],related:['bank','air-data','skip']
  },
  skip:{
    title:'The longer way around the weather',category:'Entry',
    plain:[
      'Thunderstorms were building in the planned recovery area. The team moved the target roughly 215 nautical miles farther downrange. Columbia now needed to stay aloft longer.',
      'After the first dive the capsule climbed slightly, skimmed thinner air and came down again. Picture a long shallow arc, with air still brushing the heat shield at the top.'
    ],
    technical:[
      tex`Range along the surface is accumulated from the projected horizontal speed. On a spherical Earth of radius $R$, at height $h$ with Earth-relative horizontal speed $v_h$,`,
      tex`$$\frac{ds}{dt}\simeq v_h\frac{R}{R+h}$$`,
      tex`At 60 km and 7 km/s that is about 6.93 km of surface travel per second. A minute at that speed covers about 416 km. The reported change from 1,285 to 1,500 nautical miles is about 398 km.`
    ],
    model:'The game uses an ellipsoid. On its nominal path, height rises from about 56 to 68 km between the two load peaks. Those heights come from the fitted trajectory. Apollo 11’s onboard data recorder failed during entry.',
    photo:plate('skip','The original Apollo 11 target sits inside a fan of possible paths over the Pacific. That room to manoeuvre let the crew aim farther east to avoid storms.',
      forecast(63)),
    sources:[splash,flight,journal],related:['entry-guidance','loads','bank']
  },
  'air-data':{
    title:'Airspeed, Mach and pressure',category:'Entry',
    plain:[
      'The ground turns with Earth, and so does most of the atmosphere. The air hitting the heat shield is already moving east. That is why a speed quoted for the orbit can be higher than the speed that drives heating.',
      'Dynamic pressure measures how strongly moving air can push. It can rise while Columbia slows because the air is becoming much denser.'
    ],
    technical:[
      tex`With air-relative speed $V$ in m/s, local sound speed $a$ in m/s and density $\rho$ in kg/m³, Mach number $M$ is dimensionless and dynamic pressure $q$ is in pascals.`,
      tex`$$M=V/a,\qquad q=\tfrac12\rho V^2$$`,
      tex`Air at $0.0001\ \mathrm{kg/m^3}$ striking the shield at 10,000 m/s gives 5 kPa. Air at 100 times the density flowing at one tenth the speed gives exactly the same dynamic pressure. The heat transfer is very different.`
    ],
    model:'The game subtracts Earth rotation and local wind before computing air forces. A warm lower atmosphere adjusts the relationship between pressure and height. The weather profile is an estimate.',
    photo:plate('air-data','Apollo 10’s recorded speed and altitude against the estimates made before flight. The capsule keeps slowing even as it briefly climbs back into thinner air.',
      ntrs('NASA · TN D-6725, figure 13','19720013191',26)),
    sources:[flight,lift,{label:'U.S. Standard Atmosphere, 1976',url:'https://ntrs.nasa.gov/citations/19770009539'}],
    related:['entry-interface','heat-shield','baroswitch']
  },
  baroswitch:{
    title:'The pressure switch',category:'Parachutes',
    plain:[
      'A pressure switch senses the weight of the air overhead. As the capsule descends, more air piles up above it and the pressure rises. Reaching a preset pressure starts the next part of the landing sequence.',
      'The first switch was known by its standard altitude of 24,000 feet. The same pressure can occur higher up in a warm tropical atmosphere.'
    ],
    technical:[
      tex`In air at rest the pressure gradient follows hydrostatic balance. Pressure $p$ is in pascals, height $h$ in metres, density $\rho$ in kg/m³ and gravity $g$ in m/s².`,
      tex`$$\frac{dp}{dh}=-\rho g$$`,
      tex`At a local density of 0.54 kg/m³, descending 100 m raises the pressure by about 530 Pa. In the model, 39.3 kPa corresponds to 7.72 km of true height, although the standard pressure altitude is only 7.32 km.`
    ],
    model:'The lower switch is often called the 10,000-foot switch. The fit uses 11,057 pressure feet within the range published in an Apollo 8 reconstruction. The exact Apollo 11 switch pressure is uncertain.',
    photo:plate('baroswitch','Follow the paired pressure switches at left. The upper pair starts the cover and drogue sequence. The lower pair starts the change to main parachutes.',
      ntrs('NASA · TN D-7437, figure 1','19740003586',9)),
    sources:[news,testing,{label:'Apollo 8 entry reconstruction, table 3.4-2',url:'https://www.ibiblio.org/apollo/Documents/19740072902.pdf#page=27'}],
    related:['air-data','apex-cover','pilot-chute']
  },
  'apex-cover':{
    title:'The cover flies clear',category:'Parachutes',
    plain:[
      'There are two heat shields to keep track of. The big one under the crew stays with the capsule. The much smaller cover over the narrow end must come off so the parachutes can get out.',
      'Watch the cover separate first. Its own little parachute lets the wind pull it away. There is a deliberate gap before the two stabilising drogues appear over Columbia.'
    ],
    technical:[
      tex`Let $t_b$ be the time of the upper pressure switch. The sequence gives the cover and then the two drogues separate release times, in seconds.`,
      tex`$$t_\mathrm{cover}=t_b+0.4,\qquad t_\mathrm{drogue}=t_b+2.0$$`,
      tex`With the nominal switch at 539.2 s after entry, the cover releases at 539.6 s. Another 1.6 s later the drogues deploy. At an average fall speed of 142 m/s, Columbia descends about 227 m during that gap.`
    ],
    model:'Pressure and elapsed time drive the sequence. The command module loses the discarded mass. The cover’s flight is a visual reconstruction.',
    photo:packs,sources:[testing,{label:'NASA, Coming Home, Apollo landing sequence',url:'https://www.nasa.gov/wp-content/uploads/2015/04/695726main_cominghome-ebook.pdf#page=130'},landing],
    related:['recovery-deck','baroswitch','drogue','heat-shield']
  },
  'recovery-deck':{
    title:'Inside the forward compartment',category:'Recovery',
    plain:[
      'The space around the tunnel had two jobs. On the way down it held the packed parachutes. In the water it was the base for the uprighting bags, antennae and flashing light.',
      'Look at the pale spheres on Columbia after recovery. They were carried on board. Navy swimmers brought the orange flotation collar and fitted it around the wide end after splashdown.'
    ],
    technical:[
      tex`Each main parachute assembly weighed about 127 lb, including the risers and deployment bag. Three assemblies together took about $3\times127\times0.4536=173$ kg of the mass allowance.`,
      'The compartment had to clear in order. The protective cover left first. The drogues steadied the vehicle, the pilots extracted the main packs and tension in the rigging started the release sequence for the radio antennae and flashing light.'
    ],
    model:'The model groups discarded equipment by release event. A deployed parachute can pull on the capsule after its pack has left the compartment. The effective falling mass and the equipment inventory therefore serve different calculations.',
    photo:deck,sources:[news,landing,afloat],related:['apex-cover','riser','beacon','bag']
  },
  drogue:{
    title:'Two small parachutes first',category:'Parachutes',
    plain:[
      'The first pair over Columbia are white drogues. Gaps between their ribbons let air pass through the canopies. They slow the capsule and steady its motion while it is still travelling far too fast to open the mains.',
      'Even the drogues open in stages. Look for a pause with narrow skirts before both widen.'
    ],
    technical:[
      tex`A convenient way to measure a parachute is its drag area $C_D A$. Multiply by dynamic pressure $q$ in pascals to get drag in newtons.`,
      tex`$$D=q(C_D A)$$`,
      tex`Each drogue is 16.5 ft across by its nominal design diameter. Two fully open drogues have an effective drag area of about $2\times114$ ft², or 21.2 m². At 2 kPa this gives 42 kN of drag before including drag on the capsule itself.`
    ],
    model:'The simulation grows drag area as the lines tighten, holds the first reef for ten seconds, then opens the skirts. The initial line-stretch delay and fill curves approximate the deployment.',
    photo:plate('drogue','One of the two Block II drogues. The lines spread the pull around the canopy and converge on a single strap, the riser.',
      ntrs('NASA · TN D-7437, figure A-16','19740003586',32)),
    sources:[canopies,testing,news],related:['apex-cover','reefing','pilot-chute']
  },
  'pilot-chute':{
    title:'The small chutes above the mains',category:'Parachutes',
    plain:[
      'When the two drogues leave, look higher than the emerging orange and white fabric. Three small white parachutes each pull a much larger packed parachute from the forward compartment.',
      'A pilot chute only has to draw out its pack and stretch the lines. The main canopy can then fill with the capsule safely below it.'
    ],
    technical:[
      tex`A 7.2 ft pilot has nominal diameter $d=2.195$ m. Its reference area is $A=\pi d^2/4$, about 3.78 m². At the simulated deployment pressure $q\approx1.66$ kPa, the available force scale is`,
      tex`$$q A \approx 6.3\ \mathrm{kN}$$`,
      tex`The actual pull also depends on drag coefficient, opening state and the turbulent wake. The small canopies run about 58 ft, or 17.7 m, above the mains.`
    ],
    model:'Pilot deployment starts the main opening timers. The control model accounts for the extraction delay and changing main drag. It does not resolve individual lines snagging on the bags.',
    photo:plate('pilot-chute','A small parachute with a hole in the crown. Air escapes through the open slots between its rings of cloth while the lines pull out a main parachute.',
      {label:'North American Rockwell / NASA · P-133',url:news.url+'#page=141'}),sources:[news,landing,canopies],related:['drogue','main-chute','reefing']
  },
  reefing:{
    title:'Opening in three steps',category:'Parachutes',
    plain:[
      'An opening parachute has a drawstring around its lower edge, called the skirt. Holding that edge partly shut keeps the first tug manageable while the capsule is still falling fast.',
      'Watch one orange and white canopy. First it hangs long and slim. After six seconds under tension it widens. Four seconds later the final restraint goes and the dome fills.'
    ],
    technical:[
      tex`At a given air density $\rho$, drag scales with the product of effective area $C_D A$ and speed squared. The nominal values for one main grow from about 280 to 1,080 to 4,240 ft².`,
      tex`$$\frac{D_2}{D_1}=\frac{(C_D A)_2}{(C_D A)_1}\left(\frac{V_2}{V_1}\right)^2$$`,
      'If drag area quadruples while speed halves, the force stays about the same. Allowing time to decelerate between openings keeps a very large canopy from imposing its full load all at once.'
    ],
    model:'The line-tightening delays, short fill ramps and small differences between the three openings use engineering estimates. The game keeps physical timing separate from the camera’s slow motion.',
    photo:plate('reefing','The top sketches show the two partly open shapes of a main parachute. The lower sketch shows the skirt at full width after both restraints release.',
      ntrs('NASA · TN D-7437, figure A-13','19740003586',30)),
    sources:[news,canopies,testing],related:['drogue','pilot-chute','main-chute','riser']
  },
  'main-chute':{
    title:'Three orange and white mains',category:'Parachutes',
    plain:[
      'Each striped main has a nominal diameter of 83½ feet. Rings of fabric form the dome, with openings that let some air spill through. The three parachutes spread out above the capsule and share its weight.',
      'Apollo 11 landed under all three. The value of the spare capacity became unmistakable on Apollo 15, when one canopy collapsed close to the ocean and the crew still landed safely.'
    ],
    technical:[
      tex`A nominal diameter of 25.45 m gives a flat reference area of about 509 m² per canopy. The effective drag area in the Apollo load study was about 394 m² each. The neighbours interfere with each other’s flow, so the cluster factor used here is 0.926.`,
      tex`$$ (C_D A)_\mathrm{cluster}=3(394)(0.926)\simeq1{,}095\ \mathrm{m^2}$$`,
      tex`With the same mass and air density, losing a third of the drag area would raise the equilibrium sink speed by about $\sqrt{3/2}-1$, or 22%. The actual change depends on how the remaining canopies move.`
    ],
    model:'The Apollo 11 simulation opens all three canopies. The two-canopy calculation illustrates reserve capacity.',
    photo:image('s71-41999','Apollo 15 in 1971. The left main has collapsed while two remain inflated. The little white pilots are still visible above them.'),
    sources:[testing,news,ntrs('Northrop NVR-6431, main parachute, figure 13','19740011560',79)],related:['terminal-speed','reefing','riser']
  },
  riser:{
    title:'The load path to Columbia',category:'Parachutes',
    plain:[
      'Follow the fine suspension lines down from the edge of a main. They converge on a much shorter, heavier connection called a riser. The risers carry the pull of the canopies to the command module.',
      'After contact, the wind can keep pulling on the fabric. Releasing the risers frees Columbia from that pull. On Apollo 11 the wind helped roll the capsule upside down before release.'
    ],
    technical:[
      tex`For three equally loaded risers inclined by angle $\theta$ from vertical in steady descent, the vertical components of the tensions $T$ support roughly the capsule weight $mg$.`,
      tex`$$3T\cos\theta\simeq mg$$`,
      tex`With 4,932 kg and a representative $17^\circ$ spread, each riser carries roughly 17 kN. That illustration neglects body drag and fabric weight. Loads change rapidly at line stretch, in gusts and on contact.`
    ],
    model:'Once the capsule touches the water, the game gives each canopy its own motion and a connection that can pull but goes slack under compression. It treats the bundle as one line.',
    photo:image('s70-35644','Apollo 13 at splashdown. The three mains lose their shape as the load on the lines disappears.'),
    sources:[news,splash,ntrs('Northrop NVR-6431, main parachute geometry','19740011560',79)],related:['main-chute','terminal-speed','uprighting']
  },
  'terminal-speed':{
    title:'The last few metres per second',category:'Parachutes',
    plain:[
      'Once all three parachutes are full, the fall settles toward a steady speed. If Columbia falls faster, the air pushes harder. If it falls more slowly, gravity wins for a moment.',
      'In the warm air above the Pacific the model reaches about 8.7 metres per second downward. That is close to 19 miles an hour. The wind is also carrying Columbia sideways.'
    ],
    technical:[
      tex`At steady vertical speed $v_t$, drag balances the weight of mass $m$. With air density $\rho$ and total effective drag area $C_D A$ including body drag,`,
      tex`$$v_t=\sqrt{\frac{2mg}{\rho(C_D A)}}$$`,
      tex`Using $m=4{,}932$ kg, $\rho=1.161$ kg/m³ and $C_D A=1{,}105$ m² gives 8.68 m/s. A ten percent decrease in air density alone would raise that speed by about 5.4%.`
    ],
    model:'The simulator integrates changing density, mass, drag and wind throughout the descent. Terminal speed gives an independent check on the final metres.',
    photo:drop,sources:[weights,canopies,testing],related:['main-chute','riser','pacific','spray']
  },
  beacon:{
    title:'Finding one capsule in the ocean',category:'Recovery',
    plain:[
      'From a helicopter a dark capsule can disappear among the waves. Two thin VHF antennae sprang out of the forward compartment during the descent. One let the crew speak to rescuers. The other sent a repeated signal that a direction finder could follow.',
      'A separate flashing light helped a search crew pick out the spacecraft visually. The radio beacon and the light were separate pieces of equipment.'
    ],
    technical:[
      tex`The recovery transmitter sent a 1,000 Hz tone on its carrier for 2 seconds, then went quiet for 3 seconds. Its fraction of transmitting time, or duty cycle, was`,
      tex`$$d=\frac{t_\mathrm{on}}{t_\mathrm{on}+t_\mathrm{off}}=\frac25=0.40$$`,
      'That gives twelve bursts per minute. An aircraft can take successive bearings as it moves and close on the source. This line-of-sight VHF link served a different purpose from the long-range S-band downlink used on the trip home.'
    ],
    model:'The game shows the recovery hardware. The crew and aircraft radio geometry, ocean reflections and direction-finding errors are outside the simulation.',
    photo:plate('beacon','The aerial marked “deployed” stands up beside the tunnel. The enlarged view shows the hardware that held it flat until release.',
      {label:'North American Rockwell / NASA · P-228',url:news.url+'#page=224'}),sources:[news,{label:'Apollo CSM News Reference, VHF recovery beacon, p. 186',url:news.url},journal],
    related:['recovery-deck','blackout','dye']
  },
  bag:{
    title:'The three uprighting bags',category:'Recovery',
    plain:[
      'A capsule can float quite happily upside down. If Columbia settled point first, the crew could run two electric compressors. Air flowing into three folded bags near the submerged tip would lift that end.',
      'The bags were deliberately unequal. Two were about 43 inches across and a third was 34 inches. Look for the pale fabric spheres above the orange collar in the recovery photograph.'
    ],
    technical:[
      tex`For a spherical bag of radius $r$, the maximum lift when fully submerged follows from displaced seawater. With density $\rho_w$ in kg/m³ and gravitational acceleration $g$ in m/s²,`,
      tex`$$F_b=\rho_w g\,\frac{4\pi r^3}{3}$$`,
      tex`Take $r=0.546$ m and $\rho_w=1{,}025$ kg/m³. The larger bag can displace about 0.68 m³, giving roughly 6.9 kN of lift. Once the bag emerges, only the part still underwater contributes buoyancy.`
    ],
    model:'The game estimates inflation from electrical supply, flow, submersion pressure and fabric tension. The unequal final fill follows the recovery crew’s report of two full and one partially inflated bag.',
    photo:plate('bag','Before the parachute goes in, an uprighting bag lies folded flat on the forward deck. The straps hold it to the capsule as it fills.',
      ntrs('NASA · TN D-7081, figure 17','19730010171',20)),sources:[afloat,journal,news],related:['uprighting','recovery-deck','pacific']
  },
  uprighting:{
    title:'Why Columbia turned over',category:'Recovery',
    plain:[
      'Apollo crews had names for two ways of floating. In Stable I the pointed end is up. In Stable II the point is in the water and part of the broad heat shield sticks into the air.',
      'Wind filled the mains before the Apollo 11 crew could release them and rolled Columbia into Stable II. The crew inflated the bags. Waves helped rock the capsule over the balance point, and the crew reported an upright capsule within eight minutes.'
    ],
    technical:[
      tex`Buoyancy can turn a capsule when its line of action misses the centre of mass. The turning moment $\tau$ in newton metres depends on force $F$ in newtons and perpendicular lever arm $\ell$ in metres.`,
      tex`$$\tau=F\ell$$`,
      'A 6 kN buoyant force acting 1.5 m to one side gives 9 kN m of turning moment. As the capsule rolls, the lever arm changes and even changes sign. Both resting attitudes resist a small disturbance. Inflation changes that balance.'
    ],
    model:'The simulation uses an Apollo test-model righting curve, a changing waterline and partly submerged bags. The particular waves and the timing of a player’s parachute release can change the outcome.',
    photo:{file:'entry-inverted.jpg',caption:'Apollo 11 in Stable II shortly after splashdown, with a Navy helicopter overhead. A released main floats to the right.',credit:'NASA Kennedy Space Center · KSC-69PC-466',url:'https://apollojournals.org/afj/ap11fj/photos/ground/ksc-69pc-466.jpg'},
    sources:[splash,afloat,journal],related:['bag','riser','wave','pacific']
  },
  'recovery-force':{
    title:'The helicopters and the swimmers',category:'Recovery',
    plain:[
      'Four Navy Sea King helicopters flew from USS Hornet before splashdown. Number 53, called Swim 1, reached Columbia first and hovered beside it while it was upside down. Number 70 carried photographers. Number 64, Swim 2, brought the swimmers who went in. Number 66, Recovery 1, picked up the crew later.',
      'Once Columbia was upright, a swimmer jumped in and fixed a sea anchor, which slowed its drift in the wind. Two more brought the orange flotation collar, wrapped it around the capsule and filled it with gas.'
    ],
    technical:[
      tex`A hovering rotor holds the aircraft up by pushing air down. For mass $m$, air density $\rho$ and rotor disk area $A$, the air passes through the rotor at`,
      tex`$$v=\sqrt{\frac{mg}{2\rho A}}$$`,
      tex`A Sea King of 8,449 kg with an 18.9 m rotor gives about 11 m/s. The flow speeds up below the rotor and spreads out over the sea, where it raises ripples and spray.`
    ],
    model:'The numbers, call signs and times follow the record. The hovering positions, the swimmers’ paths and the rotor wash are estimates. In assisted play the clock runs faster between the jumps. The life rafts, the fourth swimmer, the pickup of the crew and the ship are not shown.',
    photo:{file:'entry-inverted.jpg',caption:'Helicopter 53 hovers over Columbia in Stable II. Its call sign was Swim 1.',credit:'NASA Kennedy Space Center · KSC-69PC-466',url:'https://apollojournals.org/afj/ap11fj/photos/ground/ksc-69pc-466.jpg'},
    sources:[{label:'USS Hornet Museum, Apollo splashdown',url:'https://uss-hornet.org/apollo-splashdown/'},journal,timeline],related:['uprighting','bag','beacon','pacific']
  },
  dye:{
    title:'A streak of yellow-green',category:'Recovery',
    plain:[
      'The crew could release a small container of powdered fluorescein on a tether. It made a yellow-green patch in the water that was far easier to spot from above than the dark walls of the spacecraft.',
      'Soon after Apollo 11 landed, one helicopter reported a trail of dye. Other observers later had trouble seeing any colour. Sun angle, mixing and the observer’s position all affect what stands out against the sea.'
    ],
    technical:[
      tex`The scene approximates a drifting and fading trail. For an effective drift speed $u$ in m/s, time $t$ in seconds and visibility timescale $\tau$ in seconds, length $x$ and relative colour strength $c/c_0$ follow the estimates`,
      tex`$$x\simeq ut,\qquad \frac{c}{c_0}\simeq e^{-t/\tau}$$`,
      tex`With $u=0.42$ m/s, the leading edge could travel about 25 m in one minute. A model timescale of 115 s leaves about 59% of the initial strength after that minute, before local mixing.`
    ],
    model:'These estimates describe how quickly the colour fades on screen. The marker could keep releasing dye for much longer.',
    photo:plate('dye','The marker trailing in the water, above, and the small housing on the forward deck where the crew carried it, below.',
      {label:'North American Rockwell / NASA · drawing P-97',url:news.url+'#page=91'}),
    sources:[news,journal],related:['beacon','pacific','wave']
  },
  pacific:{
    title:'Splashdown in the Pacific',category:'Pacific',
    plain:[
      'Columbia reached the Pacific on 24 July 1969, about twelve nautical miles from USS Hornet. The crew had been away more than eight days. Their spacecraft was now a small boat with an unusually high centre of wind pressure.',
      'The parachutes drifted with the wind. The water slowed the capsule much more quickly than it slowed the canopies overhead. That difference gave the wind a chance to turn the capsule over.'
    ],
    technical:[
      tex`One knot is one nautical mile, or 1,852 m, per hour. For an 18-knot wind from $060^\circ$ true, the downwind speed is 9.26 m/s toward $240^\circ$. Components east $v_E$ and north $v_N$ are`,
      tex`$$v_E=-9.26\sin60^\circ,\qquad v_N=-9.26\cos60^\circ$$`,
      'That gives 8.02 m/s west and 4.63 m/s south. Drifting with that air for a minute carries a canopy about 556 m. The motion after splashdown depends on currents, water drag and how long the fabric stays filled.'
    ],
    model:'The crew reported 18 knots. A recovery aircraft estimated 15–20 knots, and a later NASA summary lists 16. The simulation uses 18 knots from 060° as a representative wind.',
    photo:raft,sources:[splash,journal,recovery,{label:'NASA SP-4029, splashdown and recovery data',url:'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm'}],
    related:['wave','spray','uprighting','riser']
  },
  wave:{
    title:'Swell under the wind waves',category:'Pacific',
    plain:[
      'Look past the short, steep ripples near the capsule. Broader ridges lift the whole scene more slowly. Local wind builds the shorter waves. Swell can arrive from weather systems far beyond the horizon.',
      'A crest can raise one side of the capsule while the other side drops into a trough. That rocking helped Apollo 11’s buoyancy bags get the capsule upright.'
    ],
    technical:[
      tex`For small waves on deep water, the crest spacing $\lambda$ in metres and period $T$ in seconds follow the gravity-wave relation`,
      tex`$$\lambda \simeq \frac{gT^2}{2\pi}$$`,
      tex`The model uses a wind-wave peak near 6.04 s, or a wavelength around 57 m. A 9.43 s swell spans roughly 139 m. The longer crests travel faster. At very short wavelengths, surface tension also affects their speed.`
    ],
    model:'A recovery aircraft reported 4–6 ft seas. The scene uses a directional spectrum with a significant height of 1.54 m. The periods, directions and individual waves are estimates. No recording of the exact surface is available.',
    photo:image('s72-56147','From water level on Apollo 17, even a nearby carrier can be partly hidden by a passing crest.'),
    sources:[journal,splash,{label:'R. H. Stewart, linear theory of ocean surface waves',url:'https://geo.libretexts.org/Bookshelves/Oceanography/Introduction_to_Physical_Oceanography_(Stewart)/16%3A_Ocean_Waves/16.1%3A_Linear_Theory_of_Ocean_Surface_Waves'}],
    related:['pacific','spray','uprighting']
  },
  spray:{
    title:'The first instant of contact',category:'Pacific',
    plain:[
      'The capsule hangs at an angle under the parachutes, so one edge of the shield hits first. As the wetted area spreads, the hull pushes more water out of the way. Some piles up around the capsule and some flies clear.',
      'Fine drops bend downwind quickly. Heavier drops keep more of their original motion. Each splash takes water from the surface and returns it where the drops land.'
    ],
    technical:[
      tex`For capsule mass $m$ and vertical speed relative to the water $v$, the initial energy in that motion is`,
      tex`$$E_z=\tfrac12 mv^2$$`,
      tex`At 4,932 kg and 8.68 m/s, that is about 186 kJ. A wave rising at 1 m/s increases this figure to 231 kJ.`,
      tex`Take a wetted patch of area $dA$ moving into the water at normal speed $u$. It sweeps through water of density $\rho$ at a mass rate $\rho u\,dA$. Removing its relative normal speed gives a reaction opposite to the outward normal $\mathbf n$,`,
      tex`$$d\mathbf F=-\rho u^2\mathbf n\,dA.$$`,
      tex`The motion displaces a volume $\Delta V$ as the submerged length $D$ of each vertical slice changes. Before waves cross the edge of the grid, the rise in water level $\eta$ and water in flight account for this volume.`,
      tex`$$\Delta V = \sum_i \Delta D_i A_i \simeq \sum_i \eta_i A_i+ V_{\rm spray}.$$`,
      tex`Half a second into a reference impact, the capsule occupied about 13.79 m³ underwater. Roughly 0.62 m³ of water was airborne.`
    ],
    model:'The hull meets a moving swell. Its changing submerged shape drives a local wave grid. Spray travels under gravity and air resistance. Fine spray breakup and pressure on the rigid hull are estimates. The small waves on the grid do not push back on the capsule.',
    photo:image('S70-35638','A plume of water around the Apollo 13 command module as the three mains pass overhead in April 1970.'),
    sources:[ntrs('NASA Langley, Apollo water-impact model tests','19670027235'),splash],related:['terminal-speed','wave','riser']
  },
}
