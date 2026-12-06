import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateNatalChart, findMajorAspect } from '../lib/natal-chart.js';
import { compareNatalCharts } from '../lib/synastry.js';
import handler from '../api/synastry.js';

const first = { date: '2000-01-01', time: '12:00', timeZone: 'UTC', coordinates: { latitude: 51.4779, longitude: 0 } };
const second = { date: '1996-04-18', time: '08:20', timeZone: 'America/Toronto',
  coordinates: { latitude: 43.6532, longitude: -79.3832 } };

test('cross-chart aspects use the shortest separation and include exact orb boundaries', () => {
  assert.deepEqual(findMajorAspect(359, 1), { type: 'conjunction', separation: 2, orb: 2 });
  assert.deepEqual(findMajorAspect(90, 154), { type: 'sextile', separation: 64, orb: 4 });
  assert.equal(findMajorAspect(90, 154.01), null);
});

test('synastry derives every displayed aspect and overlay from the two distinct natal charts', async () => {
  const comparison = await compareNatalCharts([first, second]);
  const { profiles, aspects, overlays, highlights, result } = comparison;
  const originals = [calculateNatalChart(first), calculateNatalChart(second)];
  for (const [i, profile] of profiles.entries()) {
    assert.equal(profile.points.length, 12);
    assert.equal(profile.houses.length, 12);
    for (const point of profile.points) {
      const original = originals[i].facts.find(({ id }) => id === point.id.slice(2));
      assert.equal(point.longitude, original.longitude);
    }
  }
  const points = new Map(profiles.flatMap((profile) => profile.points).map((fact) => [fact.id, fact]));
  const houses = new Map(profiles.flatMap((profile) => profile.houses).map((fact) => [fact.id, fact]));
  for (const aspect of aspects) {
    const [a, b] = aspect.pointIds.map((id) => points.get(id));
    assert.equal(a.person, 'A');
    assert.equal(b.person, 'B');
    assert.equal(aspect.type, findMajorAspect(a.longitude, b.longitude).type);
    assert.equal(aspect.orb, findMajorAspect(a.longitude, b.longitude).orb);
  }
  assert.ok(aspects.some(({ pointIds }) => pointIds.some((id) => id.endsWith('ascendant'))));
  assert.equal(overlays.length, 20);
  for (const { pointId, houseId } of overlays) {
    assert.notEqual(points.get(pointId).person, houses.get(houseId).person);
    assert.equal(points.get(pointId).sign, houses.get(houseId).sign);
  }
  assert.equal(result.status, 'ready');
  assert.equal(result.reading.scope, 'pair');
  assert.equal(Object.values(result.reading.qualityReview).filter(({ pass }) => pass).length, 6);
  for (const theme of result.reading.themes) {
    const fact = aspects.find(({ id }) => id === theme.focusId);
    assert.ok(fact.pointIds.every((id) => theme.evidenceReferences.includes(id)));
    assert.ok(theme.direction.length);
    assert.ok(theme.reflection.endsWith('?'));
  }
  assert.ok(highlights.length >= 2);
});

test('an unknown birth time withholds cross-chart aspects, overlays, and the uncertain person’s angles', async () => {
  for (const charts of [[first, { ...second, time: null }], [{ ...first, time: null }, second]]) {
    const comparison = await compareNatalCharts(charts);
    assert.equal(comparison.birthTimeKnown, false);
    assert.deepEqual(comparison.aspects, []);
    assert.deepEqual(comparison.overlays, []);
    assert.equal(comparison.result.status, 'limited');
    const unknown = comparison.profiles.find(({ birthTimeKnown }) => !birthTimeKnown);
    assert.ok(unknown.points.length);
    assert.ok(unknown.points.every(({ degree, kind }) => degree === undefined && kind === 'placement'));
  }
});

test('manual time zones support aspects and only overlay into confirmed houses', async () => {
  const comparison = await compareNatalCharts([first, { date: second.date, time: second.time, timeZone: second.timeZone }]);
  assert.ok(comparison.aspects.length);
  assert.equal(comparison.overlays.length, 10);
  assert.ok(comparison.overlays.every(({ pointId, houseId }) => pointId.startsWith('B-') && houseId.startsWith('A-')));
});

async function request(body, method = 'POST') {
  const response = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    end(value) { this.body = JSON.parse(value); },
  };
  await handler({ method, headers: { 'content-type': 'application/json' }, body }, response);
  return response;
}

test('the synastry endpoint requires permission for personal data and keeps inputs and critique out of the response', async () => {
  assert.equal((await request({ first, second })).statusCode, 400);
  assert.equal((await request({ example: true, first })).statusCode, 400);
  assert.equal((await request({}, 'GET')).statusCode, 405);
  const invalid = await request({ first, second: { ...second, time: '25:00' }, consent: true });
  assert.equal(invalid.statusCode, 400);
  assert.match(invalid.body.message, /Person B/);
  const response = await request({ first, second, consent: true, journal: 'private' });
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.equal(response.body.result.reading.qualityReview, undefined);
  const payload = JSON.stringify(response.body);
  for (const value of [first.date, second.date, second.timeZone, 'private']) assert.ok(!payload.includes(value));
  const sample = await request({ example: true });
  assert.equal(sample.statusCode, 200);
  assert.equal(sample.body.example, true);
});
