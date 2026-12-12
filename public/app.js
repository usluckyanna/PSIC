import { examples, loadSavedGuides, loadWorkspace, saveGuide, saveWorkspace } from './data.js';
import { languages, speechLocales } from './languages.mjs';

const find = (id) => document.getElementById(id);
const form = find('work');
const source = find('source');
const deadline = find('deadline');
const language = find('language');
const send = find('send');
const status = find('status');
const empty = find('empty');
const resultPanel = find('result');
const questionForm = find('follow-up-form');
const questionInput = find('follow-up-question');
const questionSend = find('follow-up-send');
const questionStatus = find('follow-up-status');
const questionResult = find('follow-up-result');
const saveButton = find('save-guide');
const saveStatus = find('saved-guide-status');
const savedList = find('saved-guides-list');
const copyButton = find('copy-steps');
const copyStatus = find('copy-steps-status');
const copyText = find('copy-steps-text');
const readButton = find('read-summary');
const speechStatus = find('speech-status');
const speech = window.speechSynthesis;
let reading;
const photoInput = find('note-photo');
const photoPreview = find('photo-preview');
const photoScan = find('photo-scan');
const photoStatus = find('photo-status');
const photoReview = find('photo-review');
const photoText = find('photo-text');
const photoUse = find('photo-use');
const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];
let photoFile;
let photoUrl;
const fallback = '暂时无法解释这条信息。你可以先上网查找不懂的词，再向老师确认具体要求。';
const workspace = loadWorkspace();

source.value = workspace.source ?? '';
deadline.value = workspace.deadline ?? '';
for (const name of languages) language.add(new Option(name, name));
language.value = workspace.language ?? '简体中文';
if (!language.value) language.selectedIndex = 0;
speech?.getVoices();

function showOriginal(note, glossary = []) {
  const original = find('original-note');
  const hint = find('glossary-hint');
  if (!glossary.length || typeof Intl.Segmenter !== 'function') {
    original.textContent = note;
    hint.hidden = true;
    return;
  }
  const words = new Intl.Segmenter(undefined, { granularity: 'word' }).segment(note);
  const boundaries = new Set(Array.from(words, part => part.index));
  boundaries.add(note.length);
  const matches = [];
  for (const { term, meaning } of glossary) {
    for (let start = note.indexOf(term); term && start !== -1; start = note.indexOf(term, start + 1)) {
      if (boundaries.has(start) && boundaries.has(start + term.length)) {
        matches.push({ term, meaning, start });
      }
    }
  }
  matches.sort((a, b) => a.start - b.start || b.term.length - a.term.length);
  const content = document.createDocumentFragment();
  let end = 0;
  for (const { term, meaning, start } of matches) {
    if (start < end) continue;
    const button = document.createElement('button');
    const definition = document.createElement('span');
    button.type = 'button';
    button.className = 'glossary-term';
    button.textContent = term;
    definition.className = 'glossary-meaning';
    definition.id = `meaning-${start}`;
    definition.dir = 'auto';
    definition.hidden = true;
    definition.textContent = meaning;
    button.setAttribute('aria-controls', definition.id);
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      definition.hidden = !definition.hidden;
      button.setAttribute('aria-expanded', String(!definition.hidden));
    });
    content.append(note.slice(end, start), button, definition);
    end = start + term.length;
  }
  content.append(note.slice(end));
  original.replaceChildren(content);
  hint.hidden = end === 0;
}

function showFollowUp(followUp) {
  questionResult.hidden = !followUp;
  if (!followUp) return;
  find('follow-up-asked').textContent = followUp.question;
  find('follow-up-answer').textContent = followUp.answer ??
    '无法根据这条通知回答。请向老师确认。';
  find('follow-up-evidence').hidden = !followUp.evidence;
  find('follow-up-quote').textContent = followUp.evidence ?? '';
}

function stopReading() {
  if (!reading) return;
  reading = undefined;
  readButton.textContent = '朗读解释';
  speech.cancel();
}

readButton.addEventListener('click', () => {
  if (reading) {
    stopReading();
    speechStatus.textContent = '已停止朗读。';
    return;
  }
  if (!speech || typeof SpeechSynthesisUtterance !== 'function') {
    speechStatus.textContent = '此浏览器不支持朗读。你可以继续阅读上方的解释。';
    return;
  }
  const guide = workspace.last;
  if (resultPanel.hidden || !guide) return;

  const locale = speechLocales[guide.language].toLowerCase();
  const primaryLanguage = (tag) => tag.split('-')[0].replace(/^tl$/, 'fil');
  const voices = speech.getVoices().filter(voice => voice.localService);
  const voice = voices.find(item => item.lang.toLowerCase() === locale) ??
    voices.find(item => primaryLanguage(item.lang.toLowerCase()) === primaryLanguage(locale));
  if (!voice) {
    speechStatus.textContent = '设备上没有找到此语言的朗读语音。你可以继续阅读上方的解释。';
    return;
  }

  const utterance = new SpeechSynthesisUtterance(guide.result.summary);
  utterance.lang = voice.lang;
  utterance.voice = voice;
  reading = utterance;
  readButton.textContent = '停止朗读';
  speechStatus.textContent = '';
  function finish(message) {
    if (reading !== utterance) return;
    reading = undefined;
    readButton.textContent = '朗读解释';
    speechStatus.textContent = message;
  }
  utterance.onend = () => finish('');
  utterance.onerror = () => finish('暂时无法朗读。你可以重试，或阅读上方的解释。');
  speech.speak(utterance);
});

