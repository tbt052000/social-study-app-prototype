const CATALOG_URL = "../data/catalog.json";
const STORAGE_KEY = "social-study-app-v2";
const DAY_MS = 24 * 60 * 60 * 1000;

const els = {
  datasetEyebrow: document.querySelector("#datasetEyebrow"),
  datasetSelect: document.querySelector("#datasetSelect"),
  dailyModeButton: document.querySelector("#dailyModeButton"),
  testModeButton: document.querySelector("#testModeButton"),
  streakDays: document.querySelector("#streakDays"),
  todayCount: document.querySelector("#todayCount"),
  dueCount: document.querySelector("#dueCount"),
  stageNumber: document.querySelector("#stageNumber"),
  testDateInput: document.querySelector("#testDateInput"),
  testCountdown: document.querySelector("#testCountdown"),
  notificationButton: document.querySelector("#notificationButton"),
  stageName: document.querySelector("#stageName"),
  stageProgress: document.querySelector("#stageProgress"),
  stageTrack: document.querySelector("#stageTrack"),
  stageToc: document.querySelector("#stageToc"),
  testBuilder: document.querySelector("#testBuilder"),
  testPlanSummary: document.querySelector("#testPlanSummary"),
  testSizeSelect: document.querySelector("#testSizeSelect"),
  stageFilter: document.querySelector("#stageFilter"),
  buildTestButton: document.querySelector("#buildTestButton"),
  algorithmNote: document.querySelector("#algorithmNote"),
  questionMode: document.querySelector("#questionMode"),
  questionDifficulty: document.querySelector("#questionDifficulty"),
  questionText: document.querySelector("#questionText"),
  answerInput: document.querySelector("#answerInput"),
  showAnswerButton: document.querySelector("#showAnswerButton"),
  answerPanel: document.querySelector("#answerPanel"),
  correctAnswer: document.querySelector("#correctAnswer"),
  explanation: document.querySelector("#explanation"),
  nextQuestionButton: document.querySelector("#nextQuestionButton"),
  advanceStageButton: document.querySelector("#advanceStageButton"),
  resetTodayButton: document.querySelector("#resetTodayButton"),
  recentLog: document.querySelector("#recentLog"),
};

let catalog;
let activeDataset;
let data;
let state;
let currentQuestion;
let notificationTimer;

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function defaultDatasetState() {
  return {
    currentStageIndex: 0,
    todayKey: todayKey(),
    todayAnsweredIds: [],
    streakDays: 0,
    lastLearningDate: null,
    lastLearningFinishedAt: null,
    testDate: "",
    selectedStageIds: [],
    answers: {},
    recentLog: [],
    activeTest: null,
  };
}

function defaultState() {
  return {
    activeDatasetId: "",
    mode: "daily",
    datasets: {},
  };
}

