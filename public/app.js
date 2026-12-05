import { portraitInfluences, drawCelestialPortrait } from './celestial-portrait.js';
import { bindBirthDate } from './birth-date.js';
import { bindBirthplaceSuggestions } from './birthplace.js';
import { mountChronosphere } from './chronosphere.js';

const $ = (selector) => document.querySelector(selector);
function element(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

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
  for (const source of sources) details.append(element('p', source.label + '. ' + source.description));
  details.append(element('p', theme.uncertainty));
  const takeAction = element('button', 'Use this practice in The Garden', { type: 'button' });
  takeAction.addEventListener('click', () => {
    const input = $('#practice-text');
    if (input.disabled) {
      $('#garden').scrollIntoView();
      return;
    }
    if (input.value.trim() && !window.confirm('Replace the practice draft with this suggestion?')) return;
    resetForm($('#practice'));
    $('#category').value = 'Creative experiment';
    input.value = theme.direction[0];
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
const chartSection = $('#natal-chart');
const sampleButton = $('#chronosphere-example');
const sampleStatus = $('#chronosphere-example-status');
let activeBirthRequest;
let sampleRequest;
let disposeChronosphere;
let currentFace = 0;
let openFace = null;
let selectedPlace;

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
  sampleRequest?.abort();
  sampleRequest = undefined;
  sampleButton.disabled = false;
  sampleStatus.textContent = '';
  disposeChronosphere?.();
  disposeChronosphere = undefined;
  if (natalCompass) {
    natalCompass = undefined;
    portraitPanels.clear();
    compassPreferences.hidden = true;
    renderCompass();
  }
  chartSection.hidden = true;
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
    clearChart();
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
  manualZone.hidden = true;
  birthPlace.required = true;
  zoneInput.required = false;
  zoneInput.value = '';
  useZone.setAttribute('aria-expanded', 'false');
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

useZone.addEventListener('click', () => {
  cancelBirthRequest();
  clearChart();
  manualZone.hidden = !manualZone.hidden;
  useZone.setAttribute('aria-expanded', String(!manualZone.hidden));
  birthPlace.required = manualZone.hidden;
  zoneInput.required = !manualZone.hidden;
  placeSearch.hide();
  birthStatus.textContent = '';
  (manualZone.hidden ? birthPlace : zoneInput).focus();
});

function renderNatal({ chart, result }, { example = false } = {}) {
  $('#natal-title').textContent = example ? 'Sample natal chart' : 'Your natal chart';
  const placements = chart.facts.filter(({ kind }) => kind === 'placement');
  const aspects = chart.facts.filter(({ kind }) => kind === 'aspect');
  $('#natal-summary').textContent = chart.birthTimeKnown
    ? 'Tropical, geocentric positions calculated in ' + chart.timeZone + '. ' + (chart.houseSystem ? 'Houses use the Whole Sign system.' : 'Houses and angles need birthplace coordinates from a confirmed search match.')
    : 'Birth time is unknown. Only signs stable across the local day in ' + chart.timeZone + ' are shown. Exact degrees, aspects, houses and angles are omitted.';

  const data = $('#natal-placements');
  data.replaceChildren(element('h3', 'Calculated placements'));
  const list = element('dl', undefined, { class: 'natal-placement-list' });
  for (const { body, sign, degree } of placements) {
    const value = degree === undefined ? sign : sign + ' · ' + (Math.floor(degree * 10) / 10).toFixed(1) + '°';
    const row = element('div');
    row.append(element('dt', body), element('dd', value));
    list.append(row);
  }
  data.append(list);
  if (aspects.length) {
    const detail = element('details');
    const aspectList = element('ul');
    for (const aspect of aspects) aspectList.append(element('li', aspect.label + ' · orb ' + aspect.orb.toFixed(1) + '°'));
    detail.append(element('summary', 'Major aspects'), aspectList);
    data.append(detail);
  }

  const synopsis = $('#natal-interpretation');
  synopsis.replaceChildren(element('h3', 'Symbolic synopsis'));
  synopsis.append(element('p', 'Astrology offers a symbolic lens for reflection. It has no scientific validation for determining personality or predicting events.'));
  if (result.status === 'ready') {
    natalCompass = { reading: result.reading, example };
    portraitPanels.clear();
    compassFocus.replaceChildren(...result.reading.themes.map((theme) =>
      element('option', theme.title, { value: theme.focusId })));
    compassPreferences.hidden = false;
    renderCompass();
    const [theme] = result.reading.themes;
    synopsis.append(element('h3', theme.title));
    for (const [label, field] of [
      ['Revelation', 'revelation'], ['Gift', 'gift'], ['Shadow', 'shadow'],
      ['Blind spot', 'blindSpot'], ['Alchemy', 'alchemy'], ['Direction', 'direction'], ['Reflection', 'reflection'],
    ]) {
      const value = Array.isArray(theme[field]) ? theme[field].join(' ') : theme[field];
      synopsis.append(element('h4', label), element('p', value));
    }
    synopsis.append(element('p', theme.uncertainty));
    const sources = element('details');
    const references = element('ul');
    for (const source of result.reading.sourceReferences.filter(({ id }) => theme.evidenceReferences.includes(id))) {
      references.append(element('li', source.label + '. ' + source.description));
    }
    sources.append(element('summary', 'Sources for this synopsis'), references);
    synopsis.append(sources, element('a', 'Explore this reading in the Alchemical Compass', { href: '#forge', class: 'compass-birth-link' }));
  } else {
    synopsis.append(element('p', result.message));
  }
  disposeChronosphere?.();
  disposeChronosphere = mountChronosphere($('#chronosphere'), chart, result, { onCompassFocus: selectCompassFocus });
  chartSection.hidden = false;
  chartSection.scrollIntoView?.({ block: 'start' });
  $('#natal-title').focus({ preventScroll: true });
}

sampleButton.addEventListener('click', async () => {
  cancelBirthRequest();
  clearChart();
  const controller = new AbortController();
  sampleRequest = controller;
  sampleButton.disabled = true;
  sampleStatus.textContent = 'Opening the sample chart…';
  try {
    const response = await postBirth('/api/natal', {
      date: '2000-01-01', time: '12:00', timeZone: 'UTC', coordinates: { latitude: 51.4779, longitude: 0 },
    }, controller.signal);
    if (controller.signal.aborted) return;
    renderNatal(response, { example: true });
    sampleStatus.textContent = '';
  } catch (error) {
    if (!controller.signal.aborted) sampleStatus.textContent = error.message;
  } finally {
    if (sampleRequest === controller) {
      sampleRequest = undefined;
      sampleButton.disabled = false;
    }
  }
});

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

  clearChart();
  placeSearch.hide();
  const controller = startBirthRequest('Calculating your natal chart…');
  try {
    const response = await postBirth('/api/natal', {
      date: birthDate.value, time: unknownBirthTime.checked ? null : birthTime.value, timeZone,
      ...(!unknownBirthTime.checked && manualZone.hidden && selectedPlace?.coordinates ? { coordinates: selectedPlace.coordinates } : {}),
    }, controller.signal);
    if (controller.signal.aborted) return;
    updateBirthReview(response.chart.timeZone);
    renderNatal(response);
    birthStatus.textContent = 'Your natal chart is ready.';
  } catch (error) {
    if (!controller.signal.aborted) birthStatus.textContent = error.message;
  } finally {
    finishBirthRequest(controller);
  }
});

zoneInput.addEventListener('input', () => {
  cancelBirthRequest();
  clearChart();
  birthStatus.textContent = '';
});
for (const zone of Intl.supportedValuesOf?.('timeZone') ?? []) {
  $('#birth-zone-list').append(element('option', undefined, { value: zone }));
}
birthForm.addEventListener('input', ({ target }) => {
  if (![birthDate, birthHour, birthMinute, unknownBirthTime, ...birthPeriods].includes(target)) return;
  if (target !== birthDate) syncBirthTime();
  cancelBirthRequest();
  clearChart();
  birthStatus.textContent = '';
});
$('#birth-clear').addEventListener('click', () => {
  birthForm.reset();
  birthCalendar.reset();
  resetBirthLookup();
  clearChart();
  for (const selector of ['#review-date', '#review-time', '#review-place']) $(selector).textContent = '';
  birthPlace.setCustomValidity('');
  syncBirthTime();
  showBirthFace(0, { open: false });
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

renderEntries();
loadCompass();
