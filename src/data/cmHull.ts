// Block II, metres. Y increases from the aft face to the docking tunnel.
// Share the actual lathe stations between Sculta, the rigid body contact
// integrals and the local free surface. The apex cover has been jettisoned.
export const backShield=[[.011,-.321],[.48,-.296],[.97,-.22],[1.35,-.133],[1.74,-.018],[1.907,.052],[1.947,.122],[1.953,.2]]
export const sideWall=[[1.951,.198],[1.939,.3],[1.908,.389],[.877,2.278]]
export const openHull=[[0,-.321],...backShield,...sideWall.slice(1),[.526,2.278],[.526,2.891],[0,2.891]]
// Apollo 11 Mission Report Table A-I. Station 1000. Z goes through the
// side hatch, opposite the direction in the mass-properties table.
export const cg={y:37.1*.0254-.321,z:-5.1*.0254}
