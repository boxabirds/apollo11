# Launch and orbital lighting audit

**16 December 2026 · From access arm 9 to low lunar orbit**

At liftoff the Sun was **36.46° above the eastern horizon**. Near the start of translunar injection it was **34.23° below the local horizontal**, well behind Earth. The spacecraft emerges over the Pacific about four minutes into the burn. Sunlight reaches the hull gradually because it first traverses a long path through the atmosphere. The Pacific directly below is still dark.

This audit separates the position and size of the Sun, the direct and diffuse energy reaching a surface, and the exposure of the simulated camera. Only the first of these is closely constrained throughout the flight. The launch-day measurements constrain the next. The final display also depends on approximations to scattering, reflections, lenses and human perception.

## Reproduce the checks

Run these from the project root. The first four commands need no server. The remaining commands accept the address of an existing game server and use headless Chrome with WebGPU. The browser checks load the game, wait for its offline cache, disconnect the browser context and reload it. Portrait is mobile emulation on the host GPU.

~~~sh
node --import tsx scripts/audit-lighting.mjs
node --import tsx scripts/audit-orbits.mjs
node --import tsx scripts/audit-sunrise.mjs
node --import tsx --test tests/lighting.test.ts tests/geography.test.ts tests/orbit-audit.test.ts tests/sunrise.test.ts
node scripts/check-sunrise.mjs http://127.0.0.1:4197/
node scripts/check-sunrise.mjs http://127.0.0.1:4197/ mobile
node --import tsx scripts/check-lighting.mjs http://127.0.0.1:4197/
node --import tsx scripts/check-lighting.mjs http://127.0.0.1:4197/ mobile
node scripts/check-clouds.mjs http://127.0.0.1:4197/
node scripts/check-clouds.mjs http://127.0.0.1:4197/ mobile
OFFLINE=1 node scripts/check-orbit-sky.mjs http://127.0.0.1:4197/
OFFLINE=1 node scripts/check-orbit-sky.mjs http://127.0.0.1:4197/ portrait
node scripts/bench-orbit.mjs http://127.0.0.1:4197/
node scripts/bench-orbit.mjs http://127.0.0.1:4197/ auto
node scripts/bench-orbit.mjs http://127.0.0.1:4197/ mobile
~~~

The [numerical audit](../../scripts/audit-lighting.mjs) prints the instrument interpolation, slant columns and four crossings at 60 integration steps per flight second. The [browser audit](../../scripts/check-lighting.mjs) reads the deployed weather and lighting uniforms, runs the orbital atmosphere functions on the GPU, and compares central image samples before and after two altitude boundaries. Its PNG analysis is outside the renderer. The game uses WebGPU throughout.

## 1. Direction, time and angular scale

[The simulation](../../src/flight/geography.ts) rotates interpolated JPL DE441 geocentric vectors into Earth-fixed axes with the same [Greenwich rotation](../../src/flight/transferFrame.ts) as the trajectories. The first vector precedes liftoff by 92 minutes. Crew access starts a further 63 minutes earlier, so the lighting calculation extends the first position with its velocity over that short interval. The transfer solver retains its original data range. The Moon now moves during the early approach to the hatch.

