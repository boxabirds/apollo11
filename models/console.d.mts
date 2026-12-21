export interface Spot{x:number,y:number,topic:string}
export interface Switch extends Spot{top:number,bottom:number,above:string,below:string,state:'u'|'c'|'d'|'g'|'s'|'L',id?:string,panel:number}
export interface Lamp extends Spot{id:string,w:number,h:number,text:string,colour:'red'|'yellow'|'white',round:boolean}
export interface Box{x:number,y:number,w:number,h:number}
export const scale:number
export function place(panel:number,x:number,y:number):[number,number]
export const outlines:[number,number][][]
export const switches:Switch[]
export const knobs:(Spot&{r:number,angle:number,title:string,marks:[number,string][]})[]
export const dials:(Spot&{r:number,kind:keyof typeof dialScale})[]
export const tapes:(Spot&Box&{kind:string})[]
export const poles:Spot[]
export const wheels:Spot[]
export const fdai:Spot[]
export const bolts:Spot[]
export const screws:Spot[]
export const dsky:Spot
export const dskyKeys:[number,number,string][]
export const lamps:Lamp[]
export const readouts:Record<'mission'|'event'|'deltaV'|'oxid'|'fuel',Box>
export const headings:{x0:number,x1:number,y:number,text:string,side:number}[]
export const texts:{x:number,y:number,text:string}[]
export const dialScale:Record<'altimeter'|'g'|'pc'|'amps'|'volts'|'ac'|'unbalance'|'antenna'|'cross',[number,number][]>
