import { portraitInfluences, drawCelestialPortrait } from './celestial-portrait.js';
import { bindBirthDate } from './birth-date.js';
import { bindBirthplaceSuggestions } from './birthplace.js';
import { mountChronosphere } from './chronosphere.js';
import { renderConvergence } from './convergence.js';

const $ = (selector) => document.querySelector(selector);
function element(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const viewport = $('#content');
const workspacePanels = [...viewport.querySelectorAll('[data-workspace]')];
const workspaceLinks = [...document.querySelectorAll('.workspace-nav a, .wordmark')];
const routes = {
  '#entrance': ['entrance', '#entrance-title'],
  '#birth-details': ['entrance', '#birth-details-title'],
  '#natal-chart': ['natal-chart', '#natal-title'],
  '#chronosphere': ['natal-chart', '#chronosphere-title'],
  '#natal-reading': ['natal-reading', '#natal-reading-title'],
  '#natal-placements': ['natal-reading', '#natal-placements'],
  '#forge': ['forge', '#forge-title'],
  '#garden': ['garden', '#garden-title'],
  '#convergence': ['convergence', '#convergence-title'],
  '#convergence-birth': ['entrance', '#birth-details-title'],
};
let activeRoute;

function showWorkspace(hash, { focus = true } = {}) {
  let route = Object.hasOwn(routes, hash) ? hash : '#entrance';
  if (route === '#convergence-birth' && !canEnterSecondProfile()) {
    route = '#convergence';
    window.history.replaceState(null, '', route);
  }
  setSecondProfileMode(route === '#convergence-birth');
  const [workspace, heading] = routes[route];
  if (activeRoute !== route) viewport.scrollTop = 0;
  activeRoute = route;
  viewport.dataset.view = route.slice(1);
  for (const panel of workspacePanels) panel.hidden = panel.dataset.workspace !== workspace;
  const activeLink = {
    '#chronosphere': '#natal-chart', '#natal-placements': '#natal-reading', '#convergence-birth': '#convergence',
  }[route] ?? route;
  for (const link of workspaceLinks) {
    if (link.hash === activeLink) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (focus) {
    const target = $(heading);
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    if (route === '#natal-placements') target.scrollIntoView?.({ block: 'nearest' });
  }
}

function navigateWorkspace(hash) {
  if (window.location.hash !== hash) window.history.pushState(null, '', hash);
  showWorkspace(hash);
}

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.('a[href^="#"]');
  if (!link) return;
  if (link.hash === '#content') {
    event.preventDefault();
    viewport.focus({ preventScroll: true });
  } else if (Object.hasOwn(routes, link.hash)) {
    event.preventDefault();
    navigateWorkspace(link.hash);
  }
});
window.addEventListener('hashchange', () => showWorkspace(window.location.hash));
document.body.classList.add('workspace-app');

const themePanel = $('#theme');
const compassPreferences = $('#compass-preferences');
const compassFocus = $('#compass-focus');
const compassDepth = $('#compass-depth');
const controls = [...document.querySelectorAll('[data-state]')];
const compassGeometry = $('.compass-geometry');
const perspectives = {
  strength: ['Gift', 'gift', 'Strength: an upright triangle.'],
  shadow: ['Shadow', 'shadow', 'Shadow: the same triangle inverted.'],
  integration: ['Alchemy', 'alchemy', 'Integration: the upright and inverted triangles interlock into one illuminated form.'],
};
let illustration;
let natalCompass;
const portraitPanels = new Map();
let illustrationError;
let perspective = 'strength';

