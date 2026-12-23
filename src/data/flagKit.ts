// SI in the solver. Inch figures from NASA SP-214, p. 92, fig. 4-8.
// The top of the bracket is the length datum. The hinge pin is below it.
const inch=.0254
const lower=46.87*inch,total=92.625*inch,radius=.875*inch/2,wall=.035*inch
const cross=47*inch
// Photo S69-38748. The rounded male plug is ~3.5% of the lower pole.
const seat=1.625*inch,crown=.5625*inch
// Origin on the carrier back, +Z opens towards the crew, +Y up the rail.
// Case geometry reconstructed from S69-38748 / S69-38755.
export const carrier={
  width:.17,height:1.285,depth:.116,channel:.081,
  upperX:-.018,lowerX:.047,shaftZ:.008,
  topY:.031,footY:.038,bar:.029,
  springY:[.192,1.163],
  leaf:[[0,0],[0,.039],[-.003,.047],[-.012,.052]],springBase:.0206,
  pinX:.071,pinY:.358,secondY:.629,pinTravel:.052,clearPin:.0425,
  loop:.038,run:.042,hub:.062,
  // The left rail of the ladder, parallel to this case (lander.ts ladderBracket, egress.json).
  railX:-.0636,railZ:-.223,railRadius:.022,
  handleX:-.038,handleY:.872,guide:.116
} as const
const nose=.032
export const staff={
  lower,total,radius,wall,socket:radius-wall,upper:radius,facets:36,
  spigot:.00995,bearing:.0101,seat,crown,collar:.125*inch,
  height:total-lower+seat-crown,
  // The 47 in assembly includes the bracket and the exposed round tip.
  // A captive section permits extension if free. The Apollo 11 crew
  // reported the telescoping joint stuck. Only a little play is modelled.
  cross,nose,reach:cross-carrier.bar-nose,play:.0028,
  rod:.0051,outer:.0071,bore:.00592,sleeve:.0107,
  rodLength:.508,overlap:.098,tieOffset:.0114
} as const
// Start and end of the grit-blasted strips measured from each datum.
export const lowerBands=[
  [8.875*inch,9.375*inch],[(9.375+2.1875)*inch,(9.875+2.1875)*inch],
  [32.87*inch,44.87*inch]
] as const
export const upperBand=[seat+2*inch,seat+14*inch] as const
