import {climbTime,crawlTime,padApproach} from './ladder.ts'
export {ladderTime,crawlTime,padApproach} from './ladder.ts'
import {angle,clamp,mix,smooth} from './math.ts'
import {boardSite,boxStation,cdrStation,tableYaw} from './mesa.ts'
import type {State} from './state.ts'

// Apollo 11 Lunar Surface Journal, 111:27–111:39. The pilot goes in
// first. The film magazine falls on the first trip, then the commander
// recovers it and locks it to the second box before returning to Eagle.
export const sealSeconds=14.76
export const pilotPorch=padApproach+climbTime
export const pilotInside=pilotPorch+crawlTime
export const magazineOff=pilotInside+2.37
export const recoverFilm=pilotInside+6.87
export const lockFilm=pilotInside+17.09
export const secondLift=pilotInside+28.01
export const secondExit=secondLift+8.52
export const secondPorch=secondExit+climbTime
export const secondLanding=secondPorch+crawlTime
export const sealedAt=secondLanding+3.04
export const boardTime=sealedAt+3.64
export const firstStand={x:6.411,z:1.569}
export const pickStand={x:4.276,z:1.298}
export const firstBoxX=-.267
export const cameraX=-.617
export const liftAt=(t:number,legacy=false)=>(legacy?t>=pilotInside:t>=lockFilm)?secondLift:pilotInside
export const faceLM=-Math.PI/2
const ease=(t:number,start:number,end:number)=>{
  const u=clamp((t-start)/(end-start)),r=.199
  return (u<r?u*u/(2*r):u>1-r?1-r-(1-u)**2/(2*r):u-r/2)/(1-r)
}
function path(t:number,x:number,z:number,h:number){
  const route={
    walk(to:{x:number,z:number},a:number,b:number,via?:{x:number,z:number}){
      const q=ease(t,a,b)
      const dx=via?2*(1-q)*q*(via.x-.5*(to.x+x)):0
      const dz=via?2*(1-q)*q*(via.z-.5*(to.z+z)):0
      x=mix(x,to.x,q)+dx;z=mix(z,to.z,q)+dz
      return route
    },
    turn(to:number,a:number,b:number){
      h+=angle(to-h)*smooth(a,b,t)
      return route
    },
    get station(){return {x,z,heading:h}}
  }
  return route
}
export function sealCrew(t:number){
  return path(t,cdrStation.x,cdrStation.z,tableYaw).walk(boxStation,8.13,10.214).station
}
export function returnCrew(t:number){
  return path(t,boardSite.x,boardSite.z,faceLM)
    // Give the pilot room to cross to the footpad before turning back
    // with the loaded case. The PLSS cannot pass through the box.
    .walk({x:6.074,z:.226},0,1.644)
    .walk(firstStand,pilotPorch+.445,pilotInside-1.66)
    .walk(pickStand,magazineOff+.93,recoverFilm-.217)
    .turn(-3.104,magazineOff+1.685,recoverFilm-.049)
    .turn(-.373,recoverFilm+3.28,recoverFilm+4.894)
    .walk(cdrStation,recoverFilm+4.533,lockFilm-.734,{x:4.73,z:2.944})
    .turn(-.945,recoverFilm+5.29,lockFilm-1.98)
    .turn(tableYaw,lockFilm-2.066,lockFilm-.488)
    .turn(2.433,lockFilm+3.91,lockFilm+5.112)
    .walk(boardSite,lockFilm+4.884,secondLift-1.628,{x:5.844,z:2.839})
    .turn(3.345,lockFilm+6.184,secondLift-2.127)
    .turn(faceLM,secondLift-2.788,secondLift-1.491).station
}
export function closeoutGuide(s:State):[string,string]{
  const {workAt:t,legacyTransfer:legacy}=s.astronaut
  if(s.hold&&t===recoverFilm)return ['Recover film','The magazine slipped off the line. Brace and pick it up.']
  if(s.hold&&t===lockFilm)return ['Lock film hook','Secure the film to the second box.']
  return ['',t<pilotPorch?'The lunar module pilot is climbing aboard.':
    t<pilotInside?'Keep the hatch clear for the life support pack.':
    !legacy&&t<magazineOff?'Hoisting the bulk sample and camera magazine.':
    !legacy&&t<recoverFilm?'The film magazine has fallen. Returning to the ladder.':
    !legacy&&t<recoverFilm+3.62?'Lifting the magazine out of the dust.':
    !legacy&&t<lockFilm?'Bringing the film back to the sample table.':
    !legacy&&t<lockFilm+3.81?'Securing the hook and lifting the second box.':
    !legacy&&t<secondLift?'Walking the documented samples back to Eagle.':
    t<secondExit-padApproach?(legacy?'Hoisting the documented samples and solar wind collector.':
      'Hoisting the cores, basalt, film and solar wind collector.'):
    t<secondPorch?'Returning to the cabin.':t<secondLanding?'Head down. Bring both boots over the sill.':
    t<sealedAt?'Closing and latching the forward hatch.':'Both aboard. Hatch sealed.']
}

