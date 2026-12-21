import type {Library,Photo,Reference} from './types.ts'

// How the simulation was built, what was assumed and what is missing.
// Update the omissions and known differences whenever one is put right.
const category='How this was made'
const tex=String.raw
const alsj='https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/'
const ref=(label:string,url:string):Reference=>({label,url})
const missionReport=ref('Apollo 11 Mission Report','https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf')
const timeline=ref('NASA SP-4029, Apollo 11 timeline','https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm')
const surfaceJournal=ref('Apollo 11 Lunar Surface Journal, closeout',alsj+'a11.clsout.html')
const firstStep=ref('Apollo 11 Lunar Surface Journal, one small step',alsj+'a11.step.html')
const flightJournal=ref('Apollo 11 Flight Journal','https://www.apollojournals.org/afj/ap11fj/')
const horizons=ref('JPL Horizons, positions of the Sun, Earth and Moon','https://ssd.jpl.nasa.gov/horizons/manual.html')
const siteMap=ref('Pustynski and Jones, Apollo 11 photogrammetry, map of 24 January 2012',alsj+'a11Photogrammetry.html')
const nac=ref('LROC, Apollo 11 landing site terrain model','https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11')
const opensim=ref('OpenSim, Rajagopal musculoskeletal reference model','https://github.com/opensim-org/opensim-models/tree/master/Models/Rajagopal')
const apollo16=ref('Apollo 16 Time and Motion Study','https://ntrs.nasa.gov/api/citations/19730008098/downloads/19730008098.pdf')
const frame=(id:number,caption:string):Photo=>({file:'surface-as11-40-'+id+'.jpg',caption,credit:'NASA · AS11-40-'+id,url:'https://www.apollojournals.org/alsj/a11/AS11-40-'+id+'.jpg'})

