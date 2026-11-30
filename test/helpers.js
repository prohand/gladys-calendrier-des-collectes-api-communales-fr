// Test helpers: a stub `fetch` answering like the real services, from
// fixtures shaped after real responses (checked on the live portals). The
// tests never touch the network.

// The SDK logger re-reads LOG_LEVEL on every line: keep the test output clean
// (run with LOG_LEVEL=debug to see the integration logs).
process.env.LOG_LEVEL ??= 'silent';

export const LOCATIONS = {
  toulouse: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [1.39, 43.637] },
        properties: {
          label: '10 Route de Grenade 31700 Blagnac',
          score: 0.95,
          citycode: '31069',
          city: 'Blagnac',
          street: 'Route de Grenade',
          type: 'housenumber',
        },
      },
    ],
  },
  bordeaux: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-0.574364, 44.841405] },
        properties: {
          label: '12 Rue Sainte-Catherine 33000 Bordeaux',
          score: 0.98,
          citycode: '33063',
          city: 'Bordeaux',
          street: 'Rue Sainte-Catherine',
          type: 'housenumber',
        },
      },
    ],
  },
  nantes: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-1.5536, 47.2184] },
        properties: {
          label: '2 Rue de la Paix 44000 Nantes',
          score: 0.92,
          citycode: '44109',
          city: 'Nantes',
          street: 'Rue de la Paix',
          type: 'housenumber',
        },
      },
    ],
  },
  lyon: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [4.8357, 45.764] },
        properties: {
          label: '1 Place Bellecour 69002 Lyon',
          score: 0.97,
          citycode: '69382',
          city: 'Lyon',
        },
      },
    ],
  },
  vague: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [1.44, 43.6] },
        properties: { label: 'Toulouse', score: 0.3, citycode: '31555', city: 'Toulouse' },
      },
    ],
  },
  none: { type: 'FeatureCollection', features: [] },
};

const line = (...points) => ({
  type: 'Feature',
  geometry: { type: 'MultiLineString', coordinates: [points] },
  properties: {},
});

// Toulouse: the address is on Route de Grenade; Rue de Bûches passes closer to
// the geocoded point but serves another street.
export const TOULOUSE_HOUSEHOLD = [
  {
    libelle_voie: 'Rue de Bûches',
    infobulle_pdi: 'Mardi',
    geo_shape: line([1.3901, 43.637], [1.3915, 43.6367]),
  },
  {
    libelle_voie: 'Route de Grenade',
    infobulle_pdi: 'Le lundi et jeudi',
    geo_shape: line([1.3899, 43.6382], [1.3893, 43.6392]),
  },
  {
    libelle_voie: null,
    infobulle_pdi: 'Vendredi',
    geo_shape: line([1.39, 43.637], [1.3901, 43.637]),
  },
  {
    libelle_voie: 'Route de Grenade',
    infobulle_pdi:
      'Pour plus d’informations :\nRésidant sur Toulouse : contacter Allo Toulouse au 05 61 222 222',
    geo_shape: line([1.39, 43.637], [1.3901, 43.637]),
  },
];

export const TOULOUSE_RECYCLING = [
  {
    libelle_voie: 'Route de Grenade',
    infobulle_pdi: 'Mercredi semaine impaire',
    geo_shape: line([1.3899, 43.6382], [1.3893, 43.6392]),
  },
];

export const BORDEAUX_SECTORS = [
  {
    type: 'TRI',
    jour_col: ['MARDI', 'VENDREDI'],
    passage: 'NUIT',
    commune: 'Bordeaux',
  },
  {
    type: 'OM',
    jour_col: ['LUNDI', 'MERCREDI', 'JEUDI', 'SAMEDI'],
    passage: 'NUIT',
    commune: 'Bordeaux',
  },
];

export const NANTES_SECTORS = [
  { commune: ['Nantes'], jour: ['Vendredi'], flux: ['OM'] },
  { commune: ['Nantes'], jour: ['Mardi'], flux: ['OM'] },
  { commune: ['Nantes'], jour: ['Mercredi'], flux: ['DS'] },
];

const json = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

/**
 * A stub fetch. `world` says what the services answer:
 *   { geocode: LOCATIONS.toulouse, datasets: { [dataset]: records }, down: false }
 * Every request is recorded in `calls` (url, headers).
 */
export function createFakeFetch(world) {
  const calls = [];
  async function fakeFetch(url, init = {}) {
    calls.push({ url: String(url), headers: init.headers ?? {} });
    if (world.down) {
      throw new Error('getaddrinfo ENOTFOUND');
    }
    const parsed = new URL(url);
    if (parsed.host === 'data.geopf.fr') {
      return json(world.geocode ?? LOCATIONS.none);
    }
    const dataset = parsed.pathname.match(/datasets\/([^/]+)\/records/)?.[1];
    if (world.status) {
      return json({ error: 'boom' }, world.status);
    }
    return json({ total_count: 0, results: world.datasets?.[dataset] ?? [] });
  }
  fakeFetch.calls = calls;
  return fakeFetch;
}

/** The world of the Toulouse address of the fixtures. */
export function toulouseWorld(overrides = {}) {
  return {
    geocode: LOCATIONS.toulouse,
    datasets: {
      'dechets-collecte-des-ordures-menageres': TOULOUSE_HOUSEHOLD,
      'dechets-collecte-selective': TOULOUSE_RECYCLING,
    },
    ...overrides,
  };
}

/**
 * Start the integration against the SDK's fake Gladys, with a stub fetch and
 * a clock the test moves (`setTime`). No timer: the test calls `app.tick()`.
 */
export async function startIntegration({
  config = {},
  world = toulouseWorld(),
  now,
  storage = null,
} = {}) {
  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const { CollectionService } = await import('../src/collections.js');
  const { createIntegration } = await import('../src/app.js');
  const clock = { now: new Date(now ?? '2026-11-30T10:00:00Z') };
  const gladys = createFakeGladys({ config });
  const fetchImpl = createFakeFetch(world);
  const service = new CollectionService({ fetchImpl, storage });
  const app = createIntegration(gladys, { service, clock: () => clock.now, tickMs: null });
  await gladys.connect();
  return {
    gladys,
    app,
    service,
    world,
    fetchImpl,
    setTime(iso) {
      clock.now = new Date(iso);
    },
  };
}

export const TOULOUSE_CONFIG = { address: '10 route de Grenade 31700 Blagnac', source: 'auto' };
