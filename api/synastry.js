import { json, readJson } from '../lib/json-request.js';
import { BirthInputError } from '../lib/natal-chart.js';
import { compareNatalCharts } from '../lib/synastry.js';

const samples = [
  { date: '2000-01-01', time: '12:00', timeZone: 'UTC', coordinates: { latitude: 51.4779, longitude: 0 } },
  { date: '1996-04-18', time: '08:20', timeZone: 'America/Toronto', coordinates: { latitude: 43.6532, longitude: -79.3832 } },
];

export default async function handler(req, res) {
  const input = await readJson(req, res);
  if (input === undefined) return;
  const example = input?.example === true && Object.keys(input).length === 1;
  if (!example && (input?.consent !== true || !input?.first || !input?.second)) {
    return json(res, 400, { message: 'Both birth profiles and permission to use the second person’s details are required.' });
  }
  try {
    const comparison = await compareNatalCharts(example ? samples : [input.first, input.second]);
    if (comparison.result.status === 'ready') delete comparison.result.reading.qualityReview;
    return json(res, 200, { ...comparison, example });
  } catch (error) {
    if (error instanceof BirthInputError) return json(res, 400, { message: error.message });
    return json(res, 500, { message: 'The comparison could not be calculated. Please try again.' });
  }
}
