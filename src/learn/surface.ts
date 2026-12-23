import type { Library, Photo, Reference } from './types.ts'

const tex=String.raw
const journal='https://apollojournals.org/alsj/a11/'
const ref=(label:string,url:string):Reference=>({label,url})
const flagDrawing=ref('NASA SP-214, flagpole drawing, p. 92',
  'https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/as11psr.pdf#page=83')
const flagMeasure=ref('Pustynski and Jones, flag measurements, §§4.4.1–2',journal+'a11Photogrammetry.html#4.4')
const sample=(id:number)=>ref('Lunar Sample Compendium, '+id,
  'https://www.lpi.usra.edu/lunar/samples/atlas/compendium/'+id+'.pdf')
const tools=(name:string,page:number)=>ref('J. Allton, Apollo sampling tools, '+name,
  'https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page='+page)
const science=(name:string,page:number)=>ref('NASA SP-214, '+name,
  'https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page='+page)
const catalog=(name:string,page:number)=>ref('NASA RP-1317, '+name,
  'https://apollojournals.org/alsj/RP-1994-1317.pdf#page='+page)
const report=(chapter:string,page:number)=>ref('Apollo 11 Mission Report, '+chapter,
  'https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page='+page)
const ntrs=(title:string,id:number,page:number)=>ref(title,
  'https://ntrs.nasa.gov/api/citations/'+id+'/downloads/'+id+'.pdf#page='+page)
const surfacePlan=(title:string,page:number)=>ref('Apollo 11 Lunar Surface Operations Plan, '+title,journal+'a11flsp.pdf#page='+(16+page))
const steps=ref('Apollo 11 Lunar Surface Journal, One Small Step',journal+'a11.step.html')
const mobility=ref('Lunar Surface Journal, Mobility and Photography',journal+'a11.mobility.html')
const closeout=ref('Lunar Surface Journal, EASEP Deployment and Closeout',journal+'a11.clsout.html')
const early=ref('The Apollo 11 contingency sample, film reconstruction',journal+'a11ContingencySample.html')
const inventory=ref('Johnson Space Center, sample catalogue, table 2','https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=27')
const archive=ref('Lunar Surface Journal, Apollo 11 image library',journal+'images11.html')
const handbook=ref('EASEP flight crew handbook, equipment and deployment',journal+'a11EASEPHandbkCrew.pdf')
const ranging=science('Laser Ranging Retroreflector experiment',155)
const quakes=science('Passive Seismic Experiment',134)
const minerals=sample(10072)
const chemistry=ref('USGS Open-File Report 83-913, table 1, mineral formulae','https://pubs.usgs.gov/of/1983/0913/report.pdf#page=9')
const rock=ref('Johnson Space Center, Apollo 11 sample catalogue, pp. 348–350',
  'https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=356')
const soil=sample(10084)
const teaching=ref('NASA, Exploring the Moon, highland rocks and the lunar magma ocean',
  'https://science.nasa.gov/wp-content/uploads/2024/01/exploring-the-moon-teachers-guide.pdf#page=17')
const survey=ref('LROC narrow-angle camera, Apollo 11 elevation model',
  'https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11')
const site=ref('NASA Goddard, A New Look at the Apollo 11 Landing Site','https://svs.gsfc.nasa.gov/4185/')
const acceleration=ref('NASA Goddard, Moon Fact Sheet','https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html')
const remote=ntrs('NASA TN D-8093, communications and warnings, pp. 40–42',19760003073,50)
const rcuReport=ntrs('NASA TN D-8093, chest controls, pp. 54–55',19760003073,64)
const kit=ref('Apollo 11 Press Kit, crew life support, pp. 117–121',
  'https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=121')
const reportPlan=ref('Apollo 11 flight plan, LM consumables assumptions',
  'https://www.nasa.gov/wp-content/uploads/2025/11/a11fltpln-final-reformat.pdf#page=330')
const crewWeight=ntrs('NASA TM X-58034, launch-day body weights, table V',19700010467,33)
const garment=ntrs('NASA, Apollo intra-extravehicular spacesuits, A7L',20160009005,47)
const protection=ntrs('NASA, spacesuit thermal and abrasion protection, lunar operations',19870017974,6)
const shoes=ntrs('Apollo lunar surface operations, SD 69-419-4, boot dimensions',19690028823,131)
const landingGear=ntrs('NASA TN D-6850, lunar module landing gear',19720018253,1)
const total=ref('NASA SP-4029, Apollo 11 mission summary',
  'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm')
const timeline=ref('NASA SP-4029, Apollo 11 timeline',
  'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm')
const cube=ref('International Laser Ranging Service, Apollo 11 array',
  'https://ilrs.gsfc.nasa.gov/missions/satellite_missions/current_missions/ap11_reflector.html')

// Keep the archive number, split suffix and scale with each photograph.
// Compendium plates link to the page with the original figure caption.
const photo=(id:string,caption:string,path=id,credit='NASA Johnson Space Center'):Photo=>({
  file:'surface-'+id.toLowerCase()+'.jpg',caption,credit:credit+' · '+id,url:journal+path+'.jpg'
})
const plate=(sampleId:number,page:number,id:string,label:string,caption:string,credit='NASA · '+id)=>({
  file:'surface-'+id.toLowerCase()+'.jpg',url:sample(sampleId).url+'#page='+page,label,caption,credit
})
const frame=(frame:number,caption:string)=>photo('AS11-40-'+frame,caption)
const lab='NASA · scan courtesy of Gary Lofgren and Terrie Bevill'
const whole=photo('S69-47388','The 447 g parent rock, 10072,0. The longest dimension is 10 cm.',
  'a11-10072_0sml',lab)
const chip=photo('S76-22598','A portion numbered 10072,80 after subdivision of the original rock.',
  'a11-10072_80crp',lab)
const sectionPair=minerals.url+'#page=2'
const plane={
  file:'surface-s79-27091.jpg',label:'Plane light',credit:'NASA · S79-27091',url:sectionPair,
  caption:'Section 10072,53 in plane-polarised light. The field spans about 0.7 mm.'
}
const crossed={
  file:'surface-s79-27092.jpg',label:'Crossed',credit:'NASA · S79-27092',url:sectionPair,
  caption:'The same slice between crossed polarisers. Watch the grains at upper right change colour.'
}
const soilView=frame(5879,'A small rock and clumps of lunar soil. The rock is about 5 cm across.')
const print=frame(5877,'A print made deliberately by the pilot for a soil study, about an hour after first contact.')
const reflector=frame(5952,'The deployed reflector. The close-up stereo camera stands on a rock in the background.')
const seismic=frame(5948,'The seismometer connected to its two banks of solar panels. Eagle stands behind it.')
const gloves=photo('S69-38937','The pilot’s left glove before flight, with its sewn-on checklist.',
  'ap11-S69-38937','NASA · scan courtesy of J. L. Pickering')
const outfit=photo('S69-38889','The commander’s gear laid out in lunar surface configuration before flight.','ap11-S69-38889')
const transfer=photo('S69-45002','The documented sample box on Earth, photographed on 26 July 1969.','S69-45002')
const scoopPractice=photo('69-H-674','The crew practice tipping a large scoop into a weigh bag during training.',
  'ap11-69-H-674','NASA · scan courtesy of J. L. Pickering')
const walking='Moonwalk'
const clothing='Pressure suit'
const geology='Lunar geology'
const field='Sampling'
const scienceKit='Surface instruments'

