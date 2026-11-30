// -----------------------------------------------------------------------------
// Nantes Métropole (24 communes), open data portal data.nantesmetropole.fr.
//
// Dataset `244400404_secteurs-collecte-nantes-metropole`: one polygon per
// collection sector AND weekday, `flux` OM (household waste) or DS ("déchets
// secs", recycling), `jour` the weekday. A sector collected twice a week
// (`frequence` C2) is two records, one per day: the days are gathered here.
// -----------------------------------------------------------------------------

import { odsPoint, queryRecords } from './http.js';

const HOST = 'data.nantesmetropole.fr';
const DATASET = '244400404_secteurs-collecte-nantes-metropole';

const STREAM_BY_FLUX = { OM: 'household', DS: 'recycling' };
const WEEK_ORDER = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Read the rules of the sectors holding the address. */
export function rulesFromSectors(records) {
  const days = {};
  const areas = {};
  for (const record of records) {
    for (const flux of [record.flux ?? []].flat()) {
      const stream = STREAM_BY_FLUX[flux];
      if (!stream) {
        continue;
      }
      days[stream] ??= new Set();
      for (const day of [record.jour ?? []].flat()) {
        days[stream].add(String(day).toLowerCase());
      }
      areas[stream] ??= [record.commune ?? []].flat()[0] ?? '';
    }
  }
  const streams = {};
  for (const [stream, set] of Object.entries(days)) {
    const ordered = [...set].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b));
    if (ordered.length > 0) {
      streams[stream] = {
        rule: ordered.map((day) => day.charAt(0).toUpperCase() + day.slice(1)).join(', '),
        area: areas[stream],
      };
    }
  }
  return streams;
}

export const nantes = {
  key: 'nantes',
  name: 'Nantes Métropole',
  url: 'https://data.nantesmetropole.fr/explore/dataset/244400404_secteurs-collecte-nantes-metropole/',
  departments: ['44'],

  async fetchRules(location, { fetchImpl }) {
    const records = await queryRecords(
      HOST,
      DATASET,
      {
        where: `intersects(geo_shape, ${odsPoint(location)})`,
        select: 'commune,jour,flux',
        limit: 20,
      },
      fetchImpl,
    );
    return rulesFromSectors(records);
  },
};
