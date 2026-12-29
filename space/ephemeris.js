// Offline heliocentric orrery. The Earth marker is the Earth–Moon barycenter.
// JPL's 1800–2050 fit, Table 1: https://ssd.jpl.nasa.gov/planets/approx_pos.html
// We treat the calendar UTC value as TDB for illustration. This is not a sky
// chart: no observer position, light travel time, or apparent-place correction.
(() => {
  "use strict";
  const degree = Math.PI / 180;
  const epoch = Date.UTC(2000, 0, 1, 12);
  const century = 36525 * 86400000;

  // Each pair: J2000 elements and change per Julian century. Columns are
  // semimajor axis (AU), eccentricity, inclination, mean longitude,
  // longitude of perihelion, longitude of ascending node (angles in degrees).
  const elements = [
    null, // Sun
    [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593],
     [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
    [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
     [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
    [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
     [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
    [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
     [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
    [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
     [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
    [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
     [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
    [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503],
     [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
    [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
     [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  ];

  const bodies = [
    ["Sun", "One spin takes 25 days at the equator and 36 at the poles. Plasma can do that."],
    ["Mercury", "From the right spot, you can watch the Sun rise, set and rise again in one morning."],
    ["Venus", "It takes 225 Earth days to go around the Sun and 243 to turn around once.", "venus-facts"],
    ["Earth", "Our longest mountain range is underwater. So much for the Himalayas."],
    ["Mars", "Its moon Phobos is spiraling inward. In about 50 million years, Mars might have a ring."],
    ["Jupiter", "The biggest planet has the shortest day. It spins once in 9.9 hours.", "jupiter-facts"],
    ["Saturn", "A hexagonal jet stream about 30,000 km across circles the north pole."],
    ["Uranus", "It spins almost on its side. A dark winter there can last 21 Earth years."],
    ["Neptune", "Winds blow clouds of frozen methane around at over 1,200 mph.", "neptune-facts"],
  ].map(([name, fact, page = "facts"], i) => ({
    name, fact, a: i ? elements[i][0][0] : 0,
    yearDays: i ? 36525 * 360 / elements[i][1][3] : 0,
    source: "https://science.nasa.gov/" + name.toLowerCase() + "/" + page + "/",
  }));

  // Keep the orbital plane fixed while sampling a whole curve for one frame.
  const planes = [];
  function plane(index, time) {
    const cached = planes[index];
    if (cached && cached.time === time) return cached;
    const t = (time - epoch) / century;
    const [values, rates] = elements[index];
    const [a, e, tilt, L, peri, node] = values.map((v, i) => v + rates[i] * t);
    const w = (peri - node) * degree;
    return planes[index] = {
      time, a, e, b: a * Math.sqrt(1 - e * e),
      mean: ((L - peri) % 360) * degree,
      cw: Math.cos(w), sw: Math.sin(w), ci: Math.cos(tilt * degree),
      si: Math.sin(tilt * degree), cn: Math.cos(node * degree), sn: Math.sin(node * degree),
    };
  }

  function project(p, E) {
    const u = p.a * (Math.cos(E) - p.e);
    const v = p.b * Math.sin(E);
    // Rotate from perihelion to the line of nodes, tilt, then rotate around z.
    const along = u * p.cw - v * p.sw;
    const across = u * p.sw + v * p.cw;
    const x = along * p.cn - across * p.ci * p.sn;
    const y = along * p.sn + across * p.ci * p.cn;
    const z = across * p.si;
    const longitude = (Math.atan2(y, x) / degree + 360) % 360;
    return { x, y, z, r: Math.hypot(u, v), longitude };
  }

  // Angles for orbit tracing are eccentric anomalies in radians. All returned
  // distances are AU, and x/y longitude is measured in degrees from +x.
  const origin = { x: 0, y: 0, z: 0, r: 0, longitude: 0 };
  function orbit(index, utcMilliseconds, phaseRadians) {
    return index === 0 ? { ...origin } : project(plane(index, utcMilliseconds), phaseRadians);
  }

  function position(index, utcMilliseconds) {
    if (index === 0) return { ...origin };
    const p = plane(index, utcMilliseconds);
    // Solve E - e sin(E) = M. Equal time steps do not cover equal angles.
    let E = p.mean;
    for (let i = 0; i < 8; i++) {
      const delta = (p.mean - E + p.e * Math.sin(E)) / (1 - p.e * Math.cos(E));
      E += delta;
      if (Math.abs(delta) < 1e-12) break;
    }
    return project(p, E);
  }
  window.orrery = { bodies, position, orbit };
})();
