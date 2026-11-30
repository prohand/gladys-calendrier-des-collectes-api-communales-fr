import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchRemoteRules, sourceForCitycode, SOURCES } from '../src/sources/index.js';
import { distanceToLine, ruleFromSections } from '../src/sources/toulouse.js';
import { rulesFromSectors as bordeauxRules } from '../src/sources/bordeaux.js';
import { rulesFromSectors as nantesRules } from '../src/sources/nantes.js';
import {
  BORDEAUX_SECTORS,
  LOCATIONS,
  NANTES_SECTORS,
  TOULOUSE_HOUSEHOLD,
  createFakeFetch,
  toulouseWorld,
} from './helpers.js';

const blagnac = { latitude: 43.637, longitude: 1.39, street: 'Route de Grenade' };

test('distanceToLine measures meters to the nearest segment', () => {
  const geometry = {
    type: 'LineString',
    coordinates: [
      [1.39, 43.636],
      [1.39, 43.638],
    ],
  };
  assert.ok(distanceToLine(blagnac, geometry) < 1);
  const east = {
    type: 'LineString',
    coordinates: [
      [1.391, 43.636],
      [1.391, 43.638],
    ],
  };
  const meters = distanceToLine(blagnac, east);
  assert.ok(meters > 75 && meters < 85, `${meters} m`);
});

test('Toulouse: the section of the geocoded street wins over a closer one of another street', () => {
  assert.deepEqual(ruleFromSections(TOULOUSE_HOUSEHOLD, blagnac, 'first'), {
    rule: 'Le lundi et jeudi',
    area: 'Route de Grenade',
  });
});

test('Toulouse: without a section of its street, the nearest usable section is taken', () => {
  const elsewhere = { ...blagnac, street: 'Impasse inconnue' };
  assert.equal(ruleFromSections(TOULOUSE_HOUSEHOLD, elsewhere, 'first').area, 'Rue de Bûches');
  assert.equal(ruleFromSections([], elsewhere, 'first'), null);
});

test('Bordeaux: one rule per type of sector, days in week order', () => {
  assert.deepEqual(bordeauxRules(BORDEAUX_SECTORS), {
    recycling: { rule: 'Mardi, Vendredi', area: 'Bordeaux', note: 'night' },
    household: { rule: 'Lundi, Mercredi, Jeudi, Samedi', area: 'Bordeaux', note: 'night' },
  });
});

test('Nantes: the days of a twice-a-week sector are gathered in week order', () => {
  assert.deepEqual(nantesRules(NANTES_SECTORS), {
    household: { rule: 'Mardi, Vendredi', area: 'Nantes' },
    recycling: { rule: 'Mercredi', area: 'Nantes' },
  });
});

test('the source is picked from the INSEE code of the address', () => {
  assert.equal(sourceForCitycode('31069'), SOURCES.toulouse);
  assert.equal(sourceForCitycode('33063'), SOURCES.bordeaux);
  assert.equal(sourceForCitycode('44109'), SOURCES.nantes);
  assert.equal(sourceForCitycode('69382'), undefined);
});

test('fetchRemoteRules geocodes, then queries the portal around the address', async () => {
  const fetchImpl = createFakeFetch(toulouseWorld());
  const result = await fetchRemoteRules(
    { address: '10 route de Grenade Blagnac', source: 'auto', side: 'first' },
    fetchImpl,
  );
  assert.equal(result.source, 'toulouse');
  assert.equal(result.location.city, 'Blagnac');
  assert.equal(result.streams.household.rule, 'Le lundi et jeudi');
  assert.equal(result.streams.recycling.rule, 'Mercredi semaine impaire');

  const [geocoding, ...portal] = fetchImpl.calls;
  assert.equal(new URL(geocoding.url).searchParams.get('q'), '10 route de Grenade Blagnac');
  assert.equal(portal.length, 2);
  for (const call of portal) {
    const url = new URL(call.url);
    assert.equal(url.host, 'data.toulouse-metropole.fr');
    // The portal only receives coordinates, never the address.
    assert.match(
      url.searchParams.get('where'),
      /within_distance\(geo_shape, geom'POINT\(1\.39 43\.637\)', 150m\)/,
    );
    assert.ok(!call.url.includes('Grenade'));
  }
  // The User-Agent names the software, never the user.
  assert.match(geocoding.headers['User-Agent'], /^gladys-calendrier-des-collectes/);
});

test('fetchRemoteRules reads Bordeaux and Nantes sectors with a point-in-polygon query', async () => {
  const bordeaux = createFakeFetch({
    geocode: LOCATIONS.bordeaux,
    datasets: { en_frcol_s: BORDEAUX_SECTORS },
  });
  const result = await fetchRemoteRules({ address: 'x', source: 'auto' }, bordeaux);
  assert.equal(result.source, 'bordeaux');
  assert.match(new URL(bordeaux.calls[1].url).searchParams.get('where'), /^intersects\(geo_shape/);

  const nantes = createFakeFetch({
    geocode: LOCATIONS.nantes,
    datasets: { '244400404_secteurs-collecte-nantes-metropole': NANTES_SECTORS },
  });
  assert.equal(
    (await fetchRemoteRules({ address: 'x', source: 'nantes' }, nantes)).streams.household.rule,
    'Mardi, Vendredi',
  );
});

test('fetchRemoteRules explains every failure with a stable reason', async () => {
  const reasonOf = (promise) =>
    promise.then(
      () => 'resolved',
      (err) => err.reason,
    );
  assert.equal(
    await reasonOf(fetchRemoteRules({ address: '', source: 'auto' }, createFakeFetch({}))),
    'not_configured',
  );
  assert.equal(
    await reasonOf(
      fetchRemoteRules(
        { address: 'x', source: 'auto' },
        createFakeFetch({ geocode: LOCATIONS.none }),
      ),
    ),
    'address_not_found',
  );
  assert.equal(
    await reasonOf(
      fetchRemoteRules(
        { address: 'x', source: 'auto' },
        createFakeFetch({ geocode: LOCATIONS.vague }),
      ),
    ),
    'address_not_found',
  );
  assert.equal(
    await reasonOf(
      fetchRemoteRules(
        { address: 'x', source: 'auto' },
        createFakeFetch({ geocode: LOCATIONS.lyon }),
      ),
    ),
    'not_covered',
  );
  // A Toulouse address with no section around it.
  assert.equal(
    await reasonOf(
      fetchRemoteRules(
        { address: 'x', source: 'auto' },
        createFakeFetch(toulouseWorld({ datasets: {} })),
      ),
    ),
    'not_covered',
  );
  assert.equal(
    await reasonOf(
      fetchRemoteRules(
        { address: 'x', source: 'auto' },
        createFakeFetch(toulouseWorld({ status: 503 })),
      ),
    ),
    'source_error',
  );
  assert.equal(
    await reasonOf(
      fetchRemoteRules({ address: 'x', source: 'auto' }, createFakeFetch({ down: true })),
    ),
    'source_error',
  );
});
