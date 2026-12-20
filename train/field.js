export function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
export function lobe(x, y, z, rx, ry, rz, k = 0.25) {
  return { x, y, z, ix: 1 / rx, iy: 1 / ry, iz: 1 / rz, m: Math.min(rx, ry, rz), k }
}
// Conservative distance to a union of ellipsoids, in object space.
export function field(parts, x, y, z) {
  let d = Infinity
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i],
      u = (x - p.x) * p.ix,
      v = (y - p.y) * p.iy,
      w = (z - p.z) * p.iz
    d = smin(d, (Math.sqrt(u * u + v * v + w * w) - 1) * p.m, p.k)
  }
  return d
}