function createPortraitPanel(reading, theme) {
  const influences = portraitInfluences(reading, theme);
  if (!influences.some(({ sign }) => sign)) return null;
  const panel = element('section', undefined, { class: 'portrait-offer', 'aria-label': 'Celestial Portrait' });
  const generate = element('button', 'Generate Celestial Portrait', { type: 'button' });
  const result = element('div', undefined, { class: 'portrait-result' });
  const feedback = element('p', '', { role: 'status' });
  panel.append(element('h3', 'Celestial Portrait'),
    element('p', 'Turn the chart influences used in this reading into a symbolic landscape.'), generate, feedback, result);
  generate.addEventListener('click', () => {
    const canvas = element('canvas', undefined, { width: '960', height: '720', role: 'img' });
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      feedback.textContent = 'This browser could not render the portrait.';
      return;
    }
    const { focal, element: chartElement, motif } = drawCelestialPortrait(ctx, influences, canvas.width, canvas.height);
    canvas.setAttribute('aria-label', 'Stylized celestial landscape with ' + motif + ', inspired by ' + focal.label + '.');
    const sources = element('ul');
    sources.append(element('li', focal.label + ' · the traditional ' + chartElement.toLowerCase() + ' element inspires the palette and ' + motif + '.'));
    for (const fact of influences.filter((item) => item !== focal)) {
      sources.append(element('li', fact.label + (fact.bodies ? ' · illuminated connection.' : ' · secondary light marker.')));
    }
    const saveImage = element('button', 'Download portrait', { type: 'button' });
    saveImage.addEventListener('click', () => {
      canvas.toBlob((blob) => {
        if (!blob || !result.isConnected) return;
        const url = URL.createObjectURL(blob);
        element('a', undefined, { href: url, download: 'celestial-portrait.png' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }, 'image/png');
    });
    result.replaceChildren(canvas, element('h4', 'Chart influences'), sources,
      element('p', 'This is an artistic interpretation of the chart influences.'), saveImage);
    generate.hidden = true;
    feedback.textContent = 'Your Celestial Portrait is ready.';
  });
  return panel;
}

function renderCompass() {
  const reading = natalCompass?.reading ?? illustration;
  if (!reading) {
    if (illustrationError) {
      const retry = element('button', 'Try again', { type: 'button' });
      retry.addEventListener('click', loadCompass);
      themePanel.replaceChildren(element('p', illustrationError), retry);
    } else themePanel.replaceChildren(element('p', 'Opening the illustration…'));
    return;
  }
  const theme = natalCompass
    ? reading.themes.find(({ focusId }) => focusId === compassFocus.value) ?? reading.themes[0]
    : reading.themes[0];
  const full = natalCompass && compassDepth.value === 'full';
  const [label, field] = perspectives[perspective];
  const details = element('details');
  details.append(element('summary', full ? 'Sources' : 'Full interpretation and sources'));
  const sections = [];
  for (const [name, key] of [
    ['Revelation', 'revelation'], ['Gift', 'gift'], ['Shadow', 'shadow'],
    ['Blind spot', 'blindSpot'], ['Alchemy', 'alchemy'], ['Reflection', 'reflection'],
  ]) {
    sections.push(element('h4', name), element('p', theme[key]));
  }
  sections.push(element('h4', 'Direction'), ...theme.direction.map((action) => element('p', action)));
  if (!full) details.append(...sections);
  const sources = reading.sourceReferences.filter((source) => theme.evidenceReferences.includes(source.id));
  details.append(element('h3', 'Sources'));
  for (const source of sources) {
    const entry = element('p', source.label + '. ' + source.description);
    if (source.url) entry.append(' ', element('a', 'Read the reference', { href: source.url }));
    details.append(entry);
  }
  details.append(element('p', theme.uncertainty));
  const takeAction = element('button', 'Use this practice in The Garden', { type: 'button' });
  takeAction.addEventListener('click', () => {
    const input = $('#practice-text');
    if (input.disabled) {
      navigateWorkspace('#garden');
      return;
    }
    if (input.value.trim() && !window.confirm('Replace the practice draft with this suggestion?')) return;
    resetForm($('#practice'));
    $('#category').value = 'Creative experiment';
    input.value = theme.direction[0];
    navigateWorkspace('#garden');
    input.focus();
  });
  themePanel.replaceChildren(
    element('p', natalCompass ? (natalCompass.example ? 'Sample natal reading' : 'Your natal reading') : 'Illustrative reading',
      { class: 'eyebrow' }), element('h3', theme.title),
    element('p', reading.uncertainty + ' Astrology is a symbolic tradition. It has no scientific validation for determining personality or predicting events.'),
    ...(full ? sections : [element('h4', label), element('p', theme[field]), element('p', theme.direction[0])]),
    takeAction, details,
  );
  themePanel.setAttribute('aria-label', natalCompass ? 'Natal interpretation' : 'Illustrative interpretation');
  if (natalCompass) {
    if (!portraitPanels.has(theme.focusId)) portraitPanels.set(theme.focusId, createPortraitPanel(reading, theme));
    const portraitPanel = portraitPanels.get(theme.focusId);
    if (portraitPanel) themePanel.append(portraitPanel);
  } else {
    themePanel.append(element('a', 'Read your chart in the Compass', { href: '#birth-details', class: 'compass-birth-link' }));
  }
}

compassFocus.addEventListener('change', renderCompass);
compassDepth.addEventListener('change', renderCompass);

function selectCompassFocus(id) {
  if (!natalCompass?.reading.themes.some(({ focusId }) => focusId === id)) return;
  compassFocus.value = id;
  renderCompass();
}

for (const button of controls) {
  button.addEventListener('click', () => {
    perspective = button.dataset.state;
    compassGeometry.dataset.perspective = perspective;
    compassGeometry.setAttribute('aria-label', perspectives[perspective][2]);
    for (const control of controls) control.setAttribute('aria-pressed', String(control === button));
    renderCompass();
  });
}
async function loadCompass() {
  illustrationError = undefined;
  try {
    const response = await fetch('/api/reading');
    if (!response.ok) throw new Error('Unavailable');
    const result = await response.json();
    if (result.status === 'ready') illustration = result.reading;
    else illustrationError = result.message;
  } catch {
    illustrationError = 'The illustration could not be loaded.';
  }
  renderCompass();
}

const categories = [
  'Reflection practice', 'Creative experiment', 'Communication exercise',
  'Boundary', 'Habit exploration', 'Achievable action',
];
const statuses = ['Planned', 'Attempted', 'Revised', 'Completed'];
const key = 'celestial-architecture/garden/v1';
const status = $('#garden-status');
const practice = $('#practice');
const journal = $('#journal');
let entries = [];
let storageAvailable = true;

for (const category of categories) $('#category').append(element('option', category));
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(saved) || saved.some((entry) => !entry || typeof entry.id !== 'string' ||
    typeof entry.text !== 'string' || !['practice', 'journal'].includes(entry.type) ||
    (entry.type === 'practice' && (!categories.includes(entry.category) || !statuses.includes(entry.status))))) {
    throw new Error('Invalid entries');
  }
  entries = saved;
} catch {
  storageAvailable = false;
  status.textContent = 'Saved entries could not be opened. Changes are disabled to preserve any existing data.';
  for (const form of [practice, journal]) {
    for (const control of form.elements) control.disabled = true;
  }
}

