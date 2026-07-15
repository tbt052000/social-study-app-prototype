const DATA_URL = "../history_test_2026_07_questions.json";
const STORAGE_KEY = "social-study-prototype-v1";
const DAY_MS = 24 * 60 * 60 * 1000;

const els = {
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
  questionMode: document.querySelector("#questionMode"),
  questionDifficulty: document.querySelector("#questionDifficulty"),
  questionText: document.querySelector("#questionText"),
  answerInput: document.querySelector("#answerInput"),
  voiceButton: document.querySelector("#voiceButton"),
  showAnswerButton: document.querySelector("#showAnswerButton"),
  answerPanel: document.querySelector("#answerPanel"),
  correctAnswer: document.querySelector("#correctAnswer"),
  explanation: document.querySelector("#explanation"),
  nextQuestionButton: document.querySelector("#nextQuestionButton"),
  advanceStageButton: document.querySelector("#advanceStageButton"),
  resetTodayButton: document.querySelector("#resetTodayButton"),
  recentLog: document.querySelector("#recentLog"),
};

let data;
let state;
let currentQuestion;
let recognition;
let notificationTimer;

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function defaultState() {
  return {
    currentStageIndex: 0,
    todayKey: todayKey(),
    todayAnsweredIds: [],
    streakDays: 0,
    lastLearningDate: null,
    lastLearningFinishedAt: null,
    testDate: "",
    answers: {},
    recentLog: [],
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

function rolloverDayIfNeeded() {
  const key = todayKey();
  if (state.todayKey !== key) {
    state.todayKey = key;
    state.todayAnsweredIds = [];
    saveState();
  }
}

function getCurrentStage() {
  return data.stages[state.currentStageIndex] || data.stages[0];
}

function getQuestionsByStage(stageId) {
  return data.questions.filter((question) => question.stage_id === stageId);
}

function isDue(question, now = Date.now()) {
  const record = state.answers[question.id];
  if (!record) return false;
  return record.nextDueAt && record.nextDueAt <= now;
}

function isAnsweredToday(question) {
  return state.todayAnsweredIds.includes(question.id);
}

function stageCompletion(stageId) {
  const questions = getQuestionsByStage(stageId);
  const answered = questions.filter((question) => state.answers[question.id]?.attempts > 0);
  return { total: questions.length, answered: answered.length };
}

function chooseQuestion() {
  const now = Date.now();
  const due = data.questions
    .filter((question) => isDue(question, now) && !isAnsweredToday(question))
    .sort((a, b) => (state.answers[a.id].nextDueAt || 0) - (state.answers[b.id].nextDueAt || 0));

  if (due.length > 0) {
    els.questionMode.textContent = "復習問題";
    return due[0];
  }

  const stage = getCurrentStage();
  const stageQuestions = getQuestionsByStage(stage.id);
  const fresh = stageQuestions.find((question) => !state.answers[question.id] && !isAnsweredToday(question));
  if (fresh) {
    els.questionMode.textContent = "今日の問題";
    return fresh;
  }

  const repeat = stageQuestions.find((question) => !isAnsweredToday(question));
  if (repeat) {
    els.questionMode.textContent = "ステージ復習";
    return repeat;
  }

  const allFresh = data.questions.find((question) => !state.answers[question.id] && !isAnsweredToday(question));
  if (allFresh) {
    els.questionMode.textContent = "先取り問題";
    return allFresh;
  }

  return null;
}

function renderQuestion() {
  currentQuestion = chooseQuestion();
  els.answerInput.value = "";
  els.answerPanel.classList.add("hidden");

  if (!currentQuestion) {
    els.questionMode.textContent = "完了";
    els.questionDifficulty.textContent = "";
    els.questionText.textContent = "今ある問題は一通り終わりました。復習予定日が来たらまた出題されます。";
    els.showAnswerButton.disabled = true;
    els.voiceButton.disabled = true;
    return;
  }

  els.showAnswerButton.disabled = false;
  els.voiceButton.disabled = false;
  els.questionDifficulty.textContent = currentQuestion.difficulty;
  els.questionText.textContent = currentQuestion.prompt;
  els.correctAnswer.textContent = currentQuestion.answer;
  els.explanation.textContent = currentQuestion.explanation || "";
}

function updateStreakAfterLearning() {
  const today = todayKey();
  if (state.lastLearningDate === today) return;

  const yesterday = todayKey(new Date(Date.now() - DAY_MS));
  state.streakDays = state.lastLearningDate === yesterday ? state.streakDays + 1 : 1;
  state.lastLearningDate = today;
}

function nextIntervalForGrade(grade) {
  if (grade === "correct") return 3;
  if (grade === "unsure") return 1;
  return 1;
}

function gradeLabel(grade) {
  if (grade === "correct") return "正解";
  if (grade === "unsure") return "自信なし";
  return "不正解";
}

function recordAnswer(grade) {
  if (!currentQuestion) return;

  const previous = state.answers[currentQuestion.id] || {
    attempts: 0,
    correctStreak: 0,
    wrongCount: 0,
  };
  const now = Date.now();
  const interval = nextIntervalForGrade(grade);
  const correctStreak = grade === "correct" ? previous.correctStreak + 1 : 0;

  state.answers[currentQuestion.id] = {
    attempts: previous.attempts + 1,
    correctStreak,
    wrongCount: previous.wrongCount + (grade === "wrong" ? 1 : 0),
    lastGrade: grade,
    lastAnswerText: els.answerInput.value.trim(),
    lastAnsweredAt: now,
    nextDueAt: now + interval * DAY_MS,
  };

  if (!state.todayAnsweredIds.includes(currentQuestion.id)) {
    state.todayAnsweredIds.push(currentQuestion.id);
  }

  updateStreakAfterLearning();
  state.lastLearningFinishedAt = now;
  state.recentLog = [
    {
      questionId: currentQuestion.id,
      prompt: currentQuestion.prompt,
      answer: currentQuestion.answer,
      grade,
      at: now,
    },
    ...state.recentLog,
  ].slice(0, 6);

  saveState();
  scheduleNotificationCheck();
  renderAll();
  renderQuestion();
}

function renderStageTrack() {
  els.stageTrack.innerHTML = "";
  data.stages.forEach((stage, index) => {
    const dot = document.createElement("button");
    dot.className = "stage-dot";
    dot.type = "button";
    dot.title = stage.name;
    if (index < state.currentStageIndex) dot.classList.add("is-done");
    if (index === state.currentStageIndex) dot.classList.add("is-active");
    dot.addEventListener("click", () => {
      state.currentStageIndex = index;
      saveState();
      renderAll();
      renderQuestion();
    });
    els.stageTrack.append(dot);
  });
}

function renderStage() {
  const stage = getCurrentStage();
  const progress = stageCompletion(stage.id);
  els.stageName.textContent = stage.name;
  els.stageNumber.textContent = String(state.currentStageIndex + 1);
  els.stageProgress.textContent = `${progress.answered}/${progress.total}`;
  renderStageTrack();
}

function renderCountdown() {
  els.testDateInput.value = state.testDate || "";
  if (!state.testDate) {
    els.testCountdown.textContent = "未設定";
    return;
  }

  const today = new Date(todayKey());
  const testDate = new Date(`${state.testDate}T00:00:00`);
  const diff = Math.ceil((testDate - today) / DAY_MS);
  if (diff > 0) els.testCountdown.textContent = `あと${diff}日`;
  else if (diff === 0) els.testCountdown.textContent = "今日";
  else els.testCountdown.textContent = "終了";
}

function renderRecentLog() {
  els.recentLog.innerHTML = "";
  if (state.recentLog.length === 0) {
    const empty = document.createElement("p");
    empty.className = "explanation";
    empty.textContent = "まだ記録はありません。";
    els.recentLog.append(empty);
    return;
  }

  state.recentLog.forEach((item) => {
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
  els.streakDays.textContent = String(state.streakDays || 0);
  els.todayCount.textContent = `${state.todayAnsweredIds.length}/10`;
  els.dueCount.textContent = String(data.questions.filter((question) => isDue(question)).length);
  renderStage();
  renderCountdown();
  renderRecentLog();
  renderNotificationButton();
}

function showAnswer() {
  if (!currentQuestion) return;
  els.answerPanel.classList.remove("hidden");
}

function advanceStage() {
  state.currentStageIndex = Math.min(state.currentStageIndex + 1, data.stages.length - 1);
  saveState();
  renderAll();
  renderQuestion();
}

function resetTodayOnly() {
  state.todayAnsweredIds = [];
  saveState();
  renderAll();
  renderQuestion();
}

function setupVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    els.voiceButton.disabled = true;
    els.voiceButton.textContent = "音声非対応";
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "ja-JP";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.addEventListener("result", (event) => {
    els.answerInput.value = event.results[0][0].transcript;
  });
  recognition.addEventListener("end", () => {
    els.voiceButton.textContent = "音声入力";
  });
}

function startVoiceInput() {
  if (!recognition) return;
  els.voiceButton.textContent = "聞き取り中";
  recognition.start();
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
  if (!state.lastLearningFinishedAt) return;

  const dueAt = state.lastLearningFinishedAt + DAY_MS;
  const wait = Math.max(0, dueAt - Date.now());
  notificationTimer = window.setTimeout(() => {
    if (todayKey() !== state.lastLearningDate) sendStudyNotification();
  }, wait);
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js");
  } catch {
    // Prototype should keep working even if service worker registration fails.
  }
}

function bindEvents() {
  els.showAnswerButton.addEventListener("click", showAnswer);
  els.nextQuestionButton.addEventListener("click", renderQuestion);
  els.advanceStageButton.addEventListener("click", advanceStage);
  els.resetTodayButton.addEventListener("click", resetTodayOnly);
  els.voiceButton.addEventListener("click", startVoiceInput);
  els.notificationButton.addEventListener("click", requestNotificationPermission);
  els.testDateInput.addEventListener("change", (event) => {
    state.testDate = event.target.value;
    saveState();
    renderCountdown();
  });

  document.querySelectorAll(".grade-button").forEach((button) => {
    button.addEventListener("click", () => recordAnswer(button.dataset.grade));
  });
}

async function init() {
  data = await fetch(DATA_URL).then((response) => response.json());
  state = loadState();
  rolloverDayIfNeeded();
  bindEvents();
  setupVoiceInput();
  renderAll();
  renderQuestion();
  scheduleNotificationCheck();
  registerServiceWorker();
}

init().catch((error) => {
  els.questionText.textContent = "読み込みに失敗しました。ファイルの場所を確認してください。";
  console.error(error);
});