window.addEventListener('pagehide', stopReading);

function showResult() {
  stopReading();
  speechStatus.textContent = '';
  const saved = workspace.last;
  const result = saved?.source === source.value.trim() && saved.language === language.value &&
    (saved.deadline ?? '') === deadline.value
    ? saved.result : null;
  empty.hidden = Boolean(result);
  resultPanel.hidden = !result;
  saveStatus.textContent = '';
  copyStatus.textContent = '';
  copyText.hidden = true;
  if (!result) return;

  find('summary').textContent = result.summary;
  questionStatus.textContent = '';
  questionInput.value = saved.followUp?.question ?? '';
  showFollowUp(saved.followUp);
  showOriginal(saved.source, result.glossary);
  find('translation').textContent = result.translation;
  find('entered-deadline').hidden = !deadline.value;
  const date = find('deadline-value');
  date.dateTime = deadline.value;
  date.textContent = deadline.value;
  find('no-steps').hidden = result.steps.length > 0;
  copyButton.hidden = !result.steps.length;
  find('omitted').hidden = !result.omittedSteps;
  const steps = find('steps');
  steps.replaceChildren();
  for (const step of result.steps) {
    const item = document.createElement('li');
    const evidence = document.createElement('small');
    item.dir = 'auto';
    evidence.textContent = `原文：${step.evidence}`;
    item.append(step.action, evidence);
    steps.append(item);
  }
  const questions = find('questions');
  find('check').hidden = !result.questions.length && !result.omittedSteps;
  questions.replaceChildren();
  questions.hidden = !result.questions.length;
  for (const question of result.questions) {
    const item = document.createElement('li');
    item.dir = 'auto';
    item.textContent = question;
    questions.append(item);
  }
}

copyButton.addEventListener('click', async () => {
  const guide = workspace.last;
  if (resultPanel.hidden || !guide?.result.steps.length) return;

  const lines = ['行动清单'];
  if (guide.deadline) lines.push(`你填写的截止日期：${guide.deadline}`);
  for (const { action, evidence } of guide.result.steps) {
    lines.push(`- ${action}`, `  原文：${evidence}`);
  }
  lines.push('', 'AI 可能会误解这条通知。请对照老师的原文核对日期和要求。');
  const text = lines.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    if (workspace.last !== guide || resultPanel.hidden) return;
    copyText.hidden = true;
    copyStatus.textContent = '行动清单已复制。';
  } catch {
    if (workspace.last !== guide || resultPanel.hidden) return;
    copyText.value = text;
    copyText.hidden = false;
    copyStatus.textContent = '浏览器未能自动复制。请手动复制下面的文字。';
    copyText.focus();
    copyText.select();
  }
});

function save() {
  workspace.source = source.value;
  workspace.deadline = deadline.value;
  workspace.language = language.value;
  try {
    saveWorkspace(workspace);
  } catch {
    status.textContent = '浏览器暂时无法保存这份指南。';
  }
}

function updateInput() {
  status.textContent = '';
  showResult();
  save();
}

function showSavedGuides() {
  const guides = loadSavedGuides();
  savedList.replaceChildren();
  savedList.hidden = !guides.length;
  find('saved-guides-empty').hidden = Boolean(guides.length);
  for (const guide of guides) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const languageLabel = document.createElement('small');
    const preview = guide.source.replace(/\s+/g, ' ');
    const title = Array.from(preview).slice(0, 64).join('');
    button.type = 'button';
    button.className = 'saved-guide-button';
    button.textContent = title + (title.length < preview.length ? '…' : '');
    languageLabel.textContent = [guide.language, guide.deadline].filter(Boolean).join(' · ');
    button.append(languageLabel);
    button.addEventListener('click', () => {
      source.value = guide.source;
      language.value = guide.language;
      deadline.value = guide.deadline ?? '';
      workspace.last = { ...guide };
      updateInput();
      find('result-title').focus();
    });
    item.append(button);
    savedList.append(item);
  }
}

saveButton.addEventListener('click', () => {
  if (resultPanel.hidden || !workspace.last) return;
  try {
    saveGuide(workspace.last);
    showSavedGuides();
    saveStatus.textContent = '已保存到此浏览器。';
  } catch {
    saveStatus.textContent = '无法保存。请检查浏览器是否允许网站保存数据。';
  }
});