function save(next, message, focusId) {
  if (!storageAvailable) return false;
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    status.textContent = 'Changes could not be saved. Check browser storage and try again.';
    return false;
  }
  entries = next;
  renderEntries(focusId);
  status.textContent = message;
  return true;
}

function resetForm(form) {
  form.reset();
  delete form.dataset.editing;
  form.querySelector('[type="submit"]').textContent = form === practice ? 'Save practice' : 'Save reflection';
}

for (const form of [practice, journal]) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = form.elements.text.value.trim();
    if (!text) {
      status.textContent = 'Enter a practice or reflection before saving.';
      return;
    }
    const current = entries.find(({ id }) => id === form.dataset.editing);
    const type = form === practice ? 'practice' : 'journal';
    const entry = { id: current?.id ?? crypto.randomUUID(), type, text };
    if (type === 'practice') {
      entry.category = form.elements.category.value;
      entry.status = current ? 'Revised' : 'Planned';
    }
    const next = current ? entries.map((item) => item.id === entry.id ? entry : item) : [entry, ...entries];
    if (save(next, current ? 'Changes saved.' : 'Entry saved.')) resetForm(form);
  });
}
$('#reset-practice').addEventListener('click', () => resetForm(practice));
$('#reset-journal').addEventListener('click', () => resetForm(journal));

function renderEntries(focusId) {
  const list = $('#entries');
  const geometry = $('#path-geometry');
  list.replaceChildren();
  geometry.replaceChildren(...entries.slice(0, 12).map(() => element('i')));
  $('#export').disabled = entries.length === 0;
  if (!entries.length) list.append(element('p', 'Your saved entries will appear here.'));
  for (const entry of entries) {
    const card = element('article', undefined, { class: 'panel entry' });
    const actions = element('div', undefined, { class: 'entry-actions' });
    const isPractice = entry.type === 'practice';
    const edit = element('button', 'Edit', { type: 'button' });
    const remove = element('button', 'Delete', { type: 'button' });
    edit.addEventListener('click', () => {
      const form = isPractice ? practice : journal;
      if (form.elements.text.value.trim() && !window.confirm('Replace the current draft with this entry?')) return;
      form.dataset.editing = entry.id;
      if (isPractice) form.elements.category.value = entry.category;
      form.elements.text.value = entry.text;
      form.querySelector('[type="submit"]').textContent = 'Save changes';
      form.elements.text.focus();
    });
    remove.addEventListener('click', () => {
      if (!window.confirm('Delete this entry from this browser?')) return;
      if (!save(entries.filter(({ id }) => id !== entry.id), 'Entry deleted.')) return;
      const form = isPractice ? practice : journal;
      if (form.dataset.editing === entry.id) resetForm(form);
      form.elements.text.focus({ preventScroll: true });
    });
    if (isPractice) {
      const select = element('select', undefined, { 'aria-label': 'Practice status' });
      for (const item of statuses) select.append(element('option', item));
      select.value = entry.status;
      select.addEventListener('change', () => {
        const next = entries.map((item) => item.id === entry.id ? { ...item, status: select.value } : item);
        if (!save(next, 'Practice status saved.', entry.id)) select.value = entry.status;
      });
      actions.append(select);
      if (entry.id === focusId) queueMicrotask(() => select.focus({ preventScroll: true }));
    }
    actions.append(edit, remove);
    card.append(element('h3', isPractice ? entry.category : 'Reflection'), element('p', entry.text), actions);
    list.append(card);
  }
}

$('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' }));
  const download = element('a', undefined, { href: url, download: 'celestial-architecture-garden.json' });
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = 'Garden export requested.';
});
const birthForm = $('#birth-form');
const birthDate = $('#birth-date');
const birthCalendar = bindBirthDate($('#birth-calendar'), birthDate);
const birthTime = $('#birth-time');
const birthHour = $('#birth-hour');
const birthMinute = $('#birth-minute');
const birthPeriods = [...document.querySelectorAll('input[name="birth-period"]')];
const birthTimeError = $('#birth-time-error');
const unknownBirthTime = $('#birth-time-unknown');
const birthPlace = $('#birth-place');
const relicStage = $('.relic-stage');
const relicOpen = $('#relic-open');
const relicBody = $('.relic-body');
const birthSteps = [...birthForm.querySelectorAll('[data-birth-face]')];
const turnButtons = [...birthForm.querySelectorAll('[data-birth-turn]')];
const nextButtons = [...birthForm.querySelectorAll('[data-birth-next]')];
const birthFields = [birthDate, birthTime, birthPlace];
const orientations = [[0, 0], [-90, 0], [0, -90], [0, 90]];
const useZone = $('#birth-use-zone');
const manualZone = $('#birth-manual-zone');
const zoneInput = $('#birth-zone');
const calculate = $('#birth-submit');
const birthStatus = $('#birth-status');
const sampleButtons = [...document.querySelectorAll('[data-chart-sample]')];
const sampleStatuses = [...document.querySelectorAll('[data-sample-status]')];

