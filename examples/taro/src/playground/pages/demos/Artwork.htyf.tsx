import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from '../../platform/svg'

const strokes = {
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  play: 'M7 4.5v15L19 12 7 4.5z',
  timer: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  terminal: 'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
  up: 'm5 15 7-7 7 7',
  expand: 'M9 4H4v5m16 6v5h-5M4 4l6 6m10 10-6-6',
  spark: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  nfc: 'M3 6v12q0 2 2 2h9q2 0 2-2V6q0-2-2-2H5Q3 4 3 6ZM6.5 15V9l6 6V9M18.5 8q2 4 0 8M21 5q3.5 7 0 14',
  bluetooth: 'M5 6l13 11-6 5V2l6 5L5 18',
  cut: 'M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM10 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9.5 8.5 21 20M9 15.5 21 4',
  api: 'M8 6 2 12l6 6M16 6l6 6-6 6M14 3l-4 18',
  component: 'M3 3h7v7H3zM14 14h7v7h-7zM3 14h7v7H3zM17.5 2l4.5 4.5-4.5 4.5L13 6.5z',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
  next: 'm9 5 7 7-7 7', down: 'm5 9 7 7 7-7', close: 'M6 6l12 12M18 6 6 18',
  hook: 'M12 3a3 3 0 1 0 .01 0M12 9v12M8 12h8M3 14q0 6 9 7 9-1 9-7M3 14l3 2M21 14l-3 2',
  cycle: 'M4 10a8 8 0 0 1 14-3l2 3M20 5v5h-5M20 14a8 8 0 0 1-14 3l-2-3M4 19v-5h5',
  path: 'M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 6h8a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h8',
  style: 'm3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  chart: 'M4 21V11h3v10zM11 21V3h3v18zM18 21V7h3v14z',
  media: 'M3 5h18v14H3zM10 9l5 3-5 3z',
  files: 'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18',
  device: 'M6 5q0-2 2-2h8q2 0 2 2v14q0 2-2 2H8q-2 0-2-2zM11 18h2',
  network: 'M2 8q10-9 20 0M5 12q7-6 14 0M8.5 15.5q3.5-3 7 0M12 19h.1',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  pin: 'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  check: 'm4 12 5 5L20 6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8h.1',
}
export type SymbolName = keyof typeof strokes
export function Glyph({ name, size = 21, color = '#3659df' }: {name: SymbolName, size?: number, color?: string}) {
  return <Svg width={size} height={size} viewBox='0 0 24 24'>
    <Path d={strokes[name]} fill='none' stroke={color} strokeWidth={1.85} strokeLinecap='round' strokeLinejoin='round' />
  </Svg>
}

// Draw the header at native resolution. Each tab has its own central pictogram.
export function Orbit({ symbol }: {symbol: SymbolName}) {
  const id = 'atlas' + symbol
  return <Svg width='100%' height='100%' viewBox='0 0 178 156'>
    <Defs>
      <LinearGradient id={id} x1='0%' y1='0%' x2='90%' y2='100%'>
        <Stop offset='0%' stopColor='#ffffff' /><Stop offset='100%' stopColor='#b9d6ff' />
      </LinearGradient>
      <LinearGradient id={id + 'bg'} x1='0%' y1='0%' x2='100%' y2='100%'>
        <Stop offset='0%' stopColor='#91ddff' /><Stop offset='100%' stopColor='#738aff' />
      </LinearGradient>
    </Defs>
    <Circle cx='100' cy='78' r='62' fill={'url(#' + id + 'bg)'} opacity='.37'/>
    <Circle cx='100' cy='78' r='73' stroke='#cedbff' strokeOpacity='.22' strokeDasharray='2 6' fill='none'/>
    <G rotation={-24} origin='94,83'>
      <Ellipse cx='94' cy='83' rx='87' ry='28' fill='none' stroke='#c5ebff' strokeWidth='1.4' opacity='.76' />
      <Circle cx='34' cy='62' r='5' fill='#ffce79' />
      <Circle cx='172' cy='95' r='4' fill='#68f4d5' />
    </G>
    <G rotation={-12} origin='95,79'>
      <Rect x='57' y='48' width='87' height='81' rx='20' fill='#2343ac' opacity='.65' />
      <Rect x='53' y='42' width='87' height='81' rx='20' fill='#84acff' />
      <Rect x='53' y='36' width='87' height='81' rx='20' fill={'url(#' + id + ')'} stroke='#fff' strokeWidth='1.5' />
      <Path d='M54 57h85' stroke='#b1c8f6'/>
      <Circle cx='68' cy='48' r='3' fill='#ff796b'/><Circle cx='78' cy='48' r='3' fill='#ffb140'/><Circle cx='88' cy='48' r='3' fill='#14bda5'/>
      <G transform='translate(71 60) scale(2.1)'>
        <Path d={strokes[symbol]} fill='none' stroke='#3054db' strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round'/>
      </G>
    </G>
    <G rotation={13} origin='56,113'>
      <Rect x='38' y='99' width='36' height='34' rx='11' fill='#138999'/>
      <Rect x='38' y='95' width='36' height='34' rx='11' fill='#68ecd4' stroke='#affff1'/>
      <Path d='m47 112 6 6 12-13' stroke='#104e74' strokeWidth='3.7' fill='none' strokeLinecap='round' strokeLinejoin='round'/>
    </G>
    <Path d='m141 18 3 10 10 3-10 3-3 10-3-10-10-3 10-3zM29 67l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' fill='#fff2ba'/>
    <Circle cx='141' cy='121' r='5' fill='#ffb583'/>
  </Svg>
}

// A single scalable backdrop keeps the line work sharp on dense screens.
export function Backdrop() {
  return <Svg width='100%' height='100%' viewBox='0 0 360 158' preserveAspectRatio='none'>
    <Defs>
      <LinearGradient id='labSky' x1='0%' y1='100%' x2='96%' y2='0%'>
        <Stop offset='0%' stopColor='#172969' />
        <Stop offset='62%' stopColor='#354fca' />
        <Stop offset='100%' stopColor='#577bf5' />
      </LinearGradient>
      <LinearGradient id='labWave' x1='0%' y1='0%' x2='100%' y2='0%'>
        <Stop offset='0%' stopColor='#4059db' stopOpacity={0} />
        <Stop offset='100%' stopColor='#6ff0ee' stopOpacity={0.85} />
      </LinearGradient>
    </Defs>
    <Rect width='360' height='158' fill='url(#labSky)' />
    <Path d='M0 133C115 152 168 100 240 114S330 117 360 90V158H0Z' fill='url(#labWave)' opacity={0.45} />
    {[0, 1, 2, 3, 4, 5].map(i => <Path key={i} d='M-15 140C110 168 166 97 239 115S322 124 380 68'
      y={i * 5} fill='none' stroke='url(#labWave)' strokeWidth={0.8} opacity={0.6} />)}
    <Circle cx='314' cy='20' r='116' stroke='#fff' strokeOpacity={0.1} fill='none' />
    <Circle cx='314' cy='20' r='96' fill='#fff' opacity={0.045} />
  </Svg>
}
