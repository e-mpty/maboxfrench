import { connectDatabase } from './config/database.js';
import { tick, sweep } from './jobs/teaching.js';
import { Activity, View, Lesson } from './models/teaching.js';
import { setTimeout as sleep } from 'node:timers/promises';
process.umask(0o077);
await connectDatabase();
await Promise.all([Activity, View, Lesson].map((m) => m.createIndexes()));
let nextSweep = 0;
for (;;) {
  try {
    if (Date.now() > nextSweep) {
      nextSweep = Date.now() + 3600000;
      await sweep();
    }
    if (await tick()) continue;
  } catch (error) {
    console.error('Teaching queue', error.name, error.code);
  }
  await sleep(2500);
}
