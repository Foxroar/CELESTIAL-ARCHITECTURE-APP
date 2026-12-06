# Celestial Architecture

The Art of Conscious Becoming begins with the [permanent V0.6 product specification](Celestial-Architecture-V0.6.md). Follow the [development workflow](AGENTS.md) for every change.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run check
npm test
npm run dev
```

Open http://localhost:3000. Enter birth date, local birth time or an explicit unknown choice, and birthplace on the birth stone. Choose a birthplace from the city or postal-code suggestions, or enter the IANA time zone directly. Calculate the chart from the Place step.

## Natal chart

The natal endpoint calculates tropical geocentric longitudes using Astronomy Engine and converts local birth times using the confirmed IANA time zone. This version supports dates from 1900 onward and reports the ten planetary placements and major longitude aspects. A known time and confirmed birthplace coordinates also give the Ascendant, Midheaven, and Whole Sign houses. An unknown time yields only sign placements stable across the local birth date. Close sign boundaries are omitted. Exact degrees, aspects, houses, and angles are withheld for unknown time. Manual time-zone entry also leaves houses and angles unavailable because it provides no coordinates.

The synopsis builds on a curated symbolic catalog and leads with a compound chart pattern when supported. T-squares and grand trines require three calculated aspect edges within five degrees of exact. Sign concentrations require at least three stable placements including a personal planet. An aspect hub is an alternate focus when no other pattern is present. Each interpretation traces its placements, aspects, or house context through the V0.6 source validator and quality-review contract. Live AI synthesis and independent model critique are pending. The app distinguishes the synopsis from the chart data.

Birthplace autocomplete sends the city or postal-code query to Open-Meteo's GeoNames-based lookup. The chart endpoint receives the date, time, time zone, and coordinates when available from the confirmed birthplace match. The app does not retain submissions or chart results, and neither endpoint uses a database. Historical time-zone calculations use the runtime's IANA data.

## Chronosphere and Celestial Imprint

Open the Chronosphere with a calculated chart or the sample chart. Its natal and aspect layers use the same facts as the placement table. The guided view rotates and separates the instrument as it reveals a natal placement, a calculated aspect when available, and the Celestial Imprint. Users can pause, resume, replay, or step through stills with reduced motion. Select a detected chart pattern to highlight its supporting geometry and open the matching Compass focus. Tap a planet, house, angle, or displayed aspect, or choose it in the chart detail selector. The finished Imprint can be downloaded as a PNG. An unknown time shows stable sign bands in place of precise markers and disables aspects. The instrument is a fixed natal view. Live planetary cycles, harmonic geometry, temporal navigation, and interpersonal overlays remain pending.

## The Convergence

Open Convergence after calculating your natal chart. With the other person's permission, enter their birth details with the same stone. The sample shows the comparison with two built-in charts. The synastry endpoint recalculates each profile and compares tropical longitudes using the natal major-aspect orbs. Explore the resulting planet and angle contacts, their cited symbolic readings, and the Whole Sign house overlays where the required data is available. If either birth time is unknown, the two natal profiles remain available and cross-chart aspects and overlays are withheld.

Comparisons are session-only. The endpoint returns calculated comparison data without raw birth inputs or internal quality review notes. Composite charts, relational transits, and group readings remain pending.

## Forge and Garden

The Forge offers an editorial illustration before birth entry. With a calculated chart, the Compass offers one focus per supported personal placement and a choice of focused or full reading. The reflection practice, traceable sources, and optional portrait follow the selected focus. The Garden keeps entries in the current browser profile and supports edits, deletion, and JSON export. Exported files contain entries in plain text.

Account-backed journals, shared readings with consent, and the remaining chart layers, artwork, and sharing experiences remain future work or require the earlier application source.
