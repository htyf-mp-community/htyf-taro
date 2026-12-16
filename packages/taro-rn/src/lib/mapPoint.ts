export function point ({ latitude, longitude }: { latitude?: number, longitude?: number }) {
  if (latitude == null || longitude == null || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('invalid coordinates')
  return { latitude, longitude }
}