function setSampleState({ busy = false, message = '' } = {}) {
  for (const button of sampleButtons) button.disabled = busy;
  for (const status of sampleStatuses) status.textContent = message;
}

function setChartReady(ready) {
  for (const element of document.querySelectorAll('[data-chart-empty]')) element.hidden = ready;
  $('#chart-reading-action').hidden = !ready;
  $('#natal-results').hidden = !ready;
}
let activeBirthRequest;
let sampleRequest;
let disposeChronosphere;
let currentFace = 0;
let openFace = null;
let selectedPlace;
let primaryInput;
let primaryForm;
let pairSampleRequest;
const pairPermission = $('#convergence-permission');
const pairStatus = $('#convergence-status');
const pairResult = $('#convergence-result');
const pairStart = $('#convergence-add-second');
const pairSample = $('#convergence-sample');

function canEnterSecondProfile() {
  return Boolean(primaryInput && pairPermission.checked);
}

function updateConvergenceIntake() {
  $('#convergence-primary').textContent = primaryInput
    ? 'Your natal chart is ready as Person A.' : 'Calculate your natal chart to use it as Person A.';
  $('#convergence-add-primary').hidden = Boolean(primaryInput);
  $('#convergence-consent').hidden = !primaryInput;
  pairStart.disabled = !canEnterSecondProfile();
}

function clearComparison({ resetPermission = true } = {}) {
  pairSampleRequest?.abort();
  pairSampleRequest = undefined;
  pairSample.disabled = false;
  if (resetPermission) pairPermission.checked = false;
  pairStatus.textContent = '';
  pairResult.replaceChildren();
  $('#convergence-intake').hidden = false;
  $('#convergence-clear').hidden = true;
  updateConvergenceIntake();
}

function setSecondProfileMode(enabled) {
  if (enabled === Boolean(primaryForm)) return;
  if (enabled) {
    primaryForm = {
      date: birthDate.value, hour: birthHour.value, minute: birthMinute.value, period: chosenPeriod(),
      unknown: unknownBirthTime.checked, place: birthPlace.value, selectedPlace, manual: !manualZone.hidden,
      zone: zoneInput.value, currentFace, open: openFace !== null,
    };
  }
  clearBirthForm();
  if (!enabled) {
    const saved = primaryForm;
    primaryForm = undefined;
    birthDate.value = saved.date;
    birthHour.value = saved.hour;
    birthMinute.value = saved.minute;
    for (const period of birthPeriods) period.checked = period.value === saved.period;
    unknownBirthTime.checked = saved.unknown;
    birthPlace.value = saved.place;
    selectedPlace = saved.selectedPlace;
    setManualZone(saved.manual);
    zoneInput.value = saved.zone;
    birthCalendar.reset();
    syncBirthTime();
    if (saved.currentFace === 3 && primaryInput) updateBirthReview(primaryInput.timeZone);
    showBirthFace(saved.currentFace, { open: saved.open });
    pairPermission.checked = false;
    updateConvergenceIntake();
  }
  $('#birth-details-title').textContent = enabled ? 'Person B’s birth details' : 'Your birth details';
  $('#comparison-entry-note').hidden = !enabled;
  calculate.textContent = enabled ? 'Compare the charts' : 'Calculate natal chart';
}

function presentComparison(comparison) {
  pairStatus.textContent = '';
  $('#convergence-intake').hidden = true;
  $('#convergence-clear').hidden = false;
  return renderConvergence(pairResult, comparison, element);
}

pairPermission.addEventListener('change', updateConvergenceIntake);
pairStart.addEventListener('click', () => {
  if (!canEnterSecondProfile()) return;
  clearComparison({ resetPermission: false });
  navigateWorkspace('#convergence-birth');
});
$('#convergence-clear').addEventListener('click', () => {
  clearComparison();
  $('#convergence-title').focus({ preventScroll: true });
});
pairSample.addEventListener('click', async () => {
  const controller = new AbortController();
  pairSampleRequest = controller;
  pairSample.disabled = true;
  pairStatus.textContent = 'Calculating sample synastry…';
  try {
    const comparison = await postBirth('/api/synastry', { example: true }, controller.signal);
    if (!controller.signal.aborted) {
      const heading = presentComparison(comparison);
      if (activeRoute === '#convergence') heading.focus({ preventScroll: true });
    }
  } catch (error) {
    if (!controller.signal.aborted) pairStatus.textContent = error.message;
  } finally {
    if (pairSampleRequest === controller) {
      pairSampleRequest = undefined;
      pairSample.disabled = false;
    }
  }
});

