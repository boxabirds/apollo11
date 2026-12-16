// Abridged two-column task cues for the playable EVA. Each 4x6 glyph
// fits in a 24-bit integer, lossless in the floating-point fabric buffer.
const strokes=[
  '699f99','e9e99e','788887','e9999e','f8e88f','f8e888','788b97',
  '99f999','722227','111196','9aca99','88888f','9ff999','9ddb99',
  '699996','e99e88','6999b7','e99ea9','78611e','f22222','999996',
  '999962','999ff9','996699','996222','f1248f',
].map(row=>parseInt(row,16))
function print(rows:string[]){
  if(rows.length!==12||rows.some(line=>line.length>32))throw Error('Cuff checklist dimensions')
  const text=rows.map(line=>line.padEnd(32)).join('')
  return Float32Array.from(text,c=>strokes[c.charCodeAt(0)-65]??0)
}
export const cuffChecklist=[print([
  'CDR             SCIENCE',
  ' DEPLOY MESA     ORIENT LRRR',
  ' COMM CHECK      SET LEVEL',
  ' CONT SAMPLE     RELEASE COVER',
  ' ASSIST LMP      CHECK GNOMON',
  ' FLAG            BAG SAMPLES',
  ' PHOTO PAN       RECORD SITE',
  ' SWC CHECK       STOW CORE',
  ' EASEP           SEAL SRC',
  ' CHECK TIME      HOIST',
  '                 CHECK PLSS',
  '                 INGRESS',
]),print([
  'LMP             SCIENCE',
  ' CHECK HATCH     DEPLOY PSEP',
  ' CHECK PLSS      OPEN ARRAYS',
  ' DEPLOY SWC      SET LEVEL',
  ' FLAG            SET ANTENNA',
  ' MOVE TV         CHECK COMM',
  ' PHOTO PAN       CORE TUBES',
  ' OPEN SEQ        CAP CORES',
  ' CARRY EASEP     ROLL SWC',
  ' CHECK TIME      LOAD SRC',
  '                 INGRESS',
  '                 RECEIVE SRC',
])]
