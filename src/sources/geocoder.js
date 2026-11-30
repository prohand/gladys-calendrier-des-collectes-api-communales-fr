// -----------------------------------------------------------------------------
// Address → coordinates, through the IGN Géoplateforme geocoder (the national
// address base, free, no key): https://data.geopf.fr/geocodage
// -----------------------------------------------------------------------------

import { CollectionError, fetchJson } from './http.js';

const SEARCH_URL = 'https://data.geopf.fr/geocodage/search';

// Below this score the geocoder is guessing: better to ask the user to type the
// address again than to compute the schedule of another street.
const MIN_SCORE = 0.5;

/**
 * Geocode a French postal address. Resolves
 * `{ label, latitude, longitude, citycode, city, street }`; throws a
 * CollectionError `address_not_found` when nothing reliable matches.
 */
export async function geocode(address, fetchImpl) {
  const url = new URL(SEARCH_URL);
  url.searchParams.set('q', address);
  url.searchParams.set('index', 'address');
  url.searchParams.set('limit', '1');
  const body = await fetchJson(url.toString(), fetchImpl);
  const feature = body?.features?.[0];
  if (!feature || (feature.properties?.score ?? 0) < MIN_SCORE) {
    throw new CollectionError('address_not_found', 'the geocoder found no matching address');
  }
  const [longitude, latitude] = feature.geometry.coordinates;
  const { label, citycode, city, street, name } = feature.properties;
  return { label, latitude, longitude, citycode, city, street: street ?? name ?? '' };
}
