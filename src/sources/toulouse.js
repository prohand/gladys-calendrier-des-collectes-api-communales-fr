// -----------------------------------------------------------------------------
// Toulouse Métropole (37 communes), open data portal data.toulouse-metropole.fr.
//
// Two datasets of street sections (lines), each carrying its weekly rule in
// `infobulle_pdi`: "Lundi", "Le lundi et jeudi", "Mercredi semaine impaire",
// "Lundi d'un côté de la voie ; Jeudi de l'autre"...
//   - dechets-collecte-des-ordures-menageres → household waste
//   - dechets-collecte-selective             → recycling (packaging, paper)
// The section serving the address is the nearest one of the geocoded street,
// or the nearest one at all when the street has no section of its own.
// -----------------------------------------------------------------------------

import { normalizeText, parseRule } from '../schedule.js';
import { odsPoint, queryRecords } from './http.js';

const HOST = 'data.toulouse-metropole.fr';
const RADIUS_METERS = 150;

const DATASETS = {
  household: 'dechets-collecte-des-ordures-menageres',
  recycling: 'dechets-collecte-selective',
};

/** Distance in meters from a point to a GeoJSON (Multi)LineString. */
export function distanceToLine(point, geometry) {
  const lines =
    geometry?.type === 'LineString' ? [geometry.coordinates] : (geometry?.coordinates ?? []);
  // Equirectangular projection around the point: exact enough within 150 m.
  const metersPerDegree = 111_320;
  const cosLat = Math.cos((point.latitude * Math.PI) / 180);
  const project = ([lon, lat]) => [
    (lon - point.longitude) * metersPerDegree * cosLat,
    (lat - point.latitude) * metersPerDegree,
  ];
  let best = Infinity;
  for (const line of lines) {
    for (let i = 0; i < line.length; i += 1) {
      const [ax, ay] = project(line[i]);
      const [bx, by] = project(line[Math.min(i + 1, line.length - 1)]);
      const dx = bx - ax;
      const dy = by - ay;
      const lengthSquared = dx * dx + dy * dy;
      const t =
        lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best;
}

/**
 * Pick the section serving the address among the records of one dataset, and
 * read its rule. Records without a street name or a usable rule (the "Pour
 * plus d'informations" notes) are skipped.
 */
export function ruleFromSections(records, location, side) {
  const street = normalizeText(location.street);
  const candidates = records
    .map((record) => ({
      record,
      rule: record.libelle_voie ? parseRule(record.infobulle_pdi, { side }) : null,
      distance: distanceToLine(location, record.geo_shape?.geometry),
    }))
    .filter(({ rule }) => rule !== null)
    .sort((a, b) => a.distance - b.distance);
  const sameStreet = candidates.find(({ record }) => normalizeText(record.libelle_voie) === street);
  const chosen = sameStreet ?? candidates[0];
  if (!chosen) {
    return null;
  }
  return { rule: chosen.rule.text, area: chosen.record.libelle_voie };
}

export const toulouse = {
  key: 'toulouse',
  name: 'Toulouse Métropole',
  url: 'https://data.toulouse-metropole.fr/explore/dataset/dechets-collecte-des-ordures-menageres/',
  departments: ['31'],

  async fetchRules(location, { fetchImpl, side }) {
    const streams = {};
    for (const [stream, dataset] of Object.entries(DATASETS)) {
      const records = await queryRecords(
        HOST,
        dataset,
        {
          where: `within_distance(geo_shape, ${odsPoint(location)}, ${RADIUS_METERS}m)`,
          select: 'libelle_voie,infobulle_pdi,geo_shape',
          limit: 50,
        },
        fetchImpl,
      );
      const found = ruleFromSections(records, location, side);
      if (found) {
        streams[stream] = found;
      }
    }
    return streams;
  },
};
