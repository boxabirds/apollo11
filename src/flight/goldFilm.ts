// ALSJ 111:22:20–111:24:52. The film shows the pilot bracing against
// MESA and picking the camera up himself, then going into shadow near
// the ladder. The commander bends his right knee to reach the pocket.
// The routes, standing marks and intermediate motions are estimates.
// https://apollojournals.org/alsj/a11/a11.clsout.html#1112319
import {job} from './jobs.ts'
import {buddyReturn,cdrStation,lmpStation,stationSite,tableYaw} from './mesa.ts'
import {surfaceRoute,type Key,mark} from './surfaceRoute.ts'
import type {State} from './state.ts'

type Crew=State['astronaut']
// Leave the large sample bag in the box. The gloves are off the hoop
// at 4.497 s and the first reach for the lid is at 4.55 s.
export const filmStart=4.52,filmEnd=56
export const onFilm=(a:Crew)=>a.work===job.seal&&!a.staging&&a.filmAt!=null&&a.filmAt<filmEnd
export const exchangingFilm=(a:Crew)=>onFilm(a)&&a.workAt===filmStart
const pilot=mark(5.036,2.11,.99)
const {x,z,heading:h}=pilot
const commander=mark(x+0.222*Math.cos(h)+0.991*Math.sin(h),z-0.222*Math.sin(h)+0.991*Math.cos(h),h+Math.PI-0.278)
export const shadeMark=mark(5.049,1.358,-Math.PI/2)
const lift={...stationSite(.928,-.731),heading:tableYaw}
const cdr={...cdrStation,heading:tableYaw}
const lmp={...lmpStation,heading:tableYaw}
const back={...stationSite(.43,-2.04),heading:tableYaw}
const wait=mark(5.844,4.327,-2.014)
const cdrPath:Key[]=[
  [0,cdr],[.52,cdr],[2.59,back],[3.9,{...back,heading:1.85}],
  [6.36,wait],[11.32,{...wait,heading:-1.76}],[20.36,{...wait,heading:-2.87}],
  [26.78,mark(6.37,3.815,-2.676)],[31.92,mark(6.37,3.815,-2.676)],
  [34.53,commander],[47.26,commander],[49.59,mark(6.37,3.815,-2.676)],
  [50.29,mark(6.37,3.815,-1.135)],[53.43,{...back,heading:-1.396}],
  [55.68,cdr],[filmEnd,cdr]
]
const ladder={...buddyReturn,heading:-Math.PI/2}
const lmpPath:Key[]=[
  [0,lmp],[4.821,lmp],[7.26,lift],[13.617,lift],
  [14.689,{...stationSite(.928,-1.403),heading:tableYaw}],
  [16.27,{...stationSite(.928,-1.403),heading:2.39}],
  [18.55,mark(4.292,3.403,2.603)],[21.54,shadeMark],[31.438,shadeMark],
  [33.687,pilot],[47.84,pilot],[49.65,ladder],[filmEnd,ladder]
]
export const filmRoute=(other:boolean,t:number)=>surfaceRoute(other?lmpPath:cdrPath,t)
// 111:23:07 Houston's reminder, 23:19 start of the interval with the
// pickup, 24:04 request, 24:18 opening, 24:39 release, 24:52 secure.
export const filmEvents=[
  [0,22*60+34],[8,23*60+7],[12,23*60+19],[32,24*60+4],
  [36,24*60+18],[43,24*60+39],[47,24*60+52],[filmEnd,25*60+1]
]
export function filmGuide(t:number){
  return t<6?'The pilot goes to the far end of the table.':
    t<14?'The pilot braces on the table and lifts the close-up camera.':
    t<22?'Carrying the camera into Eagle’s shadow.':
    t<26?'Removing the cover from the close-up camera.':
    t<31.5?'Cutting the film and taking out the cassette.':
    t<36?'The pilot brings the film to the commander.':
    t<40?'The commander opens the pilot’s left thigh pocket.':
    t<43.5?'Stowing the stereo film together.':
    t<47?'Pressing the pocket flap shut.':'Returning to the open sample box.'
}
