import { findChartPatterns } from './chart-patterns.js';
import { createRequire } from 'node:module';
import { Temporal } from '@js-temporal/polyfill';

// Use the dependency's explicit CommonJS entry so Vercel does not infer named exports.
const require = createRequire(import.meta.url);
const { Body, Ecliptic, EclipticGeoMoon, GeoVector, MakeTime, SiderealTime, e_tilt } = require('astronomy-engine');

const bodies = [Body.Sun, Body.Moon, Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter,
  Body.Saturn, Body.Uranus, Body.Neptune, Body.Pluto];
const signs = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const aspects = [
  ['conjunction', 0, 7], ['sextile', 60, 4], ['square', 90, 6],
  ['trine', 120, 6], ['opposition', 180, 7],
];
export const chartVersion = 'astronomy-engine-2.1.19-tropical-whole-sign-v2';

export function findMajorAspect(left, right) {
  const gap = Math.abs(left - right);
  const separation = Math.min(gap, 360 - gap);
  const match = aspects.find(([, angle, limit]) => Math.abs(separation - angle) <= limit);
  if (!match) return null;
  const [type, angle] = match;
  return { type, separation, orb: Math.abs(separation - angle) };
}

export class BirthInputError extends Error {}

function resolveBirth(input) {
  const { date, time, timeZone } = input ?? {};
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof timeZone !== 'string' || !/^(?:UTC|[A-Za-z0-9_+.-]+(?:\/[A-Za-z0-9_+.-]+)+)$/.test(timeZone) ||
      timeZone.length > 80 || (time !== null && (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)))) {
    throw new BirthInputError('Enter a valid birth date and time zone, and enter a birth time or mark it unknown.');
  }
  let day;
  let zone;
  let clock;
  try {
    day = Temporal.PlainDate.from(date);
    zone = new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
    if (time !== null) clock = Temporal.PlainTime.from(time);
  } catch {
    throw new BirthInputError('Check the birth date, clock time, and IANA time zone.');
  }
  if (day.year < 1900 || Temporal.PlainDate.compare(day, Temporal.Now.plainDateISO(zone)) > 0) {
    throw new BirthInputError('Enter a birth date from 1900 through today in the selected time zone.');
  }
  if (clock) {
    try {
      return { birthTimeKnown: true, zone, instants: [
        new Date(day.toPlainDateTime(clock).toZonedDateTime(zone, { disambiguation: 'reject' }).epochMilliseconds),
      ] };
    } catch {
      throw new BirthInputError('That local time is skipped or repeated due to a clock change. Verify the time and time zone, or mark the birth time unknown.');
    }
  }
  const start = day.toZonedDateTime(zone);
  if (!start.toPlainDate().equals(day)) {
    throw new BirthInputError('That calendar date was skipped in the selected time zone. Check the date and birthplace.');
  }
  const end = day.add({ days: 1 }).toZonedDateTime(zone);
  const hours = Math.ceil((end.epochMilliseconds - start.epochMilliseconds) / 3600000);
  return { birthTimeKnown: false, zone, instants: Array.from({ length: hours + 1 }, (_, i) =>
    new Date(Math.min(start.epochMilliseconds + i * 3600000, end.epochMilliseconds))) };
}

function getLongitude(body, instant) {
  const lon = body === Body.Moon ? EclipticGeoMoon(instant).lon : Ecliptic(GeoVector(body, instant, true)).elon;
  return ((lon % 360) + 360) % 360;
}

const radians = Math.PI / 180;
const normalized = (angle) => ((angle % 360) + 360) % 360;