source.addEventListener('input', updateInput);
deadline.addEventListener('input', updateInput);
language.addEventListener('change', updateInput);

const exampleButtons = examples.map(({ title, description, source: sample }) => {
  const button = document.createElement('button');
  button.type = 'button';
  const subtitle = document.createElement('small');
  subtitle.textContent = description;
  button.append(title, subtitle);
  button.addEventListener('click', () => {
    source.value = sample;
    deadline.value = '';
    updateInput();
    source.focus();
  });
  find('examples').append(button);
  return button;
});

const controls = [source, deadline, language, send, ...exampleButtons, questionInput, questionSend,
  saveButton, photoInput, photoText];

function setBusy(busy) {
  for (const control of [...controls, ...savedList.querySelectorAll('button')]) {
    control.disabled = busy;
  }
  photoScan.disabled = busy || !photoFile;
  photoUse.disabled = busy || !photoText.value.trim();
}

photoInput.addEventListener('change', () => {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = undefined;
  photoFile = undefined;
  photoPreview.hidden = true;
  photoPreview.removeAttribute('src');
  photoReview.hidden = true;
  photoText.value = '';
  photoUse.disabled = photoScan.disabled = true;
  photoStatus.textContent = '';
  const file = photoInput.files[0];
  if (!file) return;
  if (!photoTypes.includes(file.type) || !file.size || file.size > 15 * 1024 * 1024) {
    photoStatus.textContent = '请选择不超过 15 MB 的 JPG、PNG 或 WebP 照片。';
    return;
  }
  photoFile = file;
  photoUrl = URL.createObjectURL(file);
  photoPreview.src = photoUrl;
  photoPreview.hidden = false;
  photoScan.disabled = false;
});

async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    bitmap.close();
  }
}

find('photo-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (photoScan.disabled || !photoFile) return;
  setBusy(true);
  photoStatus.textContent = '正在识别照片……';
  photoReview.hidden = true;
  photoText.value = '';
  const failure = '暂时无法识别照片。请换一张清晰的照片，或直接输入文字。';
  try {
    const image = await preparePhoto(photoFile);
    if (image.length > 'data:image/jpeg;base64,'.length + Math.ceil(2 * 1024 * 1024 / 3) * 4) {
      photoStatus.textContent = '照片处理后仍然太大。请裁剪到需要翻译的部分。';
      return;
    }
    const response = await fetch('/api/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || typeof body?.text !== 'string' || !body.text.trim()) {
      photoStatus.textContent = body?.error?.message || failure;
      return;
    }
    photoText.value = body.text;
    photoReview.hidden = false;
    photoStatus.textContent = '识别完成。请核对文字，再填入原文框。';
  } catch {
    photoStatus.textContent = failure;
  } finally {
    setBusy(false);
  }
});

photoText.addEventListener('input', () => {
  photoUse.disabled = !photoText.value.trim();
});

photoUse.addEventListener('click', () => {
  const text = photoText.value.trim();
  if (!text) return;
  if (source.value.trim() && source.value.trim() !== text &&
      !window.confirm('用核对后的照片文字替换当前原文？')) return;
  source.value = text;
  updateInput();
  source.focus();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = source.value.trim();
  if (!input || send.disabled) return;
  const selectedLanguage = language.value;
  const selectedDeadline = deadline.value;
  setBusy(true);
  send.textContent = status.textContent = '正在思考……';
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: input, language: selectedLanguage, deadline: selectedDeadline }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.result) {
      status.textContent = body?.error?.message || fallback;
      return;
    }
    workspace.last = { source: input, language: selectedLanguage, deadline: selectedDeadline, result: body.result };
    showResult();
    status.textContent = '指南已生成。';
    save();
  } catch {
    status.textContent = fallback;
  } finally {
    setBusy(false);
    send.textContent = '发送给 AI';
  }
});

questionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = questionInput.value.trim();
  const guide = workspace.last;
  if (questionSend.disabled || resultPanel.hidden || !guide) return;
  if (!question) {
    questionStatus.textContent = '请输入一个关于这条通知的问题。';
    return;
  }

  setBusy(true);
  questionSend.textContent = questionStatus.textContent = '正在思考……';
  const failure = '暂时无法回答。请重试，或向老师确认。';
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: guide.source, language: guide.language, question }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.result || !('answer' in body.result)) {
      questionStatus.textContent = body?.error?.message || failure;
      return;
    }
    guide.followUp = { question, answer: body.result.answer, evidence: body.result.evidence };
    showFollowUp(guide.followUp);
    questionStatus.textContent = '';
    save();
  } catch {
    questionStatus.textContent = failure;
  } finally {
    setBusy(false);
    questionSend.textContent = '发送问题';
  }
});

showResult();
showSavedGuides();
