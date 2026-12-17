import type {Library,Reference,Photo} from './types.ts'
import {orbits} from './orbits.ts'

const ref=(label:string,url:string):Reference=>({label,url})
const kit=(name:string,page:number)=>ref('Apollo 11 press kit, '+name,'https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page='+page)
const plan=ref('Apollo 11 flight plan','https://www.nasa.gov/wp-content/uploads/2025/11/a11fltpln-final-reformat.pdf')
const report=ref('Apollo 11 Mission Report','https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf')
const museum=ref('Smithsonian, Apollo 11 launch vehicle and spacecraft','https://airandspace.si.edu/explore/stories/apollo-11-launch-vehicle-and-spacecraft')
const bridge=ref('NASA, the design of the lunar module','https://www.nasa.gov/history/apollos-lunar-module-bridged-technological-leap-to-the-moon/')
const doors=ref('Smithsonian, Apollo 11 crew hatch','https://www.si.edu/object/hatch-crew-apollo-11%3Anasm_A19791810000')
const legs=ref('NASA, lunar module landing gear subsystem','https://ntrs.nasa.gov/citations/19720018253')
const columbia=orbits['delta-v'].photo
const eagle=orbits.rendezvous.photo
const engine=kit('lunar module propulsion',110)
const propulsion=kit('service propulsion',92)
const landing=ref('Lunar Surface Journal, the first lunar landing','https://www.apollojournals.org/alsj/a11/a11.landing.html')
const csmNews='https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page='
const lmNews='https://apollojournals.org/alsj/LM09_Main_Propulsion_ppMP1-22.pdf#page='
function hardware(file:string,label:string,figure:string,page:number,caption:string) {
  const lm=figure.startsWith('R-')
  return {file:'space-'+file,label,caption,credit:(lm?'Grumman':'North American Rockwell')+' / NASA · '+figure,
    url:(lm?lmNews:csmNews)+page}
}
function plate(n:number,caption:string):Photo{
  return {file:'surface-as11-40-'+n+'.jpg',credit:'NASA · AS11-40-'+n,caption,url:'https://www.apollojournals.org/alsj/a11/images11.html#'+n}
}
const category='Spacecraft'
export const spacecraft:Library={
  'command-module':{
    title:'Columbia · command module',category,
    plain:[
      'Look for the cone at the front of the stack. This was the crew’s cabin. It carried the flight computers, instruments, food and three couches. A passage through its nose led to Eagle when the two ships were docked.',
      'Only this part came back to the ocean. The wide, gently curved base took the brunt of the heating. Near the narrow end, a removable cover protected the parachutes.'
    ],
    technical:[
      'The pressure vessel sits inside a second, heat-protected structure. An offset between the centre of mass and the axis of symmetry trims the capsule at a nonzero angle of attack on entry. Rolling it changes the direction of its lift vector.',
      'For a resultant aerodynamic force $\\mathbf F$ acting at $\\mathbf r_p$, the moment about the mass centre $\\mathbf r_G$ is',
      '$$\\boldsymbol{\\tau}_G=(\\mathbf r_p-\\mathbf r_G)\\times\\mathbf F.$$',
      'The same offset makes the orientation of the shell and the distribution of buoyancy important after splashdown. The flotation bags increase displacement at the narrow end if the capsule floats upside down.'
    ],
    photo:columbia,sources:[museum,report,kit('command module',85)],
    related:['cm-console','hatch','command-windows','heat-shield','lift','uprighting']
  },
  'service-module':{
    title:'Service module',category,
    plain:[
      'The cylinder behind Columbia held the large engine, tanks, fuel cells and much of the plumbing that kept the crew alive. The small groups of nozzles around its rim turned the spacecraft.',
      'The crew released the entire cylinder shortly before entry. Removing it exposed the heat shield and left the command module running on batteries.'
    ],
    technical:[
      'Tankage and equipment occupy sectors around a central tunnel. Hydrogen and oxygen feed the fuel cells. The service propulsion system burns a separate fuel and oxidiser pair. The distinction matters when accounting for mass and electrical energy.',
      '$$m(t)=m_0-\\int_0^t\\sum_i\\dot m_{i,\\mathrm{out}}\\,dt-\\sum_j m_{j,\\mathrm{released}}$$',
      'Mass leaves in exhaust and vents, or as discrete hardware at separation. Water produced by the cells and retained aboard is still part of the spacecraft. A propellant gauge alone cannot give gross vehicle mass.'
    ],
    model:'Flight dynamics use phase-specific mass budgets. The simulation does not track the location of every kilogram of water, gas or stowed equipment.',
    photo:hardware('sector.png','Inside the cylinder','P-68',66,
      'Six wedge-shaped sectors surround the central tunnel. The fuel cells sit above the round oxygen and hydrogen tanks on the left.'),
    alternatives:[hardware('subsystems.png','Parts separated','P-66',64,
      'The four long tanks feed the main engine below. The two spheres above them hold the helium that pushes the liquids out.')],
    sources:[museum,ref('CSM News Reference, service module structure',csmNews+64),propulsion,report],
    related:['sps','rcs','fuel-cell','cryogenics','battery','command-module']
  },
  sps:{
    title:'Service propulsion engine',category,
    plain:[
      'This large bell belongs to the engine that put the docked spacecraft into orbit around the Moon. It fired again for the trip home. Turning the entire ship before ignition decided whether the burn would slow it down or speed it up.',
      'Pressurised tanks supplied two liquids that ignite on contact. Moving the engine on its pivots steered the ship while it was firing.'
    ],
    technical:[
      'The SPS used nitrogen tetroxide and Aerozine 50, an equal-mass blend of hydrazine and unsymmetrical dimethylhydrazine. Helium supplied tank pressure. The quoted vacuum rating of 20,500 pounds force is about 91.2 kN.',
      '$$F=\\dot m v_e+(p_e-p_a)A_e,\\qquad I_{sp}=\\frac{F}{\\dot m g_0}$$',
      'The simulator uses $F=91{,}190$ N and $I_{sp}=314.5$ s. At steady thrust that consumes about 29.6 kg/s of fuel and oxidiser combined. Steering the thrust line through the moving mass centre minimises pitch and yaw moments. Roll control still needs the small jets.'
    ],
    model:'The integrated thrust and mass flow are effective values. The pressure regulators, combustion chamber and gimbal servos are not separate dynamic models.',
    photo:hardware('mount.png','Mounting','P-211',206,
      'Two actuators tip the engine in its gimbal ring. Most of the bell projecting below the spacecraft is a nozzle extension.'),
    alternatives:[hardware('sps.jpg','Engine hardware','P-216',211,
      'With the long nozzle extension off, the pitch and yaw actuators are easy to find on either side of the chamber.')],
    sources:[propulsion,ref('CSM News Reference, service engine mounting',csmNews+206),
      ref('NASA, Apollo engine gimbal actuators','https://ntrs.nasa.gov/citations/19750017908'),report],
    related:['burn','sps-controls','capture','trans-earth-injection','delta-v','rcs']
  },
  hatch:{
    title:'Columbia’s side hatch',category,
    plain:[
      'On the launch pad the crew entered through this opening from the white room. After recovery, it was their way out. A different hatch at the nose gave access to the docking tunnel.',
      'The handle operated a set of latches around the rim. The door opened outwards. A pressure difference across such a large door can exert a very large force.'
    ],
    technical:[
      'The unified hatch joined the functions of the pressure and protective closures. A common linkage distributed handle motion to several latches. For a uniform pressure difference the load perpendicular to a flat opening is',
      '$$F=(p_\\mathrm{in}-p_\\mathrm{out})A.$$',
      'Even a 1 kPa difference acting on half a square metre gives 500 N. The example illustrates the scale of the load. The local distribution depends on panel stiffness, seal compression and latch geometry.'
    ],
    sources:[doors,kit('command module',85)],photo:{file:'space-hatch.png',credit:'North American Rockwell / NASA · P-56',
      url:'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=49',
      caption:'The command module’s side hatch swings out on the large hinges at right. The protective cover over the mechanism came off before flight.'},
    related:['white-room','cabin-pressure','command-windows','docking-ring','lunar-hatch']
  },
  'cabin-clothes':{
    title:'What the crew wore',category:'Life on board',
    plain:[
      'The crew launched in pressure suits. When conditions allowed, they removed helmets and gloves, then changed into light coveralls for much of the coast. The communications cap carried earphones and microphones.',
      'The suits protected the crew when the cabin could lose pressure. For a Moon walk the astronauts added their outdoor equipment, including a sun visor, overshoes and a backpack that supplied oxygen and cooling.'
    ],
    technical:[
      'An open helmet or disconnected glove breaks the pressure envelope. In shirtsleeve conditions the cabin atmosphere supplies the required oxygen partial pressure. For a gas mixture with mole fraction $x_i$, Dalton’s law gives',
      '$$p_i=x_i\\,p_{\\rm cabin}.$$',
      'A sealed suit has its own pressure boundary and ventilation. A pressure difference $\\Delta p$ produces forces of order $A\\Delta p$ at the joints and seals. Lower joint torque and freedom of movement are important reasons to work out of the suit when permitted.'
    ],
    model:'Clothing changes follow approximate windows in the flight plan. Exact changes varied by astronaut. A costume change appears between the two states.',
    photo:{file:'space-clothes.png',credit:'North American Rockwell / NASA · P-82',
      url:'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=79',
      caption:'The crew wore sensors next to the skin. Compare the two-piece flight coveralls with the bulky pressure suit at right.'},sources:[plan,report],related:['suit','helmet','suit-loop','intercom','cabin-pressure']
  },
  lander:{
    title:'Eagle · lunar module',category,
    plain:[
      'The lower stage carried the landing engine, legs, tools and experiments. The cabin with the two curved side tanks formed part of the upper stage. Only that upper stage flew back to Columbia.',
      'Eagle flew in vacuum. Its designers could leave the trusses exposed and cover much of the exterior with lightweight insulation. There was no air rushing past to tear it away.'
    ],
    technical:[
      'Lunar orbit rendezvous let the crew leave Columbia in orbit with the supplies and heat shield needed for the return to Earth. The mass carried through descent and ascent was therefore much smaller.',
      '$$m_{\\rm before}=m_{\\rm after}\\exp\\!\\left(\\frac{\\Delta v}{I_{sp}g_0}\\right)$$',
      'For an ideal burn of fixed velocity increment, each extra kilogram at cutoff costs exponentially more mass at ignition. Leaving the landing legs on the surface saves both their mass and the propellant required to accelerate them into orbit.'
    ],
    photo:eagle,sources:[bridge,engine,report],related:['descent-engine','landing-gear','thermal-blanket','lm-console','lunar-hatch','ascent-engine']
  },
  'lunar-hatch':{
    title:'Eagle’s forward hatch',category,
    plain:[
      'The small door between the pilots opened into the cabin. To get out, each astronaut backed through the opening feet first, with the backpack on, onto a narrow platform above the ladder.',
      'The suits had to be sealed, the life support working and the cabin depressurised first. At the end of the walk the crew reversed the climb, shut the hatch and refilled the cabin with oxygen.'
    ],
    technical:[
      'While the cabin was pressurised the difference in pressure held the inward-opening hatch against its frame. The opening moment about a hinge is obtained by integrating the pressure difference times the local lever arm $x$.',
      '$$M=\\int_A x\\,\\Delta p\\,dA$$',
      'A clearance check must include the full swept volume of the door, the suit and backpack and the astronaut’s changing posture relative to the sill. The closed-door width alone does not determine whether the manoeuvre fits.'
    ],
    photo:plate(5863,'The second crew member emerges backwards onto Eagle’s porch.'),
    sources:[plan,ref('Lunar Surface Journal, first steps','https://www.apollojournals.org/alsj/a11/a11.step.html')],
    related:['ladder','plss','eva','cabin-pressure','hatch']
  },
  'landing-gear':{
    title:'Folding landing gear',category,
    plain:[
      'The legs folded to fit inside the launch vehicle. When extended, four broad feet gave Eagle a wide base. The ladder ran down the front leg.',
      'The struts contained metal honeycomb that crushed on impact, using up energy. A spring alone would have given much of that energy back as a bounce.'
    ],
    technical:[
      'The primary strut, deployment truss and secondary links constrain each other. At a given main strut angle the shared pin lies at the intersection of two circles whose radii are fixed link lengths.',
      '$$W=\\int_0^s F_{\\rm crush}(x)\\,dx$$',
      'Crushing through stroke $s$ dissipates work $W$. The legs and soil must accommodate the initial vertical kinetic energy $mv_z^2/2$ plus gravity’s work during stopping. A sloping surface or sideways drift changes the loads and creates moments, so a quarter of the energy per leg is only a symmetric estimate.'
    ],
    photo:plate(5926,'One of Eagle’s pads and its supporting struts after landing.'),
    sources:[legs,report],related:['footpad','lunar-contact','ladder','lunar-landing','regolith']
  },
  'descent-engine':{
    title:'Descent engine',category,
    plain:[
      'The wide bell under Eagle pointed mostly along its direction of travel at the beginning of the landing burn. Exhaust went forwards and the thrust slowed Eagle down. As the spacecraft tipped upright, more thrust supported its weight.',
      'This engine could throttle down. The pilot could adjust the rate of descent while looking for a safe spot to land.',
      'The faint plume at the nozzle is hot gas. Near the ground, that gas kicked loose soil into a thin, fast sheet. Select a grey streak across the ground to inspect the dust.'
    ],
    technical:[
      'The descent propulsion system used pressure-fed hypergolic propellants. The low operating range was roughly 1,050 to 6,300 pounds force, with a separate full-thrust setting. Intermediate thrust settings above that low range were avoided.',
      '$$\\dot m=\\frac{F}{g_0 I_{sp}},\\qquad F_{\\rm hover}=\\frac{mg}{\\cos\\theta\\cos\\phi}$$',
      'Here $\\theta$ is the tilt from the vertical in the flight plane and $\\phi$ is the tilt out of that plane. The hover estimate neglects surface curvature and changes in horizontal speed. Losing propellant lowers the thrust needed to hover.'
    ],
    model:'The simulation uses 43.35 kN at full power. Effective specific impulse is 299.78 s for the short orbit-lowering burn and 300.79 s for the long descent. Both are fitted averages. The plume is a visibility aid. In vacuum it could be very difficult to see. The propellant gauge shows usable propellant only. After landing about 770 lb (349 kg) remained in all, so the gauge reads lower.',
    photo:plate(5921,'The landing engine bell and the disturbed surface beneath Eagle.'),
    sources:[engine,landing,report],related:['ejecta','lunar-landing','lm-programs','lm-radar','plume','ascent-engine']
  },
  'ascent-engine':{
    title:'Ascent engine',category,
    plain:[
      'The lower half of Eagle became a launch platform. A different engine in the upper half lifted two astronauts, their samples and film back towards Columbia.',
      'The engine fired at essentially one thrust setting and its bell did not swivel. The small jets at the corners turned the cabin to steer the climb.',
      'The plume first struck the platform below. At liftoff the crew saw pieces of debris from separation flying outward. They reported seeing no lunar dust during that brief view.'
    ],
    technical:[
      'The ascent engine developed about 3,500 pounds force in vacuum. Propellants ignited on contact. Grumman mounted the engine at a fixed angle of 1.5° from the lunar module’s +X axis towards +Z. Attitude control jets could counter a torque from thrust misalignment as well as turn the stage.',
      '$$a_{\\rm vertical}=\\frac{F\\cos\\theta}{m}-\\frac{\\mu_{\\rm M}}{r^2}+\\frac{v_t^2}{r}$$',
      'This is the radial acceleration in a Moon-centred polar frame. The angle $\\theta$ measures the tilt of the thrust vector from local vertical. Early in the climb $v_t$ is small. Later the horizontal component of thrust builds orbital velocity, and the last term becomes important.'
    ],
    model:'The ascent model combines the main engine and small-jet expenditure in a fitted budget. Its effective thrust is 15.67 kN. The split between individual valves is not measured in flight.',
    photo:hardware('ascent.png','Ascent engine','R-85',20,
      'The valve assembly feeds two propellants into the injector above the chamber. The narrow throat leads into the flared nozzle.'),
    alternatives:[hardware('sections.png','Both stages','R-75',4,
      'The ascent engine sits between two large tanks in the upper stage. The descent engine, four propellant tanks and landing legs stayed on the Moon.')],
    sources:[engine,ref('Grumman, engine installation, MP-18',lmNews+18),report,
      ref('NASA SP-214, crew observations at liftoff, p. 36','https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=34')],
    related:['rcs','lunar-orbit','rendezvous','docking','lander','ejecta']
  },
  'lunar-landing':{
    title:'Braking for landing',category:'Guidance and control',
    plain:[
      'Eagle began the landing burn racing nearly sideways. Pointing the engine bell forwards let it throw exhaust in the direction of travel, taking speed away. At first, very little of the burn was for going down.',
      'As the horizontal speed fell, the crew needed more upward thrust to keep the fall under control. The cabin tipped up so the commander could see the landing site and steer around obstacles.',
      'Apollo 11 did exactly that. Armstrong took manual control, flew past a boulder field near West Crater and landed about 1,100 feet (340 m) farther along than planned. Little propellant was left: about 770 lb.',
      'That 770 lb is everything left in the tanks and pipes after the engine stopped. The engine could not burn all of it, because it would stop as soon as one of its oxidizer tanks ran dry. Oxidizer is the liquid that lets the fuel burn. The calculation after the flight gave about 50 seconds of burning left. The game’s gauge is marked “usable” and counts only an estimate of what could be burned, so it reads well below 770 lb at touchdown.'
    ],
    technical:[
      'Let $v_r$ be radial speed, positive outwards, $v_t$ the transverse speed and $a_T=F/m$. In the flight plane, with thrust tilted by $\\theta$ from vertical towards retrograde,',
      '$$\\dot v_r=\\frac{v_t^2}{r}-\\frac{\\mu}{r^2}+a_T\\cos\\theta$$',
      '$$\\dot v_t=-\\frac{v_r v_t}{r}-a_T\\sin\\theta.$$',
      'At the circular speed the first two terms of the radial equation cancel. Braking reduces the first term. As the spacecraft slows it needs upward thrust to prevent the descent from steepening. The final vertical speed target is a command. Actual speed follows it with a response delay.'
    ],
    model:'The scripted portion uses a fitted pitch and power schedule. Near touchdown, guidance responds to measured motion, altitude and player input. The code is a reconstruction of the trajectory.',
    photo:plate(5847,'The surface as seen from Eagle’s window after touchdown.'),sources:[landing,report],
    related:['doi','lm-programs','lm-tape','descent-engine','lpd','lunar-contact']
  },
  'emergency-detection':{
    title:'Emergency detection system',category:'Flight instruments',
    plain:[
      'The astronauts needed to know almost immediately if the giant rocket underneath them was in trouble. Sensors on the launch vehicle sent warning signals to the spacecraft.',
      'During the earliest part of the climb there might be too little time for a human to respond. Some conditions could initiate an automatic escape. Later in flight the crew had more time to judge the warnings.'
    ],
    technical:[
      'A redundant measurement can be expressed as a vote between three binary indications. If each channel has independent false-alarm probability $p$, the probability that at least two give a false alarm is',
      '$$P=3p^2(1-p)+p^3.$$',
      'This illustrates why redundant indications were useful. A common cause that affects multiple channels violates the independence assumption. This probability is an illustration, not a measured Apollo reliability figure.'
    ],
    model:'The game models selected launch events and alert indications. It does not reproduce the complete abort logic or wiring.',
    photo:{file:'space-alerts.png',credit:'NASA Marshall · AS-506 summary, figure 16',
      url:'https://ntrs.nasa.gov/api/citations/19700011707/downloads/19700011707.pdf#page=32',
      caption:'Read upwards from the first stage at the bottom to the spacecraft displays at the top. The central voting circuit combined reports from several sensors.'},sources:[ref('Saturn V flight manual, emergency detection system','https://www.ibiblio.org/apollo/Documents/Saturn_V_Flight_Manual_SA_504.pdf#page=162'),plan],
    related:['escape-tower','launch-controls','annunciator','instrument-unit']
  }
}
