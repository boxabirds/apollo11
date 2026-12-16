"""Check the Moon's orientation against two original Apollo 11 stills.

Use the full-resolution Flight Journal scans named in docs/audit/blue-marble.md.
No network access or writes. Requires Pillow, NumPy and SciPy.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.optimize import least_squares, minimize, minimize_scalar

ROOT = Path(__file__).resolve().parents[1]
# Approximate search windows in full scan pixels (x, y, r), then the
# reference flight's lat, lon, altitude (degrees and km). Recompute these
# three flight quantities with node --import tsx scripts/audit-blue-marble.mjs.
FRAMES = {
    '44-6665': ('66bafc44cababac7598e68ddd060039983420dd445199b6331948b482580cca1',
                (1960, 2190, 1630), (5.587, 61.316, 4883.987)),
    '38-5676': ('6775121f8899c4edfbf2a9afca584c3f8f3b68c496e65652d5963c93c67ace04',
                (2141, 2401, 962), (5.395, 51.509, 8447.261))
}


def unit(v):
    return v / np.sqrt(np.sum(v*v, axis=0))


def contrast(v):
    centered = np.clip((v-v.mean())/v.std(), -2.6, 2.6)
    return centered / np.sqrt(np.mean(centered*centered))


def camera(image, window, k):
    """Fit rays tangent to the Moon along the well-lit part of the limb.

    The film principal point is assumed to be at the scan centre. Solve
    for effective focal length in pixels for the given half-angle. This
    constrains pointing, not an independent measurement of range.
    """
    h, w = image.shape
    cx, cy, r = window
    theta = np.radians(np.arange(145, 337, .5))[:, None]
    dist = np.arange(r*.94, r*1.06)
    x, y = cx+np.cos(theta)*dist, cy+np.sin(theta)*dist
    strip = map_coordinates(image, [y, x], order=1)
    slope = -gaussian_filter1d(strip, 2.5, axis=1, order=1)
    rows = np.where(slope.max(axis=1) > 2.5)[0]
    cols = slope[rows].argmax(axis=1)
    if len(rows) < 175:
        raise ValueError('Too few limb rays')

    def rays(x, y, focal):
        return unit(np.array([x-w/2, h/2-y, -focal*np.ones_like(x)]))

    def residual(v):
        u, v, f = v
        axis = rays(u, v, f)
        limb = rays(x[rows, cols], y[rows, cols], f)
        return f*(np.arccos(axis @ limb)-np.arcsin(k))

    u, v, focal = least_squares(residual, [cx,cy,r*np.sqrt(1-k*k)/k],
                               loss='soft_l1', f_scale=2).x
    print('  limb rays', len(rows), 'axis xy and focal length (px)',
          np.round([u, v, focal], 2))

    # Rotate rays to put the inferred lunar centre on axis. Ignore the
    # oblique limb, the surface near the terminator and dark margins.
    axis = rays(u, v, focal)
    right = unit(np.cross(axis, [0, 1, 0]))
    up = np.cross(right, axis)
    j, i = np.mgrid[-96:97,-96:97]/96
    src = map_coordinates(image, [v+j*r, u+i*r], order=1)
    mask = (i*i+j*j < .80**2) & (src > 38)
    ray = rays(u+i[mask]*r, v+j[mask]*r, focal)
    distance = (axis @ ray)/k
    near = distance - np.sqrt(distance**2+1-1/(k*k))
    a, b, z = (right @ ray)*near, (up @ ray)*near, 1/k-(axis @ ray)*near
    observed = contrast((gaussian_filter(src, 1.02)-gaussian_filter(src, 8.4))[mask])
    return a, b, z, observed


def measure(path, atlas, digest, window, flight):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Expected unmodified Flight Journal scan ' + path.name)
    lat, lon, h = flight
    print(path.name)
    with Image.open(path) as scan:
        a, b, z, observed = camera(np.asarray(scan.convert('L'), np.float32),
                                    window, 1737.4/(1737.4+h))

    def score(latitude, longitude, roll):
        phi, lam, tilt = np.radians([latitude, longitude, roll])
        east = a*np.cos(tilt)-b*np.sin(tilt)
        north = a*np.sin(tilt)+b*np.cos(tilt)
        lng = np.arctan2(east, z*np.cos(phi)-north*np.sin(phi))+lam
        arc = np.arcsin(z*np.sin(phi)+north*np.cos(phi))
        x = (.5+lng/(2*np.pi))*atlas.shape[1]-.5
        y = (.5-arc/np.pi)*atlas.shape[0]-.5
        model = map_coordinates(atlas, [y, x], order=1)
        return float(np.mean(observed*contrast(model), dtype=np.float64))

    # Sweep every roll, without assuming either the camera's upright or
    # an alignment with the command module. Then allow a local centre fit.
    def fixed(roll):
        return -score(lat, lon, roll)

    seed = min(range(-180, 180, 4), key=fixed)
    spin = minimize_scalar(fixed, bounds=(seed-6, seed+6), method='bounded')
    roll = spin.x
    fitted = minimize(lambda v: -score(*v), [lat, lon, roll], method='L-BFGS-B',
                      bounds=[(lat-4, lat+4), (lon-4, lon+4), (roll-5, roll+5)],
                      options={'eps': .003})
    lat1, lon1, _ = np.radians(fitted.x)
    d = np.sin((lat1-np.radians(lat))/2)**2
    d += np.cos(lat1)*np.cos(np.radians(lat))*np.sin((lon1-np.radians(lon))/2)**2
    offset = np.degrees(2*np.arcsin(np.sqrt(d)))
    controls = [-fixed(roll-10), -fixed(roll+10)]
    print('  flight roll and score', np.round([roll, -spin.fun], 3),
          'roll ±10° scores', np.round(controls, 3))
    print('  fitted lat lon roll score', np.round([*fitted.x, -fitted.fun], 3),
          'centre offset °', round(offset, 3))
    if -spin.fun < .65 or -spin.fun < max(controls)+.25 or offset > 2:
        raise ValueError('Recheck lunar sightline against the film')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='folder containing both original JPEGs')
    args = parser.parse_args()
    # Difference of Gaussians suppresses the illumination gradient and the
    # unresolved high frequencies of modern LROC imagery.
    with Image.open(ROOT / 'public/assets/world/moon.webp') as source:
        terrain = np.asarray(source.convert('L').resize((2048, 1024), Image.Resampling.BOX), np.float32)
    atlas = gaussian_filter(terrain, 3.5)-gaussian_filter(terrain, 31.5)
    for key, record in FRAMES.items():
        measure(args.directory / ('as11-'+key+'.jpg'), atlas, *record)


if __name__ == '__main__':
    main()