function addWholeSignHouses(facts, instant, { latitude, longitude }) {
  const sidereal = (SiderealTime(instant) * 15 + longitude) * radians;
  const obliquity = e_tilt(MakeTime(instant)).tobl * radians;
  const lat = latitude * radians;
  const a = Math.cos(lat) * Math.cos(sidereal);
  const b = Math.cos(lat) * Math.sin(sidereal) * Math.cos(obliquity) + Math.sin(lat) * Math.sin(obliquity);
  if (Math.hypot(a, b) < 1e-10) return false;
  let rising = Math.atan2(a, -b);
  const east = -Math.sin(sidereal) * Math.cos(rising) + Math.cos(sidereal) * Math.sin(rising) * Math.cos(obliquity);
  if (Math.abs(east) < 1e-10) return false;
  if (east < 0) rising += Math.PI;
  const ascendant = normalized(rising / radians);
  const midheaven = normalized(Math.atan2(Math.sin(sidereal), Math.cos(sidereal) * Math.cos(obliquity)) / radians);
  const firstSign = Math.floor(ascendant / 30);
  for (const placement of facts.filter(({ kind }) => kind === 'placement')) {
    placement.house = (Math.floor(placement.longitude / 30) - firstSign + 12) % 12 + 1;
  }
  for (let i = 0; i < 12; i++) {
    const signIndex = (firstSign + i) % 12;
    facts.push({ id: 'house-' + (i + 1), kind: 'house', number: i + 1, sign: signs[signIndex],
      longitude: 30 * signIndex, label: 'House ' + (i + 1) + ' in ' + signs[signIndex],
      description: 'Whole Sign house, measured from the rising sign.', requiresBirthTime: true });
  }
  for (const [id, title, angle] of [['ascendant', 'Ascendant', ascendant], ['midheaven', 'Midheaven', midheaven]]) {
    const sign = signs[Math.floor(angle / 30)];
    facts.push({ id, kind: 'angle', sign, longitude: angle, degree: angle % 30, label: title + ' in ' + sign,
      description: id === 'ascendant' ? 'The ecliptic meets the eastern horizon.' : 'The ecliptic crosses the upper local meridian.',
      requiresBirthTime: true });
  }
  return true;
}

export function calculateNatalChart(input) {
  const { birthTimeKnown, zone, instants } = resolveBirth(input);
  const coordinates = input?.coordinates;
  if (coordinates !== undefined && (!Number.isFinite(coordinates?.latitude) || Math.abs(coordinates.latitude) > 90 ||
      !Number.isFinite(coordinates?.longitude) || Math.abs(coordinates.longitude) > 180)) {
    throw new BirthInputError('Birthplace coordinates are invalid. Select your birthplace again.');
  }
  const facts = [];
  for (const body of bodies) {
    const longitudes = instants.map((instant) => getLongitude(body, instant));
    const first = longitudes[0];
    const signIndex = Math.floor(first / 30);
    if (!birthTimeKnown && longitudes.some((lon) => {
      // An hourly grid plus a one-degree margin is conservative even for the Moon.
      const degree = lon % 30;
      return Math.floor(lon / 30) !== signIndex || degree <= 1 || degree >= 29;
    })) continue;
    const sign = signs[signIndex];
    const label = body + ' in ' + sign;
    facts.push({
      id: 'placement-' + body.toLowerCase(), kind: 'placement', body, sign, label,
      ...(birthTimeKnown ? { longitude: first, degree: first % 30 } : {}),
      description: birthTimeKnown
        ? 'Calculated tropical geocentric placement.'
        : 'Sign remained stable across the local birth date.',
    });
  }
  if (birthTimeKnown) {
    const placements = [...facts];
    for (const [i, left] of placements.entries()) {
      for (const right of placements.slice(i + 1)) {
        const match = findMajorAspect(left.longitude, right.longitude);
        if (!match) continue;
        const { type, orb } = match;
        facts.push({
          id: 'aspect-' + left.body.toLowerCase() + '-' + right.body.toLowerCase(),
          kind: 'aspect', type, bodies: [left.body, right.body], orb,
          label: left.body + ' ' + type + ' ' + right.body,
          description: 'Calculated separation between tropical geocentric longitudes.',
          requiresBirthTime: true,
        });
      }
    }
  }
  const hasHouses = birthTimeKnown && coordinates && Math.abs(coordinates.latitude) < 89.9 &&
    addWholeSignHouses(facts, instants[0], coordinates);
  facts.push(...findChartPatterns(facts));
  return {
    version: chartVersion, birthTimeKnown, timeZone: zone, houseSystem: hasHouses ? 'Whole Sign' : null,
    calculation: {
      zodiac: 'Tropical', frame: 'Geocentric', ephemeris: 'Astronomy Engine 2.1.19',
      momentUtc: birthTimeKnown ? instants[0].toISOString() : null,
      aspectOrbs: Object.fromEntries(aspects.map(([name, , orb]) => [name, orb])),
    },
    facts,
  };
}