function loadState() {
  try {
    return { ...defaultState(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function datasetState() {
  if (!state.datasets[activeDataset.id]) state.datasets[activeDataset.id] = defaultDatasetState();
  return state.datasets[activeDataset.id];
}

function rolloverDayIfNeeded() {
  const ds = datasetState();
  const key = todayKey();
  if (ds.todayKey !== key) {
    ds.todayKey = key;
    ds.todayAnsweredIds = [];
    saveState();
  }
}

function catalogUrl(path) {
  return new URL(path, new URL(CATALOG_URL, location.href)).href;
}

function getCurrentStage() {
  const ds = datasetState();
  return data.stages[ds.currentStageIndex] || data.stages[0];
}

function getQuestionsByStage(stageId) {
  return data.questions.filter((question) => question.stage_id === stageId);
}

function answerRecord(question) {
  return datasetState().answers[question.id];
}

function isDue(question, now = Date.now()) {
  const record = answerRecord(question);
  return Boolean(record?.nextDueAt && record.nextDueAt <= now);
}

function isAnsweredToday(question) {
  return datasetState().todayAnsweredIds.includes(question.id);
}

function stageCompletion(stageId) {
  const questions = getQuestionsByStage(stageId);
  const answered = questions.filter((question) => answerRecord(question)?.attempts > 0);
  return { total: questions.length, answered: answered.length };
}

function normalizeSelectedStages() {
  const ds = datasetState();
  const valid = new Set(data.stages.map((stage) => stage.id));
  ds.selectedStageIds = ds.selectedStageIds.filter((id) => valid.has(id));
  if (ds.selectedStageIds.length === 0) {
    ds.selectedStageIds = data.stages.map((stage) => stage.id);
  }
}

function priorityScore(question, now = Date.now()) {
  const record = answerRecord(question);
  if (!record) return 72;

  let score = 0;
  const dueAgeDays = record.nextDueAt ? Math.max(0, (now - record.nextDueAt) / DAY_MS) : 0;

  if (record.nextDueAt && record.nextDueAt <= now) score += 95 + Math.min(35, dueAgeDays * 8);
  if (record.lastGrade === "wrong") score += 70;
  if (record.lastGrade === "unsure") score += 48;
  score += Math.min(45, (record.wrongCount || 0) * 18);
  score -= Math.min(35, (record.correctStreak || 0) * 12);

  const daysSinceLast = record.lastAnsweredAt ? (now - record.lastAnsweredAt) / DAY_MS : 7;
  if (daysSinceLast >= 7) score += 18;
  if (daysSinceLast >= 14) score += 22;

  return score;
}

function diversifyByStage(sortedQuestions, limit) {
  const picked = [];
  const stageCounts = new Map();

  for (const question of sortedQuestions) {
    const count = stageCounts.get(question.stage_id) || 0;
    const softLimit = Math.max(2, Math.ceil(limit / Math.max(1, data.stages.length / 2)));
    if (count >= softLimit && picked.length < limit - 2) continue;
    picked.push(question);
    stageCounts.set(question.stage_id, count + 1);
    if (picked.length >= limit) break;
  }

  if (picked.length < limit) {
    for (const question of sortedQuestions) {
      if (!picked.includes(question)) picked.push(question);
      if (picked.length >= limit) break;
    }
  }

  return picked;
}

function buildAdaptiveTest() {
  const ds = datasetState();
  normalizeSelectedStages();

  const size = Number(els.testSizeSelect.value || 10);
  const stageIds = new Set(ds.selectedStageIds);
  const pool = data.questions.filter((question) => stageIds.has(question.stage_id));
  const now = Date.now();

  const unseen = pool.filter((question) => !answerRecord(question));
  const due = pool.filter((question) => isDue(question, now));
  const weak = pool.filter((question) => {
    const record = answerRecord(question);
    return record && ((record.wrongCount || 0) > 0 || record.lastGrade === "unsure");
  });

  const sorted = [...pool].sort((a, b) => {
    const priority = priorityScore(b, now) - priorityScore(a, now);
    if (priority !== 0) return priority;
    return a.id.localeCompare(b.id);
  });

  const mustInclude = [...due, ...weak, ...unseen].filter((question, index, all) => {
    return all.findIndex((item) => item.id === question.id) === index;
  });

  const merged = [...mustInclude, ...sorted].filter((question, index, all) => {
    return all.findIndex((item) => item.id === question.id) === index;
  });

  const picked = diversifyByStage(merged, size);
  ds.activeTest = {
    id: `test-${Date.now()}`,
    createdAt: Date.now(),
    questionIds: picked.map((question) => question.id),
    cursor: 0,
    size,
    stats: {
      due: due.length,
      weak: weak.length,
      unseen: unseen.length,
      pool: pool.length,
    },
  };

  state.mode = "test";
  saveState();
  renderAll();
  renderQuestion();
}

function chooseDailyQuestion() {
  const ds = datasetState();
  const now = Date.now();
  const due = data.questions
    .filter((question) => isDue(question, now) && !isAnsweredToday(question))
    .sort((a, b) => priorityScore(b, now) - priorityScore(a, now));

  if (due.length > 0) {
    els.questionMode.textContent = "復習問題";
    return due[0];
  }

  const stage = getCurrentStage();
  const stageQuestions = getQuestionsByStage(stage.id);
  const fresh = stageQuestions.find((question) => !answerRecord(question) && !isAnsweredToday(question));
  if (fresh) {
    els.questionMode.textContent = "今日の問題";
    return fresh;
  }

  const repeat = stageQuestions
    .filter((question) => !isAnsweredToday(question))
    .sort((a, b) => priorityScore(b, now) - priorityScore(a, now))[0];
  if (repeat) {
    els.questionMode.textContent = "ステージ復習";
    return repeat;
  }

  const allFresh = data.questions.find((question) => !answerRecord(question) && !isAnsweredToday(question));
  if (allFresh) {
    els.questionMode.textContent = "先取り問題";
    return allFresh;
  }

  const any = data.questions
    .filter((question) => !isAnsweredToday(question))
    .sort((a, b) => priorityScore(b, now) - priorityScore(a, now))[0];
  if (any) {
    els.questionMode.textContent = "総復習";
    return any;
  }

  return null;
}

function chooseTestQuestion() {
  const ds = datasetState();
  if (!ds.activeTest || ds.activeTest.questionIds.length === 0) {
    buildAdaptiveTest();
  }

  const test = ds.activeTest;
  const nextId = test.questionIds[test.cursor];
  const question = data.questions.find((item) => item.id === nextId);
  if (!question) return null;

  els.questionMode.textContent = `確認テスト ${test.cursor + 1}/${test.questionIds.length}`;
  return question;
}

function chooseQuestion() {
  if (state.mode === "test") return chooseTestQuestion();
  return chooseDailyQuestion();
}

function renderQuestion() {
  currentQuestion = chooseQuestion();
  els.answerInput.value = "";
  els.answerPanel.classList.add("hidden");

  if (!currentQuestion) {
    els.questionMode.textContent = "完了";
    els.questionDifficulty.textContent = "";
    els.questionText.textContent = "今ある問題は一通り終わりました。確認テストを作るか、別のステージへ進んでください。";
    els.showAnswerButton.disabled = true;
    return;
  }

  els.showAnswerButton.disabled = false;
  els.questionDifficulty.textContent = currentQuestion.difficulty || "basic";
  els.questionText.textContent = currentQuestion.prompt;
  els.correctAnswer.textContent = currentQuestion.answer;
  els.explanation.textContent = currentQuestion.explanation || "";
}

function updateStreakAfterLearning() {
  const ds = datasetState();
  const today = todayKey();
  if (ds.lastLearningDate === today) return;

  const yesterday = todayKey(new Date(Date.now() - DAY_MS));
  ds.streakDays = ds.lastLearningDate === yesterday ? ds.streakDays + 1 : 1;
  ds.lastLearningDate = today;
}

function nextIntervalDays(grade, record) {
  const correctStreak = grade === "correct" ? (record?.correctStreak || 0) + 1 : 0;
  if (grade === "wrong") return 1;
  if (grade === "unsure") return 1;
  if (correctStreak <= 1) return 3;
  if (correctStreak === 2) return 7;
  if (correctStreak === 3) return 14;
  return 30;
}

function gradeLabel(grade) {
  if (grade === "correct") return "正解";
  if (grade === "unsure") return "自信なし";
  return "不正解";
}

function recordAnswer(grade) {
  if (!currentQuestion) return;

  const ds = datasetState();
  const previous = ds.answers[currentQuestion.id] || {
    attempts: 0,
    correctStreak: 0,
    wrongCount: 0,
  };
  const now = Date.now();
  const interval = nextIntervalDays(grade, previous);
  const correctStreak = grade === "correct" ? previous.correctStreak + 1 : 0;

  ds.answers[currentQuestion.id] = {
    attempts: previous.attempts + 1,
    correctStreak,
    wrongCount: previous.wrongCount + (grade === "wrong" ? 1 : 0),
    lastGrade: grade,
    lastAnswerText: els.answerInput.value.trim(),
    lastAnsweredAt: now,
    nextDueAt: now + interval * DAY_MS,
  };

  if (!ds.todayAnsweredIds.includes(currentQuestion.id)) {
    ds.todayAnsweredIds.push(currentQuestion.id);
  }

  if (state.mode === "test" && ds.activeTest) {
    ds.activeTest.cursor += 1;
    if (ds.activeTest.cursor >= ds.activeTest.questionIds.length) {
      ds.activeTest.finishedAt = now;
    }
  }

  updateStreakAfterLearning();
  ds.lastLearningFinishedAt = now;
  ds.recentLog = [
    {
      questionId: currentQuestion.id,
      prompt: currentQuestion.prompt,
      answer: currentQuestion.answer,
      grade,
      at: now,
    },
    ...ds.recentLog,
  ].slice(0, 8);

  saveState();
  scheduleNotificationCheck();
  renderAll();
  renderQuestion();
}

function renderDatasetSelect() {
  els.datasetSelect.innerHTML = "";
  catalog.datasets.forEach((dataset) => {
    const option = document.createElement("option");
    option.value = dataset.id;
    option.textContent = dataset.title;
    option.selected = dataset.id === activeDataset.id;
    els.datasetSelect.append(option);
  });
}

function renderMode() {
  els.dailyModeButton.classList.toggle("is-active", state.mode === "daily");
  els.testModeButton.classList.toggle("is-active", state.mode === "test");
  els.testBuilder.classList.toggle("hidden", state.mode !== "test");
}

function renderStageTrack() {
  const ds = datasetState();
  els.stageTrack.innerHTML = "";
  data.stages.forEach((stage, index) => {
    const dot = document.createElement("button");
    dot.className = "stage-dot";
    dot.type = "button";
    dot.title = stage.name;
    if (index < ds.currentStageIndex) dot.classList.add("is-done");
    if (index === ds.currentStageIndex) dot.classList.add("is-active");
    dot.addEventListener("click", () => {
      ds.currentStageIndex = index;
      saveState();
      renderAll();
      renderQuestion();
    });
    els.stageTrack.append(dot);
  });
}

function renderStageToc() {
  const ds = datasetState();
  els.stageToc.innerHTML = "";
  data.stages.forEach((stage, index) => {
    const progress = stageCompletion(stage.id);
    const button = document.createElement("button");
    button.className = "toc-item";
    button.type = "button";
    if (index === ds.currentStageIndex) button.classList.add("is-active");

    const number = document.createElement("span");
    number.className = "toc-number";
    number.textContent = `Stage ${index + 1}`;

    const name = document.createElement("strong");
    name.textContent = stage.name;

    const count = document.createElement("span");
    count.className = "toc-progress";
    count.textContent = `${progress.answered}/${progress.total}`;

    button.append(number, name, count);
    button.addEventListener("click", () => {
      ds.currentStageIndex = index;
      state.mode = "daily";
      saveState();
      renderAll();
      renderQuestion();
    });
    els.stageToc.append(button);
  });
}

function renderStageFilter() {
  const ds = datasetState();
  normalizeSelectedStages();
  els.stageFilter.innerHTML = "";
  data.stages.forEach((stage) => {
    const label = document.createElement("label");
    label.className = "stage-check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = ds.selectedStageIds.includes(stage.id);
    input.addEventListener("change", () => {
      if (input.checked) {
        ds.selectedStageIds.push(stage.id);
      } else {
        ds.selectedStageIds = ds.selectedStageIds.filter((id) => id !== stage.id);
      }
      if (ds.selectedStageIds.length === 0) ds.selectedStageIds = [stage.id];
      saveState();
    });
    const span = document.createElement("span");
    span.textContent = stage.name;
    label.append(input, span);
    els.stageFilter.append(label);
  });
}

function renderStage() {
  const ds = datasetState();
  const stage = getCurrentStage();
  const progress = stageCompletion(stage.id);
  els.stageName.textContent = stage.name;
  els.stageNumber.textContent = String(ds.currentStageIndex + 1);
  els.stageProgress.textContent = `${progress.answered}/${progress.total}`;
  renderStageTrack();
  renderStageToc();
}

function renderCountdown() {
  const ds = datasetState();
  els.testDateInput.value = ds.testDate || "";
  if (!ds.testDate) {
    els.testCountdown.textContent = "未設定";
    return;
  }

  const today = new Date(todayKey());
  const testDate = new Date(`${ds.testDate}T00:00:00`);
  const diff = Math.ceil((testDate - today) / DAY_MS);
  if (diff > 0) els.testCountdown.textContent = `あと${diff}日`;
  else if (diff === 0) els.testCountdown.textContent = "今日";
  else els.testCountdown.textContent = "終了";
}

function renderRecentLog() {
  const ds = datasetState();
  els.recentLog.innerHTML = "";
  if (ds.recentLog.length === 0) {
    const empty = document.createElement("p");
    empty.className = "explanation";
    empty.textContent = "まだ記録はありません。";
    els.recentLog.append(empty);
    return;
  }

  ds.recentLog.forEach((item) => {
    const row = document.createElement("div");
    row.className = "log-item";
    const title = document.createElement("strong");
    title.textContent = `${gradeLabel(item.grade)}: ${item.answer}`;
    const prompt = document.createElement("span");
    prompt.textContent = item.prompt;
    row.append(title, prompt);
    els.recentLog.append(row);
  });
}

function renderTestPlan() {
  const ds = datasetState();
  if (!ds.activeTest) {
    els.testPlanSummary.textContent = "未作成";
    return;
  }
  const test = ds.activeTest;
  const remaining = Math.max(0, test.questionIds.length - test.cursor);
  els.testPlanSummary.textContent = `残り${remaining}問`;
  els.algorithmNote.textContent = `候補${test.stats.pool}問から、復習期限${test.stats.due}問・苦手${test.stats.weak}問・未出題${test.stats.unseen}問を優先。`;
}

function renderNotificationButton() {
  if (!("Notification" in window)) {
    els.notificationButton.textContent = "通知非対応";
    els.notificationButton.disabled = true;
    return;
  }

  if (Notification.permission === "granted") {
    els.notificationButton.textContent = "通知OK";
  } else if (Notification.permission === "denied") {
    els.notificationButton.textContent = "通知ブロック中";
  } else {
    els.notificationButton.textContent = "通知を許可";
  }
}

function renderAll() {
  rolloverDayIfNeeded();
  const ds = datasetState();
  const dueCount = data.questions.filter((question) => isDue(question)).length;
  els.datasetEyebrow.textContent = `${activeDataset.subject} ${activeDataset.field} / ${activeDataset.mode === "periodic" ? "定期対策" : "高校受験"}`;
  els.streakDays.textContent = String(ds.streakDays || 0);
  els.todayCount.textContent = `${ds.todayAnsweredIds.length}/10`;
  els.dueCount.textContent = String(dueCount);
  renderDatasetSelect();
  renderMode();
  renderStage();
  renderStageFilter();
  renderCountdown();
  renderTestPlan();
  renderRecentLog();
  renderNotificationButton();
}

function showAnswer() {
  if (!currentQuestion) return;
  els.answerPanel.classList.remove("hidden");
}

function nextQuestion() {
  if (state.mode === "test") {
    const ds = datasetState();
    if (!ds.activeTest || ds.activeTest.cursor >= ds.activeTest.questionIds.length) {
      buildAdaptiveTest();
      return;
    }
  }
  renderQuestion();
}

function advanceStage() {
  const ds = datasetState();
  ds.currentStageIndex = Math.min(ds.currentStageIndex + 1, data.stages.length - 1);
  saveState();
  renderAll();
  renderQuestion();
}

function resetTodayOnly() {
  const ds = datasetState();
  ds.todayAnsweredIds = [];
  ds.activeTest = null;
  saveState();
  renderAll();
  renderQuestion();
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) return;
  if (Notification.permission === "default") {
    await Notification.requestPermission();
  }
  renderNotificationButton();
  scheduleNotificationCheck();
}

function sendStudyNotification() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  new Notification("今日の10問", {
    body: "前回の学習から24時間たちました。社会を10問だけ進めよう。",
    tag: "social-study-daily",
  });
}

function scheduleNotificationCheck() {
  clearTimeout(notificationTimer);
  const ds = datasetState();
  if (!ds.lastLearningFinishedAt) return;

  const dueAt = ds.lastLearningFinishedAt + DAY_MS;
  const wait = Math.max(0, dueAt - Date.now());
  notificationTimer = window.setTimeout(() => {
    if (todayKey() !== ds.lastLearningDate) sendStudyNotification();
  }, wait);
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js");
  } catch {
    // The prototype works without offline cache.
  }
}

async function loadDataset(datasetId) {
  activeDataset = catalog.datasets.find((dataset) => dataset.id === datasetId) || catalog.datasets[0];
  state.activeDatasetId = activeDataset.id;
  data = await fetch(catalogUrl(activeDataset.question_url)).then((response) => response.json());
  datasetState();
  normalizeSelectedStages();
  saveState();
}

async function changeDataset(datasetId) {
  await loadDataset(datasetId);
  renderAll();
  renderQuestion();
}

function setMode(mode) {
  state.mode = mode;
  if (mode === "test" && !datasetState().activeTest) buildAdaptiveTest();
  saveState();
  renderAll();
  renderQuestion();
}

function bindEvents() {
  els.datasetSelect.addEventListener("change", (event) => changeDataset(event.target.value));
  els.dailyModeButton.addEventListener("click", () => setMode("daily"));
  els.testModeButton.addEventListener("click", () => setMode("test"));
  els.buildTestButton.addEventListener("click", buildAdaptiveTest);
  els.showAnswerButton.addEventListener("click", showAnswer);
  els.nextQuestionButton.addEventListener("click", nextQuestion);
  els.advanceStageButton.addEventListener("click", advanceStage);
  els.resetTodayButton.addEventListener("click", resetTodayOnly);
  els.notificationButton.addEventListener("click", requestNotificationPermission);
  els.testDateInput.addEventListener("change", (event) => {
    datasetState().testDate = event.target.value;
    saveState();
    renderCountdown();
  });

  document.querySelectorAll(".grade-button").forEach((button) => {
    button.addEventListener("click", () => recordAnswer(button.dataset.grade));
  });
}

async function init() {
  catalog = await fetch(CATALOG_URL).then((response) => response.json());
  state = loadState();
  await loadDataset(state.activeDatasetId || catalog.datasets[0].id);
  bindEvents();
  renderAll();
  renderQuestion();
  scheduleNotificationCheck();
  registerServiceWorker();
}

init().catch((error) => {
  els.questionText.textContent = "読み込みに失敗しました。教材データの場所を確認してください。";
  console.error(error);
});
