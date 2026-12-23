// The portable oxygen ventilator each man carried to the pad (NASA 69-H-1121
// and KSC-69PC-399). Metres from the centre of the carrying handle. +Z is the
// face with the two hose sockets. The size is estimated against the gloves.
export const unitCase={width:.16,height:.41,depth:.25,drop:.29}
/** Outer radius of the bar the fingers close on, and half the length of the loop. Two
 * gloves fit on it side by side. The loop is as thick as a gloved finger in 69-H-1121. */
export const handleRadius=.013,handleHalf=.105
/** Estimate, kg: a flask of liquid oxygen, a heat exchanger and the regulators in 16 litres.
 * No published weight was found. The period of the swing does not depend on it. */
export const unitMass=11
/** Depth of the plate under the case, m. */
export const footDepth=.016
export const sockets=[[-.034,-.155,.139],[.03,-.245,.139]] as const
/** Outer radius and length of each of the two hoses. */
export const hoseRadius=.021,hoseLength=1.55
/** Estimate, kg for one metre of hose. */
export const hoseWeight=.4
