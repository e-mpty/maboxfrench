import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, rm, open, readFile, writeFile, readdir, stat, statfs } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { Lesson } from '../models/teaching.js';
export const root = path.resolve(env.FILE_STORAGE_DIR, 'teaching');
export function folder(key) {
  if (!/^[a-f0-9-]{36}$/.test(key)) throw Error('Invalid key');
  return path.join(root, key);
}
for (const exposed of ['frontend', 'public']) {
  const rel = path.relative(path.resolve(exposed), root);
  if (!rel || (!rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)))
    throw Error('Teaching storage must be private');
}
const renderer = fileURLToPath(new URL('./render-pdf.js', import.meta.url));
async function run(cwd, name, args) {
  let executable = name === 'node' ? process.execPath : name;
  if (env.NODE_ENV === 'production') {
    // Fail closed if the host cannot provide an unprivileged sandbox.
    // Ubuntu resolves FFmpeg's BLAS and LAPACK dependencies through alternatives.
    const mounts = ['/usr', '/bin', '/lib', '/lib64', '/etc/fonts', '/etc/alternatives', '/etc/ld.so.cache']
      .filter((p) => existsSync(p))
      .flatMap((p) => ['--ro-bind', p, p]);
    args = [
      '--unshare-all',
      '--die-with-parent',
      '--new-session',
      ...mounts,
      '--proc',
      '/proc',
      '--dev',
      '/dev',
      '--tmpfs',
      '/tmp',
      // Native canvas needs a home even when the sandbox has no passwd database.
      '--setenv',
      'HOME',
      '/tmp',
      '--ro-bind',
      path.resolve('node_modules'),
      '/app/node_modules',
      '--ro-bind',
      renderer,
      '/app/render.mjs',
      '--ro-bind',
      path.resolve('frontend/public/favicon_io/android-chrome-512x512.png'),
      '/frontend/public/favicon_io/android-chrome-512x512.png',
      '--ro-bind',
      path.join(cwd, 'original'),
      '/work/original',
      '--bind',
      path.join(cwd, 'output'),
      '/work/output',
      '--chdir',
      '/work',
      'prlimit',
      '--cpu=590',
      '--nofile=128',
      '--fsize=268435456',
      '--',
      name,
      ...args.map((x) => (x === renderer ? '/app/render.mjs' : x)),
    ];
    args = ['-n', '12', 'bwrap', ...args];
    executable = 'nice';
  } else if (process.platform === 'win32' && name !== 'node') {
    const local = path.resolve('node_modules/@' + name + '-installer/win32-x64/' + name + '.exe');
    if (existsSync(local)) executable = local;
  }
  const { stdout } = await promisify(execFile)(executable, args, {
    cwd,
    windowsHide: true,
    timeout: 600000,
    killSignal: 'SIGKILL',
    maxBuffer: 200000,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot || '', LANG: 'C.UTF-8' },
  });
  return stdout.trim();
}
export async function processFile(file) {
  const dir = folder(file.key);
  const space = await statfs(dir);
  if (space.bavail * space.bsize < (file.kind === 'video' ? 4 : 1) * 1024 ** 3) throw Error('Low disk space');
  const hash = createHash('sha256');
  for await (const block of createReadStream(path.join(dir, 'original'))) hash.update(block);
  const checksum = hash.digest('hex');
  if (file.checksum && file.checksum !== checksum) throw Error('Checksum mismatch');
  await rm(path.join(dir, 'output'), { force: true, recursive: true });
  await mkdir(path.join(dir, 'output'), { mode: 0o700 });
  const fd = await open(path.join(dir, 'original'));
  const header = Buffer.alloc(16);
  try {
    await fd.read(header);
  } finally {
    await fd.close();
  }
  if (file.kind === 'pdf') {
    if (!header.toString().startsWith('%PDF-')) throw Error('Invalid PDF');
    const pages = Number(await run(dir, 'node', ['--max-old-space-size=384', renderer]));
    if (!Number.isInteger(pages) || pages < 1 || pages > 150) throw Error('Invalid pages');
    return { pages, checksum };
  }
  const video = file.kind === 'video';
  const formats = { mp3: 'mp3', wav: 'wav', mp4: 'mov', m4a: 'mov', webm: 'matroska', ogg: 'ogg' };
  const format = formats[file.format];
  const input = ['-protocol_whitelist', 'file', '-format_whitelist', format, '-i', 'original'];
  const info = JSON.parse(
    await run(dir, 'ffprobe', ['-v', 'error', ...input, '-show_format', '-show_streams', '-of', 'json']),
  );
  const duration = Number(info.format.duration);
  const track = info.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (
    !(duration > 0 && duration <= 5400) ||
    video !== !!track ||
    (!video && !info.streams.some((s) => s.codec_type === 'audio')) ||
    (track && track.width * track.height > 9000000)
  )
    throw Error('Invalid tracks');
  const transcode = async (low = false) => {
    const prefix = low ? 'low' : 'main';
    const size = low ? '640:360' : '1280:720';
    await run(dir, 'ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      '-threads',
      '2',
      ...input,
      '-t',
      '5400',
      '-map_metadata',
      '-1',
      '-sn',
      '-dn',
      ...(video
        ? [
            '-vf',
            'scale=' + size + ':force_original_aspect_ratio=decrease,pad=' + size + ':(ow-iw)/2:(oh-ih)/2',
            '-pix_fmt',
            'yuv420p',
            '-r',
            '25',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-threads',
            '2',
            '-g',
            '125',
            '-sc_threshold',
            '0',
            '-maxrate',
            low ? '650k' : '2400k',
            '-bufsize',
            low ? '1300k' : '4800k',
          ]
        : ['-vn']),
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '128k',
      '-f',
      'hls',
      '-hls_time',
      '5',
      '-hls_list_size',
      '0',
      '-hls_segment_filename',
      'output/' + (low ? 'low' : '') + '%d.ts',
      'output/' + prefix + '.m3u8',
    ]);
    const list = await readFile(path.join(dir, 'output/' + prefix + '.m3u8'), 'utf8');
    if (!list.includes('0.ts') || !list.includes('#EXT-X-ENDLIST')) throw Error('Incomplete stream');
    return list;
  };
  let master = await transcode();
  if (video && track.height > 360) {
    await transcode(true);
    master = [
      '#EXTM3U',
      '#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360',
      'low.m3u8',
      '#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720',
      'main.m3u8',
      '',
    ].join('\n');
  }
  await writeFile(path.join(dir, 'output/index.m3u8'), master);
  return { duration, checksum };
}
// A single leased job per resource. Retries are explicit after conversion errors.
export async function tick() {
  const lease = randomUUID();
  const item = await Lesson.findOneAndUpdate(
    {
      $or: [{ processingUntil: null }, { processingUntil: { $lt: new Date() } }],
      $and: [{ $or: [{ 'retired.0': { $exists: true } }, { 'files.status': 'processing' }] }],
    },
    { $inc: { __v: 1 }, $set: { lease, processingUntil: new Date(Date.now() + 2100000) } },
    { returnDocument: 'after' },
  );
  if (!item) return false;
  for (const key of item.retired) await rm(folder(key), { recursive: true, force: true });
  const file = item.files.find((f) => f.status === 'processing');
  const set = { processingUntil: null, lease: null };
  if (file) {
    try {
      Object.assign(file, await processFile(file), { status: 'ready' });
    } catch (err) {
      console.error('Teaching conversion failed', item.id, err.code || err.name);
      file.status = 'failed';
    }
    set.files = item.files.toObject();
  }
  if (item.deleted) await Lesson.deleteOne({ _id: item.id, lease });
  else {
    await Lesson.updateOne(
      { _id: item.id, lease, deleted: false },
      { $set: set, $pull: { retired: { $in: item.retired } }, $inc: { __v: 1 } },
    );
    await Lesson.updateOne(
      { _id: item.id, lease, deleted: true },
      { $set: { processingUntil: null, lease: null } },
    );
  }
  return true;
}
export async function sweep() {
  await mkdir(root, { recursive: true, mode: 0o700 });
  for (const key of await readdir(root)) {
    if (/^[a-f0-9-]{36}\.part$/.test(key) && (await stat(path.join(root, key))).mtimeMs < Date.now() - 86400000)
      await rm(path.join(root, key), { force: true });
    if (!/^[a-f0-9-]{36}$/.test(key)) continue;
    if ((await stat(folder(key))).mtimeMs < Date.now() - 86400000 && !(await Lesson.exists({ 'files.key': key })))
      await rm(folder(key), { recursive: true, force: true });
  }
}
