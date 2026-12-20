// The cloud lab's shader, as the owner approved it on 17 December 2026
// (.work/lab-signed-off-20261217/cloud.wgsl): the shading and density code
// the game shares (src/gpu/cloudLook/), with the lab's own stand-in scene,
// path tracer and image passes between, in their original order. The text
// is the approved file byte for byte (tests/cloud-shared.test.ts).
import head from '../src/gpu/cloudLook/head.wgsl?raw'
import core from '../src/gpu/cloudLook/core.wgsl?raw'
import flame from '../src/gpu/cloudLook/flame.wgsl?raw'
import sun from '../src/gpu/cloudLook/sun.wgsl?raw'
import camera from '../src/gpu/cloudLook/camera.wgsl?raw'
import march from '../src/gpu/cloudLook/march.wgsl?raw'
import scene from './labScene.wgsl?raw'
import sky from './labSky.wgsl?raw'
import surface from './labSurface.wgsl?raw'
import scenePass from './labScenePass.wgsl?raw'
import reference from './labReference.wgsl?raw'
export const labShader=[head,core,scene,flame,sky,sun,surface,camera,scenePass,march,reference].join('')
