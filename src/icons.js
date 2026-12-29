const paths = {
  coin: '<circle cx="12" cy="12" r="10" fill="currentColor" fill-opacity=".16"/><path d="m12 6 4.5 6-4.5 6-4.5-6z" fill="currentColor" stroke="none"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 3v18l15-9z"/>',
  chevrons: '<path d="m4 5 7 7-7 7m9-14 7 7-7 7"/>',
  wrench: '<path d="M21 4.6 17 9l-3-3 4.4-4.1a6 6 0 0 0-8 7.8L2.7 17.5a2.7 2.7 0 0 0 3.8 3.8l7.7-7.8A6 6 0 0 0 21 4.6Z"/>',
  paint: '<path d="m4 3 9 9M2 13l9-9 8 8-9 9a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3Zm0 1h15"/><path fill="currentColor" stroke="none" d="M20 14q6 8 0 8t0-8"/>',
  turret: '<path d="M4 18h13l2 3H2zM7 18v-5h7v5M3 7h12v6H3zm12 2h7m-1-1v2M6 7V4h5v3m-4 3h3"/>',
  restore: '<path d="M3 4v6h6M3.3 10a9 9 0 1 1 1 7"/>',
  back: '<path d="M21 12H3m8-8-8 8 8 8"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  orbit: '<path d="M15 17c4-.6 7-2.4 7-5 0-6.6-20-6.6-20 0 0 2.6 3.5 5 9 5m-3-3 3 3-3 3m4-17v4"/>',
  book: '<path d="M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3zm9 3v14"/>',
  audio: '<path d="M3 9v6h4l5 4V5L7 9zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9zm13 0 6 6m0-6-6 6"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  shrink: '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-3q0-5 8-5t8 5v3z"/>',
  truck: '<path d="M2 17V6h12v11H9m5-8h4l4 5v3h-1m-7 0h2m-14 0h2"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="18.5" cy="17.5" r="2.5"/>',
  flag: '<path d="M4 22V3c6-3 10 4 16 0v11c-6 4-10-3-16 0"/>',
  skull: '<path d="M8 21v-4C0 14 1 3 12 3s12 11 4 14v4zM12 18v3"/><circle cx="8.5" cy="11.5" r="1.4"/><circle cx="15.5" cy="11.5" r="1.4"/>',
  dash: '<path d="M2 7h7m-9 5h6m-4 5h7m4-14 9 9-9 9h-3l5-9-5-9z"/>',
  ammo: '<path d="M2 21V7l2.5-5L7 7v14zm7.5 0V7L12 2l2.5 5v14zm7.5 0V7l2.5-5L22 7v14zM2 17h20"/>',
  bullet: '<path d="m3 16 10-10q3-3 9-4-1 6-4 9L8 21zm3-3 5 5m2-12 5 5"/>',
  split: '<path d="M12 22V3m-4 4 4-4 4 4m-4 14L3 10m0 5v-5h5m4 11 9-11m0 5v-5h-5"/>',
  bolt: '<path d="M14 2 4 14h7l-1 8 10-13h-7z"/>',
  pulse: '<path d="M1 12h6l3-7 4 14 3-7h6M5 5a10 10 0 0 1 14 0M5 19a10 10 0 0 0 14 0"/>',
  cross: '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
  shield: '<path d="M3 5 12 2l9 3v6q-1 7-9 11-8-4-9-11zM12 6v11"/>'
}
export function icon(key) {
  return `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" fill="none" aria-hidden="true">${paths[key]}</svg>`
}
