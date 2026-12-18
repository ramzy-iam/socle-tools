/** Clock form for the thumbnail badge, where the long duration would not fit. */
export function formatTimestamp(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return `${minutes}:${String(rest).padStart(2, '0')}`
}
