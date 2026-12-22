// The six men of models/heads.json and the meshes scripts/heads.py makes of each.
export const headNames=['commander','pilot','lander','leader','helper','technician'] as const
export type HeadName=typeof headNames[number]
const title=(name:string)=>name[0].toUpperCase()+name.slice(1)
export const headParts=new Map(headNames.map(name=>[name,
  {near:'head'+title(name),far:'head'+title(name)+'Far',hair:'hair'+title(name),thin:'hair'+title(name)+'Far'}]))
/** Every mesh of a head, for the loader. */
export const headMeshes=[...headParts.values()].flatMap(p=>Object.values(p))
