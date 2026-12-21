import type {Library,Photo,Reference} from './types.ts'

const t=String.raw
const source=(label:string,url:string):Reference=>({label,url})
const history='https://www.nasa.gov/wp-content/uploads/static/history/'
const report=(where:string,page:number)=>source('Apollo 11 Mission Report, '+where,
  'https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page='+page)
const journal=(part:string,id:string)=>source('Apollo 11 Flight Journal, '+part,
  'https://www.apollojournals.org/afj/ap11fj/'+id+'.html')
const summary=source('NASA SP-4029, Apollo 11 mission summary',history+'SP-4029/Apollo_11a_Summary.htm')
const sequence=source('NASA SP-4029, Apollo 11 event times',history+'SP-4029/Apollo_11i_Timeline.htm')
const r2=source('NASA Goddard, Apollo lunar gravity models and Doppler solutions','https://ntrs.nasa.gov/api/citations/19700028128/downloads/19700028128.pdf#page=17')
const descentPad=journal('Descent orbit and the landing data card','17day5-undock-doi')
const lunarEvents=source('NASA SP-4029, Apollo 11 in lunar orbit',history+'SP-4029/Apollo_11g_Lunar_Orbit_Phase.htm')
const ascent=source('AS-506 Flight Evaluation Report, tables 4-4 and 4-5','https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf')
const flight=report('table 7-II, trajectory data',117)
const burns=report('tables 7-V and 7-VI, manoeuvres',119)
const horizons=source('JPL Horizons, observer geometry and coordinates','https://ssd.jpl.nasa.gov/horizons/manual.html')
const gravity=source('JPL, astrodynamic parameters','https://ssd.jpl.nasa.gov/astro_par.html')
const mechanics=source('NASA, Orbits and Kepler’s Laws','https://science.nasa.gov/solar-system/orbits-and-keplers-laws/')
const navigation=source('NASA, Basics of Space Flight, orbital mechanics','https://science.nasa.gov/learn/basics-of-space-flight/chapter3-2/')
const rocket=source('NASA Glenn, the ideal rocket equation','https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/ideal-rocket-equation/')
const sunlight=source('NASA Goddard, solar irradiance','https://earth.gsfc.nasa.gov/climate/projects/solar-irradiance/science')
const extinction=source('NASA, visible-wavelength Rayleigh optical thickness','https://ntrs.nasa.gov/api/citations/20020069116/downloads/20020069116.pdf#page=43')
const sun=source('NASA, Sun facts','https://science.nasa.gov/sun/facts/')
const earth=source('NASA, Earth facts','https://science.nasa.gov/earth/facts/')
const moon=source('NASA, Moon facts','https://science.nasa.gov/moon/facts/')
const craters=source('NASA, lunar craters','https://science.nasa.gov/moon/lunar-craters/')
const docking=source('NASA, Apollo experience report on the docking system','https://ntrs.nasa.gov/citations/19720018207')
const mechanisms=source('NASA, Apollo docking mechanisms and capture latches','https://ntrs.nasa.gov/citations/20110010964')
const tli=journal('Earth orbit and translunar injection','02earth-orbit-tli')
const extract=journal('transposition, docking and extraction','03tde')
const optics=journal('navigation and housekeeping','04nav-housekeep')
const sensors=journal('midcourse navigation and alignment','05day2-mcc')
const release=journal('ascent stage jettison','20day6-reboard-lmjett')
const plate=(id:string,caption:string):Photo=>({
  file:'orbits-AS11-'+id+'.jpg',caption,
  credit:'NASA · AS11-'+id+(id.startsWith('44-')?' · Scan by NASA Johnson':id.startsWith('40-')?'':' · NASA Johnson and Kipp Teague'),
  url:'https://www.apollojournals.org/alsj/a11/images11.html#'+id.slice(-4)
})
const cloudBank=plate('36-5298','Seen from parking orbit, the cloud tops cast shadows and the atmosphere forms a thin blue edge.')
const gulf=plate('36-5301','The Gulf of California and a band of cloud from low Earth orbit.')
const adapter=plate('36-5310','Eagle sits inside the open adapter as Columbia turns back towards the third stage.')
const hull=plate('36-5315','A close view of Eagle’s skin and one of its thruster nozzles as Columbia approaches.')
const globe=plate('36-5333','On the outward journey Earth has shrunk to a blue disk in the camera’s field of view.')
const target=plate('36-5363','The black and white docking target mounted on Eagle, photographed from Columbia.')
const probe=plate('36-5382','The probe and conical drogue stowed inside Columbia after the crew cleared the connecting tunnel.')
const cruise=plate('36-5403','Eagle’s outer panels frame the distant Earth on the coast to the Moon.')
const mare=plate('37-5437','Approaching the Sea of Tranquility on the fourth revolution. A cluster of thrusters sits at lower left.')
const dusk=plate('37-5438','Grazing sunlight reveals shallow ridges near Lamont on the Moon’s day and night boundary.')
const columbia=plate('37-5443','Columbia over the Sea of Fertility shortly after the two spacecraft undocked.')
const farSide=plate('40-5844','Craters Green and Hartmann on the Moon’s far side, photographed before landing.')
const earthrise=plate('44-6554','Earth climbing over the lunar horizon during Apollo 11’s sixth revolution.')
const rendezvous=plate('44-6642','Eagle adjusts its roll near Columbia. The ascent stage, Earth and the Moon share the frame.')
const rim=plate('44-6646','Earth above the lunar limb. The small bright crater in the foreground is Al-Khwarizmi K.')

type Labelled=Photo & {label:string}
const labelled=(photo:Photo,label:string):Labelled=>({...photo,label})
const drawing=(file:string,label:string,caption:string,credit:string,url:string):Labelled=>
  ({file:'orbits-'+file,label,caption,credit,url})
const kit=(key:string,page:number,label:string,caption:string)=>
  drawing(key+'.png',label,caption,'NASA · Apollo 11 press kit, p. '+(page-4),
    'https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page='+page)
const csm=(key:string,page:number,figure:number,label:string,caption:string)=>
  drawing(key,label,caption,'North American Rockwell / NASA · P-'+figure,
    'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page='+page)
const graph=(key:string,page:number,figure:string,label:string,caption:string)=>
  drawing(key+'.png',label,caption,'NASA Marshall · AS-506 · '+figure,ascent.url+'#page='+page)
const geometry=(key:string,ref:Reference,label:string,caption:string)=>
  drawing(key+'.svg',label,caption,'Simulator reconstruction · '+ref.label,ref.url)
const plan='https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf#page='
const two=(photo:Labelled,alternative:Labelled)=>({photo,alternatives:[alternative]})
const track:Labelled={file:'launch-park-insertion.png',label:'Ground track',
  credit:'NASA Marshall · AS-506 · figure 4-5',url:ascent.url+'#page=62',
  caption:'Apollo 11’s two passes shift west as Earth turns. Follow the second curve from the restart over the Pacific towards North America.'}
const apsides=geometry('extrema',lunarEvents,'First orbit',
  'An ideal ellipse through the reported high and low points. The orange curve is the orbit. The cyan arrows show the speed at each end.')