function showBirthFace(index, { open = true } = {}) {
  if (index !== 2 || !open) placeSearch.hide();
  const [pitch, yaw] = orientations[index];
  currentFace = index;
  openFace = open ? index : null;
  $('#birth-privacy').hidden = !open;
  const face = birthSteps[index];
  const title = ['birth date', 'birth time', 'birthplace', 'birth details'][index];
  relicOpen.setAttribute('aria-label', (open ? 'Close ' : 'Open ') + title);
  relicOpen.setAttribute('aria-controls', face.id);
  relicOpen.setAttribute('aria-expanded', String(open));
  relicStage.toggleAttribute('data-open', open);
  relicStage.dataset.face = birthSteps[index].dataset.birthFace;
  relicBody.style.setProperty('--pitch', pitch + 'deg');
  relicBody.style.setProperty('--yaw', yaw + 'deg');
  birthSteps.forEach((step, i) => { step.hidden = i !== openFace; });
  turnButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === openFace)));
}

const validClockPart = (value, min, max) => /^\d{1,2}$/.test(value.trim()) && +value >= min && +value <= max;
const chosenPeriod = () => birthPeriods.find(({ checked }) => checked)?.value;
const padClockPart = (value) => String(Number(value)).padStart(2, '0');

function syncBirthTime() {
  const unknown = unknownBirthTime.checked;
  for (const field of [birthTime, birthHour, birthMinute, ...birthPeriods]) field.disabled = unknown;
  birthTime.required = !unknown;
  const period = chosenPeriod();
  const valid = validClockPart(birthHour.value, 1, 12) && validClockPart(birthMinute.value, 0, 59) && period;
  const hour = Number(birthHour.value) % 12 + (period === 'PM' ? 12 : 0);
  birthTime.value = !unknown && valid ? padClockPart(hour) + ':' + padClockPart(birthMinute.value) : '';
  birthTimeError.textContent = '';
}

function focusBirthField(index) {
  if (index === 0) return birthCalendar.focus();
  $(['', '#birth-time-heading', '#birth-place-heading', '#birth-review-title'][index]).focus({ preventScroll: true });
}

function toggleBirthFace(index) {
  const open = openFace !== index;
  showBirthFace(index, { open });
  if (open) focusBirthField(index);
}

function reportBirthTime() {
  let target;
  if (!validClockPart(birthHour.value, 1, 12)) {
    birthTimeError.textContent = 'Enter an hour from 1 to 12.';
    target = birthHour;
  } else if (!validClockPart(birthMinute.value, 0, 59)) {
    birthTimeError.textContent = 'Enter a minute from 00 to 59.';
    target = birthMinute;
  } else {
    birthTimeError.textContent = 'Choose AM or PM.';
    target = birthPeriods[0];
  }
  target.focus();
}

unknownBirthTime.addEventListener('change', syncBirthTime);

nextButtons.forEach((button, index) => {
  button.addEventListener('click', () => {
    if (index === 0 && !birthDate.validity.valid) {
      $('#birth-calendar [data-birth-selected]').textContent = 'Choose a birth date before continuing.';
      birthCalendar.focus();
      return;
    }
    if (index === 1 && !birthTime.validity.valid) {
      reportBirthTime();
      return;
    }
    showBirthFace(index + 1);
    focusBirthField(index + 1);
  });
});
turnButtons.forEach((button, index) => {
  button.addEventListener('click', () => toggleBirthFace(index));
});

function updateBirthReview(timeZone) {
  const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' });
  $('#review-date').textContent = formatDate.format(birthDate.valueAsDate);
  $('#review-time').textContent = unknownBirthTime.checked
    ? 'Unknown'
    : Number(birthHour.value) + ':' + padClockPart(birthMinute.value) + ' ' + chosenPeriod();
  $('#review-place').textContent = manualZone.hidden ? selectedPlace.label : (birthPlace.value.trim() || timeZone);
  showBirthFace(3);
}

function finishBirthRequest(controller) {
  if (activeBirthRequest !== controller) return;
  activeBirthRequest = undefined;
  calculate.disabled = false;
}

function cancelBirthRequest() {
  if (activeBirthRequest) {
    activeBirthRequest.abort();
    finishBirthRequest(activeBirthRequest);
  }
}

function clearChart() {
  primaryInput = undefined;
  clearComparison();
  sampleRequest?.abort();
  sampleRequest = undefined;
  setSampleState();
  disposeChronosphere?.();
  disposeChronosphere = undefined;
  if (natalCompass) {
    natalCompass = undefined;
    portraitPanels.clear();
    compassPreferences.hidden = true;
    renderCompass();
  }
  setChartReady(false);
  $('#natal-title').textContent = 'Your natal chart';
  $('#natal-reading-title').textContent = 'Your natal reading';
  $('#natal-interpretation').replaceChildren();
  $('#natal-placements').replaceChildren();
  $('#natal-summary').textContent = '';
}

const placeSearch = bindBirthplaceSuggestions({
  input: birthPlace,
  list: $('#birth-place-suggestions'),
  status: $('#birth-place-status'),
  lookup: (place, signal) => postBirth('/api/places', { place }, signal),
  onEdit: () => {
    selectedPlace = undefined;
    birthPlace.setCustomValidity('');
    cancelBirthRequest();
    if (!primaryForm) clearChart();
    birthStatus.textContent = '';
  },
  onSelect: (place) => {
    selectedPlace = place;
    birthPlace.setCustomValidity('');
    birthStatus.textContent = '';
  },
});

