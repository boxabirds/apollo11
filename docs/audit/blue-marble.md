# Earth portraits and the last view of the Moon

At five hours into Apollo 11 the spacecraft looked back towards the Caribbean. The familiar view across Africa to Antarctica belongs to Apollo 17. **Apollo 11's own photograph of Africa fits about 23 hours and 3 minutes after launch.** Keeping those views separate preserves the ground track, seasons and lighting on both journeys.

The [mission clock](../../src/flight/journey.ts) uses ground elapsed time (GET) from [Apollo 11 liftoff](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) at 13:32 UTC on 16 July 1969. Each automatic crossing has 5.85 seconds of route map plus separate cabin views. The clock accelerates between observations. The planet continues to rotate during those intervals.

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

The Node check casts an independent quadratic ray against the ellipsoid and projects the hit through the [camera's packed film transform](../../src/world/marble.ts). In 16:9 and 9:19.5, the largest round-trip discrepancy was 0.00012 source pixels before texture filtering. This measures the camera calculation only. The shader approximates bright cloud heights at 7 km, fades oblique views and supplies missing coverage from a [modern globe](orbits.md#2-clouds-relief-and-daylight). Weather outside the original frame is illustrative.
