// -----------------------------------------------------------------------------
// Device type: COLLECTION SCHEDULE
//
// One device for the household, two read-only features per waste stream:
//   - `<stream>-days`: days until the next collection (0 = today), the value
//     scenes compare ("if household waste is in 1 day");
//   - `<stream>-date`: the date of the next collection, 'YYYY-MM-DD' (text).
// The states are computed locally from the rules (src/collections.js) and
// published by index.js once a minute when they change — no Gladys poll: the
// value only moves at midnight or when the rules change.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { STREAMS } from '../config.js';
import { STREAM_LABELS, TEXTS, pick } from '../i18n.js';
import { HORIZON_DAYS } from '../collections.js';

const DEVICE_TYPE = 'collection-schedule';

// The schedule belongs to the household, not to an address: a fixed platform
// id keeps the device, its history and the scenes using it when the user
// moves and types a new address.
const PLATFORM_DEVICE_ID = 'household';

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
// Keys are forever: scenes store them.
export const TRIGGERS = {
  COLLECTION_TOMORROW: 'collection_tomorrow',
  COLLECTION_TODAY: 'collection_today',
  SCHEDULE_CHANGED: 'schedule_changed',
  SCHEDULE_UNAVAILABLE: 'schedule_unavailable',
};

export const featureKeys = (stream) => ({ days: `${stream}-days`, date: `${stream}-date` });

export const collectionSchedule = {
  key: DEVICE_TYPE,

  sceneTriggers: Object.values(TRIGGERS),

  deviceExternalId(gladys) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID).device;
  },

  featureExternalId(gladys, stream, kind) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID).feature(featureKeys(stream)[kind]);
  },

  buildDevice(gladys, config) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
    const language = config.language;
    return {
      name: pick(TEXTS.deviceName, language),
      external_id: ids.device,
      features: STREAMS.flatMap((stream) => {
        const label = pick(STREAM_LABELS[stream], language);
        return [
          {
            name: `${label} – ${pick(TEXTS.daysUntil, language)}`,
            external_id: ids.feature(featureKeys(stream).days),
            category: DEVICE_FEATURE_CATEGORIES.DURATION,
            type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
            unit: DEVICE_FEATURE_UNITS.DAYS,
            min: 0,
            max: HORIZON_DAYS,
            read_only: true,
            has_feedback: false,
            keep_history: false,
          },
          {
            name: `${label} – ${pick(TEXTS.nextDate, language)}`,
            external_id: ids.feature(featureKeys(stream).date),
            category: DEVICE_FEATURE_CATEGORIES.TEXT,
            type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
            // A text feature has no range: 0/0, the columns stay NOT NULL.
            min: 0,
            max: 0,
            read_only: true,
            has_feedback: false,
            keep_history: false,
          },
        ];
      }),
    };
  },

  /**
   * The states of the features, from the next collection of every stream. A
   * stream without schedule publishes nothing: its features stay empty rather
   * than showing a made-up value.
   */
  buildStates(gladys, nextByStream) {
    return STREAMS.filter((stream) => nextByStream[stream]).flatMap((stream) => [
      {
        device_feature_external_id: this.featureExternalId(gladys, stream, 'days'),
        state: nextByStream[stream].days_until,
      },
      {
        device_feature_external_id: this.featureExternalId(gladys, stream, 'date'),
        text: nextByStream[stream].date,
      },
    ]);
  },
};