function resetBirthLookup() {
  cancelBirthRequest();
  placeSearch.reset();
  selectedPlace = undefined;
  setManualZone(false);
  zoneInput.value = '';
  birthStatus.textContent = '';
}

async function postBirth(path, data, signal) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.message ?? 'The service could not complete your request. Please try again.');
  }
  return result;
}

function startBirthRequest(message) {
  cancelBirthRequest();
  const controller = new AbortController();
  activeBirthRequest = controller;
  calculate.disabled = true;
  birthStatus.textContent = message;
  return controller;
}

function setManualZone(enabled) {
  manualZone.hidden = !enabled;
  useZone.setAttribute('aria-expanded', String(enabled));
  birthPlace.required = !enabled;
  zoneInput.required = enabled;
}

useZone.addEventListener('click', () => {
  cancelBirthRequest();
  if (!primaryForm) clearChart();
  setManualZone(manualZone.hidden);
  placeSearch.hide();
  birthStatus.textContent = '';
  (manualZone.hidden ? birthPlace : zoneInput).focus();
});

function openChartReading(theme) {
  const link = element('a', theme.title, { href: '#forge' });
  link.addEventListener('click', () => {
    compassDepth.value = 'full';
    selectCompassFocus(theme.focusId);
  });
  return link;
}

