import {M,Y,Z} from '../gpu/geometry.ts'
import {DEG} from '../flight/math.ts'
import {towerYaw} from '../flight/saturn.ts'

/** Turn of the stack away from the tower, in the flight frame. The tower
 * stands on the site's +X, and the site is turned by the launch azimuth. */
export function leanFromTower(t:number,azimuth:number){
  const yaw=towerYaw(t)
  return yaw?Y(azimuth).multiply(Z(yaw*DEG)).multiply(Y(-azimuth)):M()
}
