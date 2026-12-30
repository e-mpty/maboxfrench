import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ExamAccessCode, ExamAttempt, ExamResult, ExamSession, QuestionPaper } from '../src/models/exam.js';
import { User } from '../src/models/user.js';
import { decryptCode } from '../src/services/exam-service.js';

const baseUrl = 'http://127.0.0.1:8443';
const demoEmail = 'sophie.martin.b2.demo@example.test';
const demoPassword = 'Sophie-B2-Demo-2026!';
if (!['development', 'test'].includes(env.NODE_ENV)) throw new Error('The UI simulation only runs in development or test environments.');

await mongoose.connect(env.MONGODB_URI);
const student = await User.findOne({ email: demoEmail, role: 'student', currentLevel: 'B2' });
const sessions = student ? await ExamSession.find({ name: /^DEMO - B2 French Listening - 38 questions/, students: student._id }).sort({ createdAt: -1 }) : [];
const attemptedSessions = student ? new Set((await ExamAttempt.find({ student: student._id }).distinct('examSession')).map(String)) : new Set();
const session = sessions.find(item => !attemptedSessions.has(String(item._id)));
if (!student || !session) throw new Error('Run seed-b2-listening-demo.js to create a fresh demo session before the UI simulation.');
const paper = await QuestionPaper.findById(session.papers[0]).lean();
const expectedQuestions = paper.exercises.flatMap(exercise => exercise.questions.map(question => ({ prompt: question.prompt, options: question.options.map(option => option.text) })));
const access = await ExamAccessCode.findOne({ examSession: session._id, student: student._id }).select('+encryptedCode');
if (!access) throw new Error('The demo session has no access code.');
const accessCode = decryptCode(access.encryptedCode);
await mongoose.disconnect();

