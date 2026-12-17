/** The closest and farthest that the player can bring a camera, as a share
 * of the distance that the scene itself would choose. */
export const nearest=.2,farthest=8
/** The same for the view angle from inside a cabin or a helmet, where
 * anything wider only bends the picture. */
export const lensRange:[number,number]=[.2,1.75]
/** While the player holds the camera there is no limit to the zoom. These
 * only keep the number finite. The director takes the view back. */
export const closest=1e-3,widest=1e3
