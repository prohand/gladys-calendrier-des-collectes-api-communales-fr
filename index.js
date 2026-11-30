// -----------------------------------------------------------------------------
// Entry point of the Calendrier des collectes integration.
//
// SDK wiring only: instantiate the SDK, register the handlers (src/app.js)
// BEFORE connect(), then connect. The handlers live in src/app.js so the tests
// can drive them with the SDK's fake Gladys.
//
// Environment variables provided by the Gladys supervisor to the container:
//   - GLADYS_HOST_API_URL         (host API URL)
//   - GLADYS_INTEGRATION_TOKEN    (integration-scoped JWT)
//   - GLADYS_INTEGRATION_SELECTOR (integration identifier)
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { join } from 'node:path';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createIntegration } from './src/app.js';
import { CollectionService, createFileStorage } from './src/collections.js';

// /data is the only writable volume of the container (read-only rootfs).
const DATA_DIR = process.env.DATA_DIR ?? '/data';

const gladys = new GladysIntegration();

const service = new CollectionService({
  storage: createFileStorage(join(DATA_DIR, 'schedule.json')),
});

const integration = createIntegration(gladys, { service });

// The SDK disconnects cleanly and exits with code 0 when the supervisor stops
// the container (SIGTERM/SIGINT).
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  integration.stop();
});

logger.info('Starting the Calendrier des collectes integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
