// Run after frontend build. Uses a temporary database and local Chrome.
import { app } from '../src/app.js';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { PDFDocument } from '@napi-rs/canvas';
import { User } from '../src/models/user.js';
import { RefreshSession } from '../src/models/refresh-session.js';
import { Lesson } from '../src/models/teaching.js';
import { folder, tick } from '../src/jobs/teaching.js';
import { env } from '../src/config/env.js';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

assert.ok(process.env.TEST_MONGO_URI && process.env.TEST_TEACHING_MEDIA);
await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: 'teaching_ui_' + randomUUID() });
try {
  async function account(role) {
    const user = await User.create({
      role,
      firstName: 'Alice',
      lastName: 'Demo',
      passwordHash: 'test',
      email: randomUUID() + '@example.test',
    });
    const jti = randomUUID();
    await RefreshSession.create({ user: user.id, jti, expiresAt: new Date(Date.now() + 120000) });
    return {
      role,
      accessToken: jwt.sign({ sub: user.id, ver: 0, jti }, env.JWT_ACCESS_SECRET, {
        issuer: 'maboxfrench-api',
        audience: 'maboxfrench-client',
        expiresIn: 120,
      }),
    };
  }
  const admin = await account('admin'),
    teacher = await account('teacher');
  const pdf = new PDFDocument();
  for (let i = 1; i <= 2; i++) {
    pdf.beginPage(400, 500).fillRect(10, 10, 80 * i, 50);
    pdf.endPage();
  }
  const files = ['pdf', 'audio', 'video'].map((kind) => ({ kind, title: 'Sample ' + kind, description: '' }));
  const data = {
    title: 'Sample lesson',
    description: 'Testing',
    category: 'Grammaire',
    level: 'A1',
    revision: 0,
    everyone: true,
    teachers: [],
    files,
  };
  const headers = { Authorization: 'Bearer ' + admin.accessToken };
  const media = process.env.TEST_TEACHING_MEDIA;
  const result = await request(app)
    .post('/api/v1/teaching/upload')
    .set(headers)
    .field('metadata', JSON.stringify(data))
    .attach('file0', pdf.close(), 'test.pdf')
    .attach('file1', path.join(media, 'test.wav'))
    .attach('file2', path.join(media, 'test.mp4'))
    .expect(200);
  for (const file of files) await tick();
  const url = '/api/v1/teaching/' + result.body.data._id;
  await request(app).patch(url).set(headers).send({ action: 'publish', revision: 1 }).expect(200);
  let role = admin;
  const traffic = [];
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://localhost').pathname;
    if (p.startsWith('/api/v1/teaching')) {
      res.on('finish', () => traffic.push([p, res.statusCode, res.getHeader('Content-Type')]));
      return app(req, res);
    }
    if (p.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ success: true, data: p.endsWith('auth/refresh') ? role : {} }));
    }
    const file = p.startsWith('/assets/') || p.startsWith('/favicon_io/') ? 'frontend/dist' + p : 'frontend/dist/index.html';
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      'Content-Type',
      { png: 'image/png', js: 'application/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' }[
        file.split('.').pop()
      ] || 'application/octet-stream',
    );
    res.end(fs.readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mabox-ui-'));
  const proc = spawn(
    process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    [
      '--headless',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-gpu',
      '--no-first-run',
      '--user-data-dir=' + dir,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    let file = path.join(dir, 'DevToolsActivePort');
    for (let i = 0; i < 60 && !fs.existsSync(file); i++) await sleep(100);
    const port = fs.readFileSync(file, 'utf8').split('\n')[0];
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
    const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    function call(method, params = {}) {
      return new Promise((r) => {
        ws.onmessage = (e) => {
          let m = JSON.parse(e.data);
          if (m.id === id) r(m.result);
        };
        ws.send(JSON.stringify({ id: ++id, method, params }));
      });
    }
    const q = async (expression) =>
      (await call('Runtime.evaluate', { expression, returnByValue: true })).result.value;
    await call('Page.enable');
    await call('Page.addScriptToEvaluateOnNewDocument', { source: 'localStorage.setItem("mabox-language","en")' });
    const go = async (p) => {
      await call('Page.navigate', { url: origin + p });
      await sleep(750);
    };
    const click = async (name) => {
      const ok = await q(
        'Array.from(document.querySelectorAll("button")).find(e=>e.innerText.includes(' +
          JSON.stringify(name) +
          '))?.click() ?? null',
      );
      await sleep(350);
    };
    const size = async (width) => {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(250);
    };
    const body = () => q('document.body.innerText');

    await size(1400);
    await go('/admin/teaching');
    await click('New resource');
    assert.match(await body(), /Teacher access/);
    await click('Cancel');
    await click('Activity');
    assert.match(await body(), /Alice Demo/);
    role = teacher;
    await go('/teacher/teaching');
    assert.doesNotMatch(await body(), /New resource|Download original/);
    await click('View');
    await sleep(700);
    assert.ok(await q('document.querySelector("img[alt=\\\"Page 1\\\"]")?.naturalWidth'));
    await click('Fit width');
    assert.ok(
      await q(
        '!document.querySelector("button[title=Thumbnails]") && !!document.querySelector("aside[role=note]")',
      ),
    );
    assert.ok(
      await q(
        '!!document.querySelector("button .ri-add-line") && !!document.querySelector("button .ri-subtract-line")',
      ),
    );
    assert.equal(await q('document.querySelector("img[alt^=Page]").naturalHeight'), 3200);
    await sleep(1000);
    assert.equal(await q('document.querySelectorAll("img[alt^=Page]").length'), 1);
    await call('Emulation.setEmulatedMedia', { media: 'print' });
    assert.ok(await q('document.querySelector("img[alt^=Page]").getClientRects().length===0'));
    await call('Emulation.setEmulatedMedia', { media: 'screen' });
    await click('Hide');
    assert.equal(await q('document.querySelectorAll("img[alt^=Page]").length'), 0);
    await click('Resume');
    await click('→');
    await sleep(400);
    assert.ok(await q('document.querySelector("img[alt=\\\"Page 2\\\"]")?.naturalWidth'));
    for (const kind of ['audio', 'video']) {
      await click('Sample ' + kind);
      await sleep(1000);
      if (kind === 'video') assert.ok(await q("!!document.querySelector('select[aria-label=Quality]')"));
      assert.ok(await q('!!document.querySelector("button[aria-label=Play] .ri-play-fill")'));
      await q('document.querySelector("button[aria-label=Play]").click()');
      if (kind === 'video')
        assert.equal(
          await q(
            'Array.from(document.querySelectorAll("video ~ img")).filter(img=>img.naturalWidth===512 && img.offsetLeft<img.parentElement.clientWidth/2 && img.offsetTop>img.parentElement.clientHeight/2).length',
          ),
          1,
        );
      await sleep(700);
      console.log(
        kind,
        await q('[document.querySelector("video")?.currentTime,document.querySelector("video")?.error?.message]'),
      );
      assert.ok(await q('document.querySelector("video").currentTime>0'));
      assert.ok(await q('document.querySelector("img[alt=\\\"Page 2\\\"]")?.naturalWidth'));
    }
    await size(375);
    assert.ok(await q('document.documentElement.scrollWidth<=375'));
    assert.ok(
      !traffic.some(([p, s, type]) => s >= 400 || p.includes('original') || type?.includes('application/pdf')),
    );
    await request(app).patch(url).set(headers).send({ action: 'unpublish', revision: 2 }).expect(200);
    await click('←');
    await sleep(500);
    assert.match(await body(), /Page unavailable/);
    console.log('Teaching browser tests passed');
    ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' }));
    ws.close();
  } finally {
    proc.kill();
    server.closeAllConnections();
    server.close();
  }
} finally {
  for (const item of await Lesson.find())
    for (const file of item.files) fs.rmSync(folder(file.key), { recursive: true, force: true });
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
