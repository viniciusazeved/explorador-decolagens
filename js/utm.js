// SIRGAS 2000 / UTM 23S (EPSG:31983): série de Krüger, erro de milímetros na região.
const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, lon0 = -45 * Math.PI / 180, FE = 500000, FN = 10000000;
const n = f / (2 - f), n2 = n * n, n3 = n2 * n;
const A = a / (1 + n) * (1 + n2 / 4 + n2 * n2 / 64);
const al = [n / 2 - 2 * n2 / 3 + 5 * n3 / 16, 13 * n2 / 48 - 3 * n3 / 5, 61 * n3 / 240];
const be = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96, n2 / 48 + n3 / 15, 17 * n3 / 480];
const de = [2 * n - 2 * n2 / 3 - 2 * n3, 7 * n2 / 3 - 8 * n3 / 5, 56 * n3 / 15];
const e = 2 * Math.sqrt(n) / (1 + n);

export function paraUtm(lat, lon) {
  const s = Math.sin(lat * Math.PI / 180), dl = lon * Math.PI / 180 - lon0;
  const t = Math.sinh(Math.atanh(s) - e * Math.atanh(e * s));
  const xi = Math.atan2(t, Math.cos(dl)), eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let x = eta, y = xi;
  for (let j = 1; j <= 3; j++) {
    x += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
    y += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
  }
  return [FE + k0 * A * x, FN + k0 * A * y];
}

export function paraLatLon(x, y) {
  const xi = (y - FN) / (k0 * A), eta = (x - FE) / (k0 * A);
  let xl = xi, el = eta;
  for (let j = 1; j <= 3; j++) {
    xl -= be[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    el -= be[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const chi = Math.asin(Math.sin(xl) / Math.cosh(el));
  let phi = chi;
  for (let j = 1; j <= 3; j++) phi += de[j - 1] * Math.sin(2 * j * chi);
  return [phi * 180 / Math.PI, (lon0 + Math.atan2(Math.sinh(el), Math.cos(xl))) * 180 / Math.PI];
}
