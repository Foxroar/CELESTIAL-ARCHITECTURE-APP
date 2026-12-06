import { projectLongitude } from './chronosphere.js';

const colors = { A: '#f3ce90', B: '#9de5e9' };
const view = { rotation: 0, tilt: 0 };

function paintWheel(canvas, profiles, aspect) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.hidden = true;
    return;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const endpoints = new Map();
  for (const profile of profiles) {
    const radius = profile.person === 'A' ? 238 : 168;
    ctx.beginPath();
    ctx.arc(300, 300, radius, 0, Math.PI * 2);
    ctx.strokeStyle = colors[profile.person] + '7c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (const point of profile.points) {
      const { x, y } = projectLongitude(point.longitude, radius, view);
      endpoints.set(point.id, { x, y, color: colors[profile.person], point, radius });
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = colors[profile.person] + 'a0';
      ctx.fill();
    }
  }
  if (!aspect) return;
  const [a, b] = aspect.pointIds.map((id) => endpoints.get(id));
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = '#f7e2ab';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const [endpoint, body] of [[a, aspect.bodies[0]], [b, aspect.bodies[1]]]) {
    const { x, y, color, point, radius } = endpoint;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    const label = projectLongitude(point.longitude, radius + 22, view);
    ctx.font = '600 18px system-ui';
    ctx.textAlign = label.x > 300 ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0c1022';
    ctx.strokeText(point.person + ' ' + body, label.x, label.y);
    ctx.fillText(point.person + ' ' + body, label.x, label.y);
  }
}

function renderProfile(element, profile) {
  const details = element('details');
  const list = element('ul');
  for (const point of profile.points) {
    const label = point.label.replace(/^[AB] · /, '');
    const minutes = point.degree === undefined ? null : Math.floor(point.degree * 60);
    const degree = minutes === null ? '' : ` · ${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`;
    list.append(element('li', label + degree + (point.house ? ' · House ' + point.house : '')));
  }
  details.append(element('summary', 'Person ' + profile.person + ' · Natal placements'),
    element('p', !profile.birthTimeKnown ? 'Birth time unknown. This profile shows stable signs across the local birth date.'
      : profile.houseSystem ? 'Tropical placements and Whole Sign houses.' : 'Tropical placements. Houses require confirmed birthplace coordinates.'),
    list);
  return details;
}

export function renderConvergence(root, comparison, element) {
  const { profiles, aspects, overlays, highlights, result, birthTimeKnown, aspectOrbs, example } = comparison;
  const heading = element('h3', example ? 'Sample synastry' : 'Your synastry reading', { tabindex: '-1' });
  const context = element('p', 'The comparison uses tropical positions. Each reading offers questions for reflection, and both people decide what fits.');
  root.replaceChildren(heading, context);
  if (result.status !== 'ready') {
    root.append(element('p', result.message));
  }
  if (aspects.length) {
    const layout = element('div', undefined, { class: 'convergence-chart' });
    const figure = element('figure', undefined, { class: 'convergence-wheel' });
    const canvas = element('canvas', undefined, { width: '600', height: '600', role: 'img' });
    figure.append(canvas, element('figcaption', 'Person A · outer gold ring   /   Person B · inner cyan ring'));
    const panel = element('div', undefined, { class: 'panel convergence-contact' });
    const select = element('select', undefined, { id: 'convergence-contact' });
    const highlighted = element('optgroup', undefined, { label: 'Start here' });
    const others = element('optgroup', undefined, { label: 'Other major aspects' });
    const byId = new Map(aspects.map((aspect) => [aspect.id, aspect]));
    const option = (aspect) => element('option', aspect.label + ' · ' + aspect.orb.toFixed(2) + '°', { value: aspect.id });
    for (const id of highlights) highlighted.append(option(byId.get(id)));
    for (const aspect of aspects) if (!highlights.includes(aspect.id)) others.append(option(aspect));
    select.append(highlighted);
    if (others.children.length) select.append(others);
    const reading = element('div', undefined, { 'aria-live': 'polite' });

    function selectContact() {
      const aspect = byId.get(select.value);
      if (!aspect) return;
      canvas.setAttribute('aria-label', aspect.label + ' · ' + aspect.orb.toFixed(2) + '° orb');
      paintWheel(canvas, profiles, aspect);
      const theme = result.status === 'ready' && result.reading.themes.find(({ focusId }) => focusId === aspect.id);
      reading.replaceChildren(element('h4', aspect.label), element('p', aspect.description));
      if (!theme) return;
      reading.append(element('p', theme.revelation));
      const details = element('details');
      details.append(element('summary', 'Strengths, tensions, and a practice'));
      for (const [title, value] of [
        ['Gift', theme.gift], ['Shadow', theme.shadow], ['Blind spot', theme.blindSpot],
        ['Alchemy', theme.alchemy], ['Direction', theme.direction.join(' ')], ['Reflection', theme.reflection],
      ]) details.append(element('h4', title), element('p', value));
      details.append(element('p', theme.uncertainty));
      reading.append(details);
    }

    select.addEventListener('change', selectContact);
    panel.append(element('label', 'Explore a cross-chart aspect', { for: select.id }), select, reading);
    layout.append(figure, panel);
    root.append(layout);
    selectContact();
  }
  const reference = element('div', undefined, { class: 'panel convergence-reference' });
  reference.append(...profiles.map((profile) => renderProfile(element, profile)));
  const overlayDetails = element('details');
  overlayDetails.append(element('summary', 'Whole Sign house overlays'));
  if (overlays.length) {
    const list = element('ul');
    for (const overlay of overlays) list.append(element('li', overlay.label));
    overlayDetails.append(element('p', 'Each overlay places one person’s planet in the other person’s natal house.'), list);
    if (profiles.some(({ houseSystem }) => !houseSystem)) {
      overlayDetails.append(element('p', 'Overlays are shown for the chart with confirmed houses.'));
    }
  } else {
    overlayDetails.append(element('p', birthTimeKnown
      ? 'House overlays need confirmed birthplace coordinates for at least one chart.'
      : 'House overlays are unavailable when either birth time is unknown.'));
  }
  reference.append(overlayDetails);
  const settings = element('details');
  settings.append(element('summary', 'Aspect settings'),
    element('p', 'Maximum orbs · ' + Object.entries(aspectOrbs).map(([type, orb]) => type + ' ' + orb + '°').join(' · ')));
  reference.append(settings);
  root.append(reference);
  return heading;
}
