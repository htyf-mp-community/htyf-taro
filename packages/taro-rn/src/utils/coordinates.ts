// Nitro supplies WGS-84 fixes. GCJ-02 here is a local approximation, not a survey transform.
export function coordinateType (value: string) {
  if (value !== 'wgs84' && value !== 'gcj02') throw new Error('invalid coordinate type')
  return value
}

export function coordinates (latitude: number, longitude: number, type: 'wgs84' | 'gcj02') {
  if (type === 'wgs84' || longitude < 72.004 || longitude > 137.8347 || latitude < 0.8293 || latitude > 55.8271) {
    return { latitude, longitude }
  }
  const x = longitude - 105
  const y = latitude - 35
  const wave = (v: number) => Math.sin(v * Math.PI)
  const common = 0.1 * x * y + 40 / 3 * (wave(6 * x) + wave(2 * x))
  const north = common - 100 + 2 * x + 3 * y + 0.2 * (y * y + Math.sqrt(Math.abs(x))) +
    2 / 3 * (20 * wave(y) + 40 * wave(y / 3) + 160 * wave(y / 12) + 320 * wave(y / 30))
  const east = common + 300 + x + 2 * y + 0.1 * (x * x + Math.sqrt(Math.abs(x))) +
    2 / 3 * (20 * wave(x) + 40 * wave(x / 3) + 150 * wave(x / 12) + 300 * wave(x / 30))
  const radians = Math.PI / 180
  const lat = latitude * radians
  const eccentricitySquared = 0.006693421622965943
  const factor = 1 - eccentricitySquared * Math.sin(lat) ** 2
  const radius = 6378245 / Math.sqrt(factor)
  return {
    latitude: latitude + north * factor / ((1 - eccentricitySquared) * radius * radians),
    longitude: longitude + east / (radius * Math.cos(lat) * radians)
  }
}