function traceChartFact(id) {
  const link = element('a', 'Trace in the Chronosphere', { href: '#chronosphere' });
  link.addEventListener('click', () => {
    const control = $('#chronosphere-point');
    control.value = id;
    control.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  return link;
}

function readingChapter(title, themes, { trace = false, preview = false } = {}) {
  const details = element('details');
  const list = element('ul');
  for (const theme of themes) {
    const item = element('li');
    item.append(openChartReading(theme));
    if (preview) item.append(element('p', theme.revelation));
    if (trace) item.append(' · ', traceChartFact(theme.focusId));
    list.append(item);
  }
  details.append(element('summary', title), list);
  return details;
}

function renderNatal({ chart, result }, { example = false } = {}) {
  $('#natal-title').textContent = example ? 'Sample natal chart' : 'Your natal chart';
  $('#natal-reading-title').textContent = example ? 'Sample natal reading' : 'Your natal reading';
  const placements = chart.facts.filter(({ kind }) => kind === 'placement');
  const aspects = chart.facts.filter(({ kind }) => kind === 'aspect').sort((a, b) => a.orb - b.orb);
  $('#natal-summary').textContent = chart.birthTimeKnown
    ? 'Tropical, geocentric positions calculated in ' + chart.timeZone + '. ' + (chart.houseSystem ? 'Houses use the Whole Sign system.' : 'Houses and angles need birthplace coordinates from a confirmed search match.')
    : 'Birth time is unknown. Only signs stable across the local day in ' + chart.timeZone + ' are shown. Exact degrees, aspects, houses and angles are omitted.';

  const data = $('#natal-placements');
  data.replaceChildren(element('h3', 'Calculated placements'));
  const list = element('dl', undefined, { class: 'natal-placement-list' });
  for (const { body, sign, degree, house } of placements) {
    const minutes = degree === undefined ? null : Math.floor(degree * 60);
    const position = minutes === null ? '' : ` · ${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`;
    const row = element('div');
    row.append(element('dt', body), element('dd', sign + position + (house ? ' · House ' + house : '')));
    list.append(row);
  }
  data.append(list);
  if (chart.calculation) {
    const { zodiac, frame, ephemeris, momentUtc, aspectOrbs } = chart.calculation;
    const settings = element('details');
    const boundaries = chart.facts.filter(({ degree }) => degree !== undefined && (degree <= 1 || degree >= 29));
    settings.append(
      element('summary', 'Calculation settings'),
      element('p', [zodiac, frame, chart.houseSystem, ephemeris].filter(Boolean).join(' · ')),
      element('p', momentUtc ? momentUtc.replace('T', ' ').replace(':00.000Z', ' UTC') + ' · ' + chart.timeZone
        : 'Local date window in ' + chart.timeZone),
      element('p', 'Calculation version ' + chart.version),
      element('p', 'Maximum orbs · ' + Object.entries(aspectOrbs).map(([type, orb]) => type + ' ' + orb + '°').join(' · ')),
    );
    if (boundaries.length) settings.append(element('p',
      'Within 1° of a sign boundary · ' + boundaries.map(({ label }) => label).join(', ') + '.'));
    data.append(settings);
  }
  if (aspects.length) {
    const detail = element('details');
    const aspectList = element('ul');
    for (const aspect of aspects) aspectList.append(element('li', aspect.label + ' · orb ' + aspect.orb.toFixed(2) + '°'));
    detail.append(element('summary', 'Major aspects'), aspectList);
    data.append(detail);
  }

  const synopsis = $('#natal-interpretation');
  synopsis.replaceChildren(element('h3', 'Natal reading'));
  synopsis.append(element('p', 'Astrology offers a symbolic lens for reflection. It has no scientific validation for determining personality or predicting events.'));
  if (result.status === 'ready') {
    natalCompass = { reading: result.reading, example };
    portraitPanels.clear();
    const themes = result.reading.themes;
    const patternThemes = themes.filter(({ focusLabel }) => focusLabel === 'Chart pattern');
    const placementThemes = themes.filter(({ focusId }) => focusId.startsWith('placement-'));
    const angleThemes = themes.filter(({ focusLabel }) => focusLabel === 'Chart angle');
    const houseThemes = themes.filter(({ focusLabel }) => focusLabel === 'Chart house');
    const aspectThemes = themes.filter(({ focusLabel }) => focusLabel === 'Major aspect');
    const lifeThemes = themes.filter(({ focusLabel }) => focusLabel === 'Life synthesis');
    const chapters = [
      ['Life synthesis', lifeThemes], ['Planetary placements', placementThemes],
      ['Chart angles', angleThemes], ['Chart houses', houseThemes], ['Major aspects', aspectThemes],
      ['Standout patterns', patternThemes],
    ];
    compassFocus.replaceChildren(...chapters.filter(([, entries]) => entries.length).map(([label, entries]) => {
      const group = element('optgroup', undefined, { label });
      for (const theme of entries) group.append(element('option', theme.title, { value: theme.focusId }));
      return group;
    }));
    const path = result.reading.path;
    const core = themes.find(({ focusId }) => focusId === path?.coreId) ??
      patternThemes[0] ?? lifeThemes[0] ?? placementThemes[0];
    const connection = aspectThemes.find(({ focusId }) => focusId === path?.connectionId);
    const integration = themes.find(({ focusId }) => focusId === path?.integrationId) ?? core;
    compassFocus.value = core.focusId;
    compassPreferences.hidden = false;
    renderCompass();

    const pathPanel = element('div', undefined, { class: 'reading-path' });
    const foundation = element('section');
    const coreFactId = core.focusId.startsWith('synthesis-') ? core.evidenceReferences.find((id) => id.startsWith('placement-')) : core.focusId;
    foundation.append(element('h4', 'Core pattern'), element('p', core.revelation),
      element('p', core.gift), element('p', core.shadow), openChartReading(core));
    if (coreFactId) foundation.append(' · ', traceChartFact(coreFactId));
    pathPanel.append(foundation);
    if (connection) {
      const evidence = element('section');
      evidence.append(element('h4', 'Chart connection'), element('p', connection.revelation),
        openChartReading(connection), ' · ', traceChartFact(connection.focusId));
      pathPanel.append(evidence);
    }
    const practice = element('section');
    practice.append(element('h4', 'Integration'), element('p', integration.reflection),
      element('p', integration.direction[0]), openChartReading(integration));
    pathPanel.append(practice);
    synopsis.append(pathPanel);

    for (const [label, entries] of chapters) {
      if (entries.length) synopsis.append(readingChapter(label, entries, {
        trace: label !== 'Life synthesis', preview: label === 'Life synthesis',
      }));
    }

    const practiceThemes = [...lifeThemes, ...patternThemes, ...placementThemes].slice(0, 5);
    const takeaways = element('details');
    takeaways.append(element('summary', 'Strengths, challenges, and questions'));
    for (const [title, key, entries] of [
      ['Strengths to build on', 'gift', practiceThemes],
      ['Challenges to work on', 'shadow', practiceThemes],
      ['Questions to reflect on', 'reflection', practiceThemes.slice(0, 3)],
    ]) {
      const list = element('ul');
      for (const theme of entries) {
        const item = element('li');
        item.append(theme[key] + ' ', openChartReading(theme));
        list.append(item);
      }
      takeaways.append(element('h4', title), list);
    }
    takeaways.append(element('h4', 'A practice for this week'), element('p', integration.direction[0]));
    synopsis.append(takeaways);
  } else {
    synopsis.append(element('p', result.message));
  }
  disposeChronosphere?.();
  disposeChronosphere = mountChronosphere($('#chronosphere'), chart, result, { onCompassFocus: selectCompassFocus });
  setChartReady(true);
  if (['#entrance', '#birth-details', '#natal-chart', '#chronosphere', '#natal-reading'].includes(activeRoute)) {
    navigateWorkspace(activeRoute === '#natal-reading' ? '#natal-reading' : '#natal-chart');
  }
}

async function openSampleChart() {
  cancelBirthRequest();
  clearChart();
  const controller = new AbortController();
  sampleRequest = controller;
  setSampleState({ busy: true, message: 'Opening the sample chart…' });
  try {
    const response = await postBirth('/api/natal', {
      date: '2000-01-01', time: '12:00', timeZone: 'UTC', coordinates: { latitude: 51.4779, longitude: 0 },
    }, controller.signal);
    if (controller.signal.aborted) return;
    renderNatal(response, { example: true });
    setSampleState();
  } catch (error) {
    if (!controller.signal.aborted) setSampleState({ message: error.message });
  } finally {
    if (sampleRequest === controller) {
      sampleRequest = undefined;
    }
  }
}
for (const button of sampleButtons) button.addEventListener('click', openSampleChart);

birthForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (openFace === null) return;
  if (currentFace < 2) {
    nextButtons[currentFace].click();
    return;
  }
  if (currentFace !== 2 || activeBirthRequest) return;

  const incomplete = birthFields.findIndex((field) => !field.validity.valid);
  if (incomplete >= 0) {
    showBirthFace(incomplete);
    if (incomplete === 0) {
      $('#birth-calendar [data-birth-selected]').textContent = 'Choose a birth date before calculating.';
      birthCalendar.focus();
    } else if (incomplete === 1) reportBirthTime();
    else birthFields[incomplete].reportValidity();
    return;
  }

  const timeZone = manualZone.hidden ? selectedPlace?.timeZone : zoneInput.value.trim();
  if (!timeZone) {
    birthStatus.textContent = manualZone.hidden
      ? 'Choose a matching birthplace from the suggestions, or enter the time zone manually.'
      : 'Enter the time zone at your birthplace to calculate.';
    (manualZone.hidden ? birthPlace : zoneInput).focus();
    return;
  }

  const birth = {
    date: birthDate.value, time: unknownBirthTime.checked ? null : birthTime.value, timeZone,
    ...(!unknownBirthTime.checked && manualZone.hidden && selectedPlace?.coordinates ? { coordinates: selectedPlace.coordinates } : {}),
  };
  const isSecond = Boolean(primaryForm);
  if (isSecond && !canEnterSecondProfile()) return;
  if (!isSecond) clearChart();
  placeSearch.hide();
  const controller = startBirthRequest(isSecond ? 'Comparing the charts…' : 'Calculating your natal chart…');
  try {
    if (isSecond) {
      const response = await postBirth('/api/synastry', {
        first: primaryInput, second: birth, consent: pairPermission.checked,
      }, controller.signal);
      if (controller.signal.aborted) return;
      const heading = presentComparison(response);
      navigateWorkspace('#convergence');
      heading.focus({ preventScroll: true });
    } else {
      const response = await postBirth('/api/natal', birth, controller.signal);
      if (controller.signal.aborted) return;
      primaryInput = birth;
      updateConvergenceIntake();
      updateBirthReview(response.chart.timeZone);
      renderNatal(response);
      birthStatus.textContent = 'Your natal chart is ready.';
    }
  } catch (error) {
    if (!controller.signal.aborted) birthStatus.textContent = error.message;
  } finally {
    finishBirthRequest(controller);
  }
});

