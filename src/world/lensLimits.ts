/** The closest and farthest that the player can bring a camera, as a share
 * of the distance that the scene itself would choose. */
export const nearest=.2,farthest=8
/** The same for the view angle from inside a cabin or a helmet, where
 * anything wider only bends the picture. */
export const lensRange:[number,number]=[.2,1.75]
