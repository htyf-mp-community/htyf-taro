// Return the count and the last prime, using a private worker-side buffer.
export function sieve (limit: number) {
  const composite = new Uint8Array(limit + 1)
  let count = 0
  let last = 0
  for (let i = 2; i <= limit; i++) {
    if (composite[i]) continue
    count++
    last = i
    for (let j = i * i; j <= limit; j += i) composite[j] = 1
  }
  return { count, last }
}
