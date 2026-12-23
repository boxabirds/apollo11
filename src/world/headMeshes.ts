// The six men of models/heads.json and the meshes scripts/heads.py makes of each.
export const headNames=['commander','pilot','lander','leader','helper','technician'] as const
export type HeadName=typeof headNames[number]
const title=(name:string)=>name[0].toUpperCase()+name.slice(1)
export const headParts=new Map(headNames.map(name=>[name,
  {near:'head'+title(name),far:'head'+title(name)+'Far',hair:'hair'+title(name),thin:'hair'+title(name)+'Far'}]))
/** The communications cap as each man wore it (models/pressure.mjs). Only the crew have one. */
export const capMesh=(name:HeadName)=>name==='lander'?'carrierLander':name==='pilot'?'carrierPilot':'carrier'
/** Hair that falls out from under the communications cap. Photographs show some on Armstrong only (AS11-37-5528). */
export const fringes=new Map<HeadName,string>([['commander','fringeCommander']])
/** Every mesh of a head, for the loader. */
export const headMeshes=[...[...headParts.values()].flatMap(p=>Object.values(p)),...fringes.values()]
