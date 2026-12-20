// Cloud lab: step M0 of docs/research/"Real-Time Fire-Lit Smoke ...".md.
// Site axes: +X north, +Y up from the launcher deck, +Z east, metres.
// Volumes are stored north, east, up, so a site point reads them as .xzy,
// as in src/gpu/launchCloudBake.wgsl. Radiance is in kcd/m², irradiance in klux.
const PI=3.14159265;
const MAX_LIGHTS=8u;
struct U {
  eye:vec4f,        // xyz, tan of half the vertical field of view
  right:vec4f,      // xyz, aspect
  up:vec4f,         // xyz, frame number
  fwd:vec4f,        // xyz, split: -1 fast only, 0 to 1 share of width drawn fast, 2 reference only
  size:vec4f,       // full width, height, render width, render height
  lo:vec4f,         // working box corner, share of the later frame
  box:vec4f,        // working box size, mission time
  aLo:vec4f,        // earlier frame: corner, seconds since it
  aSize:vec4f,      // its size, fastest flow
  bLo:vec4f,        // later frame: corner, seconds until it
  bSize:vec4f,      // its size, fastest flow
  sun:vec4f,        // unit vector to the Sun, advect (1) or crossfade (0)
  sunE:vec4f,       // direct normal irradiance, rgb klux, sky blueness
  skyZ:vec4f,       // zenith luminance, kcd/m², sun zenith cos, ground albedo, majorant
  skyMean:vec4f,    // mean radiance of the upper sky, rgb
  ground:vec4f,     // radiance of the lit ground, rgb, horizontal diffuse illuminance klux
  media:vec4f,      // steam albedo, soot albedo, steam extinction, soot extinction
  media2:vec4f,     // least share, density power, steam gain, soot from heat
  phase:vec4f,      // g forward, g back, forward share, octaves
  ms:vec4f,         // a, b, c, powder
  heat:vec4f,       // gas temperature, heat power, emission scale, ambient temperature
  march:vec4f,      // step, growth, max steps, jitter
  march2:vec4f,     // light steps, bounces, reference samples so far, fast samples so far
  terms:vec4f,      // sun, sky, fire, glow switches
  flame:vec4f,      // top of the column (engine exit), radius
  flame2:vec4f,     // lower end height, sheath length, vehicle base height, light count
  flameCore:vec4f,  // radiance of the bright column, rgb
  flameSheath:vec4f,// radiance of the sheath, rgb
  post:vec4f,       // exposure, 0, 0, 0
  tricks:vec4f,     // Supercell: fire taps (0 march, 1 taps), lit-side strength, its reach in metres, its slope
  tricks2:vec4f,    // Supercell: unsharp strength, scattering model (0 octaves, 1 three-term), empty-space skip, 0
  detail:vec4f,     // detail.wgsl: tricubic on, game erosion on, erosion share, sharpen power
  detail2:vec4f,    // detail.wgsl: profile floor, fine noise strength, its scale in metres, its warp in metres
  cur:vec4f,        // image being drawn: scene width and height, cloud width and height
  disp:vec4f,       // image being shown: scene width and height, cloud width and height
  band:vec4f,       // rows drawn this submit: first row, count (of the pass being drawn); slow-GPU repeat
  lights:array<vec4f,16>, // per light: position, radius; intensity rgb (kcd), 0
}
@group(0) @binding(0) var<uniform> u:U;
@group(0) @binding(1) var lin:sampler;
@group(0) @binding(2) var smokeA:texture_3d<f32>;
@group(0) @binding(3) var smokeB:texture_3d<f32>;
@group(0) @binding(4) var flowA:texture_3d<f32>;
@group(0) @binding(5) var flowB:texture_3d<f32>;
@group(0) @binding(6) var fieldOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(7) var field:texture_3d<f32>;
@group(0) @binding(8) var lightOut0:texture_storage_3d<rgba16float,write>;
@group(0) @binding(9) var lightOut1:texture_storage_3d<rgba16float,write>;
@group(0) @binding(10) var lightOut2:texture_storage_3d<rgba16float,write>;
@group(0) @binding(11) var light0:texture_3d<f32>;
@group(0) @binding(12) var light1:texture_3d<f32>;
@group(0) @binding(13) var light2:texture_3d<f32>;
@group(0) @binding(14) var<storage,read> planck:array<vec4f>;
@group(0) @binding(15) var<storage,read_write> geo:array<vec4f>;      // full size: colour, distance
@group(0) @binding(16) var<storage,read_write> fast:array<vec4f>;     // render size: in-scatter, transmittance
@group(0) @binding(17) var<storage,read_write> refImg:array<vec4f>;   // render size: whole radiance
@group(0) @binding(18) var hdrOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(19) var<storage,read> geoIn:array<vec4f>;
@group(0) @binding(20) var<storage,read> fastIn:array<vec4f>;
@group(0) @binding(21) var<storage,read> refIn:array<vec4f>;
@group(0) @binding(22) var coarseOut0:texture_storage_3d<rgba16float,write>;
@group(0) @binding(23) var coarseIn0:texture_3d<f32>;
@group(0) @binding(24) var coarseOut1:texture_storage_3d<rgba16float,write>;
@group(0) @binding(25) var coarseIn1:texture_3d<f32>;
@group(0) @binding(28) var flowOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(30) var bakedOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(31) var baked:texture_3d<f32>;   // density with the tricubic and erosion layers baked in (detail.wgsl)
