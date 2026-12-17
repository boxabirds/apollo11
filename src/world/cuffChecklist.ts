// The sewn-on cuff lists of both men, abridged from the pre-flight photographs
// S69-38898 (Armstrong) and S69-38937 (Aldrin), in the words and order printed there.
// Only letters have glyphs, so slashes, dashes and brackets print as spaces and
// long lines lose their tail. Each 4x6 glyph fits in a 24-bit integer, lossless in
// the floating-point fabric buffer.
const strokes=[
  '699f99','e9e99e','788887','e9999e','f8e88f','f8e888','788b97',
  '99f999','722227','111196','9aca99','88888f','9ff999','9ddb99',
  '699996','e99e88','6999b7','e99ea9','78611e','f22222','999996',
  '999962','999ff9','996699','996222','f1248f',
].map(row=>parseInt(row,16))
const leftWidth=16 // the left column leaves one blank character before the right
function columns(left:string[],right:string[]){
  if(left.some(t=>t.length>=leftWidth)||right.some(t=>t.length>32-leftWidth))throw Error('Cuff checklist column')
  return left.map((t,i)=>t.padEnd(leftWidth)+(right[i]??''))
}
function print(rows:string[]){
  if(rows.length!==12||rows.some(line=>line.length>32))throw Error('Cuff checklist dimensions')
  const text=rows.map(line=>line.padEnd(32)).join('')
  return Float32Array.from(text,c=>strokes[c.charCodeAt(0)-65]??0)
}
export const cuffChecklist=[print(columns([
  'CDR  LMP','TRANSFER CAM','PREL CKS','LM STATUS PHOTO','TERRAIN','LIGHTING PHOTO','PHOTO EGRESS',
  'TV CHANGE LENS','PHOTO SWC CAM','BULK SAMP','UNSTOW BAG','UNPACK SRC'
],[
  'RECV STILL CAM','QUAD II Y GEAR','EASEP OFFLOAD','EASEP DEPLOY','DOCUMENTED SAMP','STEREO CORE TUBE',
  'TETHER BAG','BAG SAMPLES','RETRV SWC','PACK CLOSE SRC','PHOTO LMP','TRANSFER BULK'
])),print(columns([
  'LMP  CDR','ENVIR FAM','DEPLOY SWC','EVA ENVIR EVAL','LEAN REACH WALK','BEST PACE','FAST PACE',
  'PENE PHOTO','SCUFF COHESION','GEN EVA EVAL','COLOR CONTRAST','LM INSPECT'
],[
  'PANORAMA','OFFLOAD EASEP','DEPLOY PSE','CLOSE UP PHOTOS','DOCUMENTED SAMP','SRC TO STRUT',
  'UNSTOW SRC','CORE TUBE','UNSTOW SCOOP','DESCRIBE COL SAM','COLLECT ENVIR','CLEAN EMU'
]))]
