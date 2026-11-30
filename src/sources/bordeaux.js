// -----------------------------------------------------------------------------
// Bordeaux Métropole (28 communes), open data portal
// opendata.bordeaux-metropole.fr.
//
// Dataset `en_frcol_s` ("fréquence de collecte"): one polygon per collection
// sector, `type` OM (household waste) or TRI (recycling), `jour_col` the list
// of weekdays ("LUNDI", "JEUDI"...) and `passage` JOUR or NUIT — a night
// round means the bin goes out the evening before.
// -----------------------------------------------------------------------------

import { odsPoint, queryRecords } from './http.js';

const HOST = 'opendata.bordeaux-metropole.fr';
const DATASET = 'en_frcol_s';

const STREAM_BY_TYPE = { OM: 'household', TRI: 'recycling' };

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Read the rules of the sectors holding the address. */
export function rulesFromSectors(records) {
  const streams = {};
  for (const record of records) {
    const stream = STREAM_BY_TYPE[record.type];
    const days = [record.jour_col ?? []].flat().filter(Boolean);
    if (!stream || streams[stream] || days.length === 0) {
      continue;
    }
    const night = record.passage === 'NUIT';
    streams[stream] = {
      rule: days.map(capitalize).join(', '),
      area: record.commune ?? '',
      // Shown to the user: the bin goes out the evening before a night round.
      note: night ? 'night' : 'day',
    };
  }
  return streams;
}

export const bordeaux = {
  key: 'bordeaux',
  name: 'Bordeaux Métropole',
  url: 'https://opendata.bordeaux-metropole.fr/explore/dataset/en_frcol_s/',
  departments: ['33'],

  async fetchRules(location, { fetchImpl }) {
    const records = await queryRecords(
      HOST,
      DATASET,
      {
        where: `intersects(geo_shape, ${odsPoint(location)})`,
        select: 'type,jour_col,passage,commune',
        limit: 20,
      },
      fetchImpl,
    );
    return rulesFromSectors(records);
  },
};