export const making:Library={
  'how-made':{
    title:'How this simulation was made',category,
    plain:[
      'This is a simulation and not a recording. Most of the code was written by AI coding agents, directed and tested by one person. NASA did not make it or approve it.',
      'Three kinds of thing are mixed together on the screen. Some were measured in 1969, such as engine times and speeds. Some are estimates that fit the evidence, such as the exact path of a hand. A few are our own choices, such as the commander you play.',
      'Each article here has a note at the end that says what the game simplifies. This section collects the larger choices in one place.'
    ],
    technical:[
      'The flight is calculated from forces and mass as you play. It is not a film of a fixed path. Constants that the records do not give were adjusted until the assisted flight matched the published times and speeds.',
      'In December 2026 AI reviewers compared the game with NASA records, detail by detail. They judged most flight times, speeds and burns accurate. They found more to correct in scenery, staging and the timing of radio calls. They worked mostly from still pictures and code, and nobody checked the sound by ear.'
    ],
    model:'This section describes the game itself. It can fall behind as faults are put right.',
    photo:frame(5952,'The reflector on the Moon. Photographs like this one set the size and position of the equipment in the game.'),
    sources:[missionReport,timeline,flightJournal,surfaceJournal],
    related:['making-time','making-flight','making-moon','making-crew','making-voices','making-omissions','making-choices']
  },
  'making-time':{
    title:'Why the clock runs faster than the crew',category,
    plain:[
      'The real moonwalk lasted about two and a half hours. The game acts out each job in far less, leaving out the waiting, second tries and talk. The mission clock runs faster to match, and the screen shows both speeds.',
      'Planting the flag took about four minutes and takes 25 seconds here. The bulk sample took about 25 minutes. In the game, preparation, the call and collection together take about eleven minutes at normal speed. On the automatic clock the middle scoops are also fast-forwarded.',
      'When you take control, the clock keeps running. It pauses only where the game waits for your decision. If you fall behind the real mission, the next wait becomes shorter. The clock never runs backwards.'
    ],
    technical:[
      tex`Each job links its own seconds to recorded events. The clock moves between two events along a smooth curve. For the reflector and seismometer, $592\,\mathrm s$ of mission time pass in $34.4\,\mathrm s$, an average of about $17$ to one.`,
      'During coasts the automatic clock speeds up and slows near events. The motion is still calculated in between. Only the empty crossing between the Earth and the Moon can be jumped over.'
    ],
    model:'Recorded intervals include pauses and conversation, so they are longer than the work itself.',
    photo:frame(5886,'The commander at the equipment bay. Work like this filled most of the moonwalk.'),
    sources:[timeline,firstStep,surfaceJournal],related:['how-made','making-omissions','eva']
  },
  'making-flight':{
    title:'What is calculated in flight',category,
    plain:[
      'Gravity, thrust, fuel, air and heat are worked out many times a second. If you fly badly, you can run out of fuel, miss a burn or land too hard.',
      'The positions of the Sun, Earth and Moon come from NASA’s tables for July 1969. That is why sunrise and the shadows fall where they do.',
      'Some motion is arranged instead of calculated. The final pull that locks two spacecraft together is one example.'
    ],
    technical:[
      'Burn directions, engine efficiency and the landing guidance were fitted so that the assisted flight reaches the recorded states. Agreement with the record is therefore partly by design. It is not independent proof of the model.',
      'Columbia’s main panel follows the handbook drawing. The side panels are simplified. During lunar orbit insertion the working switches and keyboard let you train on the command module’s original flight software. Computer training also runs Eagle’s program. Elsewhere the flight model supplies the readings.'
    ],
    model:'Engine plumes are drawn more visible than they would be in a vacuum.',
    photo:frame(5847,'The surface seen from Eagle after landing. The game’s landing is compared with the recorded one.'),
    sources:[missionReport,horizons,flightJournal],related:['how-made','making-choices','lunar-landing','transfer']
  },
  'making-moon':{
    title:'Which parts of the Moon are real',category,
    plain:[
      'The broad shape of the ground comes from a spacecraft survey of the landing site. Little West crater and the larger West Crater are in the right places because the survey shows them.',
      'The survey is too coarse for small things. Near Eagle the larger rocks and twelve craters, Double Crater among them, stand where a map made from the crew’s own photographs puts them. You can find the split boulder of photograph 5932, or stand where the pilot took his panorama on the rim of Double Crater.',
      'Pebbles, most small craters and nearly all rocks far from Eagle are invented and scattered by a rule.',
      'On the way to the Moon, Earth turns beneath one map made from six Apollo 11 photographs. The clouds stay fixed to the globe. Modern maps fill the gaps and supply the usual view close to Earth. Around the launch pad we used a December 1969 aerial photograph coloured from modern imagery.'
    ],
    technical:[
      tex`The site model uses a grid with a point every $2\,\mathrm m$. Anything much smaller than that spacing is synthetic. Away from the surveyed area the ground changes gradually to wholly invented terrain.`,
      'The Sun casts shadows from the terrain, equipment and suits. Near your boots, small stones have their own shapes. Finer clods cast shadows from a repeating map of heights.',
      'Footprints and scoop marks stay where they are made. The game estimates how far each boot sinks. The small cracks around the rim are an illustration.'
    ],
    model:'The map gives the place of each rock and only a rough size for most. Shapes, many heights and the depths of the small craters are estimates. A few rocks are left out where the crew work.',
    photo:frame(5955,'Blocks on the floor of Little West. The game has the bowl but not these individual rocks.'),
    sources:[nac,siteMap,surfaceJournal],related:['how-made','little-west','regolith','blue-marble']
  },
  'making-crew':{
    title:'How the astronauts move',category,
    plain:[
      'Nobody recorded the astronauts’ joints on the Moon. The game starts from a standard model of a human body and adds the limits of the pressure suit.',
      'The game plans each step and keeps the planted boot still. A box weighs less on the Moon, but it has the same mass. Its inertia makes it lag behind a hand that starts to lift it.',
      'The transcripts and film give us the order of each job. Some motions follow an estimated path. For the film handoff, the hands reach for the actual cassette and pocket. If a glove misses the loop, the other astronaut keeps hold.'
    ],
    technical:[
      'Walking speed, step length and stride rate were fitted to film of Apollo astronauts, including crews of later missions. The time both boots spend off the ground in a lope is an estimate.',
      'The arm solver respects joint limits from suit tests. Rapier checks contact between solid shapes. The gloves use padded finger segments, and a separate solver handles the weight of held equipment. Grip strength, fabric stiffness and the effort of each posture are estimates.'
    ],
    model:'Both astronauts use the same body size. They do not reproduce the build or habits of a real person.',
    photo:frame(5945,'The pilot carries the instruments. This picture guided the pose for the same walk in the game.'),
    sources:[opensim,apollo16,firstStep,ref('A7L suit joint limits, Table 4-1','https://ntrs.nasa.gov/api/citations/19700023285/downloads/19700023285.pdf#page=47')],related:['how-made','heel','lunar-gaits','suit']
  },
  'making-voices':{
    title:'Which voices are real',category,
    plain:[
      'Calls marked Tape are short cuts from NASA recordings of the mission. Some play without the pauses and replies that surrounded them.',
      'Calls marked AI were made for the game with computer voices that imitate the crew. Nobody said those words in 1969. You can switch either kind off in Settings.',
      'The game adds the beeps around calls from the ground. Music is also an addition.',
      'Engine sound is made by the game and not recorded. From outside it follows the camera. It is duller and later from far away, fades as the air thins and stops in space. The real launch was far louder than any speaker should be, so mild distortion suggests it instead.',
      'Cabin and suit sounds, an option in Sound settings, are made by the game too. The crew said Eagle’s glycol pump was loud enough to spoil sleep. The pitch of each fan and pump is a guess, not a recording.'
    ],
    technical:[
      'A recording is tied to the moment it was made, or to the event it describes when you control the timing. If you reach an event early or late, the recording moves with that event.',
      'A continuous transcript would not fit a flight that you can change. That is why only selected calls are used.'
    ],
    model:'Not every famous call is included. The radio log names the source of each call that you heard.',
    photo:frame(5903,'The lunar module pilot photographed by the commander. Their recorded calls come from NASA’s tapes.'),
    sources:[flightJournal,firstStep],related:['how-made','intercom','making-omissions']
  },
  'making-omissions':{
    title:'What is missing',category,
    plain:[
      'The commander photographs the pilot coming down the ladder. Later they pass the data camera back and forth for the lander inspection and the portrait. The commander photographs the experiments from the bay to the final check of the seismometer. The pictures show where the men stood for some of those views. We estimated their paths between them, the times of individual photographs and the return of the camera via the table.',
      'While the pilot prepares the second sample box, the commander takes the close-up camera to Little West crater. You can see it at his feet in the first photograph of the panorama. Later the pilot retrieves the camera from under the table. The commander helps him stow the film in his left thigh pocket. We estimated the hand movements and the time of each step. Some photographs are still missing.',
      'The commander sets up the television camera while the pilot feeds out the cable. While the commander films the panorama, the pilot raises the table, hangs the weigh bag and carries out the solar wind collector. On the way back the commander takes two photographs of the pilot with the foil. We estimated the movements between the recorded calls.',
      'The television cable catches the commander’s right boot twice. He lifts the cable on his scoop for the pilot to move. Later the pilot flicks it clear with the extension handle. The exact loops and grips are estimates. The pilot tries running, changing direction and hopping before the call. His later soil kicks send up fans of dust. The film shows his changes of direction. We estimated the number and force of the kicks.',
      'Both men face the television camera for the call from the President. You hear two excerpts, his opening words and the commander’s answer. The commander puts the data camera on the table before the call and takes the first scoop afterward. The game includes one large rock where the crew gathered about twenty. You see the pilot pass a bag of rubbish through the hatch. The recording gives us the exchange, but we estimated how they held the bag and where it first hit the ground. We let it roll to the spot in the photograph. The commander may have pushed it there with a boot.',
      'On the pad, Columbia’s hatch stays open until the crew report, and you do not see the closeout team change the crew’s hoses or close it. At the end the helicopters and three swimmers secure the capsule, and the story stops there. The life rafts, the fourth swimmer with the protective suits, the open hatch, the lift to the helicopter and the aircraft carrier are not shown.',
      'Away from the burns the crew leave their couches. They sleep, take star sightings at the lower equipment bay, watch from the windows, work at the console during the broadcasts, take out the forward hatch and go through the tunnel to Eagle at the times in the Flight Journal. Where the journal does not say who did a task or when it began, the game chooses. Food, cameras and other things in their hands are not drawn, nor are the sleeping bags: the game keeps each sleeper in his couch.'
    ],
    technical:[
      tex`The game’s samples come to about $16\,\mathrm{kg}$. Apollo 11 returned about $21.6\,\mathrm{kg}$.`,
      'The numbers, call signs and times of the recovery helicopters come from the record. Where each one hovered is an estimate.',
      'The stars are scattered by a rule, so you cannot find the constellations that Armstrong recognised in the Moon’s shadow.',
      'The quarantine after recovery, the mission’s preparation and the work of Mission Control are outside the game. So is most of the work that the command module pilot did alone in lunar orbit.'
    ],
    model:'This list gives the larger omissions. It does not name every small one.',
    photo:frame(5877,'A bootprint photographed for soil scientists. The pilot takes these pictures in the game and later photographs the lander.'),
    sources:[surfaceJournal,timeline,flightJournal],related:['how-made','making-choices','making-time','eva']
  },
  'making-choices':{
    title:'Where the game differs on purpose, or by mistake',category,
    plain:[
      'You start as an invented commander and choose the flag. On the surface you can also walk as the lunar module pilot. Apollo 11 carried United States markings and was commanded by Neil Armstrong.',
      'Some tasks give you control that the crew did not have. The Saturn rocket steered itself and separated its own stages. Here you approve those events.',
      'The computer stops Columbia’s engine during lunar orbit insertion in Medium and in Hard with Cabin controls. The training job combines work shared by three crew members. The other flight options let you time cutoff yourself. The return burn also offers manual cutoff. On Apollo 11 the computer controlled both burns, and the crew stood by to stop them by hand. On the way home Michael Collins threw the switches in the same second as the computer. At the liftoff from the Moon you work the three controls that Neil Armstrong and Buzz Aldrin shared. Before entry you turn the heat shield forward, as Michael Collins did by hand.',
      'You change places for the dockings. Michael Collins flew both of them from Columbia, so the game hands you his controls. After leaving the Moon you are first in Eagle and then, for the last 18 metres, in Columbia.'
    ],
    technical:[
      'When you stop an engine by hand, the orbit that results decides what happens next. The next burn is worked out again from that orbit, so a small error costs fuel and a large one cannot be put right. The push of the steam vent during the turn before entry is an estimate, because nobody recorded its size.',
      'On the real landing the computer was heading for a field of boulders by West Crater, and Armstrong flew about 1,100 feet farther to reach clear ground. The game does the same. The speeds and heights on the way follow the readings called out on the tape, so they agree with the record by design. The boulders are placed by a rule, because the survey shows the crater and not its rocks.',
      tex`Eagle came to rest turned $13.3^\circ$ to the left of west, and it does so here. The survey of the ground was made forty years later with the descent stage still standing, and shows it as a mound. The game smooths that mound away and stands Eagle where it was.`
    ],
    model:'The invented commander and the choice of flag are deliberate. Eagle rests about one degree less nose-up than the record, and no one knows the ground under it better than the survey does.',
    photo:frame(5875,'The flag at Tranquility Base.'),
    sources:[missionReport,ref('Lunar Surface Journal, the landing',alsj+'a11.landing.html'),flightJournal],related:['how-made','making-omissions','flag','docking']
  }
}