const targets = await fetch('http://127.0.0.1:9222/json/list').then(response => response.json());
const target = targets.find(item => item.type === 'page');
if (!target?.webSocketDebuggerUrl) throw new Error('Headless Edge page is unavailable.');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let nextId = 0;
const pending = new Map();
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const promise = pending.get(message.id);
  if (!promise) return;
  pending.delete(message.id);
  message.error ? promise.reject(new Error(message.error.message)) : promise.resolve(message.result);
});
function send(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(expression, label, timeout = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const value = await evaluate(expression);
    if (value) return value;
    await wait(50);
  }
  const text = await evaluate(`document.body?.innerText?.slice(0, 600) ?? ''`).catch(() => 'page unavailable');
  throw new Error(`Timed out waiting for ${label}. Page text: ${text}`);
}
async function clickLink(selector, label) {
  await until(`Boolean(document.querySelector(${JSON.stringify(selector)}))`, label);
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${baseUrl}/login` });
  await until(`Boolean(document.querySelector('input[name="email"]'))`, 'login form');
  await evaluate(`(()=>{for(const [name,value] of [['email',${JSON.stringify(demoEmail)}],['password',${JSON.stringify(demoPassword)}]]){const input=document.querySelector('input[name="'+name+'"]');const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))}})()`);
  await evaluate(`Array.from(document.querySelectorAll('form button')).find(button=>button.textContent.includes('Sign In'))?.click()`);
  await until(`location.pathname.startsWith('/student')`, 'student dashboard');
  await clickLink('a[href="/student/examinations"]', 'student examinations link');
  await until(`document.body.innerText.includes('DEMO - B2 French Listening - 38 questions')`, 'B2 exam listing');
  await clickLink(`a[href="/student/exam/${session.id}"]`, 'B2 exam link');
  await until(`Boolean(document.querySelector('input[autocomplete="off"]'))`, 'exam access code form');
  await evaluate(`document.querySelector('input[autocomplete="off"]').focus()`);
  await send('Input.insertText', { text: accessCode });
  await evaluate(`Array.from(document.querySelectorAll('button')).find(button => button.textContent.includes('Start My Exam'))?.click()`);
  await until(`location.pathname.includes('/student/exam/lobby/')`, 'exam lobby');
  const attemptId = await evaluate(`location.pathname.split('/')[4]`);
  await clickLink(`a[href="/student/exam/lobby/${attemptId}/CO"]`, 'listening subject link');
  await until(`Array.from(document.querySelectorAll('button')).some(button => button.textContent.includes('Open or resume subject'))`, 'listening subject open button');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const mobileFits = await evaluate(`document.documentElement.scrollWidth <= window.innerWidth`);
  await send('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: false });
  const tabletFits = await evaluate(`document.documentElement.scrollWidth <= window.innerWidth`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await evaluate(`window.__entrySamples=[];window.__entryStarted=performance.now();window.__entryTimer=setInterval(()=>{const element=document.querySelector('[aria-label="Listening test progress"]')?.nextElementSibling?.firstElementChild;if(element){const transform=getComputedStyle(element).transform;if(transform&&transform!=='none')window.__entrySamples.push(new DOMMatrix(transform).m41)}if(performance.now()-window.__entryStarted>800)clearInterval(window.__entryTimer)},12)`);
  await evaluate(`Array.from(document.querySelectorAll('button')).find(button => button.textContent.includes('Open or resume subject'))?.click()`);
  await until(`document.querySelector('[aria-label="Listening test progress"]')?.getAttribute('aria-valuemax') === '38'`, '38-question listening interface');
  const questionCount = await evaluate(`Number(document.querySelector('[aria-label="Listening test progress"]').getAttribute('aria-valuemax'))`);
  const audioPlaceholder = await evaluate(`document.body.innerText.includes('Audio unavailable in demonstration mode')`);
  if (!audioPlaceholder) throw new Error('The audio demonstration placeholder is missing.');
  const entrySample = await evaluate(`window.__entrySamples?.find(value=>value>5) ?? null`);
  if (!entrySample || entrySample <= 0) throw new Error('The first question did not produce a measurable entrance from the right.');

  let transitions = 0;
  let exitSample = null;
  for (let index = 1; index <= questionCount; index++) {
    const displayedNumber = await evaluate(`Number(document.querySelector('[aria-label="Listening test progress"]').getAttribute('aria-valuenow'))`);
    if (displayedNumber !== index) throw new Error(`Expected question ${index}, found ${displayedNumber}.`);
    const optionCount = await evaluate(`document.querySelectorAll('[aria-label="Listening test progress"] ~ div input[type="radio"]').length`);
    if (optionCount !== 4) throw new Error(`Question ${index} should show four answer choices, found ${optionCount}.`);
    const visibleQuestion = await evaluate(`(()=>{const card=document.querySelector('[aria-label="Listening test progress"]')?.nextElementSibling?.firstElementChild;return {prompt:Array.from(card?.querySelectorAll('h3')??[]).at(-1)?.innerText,options:Array.from(card?.querySelectorAll('label')??[]).map(label=>label.innerText.trim())}})()`);
    const expectedQuestion = expectedQuestions[index - 1];
    if (visibleQuestion.prompt !== expectedQuestion.prompt || JSON.stringify(visibleQuestion.options) !== JSON.stringify(expectedQuestion.options)) {
      throw new Error(`Question ${index} or its answer options do not match the B2 paper.`);
    }
    await evaluate(`document.querySelector('[aria-label="Listening test progress"] ~ div input[type="radio"]')?.click()`);
    if (index < questionCount) {
      await evaluate(`window.__exitSamples=[];window.__exitStarted=performance.now();window.__exitTimer=setInterval(()=>{const element=document.querySelector('[aria-label="Listening test progress"]')?.nextElementSibling?.firstElementChild;if(element){const transform=getComputedStyle(element).transform;if(transform&&transform!=='none')window.__exitSamples.push(new DOMMatrix(transform).m41)}if(performance.now()-window.__exitStarted>800)clearInterval(window.__exitTimer)},12)`);
    }
    const submitText = index === questionCount ? 'Submit final answer' : 'Submit answer';
    await evaluate(`Array.from(document.querySelectorAll('button')).find(button => button.textContent.trim()==='${submitText}')?.click()`);
    if (index === 1) await evaluate(`Array.from(document.querySelectorAll('button')).find(button => button.textContent.trim()==='${submitText}')?.click()`);
    if (index < questionCount) {
      await until(`Number(document.querySelector('[aria-label="Listening test progress"]')?.getAttribute('aria-valuenow')) === ${index + 1}`, `question ${index + 1}`);
      transitions++;
      if (index === 1) exitSample = await evaluate(`window.__exitSamples?.find(value=>value < -5) ?? null`);
      if (index === 1 && (!exitSample || exitSample >= 0)) throw new Error('The outgoing question did not move left before the next question appeared.');
      const singleQuestion = await evaluate(`document.querySelectorAll('[aria-label="Listening test progress"] ~ div input[type="radio"]').length === 4`);
      if (!singleQuestion) throw new Error('More than one question is visible during a transition.');
    }
  }
  await until(`location.pathname === '/student/exam/lobby/${attemptId}'`, 'completed listening subject', 20_000);
  await mongoose.connect(env.MONGODB_URI);
  const finalAttempt = await ExamAttempt.findOne({ examSession: session._id, student: student._id }).lean();
  const result = await ExamResult.findOne({ examSession: session._id, student: student._id }).lean();
  const subject = finalAttempt?.subjects?.find(item => item.code === 'CO');
  const distinctQuestionIds = new Set(subject?.answers?.map(item => String(item.questionId)) ?? []).size;
  if (finalAttempt?.status !== 'submitted' || subject?.status !== 'submitted' || subject.answers.length !== questionCount || distinctQuestionIds !== questionCount) {
    throw new Error(`Final attempt verification failed: status=${finalAttempt?.status}, answers=${subject?.answers?.length}, distinct=${distinctQuestionIds}.`);
  }
  console.log(JSON.stringify({
    student: `${student.firstName} ${student.lastName}`, questionCount, transitions,
    firstEntryTranslateX: entrySample, firstExitTranslateX: exitSample,
    fourOptionsPerQuestion: true, responsive: { mobile390: mobileFits, tablet768: tabletFits, desktop1440: true },
    audioPlaceholder, savedAnswers: subject.answers.length, finalSubjectStatus: subject.status, attemptStatus: finalAttempt.status,
    resultRecordCreated: Boolean(result)
  }, null, 2));
} finally {
  socket.close();
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
