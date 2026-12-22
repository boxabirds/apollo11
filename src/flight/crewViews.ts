import type {State} from './state.ts'
import {job} from './jobs.ts'
import {ladderTime,pilotInside} from './closeout.ts'

// Keep the original camera numbers for single-crew views, TV and replays.
export const view={director:0,together:1,commanderHelmet:2,tv:3,pilotHelmet:4,commander:5,pilot:6} as const
export type Group='solo'|'together'|'apart'
export const helmetView=(mode:number)=>mode===view.commanderHelmet||mode===view.pilotHelmet
export const followsOne=(mode:number)=>mode===view.commander||mode===view.pilot
export const pilotView=(mode:number)=>mode===view.pilot||mode===view.pilotHelmet

/** View choices only. Never writes a mission, changes pilot or advances time. */
export function viewChoices(group:Group,tv:boolean):number[]{
  const views:number[]=[view.director]
  views.push(view.together)
  if(group==='apart')views.push(view.commander,view.pilot)
  views.push(view.commanderHelmet)
  if(group!=='solo')views.push(view.pilotHelmet)
  if(tv)views.push(view.tv)
  return views
}
export function viewName(mode:number,group:Group){
  if(mode===view.together)return group==='solo'?'Overhead':'Together'
  if(mode===view.commanderHelmet)return group==='solo'?'Helmet':'Commander · helmet'
  if(mode===view.pilotHelmet)return 'Pilot · helmet'
  if(mode===view.commander)return 'Follow commander'
  if(mode===view.pilot)return 'Follow pilot'
  if(mode===view.tv)return 'TV camera'
  return group==='solo'?'Tracking':'Director'
}
export function cameraLabel(mode:number,group:Group,subject=mode){
  if(mode===view.director&&subject!==mode)
    return 'Director · '+(subject===view.together?'Together':subject===view.pilot?'Pilot':'Commander')
  return viewName(mode,group)
}
export function pilotOutside(s:State){
  const a=s.astronaut
  return s.phase==='eva'&&a.pilotAt>=0&&s.age>=a.pilotAt&&
    !(a.work===job.board&&!a.staging&&a.workAt>=pilotInside)&&a.done<job.board
}
// In metres. Leave room for a couple of paces either way at the edge
// of the joint shot. The first frame of a seek uses the midpoint.
export function grouping(s:State,prior:Group='solo'):Group{
  if(!pilotOutside(s))return 'solo'
  const a=s.astronaut
  // Before touchdown the free-walking coordinates still describe the cabin.
  const ladder=s.age<a.pilotAt+ladderTime
  const gap=Math.hypot(a.x-(ladder?4:a.partnerX),a.z-(ladder?0:a.partnerZ))
  return gap>(prior==='together'?7:prior==='apart'?5:6)?'apart':'together'
}
export class CrewViews{
  group:Group='solo'
  private follow:number=view.commander
  private state?:State
  private exterior:number=view.director
  private returnToDirector=false
  private closed=false
  reset(){this.group='solo';this.follow=view.commander;this.exterior=view.director;this.state=undefined;this.returnToDirector=this.closed=false}
  transfer(mode:number,pilot:boolean){
    this.follow=pilot?view.pilot:view.commander
    this.returnToDirector=false
    this.exterior=this.group==='together'?view.together:this.follow
    return helmetView(mode)?pilot?view.pilotHelmet:view.commanderHelmet:this.exterior
  }
  toggle(mode:number,subject=mode){
    if(helmetView(mode)){
      if(this.returnToDirector)return view.director
      if(mode===view.pilotHelmet&&this.exterior!==view.pilot&&this.group==='apart')return view.pilot
      return this.group==='together'&&followsOne(this.exterior)?view.together:this.exterior
    }
    this.returnToDirector=mode===view.director&&subject!==mode
    return subject===view.pilot||subject===view.together&&this.group!=='solo'&&this.follow===view.pilot?view.pilotHelmet:view.commanderHelmet
  }
  next(mode:number,tv:boolean){
    const choices=viewChoices(this.group,tv)
    return choices[(choices.indexOf(mode)+1)%choices.length]
  }
  sync(s:State,mode:number){
    if(this.state!==s){
      this.reset();this.state=s
      if(s.astronaut.pilotWalk)this.follow=view.pilot
    }
    this.group=grouping(s,this.group)
    if(s.phase!=='eva')return mode>=view.pilotHelmet?view.director:mode
    if(!helmetView(mode)){this.exterior=mode;this.returnToDirector=false}
    if(this.group==='solo'){
      if(followsOne(this.exterior))this.exterior=view.director
      if(mode===view.pilotHelmet)return view.commanderHelmet
      return followsOne(mode)?view.director:mode
    }
    if(followsOne(mode)){
      this.follow=mode
      this.closed=this.group==='together'
      return this.closed?view.together:mode
    }
    // The follow shot opened to both men as they met. Go back to it as they
    // part. Together, chosen as such, keeps both at any distance.
    if(mode!==view.together)this.closed=false
    else if(this.closed&&this.group==='apart'){this.closed=false;return this.follow}
    return mode
  }
}
