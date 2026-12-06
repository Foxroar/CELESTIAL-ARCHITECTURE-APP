import { BirthInputError, calculateNatalChart, findMajorAspect } from './natal-chart.js';
import { roles } from './pattern-reading.js';
import { synthesize, validateThemes } from './interpretation.js';

const personal = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant', 'Midheaven']);
const role = { ...roles, Ascendant: 'how a person enters an encounter', Midheaven: 'public responsibilities and direction' };
const contacts = {
  conjunction: {
    lens: 'move together quickly',
    gift: 'Recognizing the shared impulse can help you start from common ground.',
    shadow: 'Agreement can feel so immediate that a difference goes unspoken.',
    blindSpot: 'A similar response may serve a different need for each person.',
    alchemy: 'Make room for each meaning before deciding to act together.',
    direction: 'Before a shared decision, state what you each want from it in one sentence.',
    reflection: 'Where do you welcome a similar response, and where would a little more distinction help?',
  },
  sextile: {
    lens: 'give each other a practical opening',
    gift: 'One person’s approach may invite an option that is easier to try together.',
    shadow: 'A useful possibility may go unspoken if both wait for the other person to name it.',
    blindSpot: 'Ease in imagining an option tells you little about whether both want to pursue it.',
    alchemy: 'Turn a possible opening into an invitation either person can decline.',
    direction: 'Offer one small collaboration and ask what would make it worth trying for each of you.',
    reflection: 'What possibility tends to appear when these two concerns meet?',
  },
  square: {
    lens: 'call for different responses at the same moment',
    gift: 'The friction can make a real tradeoff visible while there is still room to respond.',
    shadow: 'If each person pushes for an immediate answer, the exchange may turn into a contest over whose concern gets heard.',
    blindSpot: 'The pace of the exchange may be part of the friction.',
    alchemy: 'Slow the conversation enough to hear both concerns before trying a shared response.',
    direction: 'Take turns naming the concern underneath a disagreement. Pick one reversible step and check in later.',
    reflection: 'When does the difference help you see more, and when does it make it harder to listen?',
  },
  trine: {
    lens: 'support each other with little effort',
    gift: 'A familiar rhythm can make it easier to respond to each other generously.',
    shadow: 'A response that usually works may become a substitute for asking what is needed today.',
    blindSpot: 'Comfort can make quieter differences easy to miss.',
    alchemy: 'Use the ease to invite something you have not talked through together.',
    direction: 'Notice a moment of ease and ask what made it feel supportive for each of you.',
    reflection: 'What helps this ease stay responsive when one of you needs something different?',
  },
  opposition: {
    lens: 'bring two sides of a shared situation into view',
    gift: 'Each perspective can help the other recognize a concern that deserves attention.',
    shadow: 'You might get used to taking opposite positions and miss the times when either of you would choose differently.',
    blindSpot: 'A familiar division can hide the parts of each perspective you both share.',
    alchemy: 'Try describing what makes the other side reasonable before looking for a bridge.',
    direction: 'For one low-stakes choice, each name a benefit of both options before deciding.',
    reflection: 'In which settings do these perspectives complement each other, and when do they pull apart?',
  },
};
const symbolism = [{
  id: 'traditional-synastry', label: 'Traditional synastry symbolism',
  description: 'Major aspects between two natal charts are interpreted as symbolic relationships between planetary functions.',
}];
const uncertainty = 'Treat this as a question for shared reflection. Each person can describe their own experience and decide what fits.';

function makeProfile(chart, person) {
  // Only transmit the chart facts needed for comparison. The time zone and UTC birth moment stay server-side.
  const withOwner = (fact) => ({
    ...fact, person, id: person + '-' + fact.id, label: person + ' · ' + fact.label,
  });
  return {
    person, birthTimeKnown: chart.birthTimeKnown, houseSystem: chart.houseSystem,
    points: chart.facts.filter(({ kind }) => kind === 'placement' || kind === 'angle').map(withOwner),
    houses: chart.facts.filter(({ kind }) => kind === 'house').map(withOwner),
  };
}

function displayName(point) {
  return point.body ?? (point.id.endsWith('-ascendant') ? 'Ascendant' : 'Midheaven');
}

function connect(a, b) {
  if (!Number.isFinite(a.longitude) || !Number.isFinite(b.longitude)) return [];
  const match = findMajorAspect(a.longitude, b.longitude);
  if (!match) return [];
  const bodies = [displayName(a), displayName(b)];
  return [{
    id: a.id + '--' + b.id, kind: 'cross-aspect', ...match, bodies, pointIds: [a.id, b.id],
    label: `A ${bodies[0]} ${match.type} B ${bodies[1]}`,
    description: `Calculated cross-chart separation of ${match.separation.toFixed(2)}° with a ${match.orb.toFixed(2)}° orb.`,
    requiresBirthTime: true,
  }];
}

