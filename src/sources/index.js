// -----------------------------------------------------------------------------
// Registry of the open-data sources, one per metropolis.
//
// A source exposes:
//   - key, name, url   : config value, display name, open-data page
//   - departments      : the départements it covers, to pick it from the
//                        INSEE code of the geocoded address (source "auto")
//   - fetchRules(location, { fetchImpl, side }) → `{ [stream]: { rule, area,
//     note? } }`, `rule` being the weekly rule as text (see parseRule).
//
// Adding a metropolis = one file here + one option of the `source` select in
// the manifest.
// -----------------------------------------------------------------------------

import { CollectionError } from './http.js';
import { geocode } from './geocoder.js';
import { toulouse } from './toulouse.js';
import { bordeaux } from './bordeaux.js';
import { nantes } from './nantes.js';

export const SOURCES = { toulouse, bordeaux, nantes };

/** The source covering a geocoded address, from its INSEE commune code. */
export function sourceForCitycode(citycode) {
  const department = String(citycode ?? '').slice(0, 2);
  return Object.values(SOURCES).find((source) => source.departments.includes(department));
}

/**
 * Geocode the address, then read its rules from the chosen (or detected)
 * source. Resolves `{ source, location, streams }`; throws a CollectionError.
 */
export async function fetchRemoteRules({ address, source, side }, fetchImpl) {
  if (!address) {
    throw new CollectionError('not_configured', 'no address in the configuration');
  }
  const location = await geocode(address, fetchImpl);
  const chosen = source === 'auto' ? sourceForCitycode(location.citycode) : SOURCES[source];
  if (!chosen) {
    throw new CollectionError('not_covered', `no source for INSEE code ${location.citycode}`);
  }
  const streams = await chosen.fetchRules(location, { fetchImpl, side });
  if (Object.keys(streams).length === 0) {
    throw new CollectionError('not_covered', `${chosen.name} publishes no sector for this address`);
  }
  return { source: chosen.key, location, streams };
}
