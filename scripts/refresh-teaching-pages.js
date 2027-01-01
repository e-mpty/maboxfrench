// Re-render existing ready PDFs without interrupting active readers or modifying originals.
import { randomUUID } from 'node:crypto';
import { mkdir, copyFile, rename, rm, access } from 'node:fs/promises';
import path from 'node:path';
import { connectDatabase, closeDatabase } from '../src/config/database.js';
import { Lesson } from '../src/models/teaching.js';
import { folder, processFile } from '../src/jobs/teaching.js';

await connectDatabase();
try {
  for await (const lesson of Lesson.find({ deleted: false, 'files.0.status': 'ready' }).lean().cursor()) {
    const file = lesson.files[0],
      source = folder(file.key);
    const output = path.join(source, 'output');
    if (
      !process.argv.includes('--force') &&
      await access(path.join(output, file.pages + '.branded.jpg')).then(
        () => true,
        () => false,
      )
    )
      continue;
    const key = randomUUID(),
      temp = folder(key);
    await mkdir(temp, { mode: 0o700 });
    try {
      await copyFile(path.join(source, 'original'), path.join(temp, 'original'));
      const { pages } = await processFile({ ...file, key });
      if (pages !== file.pages) throw Error('Page count changed');
      if (!(await Lesson.exists({ _id: lesson._id, deleted: false, 'files.0.key': file.key }))) continue;
      for (let n = 1; n <= pages; n++) {
        const name = n + '.branded.jpg';
        await rename(path.join(temp, 'output', name), path.join(output, name));
      }
      console.log('Refreshed', pages, 'pages');
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
} finally {
  await closeDatabase();
}
