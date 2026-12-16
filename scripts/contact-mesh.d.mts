import type {Matrix4,Vector3} from 'three'
import type {Skeleton} from '../src/world/body.ts'

export function geometry(name:string):Array<{p:Vector3,bone:number,blend:number}>
export function skin(limb:Skeleton['limbs'][number],relative:Matrix4,
  sample:(point:Vector3,bone:number)=>void,step?:number):void
export function boxMargin(point:Vector3,x:number,y:number,z:number,w:number,h:number,d:number):number