The previous comparison contained a compensating error. The [Horizons observer table](https://ssd.jpl.nasa.gov/horizons/manual.html) gives planetodetic latitude for the apparent centre of Earth's disk as seen from the Sun or Moon. That is the latitude of the ellipsoid normal. Treating it as the latitude of the geocentric direction overstated the celestial declination. [The conversion](../../src/flight/ephemeris.ts) uses $\tan\delta=(1-e^2)\tan\phi$ for the latitude $\phi$ of the subpoint and squared eccentricity $e^2$ of the Earth reference ellipsoid. Lunar subpoints use a sphere. The Earth vector check at 5,845 times now gives a maximum difference of 0.00308°. Both tables derive from JPL data, so this checks the frame transformations and interpolation.

A second test compares the whole calculation with separate [Horizons observer queries](https://ssd-api.jpl.nasa.gov/doc/horizons.html) for the [pad](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=10&OBJ_DATA=NO&MAKE_EPHEM=YES&EPHEM_TYPE=OBSERVER&CENTER=%27coord%40399%27&COORD_TYPE=GEODETIC&SITE_COORD=%27-80.604%2C28.608389%2C0.032%27&START_TIME=%271969-07-16+10%3A50%27&STOP_TIME=%271969-07-16+14%3A00%27&STEP_SIZE=%271+min%27&QUANTITIES=%274%2C13%2C20%2C32%27&APPARENT=AIRLESS&ANG_FORMAT=DEG&EXTRA_PREC=YES&RANGE_UNITS=%27KM%27&CSV_FORMAT=YES) and [recovery site](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=10&OBJ_DATA=NO&MAKE_EPHEM=YES&EPHEM_TYPE=OBSERVER&CENTER=%27coord%40399%27&COORD_TYPE=GEODETIC&SITE_COORD=%27190.85%2C13.30%2C0%27&START_TIME=%271969-07-24+16%3A40%27&STOP_TIME=%271969-07-24+17%3A30%27&STEP_SIZE=%271+min%27&QUANTITIES=%274%2C13%2C20%2C32%27&APPARENT=AIRLESS&ANG_FORMAT=DEG&EXTRA_PREC=YES&RANGE_UNITS=%27KM%27&CSV_FORMAT=YES). These use the Sun as target 10, geodetic observer coordinates, UT, airless apparent angles and one-minute spacing. Pad 39A is at 28.608389° N, 80.604° W, 32 m. The recovery check uses 13.30° N, 169.15° W, sea level. Azimuth is clockwise from true north.

| UTC in July 1969 | Location | JPL azimuth | Game azimuth | JPL elevation | Game elevation |
|---|---|---:|---:|---:|---:|
| 16th 10:57 | Crew access | 67.5808° | 67.5809° | 3.6026° | 3.5991° |
| 16th 12:00 | Pad | 74.3555° | 74.3562° | 16.6674° | 16.6639° |
| 16th 13:32 | Liftoff | 83.5414° | 83.5427° | 36.4593° | 36.4555° |
| 24th 16:51 | Pacific | 68.8755° | 68.8770° | −2.8415° | −2.8447° |

At nine sampled times the azimuth discrepancy stays below 0.002° and the elevation discrepancy below 0.0041°. The [sidereal time approximation](https://aa.usno.navy.mil/faq/GAST) uses UT1 ≈ UTC. The game omits polar motion, detailed nutation, topocentric solar parallax near Earth and atmospheric refraction. The independent observer queries include apparent-position corrections and exclude refraction. These residuals measure model agreement at fixed locations. Errors in the simulated spacecraft position are additional.

At the pad, the JPL distance is about 152.047 million km. For solar radius $R_\odot=695{,}700$ km the disk diameter $2\arcsin(R_\odot/d)$ is 0.5243°. The [uniform-disk eclipse calculation](../../src/flight/solar.ts), apparent solar image and cloud-shadow width now use the actual distance. The [irradiance scale](https://earth.gsfc.nasa.gov/climate/projects/solar-irradiance/science) uses $1361\,(\mathrm{AU}/d)^2$ W/m², about 1,317.4 W/m² above the air at launch. This is a reference solar output with distance correction. No irradiance time series from 1969 is assumed.

## 2. Light at the launch pad

Marshall’s [AS-506 flight evaluation, appendix A, tables A-1 and A-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=256) gives the surface weather and radiation measurements for LC-39A. [Table A-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=257) labels its times by the hour ending in **EST**. The launch at 13:32 UTC corresponds to 08:32 EST on that table. The reported unit is gram calories per square centimetre per minute. The conversion takes one gram calorie as 4.184 J, giving a factor of $41840/60$ to W/m².

| Reading | Total horizontal | Normal incident | Diffuse sky |
|---|---:|---:|---:|
| Hour ending 08:00 | 0.42 | 0.36 | 0.24 |
| Hour ending 09:00 | 0.77 | 0.54 | 0.40 |
| Interpolated 08:32, W/m² | 423.05 | 317.98 | 226.87 |

Using solar elevation $\alpha$ gives an independent horizontal sum $317.98\sin\alpha+226.87=415.81$ W/m². The 1.7% difference from 423.05 includes rounding, angular variation and interpolation. Taking the entire 09:00 row instead would give 376.56 W/m² normal incident and 278.93 W/m² diffuse. The hourly data cannot establish instantaneous sunlight at release. The interpolation is a lighting constraint and its extra digits make the implementation reproducible. The first preflight sample precedes the 06:00 record by three minutes and uses that record.

[The model](../../src/flight/daylight.ts) assigns the broadband incident target to the green reference channel and derives the other two channels from the relative spectral transmission. It estimates the unresolved attenuation above the site after allowing for the simulated air and cloud path. The vehicle reference sees about 0.986 of the beam through the procedural cloud field at release. The residual optical depth clears through the estimated high bank between 8.84 and 11.66 km. This allocation of extinction to height is uncertain. Cloud cover and irradiance alone do not identify the layers responsible for the attenuation.

Cloud shadows on the ground reduce only the direct part of the horizontal light. The hull receives diffuse irradiance from the visible sky hemisphere and a ground return with estimated 16% reflectance. A separate white-level adjustment controls how that large change in brightness appears to the camera during ascent. These choices preserve the measured split before applying the exposure. The RGB samples are relative spectral proxies. Adding them as watts would count the incoming energy three times.

## 3. Atmospheric path and colour

The beam uses the [ascent air profile](launch.md) near the Cape and the [U.S. Standard Atmosphere](https://ntrs.nasa.gov/citations/19770009539) elsewhere. With wavelength $\lambda$ in micrometres, the [Rayleigh optical thickness approximation](https://ntrs.nasa.gov/api/citations/20020069116/downloads/20020069116.pdf#page=43) is

$$
\tau_R=0.008569\,\lambda^{-4}
(1+0.0113\,\lambda^{-2}+0.00013\,\lambda^{-4}).
$$

This gives 0.04932, 0.09728 and 0.22129 for the 650, 550 and 450 nm samples at a standard column. The slant integral evaluates height $h(z)=\sqrt{b^2+z^2}-R$, where $b$ is the ray’s perpendicular distance from Earth’s centre and $z$ measures distance from its tangent along the ray. The relative molecular column is $M_R=\int \rho(h)\,dz/(101325/g_0)$. A ray crossing solid Earth contributes zero direct light. A ray grazing above it can include two long segments. A 12-point Gauss–Legendre rule per segment concentrates samples near the lowest point and splits at 16 km near the tropopause. Integration stops at 100 km.

The aerosol model adopts a [1.2 km scale height](https://ntrs.nasa.gov/api/citations/19660010227/downloads/19660010227.pdf#page=153). At the Cape a [2% contrast threshold](https://amt.copernicus.org/articles/19/7467/2026/) over 16 km gives $-\ln(0.02)/16000=2.445\times10^{-4}$ m⁻¹. Subtracting molecular extinction at the surface gives an approximate 550 nm aerosol optical thickness of 0.28. Outside the Cape the default is 0.08. [Pacific island observations](https://journals.ametsoc.org/view/journals/atsc/59/3/1520-0469_2002_059_0501_opoaai_2.0.co_2.xml) place the mean 500 nm optical depth near 0.07–0.08. The model uses illustrative Ångström exponents of 1.1 at the Cape and 0.7 elsewhere. These assumptions stand in for the missing 1969 vertical aerosol profiles.

Transmission is $T=\exp(-\tau_R M_R-\tau_a M_a)$ with aerosol column $M_a=\int \exp(-h/H_a)\,dz/H_a$. Chord-weighted quadrature samples 12 strips across a grazing solar disk. The [orbital shader](../../src/gpu/globe.wgsl) fits the same columns for fast per-pixel evaluation. The [Chapman integral](https://acp.copernicus.org/articles/24/5093/2024/) provides context for the geometry of a spherical exponentially stratified atmosphere. Here the gas density comes from the layered pressure profile.

| Numerical check | Result |
|---|---:|
| Molecular mass at zenith, standard columns | 1.00223 |
| Horizontal sea-level path, standard columns | 35.2617 |
| Two-sided sea-level tangent, standard columns | 70.5234 |
| Maximum gas error against 32,768 midpoint bins, 11 rays | 0.0564% |
| Maximum aerosol error on the same rays | 0.0102% |
| Maximum gas fit error on WebGPU, 128 angles | 0.0152% |
| Maximum aerosol fit error on WebGPU, 128 angles | 0.0267% |
| Maximum tangent fit error through 60 km | 3.12% |
| Maximum absolute green transmission discrepancy, 0–97 km | 0.00157 |

The table checks the numerical solution against the assumed profiles. The scattered-light palette, ice phase function, multiple scattering and very high airglow are approximations. No refraction, ozone absorption, polarisation, spectral camera response or solar limb darkening is solved. The molecular column at zenith differs slightly from unity because local gravity and the conversion from geometric to geopotential height vary along the ray.

### A camera inside the atmosphere

A horizontal ray from a camera above the clouds still passes through air. At the old switch between ground and orbital lighting, an upward ray could lose this entire column of air and produce a straight seam in the sky. [The CPU table](../../src/flight/skyColumns.ts) evaluates 25 pairs of molecular and aerosol integrals for the actual height of the camera. Elevation samples concentrate near the horizon. The same table stores the log of the complete chord above each tangent height, with a break near the tropopause.

For a sight line with outward direction cosine $\\mu\\geq0$, [the GPU](../../src/gpu/globe.wgsl) uses the outward integral $U(h,\\mu)$. Looking slightly down and still clear of the ground, the integral is $2U(h_t,0)-U(h,|\\mu|)$, where $h_t$ is the tangent altitude. This subtracts the part of the chord behind the eye. Both expressions give $U(h,0)$ for a horizontal ray. At the upper boundary the ordinary orbital column takes over.

[The WebGPU comparison](../../scripts/check-columns.mjs) samples 128 upward and 128 grazing directions at each of 19 heights from 7.2 to 99.99 km. It compares transmission at 550 nm with direct slant integration for each ray. In the 4,864-ray run on this Mac, maximum absolute differences were 0.000105 looking up and 0.001567 looking down, rounded up. The two horizontal limits agreed to within $10^{-9}$. This checks the shader approximation against the same physical profile. The atmosphere's measured density and aerosol content are separate sources of uncertainty.

## 4. Eclipse timing and visible brightness

The vehicle and the orbital map use a reference sphere of radius 6,371 km. An independent calculation holds the game’s geodetic position and height fixed, then tests the solar ray against the WGS 84 ellipsoid with semiaxes $a,a,b$. Divide the observer’s position and the ray direction componentwise by the semiaxes to obtain $\mathbf p,\mathbf s$. The unit-sphere tangent occurs when $\mathbf p\cdot\mathbf s/(|\mathbf p||\mathbf s|)=-\sqrt{1-|\mathbf p|^{-2}}$. This also tests whether reference-sphere geometry materially mistimes lighting in these four passes.

| Event | Half geometric disk, GET s | WGS 84 tangent, GET s | Half direct light at 550 nm, GET s |
|---|---:|---:|---:|
| First parking sunset | 2625.73 | 2625.65 | 2616.28 |
| First parking sunrise | 4857.35 | 4857.37 | 4866.72 |
| Last parking sunset | 7925.08 | 7925.00 | 7915.75 |
| Injection sunrise | 10108.32 | 10108.33 | 10113.93 |

The largest difference in the geometric tests is five integration steps, about 0.083 s. The atmosphere has a much larger effect. During injection the disk appears from 002:48:25.68 through 002:48:30.93. The beam reaches half strength near 002:48:32.50 in red, 002:48:33.93 in green and 002:48:35.67 in blue. The [assisted clock](../../src/flight/pace.ts) eases around the geometric crossing and the high-contrast part of the colour change. It leaves the manual 1× clock alone.

The [virtual camera](../../src/gpu/exposure.ts) retains some low-light gain until that beam returns. Its near-Earth ramp uses $G(x)=3.2/(1+2.2x)$ with $x$ the transmitted green fraction of unobstructed sunlight. The product $xG(x)$ increases throughout the ramp. A separate adjustment gives additional visibility in deep shadow. This controls the image, independent of the measured irradiance and orbital time. Earthshine uses a Lambert phase integral at great distance and the local solar projection in low orbit. Diffuse return scales with squared apparent radius, plus a small visibility floor. Real ocean glint, atmospheric emission and indirect light from spacecraft hardware are more complex.

## 5. Clouds, coast and image continuity

The game has a [procedural condensate field](../../src/gpu/cloudLight.wgsl) for the three local launch banks and a marine bank. [Measured base heights and estimated thicknesses](../../src/flight/localWeather.ts) drive layer intersections and extinction. The measured winds are described in the [launch winds audit](orbits.md#launch-winds). The cloud field stores the water fraction, overhead light and two attenuated solar paths. These paths use the Sun directions computed at crew access and release respectively. The [cloud pass](../../src/gpu/weather.wgsl) interpolates them by elevation, so the rising Sun changes how the cloud shapes are lit. The same four bytes per voxel hold both directions. Scattering angles and the reference point for vehicle shadows still use the actual view and light. The specific cloud formations are illustrative. They stay fixed during the compressed preflight checklist, then advect with the final countdown and ascent.

[Vertical-column tests](../../scripts/check-clouds.mjs) count columns with optical depth above 0.10. These are coverage diagnostics over a horizontal area. A ground observer reports a sky fraction, which depends on the positions, overlap and height of the clouds.

| Bank | Reported sky fraction | Desktop column fraction | Portrait column fraction |
|---|---:|---:|---:|
| Cumulus | 0.10 | 0.104 | 0.101 |
| Altocumulus | 0.20 | 0.194 | 0.191 |
| Cirrostratus | 0.90 | 0.911 | 0.911 |
| Marine | 0.60 | 0.599 | 0.598 |

The [local ground projection](../../src/gpu/sky.wgsl) blends the Cape survey imagery into the geographic orbital texture between 31.8 and 40.92 km from the centre of the square survey footprint. Previously the renderer returned open ocean beyond the imagery in every direction, including inland. The new projection reconstructs a spherical surface normal from the north and east components of the surface chord at the pad. The global detail cache now starts fetching above 3.5 km, before the high-altitude blend begins. Local ground haze uses the finite path to the camera with a spherical grazing limit.

The vehicle’s reflected sky now blends continuously into the orbital reflection. A frame-ID change at 20 km used to switch both the material palette and reflected fill. The local sky begins blending into the orbital sky at 6.9 km and the blend ends at 32.8 km. A cockpit frame copies the exterior beam and applies the same weather shadow at the vehicle. Cabin display and instrument lighting are independent.

### Offline image checks

The [WebGPU checks](../../scripts/check-lighting.mjs) captured 25 states in each of two Chrome contexts after offline reload. A 1/60 flight-second pair straddled each altitude boundary. The measured quantity is an average of weighted RGB code values from a central image region, scaled to 0–255. Camera orientation, camera motion and display gain affect these values, so the checks only look for discontinuities and legibility.

| Check | Desktop 1440 × 880 | Portrait 412 × 898 at 1.5 device scale |
|---|---:|---:|
| Launch green reference after cloud attenuation | 318 W/m² | 316 W/m² |
| Change from 19,996 to 20,004 m | −0.23 | +0.09 |
| Change from 32,796 to 32,807 m | +0.12 | +0.20 |
| S-IVB hull sample at restart | 80.71 | 85.63 |
| S-IVB shaded face at 002:48:50 | 14.03 | 19.11 |
| S-IVB illuminated broadside at 002:50:02.1 | 100.17 | 106.35 |

The tracking camera looks past the S-IVB toward the rising Sun during injection. Even when the direct beam reaches 1,317 W/m², the viewer sees the shaded side. The camera turns back to the illuminated broadside before cutoff. The optical checks and camera checks put separate limits on numerical and visual errors. The browser also checks that changing the camera yaw does not change the cloud shadow, that the cabin inherits the same beam, and that a passage through the cumulus darkens the direct component. The checks exercise a host GPU using desktop and mobile viewport settings. They establish neither a sustained frame rate nor agreement with a calibrated film exposure or an actual mobile device.


## 6. Orbital clouds

At the start of translunar injection Columbia is about 189.03 km above Earth. The nearest simulated cloud top directly below is **177.48 km** away. Apparent speed is mostly a consequence of the camera, ground track and time compression. At 16× a 200 km stretch of cloud can pass beneath the vehicle in under two real seconds. The [ground-track measurements](orbits.md) give a separate check on the angular motion.

### Looking through a layer

The [globe shader](../../src/gpu/globe.wgsl) integrates through two spherical banks. For a ray starting at radius $R$ with outward direction cosine $c$, distance $s$ to a level $h$ above the start follows from $s^2+2Rcs=h(2R+h)$. Rationalising the positive root gives

$$
s(h)=\frac{h(2R+h)}{\sqrt{(Rc)^2+h(2R+h)}+Rc}.
$$

This avoids a difference of two radii of order 6,371 km. Subtracting the distances to the bottom and top of a layer gives its chord length $L$. A camera inside the layer clips the chord. The global cloud map has pixels about 5 km wide, so on its own it looks blurred from parking orbit. It now decides only how much cloud there is. The shapes come from four repeating patches of real cloud at 250 m per pixel, 451.5 km across, [prepared](../../scripts/cloud-tiles.py) from VIIRS satellite scenes: scattered cumulus, broken banks, closed cells and ice fibres. Each patch stores the rank $u$ of every pixel from 0 to 1. Where the global map calls for cover $C$, cloud stands wherever $x=u+C-1$ is positive, so the patch fills the required fraction. A second copy 6.37 times smaller adds structure down to about 40 m. The patches are fixed to the six faces of a cube that turns with the wind of each bank. Neighbouring faces blend within 1.8° of their common edge.

In the liquid bank $\sqrt{x}$ is the height of the cloud top as a fraction of the 1.4 km layer. The renderer steps along the chord until it passes below that relief, so near cloud tops hide what lies behind them. Two or three further samples towards the Sun in the same relief give the shaded sides and the shadows of neighbouring clouds. The vertical transport depth is $2kx\min(1,\frac14+2x)$, where $k$ is the reference value in the table, so a complete deck carries about the reference depth at its median rank and thins to nothing at its edges. Opacity follows from the chord length. When a pixel covers many patch pixels, the mean of that opacity over all ranks replaces it. The ice bank has no relief. Shadows on the ground sample the same moving field along the centre-path secant, with a width based on the apparent solar disk. The shadow of the ice bank uses the mean opacity only. Distant photographic views from the transfer keep the earlier, unstructured average.

The table gives illustrative, fully condensed reference columns. The [MODIS water-path relationship](https://atmosphere-imager.gsfc.nasa.gov/sites/default/files/ModAtmo/C005_CloudOpticalProperties_ver311.pdf#page=9) gives extinction depth $\tau_e=3W/(2\rho r_e)$ for water column $W$, droplet density $\rho$ and effective radius $r_e$. The shader approximates diffuse transport with $(1-g)\tau_e$ where $g$ is the mean scattering cosine. The [liquid and cirrus asymmetry estimates](https://acp.copernicus.org/articles/22/10247/2022/acp-22-10247-2022.html) depend on habit, wavelength and particle size. The ice bank uses an equivalent sphere in water units, with $\rho=1000$ kg/m³ for both rows.

| Layer | Mean condensate | $W$ | $r_e$ | $g$ | $\tau_e$ | Transport depth |
|---|---:|---:|---:|---:|---:|---:|
| Liquid, 1.70–3.10 km | 0.12 g/m³ | 168 g/m² | 12 µm | 0.85 | 21 | 3.15 |
| Ice, 9.45–11.55 km | 0.04 g/m³ | 84 g/m² | 35 µm | 0.77 | 3.6 | 0.828 |

The two banks have different amounts of atmosphere above them. The molecular column from the centre of the lower bank to space is 0.7491 standard columns at zenith. From the upper bank it is just 0.2436. The shader uses separate fitted slant paths from each bank, with the local incidence angle at that radius. Light scattered by the air below a cloud can be in shadow while the air above it is still sunlit. In the [offline GPU tests](../../scripts/check-lighting.mjs) the maximum relative difference between the two fitted molecular and aerosol column pairs and direct quadrature was 0.021%. These error bounds concern the ray integrals. Near the horizon the search for the cloud tops takes at most five steps and can miss narrow gaps. The satellite scenes already contain the light and shade of their own Sun, which the relief treats as height. The cloud water estimates, reduced optical depth, simplified in-scattering and shadow brightness are visual assumptions. There is no reconstruction of individual storms along the 1969 ground track.

### Sea and air between the clouds

Light scattered into the view used a blue source colour multiplied by an optical depth that was already blue. Counting the colour twice made the sea a saturated blue, gave the Sahara a mauve cast and, near the terminator, spread the orange of the sunrise band over the dark Pacific. The source is now nearly white for both air and haze and reddens with the slant path of the sunlight. Its strengths are set by eye against orbital photographs such as [AS07-5-1635](https://images-assets.nasa.gov/image/as07-05-1635/as07-05-1635~large.jpg), [AS09-23-3592](https://images-assets.nasa.gov/image/as09-23-3592/as09-23-3592~large.jpg) and [ISS017-E-13842](https://images-assets.nasa.gov/image/iss017e013842/iss017e013842~large.jpg). The glint uses a Gaussian spread of wave slopes after [Cox and Munk](https://doi.org/10.1364/JOSA.44.000838), with a mean square slope from 0.016 to 0.042 that varies over tens of kilometres. The variation is invented.

### Cost

Timestamp queries on an M5 Max, with the old and new shaders alternating in the same page, gave 1.31 times the former time for the fullscreen sky at 2,560 × 1,664 over seven views, from 1.19 to 1.37. Balanced quality gave 1.30 and a phone-sized view 1.29. The slowest view took 1.13 ms. These runs shared the machine with other work. The M2 has not been measured since this change.

### Rendering checks

The [orbital checks](../../scripts/check-orbit-sky.mjs) reconstructed the centres and both boundaries of each bank independently in double precision. They used six surface incidence cosines from 0 to 1, checked that a camera at the centre clips the upper half, verified chord lengths to 6 cm and checked eastward drift at the equator. It also samples the cloud patches on the GPU. Each covers the requested fraction to within 0.04, a walk across a cube edge in 100 m steps finds no seam beyond the cloud's own variation, and the mean opacity agrees with its integral to 0.02. The same program measured the moving Earth and Moon tracks in two offline contexts. The Learn checks found both cloud and ground pixels through the same production geometry.

The [timing script](../../scripts/bench-orbit.mjs) used a 100-frame warm-up and 180 moving frame intervals at normal simulation speed, starting in Earth parking orbit. These are headless Chrome results on an Apple M2. The first viewport matches the display pixel dimensions. The second row uses the same display with adaptive internal resolution. The third uses a phone-sized viewport on that Mac.

| Output and settings | Last internal target | Mean frames/s | Median interval | 95th percentile |
|---|---:|---:|---:|---:|
| 2560 × 1664, High, 4× MSAA | 2560 × 1664 | 60.0 | 16.7 ms | 16.8 ms |
| 2560 × 1664, Auto, 4× MSAA | 2355 × 1531 | 60.0 | 16.7 ms | 16.7 ms |
| 618 × 1347, High, one sample | 618 × 1347 | 60.0 | 16.7 ms | 16.8 ms |

A separate timing case draws the orbital sky across an unoccluded target with the same matrices and sample count. Hardware timestamps cover six draws from first start to last end. Dividing by six accounts for overlapping passes on a tiled GPU. Each result is the median of six batches. The diagnostic script requests timestamps only on supported adapters with High selected. They are optional in the game.

| GET seconds | Desktop sky GPU | Portrait sky GPU |
|---|---:|---:|
| 720 | 5.43 ms | 0.92 ms |
| 780 | 7.63 ms | 1.10 ms |
| 1,330 | 5.72 ms | 0.80 ms |
| 2,190 | 9.20 ms | 1.16 ms |
| 2,650 | 7.39 ms | 0.79 ms |
| 10,076.2 | 7.63 ms | 0.78 ms |

In a separate paired comparison alternating the previous single sample per bank with the new finite chords, median desktop draw costs spanned 6.53–9.18 ms and 6.11–9.02 ms respectively. The shader skips fine detail outside its resolved range, clear regions and star shading behind the planet. This keeps the cost close in that sample. Timings can change substantially with system load and GPU power state. One earlier run without waiting for preceding submissions to complete reached 15.42 ms for a sky draw at GET 2,190. The moving test covers only three seconds of flight, and browser frame callbacks do not measure actual display scanout. Sustained performance over an entire flight, on the physical display or on a phone remains unverified.

## 7. Sunrise from Eagle

At **101:38:33.5** the Sun’s centre clears a sphere with lunar radius 1,737.4 km. It is still behind a ridge. At **101:38:47.5**, roughly 14 seconds later, the model predicts half the solar disc is visible. Both times are computed for the assisted trajectory. Neither is an observed Apollo 11 event time.

### Terrain shadow

The [horizon calculation](../../src/world/lunarHorizon.ts) uses the same [NASA Goddard LRO laser altimeter map](https://svs.gsfc.nasa.gov/4720/) as the distant terrain. The source is `ldem_16`, a 5,760 × 2,880 height field referenced to 1,737.4 km. The [conversion](../../scripts/moon.mjs) quantises elevations in four-metre increments. At the equator a pixel spans about 1.90 km. The reduced version averages groups of four pixels and spans 3.79 km. The game keeps ten degrees of latitude around the equator in memory for lighting.

For an observer at radius $r$ and a point on the ground of radius $a=R+z$, let $\psi$ be their angular separation at the Moon’s centre. The terrain point has a vertical coordinate $a\cos\psi-r$ and a horizontal range $a\sin\psi$ in the observer’s local frame. On each bearing, the highest elevation is

$$ H=\max_{\psi}\operatorname{atan2}(a\cos\psi-r, a\sin\psi). $$

The search spans potential tangents for heights between −12 and +12 km. Nine vertical strips cover the solar image. At transverse coordinate $u$ in solar radii, a strip has half-height $b=\rho\sqrt{1-u^2}$ radians, where $\rho$ is the apparent solar radius. For solar centre elevation $e$ the visible length is $\min(2b,\max(0,e-H+b))$. Summing visible lengths and dividing by the sum of complete lengths gives the direct light fraction. This weights by area and treats solar brightness as uniform. The same strips clip the [solar image](../../src/gpu/common.wgsl) and [Learn target](../../src/gpu/identifySky.wgsl). The terrain mesh still writes depth. The cabin inherits the illuminated fraction of its exterior frame.

Outside the mapped orbital calculation, eclipses retain the spherical model. That includes points more than 3° from the equator, heights below 14 km and searches that would leave the strip. Ground shadows use their separate local terrain calculations. The rendered terrain is tessellated, so its visible ridgeline can differ by pixels from the measured horizon. The model lacks lunar limb photometry and does not resolve small crags.

### Independent checks and cost

The [comparison script](../../scripts/audit-sunrise.mjs) reconstructs a separate horizon from [SLDEM2015](https://pgda.gsfc.nasa.gov/products/54) at 128 pixels per degree, about 237 m at the equator. It projects surveyed points in three dimensions sampled every half pixel. It uses 41 solar strips and shares the same spacecraft and solar directions. Both terrain products use laser altimetry, so this tests sensitivity to resolution and calculation method. It cannot establish the true timing error in the flight path.

| Field | Half-light GET, s | Difference from denser calculation | Retained heights | Median active CPU cost |
|---|---:|---:|---:|---:|
| LOLA 16 px/degree | 365,927.643 | −0.237 s | 1,843,200 bytes | 0.181 ms |
| Reduced 8 px/degree | 365,927.398 | −0.482 s | 460,800 bytes | 0.091 ms |
| SLDEM 128 px/degree | 365,927.880 | — | Offline comparison only | — |

The times are printed to milliseconds to distinguish the numerical results. They imply no such historical precision. The central skyline would give the same dip as a sphere about 7.45 km above the reference radius in the desktop calculation. This equivalent radius summarises the line of sight. The physical summit may lie at a different distance and height. The CPU measurements are medians of 15 batches of 120 active calculations in Node on the development machine. Ordinary sunlit and eclipsed frames bypass the terrain search outside the possible height envelope.

The [tests](../../tests/sunrise.test.ts) compare smooth synthetic surfaces at −4,096, 0 and +4,096 m against circular eclipse areas, including a longitude wrap. The largest absolute fraction discrepancy was below 0.008. Running through the descent-orbit burn, loading the low-orbit chapter, replaying a clock seek and restoring a serialised state agreed within 0.001 in illuminated fraction at the cue. A fixed presentation cue lets the clock worker and the game use identical pacing without consulting the graphics device.

### Tracking camera

The [exterior director](../../src/world/sunrise.ts) projects a point on the reference limb directly below the Sun into the upper right of the frame. The disc moves with the actual line of sight. During the low coast the camera turn accounts for acceleration of the presentation clock. The lens meters for the shaded vehicle with up to one additional stop. Neither manoeuvre changes the source of illumination. The operator’s turn, pitch, strafe and zoom are applied separately.

Rays through the disc centre and four edges cleared the submitted Sculta triangles at the two cues for aspect ratios 390/844, 1, 16/9 and 2.37. At 60 Hz in 16/9 and 30 Hz in portrait the maximum tracking turn was 50.6°/s in injection and 54.8°/s in low lunar orbit. At the default assisted rate each partial eclipse lasted about 1.47 and 2.00 screen seconds respectively. After half-light the disc remained in the central 90% of the width and 80% of the height for at least 4.36 and 2.66 screen seconds respectively. Explicit time compression can shorten both views.

[Offline WebGPU captures](../../scripts/check-sunrise.mjs) in Chrome at 1,472 × 848 and 390 × 844 with 1.5 device scale sampled the central part of the projected disc in the final image, including the HUD. At GET 365,921 the geometric clearance was +0.38° but terrain still covered the Sun. The desktop sample measured RGB (9, 10, 13). At 365,928 it was (225, 222, 214), and by 365,937 all channels exceeded 235 in both configurations. The test also opened the Sun’s article from the projected spot over the Pacific and over lunar terrain. These are display values after tone mapping and bloom. The separate illumination test uses incident energy. The portrait run emulates a touch display on this computer.

## Orbital check on 21 December

The headless test still used the time before the orbit correction. It measured a fraction of 0.76846 at 10,109.45 mission seconds, 1.13 s after the half-disc crossing. The original fixed patch also missed the illuminated side as the camera rolled back. Both problems reproduced on the earlier build.

`2326af9` samples at `firstLight` relative to `TLI` and projects three points on the stage at heights 77.2, 78.9 and 79.8 m, 30° down the visible side. The sample still covers 18 pixels on the 160 × 100 analysis canvas, with the same limits. Only the test changed. With the new reflective surface, the half-disc fraction was 0.5020 in both sizes. The hull rose from 95.86 at ignition to 163.78 near cutoff on desktop and from 90.90 to 162.07 in touch emulation. These patch values replace the earlier fixed-screen samples for future comparisons.
