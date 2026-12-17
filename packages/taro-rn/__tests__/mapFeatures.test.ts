import { MapFeatures, arcPoints } from '../../taro-components-rn/src/components/Map/features.htyf'
import { createMapContext } from '../src/lib/createMapContext'
import { getMapLocator } from '@htyf-mp/taro-runtime-rn'

jest.mock('@htyf-mp/taro-runtime-rn', () => ({ getMapLocator: jest.fn() }))
jest.mock('../src/lib/getLocation', () => ({ getLocation: jest.fn() }))

const a = { latitude: 30.65, longitude: 104.06 }
const b = { latitude: 30.651, longitude: 104.061 }
function fixture () {
  const controls = new MapFeatures(() => [{ ...a, id: 1 }], jest.fn())
  ;(getMapLocator as jest.Mock).mockReturnValue(Object.assign(() => ({}), { command: controls.command }))
  return { controls, ctx: createMapContext('demo') }
}

it('updates the current map only, retaining callbacks and cancelling pending animation on removal', async () => {
  const { controls, ctx } = fixture()
  const done = jest.fn()
  await ctx.translateMarker({ markerId: 1, destination: b, autoRotate: true, rotate: 0, duration: 0, animationEnd: done })
  expect(controls.group(1, 100).pins[0]).toMatchObject(b)
  expect(done).toHaveBeenCalledTimes(1)
  const moving = ctx.moveAlong({ markerId: 1, path: [b, a], duration: 1000 })
  await ctx.removeMarkers({ markerIds: [1] })
  await expect(moving).rejects.toMatchObject({ errMsg: expect.stringContaining('cancelled') })
  expect(controls.group(1, 100).pins).toEqual([])
  controls.dispose()
  await expect(ctx.addMarkers({ markers: [] })).rejects.toMatchObject({ errMsg: expect.stringContaining('closed') })
})

it('emits cluster changes and taps from grouped coordinates, allowing a zoom to split them', async () => {
  const { controls, ctx } = fixture()
  const create = jest.fn(), click = jest.fn()
  ctx.on('markerClusterCreate', create)
  ctx.on('markerClusterClick', click)
  await ctx.initMarkerCluster({ gridSize: 60 })
  const markers = [{ ...a, id: 2, joinCluster: true, iconPath: '' }, { ...b, id: 3, joinCluster: true, iconPath: '' }]
  await ctx.addMarkers({ markers })
  const { pins, clusters } = controls.group(1, 100)
  expect(pins.map(p => p.id)).toEqual([1])
  controls.announce(clusters)
  controls.announce(clusters)
  expect(create).toHaveBeenCalledTimes(1)
  expect(controls.tap(clusters[0])).toEqual([a, b])
  expect(click).toHaveBeenCalledWith({ cluster: expect.objectContaining({ markerIds: [2, 3] }) })
  expect(controls.group(0.001, 300).clusters).toEqual([])
  controls.dispose()
})

it('renders bounded layers and rejects unavailable vendor calls through fail and complete', async () => {
  const { controls, ctx } = fixture()
  const src = 'https://example.invalid/icon.png'
  await ctx.setLocMarkerIcon({ iconPath: src })
  await ctx.setCenterOffset({ offset: [0.5, 0.25] })
  expect(controls.icon).toBe(src)
  expect(controls.offset).toEqual([0.5, 0.25])
  const layer = { id: 6, src, bounds: { southwest: a, northeast: b } }
  await ctx.addGroundOverlay(layer)
  await ctx.updateGroundOverlay({ ...layer, opacity: 0.5 })
  expect(controls.overlays.get(6)?.opacity).toBe(0.5)
  await ctx.removeGroundOverlay({ id: 6 })
  expect(controls.overlays.size).toBe(0)
  const pass = { latitude: b.latitude, longitude: a.longitude }
  await ctx.addArc({ id: 4, start: a, end: b, pass })
  const pts = controls.arcs.get(4)!.points
  expect(pts[32].latitude).toBeCloseTo(pass.latitude, 6)
  expect(pts[32].longitude).toBeCloseTo(pass.longitude, 6)
  expect(arcPoints({ id: 4, start: a, end: b, angle: -90 })).toHaveLength(65)
  await ctx.removeArc({ id: 4 })
  expect(controls.arcs.size).toBe(0)
  const seen: string[] = []
  await expect(ctx.addVisualLayer({ layerId: 3, fail: () => seen.push('fail'), complete: () => seen.push('complete') }))
    .rejects.toMatchObject({ errMsg: expect.stringMatching(/^addVisualLayer:fail/) })
  expect(seen).toEqual(['fail', 'complete'])
})