function houseOverlays(visitor, host) {
  return visitor.points.filter(({ kind }) => kind === 'placement').flatMap((point) => {
    const house = host.houses.find(({ sign }) => sign === point.sign);
    return house ? [{ id: point.id + '--' + house.id, pointId: point.id, houseId: house.id,
      label: `${visitor.person} ${point.body} in ${host.person} House ${house.number}` }] : [];
  });
}

function interpretContact(aspect, points) {
  const [left, right] = aspect.bodies.map((body) => role[body]);
  const [a, b] = aspect.pointIds.map((id) => points.get(id));
  const prose = contacts[aspect.type];
  return {
    focusId: aspect.id, title: aspect.label,
    revelation: `${a.label} and ${b.label} form a ${aspect.type} within ${aspect.orb.toFixed(2)}° of exact. When ${left} meets ${right}, these concerns may ${prose.lens}.`,
    gift: prose.gift, shadow: prose.shadow, blindSpot: prose.blindSpot, alchemy: prose.alchemy,
    direction: [prose.direction], reflection: prose.reflection, uncertainty,
    evidenceReferences: [aspect.id, a.id, b.id, 'traditional-synastry'],
  };
}

function critiqueContacts({ themes, sources, gates }) {
  const byId = new Map(sources.map((source) => [source.id, source]));
  const valid = validateThemes(themes, sources, 'pair') && themes.every((theme) => {
    const aspect = byId.get(theme.focusId);
    return aspect?.pointIds?.length === 2 && aspect.pointIds[0].startsWith('A-') &&
      aspect.pointIds[1].startsWith('B-') && Object.hasOwn(contacts, aspect.type) &&
      JSON.stringify(theme) === JSON.stringify(interpretContact(aspect, byId));
  });
  const reasons = {
    depth: 'Describes the interaction of two specific chart functions and cites both endpoints.',
    candor: 'Names friction specific to the cross-chart aspect.',
    balance: 'Offers both a possibility for connection and a limiting expression.',
    illumination: 'Introduces another way to interpret a shared experience.',
    direction: 'Offers one optional action that either person can decline.',
    autonomy: 'Asks both people to assess their own experience.',
  };
  return Object.fromEntries(Object.keys(gates).map((key) =>
    [key, { pass: valid, reason: valid ? reasons[key] : 'The theme does not match a supported cross-chart contact.' }]));
}

export async function compareNatalCharts(inputs) {
  const charts = inputs.map((input, i) => {
    try {
      return calculateNatalChart(input);
    } catch (error) {
      if (error instanceof BirthInputError) throw new BirthInputError(`Person ${i === 0 ? 'A' : 'B'}. ${error.message}`);
      throw error;
    }
  });
  const [a, b] = charts.map((chart, i) => makeProfile(chart, i === 0 ? 'A' : 'B'));
  const birthTimeKnown = a.birthTimeKnown && b.birthTimeKnown;
  const aspects = a.points.flatMap((left) => b.points.flatMap((right) => connect(left, right)))
    .sort((left, right) => left.orb - right.orb);
  const overlays = birthTimeKnown ? [...houseOverlays(a, b), ...houseOverlays(b, a)] : [];
  // Prefer aspects to the luminaries, personal planets or angles in the opening reading.
  const personalAspects = aspects.filter(({ bodies }) => bodies.some((body) => personal.has(body)));
  const candidates = personalAspects.length ? personalAspects : aspects;
  const supportive = candidates.find(({ type }) => type === 'sextile' || type === 'trine');
  const friction = candidates.find(({ type }) => type === 'square' || type === 'opposition');
  const highlights = [...new Set([candidates[0], supportive, friction].filter(Boolean))].map(({ id }) => id);
  const points = [...a.points, ...b.points];
  const result = aspects.length
    ? await synthesize({
        scope: 'pair', chart: { version: charts[0].version, birthTimeKnown, facts: [...points, ...aspects] },
        symbolism,
        generate: async ({ sources }) => {
          const byId = new Map(sources.map((source) => [source.id, source]));
          return aspects.map(({ id }) => interpretContact(byId.get(id), byId));
        },
        critique: critiqueContacts,
      })
    : { status: 'limited', message: birthTimeKnown
      ? 'No cross-chart aspects fall within the selected major-aspect orbs.'
      : 'One or both birth times are unknown. You can compare the available natal placements below.' };
  return {
    profiles: [a, b], aspects, overlays, highlights, birthTimeKnown, result,
    aspectOrbs: charts[0].calculation.aspectOrbs,
  };
}
