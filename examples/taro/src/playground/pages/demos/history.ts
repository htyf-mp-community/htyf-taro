// Keep event names only. Never retain exception payloads or launch parameters.
const events: string[] = []
export function record(name: string) {
  events.unshift(new Date().toLocaleTimeString() + '  ' + name)
  events.length = Math.min(events.length, 12)
}
export const recent = () => events.join('\n') || '等待事件'
