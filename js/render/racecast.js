// Racecast's boards along the tracks (racecast.co): its logo on white, and its address on black.

/** the letters, as in its logo */
const LETTERS = `M3.8 0V-85.9H30.2Q36.8-85.9 40.1-82.9Q43.5-79.9 44.7-74.5Q45.8-69.1 45.8-61.9Q45.8-54.8 44-50.6Q42.2-46.4 37.3-44.8Q41.4-44 43-40.8Q44.6-37.6 44.6-32.5V0H27.7V-33.6Q27.7-37.4 26.1-38.3Q24.6-39.2 21.2-39.2V0ZM21.3-54.1H25.4Q29-54.1 29-61.9Q29-66.9 28.2-68.5Q27.4-70 25.3-70H21.3Z M48.1 0 56.4-85.9H85.6L93.7 0H77.5L76.2-13.9H65.9L64.8 0ZM67.1-27.6H74.9L71.2-71.3H70.4Z M118 0.8Q108.7 0.8 103-5Q97.3-10.8 97.3-21.3V-60.9Q97.3-73.4 102.3-80.1Q107.2-86.7 118.4-86.7Q124.5-86.7 129.3-84.5Q134-82.2 136.8-77.8Q139.5-73.3 139.5-66.5V-51.7H122.4V-64.4Q122.4-68.2 121.4-69.6Q120.5-70.9 118.4-70.9Q116-70.9 115.2-69.2Q114.4-67.4 114.4-64.6V-21.5Q114.4-18 115.4-16.5Q116.5-15 118.4-15Q120.6-15 121.5-16.8Q122.4-18.7 122.4-21.5V-37H139.7V-20.8Q139.7-9.4 134-4.3Q128.3 0.8 118 0.8Z M144.4 0V-85.9H178.8V-69.3H161.9V-52.6H178.1V-36.4H161.9V-16.7H179.9V0Z M204.6 0.8Q195.3 0.8 189.6-5Q183.9-10.8 183.9-21.3V-60.9Q183.9-73.4 188.8-80.1Q193.8-86.7 205-86.7Q211.1-86.7 215.8-84.5Q220.6-82.2 223.3-77.8Q226.1-73.3 226.1-66.5V-51.7H209V-64.4Q209-68.2 208-69.6Q207-70.9 205-70.9Q202.6-70.9 201.8-69.2Q200.9-67.4 200.9-64.6V-21.5Q200.9-18 202-16.5Q203-15 205-15Q207.2-15 208.1-16.8Q209-18.7 209-21.5V-37H226.3V-20.8Q226.3-9.4 220.6-4.3Q214.8 0.8 204.6 0.8Z M228.6 0 236.9-85.9H266.1L274.2 0H258L256.8-13.9H246.4L245.3 0ZM247.6-27.6H255.4L251.7-71.3H250.9Z M298.9 0.8Q287.2 0.8 282-5.1Q276.8-10.9 276.8-23.7V-32.1H293.8V-21.4Q293.8-18.4 294.7-16.7Q295.6-15 297.8-15Q300.2-15 301.1-16.4Q302-17.8 302-20.9Q302-24.9 301.2-27.5Q300.4-30.2 298.5-32.6Q296.5-35 293.1-38.2L285.4-45.6Q276.8-53.7 276.8-64.2Q276.8-75.2 281.9-81Q287-86.7 296.6-86.7Q308.5-86.7 313.4-80.4Q318.4-74.1 318.4-61.3H300.9V-67.2Q300.9-68.9 299.9-69.9Q298.9-70.9 297.2-70.9Q295.1-70.9 294.2-69.8Q293.2-68.6 293.2-66.8Q293.2-65 294.2-62.9Q295.2-60.8 298.1-58.1L308-48.5Q310.9-45.7 313.4-42.6Q315.9-39.4 317.4-35.2Q319-31.1 319-25Q319-12.9 314.5-6.1Q310 0.8 298.9 0.8Z M331 0V-69.4H320.8V-85.9H358.4V-69.4H348.2V0Z`;
/** the bars over them: x, y, w, h */
const BARS = /** @type {[number, number, number, number][]} */ ([[-37, 28.8, 12, 11.2], [1.3, 23.2, 12, 16.8], [39.6, 17.6, 12, 22.4], [77.9, 11.2, 12, 28.8], [116.2, 4.8, 12, 35.2], [152.9, 0, 15, 40], [192.7, 4.8, 12, 35.2], [231, 11.2, 12, 28.8], [269.3, 17.6, 12, 22.4], [307.6, 23.2, 12, 16.8], [345.9, 28.8, 12, 11.2]]);
/** @type {Path2D | null} */ let letters = null;

/**
 * One of its boards. @param {CanvasRenderingContext2D} x @param {[number, number, number, number]} rect x0, y0, w, h
 * @param {boolean} logo the logo, or the address @param {(col: string) => string} hz the haze over a color
 */
export function racecastBoard(x, [x0, y0, w, h], logo, hz) {
  x.fillStyle = hz(logo ? '#f2f2f0' : '#111111'); x.fillRect(x0, y0, w, h);
  if (!logo || typeof Path2D === 'undefined') {
    const fs = h * 1.12; // (as tall as the board has room for, and drawn out along it: it is nearly always seen from the side)
    x.font = `800 ${fs}px "Barlow Condensed", sans-serif`;
    const wide = x.measureText('RACECAST.CO').width || 1, k = Math.min(1.9, (w * 0.94) / wide);
    x.fillStyle = hz(logo ? '#111111' : '#ffffff'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(x0 + w / 2, y0 + h * 0.57); x.scale(k, 1); x.fillText('RACECAST.CO', 0, 0); x.restore();
    return;
  }
  letters ??= new Path2D(LETTERS);
  const k = Math.min((h * 0.96) / 158, (w * 0.96) / 460); // (the logo is 460 by 158 in its own measure)
  x.save(); x.translate(x0 + w / 2 - 146.6 * k, y0 + h / 2 - 79 * k); x.scale(k, k); x.transform(1, 0, Math.tan(-Math.PI / 18), 1, 0, 0);
  x.fillStyle = hz('#111111'); x.fillRect(-46, 52.5, 412.9, 101);
  for (const [bx, by, bw, bh] of BARS) x.fillRect(bx, by, bw, bh);
  x.translate(0, 146); x.lineJoin = 'round'; x.lineWidth = 13.5; x.strokeStyle = hz('#111111');
  for (const [off, col] of /** @type {[number, string][]} */ ([[-38.5, '#8a8a85'], [-19.25, '#cfcfca'], [0, '#ffffff']])) { x.save(); x.translate(off, 0); x.stroke(letters); x.fillStyle = hz(col); x.fill(letters); x.restore(); }
  x.restore();
}
