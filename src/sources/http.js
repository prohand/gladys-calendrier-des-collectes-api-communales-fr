// -----------------------------------------------------------------------------
// Minimal JSON client for the public APIs (IGN geocoder, Opendatasoft portals).
//
// `fetchImpl` is injectable: the tests pass a stub and never touch the network.
// No API key, no cookie: these portals are open data. The User-Agent names the
// software only, never the user nor their address.
// -----------------------------------------------------------------------------

const TIMEOUT_MS = 15_000;
const USER_AGENT = 'gladys-calendrier-des-collectes (Gladys Assistant integration)';

/** An error the user can act on: `reason` is a stable key, see CollectionError. */
export class CollectionError extends Error {
  /**
   * @param {'not_configured' | 'address_not_found' | 'not_covered' | 'source_error'} reason
   * @param {string} message technical detail, for the logs
   */
  constructor(reason, message) {
    super(message);
    this.name = 'CollectionError';
    this.reason = reason;
  }
}

/** GET a JSON document; any failure is a `source_error`. */
export async function fetchJson(url, fetchImpl = globalThis.fetch) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new CollectionError('source_error', `${new URL(url).host}: ${err.message}`);
  }
  if (!response.ok) {
    throw new CollectionError('source_error', `${new URL(url).host}: HTTP ${response.status}`);
  }
  try {
    return await response.json();
  } catch (err) {
    throw new CollectionError(
      'source_error',
      `${new URL(url).host}: invalid JSON (${err.message})`,
    );
  }
}

/**
 * Query the records of an Opendatasoft dataset (Explore API v2.1), the
 * platform of the Toulouse, Bordeaux and Nantes portals.
 */
export async function queryRecords(host, dataset, params, fetchImpl) {
  const url = new URL(`https://${host}/api/explore/v2.1/catalog/datasets/${dataset}/records`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  const body = await fetchJson(url.toString(), fetchImpl);
  if (!Array.isArray(body?.results)) {
    throw new CollectionError('source_error', `${host}/${dataset}: unexpected response`);
  }
  return body.results;
}

/** ODSQL point literal: longitude first. */
export function odsPoint({ longitude, latitude }) {
  return `geom'POINT(${longitude} ${latitude})'`;
}
