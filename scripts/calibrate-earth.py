"""Offline registration of the Apollo 11 and 17 Earth scans against coastlines.

Run python3 scripts/calibrate-earth.py with NumPy, SciPy and Pillow installed.
Only --rebuild-coasts writes a file. It consumes a local Natural Earth ZIP.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import zipfile

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.optimize import least_squares, minimize

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'scripts/data/earth-coastlines.csv'
SHAPE = 'ne_50m_coastline.shp'
SHAPE_HASH = '797d675af9613f80b51ab6049fa32e589974d7a97c6497ca56772965f179ed26'
SOURCE = 'https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_coastline.zip'
F = 1 / 298.257223563
A = 6378137.0
SAMPLES = 0.14  # degrees along the digitized polyline, not great-circle distance
# Initial estimates in the unscaled crop. Columns are geocentric latitude,
# longitude, clockwise roll from film up, cx, cy, radius and Earth radius / range.
SEEDS = {
    '11': [6.7, 43.6, -21.5, 657, 647, 631, A / 188878000],
    '17': [-27.5, 37.5, -.6, 1536, 1537, 1517, .158],
}


def project(lon, lat, camera):
    """Geodetic degrees -> perspective film coordinates and sight-axis depth."""
    lat0, lon0, roll, cx, cy, radius, k = camera
    a, h = np.radians([lat0, roll])
    lng = np.radians(lon - lon0)
    phi = np.radians(lat)
    # WGS 84 surface position in the local east, north, observer triad.
    n = 1 / np.sqrt(1 - (2*F - F**2) * np.sin(phi)**2)
    xy, polar = n * np.cos(phi), n * (1-F)**2 * np.sin(phi)
    east = xy * np.sin(lng)
    north = polar*np.cos(a) - xy*np.cos(lng)*np.sin(a)
    z = polar*np.sin(a) + xy*np.cos(lng)*np.cos(a)
    scale = radius * np.sqrt(1-k*k) / (1-k*z)
    x = cx + scale*(east*np.cos(h) + north*np.sin(h))
    y = cy + scale*(east*np.sin(h) - north*np.cos(h))
    return x, y, z


def coast_points(raw):
    """Read the pinned ESRI polyline shape without a GIS dependency."""
    pos = 100  # main header
    while pos < len(raw):
        _, words = struct.unpack_from('>ii', raw, pos)
        pos += 8
        record = memoryview(raw)[pos:pos + 2*words]
        pos += 2*words
        count, total = struct.unpack_from('<ii', record, 36)
        parts = np.frombuffer(record, '<i4', count=count, offset=44)
        coordinates = np.frombuffer(record, '<f8', offset=44+4*count).reshape(-1, 2)
        for begin, end in zip(parts, np.r_[parts[1:], total]):
            line = coordinates[begin:end]
            if len(line) < 20:
                continue
            length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
            along = np.arange(0, length[-1], SAMPLES)
            if len(along) > 2:
                yield np.stack([np.interp(along, length, v) for v in line.T], axis=1)


def rebuild(archive):
    with zipfile.ZipFile(archive) as z:
        raw = z.read(SHAPE)
    if hashlib.sha256(raw).hexdigest() != SHAPE_HASH:
        raise ValueError('Expected the Natural Earth 4.1.0 shape from ' + SOURCE)
    points = np.vstack(list(coast_points(raw)))
    # Keep these windows fixed, so the optimizer cannot improve the score
    # by changing which observations are included.
    x, y, z = project(*points.T, SEEDS['11'])
    first = (z > .30) & (x < 940) & (y < 1120) & (y > 175)
    x, y, z = project(*points.T, SEEDS['17'])
    second = (z > .34) & (x > 386) & (x < 2576) & (y > 68) & (y < 1552)
    with DATA.open('w', newline='\n') as out:
        print('# Natural Earth 1:50m coastline, public domain. Sampled by calibrate-earth.py', file=out)
        print('# ' + SOURCE, file=out)
        print('# longitude,latitude,mask (1=AS11 2=AS17 3=both)', file=out)
        for (lon, lat), mask in zip(points, first.astype(int)+2*second):
            if mask:
                print(f'{lon:.5f},{lat:.5f},{mask}', file=out)


def limb11(green):
    """Robust apparent limb of the July scan, including atmosphere."""
    theta = np.radians(np.arange(.5, 359))[:, None]
    radius = np.arange(600, 655, .5)
    x, y = 649 + radius*np.cos(theta), 647 + radius*np.sin(theta)
    signal = map_coordinates(green, [y, x], order=1)
    drop = -np.diff(gaussian_filter(signal, [0, 2]), axis=1)
    rows = np.where(drop.max(axis=1) > 3)[0]
    cols = drop.argmax(axis=1)[rows]
    x, y = x[rows, cols], y[rows, cols]
    rot = np.radians(-22.1)

    def errors(p):
        dx, dy = x-p[0], y-p[1]
        a = dx*np.cos(rot)+dy*np.sin(rot)
        b = dy*np.cos(rot)-dx*np.sin(rot)
        return np.hypot(a, b/(1-F))-p[2]

    fit = least_squares(errors, [649, 647, 632], loss='soft_l1').x
    print('Atmospheric limb from', len(x), 'azimuths', fit.round(3))
    return fit[:2]


def read_model():
    # Read actual runtime metadata. No duplicated baseline coordinates.
    expression = "import {earthPhotos} from './src/data/earthPhotos.ts'; console.log(JSON.stringify(earthPhotos))"
    return json.loads(subprocess.check_output([
        'node', '--import', 'tsx', '--input-type=module', '-e', expression], cwd=ROOT))


def edge_field(chroma, width, pixels):
    sy, sx = np.gradient(gaussian_filter(chroma, width))
    strength = np.hypot(sx, sy)
    # AS17's score originally used the full 4579² scan. Account for its
    # black margins in the percentile without filtering them each time.
    cap = np.quantile(strength, 1 - .01*pixels/strength.size)
    return np.minimum(strength, cap)


def calibrate(key, photo, points, free_range):
    is11 = key == '11'
    left, top, size = photo['crop']
    with Image.open(ROOT / 'public/assets' / photo['src']) as scan:
        pixels = size**2 if is11 else scan.width*scan.height
        rgb = np.asarray(scan.crop((left, top, left+size, top+size)), dtype=np.float32)
    red, green, blue = rgb.transpose(2, 0, 1)
    image = (red-blue)/(red+blue+30)
    target = np.array([photo[k] for k in ('lat','lon','roll','x','y','r')] + [A/photo['distance']])
    p = np.array(SEEDS[key])
    bounds = [(-10,10), (-15,15), (-20,20), (-5,5), (-5,5), (-5,5), (-6,6)]
    if is11:
        p[3:5] = limb11(green)
        bounds[3:5] = [(0,0), (0,0)]
    if not free_range:
        p[6] = target[6]
        bounds[6] = (0,0)
    scale = np.array(([.1,.1,.15] if is11 else [.21]*3) + [1.,1.,1.,.005])
    prior = .02 if is11 else .43
    print(photo['id'], len(points), 'samples,', 'fitted' if free_range else 'adopted', 'range')
    for width in ([7,3,1.6,.82,.5] if is11 else [14,6,3,1.6,.82]):
        field = edge_field(image, width, pixels)

        def edge_score(camera):
            x, y, _ = project(*points.T, camera)
            strength = map_coordinates(field, [y, x], order=1)
            return np.mean(strength, dtype=np.float64)*10000

        def cost(q):
            cam = p + q*scale
            return prior*np.sum((cam[3:6]-SEEDS[key][3:6])**2)-edge_score(cam)

        solution = minimize(cost, np.zeros(7), method='L-BFGS-B', bounds=bounds,
                            options={'maxiter':70, 'eps':.001})
        p += solution.x*scale
        print(f'  blur {width:4.2f} px', p.round(5), 'score', round(edge_score(p), 2))
    # Differences between projections are a consistency test, not uncertainty
    # in the positions of individual coasts in the scanned photograph.
    x, y, _ = project(*points.T, target)
    fx, fy, _ = project(*points.T, p)
    offset = np.hypot(fx-x, fy-y)
    score = edge_score(target)
    shifted = [edge_score(target + np.array([0,a,0,0,0,0,0])) for a in (-2,2)]
    print('  range km', round(A/p[6]/1000), 'refit vs game px p50/p95',
          np.percentile(offset, [50,95]).round(3))
    print('  game and shifted longitude scores', np.round([score, *shifted], 2))
    if not (np.percentile(offset, 95) < 5 and score > 1.5*max(shifted)):
        raise ValueError('Recheck camera projection and coastline registration')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rebuild-coasts', type=Path, metavar='ZIP', help='regenerate CSV from ' + SOURCE)
    args = parser.parse_args()
    if args.rebuild_coasts:
        rebuild(args.rebuild_coasts)
    samples = np.loadtxt(DATA, delimiter=',')
    photos = read_model()
    for key, flag in [('11', 1), ('17', 2)]:
        selected = samples[(samples[:,2].astype(int) & flag) != 0,:2]
        calibrate(key, photos[key], selected, False)
        if key == '17':
            calibrate(key, photos[key], selected, True)


if __name__ == '__main__':
    main()
