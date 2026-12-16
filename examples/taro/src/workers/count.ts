import { sieve } from './primes'

declare const worker: {
  onMessage(fn: (event: { message: { limit: number } }) => void): void
  postMessage(value: object): void
}

worker.onMessage(({ message }) => {
  const limit = Number(message.limit)
  if (Number.isInteger(limit) && limit > 1 && limit <= 1000000) {
    worker.postMessage({ ...sieve(limit), limit })
  }
})