export const surface:Library={
  'sample-10072':{
    title:'Rock 10072, the one in your tongs',category:geology,
    plain:[
      'Turn the stone until light skims the broken face. Look for round holes among angular ones. Select Cavity, then Measure and mark two edges of the opening. Try turning the rock with both marks in place.',
      'This basalt had two very different clocks. Its minerals crystallized about 3.6 billion years ago. Cosmic rays left a much shorter record of exposure, about 235 million years. A rock can spend much of its life buried.',
      'The suffix on a museum label matters. The whole rock was 10072,0. A label ending in ,80 refers to one of the pieces cut from it.'
    ],
    technical:[
      tex`Johnson Space Center recorded a mass $m=447\,\mathrm{g}$ and maximum extents $10\times8\times4\,\mathrm{cm}$. Treating that rectangular envelope as an actual volume would give a misleading density.`,
      tex`$$\rho_{\min}=\frac{m}{LWH}=\frac{447}{320}\simeq1.40\,\mathrm{g\,cm^{-3}}$$`,
      tex`Measure places two points on the 3D model. If their positions in metres are $A$ and $B$, the display gives $1000\lVert B-A\rVert$ millimetres in a straight line. The surface distance can be longer.`,
      tex`The irregular outline occupies only part of the box. With consistently oriented faces $(a,b,c)$ the sum of signed tetrahedron volumes is independent of the chosen origin.`,
      tex`$$V=\frac{1}{6}\sum a\cdot (b\times c)$$`,
      tex`For the reconstructed mesh, $V=149.57\,\mathrm{cm^3}$, giving an effective density of $2.99\,\mathrm{g\,cm^{-3}}$. This value depends on the modelled holes. The original stone can have additional pores, and its mineral grains can be denser than the bulk rock.`,
      'The documented sample container was 1004. An exact pickup coordinate for this rock cannot be recovered from the catalogue.'
    ],
    model:'The dimensions and mass come from the catalogue. The pickup spot, broken faces and individual cavities are reconstructed.',
    photo:{...whole,label:'Rock'},alternatives:[plane,crossed],
    sources:[rock,minerals,archive],related:['thin-section','basalt','vesicle','ilmenite','tongs']
  },
  'thin-section':{
    title:'Why do the crystals change colour?',category:geology,
    plain:[
      'Find the long dark stripe that runs down from the upper left. Use it to line up the two views. Switch to Crossed and look just above the dark patch at the lower right. Some pale grains turn blue or pink.',
      'A microscope shines light through a slice of the rock. The first filter lets light vibrate in one direction. The second filter sits at right angles to it and would normally block that light.',
      'Inside many crystals, light splits into two waves that travel at different speeds. When they meet again at the second filter, some colours get through more easily than others. The colours tell us about the crystal and the thickness of the slice.'
    ],
    technical:[
      'The two photographs show thin section 10072,53. Pyroxene, plagioclase and ilmenite are major constituents of this basalt. An opaque grain stays dark in transmitted light. A transparent grain can also go dark between crossed polarisers at the right orientation.',
      tex`For an ideal transparent grain of thickness $t$, let $\Delta n$ be the difference in refractive index for the two allowed vibrations along this viewing direction. The optical path difference is $t\Delta n$. At vacuum wavelength $\lambda$, the phase difference is $2\pi t\Delta n/\lambda$.`,
      tex`Let $\theta$ be the angle between the input polarisation and a vibration direction of the grain. After an ideal crossed analyser, the intensity relative to the incident polarised intensity is`,
      tex`$$\frac{I}{I_0}=\sin^2(2\theta)\sin^2\!\left(\frac{\pi t\Delta n}{\lambda}\right).$$`,
      'Turning the stage through 90° repeats the extinction pattern. White light combines many wavelengths. Identifying a mineral requires other evidence, including grain shape, cleavage and optical behaviour as the stage turns.'
    ],
    model:'These are photographs of a real slice. The game models the parent rock separately. The location of this field of view on the uncut rock is unknown.',
    photo:plane,alternatives:[crossed],sources:[minerals,
      ref('Lunar Sample Atlas, section 10072,53','https://www.lpi.usra.edu/lunar/samples/atlas/thin_section/?mission=Apollo+11&sample=10072&source_id=JSC04294'),
      ref('Raith, Raase and Reinhardt, Guide to Thin Section Microscopy','https://cdn.serc.carleton.edu/files/NAGTWorkshops/mineralogy/thin_section_microscopy.pdf#page=78'),
      ref('Open University, Extinction positions','https://www.open.edu/openlearn/mod/oucontent/view.php?id=9265&section=2.2.4')],
    related:['sample-10072','basalt','ilmenite','olivine']
  },
  basalt:{
    title:'Basalt from a sea of lava',category:geology,
    plain:[
      'The dark plain under your boots was once molten. As that lava cooled, crystals grew into one another. In rock 10072, pyroxene, plagioclase feldspar and the iron-titanium mineral ilmenite share the space.',
      'A thin slice reveals traces of the last liquid to freeze between crystals. Scientists found glass and cristobalite there, and even tiny rods of a mineral called tranquillityite.'
    ],
    technical:[
      'One published mineral count for 10072 assigned 51% to pyroxene, 22.5% to plagioclase and 13.2% to ilmenite. Another counted 22.1% ilmenite. Different cuts and counting methods sample different portions of a heterogeneous rock.',
      tex`A section count estimates a volume fraction $f_i\approx N_i/N$, with $N_i$ hits on mineral $i$ out of $N$ evenly sampled points. To predict a mass fraction $w_i$, use the mineral densities $\rho_i$.`,
      tex`$$w_i=\frac{f_i\rho_i}{\sum_j f_j\rho_j}$$`,
      'High-K is a relative term within the Apollo 11 basalt suite. Some analyses give only about 0.3% potassium oxide by mass.'
    ],
    model:'The shader generates grain-scale relief and highlights. It has no mineral-by-mineral map of the specimen.',
    photo:chip,sources:[minerals,rock],related:['sample-10072','thin-section','mare','ilmenite','olivine']
  },
  vesicle:{
    title:'Bubbles preserved in stone',category:geology,
    plain:[
      'When gas comes out of a melt, it can leave round bubbles. A bubble frozen into lava leaves a hollow called a vesicle. In an irregular cavity, or vug, crystals sometimes grew out into the open space.',
      'Try turning the inspection light across a pit. A shadow that changes side as the light moves helps distinguish a hole from a dark crystal.'
    ],
    technical:[
      'The compendium describes many cavities 1–3 mm across. A binocular examination of split 10072,80 records some up to 1 cm and roughly 40% cavity coverage on the surfaces examined.',
      tex`For a spherical bubble of diameter $d$, $V=\pi d^3/6$. At 1 and 3 mm, the volumes are 0.52 and 14.1 cubic millimetres. A threefold increase in diameter produces a 27-fold increase in volume.`,
      'Visible surface coverage on a broken fragment is a biased sample. Recovering three-dimensional porosity requires additional sections or an independent volume measurement.'
    ],
    model:'Large cavities cut into the procedural mesh. Finer pitting changes the way light reflects.',
    photo:chip,sources:[minerals,rock],related:['sample-10072','scoria','basalt']
  },
  scoria:{
    title:'Does this look like scoria?',category:geology,
    plain:[
      'On Earth, fountains of lava can toss out frothy, often glassy fragments called scoria. A piece of lunar basalt full of holes may look familiar to anyone who has walked on a cinder cone.',
      'The holes alone tell only part of the story. For 10072, the interlocking crystals and chemical analyses support the catalogue name vesicular basalt. The exact way that particular fragment left its parent rock is uncertain.'
    ],
    technical:[
      tex`Call the pore volume fraction $\phi$ and solid grain density $\rho_s$. For negligible mass in the pores the bulk density is`,
      tex`$$\rho_b=(1-\phi)\rho_s$$`,
      tex`For an illustrative material with $\rho_s=3.0\,\mathrm{g\,cm^{-3}}$ and $\phi=0.25$, the bulk density is $2.25\,\mathrm{g\,cm^{-3}}$. This is a worked example. The view through the tongs cannot measure either quantity.`
    ],
    photo:plate(10072,1,'S76-22599','Broken face','The fresh break on lunar basalt 10072,80 is about 5 cm across. Find a round cavity, then one with flat crystal faces. The distinction is easier to see on a break than on the weathered exterior.'),
    sources:[ref('USGS Volcano Hazards Program, cinder cones','https://volcanoes.usgs.gov/vsc/glossary/cinder_cone.html'),minerals,rock],
    related:['vesicle','basalt','sample-10072']
  },
  ilmenite:{
    title:'Ilmenite, an iron and titanium oxide',category:geology,
    plain:[
      'Some of the darkest grains in a cut face of this basalt are ilmenite. Crystals that grew freely inside cavities even preserve tiny steps left by successive layers of growth.',
      'A flash of reflected light is a clue. To identify the grain, a geologist can measure its chemistry and examine how it reflects light under a microscope.'
    ],
    technical:[
      tex`Ideal ilmenite is $\mathrm{FeTiO_3}$. One mole contains one mole each of iron and titanium, and three moles of oxygen atoms. Approximate atomic masses give the titanium fraction`,
      tex`$$w_{\mathrm{Ti}}=\frac{47.87}{55.85+47.87+3(16.00)}\simeq0.316$$`,
      tex`So 1 g of pure, ideal ilmenite would contain about 316 mg of titanium. Analyses of the entire rock often express titanium as equivalent $\mathrm{TiO_2}$. Other titanium-bearing phases, including armalcolite, also contribute.`
    ],
    photo:plate(12022,2,'S70-24742','Reflected','Look for the long, bright plates of ilmenite in reflected light. Apollo 12 sample 12022,10, a 1 cm field.'),
    alternatives:[plate(12022,3,'S70-49455','Transmitted','In transmitted light, opaque grains look black. This is a closer view of a different slice from the same Apollo 12 basalt, 12022,9. The field spans 2.6 mm.')],
    sources:[minerals,chemistry,sample(12022)],related:['basalt','sample-10072','olivine']
  },
  olivine:{
    title:'A rare grain inside 10072',category:geology,
    plain:[
      'An early description of rock 10072 put olivine in the rock’s name. Later counts found hardly any. Why give such a small grain attention? Some crystals trap tiny drops of magma and keep a record of the liquid they grew in.',
      'The abundant crystals in this sample are pyroxene, plagioclase and ilmenite. No coloured speck on the game rock is a confirmed olivine grain.'
    ],
    technical:[
      tex`Olivine commonly ranges between magnesium-rich forsterite $\mathrm{Mg_2SiO_4}$ and iron-rich fayalite $\mathrm{Fe_2SiO_4}$. Its forsterite number uses molar cation abundances $n$.`,
      tex`$$\mathrm{Fo}=100\,\frac{n_{\mathrm{Mg}}}{n_{\mathrm{Mg}}+n_{\mathrm{Fe^{2+}}}}$$`,
      'A grain with four Mg ions per ferrous iron ion is Fo80. That ratio describes the composition of one mineral. The amount of olivine in the whole rock is a separate measurement, reported from traces to roughly 1% in 10072.'
    ],
    photo:plate(12002,3,'S70-16778','Partly crossed','The olivine at the centre trapped three small drops of melt. Apollo 12 basalt 12002 has a clearer example than 10072. The field is 2.6 mm wide.'),
    alternatives:[plate(12002,3,'S70-16779','Fully crossed','With the polarisers crossed, look for the three dark inclusions in the pale crystal at the centre. The same 2.6 mm field of Apollo 12 sample 12002.')],
    sources:[minerals,chemistry,sample(12002)],related:['basalt','ilmenite','sample-10072']
  },
  breccia:{
    title:'Broken rock cemented by impact',category:geology,
    plain:[
      'Look for fragments with their own edges inside a larger rock. In a breccia, separate pieces were broken, mixed and bound together. A fresh break through one fragment may reveal an even older generation of fragments inside it.',
      'Apollo 11 brought home a striking example, 10048. An impact bound lunar soil into a rock with a glassy matrix. Even gases implanted by the solar wind survived.'
    ],
    technical:[
      tex`Sample 10048 measured about 13 cm end to end. A published bulk density is $2.45\,\mathrm{g\,cm^{-3}}$. A representative $10\,\mathrm{cm^3}$ chip at that density would have mass $m=\rho V=24.5\,\mathrm{g}$.`,
      'A petrographic description places glass at roughly half of the matrix. That proportion applies to material between the clasts. Estimating glass in the entire rock would require the matrix fraction and any glass included in the clasts.'
    ],
    model:'The pickup sequence uses 10072. Sample 10048 is an example from the wider Apollo 11 collection.',
    photo:plate(10048,1,'S69-45678','Whole rock','Apollo 11 breccia 10048 before it was broken for study. It measures 13 cm across.'),
    alternatives:[plate(10048,2,'S70-49472','Thin section','Light passes through the basalt fragments and an orange bead near the lower right of section 10048,33. The dark material between them is very fine. The field spans 2.5 mm.')],
    sources:[sample(10048),teaching],related:['regolith','anorthosite','solar-wind','basalt']
  },
  anorthosite:{
    title:'A clue from a distant white highland',category:geology,
    plain:[
      'Look at the dark plain around Eagle. Among the tiny chips collected here, scientists found bright flecks made almost entirely of plagioclase feldspar. Impacts could have thrown them here from the highlands.',
      'Those chips helped inspire a remarkable idea. As a deep ocean of lunar magma cooled, light crystals floated to the top and gathered into a pale crust. Later missions brought back much larger pieces of that crust.'
    ],
    technical:[
      tex`The calcium-rich end member of plagioclase is anorthite, $\mathrm{CaAl_2Si_2O_8}$. Anorthosite is a rock composed overwhelmingly of plagioclase. Individual feldspar crystals also occur in basalt.`,
      tex`For a fully immersed crystal of volume $V$, the upward buoyant force less weight is $F=(\rho_{\rm melt}-\rho_{\rm crystal})Vg$. At a density contrast of $100\,\mathrm{kg\,m^{-3}}$, a cubic centimetre has an excess upward force of about $0.16\,\mathrm{mN}$ in lunar gravity.`,
      'This illustrates the sign of the effect. Rise speed and the formation of layers also depend on melt viscosity, convection and how crystals interact.'
    ],
    photo:plate(10084,2,'10084-anorthosite','Fragment','A thin section of an anorthosite fragment recovered from Apollo 11 soil. The scale bar spans 200 micrometres.','Wood and colleagues, 1970 · Lunar Sample Compendium, fig. 4'),
    sources:[teaching,soil,chemistry],related:['mare','breccia','regolith']
  },
  mare:{
    title:'The Sea of Tranquility',category:geology,
    plain:[
      'From Earth the broad, dark plains on the Moon look like seas. That old name survives in the Latin word mare. At Tranquility Base the plain is volcanic rock under a layer of crushed debris.',
      'An orbiting camera can measure slopes by seeing the same hillside from two directions. Once you can see the individual pebbles, you are looking at a much finer scale than the orbital survey can resolve.'
    ],
    technical:[
      tex`The terrain origin is near $0.67416^\circ$ north, $23.47314^\circ$ east. West is positive $x$ and north positive $z$. At lunar radius $R=1{,}737{,}400\,\mathrm m$, a small longitude increment $\Delta\lambda$ in radians at latitude $\varphi$ spans`,
      tex`$$\Delta x\simeq-R\cos\varphi\,\Delta\lambda$$`,
      'At this latitude, 0.001° east is about 30.3 m, or about 15 spacings in the 2 m elevation grid. Sample spacing describes the grid. It gives no guarantee of two-metre positional accuracy for a particular rock.'
    ],
    model:'The central terrain uses interpolated LROC heights. The larger rocks and twelve craters near Eagle follow a map made from the crew’s photographs. Other small craters, pebbles and the roughness of the ground are procedural.',
    photo:frame(5847,'The surface through the commander’s window after landing.'),
    sources:[survey,site,teaching],related:['little-west','regolith','basalt']
  },
  'little-west':{
    title:'A quick trip to Little West',category:geology,
    plain:[
      'After setting up the experiments, the commander hurried east to a crater the crew had flown over on approach. From the rim he photographed fractured blocks down in the bowl. Then he turned back toward Eagle.',
      'The whole excursion took about three minutes and fifteen seconds. With only two people outside, a short detour put one of them a long way from help.'
    ],
    technical:[
      tex`The journal estimates about 120 m out and back in 195 s, including photography. The average over the entire interval was $120/195\simeq0.62\,\mathrm{m\,s^{-1}}$. At a moving speed of $1\,\mathrm{m\,s^{-1}}$ there would have been about 75 seconds for stops.`,
      tex`Sampling the game’s elevation grid around the site gives a low point about 70 m east and 8 m north of the reference landing point, roughly 4.7 m below it. A rim visit is shorter than a walk to the centre. The height relative to the landing site differs from rim-to-floor depth.`
    ],
    model:'The height field contains the crater, without its individual blocks. The run comes after the reflector, and you can leave it out by walking to the sample table. The turn of the camera between pictures is an estimate. It is skipped if a manual landing leaves the crater very near or far away.',
    photo:frame(5955,'Fractured blocks on the floor of Little West, seen from the rim.'),
    sources:[closeout,archive,site,survey],related:['mare','jump','footprint']
  },
  regolith:{
    title:'The loose layer beneath the boots',category:geology,
    plain:[
      'Regolith is the broken material above solid rock. Here it includes fine powder, shards of glass, chips of basalt and large blocks. Repeated impacts smash, mix and sometimes melt the grains.',
      'Under a boot, the grains pack together. Angular edges catch and tiny contact forces help the walls of a tread mark hold their shape even in dry soil.'
    ],
    technical:[
      tex`One useful starting point for shear failure is $\tau_f=c+\sigma_n\tan\phi$. Here $\tau_f$ is shear strength, $c$ is apparent cohesion, $\sigma_n$ is the compressive stress normal to a plane and $\phi$ is the friction angle.`,
      tex`For an illustrative $c=0.2\,\mathrm{kPa}$, $\sigma_n=4\,\mathrm{kPa}$ and $\phi=35^\circ$, the strength is about $3.0\,\mathrm{kPa}$. A surface crust and a compact layer below it can have quite different values. A photograph alone cannot determine these parameters.`
    ],
    model:'The game gives nearby pebbles their own shapes and traces sunlight over smaller clods. A step can leave a mark. The game does not calculate the forces between individual grains.',
    photo:soilView,sources:[soil,science('Soil Mechanics Investigation',86),mobility],related:['grain-size','footprint','drive-core','dust']
  },
  'grain-size':{
    title:'How fine was the lunar soil?',category:geology,
    plain:[
      'Even a small pinch can contain both rock fragments and dust fine enough to work into a seam. Some grains are clusters welded by tiny impact melts. Those clusters are called agglutinates.',
      'In Apollo 11 soil 10084 the reported average grain size was about 51 micrometres. About fourteen percent of the material was finer than ten micrometres.'
    ],
    technical:[
      tex`For ideal spheres of diameter $d$, surface area per unit volume is $A/V=6/d$. At $d=51\,\mu\mathrm{m}$ this is about $118{,}000\,\mathrm{m^{-1}}$. At $10\,\mu\mathrm{m}$ it is $600{,}000\,\mathrm{m^{-1}}$.`,
      'Dividing a fixed amount of material into smaller grains creates much more surface for contact and adsorption. Real fragments have jagged edges, pores and a distribution of sizes. Counting grains, weighing a sieved fraction and measuring a median diameter answer different questions.'
    ],
    model:'The particles visible in flight represent groups of grains enlarged for visibility.',
    photo:plate(10084,2,'S69-54827','Clusters','Small impacts melted grains together into these irregular glassy clusters. Compare each cluster with the 1 mm scale bar.'),
    alternatives:[plate(10084,2,'10084-size','Size chart','Apollo 11 soil 10084. The grains get finer from left to right. The vertical axis shows the cumulative percentage of the sample.','Basu and colleagues, 2001 · Lunar Sample Compendium, fig. 6')],
    sources:[soil,science('Preliminary examination of lunar samples',105)],related:['regolith','dust','glove']
  },
  'lunar-gravity':{
    title:'Lighter to lift, still hard to stop',category:walking,
    plain:[
      'A box that needs two hands on Earth might feel easy to lift here. Start it swinging and its mass still resists every push. You also have less weight pressing your overshoes against the soil.',
      'Watch the pilot carry an experiment in each hand. Keeping the two loads close to balance helps keep the combined centre of mass over the boots.'
    ],
    technical:[
      tex`At the mean lunar radius $R=1{,}737{,}400\,\mathrm m$, the central field uses the lunar gravitational parameter $\mu=4.9028\times10^{12}\,\mathrm{m^3\,s^{-2}}$.`,
      tex`$$g=\frac{\mu}{R^2}\simeq1.6242\,\mathrm{m\,s^{-2}}$$`,
      tex`A 20 kg load weighs about 32.5 N here. Changing its horizontal velocity by $0.5\,\mathrm{m\,s^{-1}}$ still requires an impulse $J=m\Delta v=10\,\mathrm{N\,s}$, just as on Earth.`
    ],
    model:'Surface motion uses constant local gravity. The visual carrying poses omit full coupled dynamics of the body and loads.',
    photo:frame(5942,'Carrying the seismic package on the left and the reflector on the right.'),
    sources:[acceleration,closeout,archive],related:['jump','pallet','footpad']
  },
  jump:{
    title:'A second and a half in the air',category:walking,
    plain:[
      'Jump on open ground and watch the shadow separate from your boots. The push ends when the boots leave the surface. You can tuck your knees in flight, but you need the ground again to push yourself in a new direction.',
      'Take off while moving and the same push carries you forward. On a slope, the next patch of soil may meet your feet sooner or later.'
    ],
    technical:[
      tex`For vertical takeoff speed $v_0$ and time $t$, height above takeoff is $y=v_0t-gt^2/2$. Peak height $h$ and flight time $T$ back to the same elevation follow from`,
      tex`$$h=\frac{v_0^2}{2g},\qquad T=\frac{2v_0}{g}$$`,
      tex`At $v_0=1.23\,\mathrm{m\,s^{-1}}$, this gives 0.466 m and 1.515 s on the Moon. The same launch speed on Earth gives about 7.7 cm and 0.25 s. A real astronaut’s launch speed depends on suit stiffness, strength and posture.`,
      tex`Use the launch-day commander’s 172 lb and a nominal 183 lb suit and life support system as a reference. At $161\,\mathrm{kg}$ the vertical kinetic energy is $mv_0^2/2=122\,\mathrm{J}$. At an assumed 25% efficiency that costs about $487\,\mathrm{J}$ of metabolic work. Carrying a sample box raises the cost.`
    ],
    model:'The astronaut dips and pushes against the ground for 0.433 seconds before takeoff. The game sets the launch speed and follows the flight until the boots reach the local terrain.',
    photo:{file:'surface-as16-113-18339.jpg',credit:'NASA · AS16-113-18339',url:'https://apollojournals.org/alsj/a16/AS16-113-18339.jpg',
      caption:'Look at the gap between the boots and their shadow. The Apollo 16 crew photographed this jump at Descartes in 1972.'},
    sources:[acceleration,mobility,crewWeight,kit,ref('NASA, jumping salute on Apollo 16','https://science.nasa.gov/resource/jumping-salute/')],related:['lunar-gravity','heel','dust','suit','plss']
  },
  ejecta:{
    title:'Dust in the landing plume',category:geology,
    plain:[
      'At forty feet the pilot called out dust. Look beyond Eagle’s pads for thin grey streaks racing across the ground. The engine supplied the gas that pushed loose soil sideways. Once beyond that gas, grains followed low arcs in the Moon’s gravity.',
      'Try following a rock through the streaks. The commander needed a fixed point like that to judge sideways drift. It became harder to decide how much motion belonged to the lander and how much to the soil.',
      'When the engine stopped, the middle cleared first. The grains already moving kept going. The crew saw no cloud hanging over the landing site.'
    ],
    technical:[
      tex`Photographs suggest an effective upper angle near $2.6^\circ$. A grain moving horizontally at $v$ m/s for $t$ seconds travels $x=vt$. For lunar gravity $g=1.624\,\mathrm{m/s^2}$, its height above a flat bed is`,
      tex`$$z=x\tan(2.6^\circ)-\tfrac12g t^2.$$`,
      tex`At $v=20\,\mathrm{m/s}$ and $x=5\,\mathrm m$, this gives about 17.6 cm. A slower grain takes longer to cover the same distance, giving gravity longer to pull it back down.`,
      tex`For each size and speed, let $\dot M$ be the mass per second still crossing a circle of radius $r$. Its mass per unit ground area is $\Sigma=\dot M/(2\pi r v)$ in $\mathrm{kg/m^2}$. For spheres with diameter $d$ and density $\rho_s$ the vertical optical depth and direct transmission are`,
      tex`$$\tau=\sum_i\frac{3\Sigma_i}{2\rho_s d_i},\qquad T=e^{-\tau}.$$`,
      tex`At 12.2 m pad clearance in the guided descent, the strongest ring lies about 7.1 m from the exhaust axis. Its $33\,\mathrm{g/m^2}$ gives $\tau\approx0.90$, or 41% direct transmission looking straight down. The selected sightline includes terrain occlusion, streaks and viewing angle. Light scattered towards you can still brighten the ground.`
    ],
    model:'These estimates use eight soil sizes from 3.85 to 707 micrometres and 32 release rings. The readings give total soil lifted per second, mean speed by mass and the ring of greatest vertical optical depth before streaks. Apollo 11 did not measure the lifted mass. The flow law draws on other landings.',
    photo:frame(5918,'Streaks in the soil beside Eagle’s north footpad after the exhaust swept past.'),
    sources:[ref('Lunar Surface Journal, the forty-foot call and debriefing',journal+'a11.landing.html#1024517'),
      science('Crew observations, pp. 35–36',33),ref('Immer, Lane, Metzger and Clements, dust angles and concentrations','https://arxiv.org/pdf/2104.07669#page=6'),
      ref('Lane and Metzger, estimates of speed and erosion rate','https://arxiv.org/pdf/1503.00154#page=10'),soil,archive],
    related:['descent-engine','regolith','grain-size','dust','lunar-landing','ascent-engine']
  },
  dust:{
    title:'Why the dust falls so quickly',category:walking,
    plain:[
      'A scuff sends grains out in a fan. With almost no gas around them to keep them aloft, the grains follow arcs and drop back to the soil. The low gravity stretches the flight, but there is no breeze to carry a billowing cloud away.',
      'A grain flicked at 0.9 metres per second and 30 degrees travels about 43 cm, rising just 6 cm. Half a second later it is back on level ground. Steeper ground can stop it much sooner.',
      'The descending lander had its own source of gas. Near the surface the exhaust swept loose material outward in a low sheet, making the ground harder to see.'
    ],
    technical:[
      tex`For a grain leaving and returning to the same elevation, the flight time is $T=2v_y/g$ and the horizontal range is $R=v_xT$. With $v_y=0.4$ and $v_x=1.0\,\mathrm{m\,s^{-1}}$, both the time in seconds and range in metres are about 0.49.`,
      tex`For an illustrative cloud, a 100° arc at radius 30 cm, 5 cm thick and 6 cm high, holds $V=r\theta\,d\,h\approx1.57$ litres. A mass of 0.45 g inside it would give $m/V\approx0.29\,\mathrm{kg\,m^{-3}}$, occupying less than 0.01% of the volume as solid grains. Both the concentration and shape change within a fraction of a second. Apollo 11 did not measure a mass per step.`,
      'The equations describe free flight after the impulse. Grains still inside a jet can accelerate in the gas. Local slopes, collisions and electrostatic forces can all change a landing point.'
    ],
    model:'Contact speed, penetration and work limit each scuff. Up to 320 weighted parcels carry eight size classes and larger clumps. The game follows each arc until it meets the ground, a boot, a shin or a footpad. The speed distribution and clumping are estimates. The engine sheet uses a separate approximation.',
    photo:frame(5921,'The ground beneath the descent stage, photographed to document the effects of exhaust.'),
    sources:[science('Crew observations',35),mobility,ref('Lunar module camera, scuff during the first sample',journal+'a11contingency16mm.mp4'),archive,acceleration],
    related:['residue','grain-size','footprint','dust-detector','jump','ejecta']
  },
  residue:{
    title:'Where did the dust stick?',category:walking,
    plain:[
      'Follow the tread from the soil up the side of a boot. The crew reported that fine particles adhered to the boots. Freshly disturbed ground could appear much darker than the untouched surface.',
      'Walking brings soil to the lower legs. Sampling brings dusty metal, bags and gloves into contact. Try walking away from Eagle, then compare the commander’s boots with the pilot’s. A hardware reading stays at zero until something transfers material to it.'
    ],
    technical:[
      tex`For spherical grains of diameter $d$ and density $\rho$, projected area per unit mass is $K=3/(2\rho d)$. For the same mass, particles ten times finer can cover ten times more area. The soil here has several size fractions and may arrive in clumps.`,
      tex`If each arrival independently covers a random part of area $A$, the mean fraction covered is $f=1-\exp(-Km/A)$. Real tread edges and fabric folds collect unevenly. The surface shader uses local coordinates, roughness and varying coverage to retain these patterns when the wearer turns.`,
      'The mass balance includes direct transfers at the sole, launches, parcels still in flight, material settling back onto the ground and material retained by equipment and clothing.'
    ],
    model:'The readings are estimates in milligrams. Each boot and glove has a separate history. Capture and rubbing rates are assumptions. The model omits electrostatic charging, cabin contamination and individual fibres.',
    photo:frame(5903,'Look at the difference between the lower legs of the suit and its bright upper layers.'),
    sources:[report('Surface characteristics',204),science('Soil mechanics investigation',93),ref('Basu et al., grain size in soil 10084','https://www.lpi.usra.edu/meetings/lpsc2000/pdf/1306.pdf#page=1'),soil],
    related:['overshoe','dust','glove','drive-core']
  },
  eva:{
    title:'Two people outside Eagle',category:walking,
    plain:[
      'EVA means extravehicular activity. With Eagle depressurized, the commander backed out first while the pilot watched the backpack clear the hatch. A camera on the lander let people on Earth follow the descent down the ladder.',
      'Their jobs overlapped. One could aim the reflector while the other worked on the seismometer. Later the pilot drove the cores while the commander helped with the samples. The third crew member remained in orbit aboard Columbia.'
    ],
    technical:[
      'The official hatch-open interval runs from mission time 109 h 07 min 33 s to 111 h 39 min 13 s. The elapsed time was 9,100 seconds. It includes passage through the hatch and equipment transfer.',
      tex`The mission summary lists 21.55 kg returned. The five contributions here total $1.011267+14.633566+0.0534+0.0448+0.447=16.190033\,\mathrm{kg}$. The bulk sample accounts for most of the difference between the first pocketful and the final load.`
    ],
    model:'You start as the commander. On the ground you can also walk the pilot. The route compresses the EVA and includes about 75% of the historical returned mass. Several documented specimens and photographs are outside this reconstruction. Aldrin dropped a small packet near Eagle at about 111:37. It carried the Apollo 1 patch, medals, a message disk and an olive branch, and the route does not show it.',
    photo:frame(5863,'The pilot backing out. The backpack has almost cleared the opening.'),
    sources:[timeline,total,steps,closeout],related:['ladder','contingency','suit','pallet','tv-broadcast','plaque-call']
  },
  ladder:{
    title:'Why the last step was a jump',category:walking,
    plain:[
      'The ladder ended above the footpad so the landing strut had room to compress. Eagle settled gently and left a sizeable gap. Before stepping onto the soil the commander made sure he could get back up.',
      'Keep a hand on the rail. The commander first tested the surface with the left boot, leaving the right one on the pad until he was ready to shift his weight.'
    ],
    technical:[
      tex`The ladder has nine treads. The recorded rise was nine inches, or $0.2286\,\mathrm m$. The model uses a horizontal offset of $0.1362\,\mathrm m$ per tread, so the rails slope about $\tan^{-1}(0.1362/0.2286)=30.8^\circ$ from vertical.`,
      tex`A free jump through 0.60 m would require a takeoff speed $v=\sqrt{2gh}\simeq1.40\,\mathrm{m\,s^{-1}}$. Tucking the legs and pulling on a handrail reduce how far the whole body has to rise.`
    ],
    model:'The ladder and boots share the lander frame. The game stages the handholds and return check separately from free jumps.',
    photo:frame(5868,'The pilot on the bottom rung, photographed by the commander.'),
    sources:[landingGear,steps,archive,ref('NASA, Apollo Lunar Lander, ladder spacing, p. 6',
      'https://www.nasa.gov/wp-content/uploads/2023/12/ochmo-tb-022-apollo-lunar-lander.pdf#page=6')],related:['footpad','footprint','jump']
  },
  footpad:{
    title:'A wide shoe for the lander',category:walking,
    plain:[
      'The landing legs end in wide, shallow dishes. A larger contact area shares the load among more soil grains. A photograph of the rim can be deceptive because only part of the curved base touches the ground.',
      'From the ladder the commander estimated that the pads had sunk an inch or two. Look at the photograph of the east pad and compare the disturbed soil with the almost untouched ground nearby.'
    ],
    technical:[
      tex`With a representative landed mass $m=7{,}250\,\mathrm{kg}$, four equally loaded pads and lunar gravity, the static load per leg is about $mg/4=2.94\,\mathrm{kN}$. For circular contact of radius $r$, the nominal pressure is`,
      tex`$$p=\frac{mg}{4\pi r^2}$$`,
      tex`Using the whole $0.475\,\mathrm m$ outer radius gives about 4.2 kPa. Using a $0.29\,\mathrm m$ contact patch gives about 11 kPa. The actual patches depend on sinkage, soil strength, slope and the dynamics of touchdown.`
    ],
    model:'The feet follow local ground heights. Soil stress and deformation under the entire dish are estimated only in this example.',
    photo:frame(5926,'The east landing pad and soil alongside the rim.'),
    sources:[landingGear,steps,archive,science('Soil Mechanics Investigation',99)],related:['ladder','regolith','lunar-gravity']
  },
  footprint:{
    title:'Whose print is in the photograph?',category:walking,
    plain:[
      'The famous close-up was a soil experiment. The pilot photographed a clean patch, pressed his boot into it, then photographed the impression from two positions. The commander had first touched the ground about an hour earlier.',
      'When you move away from the ladder, the game camera returns to the mark left by your own first step. Look at how the ribs shorten around the rounded ends.'
    ],
    technical:[
      'The surface journal reconstructs firm left-boot contact at 109 h 24 min 17 s and the famous transmission six seconds later. Published times differ slightly. The soil experiment appears near 110 h 25 min in the journal.',
      tex`For two semicircular ends of radius $r$ joined by a straight section of length $l$, the envelope area is $A=\pi r^2+2rl$. With $r=0.0762\,\mathrm m$ and $l=0.1778\,\mathrm m$, this gives about $0.0453\,\mathrm{m^2}$. The tread ribs occupy a smaller area.`
    ],
    model:'The soles measure 33.0 by 15.2 cm in the game. The ribs are 29.2 mm apart. The game estimates depth from the load on each boot and limits it to the 3 to 30 mm range reported in fine soil. The first print is a reconstruction.',
    photo:print,sources:[steps,mobility,archive,shoes,ref('NASA SP-214, figure 3-12 and surrounding text','https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/as11psr.pdf#page=57')],related:['overshoe','heel','regolith','dust']
  },
  heel:{
    title:'From a careful step to a lope',category:walking,
    plain:[
      'At a walk, watch a heel stay in one spot while the hips move past it. As the pilot speeds up, the boots spend less of each cycle on the surface. The suit and backpack make a sudden turn awkward.',
      'The space between consecutive left and right prints is a step. The distance from one left print to the next left print is a stride.'
    ],
    technical:[
      tex`A later Apollo 16 traverse covered 297 ft in 99 s, averaging $0.9144\,\mathrm{m\,s^{-1}}$. Its mean 4.56 ft stride is 1.390 m. At that speed the step frequency is`,
      tex`$$f_{\rm step}=\frac{2v}{L_{\rm stride}}\simeq1.32\,\mathrm{s^{-1}}$$`,
      'At a slower 0.42 m/s, an Apollo film study gives a 0.391 m step and both boots supporting the body 40% of the time. The game follows that pattern. A lope at 1.04 m/s, the fastest Apollo 11 run measured, takes a 0.71 m step about every 0.68 s, with both boots off the ground for about 0.31 s between footfalls.'
    ],
    model:'The walking model uses filmed working steps and a later traverse. The animated joints use a reduced OpenSim skeleton and interpolated gait curves. They do not reproduce an individual’s recorded stride.',
    photo:frame(5945,'The reflector rests on end while the pilot carries the other package farther out.'),
    sources:[ntrs('Apollo 16 Time and Motion Study, walking traverse',19730008098,67),mobility,
      ref('Stance and Gait Analysis of Apollo Astronauts on the Moon','https://pmc.ncbi.nlm.nih.gov/articles/PMC13047954/'),
      ref('The Apollo Number: Space Suits, Self-Support, and the Walk-Run Transition, table S1','https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0006614'),
      ref('OpenSim, Rajagopal musculoskeletal reference model','https://github.com/opensim-org/opensim-models/tree/master/Models/Rajagopal')],
    related:['lunar-gaits','footprint','jump','overshoe','pallet']
  },
  'lunar-gaits':{
    title:'How Moon walking changed from mission to mission',category:walking,
    plain:[
      'For much of Apollo 11 the two astronauts walked flat-footed, one foot in front of the other. When one of them hurried out to Little West crater he loped, with both feet leaving the ground between steps.',
      'Later crews found their own styles. Many loped. Others used a skip in which the same foot always stayed in front, a little like a horse at a canter. On Apollo 16 the commander mostly walked while his partner skipped, and both used about the same energy.',
      'A two-footed kangaroo hop was tried on Apollo 11. It worked, but moving forward was easier one foot at a time. On Apollo 17 the crew did use it to come down a steep hill.',
      'Low gravity was only part of the reason. The pressurized suits were stiff at the knees and hips, so a springy gait that bends them less was easier.'
    ],
    technical:[
      tex`The Apollo 16 time and motion study found an average of about 35 strides per minute on the first moonwalk and more than 40 on the next two. The walk covered more than 4 ft per stride and the hop generally less than 3 ft.`,
      tex`In one filmed stretch of that canter, successive steps of 0.20 ft and 1.98 ft alternated. The trailing foot landed close behind the leading one.`,
      tex`Between footfalls both boots are off the ground for a time $t$, and the body rises $h=g_Mt^2/8$. With $g_M=1.62\,\mathrm{m\,s^{-2}}$ and $t=0.32\,\mathrm s$ this gives about 21 mm. On Earth the same time aloft would need a rise of about 126 mm.`
    ],
    model:'The game walks and lopes. The skip is described here and is not playable, because it belongs to later missions. The step rate follows the Apollo 16 study. The time aloft is an estimate, since none of these sources measured it.',
    photo:frame(5945,'The reflector rests on end while the pilot carries the other package farther out.'),
    sources:[ref('Lunar Surface Journal, gaits','https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.gaits.html'),mobility,
      ntrs('Apollo 16 Time and Motion Study, types of mobility',19730008098,14),
      ref('Carr and McGee, The Apollo Number: Space Suits, Self-Support, and the Walk-Run Transition','https://pmc.ncbi.nlm.nih.gov/articles/PMC2719915')],
    related:['heel','jump','suit','little-west']
  },
  overshoe:{
    title:'Two boots on each foot',category:clothing,
    plain:[
      'The pressure suit already had feet. For a moonwalk the crew added protective overshoes. A woven metal outer layer guarded against abrasion, and a ribbed silicone rubber sole helped with traction, insulation and sideways stiffness.',
      'This explains a puzzle in museums. The pressure garment that returned to Earth shows a different sole from the one in the famous lunar photograph. The outer boots were left on the Moon.'
    ],
    technical:[
      tex`The medium overboot reference is $13\times6$ inches, or $330.2\times152.4$ mm. With the rounded outline, a single foot supporting a 161 kg crew-and-suit combination under static conditions has an average envelope pressure of roughly`,
      tex`$$p\simeq\frac{161\times1.624}{0.0453}\simeq5.77\,\mathrm{kPa}$$`,
      'Each raised rib concentrates pressure into a smaller patch. The force rises and falls during a step, and load shifts between the boots.'
    ],
    model:'Move the ankle slider toward 45° to lean the cuff forward. The tongue folds while the tread stays planted. The sole and footprint use the same dimensions. The fit, fabric folds and range of motion are estimates.',
    photo:print,sources:[shoes,protection,
      ntrs('NASA, lunar overshoe construction, figure 6',19870017974,23),
      ref('ILC, Apollo Space Suit, lunar boots','https://www.asme.org/wwwasmeorg/media/resourcefiles/aboutasme/who%20we%20are/engineering%20history/landmarks/apollobr.pdf#page=8'),
      crewWeight,kit,ref('Lunar Surface Journal, the commander’s flown suit',journal+'A11NAAFlownSuit.html')],
    related:['footprint','heel','suit','residue']
  },
  suit:{
    title:'Moving inside a pressure garment',category:clothing,
    plain:[
      'The smooth white covering hides several jobs. A coated fabric bladder held the oxygen. A restraint layer kept it from ballooning. Insulation and a tough white outer cloth protected the pressure garment.',
      'Look for a seam running down the back and around the seat. A long zipper under that strip went between the legs and closed at the front. Patches of woven metal behind the pack took the rubbing as the wearer moved.',
      'Bending an inflated joint takes work. Bellows helped the elbows and knees flex. A water-cooled garment underneath carried heat away while the crew worked. In the pressurized spacecraft the crew could change into light coveralls for long stretches.'
    ],
    technical:[
      tex`The A7L pressure garment operated at a differential pressure of $3.75\pm0.25\,\mathrm{psi}$, or $25.9\pm1.7\,\mathrm{kPa}$. In vacuum the gauge reading is essentially the absolute pressure inside. Across an effective area $A=100\,\mathrm{cm^2}$ the nominal load is $\Delta p A\simeq259\,\mathrm N$.`,
      tex`A bend that changes enclosed volume by $\Delta V$ has a pressure-work scale $|W|\simeq\Delta p\,|\Delta V|$. A 100 cubic centimetre change corresponds to about 2.59 J. Rubber bellows kept joint volume nearly constant. Restraint cords carried the axial load, and fabric friction still resisted motion.`
    ],
    model:'A single outer cover wraps the moving pressure restraint. The sleeves and trouser legs share their seam points with the torso. Watch the fabric gather at the hips on the ladder. The cut, stiffness and folds are estimates. The model omits the enclosed gas dynamics and individual muscle forces.',
    photo:outfit,sources:[ntrs('Apollo experience report, NASA TN D-8093, table II',19760003073,17),kit,garment,ref('NASA, flown A7L zipper covers, hip seams and pockets','https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html'),ref('Lunar Surface Journal, suit convolutes','https://apollojournals.org/alsj/alsj-SuitConvolutes.html')],
    related:['glove','helmet','plss','overshoe']
  },
  helmet:{
    title:'The gold visor and the clear helmet',category:clothing,
    plain:[
      'The clear bubble closed the pressure suit. For the moonwalk the crew fitted another assembly over it with protective and sun visors. Raising the dark visor to look into shadow left the pressure seal intact.',
      'A thin gold coating helped control light and heat. Look carefully at the curved reflection in the visor. The person taking the picture is in the picture too.',
      'From inside, reflections could hide detail. The pilot reported seeing light from Eagle and his own face as he entered shadow. Try both helmet views as the astronauts pass the still camera between them.'
    ],
    technical:[
      tex`For an incoming unit ray $\mathbf i$ and outward unit surface normal $\mathbf n$, the specular reflection direction is`,
      tex`$$\mathbf r=\mathbf i-2(\mathbf i\cdot\mathbf n)\mathbf n$$`,
      'A local surface tilt of 5° rotates a reflected ray by 10° in the plane of incidence. The changing normal across a convex visor compresses a wide view into a small reflection. Real thin-film reflection and transmission also depend on wavelength.',
      'NASA lists approximate visible transmission of 92% for the pressure helmet, 63% for the protective visor and 19% for the sun visor. Multiplying those values gives about 11% with all three in the light path, before allowing for internal reflections. The visor design changed after Apollo 11.'
    ],
    model:'The two views use each astronaut’s eye position. The game estimates a weak second reflection between the curved layers and lets the eye adapt. The coating colour, layer spacing and edge shading are estimates. The commander’s gold visor is up from the start, as the 16 mm film shows it at 109:35, and he lowers it as he carries the television camera into the sunlight. He raises it at the equipment table in time for AS11-40-5894, about 110:34, which shows it up, and lowers it again before he goes back into the sunlight. The times are estimates: the record does not give them. You cannot raise or lower it yourself.',
    photo:frame(5903,'The pilot’s visor reflects the bright ground, the lander and the photographer.'),
    sources:[kit,ntrs('NASA, development of the lunar visor assembly',20160009005,5),
      ntrs('NASA TN D-8093, table V and changes after Apollo 11',19760003073,30),
      ref('Journal, visibility in shadow at 110:21:24',journal+'a11.mobility.html#1102124'),archive],
    related:['suit','glove','plss','surface-checklist']
  },
  glove:{
    title:'A checklist sewn to a glove',category:clothing,
    plain:[
      'A checklist on the cuff stayed in sight when both hands were occupied. Larger handles, rings and pull tapes let the astronauts work with limited finger movement.',
      'The grey-brown hand covering was woven from a metal yarn called Chromel-R. A silicone coating improved the grip, and the blue fingertips combined silicone rubber and nylon. The long white cuff covered the wrist connection.'
    ],
    technical:[
      tex`For a rough force scale, a $2\,\mathrm{cm^2}$ patch at a pressure difference of 25.5 kPa carries about $F=pA=5.1\,\mathrm N$. Acting 30 mm from a joint at right angles, that force would give $\tau=Fr\simeq0.15\,\mathrm{N\,m}$.`,
      'Pressure acts in all directions. A true flexion torque needs the changing volume, restraint paths and material response of a whole finger. The patch calculation alone cannot determine grip strength.'
    ],
    model:'Each digit has three moving segments. The fingers curl around an estimated handle radius and the thumb moves across them. The cuff cards use shortened task lists. The model omits grip force and fabric compression.',
    photo:gloves,sources:[ref('Smithsonian National Air and Space Museum, flown left EVA glove',
      'https://airandspace.si.edu/collection-objects/glove-left-a7-l-extravehicular-apollo-11-armstrong-flown/nasm_A19730040002'),
      ntrs('Apollo EMU operations handbook, extravehicular gloves',19730064704,43),kit,garment,archive],related:['surface-checklist','grip-test','suit','thigh-pocket','tongs','seq']
  },
  'surface-checklist':{
    title:'Two cuff checklists for one moonwalk',category:clothing,
    plain:[
      'Look at the top of the pilot’s cuff. The words in brackets remind him what the commander will be doing. While the commander pans the television camera, the pilot has time to set up the solar wind collector.',
      'The cards were a plan. The commander’s card lists recovery of the foil, but the pilot brought it back. The table follows the work as it happened. GET means ground elapsed time, measured from launch.',
      'Open Tasks during the moonwalk to see who is working on each step. The game adds a tick when the work is done. The photographs show no boxes to tick. When both astronauts are within 6 m on the ground, you can switch walkers here. Views lets you look through either helmet without moving the other person.'
    ],
    technical:[
      'CDR and LMP stand for commander and lunar module pilot. Each cuff lists the wearer’s jobs in order, with some of the other man’s tasks in parentheses. The abbreviations SWC, PSE and SRC refer to the solar wind composition experiment, passive seismic experiment and sample return container.',
      'The cuff cards give an order. Ground elapsed times below come from the journal, indexed photographs and the flight reconstruction. A time may mark a radio call about a task already under way. The exact moments of many hand movements and exposures are estimates.',
      'Read across for a shared task and down for work done in parallel. At 110:03:20 the pilot plants the foil. The commander records the deployment on his way back from the television tripod.'
    ],
    model:'The two glove models carry shortened versions of the preflight cards. This table covers the activities represented in the game. Progress comes from the equipment and the crew, so waiting at a prompt leaves the work unfinished. The game adds progress marks. Several planned tasks, including collecting a gas sample, have no playable step.',
    photo:gloves,sources:[
      ref('Commander’s cuff, NASA S69-38898',journal+'images11.html#neilcuf'),
      ref('Pilot’s cuff, NASA S69-38937',journal+'images11.html#buzzcuf'),
      steps,mobility,closeout
    ],related:['glove','stereo-camera','utility-pocket','sample-10072']
  },
  'grip-test':{
    title:'Can the glove close around a handle?',category:clothing,
    plain:[
      'Choose Grip and slowly close the hand. A finger stops curling where its pad meets the bar. The thumb swings across from the other side.',
      'Close the hand fully, then increase the diameter from 21 to 40 mm. Look at the index finger. The tip straightens and the knuckle opens, but the middle joint bends further. The bar stays in the same place in this test, so the joints have to share the bend differently.'
    ],
    technical:[
      tex`The readouts follow the index finger from the knuckle (MCP) through the middle hinge (PIP) to the last hinge (DIP). The change in direction at each joint is $\theta=\cos^{-1}(\hat a\cdot\hat b)$, where the unit vectors point along the two adjacent segments. The first angle includes sideways spread relative to the palm. A straight, aligned digit reads $0^\circ$.`,
      tex`If the hinge is $d$ from the axis of the test bar, the tangent to an expanded cylinder makes an angle $\alpha=\sin^{-1}((R+r)/d)$ with the line to the axis. Here $R$ is the bar radius and $r$ is the finger pad radius. The simulation checks the finite shaft and limits each bend. The three segment lengths on the index finger are 46, 27 and 24 mm in this model.`,
      tex`Contact alone does not ensure the tool will stay in the hand. With a coefficient of static friction $\mu_s$ and a normal force $N$ a single pad can supply up to $\mu_s N$ in shear. The load also creates a moment about the wrist.`
    ],
    model:'This is an adjustable test bar built for the simulator. The glove and its joint solver are the ones used during fieldwork. Closing the hand commands a pose. The three readings show computed joint angles. It does not measure force, fatigue or the dexterity of an individual astronaut.',
    photo:gloves,sources:[ntrs('Apollo EMU operations handbook, extravehicular gloves',19730064704,43),kit,garment],
    related:['glove','tongs','bulk-scoop','drive-core']
  },
  rcu:{
    title:'The chest control unit',category:clothing,
    plain:[
      'Look down as though you are inside the helmet. The fan switch sits on your left. The right-hand knob changes the radio mode. Between them, a curved scale tells you how much oxygen remains.',
      'The five little white windows are warning flags. If a fault occurred, a flag turned black and showed a white letter telling the astronaut what to do. Tiny lights kept them readable in the dark.',
      'Turn the unit over to find the pump switch, the microphone switch and two volume controls. The metal slide on the front held a camera. A large release ring on the side was part of the emergency oxygen system.'
    ],
    technical:[
      tex`The remote control unit (RCU) connected electrically to the portable life support system. The suit carried the load through two locking hooks on the shoulder straps and a lower hook at the chest. The detachable camera bracket helped the crew clear the hatch with the camera removed.`,
      tex`Apollo 11 used five visual indicators. The development report describes monitoring high oxygen flow, low suit pressure, low ventilation and low feedwater pressure. The letter P meant purge, A meant abort, and O called for makeup flow from the Oxygen Purge System.`,
      tex`Each beta light contained tritium in a sealed glass capsule. Electrons from radioactive decay excited a phosphor on the glass. For a population of nuclei $N$ with decay constant $\lambda$, the emission rate is $A(t)=\lambda N_0 e^{-\lambda t}$. These lights needed no connection to the pack battery.`
    ],
    model:'The controls show the normal state. The oxygen pointer moves with the pack supply. The guards, selector, lights and emergency hardware are for inspection. The game does not simulate those fault circuits or switch actions.',
    photo:frame(5903,'The rectangular box just below the visor. The vertical metal slide on its front is the camera mount.'),
    sources:[remote,rcuReport,ref('Apollo Lunar Surface Journal, training unit and photographs','https://apollojournals.org/alsj/alsj-RCU.html')],
    related:['oxygen-dial','suit-radio','suit-hoses','portable-oxygen','film-magazine']
  },
  'oxygen-dial':{
    title:'Reading the oxygen needle',category:clothing,
    plain:[
      'Find the curved scale on top of the chest unit. The pointer moves from F towards 0 as the pack supplies oxygen. The marks divide the range into quarters.',
      'Half a tank does not mean half a walk. Working harder uses oxygen faster. Cooling water or battery energy might run out first. The two explorers could give different answers when Houston asked for a reading.'
    ],
    technical:[
      tex`A pressure transducer supplied the quantity signal. In a rigid bottle, $pV=ZnRT$. Here $Z$ is a compressibility factor, $n$ is the amount in moles and $T$ is absolute temperature. For constant $V$, $T$ and $Z$, the pressure ratio equals the inventory ratio. Cooling the gas also lowers the pressure.`,
      tex`The Apollo 11 oxygen system had a nominal charge of $1{,}020\,\mathrm{psia}$. The mission report lists $1.26\,\mathrm{lb}$ at loading, while the design report rates $1.04\,\mathrm{lb}$ usable. The game reserves the difference, $0.22\,\mathrm{lb}$. For remaining gross mass $m$ in pounds, the indication is`,
      tex`$$f=\mathrm{clamp}\left(\frac{m-0.22}{1.04},0,1\right).$$`,
      tex`For example, $0.74\,\mathrm{lb}$ remaining gives $f=0.50$. The pointer then bisects the arc. At a constant net mass flow $\dot m$, the oxygen time remaining is $1.04 f/\dot m$ hours if flow is in pounds per hour.`
    ],
    model:'The pointer uses an estimate of usable oxygen. The simulator omits temperature changes inside the bottle, real-gas behaviour and transducer error. During an EVA you can compare the two live estimates. The display uses a full bottle for inspection outside an EVA.',
    photo:frame(5903,'The astronaut can see the top of the control box by looking down through the visor.'),
    sources:[rcuReport,ntrs('NASA TN D-8093, oxygen supply and transducer, pp. 37–38',19760003073,47),
      report('pack inventories, p. 10-3',196),steps],
    related:['plss','rcu','portable-oxygen']
  },
  'suit-radio':{
    title:'Two voices in the headset',category:clothing,
    plain:[
      'With no air outside, the astronauts could not hear one another directly. One volume control let a crew member adjust the other suit. The other adjusted the signal from Eagle. Turn the chest unit over to see how those knobs fit one inside the other.',
      'Talking usually opened the microphone automatically. A toggle let the astronaut override it. Eagle relayed the conversation to Houston.'
    ],
    technical:[
      tex`The extravehicular communications system used different radio equipment in the two packs. Each had two AM transmitters and two AM receivers. EVC 1 carried an FM receiver where EVC 2 had an FM transmitter. Eagle relayed voice and telemetry over the S-band link.`,
      tex`In a simplified AM channel with normalised message $m(t)$ and modulation index $\mu$, the signal is`,
      tex`$$s(t)=A[1+\mu m(t)]\cos(2\pi f_c t).$$`,
      tex`For $|m(t)|\le1$ and $0\le\mu\le1$, the envelope stays nonnegative. The push-to-talk switch had a centre off position, a maintained contact and a spring-return momentary contact. It could bypass the voice-operated relay.`
    ],
    model:'The two receive paths and the override are shown for inspection. The sound settings control playback. Historical excerpts and any optional synthetic guidance are labelled separately.',
    photo:frame(5942,'The projecting antenna and the communications equipment travel with the pack.'),
    sources:[remote,rcuReport,ref('Apollo 11 Flight Plan, EVA communications diagram','https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf#page=38')],
    related:['rcu','intercom','s-band','plss']
  },
  'suit-hoses':{
    title:'Six connections on the A7L suit',category:clothing,
    plain:[
      'Face the suit. The upper socket on your left carries the electrical and voice connection. The two fittings below it serve the emergency oxygen supply and the purge valve.',
      'On your right, the top connection carries water in both directions through the cooling garment. The next two carry breathing gas in and back out. Follow the blue inlet and the red return to see why the hoses loop around the waist.',
      'The two additional lines at the chest unit connect its controls to the pack and to the emergency oxygen mechanism.'
    ],
    technical:[
      tex`The A7L used on Apollo 11 differs from the later A7LB. On the wearer’s left, the gas inlet takes conditioned oxygen from the PLSS. The return contains oxygen, water vapour and exhaled carbon dioxide. The pack removes heat, moisture and carbon dioxide before circulating the gas again.`,
      tex`A steady liquid loop of mass flow $\dot m$, heat capacity $c_p$ and temperature rise $\Delta T$ removes heat at the rate $\dot Q=\dot m c_p\Delta T$. As an example, $0.020\,\mathrm{kg/s}$ of water warming by $3\,\mathrm K$ at $4{,}180\,\mathrm{J/(kg\cdot K)}$ carries about $251\,\mathrm W$. That circulating water is distinct from the feedwater lost at the sublimator.`
    ],
    model:'The shapes follow the flown connector layout. Hose lengths, bends and cloth dimensions are reconstructions. The model accounts for heat and consumables at pack level. The example flow is illustrative.',
    photo:frame(5903,'Look just below the chest controller. The circular fittings include blue inlets and red outlets.'),
    sources:[ref('Flown Apollo 11 suit, connector photographs and A7L diagram','https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html'),
      ref('Apollo Lunar Surface Journal, PLSS schematic and hose routes','https://apollojournals.org/alsj/alsj-PLSS.html'),kit],
    related:['plss','rcu','suit-radio','portable-oxygen','suit']
  },
  plss:{
    title:'What the backpack carried',category:clothing,
    plain:[
      'Each astronaut carried a small spacecraft on his back. A fan pushed oxygen through the helmet and suit. A cartridge trapped the carbon dioxide he breathed out. Near his skin, cool water ran through a network of thin tubes.',
      'How could a hot astronaut cool off without a breeze? A second supply of water froze in a metal plate full of tiny holes. The ice turned directly to vapour in the vacuum. That change carried heat away from the circulating water.',
      'The two packs ran down at different rates. On Apollo 11 the pilot used about 4.4 pounds of cooling water and the commander used 2.9. Open Spacecraft systems to compare their supplies and see which one would run out first if they kept working this hard.'
    ],
    technical:[
      tex`The crew report estimates metabolic work of $2{,}170$ and $2{,}982\,\mathrm{Btu}$ over $146$ minutes. Dividing by elapsed time gives mean powers of $261$ and $359\,\mathrm W$. The log includes activity in the cabin. The portable packs operated for $191$ and $186$ minutes in total.`,
      tex`The flight ledger starts at 1.26 lb of oxygen. NASA rated 1.04 lb usable at the nominal 1,020 psia charge. The game subtracts that 0.22 lb difference from the remaining inventory before estimating the supply available to the crew.`,
      tex`For extra work $E$, the model uses an Apollo planning factor $\Delta m_{\mathrm{O_2}}/E=1.643\times10^{-4}\,\mathrm{lb/Btu}$. A half hour at $1{,}000\,\mathrm{Btu/h}$ costs about $37\,\mathrm g$ of metabolic oxygen. A separate term allows for leakage.`,
      tex`The cartridge used lithium hydroxide monohydrate. The ideal reaction is`,
      tex`$$2(\mathrm{LiOH}\cdot\mathrm{H_2O})+\mathrm{CO_2}\rightarrow\mathrm{Li_2CO_3}+3\mathrm{H_2O}$$`,
      tex`Two moles of monohydrate weigh about $83.9\,\mathrm g$ and bind $44.0\,\mathrm g$ of carbon dioxide. That is a ceiling of $0.525\,\mathrm{kg/kg}$ of pure reagent. The heat and moisture history of the cartridge affected the usable capacity.`,
      tex`For net heat loss $\dot Q$, the water budget uses $\dot m=\dot Q/L$ with $L=2.501\,\mathrm{MJ/kg}$ for liquid water to vapour near the triple point. Freezing the feed releases some heat before sublimation removes it. At $330\,\mathrm W$, $30$ minutes costs about $0.238\,\mathrm{kg}$ of feedwater.`
    ],
    model:'Both packs follow the recorded work schedule. Extra walking, jumps and time beyond the record use more supplies. The oxygen display estimates usable remaining mass. The crew read a pressure gauge. Heat losses and electrical loads are fitted to the mission totals. The model assumes the scrubber captures all exhaled carbon dioxide.',
    photo:frame(5872,'The life support pack above the waist as the pilot deploys the solar wind experiment.'),
    sources:[report('pack loads and consumption, p. 10-3',196),report('metabolic rates, table 12-II',265),
      ntrs('NASA TN D-8093, oxygen charge and pressure measurement, pp. 37–38',19760003073,47),
      ntrs('NASA TN D-8093, cartridge development, pp. 50–51',19760003073,60),
      reportPlan,
      ref('NIST IR 5078, saturated water and vapour','https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir5078.pdf#page=10'),steps],
    related:['rcu','suit-hoses','portable-oxygen','suit','helmet','jump']
  },
  'portable-oxygen':{
    title:'The smaller box above the backpack',category:clothing,
    plain:[
      'The Oxygen Purge System rode above the main life support pack. If normal circulation failed, fresh oxygen could flow into the suit and spent gas could escape through a purge valve.',
      'That flow provided breathing gas, swept away carbon dioxide and carried away a little heat. It gave the crew a short window to get back inside Eagle.'
    ],
    technical:[
      tex`The historical emergency supply provided about 30 minutes of regulated purge flow. The nominal pressure difference was $3.7\pm0.3\,\mathrm{psi}$, or roughly $25.5\pm2.1\,\mathrm{kPa}$. This is the pressure across the suit, far below the pressure in the storage bottles.`,
      tex`An open circuit consumes gas at its full flow rate. With usable mass $m$ and steady mass flow $\dot m$, $t=m/\dot m$. Doubling flow at fixed inventory halves endurance. The normal PLSS recirculated gas and had different limits.`
    ],
    model:'The upper housing is part of the procedural backpack. There is no separate emergency purge control in this mission.',
    photo:frame(5863,'The upper section of the backpack has to pass under the hatch frame.'),
    sources:[kit,ref('Lunar Surface Journal, Oxygen Purge System','https://apollojournals.org/alsj/alsj-OPS.html')],
    related:['plss','rcu','suit','eva']
  },
  'flag-carrier':{
    title:'Getting the flag off the ladder',category:walking,
    plain:[
      'The long case beside the ladder carried a nylon flag past the heat of the descent engine. A metal cover shielded the fabric. Inside, an insulated wrap kept the tightly packed bundle together.',
      'Watch the glove hook through a loop. The ring gives a bulky glove something large to pull. Once the pins clear the bracket, the cover can lift away. A pull tab then opens the strip holding the inner wrap closed.'
    ],
    technical:[
      tex`A retaining pin crosses two pieces. Until the pin clears their joint, the shroud cannot slide off. If a transverse force $F$ is shared by $n$ shear planes on a pin of diameter $d$, the average shear stress is $\tau=4F/(n\pi d^2)$. For a 40 N illustrative load on one 8.8 mm pin in single shear, this is about 0.66 MPa. Actual loads and allowable stresses require test data.`,
      tex`The simulation blocks the cover while either pin has less than 42.5 mm of clearance travel. When the cover is free, its centre of mass initially follows $y(t)=y_0+v_{0y}t-gt^2/2$ with $g\simeq1.62\,\mathrm{m\,s^{-2}}$. Its rotation carries the ends through different paths until the ground exerts a contact impulse.`
    ],
    model:'The two retained loops, stroke lengths, labels and discard trajectory reconstruct parts of the operation that the surface television camera did not resolve.',
    photo:{file:'S69-38755.gif',caption:'Dave McCraw demonstrates removing the shroud from the ladder. The pip pin is in his right hand.',credit:'NASA JSC · S69-38755',url:'https://www.apollojournals.org/alsj/mccraw.gif'},
    sources:[ntrs('NASA CR-188251, packing the flag',19940008327,1),ref('Flag deployment, surface journal','https://www.apollojournals.org/alsj/a11/a11.step.html#1100701')],
    related:['flag-staff','flag','glove','ladder']
  },
  'flag-staff':{
    title:'A flagpole in two pieces',category:walking,
    plain:[
      'The two tubes fit side by side along the ladder. The commander lifts out the top tube with its crossbar folded against it. The pilot receives the bottom tube. At the planting site they line up the ends and slide the narrow plug into the open tube.',
      'Watch the two narrow bands above the ground. The crew twisted the pole in by hand. The first few inches went in easily, then the ground resisted. The lower band was still visible after planting.'
    ],
    technical:[
      tex`The Apollo 11 science report gives an assembled length of $L=92.625\ \mathrm{in}=2.352675\,\mathrm m$. Three photographs put the surface about $2.17\,\mathrm m$ down the pole. With $d=7\ \mathrm{in}$ buried and $2^\circ$ tilt, the model height is $(L-d)\cos 2^\circ=2.174\,\mathrm m$.`,
      tex`The lower pole has a $0.875\ \mathrm{in}$ outside diameter and a $0.035\ \mathrm{in}$ wall. Its inner radius is $(0.875/2-0.035)25.4=10.22\,\mathrm{mm}$. For a plug radius $r$, offset $e$, tilt $\theta$ and engagement $s$, the bore radius must be at least $e+s|\tan\theta|+r/\cos\theta$ in the plane of worst misalignment.`
    ],
    model:'The 41 mm plug length is estimated from the preflight photo. The bevel, bearing fit, twist and change in resistance are reconstructed. The bands follow the grit-blasted finish on the drawing.',
    photo:{file:'S69-38748.gif',label:'Before flight',caption:'S69-38748 shows the separate tubes, folded flag and protective shroud. Look for the narrow plug on the top section.',credit:'NASA JSC · S69-38748',url:journal+'ap11-S69-38748USFlagPreflight.jpg'},
    alternatives:[{...frame(5875,'The planted staff. The two narrow bands on the lower tube helped researchers estimate how deeply it went into the soil.'),label:'On the Moon'}],
    sources:[flagDrawing,flagMeasure,ref('Flagpole penetration, Apollo 11 science report, pp. 110–112','https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/as11psr.pdf#page=101'),steps],
    related:['flag','flag-carrier','lunar-gravity','glove']
  },
  flag:{
    title:'The bar inside the top seam',category:walking,
    plain:[
      'The crew swung the support up and tugged on its tip. The sliding tube stuck. Even with both men pulling, the nylon stayed gathered along the top seam.',
      'Watch the free corner lag behind the pole as the crew twists it into the soil. The cloth can move in a vacuum. Once it settles, the folds remain because the fabric is wider than the bar.'
    ],
    technical:[
      tex`The drawing lists $36\times61\,\mathrm{in}$ of nylon. Photographs show an attached height of $0.83\,\mathrm m$ and a support about $1.18\,\mathrm m$ long. This is close to the unextended $47\,\mathrm{in}$ support. The simulated hem spans $1.133\,\mathrm m$ between hinge and end fitting. The fractional shortening of the fabric is $1-1.133/1.5494\simeq26.9\%$.`,
      tex`A point $r$ metres from a twisting pole requires tangential acceleration $a_t=r\alpha$. At $\alpha=2\,\mathrm{rad\,s^{-2}}$ a point $1.1\,\mathrm m$ out would need $2.2\,\mathrm{m\,s^{-2}}$ to keep up. Gravity, tension and bending control the response of the free cloth.`
    ],
    model:'The two attempts take up a few millimetres of play. The 49 by 31 grid uses 24 seconds of simulated folds stored as cosine coefficients. Suit contact is checked after decoding. Apollo 11 carried the US flag.',
    photo:frame(5875,'The flag at Tranquility Base. The top edge is supported and the lower corner hangs free.'),
    sources:[flagDrawing,flagMeasure,ref('Hinge and telescoping arm, crew debrief',journal+'a11.step.html#1100629'),ref('Thomas Moser, JSC oral history, pp. 9–11','https://www.nasa.gov/wp-content/uploads/2025/05/mosertl-4-9-10.pdf#page=9')],
    related:['flag-staff','flag-carrier','solar-wind','lunar-gravity']
  },
  mesa:{
    title:'The folding workbench on Eagle',category:field,
    plain:[
      'MESA stood for Modularized Equipment Stowage Assembly. As you leave the porch, look for a red D-ring by the ladder. Pulling it released the hinged carrier. A television camera mounted inside then faced the ladder, ready to broadcast the first climb down.',
      'The pilot pulled the tabs on a second hinge to raise a work table beneath the equipment. He fastened the table level. Two more straps held the solar wind collector. Look above the sample box for the short tube with the rolled foil inside. The seismic and laser packages waited on a different side of Eagle.'
    ],
    technical:[
      'At 109 h 21 min 09 s the commander announced the pull. Nine seconds later he confirmed that the carrier was down. The flight timeline records a clear television picture at 109 h 22 min 00 s.',
      tex`A hinged carrier of loaded mass $m$ and horizontal centre-of-mass offset $x$ exerts a gravity moment $\tau=mgx$ about the hinge. For each 10 kg at 0.4 m the moment is about $6.5\,\mathrm{N\,m}$. The moving lever arm changes as the carrier rotates.`
    ],
    model:'The hinged carrier turns the clipped tools outward. The simulated hinge angle, adjustable stays, top cover, side clips for the folded sleeve, slides and return stops for the empty bag and collector racks are reconstructions. The crew unfolds the smaller table later. The television camera rides in the bay until it appears on its tripod; carrying it out and some intermediate tasks are omitted.',
    photo:frame(5886,'At right, the commander at the workbench. The solar wind experiment and flag stand beyond.'),
    sources:[timeline,steps,archive,ref('Crew handbook, table 4.2-1, solar wind deployment',journal+'a11EASEPHandbkCrew.pdf#page=29'),ref('MESA stowage drawing','https://apollojournals.org/alsj/ap_g-h_mesa.gif')],related:['seq','contingency','sample-box','solar-wind']
  },
  contingency:{
    title:'The sample that could leave immediately',category:field,
    plain:[
      'Before the pilot came down, the commander unfolded a sampler, swept its bag through the soil, separated the handle and secured the bag on the suit. If the walk had ended early, some lunar material could still have gone home.',
      'Film taken through the pilot’s window shows work at five spots. An early account described only two scoops. The images let researchers revisit even this first short sampling trip.'
    ],
    technical:[
      tex`The reconstruction accounts for 1,015.29 g in all. The fine fraction weighed 492.12 g. Its share by mass was`,
      tex`$$f=\frac{492.12}{1015.29}\simeq48.5\%$$`,
      'Here the boundary between fines and rocks is a centimetre. This bookkeeping category includes grains much larger than airborne dust on Earth. Twelve larger rock samples account for the remainder.'
    ],
    model:'The five simulated cuts disturb about 1,117 g. Twelve rock fragments and 488 g of finer material remain inside the bag. Some loose soil falls back. The cut depths were fitted to the historical total.',
    photo:photo('S69-31046','Practising with the folding contingency sampler on Earth before flight.','ap11-S69-31046'),
    sources:[early,inventory,steps,tools('contingency sampler',11)],related:['thigh-pocket','scoop','bag-sample','regolith','grain-size']
  },
  'utility-pocket':{
    title:'A pocket for the film',category:clothing,
    plain:[
      'Look at the front of the pilot’s left thigh. His utility pocket is sewn to the suit and opens towards his other knee. The commander has a separate pocket strapped to his thigh for the first soil sample.',
      'The pilot could get the film out of the close-up camera by himself. Getting it into the pocket took both men. He held the cassette while the commander bent his right knee to reach the flap. The pilot helped keep the pocket open until the cassette was inside.'
    ],
    technical:[
      'The written procedure called for the film to go into the commander’s contingency sample pocket. The crew changed the plan on the Moon. At 111 hours 24 minutes the pilot asked for help filling the pocket on his own suit. Forty-eight seconds later the commander confirmed it was closed.'
    ],
    model:'The flown suit shows which way the flap opened. The exact grips and dimensions are estimates. In the simulation the pilot keeps hold until the commander grips the loop. The cassette must pass through the opening and reach the lower seam before the pocket can carry it.',
    photo:frame(5903,'The pilot faces the camera. His left thigh is on the right of the picture.'),
    sources:[ref('The flown suit and its left thigh pocket','https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html'),ref('Journal, the film exchange at 111:24:04',journal+'a11.clsout.html#1112404'),ref('Final Lunar Surface Procedures, film stowage',journal+'a11flsp.pdf#page=83')],
    related:['stereo-camera','thigh-pocket','glove']
  },
  'thigh-pocket':{
    title:'Putting a sample away by feel',category:clothing,
    plain:[
      'A pull loop gave the commander something large enough to catch with a pressure glove. A patch near his hip could hold the flap up while he handled the sampler.',
      'The chest controls and camera hid the pocket from his view. From the cabin window, the pilot helped him open it, asked him to push the flap back again and checked that the sample bag was secure.'
    ],
    technical:[
      tex`Call the stiffened cover length $L$, its thickness $2d$ and its angle above horizontal $\theta$. At distance $x$ from the hinge towards the outer wall, the underside lies a height $h$ above the hinge while it still overlaps the load.`,
      tex`$$h=\frac{x\sin\theta-d}{\cos\theta},\qquad 0\leq\theta<\pi/2$$`,
      tex`The guide blocks a lift if the folded sections would strike this surface. Once the moving tip clears the opening, the cover can close independently. The loaded bag leaves the glove about 94 mm above its seat in the model. A free fall over that short gap at $g=1.62\,\mathrm{m/s^2}$ takes $\sqrt{2h/g}\simeq0.34$ seconds before contact. Contact with the walls can slow a real bag further.`
    ],
    model:'The TV camera caught the left hand opening the flap and then lost sight of the extraction. The folding sequence, hinge offsets, pocket dimensions and exact finger placements are reconstructed. The bag uses a cloth grid in a cavity with stiffened sides.',
    photo:photo('S69-38889','The commander’s suit before launch. Find the loop on the left thigh, on the right side of the photograph.','ap11-S69-38889HR'),
    sources:[ref('Journal, the pilot checks the pocket at 109:36:33',journal+'a11.step.html#1093633'),steps,early,tools('folding tool',11)],related:['contingency','glove','plss','utility-pocket']
  },
  scoop:{
    title:'Two kinds of scoop',category:field,
    plain:[
      'The first sampler had a bag held open by a rim. A different, larger box-shaped scoop went on an extension handle for collecting bulk material. The crew could reuse the handle with other tools.',
      'Turn a scoop gently to tip out the soil. A quick flick can throw it well past a bag in low gravity. Some grains also come out together as little clumps.'
    ],
    technical:[
      tex`From a level release a height $h$ above a bag, a grain takes $t=\sqrt{2h/g}$ to reach the opening. At $h=0.20\,\mathrm m$ that is about 0.50 s. A sideways speed of $0.4\,\mathrm{m\,s^{-1}}$ carries it almost 20 cm before it reaches the rim.`,
      'While a grain touches the pan, pressure acts perpendicular to the metal and friction resists sliding along it. After the last contact, its horizontal velocity stays constant until another collision. Tumbling clumps can shed smaller grains as they clear the lip.'
    ],
    model:'After five sweeps the commander detaches the bag and drives the sampler handle into the soil. The separate large scoop locks into the extension that the pilot will later fit to each drive tube.',
    photo:scoopPractice,sources:[tools('scoops',29),tools('contingency sampler',11),early],related:['bulk-scoop','contingency','bag-sample','dust']
  },
  'bulk-scoop':{
    title:'Twenty-two trips with a box scoop',category:field,
    plain:[
      'Look past the ladder into the sunlight. The crew wanted a mix of rocks and loose soil. It was easier to see what went into the scoop out there, even though that meant more walking back to the shaded table.',
      'Bring the pan up gently. The powder can keep moving when the handle stops. Turn the mouth over the bag, then watch where the grains land. The two metal hoops keep the bag open until you lift it into the first case.'
    ],
    technical:[
      tex`The mission report estimates 22 uses of the scoop. The preliminary science report lists 14.6 kg for the bulk sample, an average $14.6/22\simeq0.664\,\mathrm{kg}$ per load. Actual loads varied.`,
      tex`For a cut of width $b$, length $L$ and mean depth $\bar d$ in material of loose density $\rho$, the removed mass is $m=\rho bL\bar d$. At $b=0.093\,\mathrm m$, $L=0.421\,\mathrm m$ and $\rho=1650\,\mathrm{kg\,m^{-3}}$, a net yield of 0.664 kg needs about 10.3 mm mean depth before accounting for spillage.`,
      tex`The blade enters and leaves at the surface. At fractional travel $u$ its depth is $d(u)=6\bar d\,u(1-u)$. Integrating from zero to one recovers $\bar d$. A rock partly above ground adds its own mass and displaces some of the soil.`
    ],
    model:'The game starts with estimated cut depths. Collisions with the blade, ground, neighbouring clumps and bag determine the yield. Of 19.42 kg disturbed, 14.63 kg reaches the bag. The game replays precomputed contacts for each stroke. Each clump represents many smaller grains.',
    photo:scoopPractice,sources:[mobility,inventory,report('surface tools, §11.1.6',208),science('bulk sample',115),
      tools('large box scoop',29),tools('weigh bags',71),surfacePlan('scale and hanging bag',52),steps],related:['scoop','sample-box','core','regolith']
  },
  core:{
    title:'Two short records of the soil',category:field,
    plain:[
      'A loose scoop mixes layers. A tube can preserve what lay over what. The pilot drove two tubes near the lander. The first was near the solar wind experiment. The exact position of the second is uncertain.',
      'One core had a lighter band about six centimetres below its top. The other arrived disturbed. Reading a core also means asking what moved while the crew pulled it up, turned it over and brought it home.'
    ],
    technical:[
      tex`The Lunar Sample Compendium lists 10005 as 10 cm and 53.4 g, and 10004 as 13.5 cm and 44.8 g. Their listed masses sum to $98.2\,\mathrm g$. Earlier catalogues give different initial weights. Material lost during opening is one possible explanation.`,
      tex`A useful field metric is the recovery ratio $R=L_{\rm retained}/d_{\rm driven}$. For a 10 cm sample after about 25 cm of penetration, $R\simeq0.40$. Compression, bypass around the bit and loss during removal can all reduce recovery.`
    ],
    model:'The game assigns 10005 to the first hole and 10004 to the second, 4.51 m apart. It uses the compendium values for recovered length and mass.',
    photo:frame(5963,'Driving a core near the solar wind experiment. A hammer and an extension handle reach the tube.'),
    sources:[sample(10005),sample(10004),closeout],related:['core-tube','drive-core','hammer','sample-box']
  },
  'core-tube':{
    title:'Why the first tubes filled poorly',category:field,
    plain:[
      'Apollo 11 carried narrow core tubes with flared cutting bits. The opening scooped up a wider column than the tube could hold. That worked against the crew once they reached denser soil.',
      'After pulling a tube free, the pilot turned it over to keep the contents inside. The crew removed the extension and cutter, capped the sample and stowed it in the return container. Later missions changed the bit.'
    ],
    technical:[
      tex`For circular sections the area ratio is $A_{\rm bit}/A_{\rm tube}=(D_{\rm bit}/D_{\rm tube})^2$. A mouth just 10% wider than the bore would sweep 21% more area. The incoming material must compress, move aside or stop entering.`,
      'The early tubes were in the 2 cm diameter class. The mouth ratio above is illustrative. Tube penetration, height of the retained column and original sampling depth are three different measurements.'
    ],
    model:'The assembled tool shares a grip and anvil with the animated hands. The catalogue supplies the retained soil lengths. The game omits granular compaction inside the bit.',
    photo:frame(5964,'The pilot using the side of the hammer on the extension handle.'),
    sources:[tools('early drive tubes and bits',13),closeout,report('section 11.1.6, sample collection',211)],
    related:['drive-core','core','hammer']
  },
  'drive-core':{
    title:'Why each blow gains less ground',category:field,
    plain:[
      'The pilot first pushed the tool in by hand. The hammer started with taps, then swung much harder. Dense soil and the shape of the bit made the last few centimetres particularly difficult.',
      'Compare the penetration readout with the recovered core. An empty part of the tube can travel into the ground without admitting a matching length of soil.'
    ],
    technical:[
      tex`The simulation starts with a hand push of 9.3 cm. Extra penetration $x$ meets a fitted resistance $F(x)=F_0 e^{kx}$. Equating work against that force with the fraction $\eta$ of total hammer energy $E$ transferred to the tube gives`,
      tex`$$x=\frac{1}{k}\ln\left(1+\frac{k\eta E}{F_0}\right)$$`,
      tex`For the first core, $F_0=31.5\,\mathrm N$, $k=22\,\mathrm{m^{-1}}$ and $\eta=0.39$. Six blows supply about 42.44 J before losses. The extra 11.5 cm gives 20.8 cm total. With $k=19.8\,\mathrm{m^{-1}}$ the second tube reaches 21.6 cm.`
    ],
    model:'The force law fits the qualitative increase in resistance. The pilot’s debrief and later soil reports give different depth estimates. No force trace or precise blow count survives in these sources.',
    photo:frame(5963,'Hammering the extension near the collector. The pilot had already pushed the tube in by hand.'),
    sources:[closeout,report('section 11.1.6',211),sample(10005),sample(10004)],related:['core','hammer','regolith']
  },
  hammer:{
    title:'Driving the tool through the handle',category:field,
    plain:[
      'The pilot struck the top of an extension handle. The tube was down at the other end. Look at the gloves as the hammer rises. One hand steadies the extension while the other has to swing clear of it.',
      'Apollo 11 used the lighter early hammer, with a tool-steel head and an aluminium handle. Later missions carried a heavier design.'
    ],
    technical:[
      tex`The effective striking mass in the game is $m_{\rm eff}=0.86\,\mathrm{kg}$. Kinetic energy scales with the square of the approach speed $v$.`,
      tex`$$E=\tfrac12 m_{\rm eff}v^2$$`,
      tex`A light $0.94\,\mathrm{m\,s^{-1}}$ tap carries 0.38 J. At $6.36\,\mathrm{m\,s^{-1}}$ the last swing carries about 17.4 J. This estimate uses the motion of the head plus the hand. Effective mass is a fit, separate from the physical mass of the tool.`
    ],
    model:'The game aligns each stroke with the centre of the anvil. The flight photograph captures a glancing blow with the side of the hammer.',
    photo:frame(5964,'A glancing blow on top of the extension handle.'),
    sources:[tools('hammers',24),archive,closeout],related:['drive-core','core-tube','glove']
  },
  tongs:{
    title:'Picking up a rock without kneeling',category:field,
    plain:[
      'The commander held the tongs in the right hand and the weigh bag in the left. Reaching down with the tool helped keep the bulky backpack over the feet.',
      'Watch the two bars at the top. Squeezing them pulls a cable that opens the wire jaws. Relaxing that grip lets springs close the jaws around the rock. Rotate the inspection view and look for a ledge where a tip can catch. A good grip on an irregular piece can depend as much on shape as on friction.'
    ],
    technical:[
      tex`Two symmetric contacts, each pushing inward with force $N$, can support at most $2\mu_f N$ by friction alone. For a 447 g specimen and an illustrative friction coefficient $\mu_f=0.4$, a steady vertical hold requires`,
      tex`$$N\ge\frac{mg}{2\mu_f}\simeq0.91\,\mathrm N$$`,
      'This assumes parallel faces, no rotational imbalance and no acceleration. Lifting faster increases the required force. Hooked tips under an edge change the direction of support.'
    ],
    model:'The tool is 67 cm long with a 10 cm T-handle. The game estimates 14 mm of slide travel. The fingers part around the collar and close against the sliding bar. The jaws fit one specimen and cannot slip. On release the rock follows a ballistic path into the bag.',
    photo:photo('S69-25202','During field training in Texas, the commander reaches toward a sample while the pilot documents it.','ap11-S69-25202'),
    sources:[tools('short tongs',33),ref('Apollo 11 Lunar Sample Catalog, tongs and spring action','https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=15'),closeout,minerals],related:['sample-10072','glove','bag-sample']
  },
  'bag-sample':{
    title:'A bag that stays open',category:field,
    plain:[
      'Look at the top and bottom of the weigh bag. A rectangular metal frame helped it hold its shape. The commander could keep the mouth open with a bulky glove while lowering rocks with the other hand.',
      'The crew hung another weigh bag from the work table. In the first pour, watch the lower frame give as the material strikes. The grains settle and their weight holds the bottom a little lower for the next scoop.',
      'The rock keeps the tilt it had when the wire jaws opened. The first part of the rock to hit the film is a little off centre. That push turns it as the bottom of the bag stretches.',
      'The crew placed the bag inside a rigid return container for the trip back. The early emergency sample had its own smaller pouch.'
    ],
    technical:[
      tex`In this reconstruction the lowest point of the 447 g specimen starts $h=0.622\,\mathrm m$ above the bottom film. The tongs have come to rest, so there is no initial velocity. Lunar gravity changes the velocity of every point equally until contact.`,
      tex`$$t=\sqrt{2h/g}=0.875\,\mathrm s,\qquad v=\sqrt{2gh}=1.42\,\mathrm{m/s}$$`,
      tex`The first contact is off centre. A force impulse $\mathbf J$ at a point displaced by $\mathbf r$ from the centre of mass changes the velocity and angular momentum together.`,
      tex`$$\Delta\mathbf v=\mathbf J/m,\qquad\Delta\mathbf L=\mathbf r\times\mathbf J$$`,
      tex`The bottom film and frame move as a single spring and damper. With downward deflection $x$, the support force during compression is $kx+c\dot x$. The peak deflection is about 8 mm. Once motion stops, $x=mg/k$ is about half a millimetre.`,
      tex`The bulk bag takes a much heavier load. The model lets the film tighten as it stretches, with support force $kx[1+(x/a)^2]+c\dot x$ and $a=10\,\mathrm{mm}$. The first scoop produces a peak drop of 2.78 mm and a settled drop of 0.74 mm. After the last scoop the floor rests 9.03 mm below its empty position.`
    ],
    model:'Allton estimated the dimensions from a similar collection bag. This version measures 42 × 22 × 15 cm when open. The film properties are estimates. The calculation uses a stiffness of 1,450 N/m, damping of 54 N·s/m, and a 7 mm effective contact radius. The bulk bag and the bag used with the tongs share these estimates. The bulk bag also carries the mass of earlier pours.',
    photo:scoopPractice,sources:[tools('weigh bags',71),closeout],related:['bulk-scoop','tongs','sample-box','contingency']
  },
  'sample-box':{
    title:'The rock box with a metal seal',category:field,
    plain:[
      'Two Apollo Lunar Sample Return Containers travelled on each landing mission. The crew called them rock boxes. Apollo 11 used one for bulk material and one for documented samples, including the drive tubes.',
      'The two strap latches pressed a narrow edge into soft indium between two rubber seals. Dust on those surfaces could spoil the seal. The commander had to hold the light box steady against the force it took to shut the lid. Inside, knitted metal mesh cushioned the contents.'
    ],
    technical:[
      tex`Hinge cleaning had removed the lubricant. The reported closing force rose from $20$–$25\,\mathrm{lbf}$ to $32\,\mathrm{lbf}$, or about $142\,\mathrm N$. Compare that with a loaded 15 kg box weighing about $24\,\mathrm N$ on the Moon. Brace the box before pressing the lid.`,
      tex`The envelope including hinges and latches measured about $48\times30\times20\,\mathrm{cm}$, a bounding volume of 28.8 L. The lined interior held roughly 16 L, about 56% of that envelope.`,
      tex`For a simple pressure-load estimate take the $0.48\times0.27\,\mathrm m$ body face and a hypothetical pressure difference of 30 kPa. A uniform load $F=\Delta p A$ would then be about 3.9 kN. The true lid area, pressure history, ribs and latch geometry set the actual forces.`
    ],
    model:'The game shows both cases side by side. The crew used a single table and moved each case into position. The simulation keeps the bulk case closed while scooping and opens the second case before coring. It omits the protective seal spacer, friction in the hinges, seal deformation and leakage.',
    photo:transfer,sources:[tools('sample return containers',51),surfacePlan('opening the case',51),rock,closeout],related:['bulk-scoop','bag-sample','core','tool-tether','mesa']
  },
  'tool-tether':{
    title:'Getting the samples up to the hatch',category:field,
    plain:[
      'The pilot climbed first. A line called the Lunar Equipment Conveyor let the crew move cameras and boxes between the porch and the ground. Look at the brackets on opposite corners of the lid. The plan put the lower hook on the left front bracket and the upper hook on the right rear. The two attachment points helped steady the load near the ladder.',
      'The first box made it up. A film magazine came loose and fell near the foot of the ladder. The commander leaned on the ladder to reach it, fastened it to the second box and sent that load up too.'
    ],
    technical:[
      tex`The ideal work of raising a load through height $h$ is $W=mgh$. For an illustrative loaded box of 15 kg moving up 3 m, this is about 73 J. A fixed redirection of a line changes the direction of pull while leaving the ideal lifting tension at $mg\simeq24.4\,\mathrm N$.`,
      'Friction, a changing line angle and acceleration alter hand force. A freely swinging load also needs lateral guidance near the porch.'
    ],
    model:'The same conveyor makes two trips. The first carries the weigh bag and drops the film. The second carries both cores, a bagged basalt, the rolled solar wind foil and the retrieved film. The two folding loops are a reconstruction. The line follows the gloves and case. The simulation prescribes the tension changes and swing.',
    photo:frame(5868,'The ladder and the route from the footpad to the porch.'),
    sources:[steps,closeout,surfacePlan('the two conveyor hooks',54),surfacePlan('hoisting the cases',70),tools('sample return containers',51)],related:['film-magazine','sample-box','ladder','lunar-gravity']
  },
  'jettison-bag':{
    title:'The bag by the ladder',category:field,
    plain:[
      'Before the commander went down the ladder, the pilot passed him a white bag of rubbish: empty food packs and other things the crew no longer needed. He dropped it to the ground. Every kilogram left behind was one the ascent engine did not have to lift.',
      'It is in the very first photograph he took on the Moon, lying beside the descent stage.'
    ],
    technical:[
      'An unflown bag of the same kind measures about 1.0 m by 0.7 m when it lies flat and empty.',
      tex`The bag clears the porch rail and falls about $4.2\,\mathrm m$ in the model. In lunar gravity the fall takes $t=\sqrt{2h/g}\simeq2.3\,\mathrm s$.`
    ],
    model:'The recording gives the time of the handover. We estimated the grip, the instant of release and the first bounce. The commander may have nudged the bag under the stage. Here it rolls there and a boot can move it again.',
    photo:frame(5850,'The jettison bag in the commander’s first photograph.'),
    sources:[steps,ref('Lunar Surface Journal, Jettison Bag',journal.replace('a11/','')+'alsj-JettBag.html')],related:['tool-tether','ladder','lunar-gravity']
  },
  'film-magazine':{
    title:'The photographs fell off the line',category:field,
    plain:[
      'The silver camera body stayed on the Moon. The crew needed the detachable back with the exposed film. The photographs of the surface were on a roll labelled S inside it.',
      'Halfway up the first trip, the magazine slipped loose. The commander braced against the ladder, picked it out of the dirt and secured it to the second case. The crew later recalled an unlocked hook.',
      'Look at the last frame below. Stray light reached the film when the magazine came off the camera, before it fell. The crew had advanced the film to protect the earlier photographs.'
    ],
    technical:[
      tex`A fall from rest through height $h$ in a vacuum takes $t=\sqrt{2h/g}$. The speed at contact is $\sqrt{2gh}$. In this reconstruction $h\simeq2.60\,\mathrm m$ and $g=1.624\,\mathrm{m\,s^{-2}}$, giving about 1.79 s and 2.90 m/s.`,
      'The film was 70 mm wide. Magazine 40/S was on the surface camera. The removable opaque slide that normally kept light away from exposed film had been left in the cabin.'
    ],
    model:'The magazine stays with the first box until release and with the second after the hook locks. The release height, tumble, small rebound, dust and hook details are estimates. Both astronauts use the same camera during the moonwalk. The pilot picks it up from the equipment table for the second part of the inspection. The historical record leaves that exchange uncertain.',
    photo:frame(5970,'Light leaked across the last surface frame on magazine S. The solar wind collector stands at right.'),
    sources:[closeout,archive,ref('NASA, Lunar module Hasselblads and magazines',journal+'a11LM-Cams-Mags.html'),
      ref('NASA, Astronaut still photography during Apollo','https://www.nasa.gov/history/astronaut-still-photography-during-apollo/')],
    related:['surface-camera','tool-tether','sample-box','ladder','lunar-gravity']
  },
  'tv-broadcast':{
    title:'The television pictures',category:walking,
    plain:[
      'Apollo 11 sent television several times. The crew showed Earth from the window at about 10 h 32 min and the cabins on the way out. At 155 h 36 min they showed food and the water gun on the way home.',
      'On the Moon the first picture came from the camera folded inside the equipment bay. When the commander pulled the D-ring on the ladder, the bay swung down with the camera facing the ladder. Houston asked the pilot, still inside Eagle, to verify the TV circuit breaker in. He confirmed it at 109 h 21 min 54 s, and a clear picture came at 109 h 22 min, upside down at first on Houston’s monitor.',
      'From then on the camera button (C) offers the TV camera as a fourth view, labelled “what Houston saw”: black and white, ten pictures a second, from the camera’s own place and lens. Before the bay is down the button’s tooltip says the view is still to come.',
      'After reading the plaque the commander took the tripod out of the equipment bay and opened its legs. He pulled the two pins that held the camera, lifted it off upside down, turned it over and set it on the tripod, while the pilot pulled its cable out of the bay. Then he carried it out about 18 m north-west, to the end of the cable. The picture swung as he walked. He turned round to his left so that it never looked into the Sun, set it down facing the bay, aimed it as Houston asked and showed views straight west and straight south. At 110 h 02 min 53 s Houston said it looked good. It stood 14.3 m from where the flag went up later.',
      'The game plays all of this, and the view’s label follows the camera: on the equipment bay, in the commander’s hands, on its tripod. What the crew and Houston said is shown as text.'
    ],
    technical:[
      'The Flight Journal gives the third broadcast as 055 h 09 min 00 s to 056 h 44 min 10 s, which is 1 h 35 min 10 s or 5,710 seconds. The timeline lists the same transmission to the minute, from 055 h 08 min to 056 h 44 min.',
      'The last broadcast ran from 155 h 36 min 16 s to 155 h 53 min 55 s, or 1,059 seconds. The lunar module pilot showed bite-size food and bread with ham spread. The command module pilot tried to drink from a spoon, but the water floated off in globules.',
      'The timeline records the surface camera as redeployed at 109 h 59 min 28 s, when the panoramic view started.',
      'Lunar Surface Journal: the commander asked the pilot to pull out some of his cable at 109 h 54 min 40 s. The stations had been turning the picture over since the camera hung upside down in the bay; Parkes switched back between 109 h 55 min 19 s and 109 h 55 min 25 s, as it came out. The pilot reported “That’s all the cable we have” at 109 h 58 min 32 s, about 18 m from the bay.'
    ],
    model:'The timeline marks each broadcast from Columbia from its start to its end in the record, and names it for what it showed. The game does not show the crew setting up the camera in Columbia or the pictures it sent. The television view is drawn by the game from the camera’s recorded place, aim and lens: 80° at the ladder, then 35°. It imitates the slow-scan picture of 320 lines at 10 frames a second in black and white. It does not reproduce the real frames or the ground stations’ conversion. How the commander held the tripod and camera, his paths, the tripod’s build and the loops of the cable are reconstructions. The game plays the setting up before the pilot’s solar wind collector, which he really set up while the commander showed the panorama, and shows two of the panorama’s four views.',
    photo:{file:'controls/AS11-36-5385.jpg',caption:'On the way out the commander holds the television camera in the passage to Eagle.',
      credit:'NASA · AS11-36-5385 · Michael Collins',url:'https://www.apollojournals.org/afj/ap11fj/09day3-entering-eagle.html'},
    sources:[timeline,ref('Apollo 11 Flight Journal, entering Eagle on day 3','https://www.apollojournals.org/afj/ap11fj/09day3-entering-eagle.html'),
      ref('Apollo 11 Flight Journal, television and food preparation','https://www.apollojournals.org/afj/ap11fj/23day7-tv-food-prep.html'),steps],
    related:['mesa','eva','plaque-call']
  },
  'plaque-call':{
    title:'The plaque and the call from the President',category:walking,
    plain:[
      'About 28 minutes after the first step the commander unveiled a plaque on a leg of Eagle. The timeline lists it as unveiled at 109 h 52 min 19 s and read aloud at 109 h 52 min 40 s.',
      'About 24 minutes later the White House message began, at 110 h 16 min 30 s. The commander answered it from the surface. The game marks both events on the timeline. The plaque is on the front leg, between two rungs of the ladder, and you can walk up and read it. The game plays two short cuts of the call, the President’s opening words and the commander’s answer, once the flag is up, with no scene on screen.'
    ],
    technical:[
      'The plaque carried the words “Here men from the planet Earth first set foot upon the Moon, July 1969 A.D. We came in peace for all mankind.” It bore the signatures of the three crew members and the President.',
      'The unveiling at 109 h 52 min 19 s came 28 min 4 s, or 1,684 seconds, after the first step at 109 h 24 min 15 s. The message began 24 min 11 s after the unveiling.'
    ],
    model:'The route does not include these two tasks. The timeline markers use the published times. The plaque is drawn from NASA’s own artwork, at its true size of 9 by 7⅝ inches. It had a hinged cover, which the game leaves out, so it can be read from the start.',
    photo:{file:'surface-tv-1095224.jpg',caption:'A television frame from about 109 h 52 min 24 s, as the plaque was being unveiled.',
      credit:'NASA television · Lunar Surface Journal 109:52:24',url:journal+'a11.step.html#1095224'},
    sources:[timeline,steps,total],related:['tv-broadcast','eva','flag']
  },
  'surface-camera':{
    title:'The camera and its grid of crosses',category:field,
    plain:[
      'Look for small black crosses scattered across the surface photographs. They are not on the Moon. A glass plate sat in front of the film and printed the same grid of crosses on every frame.',
      'The camera clipped onto the control box on the chest. A gloved hand could squeeze the trigger beneath the camera. The orange guide on the film magazine showed which lens opening to use for different directions of sunlight.',
      'The camera body had a silver finish to prevent overheating. It used a 60 mm lens. Magazine 40/S held the colour film that was on it at landing, and magazine 39/Q, black and white, was also used on it.'
    ],
    technical:[
      tex`A point at distance $x$ from the frame centre, on film behind a lens of focal length $f=60\,\mathrm{mm}$, lies at the angle $\theta=\arctan(x/f)$ from the axis. Each millimetre near the centre is about $0.95^\circ$.`,
      'Because the crosses are at known positions, an analyst can measure how the film stretched and can scale distances in the frame.'
    ],
    model:'The camera moves between the two astronauts, the equipment table and the chest mount. Its fit on the rail and the position of the clip as it comes down the line are estimates. The grid of crosses appears on the original photographs only.',
    photo:frame(5886,'The commander at the equipment bay. Small crosses from the grid plate show across the frame.'),
    sources:[ref('NASA, Apollo 11 Lunar Photography, p. 2','https://ntrs.nasa.gov/api/citations/19720010768/downloads/19720010768.pdf#page=6'),
      ref('NASA, camera handle and trigger, section 4.8','https://www.ibiblio.org/apollo/ApolloProjectOnline/Documents/CD42-A_SL-997%201973-06.pdf#page=151'),
      ref('Lunar Surface Journal, magazine S',journal+'images11.html#MagS1'),
      ref('NASA, Lunar module Hasselblads and magazines',journal+'a11LM-Cams-Mags.html'),archive,closeout],
    related:['film-magazine','mesa','tv-broadcast']
  },
  seq:{
    title:'The science bay beneath the cabin',category:scienceKit,
    plain:[
      'The pull loop hides beneath a strip of insulation on the right. The pilot peels off the cover. Follow the red tab as the cover falls to the dust. The glove reaches under it for the white tape. The narrow door swings aside so that the two halves of the wide door can fold upward. The pilot parks the loop on the right until both packages are out.',
      'Look for the seismometer on the left. The pilot slid it forward a few inches, freed its hook and detached the fitting above it. He kept his left glove on the handle while his right took the weight. On the reflector, the little spring came off the release pin. He reached in with a pressure glove and worked the pin loose by hand. Pulling the black and white striped part closed the doors. Only then did he let the loop fall.'
    ],
    technical:[
      'Each package in the Scientific Equipment bay, or SEQ, had a sliding rail and overhead boom. A second set of tapes let the pilot run a package out and lower it. He chose the manual method for both. The load could slide a short way with the fitting engaged. Removing the pip pin freed the upper support.',
      tex`A useful clearance check is the swept arc of the upper door. For hinge-to-fold radius $r=0.51\,\mathrm m$ and opening angle $\theta=85^\circ$, the fold sweeps $r\theta=0.757\,\mathrm m$ along its arc and projects $r\sin\theta=0.508\,\mathrm m$ outward. Use radians in the arc formula. These are reconstruction dimensions.`,
      tex`Watch the released grip drop. With $h$ metres of vertical clearance, zero initial vertical speed and no tension in the returning tape, the time to reach the ground is $t=\sqrt{2h/g}$. For $h=0.88\,\mathrm m$ and $g=1.62\,\mathrm{m/s^2}$, that takes about 1.04 s.`
    ],
    model:'The doors, pins, travellers and packages have separate stops. The loop dimensions, landing point of the loose cover and hand paths are reconstructions. The tapes follow the grip and fairleads with estimated slack. The pilot’s extra trip to clear a crater is abbreviated here.',
    photo:frame(5928,'The pilot pulls the seismic package from the left compartment. The laser array occupies the other side.'),
    sources:[ref('EASEP crew handbook, table 4.2-1, door and unloading sequence',journal+'a11EASEPHandbkCrew.pdf#page=30'),closeout,archive],related:['pallet','seismometer','retroreflector','mesa']
  },
  pallet:{
    title:'Two loads, one in each glove',category:scienceKit,
    plain:[
      'Watch the pilot cross the rough ground with the seismometer in the left hand and the laser reflector in the right. The arms help balance the loads. Each package still resists a change of direction.',
      'The pilot parked the reflector on end, then carried the seismic package farther from Eagle. The crew looked for a flat patch away from craters and a rock that might shelter the seismometer from flying grit at liftoff.'
    ],
    technical:[
      tex`NASA’s experiment catalogue lists masses $m_s=47.7\,\mathrm{kg}$ for the Apollo 11 seismic package and $m_r=23.59\,\mathrm{kg}$ for the reflector. At $g=1.624\,\mathrm{m\,s^{-2}}$ their combined static weight is about 116 N. The preliminary science report gives lunar weights of 18.7 and 8.7 pounds-force, about 122 N together. The game uses those reported loads for boot pressure.`,
      tex`If both handles are $d=0.567\,\mathrm m$ from the centre line, the pilot must balance an extra $(18.7-8.7)\times4.44822\times d\approx25.2\,\mathrm{N\,m}$ of roll torque using those reported weights. Moving the heavier load closer to the body reduces that torque.`,
      'The handbook proposed about 70 ft (21.3 m) from the lander, then about 10 ft more for the seismometer. The actual placement took the terrain into account.'
    ],
    model:'The pilot shifts right to help balance the heavier left package. Each case swings about its own grip as the feet change support. The model derives the moving masses from the reported lunar weights and estimates their centres of mass. The walk around the crater takes 28.32 seconds. The mission clock spans 70 seconds, including discussion of the site.',
    photo:frame(5942,'The pilot crosses a small crater rim carrying the two experiment pallets.'),
    sources:[catalog('seismic package',101),catalog('laser reflector',59),science('Weights of both instrument packages',78),handbook,closeout,archive],related:['seq','glove','lunar-gravity']
  },
  'stereo-camera':{
    title:'Two views of a patch of soil',category:scienceKit,
    plain:[
      'The close-up camera took two pictures at once. Each lens saw a clump of soil from a slightly different angle. Viewed together the pictures let scientists see how far a grain stood out from the surface.',
      'The commander set the hood down over the soil. That put the lenses at the right distance and kept sunlight out. A flash lit the ground inside.',
      'The pilot later steadied himself against the work table and picked up the camera with his right hand. He went into the shade by the ladder to recover the film. The camera stayed on the Moon.'
    ],
    technical:[
      tex`The two lenses looked straight down, $29\,\mathrm{mm}$ apart. They focused at $184.5\,\mathrm{mm}$. Their separation divided by that distance was $29/184.5\simeq0.16$. The common patch measured $72\times82.8\,\mathrm{mm}$.`,
      'Two pulls released the cover. The pilot turned the cutter to separate the film, lifted the retaining arm and took out the cassette.'
    ],
    model:'The pictures help place the camera at the reflector and at Little West crater. The individual patches of soil are too small to locate with confidence. The handle extension and the parts inside the cover are estimates.',
    photo:reflector,
    sources:[ntrs('NASA SP-214, Closeup Stereoscopic Photography, pp. 187–188',19700000726,195),ref('Final Lunar Surface Procedures, film removal',journal+'a11flsp.pdf#page=83'),ref('Journal, the camera under the table',journal+'a11.clsout.html#1112319')],
    related:['utility-pocket','retroreflector','glove']
  },
  retroreflector:{
    title:'Timing a journey to the Moon and back',category:scienceKit,
    plain:[
      'A telescope on Earth sends a brief pulse of laser light toward this panel. A few photons make the round trip. A clock at the observatory times their return. The reflector needs no battery, radio or crew.',
      'Dust on the glass can cost precious photons. Only once the crew have set down the pallet and freed its handle do they pull the red ring to remove the cover. Then they tilt the array toward Earth and settle its feet on the ground.'
    ],
    technical:[
      tex`For round-trip time $\Delta t$ and vacuum light speed $c=299\,792\,458\,\mathrm{m\,s^{-1}}$ a first approximation to the one-way range is`,
      tex`$$R=\frac{c\,\Delta t}{2}.$$`,
      tex`A nominal 384,400 km gives 2.564 s. A 1 ns timing difference corresponds to 0.150 m of range. A real measurement runs from the observing station to the array. To infer the distance between the centres, analysts account for both locations, atmospheric delay, Earth's rotation, motions of the Moon and relativistic effects.`,
      'Two handles do different jobs. Pull the long handle out 6 inches to start releasing the array. Once the cover is off, the short handle sets the tilt. A trigger on the long handle lets it slide out another 27 inches. The commander uses that extra reach to lower the pallet and set its direction.',
      tex`The Apollo 11 pallet measured about $68.6\times66.0\,\mathrm{cm}$. The crew turned the aiming handle $45^\circ$ and extended it 9.5 in (24.1 cm) to release the tilt adjustment. The site setting fixes the tilt of the optics relative to the pallet.`
    ],
    model:'The game fits an Earth-facing angle for this site. The model omits observatory pulses and lunar libration.',
    photo:reflector,sources:[ranging,cube,catalog('laser reflector',59),handbook,ref('EASEP-MT-01, alignment handle and trigger','https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000651461.pdf#page=116')],related:['corner-cube','gnomon','level','pallet','stereo-camera']
  },
  'corner-cube':{
    title:'A corner that sends light back',category:scienceKit,
    plain:[
      'Imagine the inside corner of a room. Three surfaces meet at right angles. A ray bouncing once from each face reverses all three parts of its direction. It leaves heading back toward the source.',
      'The round windows in the panel are the entrance faces of 100 small fused silica prisms. Within the useful range of angles, the light stays inside the glass at each rear surface by total internal reflection.'
    ],
    technical:[
      tex`For a ray direction $\mathbf d$ and unit surface normal $\mathbf n$, reflection gives $\mathbf d'=\mathbf d-2(\mathbf d\cdot\mathbf n)\mathbf n$. Three mutually perpendicular reflections reverse the three components successively. The outgoing ray can be laterally offset.`,
      tex`For $N=100$ circular apertures of diameter $D=38\,\mathrm{mm}$, the geometric area $N\pi D^2/4$ is about $0.113\,\mathrm{m^2}$. This is an upper bound on exposed aperture area at normal incidence. Diffraction, absorption, alignment and beam spread all matter to a photon count.`
    ],
    model:'The front faces use an angle-dependent glass shader. The optical path through each prism is an explanation of the flight hardware.',
    photo:reflector,sources:[cube,ranging],related:['retroreflector','level','dust']
  },
  seismometer:{
    title:'Listening for movement in the ground',category:scienceKit,
    plain:[
      'Look for the T at the top of the long handle. The pilot twists it a quarter turn to lock the extension. Now he can level the package without squatting in a stiff pressure suit. A tape through the handle releases the antenna.',
      'Inside the copper-coloured shroud, a suspended mass tends to stay where it is when the ground shifts. Measuring its movement relative to the case reveals a ground vibration. The station can pick up footsteps, impacts and moonquakes.',
      'The lander itself complicated the search. Heat made parts of Eagle expand and contract, sending little vibrations through the soil. Scientists had to work out which signals came from their own spacecraft.'
    ],
    technical:[
      tex`The handle had a working height of 30 inches, or 0.762 m. In the reconstruction that is the vertical height of the grip above the soil. For a pivot at height $h$ above the ground and horizontal offset $d$, the length required is $L=\sqrt{(0.762-h)^2+d^2}$, with all distances in metres.`,
      tex`Three orthogonal long-period sensors had resonance periods $T\approx15\,\mathrm s$. A fourth measured the vertical component at shorter periods, with $T\approx1\,\mathrm s$. Corresponding natural frequencies $f_0=1/T$ are about 0.067 and 1 Hz.`,
      tex`For a simple inertial sensor let $x$ be displacement of the mass relative to a base moving by $u$, $\omega_0=2\pi f_0$ and $\zeta$ the damping ratio. The base acceleration drives the response.`,
      tex`$$\ddot x+2\zeta\omega_0\dot x+\omega_0^2 x=-\ddot u$$`,
      'Recovering ground motion requires the response of each sensor and its electronics. Solar power restricted Apollo 11 observations to lunar daylight. The first station returned about 21 days of measurements.'
    ],
    model:'The crew deploy and align the instrument. This mission ends before analysis of its signals.',
    photo:seismic,sources:[quakes,catalog('seismic package',101),handbook,ref('EATM-24, seismic package deployment and working height','https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000672574.pdf#page=10')],related:['level','solar-panel','antenna-pse','dust-detector']
  },
  'solar-panel':{
    title:'The wing that stayed folded',category:scienceKit,
    plain:[
      'Watch the first bank unfold and rock on its supports. Its partner stays closed. The pilot had to reach down and flick a retainer loose. One photograph catches the pause with only the west bank open.',
      'Each wing had three leaves. They had to swing clear of the ground and stay out of the crew’s shadows. A power conditioner turned their combined output into six voltages for the station.'
    ],
    technical:[
      tex`The flight handbook gives six panels of 420 cells each, 2,520 cells in total, connected in series and parallel. For an input voltage $V=16\,\mathrm V$ and array power $P=30$ to $45\,\mathrm W$, the conditioning unit would receive $I=P/V=1.88$ to $2.81\,\mathrm A$.`,
      'This is a design range. Cell temperature, the angle of sunlight and shadows change the operating point. A shunt regulator helped dispose of excess power as heat.'
    ],
    model:'The 30 by 14 layout preserves the cell count. Hinges and latches follow a timed sequence. Electrical conversion is described here only.',
    photo:frame(5947,'The west array is open. The east leaves are still against the central package.'),
    sources:[handbook,closeout,archive],related:['seismometer','dust-detector','thermal-blanket']
  },
  'antenna-pse':{
    title:'The narrow white antenna',category:scienceKit,
    plain:[
      'Look above the folded wings. The white rod pivots up so that the station can send measurements to Earth. The crew could choose a marked setting for the landing site. A catch held that angle.',
      'The radio link worked both ways. Controllers back on Earth could adjust the delicate sensors, change the gain or send a calibration command after the crew had gone.'
    ],
    technical:[
      tex`The station used a modified axial helix for right-hand circularly polarized S-band signals. For example, at $f=2.2\,\mathrm{GHz}$, the free-space wavelength $\lambda=c/f$ is 13.6 cm. This example uses a representative frequency for scale.`,
      tex`A one-way path of 384,400 km in vacuum takes $R/c\approx1.28\,\mathrm s$. Even before processing time, a command and its reply would take just over 2.56 s. The science report lists fifteen commands for the instrument.`
    ],
    model:'The mast follows a reconstructed deployment angle. The game omits radio link losses and command traffic.',
    photo:frame(5947,'The raised antenna projects above the station with the pilot just behind it.'),
    sources:[handbook,quakes,closeout],related:['level','seismometer','solar-panel']
  },
  'dust-detector':{
    title:'Three little cells that watched for dust',category:scienceKit,
    plain:[
      'Three small solar cells on a separate horizontal plate gave engineers a way to look for dust on the station. If dirt kicked up by the ascent engine settled there, it could block sunlight and change the signal.',
      'One useful clue came from the shadows of the handle and antenna. Their passage showed up in the readings. The first analysis found little evidence of a sudden loss due to liftoff.'
    ],
    technical:[
      tex`Two of the three n-on-p silicon cells had shields of different thicknesses. The third was bare. Temperature and radiation damage affect the readings as well as illumination. An example comparison is the fractional voltage shortfall $\delta=1-V_\mathrm{measured}/V_\mathrm{predicted}$.`,
      tex`NASA reported roughly $\delta=0.10$ at lunar noon. Calibration error was one possible contributor. Converting this number directly to 10% dust cover would assume a calibrated linear relationship and identical observing conditions.`
    ],
    model:'The detector is a detail of the science station. The dust particles you see during the game do not drive a detector model.',
    photo:seismic,sources:[science('Dust, thermal and radiation measurements',188),handbook],related:['dust','solar-panel','seismometer']
  },
  gnomon:{
    title:'Steering by a short shadow',category:scienceKit,
    plain:[
      'Find the small upright pin beside the reflector. Its shadow gives the direction away from the Sun. The crew knew where the Sun would be in the lunar sky and could line the shadow up with a mark to aim the package.',
      'A second compass on top of the seismometer had three pins. The pilot recalled seeing a trace of fuzziness around their shadows. The Sun has a visible width in the sky, even on an airless Moon.'
    ],
    technical:[
      tex`For a straight pin of height $h$ normal to a level plate, solar elevation $\alpha$ gives shadow length $L=h/\tan\alpha$. At $h=21\,\mathrm{mm}$ and $\alpha=15^\circ$, $L=78.4\,\mathrm{mm}$.`,
      tex`An azimuth error $\phi=5^\circ$ moves the tip about $L\sin\phi=6.8\,\mathrm{mm}$ sideways. A sloping base alters both the length and direction on the plate. This is why the crew checked level and heading together.`
    ],
    model:'The index and pin sizes are reconstructed. The reflector’s centre tick marks the desired heading for this site.',
    photo:reflector,sources:[handbook,closeout],related:['level','retroreflector','seismometer']
  },
  level:{
    title:'Why the metal ball kept rolling away',category:scienceKit,
    plain:[
      'The reflector had a bubble level. The seismic station had a small metal ball that should have settled in the middle of a shallow cup. Instead it ran round the rim. The crew thought the middle of the cup had bowed upward.',
      'Houston accepted a visual check. The ground team had another way to finish the job. Tiny motors inside the package could adjust the sensitive instruments once the platform was close enough to level.'
    ],
    technical:[
      tex`The handbook allowed $5^\circ$ of coarse tilt. Across a horizontal span $b=0.60\,\mathrm m$ the corresponding change in height is $b\tan5^\circ\simeq52\,\mathrm{mm}$. The motorized platform could then level the horizontal sensors to within 2 arcseconds, about $9.7\times10^{-6}$ rad.`,
      tex`The horizontal component of gravity in a sensor tilted by $\theta$ is $g\sin\theta$. At 2 arcseconds this is already about $1.6\times10^{-5}\,\mathrm{m\,s^{-2}}$. Small changes of tilt can resemble real motion.`
    ],
    model:'Use the direction and slope controls on the reflector. The game checks one tilt axis and one heading against the handbook limits. The seismic station has its own unreliable indicator.',
    photo:frame(5946,'The pilot works the long handle to adjust the seismometer before the panels open.'),
    sources:[closeout,handbook,quakes],related:['gnomon','retroreflector','seismometer']
  },
  'solar-wind':{
    title:'Catching atoms from the Sun',category:scienceKit,
    plain:[
      'The shiny strip on a pole collected a sample of the solar wind. Charged particles from the Sun arrived fast enough to bury themselves in aluminium. The crew exposed the strip for 77 minutes, then rewound it and put it in a protective bag. The pole stayed behind.',
      'Watch for a red band as each section of the staff locks. Only then does the pilot withdraw the rolled shade, swing the reel across the top, catch the free edge on the lower hook and press the point into the ground. The openings in the bottom strip admit a glove and the hook. Point the face marked SUN into the light. The pole runs down the side marked SHADE. A thin aluminium oxide coating on that side helped keep the foil cool. Teflon tape reinforced the edges.',
      'Back on Earth scientists could heat pieces in a vacuum and sort the released atoms by mass. Helium, neon and argon in grains of lunar dust stuck to the foil could confuse the results. Cleaning the foil was part of the experiment.'
    ],
    technical:[
      tex`The foil was 15 micrometres thick and $1.40\times0.30\,\mathrm m$ overall. A 1.30 m exposed length gives area $A\approx0.39\,\mathrm{m^2}$. For steady normal flux $F$ in ions per square metre per second and trapping probability $p$, the expected captured count in time $t$ is $N=pFAt$.`,
      tex`Lab tests gave $p\approx0.89$ for 3 keV helium. Over 4,620 s the effective area-time $pAt$ would be about $1,604\,\mathrm{m^2\,s}$. Exposure angle, ion energy, handling blanks and contamination all affect the inferred flux.`
    ],
    model:'The five nested tubes extend from a 40 cm package. The simulation fits the exposed height to the photographs. Tube clearances, grip positions, the size of the reinforced openings and hinge travel are estimates. The wound roll conserves the foil cross section. The sheen and creases are estimates from the deployment photographs. In the game the pilot takes a folded sleeve from two clips and feeds the rolled foil into it before stowing both beside the cores. The clip placement is inferred. Exposure time is compressed and trapping is not simulated.',
    photo:frame(5873,'The pilot beside the newly extended collector. Its lower edge is hooked to the pole.'),
    sources:[science('Solar-Wind Composition Experiment',173),catalog('solar wind foil',108),ref('Crew handbook, table 4.2-1',journal+'a11EASEPHandbkCrew.pdf#page=29'),ref('Foil and reel photograph',journal+'a11EASEPHandbkCrew.pdf#page=22'),surfacePlan('stowing the empty sleeve',52),closeout],related:['mesa','sample-box','dust']
  },
  'thermal-blanket':{
    title:'What the crinkled blankets do',category:scienceKit,
    plain:[
      'Look for the TV lens peeking out from the folded blanket in the training photo. Even a small opening like that had a job. The lens needed a clear view while the rest of the camera stayed sheltered.',
      'In vacuum, heat can still travel as radiation. Thin shiny layers reflect much of it. Wrinkles and spacers limit direct contact between layers, making heat take a harder path through the blanket.'
    ],
    technical:[
      tex`For a diffuse grey surface at temperature $T$ facing a large black enclosure at $T_0$, the net radiative flux is $q=\varepsilon\sigma(T^4-T_0^4)$. Here $\varepsilon$ is infrared emissivity and $\sigma=5.67\times10^{-8}\,\mathrm{W\,m^{-2}K^{-4}}$.`,
      tex`At $T=300\,\mathrm K$ with a very cold background, $\varepsilon=0.05$ gives about $23\,\mathrm{W\,m^{-2}}$. A flight blanket also exchanges heat by contact, through its seams and supports, by absorbed sunlight and by radiation from nearby surfaces.`
    ],
    model:'Surface folds and reflectance show the layers. The game omits heat flow through individual blankets and fasteners.',
    photo:photo('S69-31060','The TV lens pokes through the blanket on the equipment table during April 1969 training.','ap11-S69-31060'),
    sources:[ref('Apollo News Reference, lunar module thermal shields','https://www.nasa.gov/wp-content/uploads/static/history/alsj/LM04_Lunar_Module_ppLV1-17.pdf#page=7'),archive,steps],
    related:['mesa','suit','solar-panel']
  },
}
