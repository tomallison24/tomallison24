// A day's icon from its hours (dayFace in weather/data.js). Plain Node, no network:
//   node weather/scripts/day-icon-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const { dayFace } = vm.runInNewContext(fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8') + ';WXD', {});
// 'R3 S9': three hours of rain, then nine of sun; lower case is after dark; F is rain too unlikely to show
const C = { R: 'rainy', F: 'rainy', H: 'pouring', S: 'sunny', P: 'partlycloudy', C: 'cloudy', T: 'lightning-rainy', W: 'snowy', N: 'clear-night' };
const hrs = s => s.split(' ').filter(Boolean).flatMap(x => Array.from({ length: +x.slice(1) }, () => ({ c: C[x[0].toUpperCase()], faint: x[0] === 'F', dark: x[0] !== x[0].toUpperCase() })));
const cases = [
  // [what, the source's condition, hours, today?, wanted]
  ['today, rain until 9 then sun, seen early', 'rainy', 'R2 S9 n5', true, 'sunrain'],
  ['today, once the rain has passed', 'rainy', 'S9 n5', true, 'sunny'],
  ['today, only rain left', 'sunny', 'R4 n5', true, 'rainy'],
  ['today, a storm that has passed', 'lightning-rainy', 'P5 n5', true, 'partlycloudy'],
  ['today, a storm still to come', 'sunny', 'S6 T1 n5', true, 'lightning-rainy'],
  ['today, after dark: the evening left, not the day\'s rain', 'rainy', 'n4', true, 'clear-night'],
  ['today, rain after dark does not mark a dry afternoon', 'sunny', 'S4 r5', true, 'sunny'],
  ['today, no hours at all', 'cloudy', '', true, 'cloudy'],
  ['a later day, one wet hour', 'rainy', 'R1 S11', false, 'sunrain'],
  ['a later day, rain the source left out', 'sunny', 'S9 R3', false, 'sunrain'],
  ['a later day, rain with hardly any sun', 'rainy', 'R5 C5 S2', false, 'rainy'],
  ['a later day, rain and cloud', 'rainy', 'R3 C9', false, 'rainy'],
  ['a later day, mostly heavy rain', 'rainy', 'H7 R3 C2', false, 'pouring'],
  ['a later day, snow wins over sun', 'sunny', 'S10 W2', false, 'snowy'],
  ['a later day, a storm the hours miss', 'lightning-rainy', 'R3 S9', false, 'lightning-rainy'],
  ['a later day, dry: as the source has it', 'windy', 'S12', false, 'windy'],
  ['a later day, called wet but every light hour dry', 'rainy', 'C8 S4', false, 'cloudy'],
  ['a later day, an unlikely shower', 'sunny', 'F2 S10', false, 'sunny'],
  ['a later day, nothing but an unlikely shower', 'rainy', 'F4 S8', false, 'sunny'],
  ['the last day, with only its first hours', 'rainy', 'S3', false, 'rainy'],
];
for (const [what, d, hours, today, want] of cases) { assert.equal(dayFace(d, hrs(hours), today), want, what); console.log('ok - ' + what); }
console.log('all ' + cases.length + ' passed');