export const orbits:Library={
  earth:{
    title:'Earth from the window',category:'Sky',
    plain:[
      'In parking orbit you are so close that the planet fills almost half the sky. Look for a coastline or a gap in the clouds. A complete blue globe first fits comfortably in a camera view much farther out.',
      'At the start of the push towards the Moon, Apollo 11 was over the Pacific. A view full of dark ocean can be exactly where the ground track says it should be.'
    ],
    technical:[
      t`For a spherical Earth of radius $R$ and observer height $h$, the tangent ray touches the limb at a right angle to the radius. The disk’s angular diameter is`,
      t`$$D=2\arcsin\!\left(\frac{R}{R+h}\right)$$`,
      t`With $R=6{,}371$ km and $h=190$ km, $D=152.4^\circ$. At a centre distance of $384{,}400$ km it falls to $1.90^\circ$. Even a very wide window cannot frame all of Earth in parking orbit.`
    ],
    model:'Near Earth the globe uses modern satellite imagery. On the way to the Moon, the same map of six Apollo 11 photographs turns with Earth from the window to lunar arrival. Modern maps fill gaps between photographs. The globe shrinks as the spacecraft recedes. Press B to study the original view of Africa.',
    photo:globe,sources:[earth,flight,source('NASA Blue Marble, surface imagery','https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/')],
    related:['blue-marble','earth-orbit','clouds','ground-track','earthrise']
  },
  'blue-marble':{
    title:'Blue Marble, black sky',category:'Sky',
    plain:[
      'Find Africa in both photographs. In Apollo 11’s view, follow the Red Sea down to the Indian Ocean. The ocean fades into night on the right. Three years later Apollo 17 looked back from much farther south. Madagascar stands out beside Africa and sunlight reaches all the way to Antarctica.',
      'Where are the stars? The astronauts exposed the film for bright, sunlit clouds. In that short exposure the stars left too little light on the film to show up against the black sky.',
      'Close the guide and press B, or choose Earth photographs from the pause menu. Switch between Apollo 11 and Apollo 17. Try NASA scan to see the whole frame, then drag the 3D globe to follow the coast beyond the edge of the photograph.'
    ],
    technical:[
      t`Matching the coastlines in the Apollo 11 scan puts the centre of the disk near $6.71^\circ$ N, $43.33^\circ$ E. North leans about $22^\circ$ left. Columbia passed over that longitude about 23 hours and 3 minutes after launch, near 12:35 UTC on 17 July 1969. The exposure time is an estimate.`,
      t`Apollo 17 took the Blue Marble photograph at about 10:39 UTC on 7 December 1972, just over five hours into its flight. The centre of this view is near $27.7^\circ$ S, $37.5^\circ$ E.`,
      t`Let $d$ be the distance from the camera to Earth’s centre and $R$ the equatorial radius, about 6,378 km. The line of sight to the horizon is tangent to Earth. In the spherical approximation the disk’s angular radius $\beta$ satisfies`,
      t`$$\sin\beta=\frac{R}{d}$$`,
      t`The camera distances from Earth’s centre are about 188,426 km for Apollo 11 and 35,778 km for Apollo 17. The corresponding angular diameters $2\beta$ are $3.88^\circ$ and $20.54^\circ$. Apollo 17 saw Earth more than five times as wide.`,
      t`Why does the Blue Marble look almost full? At Earth’s centre the angle $\alpha$ between the Sun and the camera was about $18^\circ$ for Apollo 17, compared with $51^\circ$ for Apollo 11. From the point directly below the camera, the horizon lies $90^\circ-\beta$ around the surface. In the direction away from the Sun, night begins at $90^\circ-\alpha$.`,
      t`The visible strip of night along that arc spans $\max(0,\alpha-\beta)$. It covers about $8^\circ$ of Earth’s surface for Apollo 17 and $49^\circ$ for Apollo 11. Seen nearly edge-on, the narrow strip in the 1972 view all but disappears.`
    ],
    model:'The photo viewer casts rays onto the WGS 84 ellipsoid. Near the original viewpoint the photograph supplies the coastlines and weather. When you turn the Apollo 11 globe, the flight map fills in the far side. The Apollo 17 view uses modern satellite maps beyond the photograph. Bright clouds are given an estimated height of 7 km.',
    ...two({
      label:'Apollo 11',file:'../world/as11-36-5355.jpg',credit:'NASA Johnson Space Center · AS11-36-5355',
      caption:'17 July 1969. Africa and Arabia from Columbia. The dark edge on the right is the evening side of Earth.',
      url:'https://images.nasa.gov/details/as11-36-5355'
    },{
      label:'Apollo 17',file:'../world/as17-148-22727.jpg',credit:'NASA Johnson Space Center · AS17-148-22727',
      caption:'7 December 1972. The Blue Marble. Follow the clouds south from Madagascar to the white cap of Antarctica.',
      url:'https://images.nasa.gov/details/as17-148-22727'
    }),
    sources:[
      source('Apollo 11 Flight Journal, four photographs of Africa','https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0231840'),
      source('Apollo 17 Flight Journal, the Blue Marble sequence','https://www.apollojournals.org/afj/ap17fj/03_day01_tde.html#0050838'),
      source('Sergi Gonzalez, The Weather of the Blue Marble','https://repositorio.aemet.es/bitstream/20.500.11765/12609/1/Weather_Blue%20Marble.pdf#page=4'),
      source('NASA Earth Observatory, Where are the stars?','https://science.nasa.gov/blogs/earth-matters/2011/09/28/where-are-the-stars/'),
      earth,horizons
    ],
    related:['earth','terminator','clouds','stars','chart']
  },
  'command-windows':{
    title:'Five windows, two views at liftoff',category:'Navigation',
    plain:[
      'Look up from the panel through the left rendezvous window. A round opening in the protective cover lets the commander see the sky at launch. The centre seat gets a view through the hatch. Wait for the escape tower to take the cover away, then turn to the left side window.',
      'The two forward windows help the crew line up with Eagle. On the way home, the horizon and painted lines give the crew an independent check of their angle to Earth. Move your head sideways and the horizon seems to slide past those marks.'
    ],
    technical:[
      t`Count from left to right. Ports 1 and 5 are side windows, 2 and 4 face forward and 3 is in the hatch. Each has two tempered aluminosilicate pressure panes. Each pane is $0.25$ inch thick at the sides, $0.20$ inch forward and $0.23$ inch in the hatch. The gap was filled with dry nitrogen at $7.0$ psi absolute. A separate $0.70$ inch fused silica pane takes the heat outside.`,
      t`The commander’s yellow marks run from $-5^\circ$ to $35^\circ$ in $5^\circ$ steps. The sight uses an eye position $d=15$ inches aft of the scale. For an angle $\theta$ from the spacecraft axis, the vertical offset on a plane normal to it is $h=d\tan\theta$. At $31.7^\circ$ the offset is about $235$ mm. An eye shift of $10$ mm changes the reading near this line by about $1.1^\circ$.`,
      t`The right forward frame carries $5^\circ$ and $35^\circ$ marks. The hatch frame has roll references for $0^\circ$, $55^\circ$ and $90^\circ$ to either side. The pitch references assume a fixed head position. The two end seats have different lines of sight.`
    ],
    model:'Each pane is a separate solid. The exterior view shares the vehicle’s attitude, sky and cloud field. Recess shapes, frame hardware, coating reflections and beam shadows are approximate. The simulator omits refraction, dirt and changes in optical quality after heating.',
    photo:{
      file:'orbits-windows.jpg',credit:'Apollo Spacecraft News Reference · P-59',
      caption:'The left side window and the commander’s forward sight, with the edge of the main panel below.',
      url:'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=51'
    },
    sources:[
      source('NASA TN D-7439, structural windows, figures 1 to 4','https://ntrs.nasa.gov/api/citations/19730023038/downloads/19730023038.pdf#page=8'),
      source('Apollo Operations Handbook, window markings, figure 2.12-22','https://www.ibiblio.org/apollo/ApolloProjectOnline/Documents/SMA2A-03-BLOCK%20II%20Volume%201%2019691015/aoh-v1-2-12-crew.pdf#page=47'),
      source('Apollo Spacecraft News Reference, boost protective cover','https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=186'),
      source('Apollo 11 Flight Journal, tower jettison','https://www.apollojournals.org/afj/ap11fj/01launch.html#0000336')
    ],
    related:['escape-tower','weather','docking','earth','bank']
  },
  clouds:{
    title:'How close are the clouds?',category:'Sky',
    plain:[
      'Look down at a cloud and then at its shadow on the ocean. They separate as the viewing angle changes. The cloud is higher, so it crosses your line of sight sooner.',
      'At 190 km altitude even the higher deck is nearly 180 km below you. The fast sweep past the window comes mainly from the speed of the spacecraft.'
    ],
    technical:[
      t`For a cloud feature at height $H$ above a locally level surface, and spacecraft height $h$, the overhead angular rate of a feature passing directly below is approximately $\omega=v_\mathrm{rel}/(h-H)$. Here $v_\mathrm{rel}$ is horizontal speed relative to that feature.`,
      t`At $7.175\ \mathrm{km/s}$ the ground moves at about $2.16^\circ/\mathrm{s}$. A feature at $H=10.5$ km moves at $2.29^\circ/\mathrm{s}$ before wind, about 6% faster. Away from the centre of the view the curvature of Earth matters.`,
      t`For a ray from the surface towards the Sun, $c$ is the cosine of the zenith angle and $R$ is Earth’s radius. Its distance $s$ to the cloud shell follows from the cosine rule.`,
      t`$$s=\sqrt{R^2c^2+2RH+H^2}-Rc$$`,
      t`Apply that expression at the top and bottom of a bank. The difference gives the distance travelled in cloud. In the simulation’s 1.4 km lower layer, a nearly vertical ray crosses 1.4 km of cloud, while a ray at $60^\circ$ from vertical crosses about 2.8 km. The longer path can scatter more light.`
    ],
    model:'The orbital view takes the amount of cloud from a modern global map and the cloud shapes from four modern satellite pictures. Each stretch of sky shows a piece of one picture, turned and shifted so that no pattern stands out. The lower bank spans 1.7–3.1 km and the upper bank 9.45–11.55 km. Their assumed equatorial winds are 5 m/s west and 22 m/s east. The clouds are not those of July 1969, and the layer depths are illustrative. Over the recovery area the amount of cloud is set to the reported six tenths. Launch uses a separate local weather field.',
    photo:cloudBank,sources:[source('NOAA, cloud families and heights','https://www.noaa.gov/jetstream/clouds/four-core-types-of-clouds'),source('NOAA, trade winds','https://oceanservice.noaa.gov/facts/tradewinds.html'),source('NOAA, upper winds','https://www.noaa.gov/jetstream/global/jet-stream')],
    related:['weather','earth','atmosphere','ground-track']
  },
  weather:{
    title:'Flying through the cloud layers',category:'Sky',
    plain:[
      'From the pad you can see clear patches below a high, thin veil. On 16 July the weather station reported 16 km visibility. Small cumulus clouds covered a tenth of the sky from a base near 730 m. Patches of altocumulus covered two tenths from 4.6 km. Cirrostratus covered nine tenths high above both. Look up through several layers and they overlap.',
      'Light bounces between droplets. Near a cloud edge the Sun may still shine through. Farther inside, the view can turn white even as the direct beam fades. Watch the shadows move across the thicker parts.',
      'Thunderstorms near the original recovery area prompted a longer flight through the atmosphere. At the new Pacific site, cloud covered about six tenths of the sky above 1,500 ft. Columbia returned through a dry sky with 12 miles of visibility and 17 knots of wind.'
    ],
    technical:[
      t`The launch wind changes direction with height. At the station it came from the south at $1\ \mathrm{m/s}$. At $11.4$ km near maximum dynamic pressure it came from $297^\circ$ at $9.6\ \mathrm{m/s}$. Relative to the $72.058^\circ$ launch azimuth that gives a $6.8\ \mathrm{m/s}$ tailwind and a similar push to the right. At $20$ km the wind blows against the flight path.`,
      t`Consider a small volume of liquid cloud. Let $L$ be the mass of water per cubic metre of air, $\rho_w$ the density of liquid water and $r_e$ the effective droplet radius. For droplets large compared with the wavelength, the extinction cross section is about twice the geometric area. Sum the extinction coefficient $\sigma$ along the ray to get optical depth $\tau$ and direct transmission $T$.`,
      t`$$\sigma \simeq \frac{3L}{2\rho_w r_e},\qquad \tau=\int\sigma\,ds,\qquad T=e^{-\tau}$$`,
      t`With $L=0.208\ \mathrm{g/m^3}$, $r_e=12\ \mu\mathrm{m}$ and $\rho_w=1{,}000\ \mathrm{kg/m^3}$, $\sigma=0.026\ \mathrm{m^{-1}}$. A uniform $100$ m path passes just $7.4\%$ of the direct light. The rest can scatter into other directions.`
    ],
    model:'The local 3D cloud fields move with the wind. The renderer precomputes optical depth towards the Sun and estimates multiple scattering. Layer thickness, droplet size, water content, exact cloud shapes and the 8.84 km cirrostratus base are estimates. The ice layer uses an equivalent liquid radius. Near the splash point the clouds keep the places they had from orbit and gain depth as Columbia descends. They drift west at 5 m/s, slower than the reported surface wind.',
    photo:{
      file:'orbits-weather.jpg',credit:'ESSA · ESSA-8 and ATS-1 · October 1969',
      caption:'Satellite views of the Pacific show the storm system and the change of recovery area. The inset gives the wider view.',
      url:'https://www.apollojournals.org/afj/ap11fj/photos/ground/qc851U461969oct-28.jpg'
    },
    sources:[
      source('AS-506 Flight Evaluation Report, appendix A','https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=255'),
      journal('Weathering the Recovery of Apollo 11','recovery-weather'),
      source('NASA MODIS, cloud water path and optical thickness','https://atmosphere-imager.gsfc.nasa.gov/sites/default/files/ModAtmo/C005_CloudOpticalProperties_ver311.pdf#page=9')
    ],
    related:['launch-weather','clouds','atmosphere','skip','pacific']
  },
  atmosphere:{
    title:'The blue edge',category:'Sky',
    plain:[
      'Look along the edge of Earth. A ray that skims the planet spends much longer in air than one travelling straight up. That makes a thin atmosphere easy to see from orbit.',
      'Air molecules scatter the blue end of visible light more strongly. When the Sun is low, the direct beam has lost much of its blue light and the colours shift towards orange.',
      'Watch the sky during ascent. Even after the ground drops below the horizontal, you can see blue above it. You are still looking through the upper atmosphere.'
    ],
    technical:[
      t`For particles much smaller than a wavelength $\lambda$, Rayleigh scattering varies nearly as $\lambda^{-4}$. Compare blue light at 450 nm and red at 650 nm.`,
      t`$$\frac{\sigma_{450}}{\sigma_{650}}\simeq\left(\frac{650}{450}\right)^4=4.35$$`,
      t`Here $\sigma$ is the scattering cross section. If the integrated optical depth along a ray is $\tau$, the unscattered fraction is $T=e^{-\tau}$. At $\tau=1$ about 37% reaches you directly. Scattered light can still enter the view from other directions.`
    ],
    model:'The beam reaching the spacecraft passes through the simulated density profile at 450, 550 and 650 nm. A horizontal ray at sea level crosses about 35 vertical air columns. For views inside the atmosphere, the game integrates the air remaining above the camera in 25 directions. It interpolates between them and uses a fit from orbit. Aerosols and scattered light are estimates.',
    photo:cloudBank,sources:[extinction,source('NASA Goddard, Rayleigh scattering','https://psg.gsfc.nasa.gov/helpatm.php'),source('NASA, why the sky is blue','https://spaceplace.nasa.gov/blue-sky/en/')],
    related:['clouds','sunrise','sun']
  },
  terminator:{
    title:'The moving edge of daylight',category:'Sky',
    plain:[
      'The terminator is where the Sun sits on the local horizon. On the Moon, a low ridge here can throw a shadow long enough to reveal terrain that almost disappears at noon.',
      'Earth’s atmosphere spreads twilight across this boundary. On the Moon, bright peaks can stand out in darkness while the floor of the next crater waits for sunrise.'
    ],
    technical:[
      t`Let $\hat n$ be the outward surface normal and $\hat s$ the direction to the Sun. Solar elevation $\alpha$ above a smooth horizon satisfies $\sin\alpha=\hat n\cdot\hat s$. On a sphere the terminator follows $\hat n\cdot\hat s=0$.`,
      t`A vertical feature of height $H$ casts a shadow of length $L$ on level ground.`,
      t`$$L=\frac{H}{\tan\alpha}$$`,
      t`At the landing site’s roughly $10.7^\circ$ solar elevation at touchdown, each metre of height gives about 5.3 m of shadow. A nearby slope can change that length dramatically.`
    ],
    model:'The terrain shader samples elevations towards the Sun to estimate distant shadowing. Local objects use a shadow map, so very fine edges depend on the viewing scale.',
    photo:dusk,sources:[horizons,source('NASA, shadows on the Moon','https://science.nasa.gov/svs/permanent-shadows-on-the-moon/')],
    related:['sunrise','eclipse','crater']
  },
  eclipse:{
    title:'Flying through a shadow',category:'Sky',
    plain:[
      'Sunlight can disappear from the hull while the engine continues firing. The planet has moved between the spacecraft and the Sun. The last sliver of the solar disk takes a few seconds to vanish in low orbit.',
      'Watch the far side of the Moon before Eagle starts its descent. A ridge can hide the Sun for several seconds after a smooth globe would show the first ray.',
      'A radio blackout behind the Moon is a separate event. It depends on the direction to Earth, which can be far from the direction to the Sun.',
      'Apollo 11 had an eclipse of its own on the way in. At 071 h 34 min Aldrin said the Sun was “right behind the edge of the Moon now” and called the corona “quite an eerie sight.” The timeline marks the moment. The game shows the Moon’s shadow a little later, at about 073 h 17 min, when Armstrong called the view “worth the price of the trip”. It draws the corona as a smooth glow without the streamers in the photograph, and lights the Moon with Earthshine.'
    ],
    technical:[
      t`A body of radius $R$ at centre distance $r$ has angular radius $\beta=\arcsin(R/r)$. Let $d$ be the angle between its centre and the Sun, whose apparent radius is $\rho\approx0.00465$ rad.`,
      t`Full sunlight starts at $d\geq\beta+\rho$. Total eclipse requires $\beta\geq d+\rho$. In between, the visible fraction is one minus the fraction of the solar disk covered by the foreground body.`,
      t`For a central crossing of a smaller disk, $f=1-(\beta/\rho)^2$. If $\beta=\rho/2$, three quarters of the Sun remains visible. Using centre directions alone would miss this annular case.`,
      t`Over lunar terrain a point of radius $R+z$ at central angle $\psi$ appears at elevation $\alpha$ above the observer’s horizontal. The observer is at radius $r$.`,
      t`$$\tan\alpha=\frac{(R+z)\cos\psi-r}{(R+z)\sin\psi}$$`,
      t`The largest elevation along each bearing forms the skyline. On the assisted low orbit the Sun is half visible near 101:38:48, about 14 seconds later than a smooth Moon would predict.`
    ],
    model:'Most views use circular silhouettes. Near an eclipse in low lunar orbit, nine strips across the Sun sample heights from the lunar laser altimeter. Small peaks can fall between map pixels. The Sun has uniform brightness in the model and atmospheric refraction is omitted.',
    photo:{file:'orbits-AS11-42-6179.jpg',label:'Apollo 11 corona',
      caption:'The solar corona appears from behind the Moon during Apollo 11’s approach. Faint lunar features show in Earthshine.',
      credit:'NASA · AS11-42-6179 · NASA Johnson Space Center',url:'https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0713400'},
    alternatives:[drawing('eclipse.png','Apollo 12 eclipse',
      'On 24 November 1969, the Apollo 12 crew saw the Sun peep past Earth’s rim on their way home. The thin arc traces the sunlit atmosphere.',
      'NASA · AS12-H-53-7917','https://nssdc.gsfc.nasa.gov/imgcat/html/object_page/a12_h_53_7917.html'),
      labelled(rim,'Lunar limb')],
    sources:[sun,horizons,journal('approach to the Moon','11day4-approach'),source('NASA Goddard, LRO laser altimeter maps','https://svs.gsfc.nasa.gov/4720/'),source('NASA, different kinds of solar eclipses','https://science.nasa.gov/eclipses/types/')],
    related:['terminator','sunrise','earthrise']
  },
  sun:{
    title:'One Sun for the whole scene',category:'Sky',
    plain:[
      'The Sun lights the vehicle, the cloud tops and the Moon from almost the same direction. Compare the shadows cast by the landing legs with the dark sides of nearby rocks.',
      'The Sun has a visible width. Rays from opposite edges of its disk reach a surface at slightly different angles. A shadow can have a sharp edge close to a boot and a softer edge several metres away.'
    ],
    technical:[
      t`At Sun distance $d$ the apparent angular diameter is $2\arcsin(R_\odot/d)$. With radius $R_\odot\approx696{,}000$ km and $d\approx149.6$ million km, the diameter is about $0.53^\circ$, or 0.0093 rad.`,
      t`For an edge a distance $s$ along the light path from a perpendicular screen, the penumbra width is approximately $w=0.0093\,s$. A 5 m gap gives 4.7 cm. A grazing surface stretches that transition further.`
    ],
    model:'JPL positions put the Sun 36.46° above the pad at liftoff. Its estimated angular diameter was 0.524°. The game resolves the changing disk for eclipses and filters the edges of nearby shadows. Their softness is approximate.',
    photo:mare,sources:[sun,sunlight,horizons],related:['terminator','eclipse','atmosphere']
  },
  stars:{
    title:'Where are the stars?',category:'Navigation',
    plain:[
      'A bright spacecraft and its sunlit surroundings need a short photographic exposure. Faint stars often leave no trace on such a frame. Give your eyes time in darkness and a different sky appears.',
      'Apollo’s navigator used optical sightings of known stars. Comparing the angle between two stars with the expected angle gave the crew a useful check before trusting an alignment.'
    ],
    technical:[
      t`If $\hat a$ and $\hat b$ are unit vectors towards two stars, their separation $\theta$ follows from a dot product. The result is the same in the cabin frame or the celestial frame when the axes are related by a rigid rotation.`,
      t`$$\theta=\arccos(\hat a\cdot\hat b)$$`,
      t`A dot product of 0.5 means $60^\circ$. One star leaves the orientation around its own line of sight undetermined. A second, well-separated star fixes that remaining rotation.`
    ],
    model:'The game draws a procedural star field for visibility. The points do not form a catalogue that can be used for real star sightings.',
    ...two(csm('stars.png',253,253,'Star sight',
      'A second use for a star. The navigator could measure its angle from a known landmark to refine the spacecraft’s estimated position.'),
      labelled(cruise,'Bright exterior')),
    sources:[optics,sensors],related:['alignment','sun','ptc']
  },
  moon:{
    title:'The face of the Moon',category:'Sky',
    plain:[
      'Looking from Earth, you see nearly the same side of the Moon every night. The Moon turns once on its axis during one revolution around Earth. Small changes in the viewing angle let you see a little beyond its average edge.',
      'From a spacecraft in low lunar orbit, the view changes quickly. The far side gets sunlight too, even when Earth is hidden below the horizon.'
    ],
    technical:[
      t`The sidereal rotation period is about $27.32$ days. The mean spin rate $\omega=2\pi/T$ is $2.66\times10^{-6}$ radians per second. With mean radius $R=1{,}737.4$ km, the lunar equator moves at $\omega R\approx4.62$ m/s.`,
      t`The Sun advances relative to the stars while the Moon orbits. With lunar and yearly periods in days, the mean solar day on the Moon is`,
      t`$$T_{\rm solar}\simeq\left(\frac{1}{27.32}-\frac{1}{365.26}\right)^{-1}\!=29.53\ \mathrm d$$`
    ],
    model:'JPL tables supply the direction to Earth, the subsolar point and the small change in apparent orientation called libration. The Moon turns at a constant rate in the flight model. The descent display shifts to a local reference as the landing site approaches.',
    photo:farSide,sources:[moon,horizons,gravity],related:['earthrise','lunar-orbit','crater']
  },
  crater:{
    title:'Reading a crater',category:'Sky',
    plain:[
      'Look for a bright inner wall facing the Sun and a dark wall on the other side. A raised rim throws a shadow beyond the bowl. Reverse the light in your imagination and a hollow can look like a mound.',
      'Fast impacts excavate lunar material and throw it around the rim. With almost no atmosphere to slow the debris, fragments can travel in long arcs and strike the ground again.'
    ],
    technical:[
      t`A simple geometric estimate uses a rim shadow of horizontal length $L$ and solar elevation $\alpha$ at the rim. With a flat receiving surface the height difference is $H=L\tan\alpha$.`,
      t`A 300 m shadow at $10^\circ$ implies about 53 m of relief. The result is a height difference from the rim to the end of the shadow. Calling it the crater depth requires knowing where the deepest floor lies.`
    ],
    model:'Survey elevation and reflectance maps supply the main terrain. Smaller pits below the map resolution are generated procedurally. Their positions are illustrative.',
    photo:rim,sources:[craters,source('NASA, Lunar Reconnaissance Orbiter','https://science.nasa.gov/mission/lro/')],related:['moon','terminator','altitude']
  },
  'earth-orbit':{
    title:'The parking orbit',category:'Orbits',
    plain:[
      'The third stage shut down with its fuel tanks still partly full. The crew had reached a low orbit where they could check the spacecraft before committing to the Moon.',
      'One circuit took about 88 minutes. Earth turned underneath throughout the coast, so Apollo crossed a different set of longitudes on the next pass. At 1× you can watch each island slide by at the speed set by the orbit.'
    ],
    technical:[
      t`For a bound two-body orbit of semimajor axis $a$ and gravitational parameter $\mu=GM$, the period is`,
      t`$$T=2\pi\sqrt{\frac{a^3}{\mu}}$$`,
      t`Use kilometres and seconds. With $a=6{,}561.6$ km and $\mu=398{,}600.44\ \mathrm{km^3/s^2}$, $T\approx5{,}290$ s. The nominal game orbit gives 88.161 min. The flight record gives 88.18 min and a $32.521^\circ$ inclination.`
    ],
    model:'The third stage vented hydrogen through rear-facing nozzles for most of the coast. The game adds that small push, read from the stage’s flight report, so the orbit grows by about 10 km and the restart comes at 105.5 nautical miles, against 105.8 on record. Between the pushes the motion is Keplerian. The ground track uses interpolated flight fixes.',
    ...two(kit('parking',35,'Parking stack',
      'The third stage is still attached. The cutaway shows Eagle folded inside the adapter, between the third stage and the service module.'),
      labelled(gulf,'Window view')),
    sources:[summary,report('sections 7.2 and 7.3',109),source('AS-506 Flight Evaluation Report, figure 7-3',ascent.url+'#page=101'),mechanics],related:['ground-track','inclination','tli']
  },
  'lunar-orbit':{
    title:'A lap around the Moon',category:'Orbits',
    plain:[
      'The first engine firing put Apollo into a long oval. The next firing brought the high point down. Watch the surface pass faster when the spacecraft is low and slower when it is high.',
      'Lunar rock is unevenly distributed. A dense region pulls the craft towards it on the way in and back towards it on the way out. After several laps even the high and low points of the orbit have moved.',
      'Each lap carries the crew behind the Moon and out of contact with Earth. Earth comes back into view as the spacecraft rounds the far side. The Sun follows its own schedule.'
    ],
    technical:[
      t`At a circular height of 110 km, use lunar radius $R=1{,}737.4$ km and $\mu=4{,}902.80\ \mathrm{km^3/s^2}$. The orbital speed and period are`,
      t`$$v=\sqrt{\frac{\mu}{R+h}},\qquad T=\frac{2\pi(R+h)}{v}$$`,
      t`This gives $1.629\ \mathrm{km/s}$ and 118.75 minutes. The ellipses calculated from position and speed at the first two engine cutoffs give 128.87 and 118.71 minutes.`,
      t`A changing gravity field along the path makes these instantaneous estimates. The tracking solutions from lunar revolutions 3 to 12 show eccentricity falling from $0.00598$ to $0.00400$. In an orbit with semimajor axis $a=1{,}847$ km, that change brings the high and low points about $2a\,|\Delta e|=7.3$ km closer together.`
    ],
    model:'Through the coast before powered descent the game projects four terms of Apollo’s R2 lunar gravity model into the flight plane. Those terms capture broad variations in gravity. They miss smaller mass concentrations and changes in the orbital plane.',
    photo:mare,sources:[lunarEvents,r2,gravity,mechanics],related:['capture','earthrise','doi','periapsis']
  },
  gravity:{
    title:'Gravity is still strong up here',category:'Orbits',
    plain:[
      'If you let go of a pencil in a coasting cabin, the pencil floats beside you. The pencil, the cabin and you are all falling together. The floor has no need to push upwards on your feet.',
      'When the engine fires, the seat pushes you along with the vehicle. A loose pencil goes on following its own path until something meets it.'
    ],
    technical:[
      t`A spherical body with gravitational parameter $\mu$ produces an inward acceleration of magnitude $g$ at distance $r$ from its centre.`,
      t`$$g=\frac{\mu}{r^2}$$`,
      t`In SI units, Earth’s $\mu$ is about $3.9860\times10^{14}\ \mathrm{m^3/s^2}$. At $r=6{,}561{,}000$ m, $g=9.26\ \mathrm{m/s^2}$, about 94% of standard gravity. At 110 km above the Moon, $g\approx1.44\ \mathrm{m/s^2}$. An ideal accelerometer in free fall reads zero in both cases.`
    ],
    model:'The displayed load represents forces felt by the vehicle. The flight solver includes gravity in the trajectory. It does not model each loose object in the cabin.',
    ...two({file:'controls/AS11-36-5385.jpg',label:'In free fall',
      caption:'During the outward coast, the commander floats in the passage to Eagle while operating the TV camera.',
      credit:'NASA · AS11-36-5385 · Michael Collins',url:'https://www.apollojournals.org/alsj/a11/images11.html#5385'},
      labelled(columbia,'Outside')),
    sources:[gravity,mechanics],related:['orbit','velocity','burn']
  },
  orbit:{
    title:'Falling around a world',category:'Orbits',
    plain:[
      'Imagine throwing a ball sideways from very high up. While it falls, the ground curves away beneath it. At the right speed the solid surface curves away as quickly as the ball falls.',
      'A circular orbit keeps the same distance from the centre. On an ellipse the distance changes, and the spacecraft trades speed for height as it climbs.'
    ],
    technical:[
      t`For circular motion at speed $v$ and radius $r$, the required inward acceleration is $v^2/r$. Equate this to the gravitational acceleration $\mu/r^2$ to obtain $v=\sqrt{\mu/r}$.`,
      t`For an ellipse with semimajor axis $a$, conservation of orbital energy gives the vis-viva equation.`,
      t`$$v^2=\mu\left(\frac{2}{r}-\frac1a\right)$$`,
      t`For Earth at 190 km altitude, $r=6{,}561$ km. A circular orbit requires about $7.79\ \mathrm{km/s}$. In one second Earth’s pull bends the path about 4.63 m below a straight tangent.`
    ],
    model:'These equations assume central gravity. During each crossing the simulation also integrates the Moon’s and Sun’s differential gravity and the effect of Earth’s equatorial bulge.',
    ...two(geometry('fall',mechanics,'Free fall',
      'In five minutes a spacecraft 190 km up falls about 412 km below its original tangent. The surface curves away beneath it at the same time.'),
      labelled(gulf,'Window view')),
    sources:[mechanics,navigation,gravity],related:['gravity','velocity','apoapsis','periapsis']
  },
  velocity:{
    title:'Speed needs a direction',category:'Orbits',
    plain:[
      'Two spacecraft can both travel around the Moon at more than a kilometre per second and still approach each other more slowly than a walking person. At docking the difference between the two motions is what matters.',
      'The ground is moving as well. A number labelled velocity during Earth orbit and the speed of a coastline through your window refer to different frames.'
    ],
    technical:[
      t`A velocity vector in the flight plane has outward component $u$ and horizontal component $v$. Its magnitude $V$ and flight path angle $\gamma$ are`,
      t`$$V=\sqrt{u^2+v^2},\qquad\gamma=\operatorname{atan2}(u,v)$$`,
      t`At the shutdown command on the assisted route, the game speed is about $10.842\ \mathrm{km/s}$ and $\gamma=6.91^\circ$. The outward component $V\sin\gamma$ is already about $1.305\ \mathrm{km/s}$. The spacecraft will keep climbing with the engine off.`
    ],
    model:'The simulation resolves three velocity components during both Earth–Moon crossings. The lunar orbit model keeps the radial and along-track components. The last few metres of docking use three relative axes.',
    ...two(geometry('direction',flight,'Components',
      'The orange arrow is the assisted trajectory’s velocity when shutdown is commanded. Its vertical component is still over 1.3 km/s.'),
      labelled(columbia,'Relative motion')),
    sources:[report('table 7-I, definitions',116),flight,navigation],related:['ground-track','orbit','docking']
  },
  'ground-track':{
    title:'The point directly below',category:'Navigation',
    plain:[
      'A ground track joins the places directly under the spacecraft. If the nose points towards the horizon, the centre of the view can be hundreds of kilometres ahead of that point.',
      'At the start of the lunar injection burn, look for the change from east longitude to west longitude. The path crosses the date line over water. The change of letter does not mean a turn.'
    ],
    technical:[
      t`For a spherical Earth of radius $R$ rotating at rate $\Omega$, the inertial horizontal speed $v$ at radius $r$ projects to $vR/r$. At latitude $\phi$ with heading $A$ clockwise from north, the east and north ground velocities are`,
      t`$$v_E=\frac{vR}{r}\sin A-\Omega R\cos\phi$$`,
      t`$$v_N=\frac{vR}{r}\cos A$$`,
      t`Near insertion that gives about 7.175 km/s over the ground versus 7.793 km/s in space. Earth rotates about $22.1^\circ$ during one 88.16 minute lap. During the burn at 2 h 48 min 50 s the nominal track reaches about $6.2^\circ$ N, $171.0^\circ$ W.`
    ],
    model:'A fitted plane orients each local orbit. During either Earth–Moon crossing the track comes from the actual three-dimensional path and Earth’s rotation. Lunar longitude decreases on the westbound approach.',
    ...two(track,csm('ground-sight.png',254,255,'Sightline',
      'The local vertical points to the ground track. A landmark ahead is visible before the spacecraft passes overhead.')),
    sources:[ascent,flight,gravity],related:['earth-orbit','inclination','velocity']
  },
  altitude:{
    title:'Height above what?',category:'Navigation',
    plain:[
      'A spacecraft can stay on the same orbit while its distance above the ground changes. Earth bulges around the equator. The Moon has basins, crater rims and mountains.',
      'On final descent the terrain under the landing gear matters. In an orbit calculation the distance from the centre of the world matters. Always check the reference surface before comparing two heights.'
    ],
    technical:[
      t`Above a reference sphere, the altitude is $h=r-R$, where $r$ is distance from the centre and $R$ is the reference radius. The line-of-sight distance $s$ to a smooth horizon follows from the right triangle at tangency.`,
      t`$$s=\sqrt{h(2R+h)}$$`,
      t`Above Earth at 190 km, $s\approx1{,}568$ km. Above the Moon at 110 km, $s\approx628$ km. Apollo reports use nautical miles, with $1\ \mathrm{nmi}=1{,}852$ m. Their Earth and lunar height datums differ from simple mean radii.`
    ],
    model:'Lunar orbit uses a 1,737.4 km sphere. During the low coast the display blends towards the 1,734.89 km reference inferred from the crew’s descent card. At a centre distance of 1,749.94 km, those two heights are 12.54 and 15.05 km. The final readout follows the terrain under the feet.',
    photo:farSide,sources:[report('table 7-I, definitions of altitude and orbital limits',116),descentPad,earth,moon],related:['ground-track','periapsis','crater']
  },
  inclination:{
    title:'Why the path bends on a map',category:'Navigation',
    plain:[
      'Apollo 11 left Florida on a course a little north of east. As the spacecraft circled Earth, it passed north and south of the equator. On a flat world map its ground track looks like a wave.',
      'Near the northern limit the spacecraft still moves at nearly eight kilometres per second. It is travelling almost due east, so the latitude changes very slowly.'
    ],
    technical:[
      t`For an ideal orbit, inclination $i$ is the angle between the orbital angular momentum and the reference north pole. At geocentric latitude $\phi$ and inertial heading $A$ measured clockwise from north,`,
      t`$$\cos i=\cos\phi\,\sin A$$`,
      t`At the equator a due-east heading gives $i=0^\circ$. Apollo 11’s reported Earth parking inclination was $32.521^\circ$. This gives a maximum geocentric latitude of about $32.5^\circ$ for an unperturbed orbit. A geodetic map latitude can differ slightly.`
    ],
    model:'The local parking and lunar orbit models use fitted planes and geographic fixes. The two long Earth–Moon crossings integrate all three spatial directions.',
    ...two(geometry('inclination',summary,'Latitude',
      'One ideal revolution from an equator crossing. The horizontal scale follows the angle in the orbital plane, so the curve differs slightly from a longitude plot.'),
      track),
    sources:[summary,ascent,report('table 7-I, angular definitions',116)],related:['ground-track','earth-orbit']
  },
  apoapsis:{
    title:'The high point',category:'Orbits',
    plain:[
      'Apoapsis is the point farthest from the body you are orbiting. Around Earth it is called apogee. Apollo crews also called the high point around the Moon apocynthion.',
      'Watch what happens during circularisation. A brief braking burn near the low point brings the far end of the orbit down. The largest change in altitude becomes visible much later.'
    ],
    technical:[
      t`For an ellipse with semimajor axis $a$ and eccentricity $e$, the far and near radii are $r_a=a(1+e)$ and $r_p=a(1-e)$. Subtract the reference radius for altitude.`,
      t`Apollo 11’s reported first lunar orbit was $169.7$ by $60.0$ nautical miles. If the Moon is a sphere of radius 1,737.4 km, these heights give $r_a=2{,}051.7$ km and $r_p=1{,}848.5$ km. Their average is $a\approx1{,}950$ km.`
    ],
    model:'The game computes an instantaneous ellipse from the current radius and velocity. The opposite high point can change while the engine is still firing.',
    ...two(apsides,labelled(earthrise,'Lunar horizon')),
    sources:[mechanics,lunarEvents],related:['periapsis','capture','lunar-orbit']
  },
  periapsis:{
    title:'The low point',category:'Orbits',
    plain:[
      'Periapsis is the closest point to the body you are passing. A spacecraft approaching on a curved path can have a periapsis even if it will never come round again.',
      'On the way down to the Moon, a short burn lowered Eagle’s next low point. A long coast then carried the lander down to the start of powered descent.'
    ],
    technical:[
      t`At either end of an ellipse the radial speed is zero. The specific angular momentum $j=rv_t$ is constant while coasting in a central field. Here $v_t$ is transverse speed and $r$ is centre distance.`,
      t`$$r_pv_p=r_av_a$$`,
      t`For lunar radii $r_a=2{,}052$ km and $r_p=1{,}849$ km the speed at the low point is about 11% higher than at the high point. Terrain and navigation errors matter most when the altitude margin is small.`
    ],
    model:'The chart shows the ellipse implied by the current position and speed. Under the uneven pull of the Moon, that ellipse and its projected low point change. The terrain height varies too.',
    ...two(apsides,labelled(mare,'Lunar surface')),
    sources:[mechanics,summary,lunarEvents],related:['apoapsis','doi','altitude']
  },
  tli:{
    title:'The push towards the Moon',category:'Flight',
    plain:[
      'The third stage fires again while Apollo is already racing around Earth. Its job is to add speed along the orbit. By the time the engine stops, the far end of the new path reaches out to the Moon’s neighbourhood.',
      'The real restart happened over the dark Pacific. Watch the nose brighten before the ocean below it. At cutoff the spacecraft is still climbing and has nearly three days of travelling ahead.'
    ],
    technical:[
      t`Translunar injection began at 2 h 44 min 16.2 s. The S-IVB engine ran for about 347 seconds. The report distinguishes engine cutoff at 2 h 50 min 3.2 s from the injection state ten seconds later, after the thrust tail.`,
      t`Specific orbital energy about Earth is $\epsilon=V^2/2-\mu_\oplus/r$ in $\mathrm{km^2/s^2}$ when speed $V$ is in km/s and radius $r$ in km. A quick impulse $\Delta v$ along the velocity changes that energy by`,
      t`$$\Delta\epsilon=V\,\Delta v+\tfrac12(\Delta v)^2$$`,
      t`The first term explains why adding speed deep in a gravity well can change an orbit so much. The actual burn lasts long enough that the position, mass, velocity and thrust direction all change. The measured cutoff speed was $35{,}567\ \mathrm{ft/s}$, about $10.841\ \mathrm{km/s}$.`
    ],
    model:'A fitted pitch programme steers the restart. The game integrates thrust and gravity through shutdown. At the report’s injection time the assisted route reaches about 10.835 km/s. Manual pitch errors can change the encounter.',
    ...two(graph('injection',63,'figure 4-6','Flight record',
      'The restart bends both traces upwards. Read speed on the inner scale in metres per second and flight path angle on the outer scale in degrees.'),
      labelled(globe,'After departure')),
    sources:[tli,flight,ascent],related:['burn','sunrise','transfer','adapter']
  },
  transfer:{
    title:'Meeting a moving Moon',category:'Flight',
    plain:[
      'Aim for the place where the Moon will be when you arrive. During the roughly 73 hours between third-stage cutoff and lunar capture, the Moon travels about a ninth of the way around Earth.',
      'The spacecraft slows as it climbs away from Earth. Later it gathers speed relative to the Moon. Check which world the velocity reading refers to before comparing two parts of the journey.'
    ],
    technical:[
      t`Let $\mathbf r$ point from Earth to the spacecraft. For each other body $b$ (the Moon and Sun), let $\mathbf b$ point from Earth to that body and $\mathbf d_b=\mathbf b-\mathbf r$. The point-mass part of the acceleration is`,
      t`$$\ddot{\mathbf r}=-\mu_E\frac{\mathbf r}{|\mathbf r|^3}+\sum_b\mu_b\left(\frac{\mathbf d_b}{|\mathbf d_b|^3}-\frac{\mathbf b}{|\mathbf b|^3}\right)$$`,
      t`Each difference subtracts how much that body pulls on Earth. The gravitational parameters $\mu_E$ and $\mu_b$ are in $\mathrm{m^3/s^2}$ when the position vectors are in metres.`,
      t`With a sidereal month of 27.32 days, a 73 h coast corresponds to about $40^\circ$ of mean lunar motion. Even a small change in velocity early in flight can shift the encounter by many kilometres.`
    ],
    model:'Both crossings use three-dimensional positions and velocities from JPL. The game also includes the strongest effect of Earth’s equatorial bulge and integrates the small correction firings. The orientation at departure is fitted to the flight record.',
    ...two(kit('profile',21,'Flight plan',
      'The repeated Moons in NASA’s preflight sketch show successive positions of one moving destination. The paths and disks are enlarged for clarity.'),
      labelled(cruise,'During coast')),
    sources:[horizons,moon,report('tables 7-III and 7-IV, transfer and free return',118)],related:['tli','midcourse-correction','chart','capture']
  },
  capture:{
    title:'Braking into lunar orbit',category:'Flight',
    plain:[
      'Apollo approaches the Moon fast enough to swing round it and leave again. On the far side, the service engine points its exhaust along the direction of travel. The resulting push slows the joined spacecraft.',
      'Earth is below the horizon throughout this first burn. Mission Control must wait until the spacecraft comes back into view to hear how it went.'
    ],
    technical:[
      t`The escape speed at centre distance $r$ is $v_{\rm esc}=\sqrt{2\mu_M/r}$. At about 160 km altitude it is 2.27 km/s. The nominal game approach speed of 2.515 km/s is above that value.`,
      t`After braking, $V\approx1.670\ \mathrm{km/s}$ at about 111 km altitude. The specific orbital energy $\epsilon=V^2/2-\mu_M/r$ is negative. The vehicle is now bound to the Moon in a two-body calculation.`,
      t`The historical first burn lasted 357.53 seconds and produced an orbit of 169.7 by 60.0 nautical miles. Two revolutions later a 16.88 second burn brought the orbit closer to a circle.`
    ],
    model:'The game uses both measured burn times and gross mass changes. A fitted yaw reduces the first burn’s in-plane impulse. The second burn stays in the plane and targets the later descent. Its high and low points are 65.84 and 54.64 nautical miles above the planned landing reference.',
    ...two(kit('capture',39,'Two burns',
      'NASA’s preflight sketch exaggerates the change in orbit. The first burn captures the spacecraft. The second lowers the high end of the ellipse.'),
      labelled(farSide,'Far side')),
    sources:[summary,burns,report('table 7-IX, lunar orbit results',121),r2],related:['lunar-orbit','earthrise','burn','apoapsis']
  },
  doi:{
    title:'Lowering Eagle’s orbit',category:'Flight',
    plain:[
      'After leaving Columbia, Eagle makes a short braking burn on the far side of the Moon. The lander stays nearly level with its old orbit at first. The big change is on the opposite side of the Moon.',
      'About 56 minutes of coasting later, Eagle is down near 15 km. The descent engine then starts the long braking phase. The engine end faces forwards so that thrust removes sideways speed.'
    ],
    technical:[
      t`For a short tangential burn at high radius $r_a$, choose the desired low radius $r_p$ and form $a=(r_a+r_p)/2$. The required speed just after the burn is`,
      t`$$v_a=\sqrt{\mu_M\left(\frac{2}{r_a}-\frac1a\right)}$$`,
      t`The historical descent orbit insertion lasted 30 s and delivered a velocity change of $76.4\ \mathrm{ft/s}$, or $23.3\ \mathrm{m/s}$. The flight summary gives 58.5 by 7.8 nautical miles. Powered descent began about 3,381 s after cutoff.`
    ],
    model:'In the game, thrust rises from 13% to 40% around 14.18 seconds. Guidance chooses pitch before ignition. Uneven lunar gravity changes the estimated high and low points from 58.14 by 8.63 nautical miles at cutoff to 58.71 by 7.83 at powered descent, measured above the planned site radius.',
    ...two(kit('doi',41,'Descent plan',
      'In this preflight diagram the short retrograde burn takes place behind the Moon. The long powered descent starts on the opposite side of the orbit.'),
      labelled(columbia,'After undocking')),
    sources:[summary,flight,burns,descentPad,r2],related:['lunar-orbit','periapsis','altitude','burn']
  },
  burn:{
    title:'What a firing changes',category:'Flight',
    plain:[
      'Watch the nozzle and imagine the push in the opposite direction. A spacecraft can point its engine end along its path while braking. Near touchdown the same engine can point down and hold nearly all the lander’s weight.',
      'A steady engine pushes harder per kilogram as the tanks empty. That is one reason a piloted landing needs continuing throttle changes.'
    ],
    technical:[
      t`With thrust $F$ in newtons and instantaneous mass $m$ in kilograms, the acceleration caused by the engine is $a_T=F/m$. For pitch $\theta$ above the local horizontal and yaw $\psi$ out of the flight plane, the outward and along-track components are`,
      t`$$a_r=a_T\cos\psi\sin\theta,\qquad a_t=a_T\cos\psi\cos\theta$$`,
      t`The first simulated lunar capture burn uses an effective thrust of 94,174 N. At 43,500 kg that gives $2.16\ \mathrm{m/s^2}$. At 33,000 kg it gives $2.85\ \mathrm{m/s^2}$. Gravity is added separately when updating the velocity.`
    ],
    model:'The main orbital firings update mass, pitch, radius and velocity in small time steps. Even the three-second correction to the Moon acts over a finite interval. Exhaust brightness is enhanced to make firing visible in vacuum.',
    ...two(graph('acceleration',64,'figure 4-7','Acceleration',
      'Apollo 11’s translunar firing. The step near the middle is an engine mixture ratio change. Acceleration keeps climbing as the remaining mass falls.'),
      labelled(columbia,'Engine bell')),
    sources:[burns,rocket,navigation],related:['delta-v','velocity','capture','doi']
  },
  'delta-v':{
    title:'How much velocity can you buy?',category:'Flight',
    plain:[
      'Delta-v is a measure of how much change in velocity an engine can provide. You spend it to slow down, speed up or turn. It is useful even when speed alone tells you very little.',
      'Turning a velocity vector costs delta-v. If you fly a quarter-turn at the same speed, the speedometer can end exactly where it began even though your direction has changed completely.'
    ],
    technical:[
      t`The ideal rocket equation relates the available velocity change to initial mass $m_0$, final mass $m_f$ and effective exhaust velocity $v_e=g_0I_{\rm sp}$. Standard gravity $g_0=9.80665\ \mathrm{m/s^2}$ converts specific impulse in seconds to velocity.`,
      t`$$\Delta v=v_e\ln\frac{m_0}{m_f}$$`,
      t`For a 314.5 s engine reducing the mass from 44,000 kg to 33,000 kg, the ideal result is 887 m/s. During a long firing the trajectory also bends under gravity. The change in the displayed speed need not equal the engine’s integrated delta-v.`
    ],
    model:'The game uses different effective exhaust velocities for each engine family. It estimates propellant consumption from the manoeuvre or integrates the mass flow during finite burns.',
    photo:columbia,sources:[rocket,burns],related:['burn','tli','rcs']
  },
  docking:{
    title:'The last few metres',category:'Docking',
    plain:[
      'Bring the orange marker to the middle of the docking sight, then check that it stays there. Passing through the centre with sideways motion can still carry the probe past the cone.',
      'Watch the range and closing speed together. Leave room to brake and let the capture mechanism do the final pull. The two spacecraft are still moving quickly around a world, but their motion relative to each other should be gentle.',
      'Michael Collins flew both dockings from the left seat of Columbia. In lunar orbit Eagle turned its docking port toward him and then held still. Neil Armstrong told him: “I’m not going to do a thing, Mike.”',
      'At 127 h 53 min 21 s Armstrong turned Eagle a little too far, and its guidance platform reached “gimbal lock”. The platform’s three rings lined up, so it could no longer tell which way Eagle pointed. He said, “Oh, it’s going to go gimbal lock!” and switched to the backup guidance system. The crew finished the docking on it. Armstrong later called it “a goof on our part”. The game turns Eagle through the same attitude at the same time. It shows no lock and no warning light.'
    ],
    technical:[
      t`For relative position $\mathbf d$ and relative velocity $\mathbf u$, the range is $r=|\mathbf d|$. Closing speed is positive during approach.`,
      t`$$v_c=-\frac{\mathbf d\cdot\mathbf u}{r}$$`,
      t`At constant braking acceleration $a$, stopping distance is $v_c^2/(2a)$. At $0.20\ \mathrm{m/s}$ and $0.05\ \mathrm{m/s^2}$ you need 0.40 m. Doubling the speed quadruples the distance.`
    ],
    model:'For game contact, lateral offset must be at most 0.18 m, sideways speed at most 0.12 m/s and closing speed at most 0.25 m/s. These are gameplay tolerances. The first approach and the lunar rendezvous use different initial conditions. Columbia’s jets and propellant do the work in both. Eagle’s small attitude pulses follow an estimated pattern within half a degree.',
    ...two(labelled(target,'Target'),kit('transposition',36,'Manoeuvre',
      'The planned turn, return to the lunar module and extraction after injection. The times on this preflight sketch are estimates.')),
    sources:[docking,extract,flight,journal('rendezvous and docking','19day6-rendezvs-dock')],related:['probe','alignment','rcs','rendezvous']
  },
  probe:{
    title:'The probe and the cone',category:'Docking',
    plain:[
      'Columbia carries the projecting probe. Eagle carries a hollow cone called the drogue. Its sloping surface helps guide the probe head into a central socket.',
      'Three catches on the probe secure the first contact. The crew can then retract the probe to bring the two docking rings together. Later, the crew removes the hardware to open a passage through the tunnel.'
    ],
    technical:[
      t`At approach speed $u$, the relative kinetic energy that must be absorbed or redirected depends on the reduced mass $m_*$ of vehicles with masses $m_1$ and $m_2$.`,
      t`$$m_*=\frac{m_1m_2}{m_1+m_2},\qquad E=\tfrac12 m_*u^2$$`,
      t`For an illustrative reduced mass of 10,000 kg, a 0.10 m/s contact carries 50 J. At 0.20 m/s it carries 200 J. This simple example neglects vehicle rotation and any remaining attachment to the third stage.`
    ],
    model:'The probe retracts through 0.254 m over 6.5 seconds in the game. The crew reported 6 to 8 seconds on both occasions. Individual springs, latch forces and operator choices are simplified.',
    ...two(csm('probe.jpg',134,122,'Mock-up',
      'The probe projects from Columbia’s side on the left. The conical drogue in Eagle guides its tip towards the capture point.'),
      labelled(probe,'In flight')),
    sources:[docking,mechanisms,report('§8.1, probe retraction',131),extract],related:['docking','docking-ring','alignment']
  },
  'docking-ring':{
    title:'Closing the tunnel',category:'Docking',
    plain:[
      'The little probe makes the first connection. The broad metal rings around it carry the load once the spacecraft are pulled together. Twelve latches, spaced around the inside of Columbia’s ring, hook onto Eagle’s.',
      'During the return docking both ships looked still for about three seconds after capture. Then Collins started to pull the probe in. Eagle was still pushing, and the force acting off centre swung the vehicles about 15 degrees out of line. Both crews helped bring the rings together.',
      'Before travelling through the tunnel the crew needs a sealed passage, acceptable pressure and space to move. The probe and cone come out of the way after docking.'
    ],
    technical:[
      t`A pressure difference $\Delta p$ across a closed passage of area $A$ produces a net force $F=\Delta p A$. For a circular opening of diameter $d$,`,
      t`$$F=\Delta p\,\frac{\pi d^2}{4}$$`,
      t`A hypothetical 0.80 m opening with 30 kPa across it experiences about 15 kN. Real loads also include bending, thrust, seals and unequal latch forces. Dividing that example by twelve would be a rough average only.`
    ],
    model:'The renderer and docking logic share the ring geometry. The completed joint holds the two vehicles rigidly. The game does not solve seal leakage or individual latch loads.',
    ...two(csm('latches.png',138,129,'Latches',
      'Twelve latches line the docking ring. The enlarged view shows one handle inside the tunnel.'),
      labelled(probe,'Removed gear')),
    sources:[report('§5.7, the docking excursion',61),mechanisms,docking],related:['probe','docking','rendezvous']
  },
  adapter:{
    title:'Where Eagle hid during launch',category:'Docking',
    plain:[
      'The tapered section below the service module shelters the folded lunar module and surrounds the large service engine nozzle. Four upper panels open and depart when Columbia separates.',
      'Columbia turns around and approaches the exposed top of Eagle. Docking connects the two spacecraft nose to nose. Only then can the combined spacecraft pull Eagle clear of the third stage.'
    ],
    technical:[
      t`The Apollo spacecraft reference gives a hinge release angle of about $45^\circ$ and a separation speed around 5.5 mph, or 2.46 m/s, at $110^\circ$ to the vehicle axis.`,
      t`Resolve this speed $v$ into outward and axial components. With the forward direction positive,`,
      t`$$v_\perp=v\sin110^\circ\approx2.31\ \mathrm{m/s}$$`,
      t`$$v_\parallel=v\cos110^\circ\approx-0.84\ \mathrm{m/s}$$`,
      t`The outward motion clears the opening while the axial component carries the panels aft.`
    ],
    model:'Each upper panel pivots around a fixed hinge for 1.05 s, then translates and tumbles about a fitted centre of mass. The hinge loads and separation hardware are represented kinematically.',
    photo:adapter,sources:[source('Apollo CSM News Reference, spacecraft adapter, pp. 66–67','https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=75'),extract],
    related:['docking','probe','rcs']
  },
  rcs:{
    title:'Small jets, precise changes',category:'Docking',
    plain:[
      'Look for the clusters of small nozzles on the service module and on Eagle. Each cluster has four jets. The crew can use combinations of them to move sideways, back away or turn.',
      'Eagle’s ascent engine is fixed. To tip the cabin over, jets on one side fire upwards while jets on the other fire downwards. Eagle keeps turning after they shut off. A second burst in the opposite direction stops the turn.',
      'After the crew releases the empty ascent stage, it can keep tumbling with all its jets silent.'
    ],
    technical:[
      t`A force $F$ applied for a short interval $\Delta t$ gives impulse $J=F\Delta t$. For nearly constant mass $m$, the velocity change is $\Delta v\approx J/m$. A jet offset from the centre of mass by $\mathbf r$ also gives torque $\boldsymbol\tau=\mathbf r\times\mathbf F$.`,
      t`One nominal 100 lbf jet gives about 445 N. Two parallel jets on a 5,000 kg vehicle produce roughly $0.178\ \mathrm{m/s^2}$. A half-second pulse changes speed by 0.089 m/s. At that rate the range changes by almost a metre in ten seconds.`,
      t`Two jets firing in opposite directions on parallel lines separated by $d$ produce a couple of magnitude $Fd$. For $d=3$ m and $F=445$ N, the torque is $1{,}335$ N m. On an axis with moment of inertia $I=4{,}000\ \mathrm{kg\,m^2}$, the angular acceleration is $\alpha=Fd/I=0.334\ \mathrm{rad/s^2}$. A 0.1 s pulse adds roughly $1.9^\circ/\mathrm s$ of spin.`
    ],
    model:'The game charges the main translation impulses against propellant. It reconstructs steering pulses from commanded turns and reported inertia. Brief flashes remain visible during fast playback. Valve timing and individual steering fuel use are estimates.',
    ...two(csm('quads.png',197,202,'Service module',
      'Four groups of jets surround the forward end of the service module. The main engine bell is at the opposite end.'),
      labelled(hull,'Eagle')),
    sources:[source('NASA, Apollo 11 press kit, reaction control systems','https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=97'),report('table A-I, vehicle moments of inertia',335),source('NASA, Apollo 11 lunar module propulsion','https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=110'),burns,release],
    related:['docking','delta-v','rendezvous']
  },
  ptc:{
    title:'The slow thermal roll',category:'Flight',
    plain:[
      'Watch which panels face the Sun during the coast. Apollo turned slowly around its long axis so that one side would not spend hours in sunlight while the opposite side radiated heat into space.',
      'The crew called this passive thermal control. They sometimes interrupted the roll for navigation, television or a correction burn. A slow roll need not change the direction of travel.'
    ],
    technical:[
      t`At three turns per hour the roll rate is $\omega=3(360^\circ)/3{,}600\ \mathrm s=0.30^\circ/\mathrm{s}$. A full turn takes 1,200 seconds. A particular point moves from facing the Sun to facing away in ten minutes when sunlight is perpendicular to the roll axis.`,
      t`For a flat patch of area $A$, absorptivity $\alpha$, incident solar flux $S$ and angle $\theta$ between the patch normal and the Sun, the direct absorbed power is`,
      t`$$P=\alpha S A\max(0,\cos\theta)$$`,
      t`Flux in watts per square metre times area in square metres gives watts. Averaging the exposure helps reduce temperature differences when the thermal response is slow compared with the rotation.`
    ],
    model:'The model points Columbia’s nose toward ecliptic north outbound and south on the return. It combines many roll intervals into two per crossing. The first roll period is fitted to the Earth photograph at about 1,207 seconds. Later rolls use 1,200 seconds. The exact roll phase and individual panel temperatures are unknown here.',
    ...two(geometry('thermal-roll',source('Apollo 11 Flight Plan, p. 1-16',plan+32),'Panel exposure',
      'In this ideal end view, a marked panel turns through a quarter circle every five minutes. Its exposure to sunlight varies even with steady roll.'),
      labelled(cruise,'Coasting')),
    sources:[optics,sensors,source('Apollo 11 Mission Report supplement, communications during thermal roll','https://www.apollojournals.org/afj/ap11fj/pdf/19770072018_as11-mr-supp10-comms.pdf#page=26')],
    related:['sun','alignment','transfer']
  },
  rendezvous:{
    title:'Catching Columbia',category:'Docking',
    plain:[
      'Eagle leaves the surface with only its ascent stage. Columbia is already circling the Moon. A lower orbit takes less time, so Eagle can gain on Columbia before climbing to meet it.',
      'The crew first shapes the orbit, then adjusts the height difference and aims for an intercept. The last task is to remove the closing speed. Reaching the same place at the same time is only half of a rendezvous.'
    ],
    technical:[
      t`For two nearby circular paths, the mean angular rate $n=\sqrt{\mu/a^3}$ changes with orbital radius $a$. A small radius change $\Delta a$ changes the rate by`,
      t`$$\frac{\Delta n}{n}\approx-\frac32\frac{\Delta a}{a}$$`,
      t`At $a=1{,}847$ km a vehicle 10 km lower gains about $2.9^\circ$ per revolution. That is roughly 94 km of arc at the higher radius. Apollo’s actual paths were elliptical and the thrust pulses changed both height and speed.`,
      t`The mission report lists velocity changes of 51.5, 19.9 and 25.3 ft/s for coelliptic sequence initiation, constant differential height and terminal phase initiation. In SI units those are about 15.7, 6.1 and 7.7 m/s.`
    ],
    model:'The simulator propagates Columbia separately and retargets the first two burns from Eagle’s insertion state. It represents the crew’s manual braking sequence with four fitted pulses. Eagle’s turn to the docking attitude follows the recorded order and times, with fitted angles. The player then moves to Columbia for the docking.',
    ...two(labelled(rendezvous,'Arrival'),kit('csi',58,'Approach plan',
      'NASA’s preflight plan shows the lower ascent orbit. The small plot follows Eagle’s motion relative to Columbia during the approach.')),
    sources:[burns,lunarEvents,mechanics],related:['lunar-orbit','rcs','docking']
  },
  earthrise:{
    title:'Earth comes back into view',category:'Sky',
    plain:[
      'Eagle and Columbia pass behind the Moon. As they round the limb, a blue edge appears and grows into Earth. The largest part of that motion comes from the orbit of the spacecraft.',
      'From Tranquility Base, Earth stays in nearly the same part of the sky. The Moon’s slow apparent rocking shifts it a little. From orbit, Earth can rise and set on each lap.'
    ],
    technical:[
      t`For a smooth Moon of radius $R$ and an observer at height $h$, the visible horizon sits below the local horizontal by a dip angle $\delta$.`,
      t`$$\delta=\arccos\left(\frac{R}{R+h}\right)$$`,
      t`At 110 km, $\delta\approx19.9^\circ$. Earth’s centre becomes visible when its elevation from the spacecraft exceeds $-\delta$. Earth spans about $1.9^\circ$, so its upper edge appears first. A nearly perpendicular crossing at $0.05^\circ/\mathrm{s}$ takes about 38 seconds from first edge to last.`
    ],
    model:'The first simulated crossing of Earth’s centre follows capture by about 19 min 45 s. Radio coverage uses this centre crossing over a smooth horizon. Actual contact depends on the ground station, antenna and local terrain.',
    photo:earthrise,sources:[horizons,lunarEvents,source('Apollo 11 photography, Earthrise sequence','https://www.apollojournals.org/alsj/a11/images11.html#6549')],
    related:['eclipse','lunar-orbit','moon']
  },
  sunrise:{
    title:'Sunrise before the ocean',category:'Sky',
    plain:[
      'The nose of the spacecraft can catch the first light of day while the Pacific beneath it is still dark. From hundreds of kilometres up, the crew can see beyond the horizon of somebody at sea level.',
      'During lunar injection the sunlight returns while the engine is still firing. The transition on the hull takes seconds. The ocean below takes longer to emerge into daylight.'
    ],
    technical:[
      t`For an observer at altitude $h$ above a sphere of radius $R$, the Sun’s centre clears the geometric limb when its elevation $\alpha$ relative to the local horizontal satisfies`,
      t`$$\alpha>-\arccos\frac{R}{R+h}$$`,
      t`At 2 h 48 min 50 s, the assisted trajectory is about 251.29 km above the reference sphere. The geometric horizon lies roughly $15.83^\circ$ below horizontal. The Sun is about $13.6^\circ$ below horizontal, so the vehicle sees sunlight while the surface directly below remains in darkness.`
    ],
    model:'Near 002:48:29 half the Sun is geometrically visible. The simulated atmosphere still absorbs or scatters most of the direct light. The beam reaches half its unobstructed intensity near 002:48:34 in red, then 002:48:35 in green and 002:48:37 in blue. Refraction and patchy haze could change these times.',
    ...two(geometry('sunrise',source('AS-506 ascent report',ascent.url+'#page=63'),'Horizon',
      'At 002:48:50 on the assisted route, the line towards the Sun just clears the horizon. The surface directly below is still in shadow.'),
      labelled(cloudBank,'Atmosphere')),
    sources:[horizons,extinction,sunlight,tli,flight],related:['tli','terminator','eclipse']
  },
  alignment:{
    title:'Sightlines and alignment',category:'Navigation',
    plain:[
      'A pointing error that looks tiny at the window can mean a large sideways miss at a distance. During docking, watch the target move relative to the sight as well as its position in a single instant.',
      'Far from the docking port the crew used a different kind of alignment. The command module pilot could sight stars through the navigation optics to check the orientation of the inertial platform. The computer’s alignment programme was called P52.'
    ],
    technical:[
      t`For a target at axial distance $d$ with apparent angular error $\theta$, the transverse offset is $x=d\tan\theta$. For small angles in radians this reduces to $x\approx d\theta$.`,
      t`At 20 m, an angular error of $0.5^\circ$ corresponds to $0.175$ m. At only 2 m, the same angular error corresponds to 17.5 mm. The conversion requires a distance estimate. A single line of sight alone cannot give range.`
    ],
    model:'The external docking indicator displays a scaled lateral offset. It stays separate from the camera’s aim point. The Cockpit view looks through Columbia’s left window, where a lit mark shows the direction of flight and Eagle’s target shows the error. The game does not require a complete stellar platform alignment.',
    ...two(csm('alignment.png',138,130,'Crew sight',
      'The optics put a luminous aiming mark in the pilot’s view through the window. The top sketch shows how the mark lines up with the target.'),
      labelled(target,'Docking target')),
    sources:[extract,sensors,optics],related:['stars','docking','probe']
  },
  time:{
    title:'Reading the mission clock',category:'Navigation',
    plain:[
      'Ground elapsed time counts from the mission’s lift-off reference. Before liftoff the clock shows negative times. After the first day the hour count keeps climbing. At 102 hours the mission has lasted four days and six hours.',
      'At 1× one second on your clock advances one second of flight. Automatic pacing compresses long coasts and slows near important actions. The Mission clock beside the rate control lets you select an event or enter a time. At 16× even the clouds over Earth can rush past in seconds.'
    ],
    technical:[
      t`If $k$ is the selected rate in flight seconds per real second, a steady interval $\Delta t$ on your clock advances the flight by $k\Delta t$. For a changing rate, mission time advances by the area under the rate curve.`,
      t`$$\Delta t_{\rm flight}=\int k(t)\,dt$$`,
      t`At 16×, a 347 s injection burn would occupy 21.7 s if the rate stayed fixed. At 1× it occupies about 5 min 47 s. The orbital dynamics still use flight seconds. Gravity and the exhaust speed remain unchanged.`
    ],
    model:'With assisted pacing, each crossing includes 5.85 seconds of route map plus views through the cabin windows. The mission clock keeps advancing through both. Checklist holds pause parts of the mission, and the surface activities have their own compressed schedule.',
    ...two(drawing('flight-plan.png','Planned hours',
      'Read mission hours across the top. The upper and lower rows show the work planned for the two spacecraft in lunar orbit. Flight times changed as events unfolded.',
      'NASA · Apollo 11 Flight Plan, figure 1-2',plan+22),labelled(globe,'Outbound')),
    sources:[sequence,tli],related:['chart','ground-track','transfer']
  },
  chart:{
    title:'Reading the Earth–Moon chart',category:'Navigation',
    plain:[
      'The chart turns with the Earth–Moon line so that the two worlds stay in place. Follow the bright trace behind the spacecraft. The dotted path ahead shows the predicted continuation of the current flight.',
      'The route can curve differently from the one you would draw against distant stars. The paper itself would have to turn as the Moon moved. The large planet symbols help you see which end of the trip you are approaching.'
    ],
    technical:[
      t`Let $\mathbf p$ and $\mathbf m$ point from Earth to the spacecraft and Moon. Let $D=|\mathbf m|$ and let the unit vector $\mathbf t$ follow the Moon’s motion perpendicular to the Earth–Moon line. The chart projects the three-dimensional flight onto those two directions.`,
      t`$$x=\frac{\mathbf p\cdot\mathbf m}{D^2},\qquad y=\frac{\mathbf p\cdot\mathbf t}{D}$$`,
      t`Earth is at $(0,0)$ and the Moon at $(1,0)$. The display then enlarges their disks and offsets the nearby path. The underlying integration is unchanged.`,
      t`For each section of the crossing, write $u$ for the fraction of its display time used and $a,b$ for the opening and closing clock rates in flight seconds per real second. The clock runs at`,
      t`$$v(u)=a+(b-a)u^2(3-2u)+C u^2(1-u)^2.$$`,
      t`Over a display interval $T$ spanning $\Delta t$ flight seconds, $C=30[\Delta t/T-(a+b)/2]$. The integrated rate advances the clock by exactly $\Delta t$. Both the rate and its slope match the next shot. A point halfway along the flight clock can still be far from halfway in distance.`
    ],
    model:'The chart is a moving, rescaled projection. Planet diameters and the clearance around them are enlarged. Use the flight readouts for physical ranges.',
    ...two(geometry('rotating-frame',source('JPL Horizons',horizons.url),'Assisted route',
      'A projection from extraction to capture with distances drawn to scale. Halfway through that time, the projected position is already 65.8% of the way along the Earth–Moon line.'),
      labelled(cruise,'Window view')),
    sources:[horizons,sequence,report('table 7-III, changes to the outbound trajectory',118)],related:['time','transfer','earthrise']
  }
}