zoneInput.addEventListener('input', () => {
  cancelBirthRequest();
  if (!primaryForm) clearChart();
  birthStatus.textContent = '';
});
for (const zone of Intl.supportedValuesOf?.('timeZone') ?? []) {
  $('#birth-zone-list').append(element('option', undefined, { value: zone }));
}
birthForm.addEventListener('input', ({ target }) => {
  if (![birthDate, birthHour, birthMinute, unknownBirthTime, ...birthPeriods].includes(target)) return;
  if (target !== birthDate) syncBirthTime();
  cancelBirthRequest();
  if (!primaryForm) clearChart();
  birthStatus.textContent = '';
});
function clearBirthForm() {
  birthForm.reset();
  birthCalendar.reset();
  resetBirthLookup();
  for (const selector of ['#review-date', '#review-time', '#review-place']) $(selector).textContent = '';
  birthPlace.setCustomValidity('');
  syncBirthTime();
  showBirthFace(0, { open: false });
}

$('#birth-clear').addEventListener('click', () => {
  clearBirthForm();
  clearChart();
  relicOpen.focus({ preventScroll: true });
});

let dragStart;
let suppressStoneClick = false;
relicOpen.addEventListener('click', (event) => {
  if (event.detail && suppressStoneClick) return;
  toggleBirthFace(currentFace);
});

function finishRelicDrag() {
  dragStart = undefined;
  delete relicStage.dataset.dragging;
  relicBody.style.removeProperty('--drag-x');
  relicBody.style.removeProperty('--drag-y');
}

const dragAngle = (distance) => Math.max(-32, Math.min(32, distance / 3)) + 'deg';

relicStage.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  suppressStoneClick = false;
  dragStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
relicStage.addEventListener('pointermove', (event) => {
  if (dragStart?.id !== event.pointerId) return;
  const dx = event.clientX - dragStart.x;
  const dy = event.clientY - dragStart.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
  if (!suppressStoneClick) {
    suppressStoneClick = true;
    relicOpen.setPointerCapture?.(event.pointerId);
  }
  relicStage.dataset.dragging = '';
  relicBody.style.setProperty('--drag-x', dragAngle(-dy));
  relicBody.style.setProperty('--drag-y', dragAngle(dx));
});
relicStage.addEventListener('pointerup', (event) => {
  if (dragStart?.id !== event.pointerId) return;
  const dx = event.clientX - dragStart.x;
  const dy = event.clientY - dragStart.y;
  finishRelicDrag();
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 38) return;

  let index = 0;
  if (Math.abs(dx) >= Math.abs(dy)) index = dx < 0 ? 2 : 0;
  else if (dy > 0) index = 1;

  if (index === currentFace) return;
  showBirthFace(index, { open: false });
});
relicStage.addEventListener('lostpointercapture', finishRelicDrag);

syncBirthTime();
for (const button of [relicOpen, ...turnButtons, ...nextButtons, $('#birth-submit')]) button.disabled = false;

updateConvergenceIntake();
showWorkspace(window.location.hash, { focus: false });
renderEntries();
loadCompass();
