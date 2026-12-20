import { writeFile } from 'node:fs/promises';
import { createApp } from './server.js';

const app = createApp();
await app.ready();
await writeFile('openapi.yaml', app.swagger({ yaml: true }));
await app.close();
