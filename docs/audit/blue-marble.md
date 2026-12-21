# Earth portraits and the last view of the Moon

At five hours into Apollo 11 the spacecraft looked back towards the Caribbean. The familiar view across Africa to Antarctica belongs to Apollo 17. **Apollo 11's own photograph of Africa fits about 23 hours and 3 minutes after launch.** Keeping those views separate preserves the ground track, seasons and lighting on both journeys.

The [mission clock](../../src/flight/journey.ts) uses ground elapsed time (GET) from [Apollo 11 liftoff](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) at 13:32 UTC on 16 July 1969. A full crossing includes a 5.85 second wide view between camera moves. The clock accelerates between observations. The planet continues to rotate during those intervals.

## What the photographs constrain

| NASA / Johnson Space Center | AS11-36-5355 | AS17-148-22727 |
|---|---:|---:|
| NASA catalogue and source file | [Apollo 11](https://images.nasa.gov/details/as11-36-5355) · [JPEG](https://images-assets.nasa.gov/image/as11-36-5355/as11-36-5355~orig.jpg) | [Apollo 17](https://images.nasa.gov/details/as17-148-22727) · [JPEG](https://images-assets.nasa.gov/image/as17-148-22727/as17-148-22727~orig.jpg) |
| Estimated exposure UTC | 17 July 1969, 12:35 | 7 December 1972, 10:39 |
| Observer latitude, longitude | 6.7146° N, 43.3285° E | 27.724° S, 37.500° E |
| North, clockwise from scan up | −22.15° | −0.688° |
| Adopted distance from Earth's centre | 188,426 km | 35,778 km |
| Angular diameter, equatorial sphere | 3.880° | 20.538° |
| Sun–Earth–observer angle | 50.874° | 18.354° |
| Approximate illuminated image area | 82.60% | 99.65% |

**Apollo 11.** The [JSC record](https://eol.jsc.nasa.gov/searchphotos/photo.pl?mission=AS11&roll=36&frame=5355) leaves the exposure date and time blank. [NASA's metadata](https://images-assets.nasa.gov/image/as11-36-5355/metadata.json) gives 17 July and 98,000 nautical miles in the description but 16 July at midnight in the creation field. The [Flight Journal](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0231840) places frames 5352–5355 on the second day, estimates 182,500 km for 5355 and infers an interval of about 13 minutes from 5354. The nearby radio timestamps locate a stretch of the flight. None records a shutter release.

Matching the coastline longitude to the [outgoing trajectory](../../src/flight/transferFrame.ts) selects GET 023:02:50. At this clock setting the model puts the observer at 6.712° N, 43.327° E, 188,425.9 km from the centre and 182,048 km above the ellipsoid. It passes the fitted longitude about 0.44 s earlier. That small residual describes the fitting procedure. It gives no second-level historical precision. Longitude changes by −0.245°/min, so even a 0.25° systematic offset would move the inferred time about one minute. The adopted range uses this same passage. A separate [Apollo Control report at 023:22](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0232200) gives 183,918 km against 183,902 km in the simulation.

**Apollo 17.** [Sergi Gonzalez, *The Weather of the Blue Marble*](https://repositorio.aemet.es/bitstream/20.500.11765/12609/1/Weather_Blue%20Marble.pdf#page=4) dates the photograph and identifies the 80 mm lens. [Liftoff at 05:33 UTC](https://nssdc.gsfc.nasa.gov/planetary/lunar/apollo17info.html) puts it near GET 005:06 on this mission. Evans reports a magazine count at [005:08:38](https://www.apollojournals.org/afj/ap17fj/03_day01_tde.html#0050838). The journal identifies 22727 as the usual selection from four related frames. Individual shutter attribution is uncertain. The journal's 29 mm image diameter and approximately 29,400 km distance are mutually consistent when interpreted as height. Adding the equatorial radius gives the adopted centre distance. A rectilinear lens gives $2(80\,\mathrm{mm})\tan(10.269^\circ)=28.99\,\mathrm{mm}$. This checks the distance convention using the same observation.

### Why Apollo 17 looks full

For a sphere of radius $R$ and observer distance $D$, the limb has angular radius $\beta=\arcsin(R/D)$. The visible cap extends $90^\circ-\beta$ along the surface. In the direction away from the Sun, the terminator is $90^\circ-\alpha$ from the disk centre for phase angle $\alpha$. The visible strip of night spans about 49° on Apollo 11 and 8° on Apollo 17. Foreshortening confines the latter to a very narrow rim.

The [numerical check](../../scripts/audit-blue-marble.mjs) integrates 10,000 equal-area rings on a flat image plane. For fractional image radius $u$, the ray lies at $\theta=\arctan(u\tan\beta)$ from the centre. The surface angle is $\gamma=\arcsin(\sin\theta/\sin\beta)-\theta$. The sunlit share of that ring is

$$\frac{1}{\pi}\arccos\left(\operatorname{clamp}(-\cot\alpha\cot\gamma,-1,1)\right).$$

These are geometric fractions for a point Sun, without twilight, refraction, surface relief or film response. Independent [USNO solar coordinates](https://aa.usno.navy.mil/faq/sun_approx) and [sidereal time](https://aa.usno.navy.mil/faq/GAST) with UT1 ≈ UTC agree with the reference Sun directions within 0.004° and 0.138° respectively. Apollo 11 uses the game's ephemeris. Apollo 17 uses an approximate subsolar point of 22.6° S, 18° E. The [black sky](https://science.nasa.gov/blogs/earth-matters/2011/09/28/where-are-the-stars/) reflects exposure for sunlit Earth.

## Reproducing the Earth calibration

Run these from the project root with the game's Node dependencies installed. The second check also needs Python with NumPy, SciPy and Pillow. Tested versions were 1.26.4, 1.15.2 and 11.1.0 respectively. Both checks work offline and leave the images, model parameters and saved flights untouched.

```sh
node --import tsx scripts/audit-blue-marble.mjs
python3 -B scripts/calibrate-earth.py
```

The [camera data](../../src/data/earthPhotos.ts) refer to the original scan orientation. Coordinates start at the upper left, before any texture resampling. The Node check verifies the local JPEG hashes.

| Frame | Source pixels | Crop left, top, side | Centre in crop, px | Equatorial radius, px |
|---|---:|---:|---:|---:|
| AS11-36-5355 | 4,250² | 1,509 · 1,480 · 1,296 | 656.72 · 646.81 | 631.70 |
| AS17-148-22727 | 4,579² | 764 · 778 · 3,072 | 1,533.28 · 1,537.15 | 1,515.97 |

[WGS 84](https://earth-info.nga.mil/?dir=wgs84&action=wgs84) provides $a=6{,}378{,}137$ m and flattening $1/298.257223563$. The observer latitude is geocentric. The mapped coastline coordinates are geodetic. Rotate each surface position into camera axes with $x$ right, $y$ up and $z$ towards the observer, in units of $a$. With $k=a/D$, fitted radius $r$ in pixels and centre $(c_x,c_y)$, the [projection](../../src/gpu/marble.wgsl) is

$$L=\frac{r\sqrt{1-k^2}}{1-kz}, \qquad (u,v)=(c_x+Lx,\ c_y-Ly).$$

The [Python fit](../../scripts/calibrate-earth.py) projects a [fixed sample](../../scripts/data/earth-coastlines.csv) from [Natural Earth 1:50m coastlines](https://www.naturalearthdata.com/downloads/50m-physical-vectors/), [public domain](https://www.naturalearthdata.com/about/terms-of-use/). It samples polylines with at least 20 vertices at intervals of 0.14° in longitude–latitude coordinates. Fixed windows retain 7,932 Apollo 11 and 3,611 Apollo 17 samples, some shared. To regenerate the CSV, supply a local copy of the [source ZIP](https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_coastline.zip) to `python3 -B scripts/calibrate-earth.py --rebuild-coasts path/to/ne_50m_coastline.zip`. The script pins the shape file by SHA-256.

For Apollo 11, 208 usable radial gradients in green locate the bright atmospheric limb at a radius of 634.43 px. This fixes the centre while the surface radius varies. For both scans, the objective favours mapped shores falling on strong gradients of $(R-B)/(R+B+30)$ in 8-bit RGB. A five-scale bounded optimisation clips extreme gradients and penalises large centre and radius changes. The final score is the mean sampled edge strength multiplied by 10,000. Scores compare orientations within each scan.

| Fit | Refitted latitude, longitude, roll in degrees | Median / 95th percentile difference from game, px |
|---|---|---:|
| Apollo 11, adopted distance | +6.715 · +43.329 · −22.147 | 0.021 / 0.030 |
| Apollo 17, adopted distance | −27.738 · +37.487 · −0.720 | 0.831 / 0.978 |
| Apollo 17, range free, 35,502 km | −27.725 · +37.499 · −0.689 | 0.782 / 1.112 |

The game uses the last fit's approximate orientation with the journal-based distance. The 276 km difference illustrates sensitivity to calibration. Moving the adopted longitude by ±2° drops the score from 180.94 to at most 106.82 on Apollo 11 and from 286.89 to at most 176.01 on Apollo 17. The script requires a 1.5× advantage over these controls and a 95th percentile projection difference below 5 px. These differences measure **repeatability of two projections**, with shared assumptions. Modern coasts, cloud edges, scan distortion, approximate starting values and unknown lens offsets limit absolute accuracy.

The Node check casts an independent quadratic ray against the ellipsoid and projects the hit through the [camera's packed film transform](../../src/world/marble.ts). In 16:9 and 9:19.5, the largest round-trip discrepancy was 0.00012 source pixels before texture filtering. This measures the camera calculation only. The gallery places bright clouds about 7 km above the surface. As the view turns away from a photograph, the Apollo 11 viewer uses the [flight map](#making-the-earth-map) underneath. The Apollo 17 viewer uses a [modern globe](orbits.md#2-clouds-relief-and-daylight). Weather outside the original frame is illustrative.

## The two departure views

The [transfer sky](../../src/world/celestial.ts) draws the receding body from the simulated trajectory. From the first window view to lunar arrival it uses [one Earth map assembled from six Apollo 11 photographs](#one-receding-earth-on-21-december). The Moon uses [LRO geography and relief](https://svs.gsfc.nasa.gov/4720/). The historical frames below test angular size, orientation and timing. The cabin's framing, exposure, lens movement and choice of window are reconstructions.

The Node audit seeks 24 instants through the same [flight archive](../../src/flight/seek.ts) used by the clock. It checks the camera's Earth basis or lunar quaternion against the body-fixed direction of the spacecraft. The tolerance is 0.0001° for this coordinate transformation. The sky's phase can differ from the Sun–body–observer angle by up to 0.08° in this test because the sky uses the Sun seen from the vehicle. These numerical tolerances concern internal agreement. The photographs constrain the flight much more loosely.

Tables use geocentric or selenocentric latitude and east-positive longitude. Earth altitude is geodetic. The spherical size estimate uses $2\arcsin(R/D)$ with the flight radii of 6,371 km and 1,737.4 km. The transfer shader uses the range to the selected observer and resolves the reference ellipsoid at distance. The small difference from the photographic Earth's 3.880° comes chiefly from using the equatorial radius. Screen size also depends on the lens.

### First departure from Earth

The first view spans GET 005:06 to 010:43 on 16 July. Its opening follows the [end of the S-IVB oxygen discharge](https://apollojournals.org/afj/ap11fj/03tde.html#0050506). At [006:16](https://apollojournals.org/afj/ap11fj/04nav-housekeep.html#0061600) Apollo Control reports 51,741 km. The flight computes 51,551 km.

| GET | Flight height km | Centre lat, lon | Diameter | Phase | Check |
|---|---:|---:|---:|---:|---|
| 005:06:00 | 36,845 | +19.49°, −71.08° | 16.95° | 25.27° | Caribbean |
| 009:42:19 | 86,940 | +12.07°, −125.40° | 7.83° | 40.84° | [AS11-36-5330 to 5333](https://apollojournals.org/afj/ap11fj/04nav-housekeep.html#0094219), about 87,000 km |
| 010:00:12 | 89,647 | +11.83°, −129.44° | 7.61° | 41.32° | AS11-36-5337, inferred from coastline longitude |
| 010:32:24 | 94,415 | +11.43°, −136.78° | 7.25° | 42.11° | [Earth television transmission](https://apollojournals.org/afj/ap11fj/04nav-housekeep.html#0103224) |
| 010:41:10 | 95,691 | +11.32°, −138.79° | 7.16° | 42.31° | [Armstrong describes the centre of the disk](https://apollojournals.org/afj/ap11fj/04nav-housekeep.html#0104110) |
| 010:43:00 | 95,956 | +11.30°, −139.21° | 7.14° | 42.35° | End of cabin view |
| 023:02:50 | 182,048 | +6.71°, +43.33° | 3.88° | 50.87° | Later Africa portrait |

[AS11-36-5333](https://apollojournals.org/afj/ap11fj/photos/36-n/hr/as11-36-5333.jpg) is an 80 mm view with the Pacific dominant and the American coast still visible. The journal places the four frames near the quoted radio time by measuring their scale. Armstrong's later description independently places the centre in the eastern Pacific. A latitude or longitude sign error could pass the altitude checks while moving an entire continent into view.

### The Pacific exposure in the cabin

[AS11-36-5337](https://images-assets.nasa.gov/image/as11-36-5337/as11-36-5337~orig.jpg) captures the whole disk through a 250 mm lens. The [Flight Journal](https://apollojournals.org/afj/ap11fj/04nav-housekeep.html#0095319) places the change of lens near 009:53 and estimates about 91,000 km for frames 5337–5340. The [NASA caption](https://images-assets.nasa.gov/image/as11-36-5337/metadata.json) gives 10,000 nautical miles. This second figure fails a scale check. At an altitude of 18,520 km the image on a rectilinear 250 mm lens would measure roughly 132.5 mm across, exceeding even the full width of 70 mm film. The journal estimate gives 32.82 mm, close to the 33.28 mm implied by the trajectory fit.

The [separate cabin calibration](../../src/data/departurePhoto.ts) retains the original 4,240² NASA/JSC scan. It uses a 2,560 px square starting at (1,341, 1,206), with fitted centre (1,279.99, 1,280.11) in the crop and radius 1,244.88 px. North tilts 15.274° left. The optical axis fits 11.636° N, 129.440° W. The [full-disk gallery](../../src/data/earthPhotos.ts) keeps its two African views.

Run `python3 -B scripts/calibrate-earth.py --departure-only` for this frame. A robust fit to 390 illuminated limb gradients places the atmosphere near radius 1,248.13 px. The surface fit starts 2.5 px inward, allowing the centre and radius to move independently under a quadratic penalty. A sweep of longitude and roll then a local fit at 7, 3 and 1 px blur match [693 directed coastline segments](../../scripts/data/departure-coastlines.csv) from the same Natural Earth source. For tangent $(dx,dy)$ in downward-positive image coordinates, $(dy,-dx)$ points landward in this sample. The score integrates the **signed** colour gradient along this normal, scaled by 10,000 and divided by total projected length. This favours transitions from blue water towards warmer land. The SW United States and Mexico provide useful edges despite the clouds.

* The adopted score is 140.96. Shifting longitude −2° and +2° gives −4.43 and −6.22.
* The repeat fit differs at the 95th percentile by 0.017 px. Starting from that solution and omitting Baja or the northern stretch moves the omitted samples by 0.18 or 0.54 px respectively at the same percentile. These are local sensitivity checks. Neither accounts for all scan and lens distortion.
* Longitude matching selects roughly 23:32 UTC on 16 July, GET 010:00:12 in the model. Height is 89,647 km, 1.49% below the journal estimate. The observer is at 11.829° N, 129.439° W. The residual 0.193° is about four pixels at disk centre. The film uses the registered axis while the flight retains its integrated position.
* Distance from Earth’s centre is 96,025 km. The equatorial diameter is 7.617°, phase is 41.381° on the film axis and 41.319° on the flight axis. The film has approximately 89.56% geometric daylight. The Sun is over 21.272° N, 171.545° W. The independent solar check differs by 0.003°.

The photograph supplies a single weather instant, useful late in the first departure. At GET 005:06 the camera is still 56.5° away from this view and the subsolar point differs by 67.8°. At GET 009:42 those separations are about 4.0° and 4.2°. They reach 9.6° and 10.0° at GET 010:43. Any projection outside the registered instant has uncertain cloud motion and lighting near the terminator. The [Node check](../../scripts/audit-blue-marble.mjs) verifies the original hash, crop bounds, angular size, solar axis in film coordinates and separation from the actual flight. It admits a 2.5% difference from the journal’s approximate height for this group.

### Farewell to the Moon

The return window spans GET 136:17 to 137:34 on 22 July, about 05:49–07:06 UTC. The Moon shrinks from about 33° to 15° across. [Magazine 44](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1362214) and [magazine 38](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1370105) record intermediate views. Flight Journal heights and GETs for these stills are approximate and related through image scale.

| GET | Film or event | Journal height km | Flight height km | Centre lat, lon | Diameter | Phase |
|---|---|---:|---:|---:|---:|---:|
| 136:15:40 | 44-6664 | 4,240 | 4,234 | +5.62°, +64.25° | 33.83° | 21.86° |
| 136:17:00 | Window opens | — | 4,361 | +5.61°, +63.63° | 33.10° | 22.46° |
| 136:22:30 | [44-6665](https://apollojournals.org/afj/ap11fj/photos/44-v/hr/as11-44-6665.jpg) | 4,840 | 4,884 | +5.59°, +61.32° | 30.42° | 24.68° |
| 136:36:30 | 38-5662 | 6,200 | 6,199 | +5.52°, +56.76° | 25.29° | 29.04° |
| 136:45:00 | 38-5668 | 6,950 | 6,986 | +5.47°, +54.65° | 22.98° | 31.05° |
| 137:01:00 | [38-5676](https://apollojournals.org/afj/ap11fj/photos/38-o/hr/as11-38-5676.jpg) | 8,550 | 8,447 | +5.40°, +51.51° | 19.64° | 34.01° |
| 137:04:00 | 38-5679 | 8,800 | 8,719 | +5.38°, +51.01° | 19.13° | 34.48° |
| 137:34:00 | Window ends | — | 11,391 | +5.27°, +47.11° | 15.21° | 38.08° |
| 137:45:45 | Roll clearance | — | 12,421 | +5.23°, +45.96° | 14.10° | 39.13° |
| 139:05:00 | [38-5680 to 5683](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1381100) | 19,400 | 19,190 | +5.05°, +40.79° | 9.52° | 43.58° |

[Houston cleared thermal control at 136:52:26](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1365226). [Collins confirmed the attitude manoeuvre](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1365526) towards a return pitch of 270°. After a [yaw damping request at 137:45:26](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1374526), Duke gave the go for roll at 137:45:45. The view ends 11 min 45 s before this later clearance, an editorial choice to let space open around the limb. The exact start of rotation remains uncertain.

### Independent lunar feature check

The dark patch of [Mare Crisium](https://planetarynames.wr.usgs.gov/Feature/3671) at 16.18° N, 59.10° E gives a quick check. Let $z$ be the dot product of the unit directions from the lunar centre to the observer and to Crisium. Its offset in disk radii is $\sqrt{(1-z^2)(1-k^2)}/(1-kz)$ with $k=R/D$. At 137:01 this predicts 0.268. A rough measurement on 38-5676 places the illuminated limb centre near (2,141, 2,401) px, radius 962 px, and the dark region near (1,905, 2,518) px, an offset of 0.274. A mare has irregular boundaries and the named centre is an approximation.

The [second check](../../scripts/measure-lunar-frames.py) uses the wider pattern of maria. Supply the **unscaled NASA/JSC images** linked in the 44-6665 and 38-5676 table rows. They are optional research inputs, outside the download for players. For example, to reproduce the check in a local temporary directory, run the following once while online. The final command can then run offline.

```sh
mkdir -p .source/marble-check
curl --fail --location https://apollojournals.org/afj/ap11fj/photos/44-v/hr/as11-44-6665.jpg --output .source/marble-check/as11-44-6665.jpg
curl --fail --location https://apollojournals.org/afj/ap11fj/photos/38-o/hr/as11-38-5676.jpg --output .source/marble-check/as11-38-5676.jpg
python3 -B scripts/measure-lunar-frames.py .source/marble-check
```

The script verifies both hashes. It uses the rounded flight positions above, recorded to three decimals in the script. It assumes a centred principal point and fits effective focal length and pointing to 384 rays along the bright rim of each 80 mm frame. The simulated range fixes angular radius throughout. It then compares contrast in the inner 80% of the disk radius against the game's lunar albedo map, searches a full turn of image roll and finally allows a local change in centre direction.

| Frame | Best north bearing in scan at flight position | Contrast score | Score with bearing ±10° | Refitted latitude, longitude | Angular offset from flight |
|---|---:|---:|---:|---:|---:|
| AS11-44-6665 | −116.2° | 0.963 | 0.408 / 0.400 | +5.514°, +61.355° | 0.083° |
| AS11-38-5676 | −156.4° | 0.914 | 0.397 / 0.409 | +5.369°, +50.807° | 0.699° |

The score is the mean product of contrast values after band filtering, clipping and normalisation to unit RMS. It tests feature alignment and handedness. It cannot independently measure range or precise exposure time. The 0.699° discrepancy in the later frame is worth retaining. Unmeasured lens and scan offsets, lighting, approximate dates and trajectory error all contribute. These angles describe the two archived images. Changing cameras or rotating a hand-held camera changes them even if the spacecraft holds attitude. The flight keeps its integrated position and uses its own camera direction.

## One receding Earth on 21 December

[Fly the outward coast](http://127.0.0.1:4197/?chapter=outward) on Auto. Watch the window edges fall away. At the first clear exterior view Earth spans about 14% of the shorter dimension of the screen. It shrinks to 7.6% over Africa, then down to about 4% as the chart comes into view. The [side window](../../src/world/cockpit.ts) and the [exterior camera](../../src/world/navigation.ts) share a final 48.20° field of view on that shorter dimension. The exterior camera can still roll to match AS11-36-5355. Previously it also narrowed its lens to enlarge Earth to 30.4%. **B** or **Apollo 11 photograph** now gives the close-up on demand. **Esc** returns to the same flight.

[![Window, exterior, Africa and transfer chart at the same screen scale](translunar-coast.jpg)](translunar-coast.jpg)

### Making the Earth map

One [4096 × 2048 texture](../../public/assets/world/apollo11-earth.webp) is ready before departure. Six exposures supply a geographically fixed view. The globe rotates according to the mission clock. No photograph switches on or off at a particular hour. The renderer samples this map from the window through the chart and the Moon's final terrain transition. It reduces the map to 2048 × 1024 on the single-sample path. The same map supplies the reflection on Columbia’s thermal tape. Close to the Moon, the tape reflects the Moon.

The gallery has its own lens. The [3D viewer](../../src/gpu/marble.wgsl) shows the individual Apollo 11 exposure in its original orientation. Drag it around to the far side and the flight map supplies the missing regions. **NASA scan** shows the original file. The Apollo 17 comparison requires an explicit selection and retains its own photograph with a modern map beyond the frame.

The [offline builder](../../scripts/coast-earth.mjs) uses the two calibrations above plus [four more measurements](../../scripts/data/coast-photos.json). It projects each geodetic point on WGS 84 back into the original film. It corrects the colour balance, estimates the light before atmospheric scattering and discounts grazing views and night. It combines overlapping observations by location **once**, before the game starts. The [shared shader](../../src/gpu/film.wgsl) restores sunlight and atmospheric extinction using the current Sun and eye. Bright clouds receive an approximate 7 km height. The [Learn picker](../../src/gpu/identifySky.wgsl) samples the same locations.

The photographic edge depends on scan resolution. At the same viewing angle the larger negatives provide more detail close to the limb. The builder discounts the outer rim and allows full coverage roughly 32 source pixels in, with a lower limit on the viewing cosine for haze. Where two frames overlap it still favours the better lit, more direct view. The [post-walk window frame AS11-37-5506](https://www.apollojournals.org/afj/ap11fj/photos/37-r/hr/as11-37-5506.jpg) was left out. In that scan Earth is only about 126 pixels across and the Australian coast did not give a reliable alignment.

| NASA / JSC exposure | GET used to estimate sunlight | Main contribution | Estimated share of the whole sphere |
| --- | ---: | --- | ---: |
| [AS11-36-5337](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html) | 010:00:12 | Eastern Pacific and the Americas | 18.2% |
| [AS11-36-5355](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html) | 023:02:50 | Africa, Europe and Arabia | 23.1% |
| [AS11-36-5361](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html) | 028:06:35 | Atlantic and eastern South America | 10.2% |
| [AS11-36-5362](https://www.apollojournals.org/afj/ap11fj/06day2-tv.html) | 029:32:42 | Atlantic and the Americas | 9.6% |
| [AS11-36-5375](https://www.apollojournals.org/afj/ap11fj/07day2-laser.html) | 036:49:14 | Central Pacific | 6.2% |
| [AS11-44-6552](https://www.apollojournals.org/afj/ap11fj/15day4-eagle-checkout.html) | 086:28:15 | Western Pacific and Australia at Earthrise | 14.1% |

Times are registration estimates, including a shared Earthrise sequence time. Cloud motion between exposures, camera positions and white balance remain uncertain. The six photographs cover different days. We keep the resulting cloud patterns fixed to the rotating Earth. Incomplete coverage, especially over Asia, uses the existing July surface and cloud maps in the same texture. The photographs contribute about 81.4% by surface area. Projected onto the illuminated disc they supply an estimated 98% around GET 005:06, 98% at ten hours, 68% at nineteen hours and 88% at the Africa view. These are integration weights on a coarse orthographic grid. They do not measure photographic accuracy.

### Reproducing the flight checks

From the repository root, run `node --import tsx scripts/coast-earth.mjs --check` with ImageMagick and cwebp. It verifies the source hashes, prints the coverage estimates and compares the rebuilt map with the game file in memory. Omit `--check` to write the file. The [source list](../../scripts/inputs/README.md#apollo-11-earth-photographs) includes instructions for reproducing the crop of AS11-44-6552. Repeated builds with ImageMagick 7.1.1-47 and cwebp 1.6.0 produced the same WebP, SHA-256 `745ae52c44d8dda8ad5ae39cf095e1c0d1b8d404b093c713b7a27418c7a09943`.

Run `python3 -B scripts/calibrate-earth.py --check-coast path/to/ne_50m_coastline.zip` using the Natural Earth archive described above. For each additional scan the check locates the outer edge of the atmosphere in green light, fits an ellipse and measures the signed change from land to ocean across sampled coastlines. Scores are comparable **within a row**. A higher score at the stored longitude than at either offset checks the sense of the projection. Frame 5375 has little clear land, so we rely on the predicted latitude and use a four-pixel smoothing scale there. The other three use one pixel.

| Frame | Limb rays within 2 px | Fitted centre and radius in crop pixels | Score at −3° | Stored longitude | +3° |
| --- | ---: | --- | ---: | ---: | ---: |
| 5361 | 333 / 365 | 340.73, 339.61, 316.42 | 11.02 | 96.19 | 0.63 |
| 5362 | 340 / 370 | 324.61, 324.12, 305.86 | 4.27 | 92.71 | 2.06 |
| 5375 | 331 / 353 | 295.63, 295.42, 265.76 | −2.16 | 4.50 | 0.63 |
| 6552 | 325 / 332 | 862.27, 862.81, 817.93 | −0.10 | 24.18 | −1.69 |

The [offline departure check](../../scripts/check-departures.mjs) and [full flight](../../scripts/check-flight.mjs) share a [camera measurement](../../scripts/coast-trace.mjs). It starts at GET 005:06 and follows Earth through the turn back towards Columbia until the last visible edge has left the screen. It measures both the angular diameter relative to the lens and the diameter projected between the two outer tangent rays. The second one catches distortion near the edge of a wide display. The table uses this second measurement as a percentage of the shorter screen dimension.

On build `4cecb50999e1364` Earth receded continuously on the same map in all 1,037 frames of the three outward flights. The window column is the first measured frame, which depends on when the browser paints it. The last column gives the projected diameter just before the last part of Earth left the screen.

| Screen | Flight frames | Window | Glass clears | Africa | End of chart | Last visible |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1512 × 900 | 334 | 27.5% | 14.0% | 7.6% | 4.10% | 4.07% |
| 390 × 844 touch emulation | 318 | 26.8% | 14.0% | 7.6% | 4.53% | 4.50% |
| 2304 × 648 ultrawide | 385 | 27.3% | 14.0% | 7.6% | 5.44% | 5.40% |

On desktop the projected diameter was 126.0 px in the last cabin frame and 125.3 px in the first exterior frame. Across the same transition it fell from 54.5 to 54.0 px in touch emulation and from 90.5 to 90.3 px on ultrawide. The field of view across the shorter screen dimension held at 48.20° in all three cases.

On a 32:9 display the old transition could enlarge Earth from 7.6% to about 9.4% by the end of the chart, measured by the diameter of a circle with the same projected area. The chart now keeps its observer at a constant range from Earth while the Moon moves closer. A wider display leaves extra space at the sides. When the flight camera turns towards Columbia it first tracks across the chart. The observer moves slightly farther away to compensate for perspective near the edge. The camera starts closing on Columbia only once Earth is out of frame. [Camera tests](../../tests/journey.test.ts) check the projection at 60 Hz, including a 32:9 screen and a narrow 1:4 window, and check the Moon stays in sight during the approach.

The local recording `artifacts/checks/translunar-coast.mp4` shows the same build at 1920 × 1080. It contains 804 consecutive frames of the offline game with sound muted. The capture advanced the animation clock at 30 Hz and waited for each WebGPU frame to finish. See [the continuous flight](performance.md#flights-with-the-guidance-computer) for real frame times.

Earth stayed on the same map and its projected diameter decreased in all 693 frames where it was visible. To check the picture independently, we identified connected pixels with at least one colour channel at 56 or above on a 0 to 255 scale. We measured the longest span through this group along 72 axes in the 689 source frames with the centre at least 70 px inside the screen. The disc measured about 296 px through the window, 151 px on leaving the cabin, 82 px over Africa and 47 px on the chart. The largest difference from the projection was 1.44 px. On the chart, the diameter measured from lit pixels varied by up to 1.42 px above its previous minimum as Earth rotated.

To check for a sudden change of imagery, we compared the same 9,500 pixels at the centre of Earth in successive source frames. The mean absolute RGB change was 4.79 levels just before the camera passed outside, 4.78 at the change and 4.77 just after, on a scale from 0 to 255.

Run these commands one at a time. The desktop and phone runs follow both transfer windows and arrivals. They open the photograph, zoom, load the original scan, compare it with Apollo 17, and return to the flight. The mission clock stays still while the viewer is open. The wide run stays in the outward flight.

```sh
GALLERY=1 node --import tsx scripts/check-departures.mjs http://127.0.0.1:4197/
GALLERY=1 TOUCH=1 node --import tsx scripts/check-departures.mjs http://127.0.0.1:4197/
WIDE=1 node --import tsx scripts/check-departures.mjs http://127.0.0.1:4197/
```

## Projection in flight and checks at the lunar approach

The [WebGPU check](../../scripts/check-transfer-earth.mjs) uses the archive, renderer and Learn picker. Run a local Vite development server, then `node scripts/check-transfer-earth.mjs http://127.0.0.1:5173/`. Headless Chrome loads the local resources and Playwright disables network access before the 54 measurements. The check renders both the sky alone and the reflective tape on the command module. The second column of results uses touch emulation on the same computer. Physical phone performance remains untested here.

| Same camera, alternate rendering path | Mean absolute RGB difference at 1080 × 720 | At 400 × 848 touch |
| --- | ---: | ---: |
| Pacific into rotated transfer axes | 0.0004 | 0.0003 |
| Pacific through the cabin exterior pass | 0.0000 | 0.0000 |
| Earth at lunar arrival across the terrain switch | 0.0000 | 0.0000 |
| Apollo 11 photograph against the relit globe at the fitted viewpoint, disc only | 6.7208 | 6.2436 |
| Opposite hemisphere in the Apollo 11 viewer against the flight globe, disc only | 0.0000 | 0.0000 |
| Reflection on the module through the cabin exterior pass | 0.0000 | 0.0000 |
| Same reflection with modern Earth and clouds removed | 0.0000 | 0.0000 |
| Same reflection with the Apollo 11 map removed | 22.9685 | 72.5114 |
| Lunar globe against terrain at GET 075:33:20 | 0.7457 | 0.4080 |

Differences are full-frame averages in 8-bit counts, except for the two viewer comparisons. Those exclude blank sky. The far hemisphere differed by 36.1470 counts on desktop before it shared the flight map. The last two reflection tests turn each source off separately to verify which one the renderer uses. The live globe includes neighbouring exposures and relighting. The original gallery scan still uses its own projection. The checks also verify the picked longitude on the Pacific and Africa views. Bright neutral areas serve as a proxy for clouds.

At GET 075:33:20 the Moon's radius divided by range is about 0.592. In this test the near globe shares the terrain's phase law, limb darkening and low-light response. Before the adjustment the desktop difference was 3.7626 counts and the night side appeared markedly darker. Small discrepancies remain where the projected relief mesh resolves craters, local elevations and shadows absent from the spherical disk.
