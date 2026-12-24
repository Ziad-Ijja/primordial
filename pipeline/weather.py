"""One plausible day of weather for a past Earth: winds and humidity of a simplified rotating atmosphere.

The published climate runs only give monthly means, which contain no weather systems. To get clouds that
follow real air motion, a single-layer atmosphere (barotropic vorticity equation on the rotating sphere,
spectral transform method) is stirred until jets, waves and cyclones appear by themselves. Water vapour is
carried by its winds: air moving polewards cools and condenses into the long curved bands of fronts.
Average humidity follows the simulated rainfall of the era. The day itself is invented.
"""
import ducc0
import numpy as np
from scipy.ndimage import gaussian_filter

from winds import advect

A, OMEGA, DAY = 6.371e6, 7.292e-5, 86400.0
LMAX, NLAT, NLON = 85, 130, 256


class Sphere:
    """Spherical-harmonic transforms on a Gauss-Legendre grid (rows from north to south)."""

    def __init__(self):
        self.lat = np.degrees(np.arcsin(np.sort(np.polynomial.legendre.leggauss(NLAT)[0])[::-1]))
        self.lon = np.arange(NLON) * 360 / NLON
        self.l = np.concatenate([np.arange(m, LMAX + 1) for m in range(LMAX + 1)]).astype(float)
        self.m = np.concatenate([np.full(LMAX + 1 - m, m) for m in range(LMAX + 1)])
        self.kw = dict(spin=0, lmax=LMAX, geometry="GL", nthreads=8)
        self.lap = -self.l * (self.l + 1) / A**2
        self.inv = np.where(self.l > 0, 1 / np.where(self.l > 0, self.lap, 1), 0)

    def to_grid(self, c):
        return ducc0.sht.experimental.synthesis_2d(alm=c[None], ntheta=NLAT, nphi=NLON, **self.kw)[0]

    def to_spec(self, g):
        return ducc0.sht.experimental.analysis_2d(map=np.ascontiguousarray(g)[None], **self.kw)[0]

    def gradient(self, c):
        """(d/dy north, d/dx east) of a spectral field, per metre."""
        g = ducc0.sht.experimental.synthesis_2d(
            alm=c[None], ntheta=NLAT, nphi=NLON, mode="DERIV1", **{**self.kw, "spin": 1})
        return -g[0] / A, g[1] / A


def jet(lat, centre, width, speed):
    return speed * np.exp(-(((lat - centre) / width) ** 2))


def simulate(rain, seed, days=14, kept_hours=60):
    """rain(lon, lat) -> mm/yr. Returns (lat, lon, humidity 0-1.3, [(u, v)] of the last hours, dt)."""
    s = Sphere()
    rng = np.random.default_rng(seed)
    lon, lat = np.meshgrid(s.lon, s.lat)
    phi = np.radians(lat)
    cosphi = np.cos(phi)

    # Mean winds: westerlies at mid-latitudes, trade winds in the tropics.
    u0 = jet(lat, 46, 13, 27) + jet(lat, -46, 13, 29) - jet(lat, 0, 17, 9)
    psi0 = np.cumsum(-u0[:, 0] * A * np.gradient(phi[:, 0]))[:, None] * np.ones(NLON)
    z0 = s.to_spec(psi0) * s.lap
    f_c = s.to_spec(2 * OMEGA * np.sin(phi))
    storm = np.exp(-(((np.abs(lat) - 47) / 13) ** 2)) + 0.16 * np.exp(-((lat / 16) ** 2))

    # Humidity the climate sustains locally: wet where the simulated rain falls.
    wet = np.clip(gaussian_filter(rain(lon, lat), (2.7, 4), mode=("nearest", "wrap")) / 1500, 0, 1) ** 0.6
    clim = 0.38 + 0.50 * wet
    qs = np.exp(-2.9 * np.sin(phi) ** 2)  # saturation falls with temperature

    band = (s.l >= 9) & (s.l <= 18) & (s.m >= 4)
    white = lambda: (rng.normal(size=s.l.size) + 1j * rng.normal(size=s.l.size)) * band
    z = z0 + s.to_spec(s.to_grid(white()) * 2e-6 * storm)
    q = clim * qs
    stir = white()
    dt = 900.0
    damp = np.exp(-dt / (0.10 * DAY) * (s.l / LMAX) ** 8)
    relax = dt / (9 * DAY)
    steps, keep = int(days * DAY / dt), int(kept_hours * 3600 / dt)
    past, winds = [], []
    xyz = np.stack([cosphi * np.cos(np.radians(lon)), cosphi * np.sin(np.radians(lon)), np.sin(phi)], -1)
    east = np.stack([-np.sin(np.radians(lon)), np.cos(np.radians(lon)), 0 * lon], -1)
    north = np.cross(xyz, east)
    for k in range(steps):
        dy, dx = s.gradient(z * s.inv)
        u, v = -dy, dx
        gy, gx = s.gradient(z + f_c)
        tend = -s.to_spec(u * gx + v * gy)
        stir = stir * 0.988 + white() * 0.154  # slowly changing stirring, as by growing storms
        tend = tend + s.to_spec(s.to_grid(stir) * storm) * 6.5e-11
        past = [tend, *past[:2]]  # third-order Adams-Bashforth
        step = tend if len(past) < 3 else (23 * past[0] - 16 * past[1] + 5 * past[2]) / 12
        z = (z + dt * step + relax * (z0 - z)) * damp
        wind = (east * u[..., None] + north * v[..., None]).astype(np.float32)
        q = advect(q.astype(np.float32), xyz, wind, s.lat, dt / A)
        q = np.minimum(q, 1.12 * qs)
        q += (clim * qs - q) * dt / (3.2 * DAY)
        if k == steps - keep:
            start = q.copy()
        if k >= steps - keep:
            winds.append(wind)
    speed = np.sqrt(u * u + v * v)
    if not np.isfinite(speed).all() or speed.max() > 120:
        raise RuntimeError("the weather simulation diverged: shorten dt")
    print(f"  weather: mean wind {speed.mean():.0f} m/s, max {speed.max():.0f} m/s", flush=True)
    return dict(lat=s.lat, humidity=start / qs, final=q / qs, winds=winds, dt=dt / A, zeta=s.to_grid(z), qs=qs)
