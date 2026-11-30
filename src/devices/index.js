// -----------------------------------------------------------------------------
// Device registry.
//
// Each device type lives in its own file and exposes:
//   - key                        : short identifier (used in logs)
//   - deviceExternalId(gladys)   : the device external_id
//   - buildDevice(gladys, config): the discovery payload sent to Gladys. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`,
//     even a text one (min: 0, max: 0)
//   - sceneTriggers               (optional): keys of the manifest
//     `scene_triggers` the device fires with `gladys.publishSceneEvent`
// -----------------------------------------------------------------------------

import { collectionSchedule } from './collectionSchedule.js';

export const DEVICE_BLUEPRINTS = [collectionSchedule];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/**
 * Build the discovery payload for Gladys (all devices).
 */
export function buildDiscoveredDevices(gladys, config) {
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys, config));
}
