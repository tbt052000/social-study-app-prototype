const CATALOG_URL = "../data/catalog.json";
const STORAGE_KEY = "entrance-study-app-v3";
const LEGACY_STORAGE_KEY = "social-study-app-v2";
const DAY_MS = 24 * 60 * 60 * 1000;
const GRADE_LABELS = ["G1 基礎固め", "G2 標準定着", "G3 入試標準", "G4 偏差値60演習", "G5 合格圏維持"];

const els = {
  datasetEyebrow: document.querySelector("#datasetEyebrow"),
  datasetSelect: document.querySelector("#datasetSelect"),
  dailyModeButton: document.querySelector("#dailyModeButton"),
  testModeButton: document.querySelector("#testModeButton"),
  streakDays: document.querySelector("#streakDays"),
  todayCount: document.querySelector("#todayCount"),
  dueCount: document.querySelector("#dueCount"),
  stageNumber: document.querySelector("#stageNumber"),
  gradeName: document.querySelector("#gradeName"),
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
  monthlyStatus: document.querySelector("#monthlyStatus"),
  gradeDetail: document.querySelector("#gradeDetail"),
  gradeRule: document.querySelector("#gradeRule"),
  spiralStatus: document.querySelector("#spiralStatus"),
  alertStatus: document.querySelector("#alertStatus"),
  buildMonthlyButton: document.querySelector("#buildMonthlyButton"),
  questionMode: document.querySelector("#questionMode"),
  questionDifficulty: document.querySelector("#questionDifficulty"),
  questionText: document.querySelector("#questionText"),
  answerInput: document.querySelector("#answerInput"),
  showAnswerButton: document.querySelector("#showAnswerButton"),
  answerPanel: document.querySelector("#answerPanel"),
  correctAnswer: document.querySelector("#correctAnswer"),
  explanation: document.querySelector("#explanation"),
  solutionBox: document.querySelector("#solutionBox"),
  solutionSteps: document.querySelector("#solutionSteps"),
  retryVariantButton: document.querySelector("#retryVariantButton"),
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

const VARIANT_GENERATORS = {
  sc026: () => {
    const density = pick([0.8, 1.2, 1.5, 2.4, 2.7, 7.8]);
    const volume = pick([5, 8, 10, 12, 15, 20]);
    const mass = round(density * volume, 1);
    return calculationVariant({
      prompt: `質量${mass}g、体積${volume}cm3の物質の密度は何g/cm3？`,
      answer: `${formatNumber(density)}g/cm3`,
      accepted: [formatNumber(density), `${formatNumber(density)}g/cm3`],
      steps: [`密度=質量÷体積を使う。`, `${mass}÷${volume}=${formatNumber(density)}`, `単位はg/cm3で答える。`],
    });
  },
  sc056: () => gravityVariant(pick([100, 150, 200, 250, 300, 400, 500, 600])),
  sc120: () => {
    const density = pick([0.8, 1.2, 1.5, 2.4, 2.7]);
    const volume = pick([10, 15, 20, 25, 30]);
    const mass = round(density * volume, 1);
    return calculationVariant({
      prompt: `質量${mass}g、密度${formatNumber(density)}g/cm3の物質の体積は何cm3？`,
      answer: `${formatNumber(volume)}cm3`,
      accepted: [formatNumber(volume), `${formatNumber(volume)}cm3`],
      steps: [`体積=質量÷密度を使う。`, `${mass}÷${formatNumber(density)}=${formatNumber(volume)}`, `単位はcm3で答える。`],
    });
  },
  sc126: () => {
    const hot = pick([70, 80, 90, 100, 110]);
    const cold = pick([25, 30, 35, 40]);
    const crystal = hot - cold;
    return calculationVariant({
      prompt: `高温で100gの水に${hot}g溶け、低温で${cold}g溶ける物質がある。高温の飽和水溶液を低温に冷やすと何g結晶が出る？`,
      answer: `${crystal}g`,
      accepted: [String(crystal), `${crystal}g`],
      steps: [`高温で溶けていた量から、低温でも溶ける量を引く。`, `${hot}-${cold}=${crystal}`, `出てくる結晶は${crystal}g。`],
    });
  },
  sc134: () => {
    const copper = pick([1.6, 2.4, 3.2, 4.0, 4.8]);
    const oxygen = round(copper / 4, 1);
    const oxide = round(copper + oxygen, 1);
    return calculationVariant({
      prompt: `銅${formatNumber(copper)}gを完全に酸化すると酸化銅${formatNumber(oxide)}gになった。結びついた酸素は何g？`,
      answer: `${formatNumber(oxygen)}g`,
      accepted: [formatNumber(oxygen), `${formatNumber(oxygen)}g`],
      steps: [`酸素の質量=酸化銅の質量-銅の質量。`, `${formatNumber(oxide)}-${formatNumber(copper)}=${formatNumber(oxygen)}`, `酸素は${formatNumber(oxygen)}g。`],
    });
  },
  sc135: () => ratioVariant("銅", "酸素", 4, 1, pick([4, 8, 12, 16]), "必要？"),
  sc136: () => {
    const mg = pick([3, 6, 9, 12]);
    const oxygen = (mg / 3) * 2;
    const oxide = mg + oxygen;
    return calculationVariant({
      prompt: `マグネシウムと酸素が質量比3:2で結びつく。マグネシウム${mg}gが完全に酸化すると酸化マグネシウムは何g？`,
      answer: `${oxide}g`,
      accepted: [String(oxide), `${oxide}g`],
      steps: [`マグネシウム:酸素=3:2。`, `マグネシウム${mg}gなら酸素は${oxygen}g。`, `酸化マグネシウムは${mg}+${oxygen}=${oxide}g。`],
    });
  },
  sc147: () => {
    const seconds = pick([2, 3, 4, 5, 6]);
    const distance = seconds * 340;
    return calculationVariant({
      prompt: `花火が光ってから${seconds}秒後に音が聞こえた。花火までの距離は約何m？`,
      answer: `約${distance}m`,
      accepted: [String(distance), `${distance}m`, `約${distance}m`],
      steps: [`音は1秒間に約340m進む。`, `340×${seconds}=${distance}`, `距離は約${distance}m。`],
    });
  },
  sc148: () => {
    const baseForce = pick([1, 2, 3]);
    const baseStretch = baseForce * pick([2, 3, 4]);
    const force = pick([4, 5, 6, 8]);
    const stretch = round((baseStretch / baseForce) * force, 1);
    return calculationVariant({
      prompt: `ばねに${baseForce}Nの力を加えると${baseStretch}cmのびる。このばねに${force}N加えると何cmのびる？`,
      answer: `${formatNumber(stretch)}cm`,
      accepted: [formatNumber(stretch), `${formatNumber(stretch)}cm`],
      steps: [`ばねののびは力に比例する。`, `1Nあたり${formatNumber(baseStretch / baseForce)}cmのびる。`, `${formatNumber(baseStretch / baseForce)}×${force}=${formatNumber(stretch)}cm。`],
    });
  },
  sc149: () => gravityVariant(pick([100, 200, 300, 450, 500, 750, 1000])),
  sc150: () => {
    const force = pick([10, 20, 30, 50]);
    const area = pick([0.01, 0.02, 0.05, 0.1]);
    const pressure = force / area;
    return calculationVariant({
      prompt: `面積${formatNumber(area)}m2の面に${force}Nの力が垂直にはたらくとき、圧力は何Pa？`,
      answer: `${formatNumber(pressure)}Pa`,
      accepted: [formatNumber(pressure), `${formatNumber(pressure)}Pa`],
      steps: [`圧力=力÷面積を使う。`, `${force}÷${formatNumber(area)}=${formatNumber(pressure)}`, `単位はPa。`],
    });
  },
  sc158: () => {
    const a = pick([5, 10, 15, 20]);
    const b = pick([10, 20, 30, 40]);
    return calculationVariant({
      prompt: `抵抗${a}Ωと${b}Ωを直列につないだ合成抵抗は何Ω？`,
      answer: `${a + b}Ω`,
      accepted: [String(a + b), `${a + b}Ω`],
      steps: [`直列回路では抵抗を足す。`, `${a}+${b}=${a + b}`, `合成抵抗は${a + b}Ω。`],
    });
  },
  sc160: () => {
    const voltage1 = pick([2, 3, 4, 5]);
    const current1 = pick([0.1, 0.2, 0.3, 0.4]);
    const voltage2 = voltage1 * pick([2, 3]);
    const current2 = round(current1 * (voltage2 / voltage1), 1);
    return calculationVariant({
      prompt: `${voltage1}Vの電圧で${formatNumber(current1)}A流れる抵抗に、${voltage2}Vをかけると電流は何A？`,
      answer: `${formatNumber(current2)}A`,
      accepted: [formatNumber(current2), `${formatNumber(current2)}A`],
      steps: [`抵抗が同じなら、電流は電圧に比例する。`, `電圧が${voltage2 / voltage1}倍なので、電流も${voltage2 / voltage1}倍。`, `${formatNumber(current1)}×${voltage2 / voltage1}=${formatNumber(current2)}A。`],
    });
  },
  sc162: () => {
    const power = pick([100, 150, 200, 300, 500]);
    const seconds = pick([30, 60, 120]);
    const energy = power * seconds;
    return calculationVariant({
      prompt: `${power}Wの器具を${seconds}秒使ったときの電力量は何J？`,
      answer: `${energy}J`,
      accepted: [String(energy), `${energy}J`],
      steps: [`電力量=電力×時間。`, `${power}×${seconds}=${energy}`, `電力量は${energy}J。`],
    });
  },
  sc165: () => workVariant(pick([5, 10, 15, 20]), pick([2, 3, 4, 5])),
  sc166: () => {
    const work = pick([30, 40, 60, 90, 120]);
    const seconds = pick([5, 10, 15]);
    const rate = work / seconds;
    return calculationVariant({
      prompt: `${work}Jの仕事を${seconds}秒で行ったときの仕事率は何W？`,
      answer: `${formatNumber(rate)}W`,
      accepted: [formatNumber(rate), `${formatNumber(rate)}W`],
      steps: [`仕事率=仕事÷時間。`, `${work}÷${seconds}=${formatNumber(rate)}`, `仕事率は${formatNumber(rate)}W。`],
    });
  },
  sc176: () => {
    const distance1 = pick([60, 80, 100, 120]);
    const time1 = distance1 / pick([8, 10, 20]);
    const multiplier = pick([2, 3]);
    const distance2 = distance1 * multiplier;
    const time2 = time1 * multiplier;
    return calculationVariant({
      prompt: `震源からの距離が${distance1}kmで初期微動継続時間が${formatNumber(time1)}秒なら、距離${distance2}kmでは何秒？`,
      answer: `${formatNumber(time2)}秒`,
      accepted: [formatNumber(time2), `${formatNumber(time2)}秒`],
      steps: [`初期微動継続時間は震源からの距離に比例する。`, `距離が${multiplier}倍なので時間も${multiplier}倍。`, `${formatNumber(time1)}×${multiplier}=${formatNumber(time2)}秒。`],
    });
  },
  sc181: () => {
    const saturated = pick([10, 16, 20, 25]);
    const humidity = pick([40, 50, 60, 80]);
    const vapor = round(saturated * humidity / 100, 1);
    return calculationVariant({
      prompt: `飽和水蒸気量が${formatNumber(saturated)}g/m3、実際の水蒸気量が${formatNumber(vapor)}g/m3の湿度は？`,
      answer: `${humidity}%`,
      accepted: [String(humidity), `${humidity}%`],
      steps: [`湿度=実際の水蒸気量÷飽和水蒸気量×100。`, `${formatNumber(vapor)}÷${formatNumber(saturated)}×100=${humidity}`, `湿度は${humidity}%。`],
    });
  },
};

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function round(value, digits = 0) {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function formatNumber(value) {
  return Number.isInteger(value) ? String(value) : String(round(value, 2));
}

function calculationVariant({ prompt, answer, accepted, steps }) {
  return {
    prompt,
    answer,
    accepted_answers: accepted,
    explanation: steps.join(" "),
    solution_steps: steps,
  };
}

function gravityVariant(grams) {
  const newton = grams / 100;
  return calculationVariant({
    prompt: `質量${grams}gの物体にはたらく重力は約何N？`,
    answer: `${formatNumber(newton)}N`,
    accepted: [formatNumber(newton), `${formatNumber(newton)}N`, `${formatNumber(newton)}ニュートン`],
    steps: [`100gにはたらく重力を約1Nとして考える。`, `${grams}÷100=${formatNumber(newton)}`, `重力は約${formatNumber(newton)}N。`],
  });
}

function ratioVariant(material, partner, materialRatio, partnerRatio, materialMass, suffix) {
  const partnerMass = (materialMass / materialRatio) * partnerRatio;
  return calculationVariant({
    prompt: `${material}と${partner}が質量比${materialRatio}:${partnerRatio}で結びつく。${material}${materialMass}gが完全に反応すると${partner}は何g${suffix}`,
    answer: `${formatNumber(partnerMass)}g`,
    accepted: [formatNumber(partnerMass), `${formatNumber(partnerMass)}g`],
    steps: [`${material}:${partner}=${materialRatio}:${partnerRatio}。`, `${material}${materialMass}gは${materialRatio}の${formatNumber(materialMass / materialRatio)}倍。`, `${partnerRatio}×${formatNumber(materialMass / materialRatio)}=${formatNumber(partnerMass)}g。`],
  });
}

function workVariant(force, distance) {
  const work = force * distance;
  return calculationVariant({
    prompt: `力${force}Nで物体を${distance}m動かしたときの仕事は何J？`,
    answer: `${work}J`,
    accepted: [String(work), `${work}J`],
    steps: [`仕事=力×距離。`, `${force}×${distance}=${work}`, `仕事は${work}J。`],
  });
}

function withGeneratedVariant(question, force = false) {
  const generator = VARIANT_GENERATORS[question.id];
  if (!generator) {
    if (activeDataset?.subject === "社会" && (force || Math.random() <= 0.55)) {
      return socialVariant(question);
    }
    return question;
  }
  if (!force && Math.random() > 0.65) return question;
  const variant = generator();
  return {
    ...question,
    ...variant,
    base_id: question.id,
    is_generated_variant: true,
  };
}

function canGenerateVariant(question) {
  return Boolean(VARIANT_GENERATORS[question.base_id || question.id] || activeDataset?.subject === "社会");
}

function socialVariant(question) {
  const patterns = [
    () => ({
      prompt: `次の説明にあてはまる語句を答えなさい。${question.explanation || question.prompt}`,
      answer: question.answer,
      accepted_answers: question.accepted_answers,
      explanation: `${question.answer}は、${question.explanation || "この説明と結びつけて覚える用語です。"}`,
      solution_steps: [
        "説明文の中から、時代・地域・制度・人物の手がかりを探す。",
        `この問題の中心語は「${question.answer}」。`,
        question.explanation || "答えだけでなく、説明文とセットで覚える。",
      ],
    }),
    () => ({
      prompt: `「${question.answer}」について、入試で一緒に押さえるべき内容を1つ説明しなさい。`,
      answer: question.explanation || question.answer,
      accepted_answers: [question.explanation || question.answer, question.answer],
      explanation: question.explanation || `${question.answer}の意味を、自分の言葉で説明できるようにします。`,
      solution_steps: [
        "用語だけを思い出して終わらせない。",
        "いつ・どこで・だれが・何のために、のどれかを入れて説明する。",
        question.explanation || `まずは「${question.answer}」の意味を短く説明する。`,
      ],
    }),
    () => ({
      prompt: `「${question.answer}」と最も関係が深い単元・テーマを答えなさい。`,
      answer: (question.tags || [getCurrentStage()?.name || activeDataset.field])[0],
      accepted_answers: question.tags || [getCurrentStage()?.name || activeDataset.field],
      explanation: `${question.answer}は「${(question.tags || []).join("・") || getCurrentStage()?.name || activeDataset.field}」と結びつけて整理します。`,
      solution_steps: [
        "社会は用語単体ではなく、単元・時代・テーマで束ねる。",
        `「${question.answer}」から連想するタグを確認する。`,
        `関連テーマ: ${(question.tags || []).join("・") || getCurrentStage()?.name || activeDataset.field}`,
      ],
    }),
  ];
  const variant = pick(patterns)();
  return {
    ...question,
    ...variant,
    base_id: question.id,
    is_generated_variant: true,
  };
}

function renderSolutionSteps(question) {
  const steps = question.solution_steps || defaultSolutionSteps(question);
  els.solutionSteps.innerHTML = "";
  els.solutionBox.classList.toggle("hidden", steps.length === 0);
  steps.forEach((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    els.solutionSteps.append(item);
  });
}

function defaultSolutionSteps(question) {
  if (!question || activeDataset?.subject !== "社会") return [];
  return [
    "まず、問題文から時代・地域・制度・人物の手がかりを探す。",
    question.explanation || `答えの「${question.answer}」を、関連する出来事や制度とセットで確認する。`,
    "最後に、同じ用語を説明文から答えられるか確認する。",
  ];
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
    gradeLevel: 1,
    monthlyHistory: [],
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
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY) || "{}";
    return { ...defaultState(), ...JSON.parse(saved) };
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
  if (!record) return 72 + difficultyWeight(question);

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
  score += weeklySpiralBoost(question, now);
  score += difficultyWeight(question);

  return score;
}

function difficultyWeight(question) {
  if (question.difficulty === "advanced") return 14;
  if (question.difficulty === "standard") return 7;
  return 0;
}

function sharesTag(a, b) {
  const tags = new Set(a.tags || []);
  return (b.tags || []).some((tag) => tags.has(tag));
}

function weeklySpiralBoost(question, now = Date.now()) {
  const ds = datasetState();
  const min = now - 8 * DAY_MS;
  const max = now - 6 * DAY_MS;
  return Object.entries(ds.answers).some(([id, record]) => {
    if (!record?.lastAnsweredAt || record.lastAnsweredAt < min || record.lastAnsweredAt > max) return false;
    const previous = data.questions.find((item) => item.id === id);
    return previous && previous.id !== question.id && (previous.stage_id === question.stage_id || sharesTag(previous, question));
  })
    ? 32
    : 0;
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
  buildTest("check", Number(els.testSizeSelect.value || 10));
}

function buildMonthlyExam() {
  const ds = datasetState();
  ds.selectedStageIds = data.stages.map((stage) => stage.id);
  buildTest("monthly", 20);
}

function buildTest(kind, size) {
  const ds = datasetState();
  normalizeSelectedStages();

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

  const advanced = pool.filter((question) => question.difficulty === "advanced");
  const mustInclude = [...due, ...weak, ...advanced, ...unseen].filter((question, index, all) => {
    return all.findIndex((item) => item.id === question.id) === index;
  });

  const merged = [...mustInclude, ...sorted].filter((question, index, all) => {
    return all.findIndex((item) => item.id === question.id) === index;
  });

  const picked = diversifyByStage(merged, size);
  ds.activeTest = {
    id: `test-${Date.now()}`,
    createdAt: Date.now(),
    kind,
    questionIds: picked.map((question) => question.id),
    cursor: 0,
    size,
    correctCount: 0,
    gradedCount: 0,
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
  const pickedQuestion = chooseQuestion();
  currentQuestion = pickedQuestion ? withGeneratedVariant(pickedQuestion) : null;
  els.answerInput.value = "";
  els.answerPanel.classList.add("hidden");
  els.retryVariantButton.classList.add("hidden");
  setGradeButtonsEnabled(true);

  if (!currentQuestion) {
    els.questionMode.textContent = "完了";
    els.questionDifficulty.textContent = "";
    els.questionText.textContent = "今ある問題は一通り終わりました。確認テストを作るか、別のステージへ進んでください。";
    els.showAnswerButton.disabled = true;
    return;
  }

  els.showAnswerButton.disabled = false;
  els.questionDifficulty.textContent = currentQuestion.difficulty || "basic";
  if (currentQuestion.is_generated_variant) {
    const variantLabel = activeDataset?.subject === "社会" ? "聞き方替え" : "数字替え";
    els.questionDifficulty.textContent = `${currentQuestion.difficulty || "basic"} / ${variantLabel}`;
  }
  els.questionText.textContent = currentQuestion.prompt;
  els.correctAnswer.textContent = currentQuestion.answer;
  els.explanation.textContent = currentQuestion.explanation || "";
  renderSolutionSteps(currentQuestion);
  els.retryVariantButton.textContent = activeDataset?.subject === "社会" ? "聞き方を変えた類題を解く" : "数字を変えた類題を解く";
  els.retryVariantButton.classList.toggle("hidden", !canGenerateVariant(currentQuestion));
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

function gradeShortName(level) {
  return `G${Math.min(5, Math.max(1, level || 1))}`;
}

function gradeFullName(level) {
  return GRADE_LABELS[Math.min(5, Math.max(1, level || 1)) - 1];
}

function finishMonthlyExam(test, now) {
  const ds = datasetState();
  if (test.monthlyApplied) return;

  const score = test.gradedCount > 0 ? test.correctCount / test.gradedCount : 0;
  const before = ds.gradeLevel || 1;
  let after = before;
  if (score >= 0.8) after = Math.min(5, before + 1);
  if (score < 0.6) after = Math.max(1, before - 1);

  ds.gradeLevel = after;
  ds.monthlyHistory = [
    {
      at: now,
      score: Math.round(score * 100),
      correctCount: test.correctCount,
      total: test.gradedCount,
      before,
      after,
    },
    ...(ds.monthlyHistory || []),
  ].slice(0, 12);
  test.monthlyApplied = true;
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

  if (state.mode === "test" && ds.activeTest && !currentQuestion.practice_only) {
    ds.activeTest.gradedCount = (ds.activeTest.gradedCount || 0) + 1;
    if (grade === "correct") ds.activeTest.correctCount = (ds.activeTest.correctCount || 0) + 1;
    ds.activeTest.cursor += 1;
    if (ds.activeTest.cursor >= ds.activeTest.questionIds.length) {
      ds.activeTest.finishedAt = now;
      if (ds.activeTest.kind === "monthly") finishMonthlyExam(ds.activeTest, now);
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
  if (grade === "wrong" || grade === "unsure") {
    els.answerPanel.classList.remove("hidden");
    els.retryVariantButton.classList.toggle("hidden", !canGenerateVariant(currentQuestion));
    setGradeButtonsEnabled(false);
    return;
  }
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
  const label = test.kind === "monthly" ? "月例" : "確認";
  els.testPlanSummary.textContent = `${label} 残り${remaining}問`;
  els.algorithmNote.textContent = `候補${test.stats.pool}問から、復習期限${test.stats.due}問・苦手${test.stats.weak}問・未出題${test.stats.unseen}問を優先。`;
}

function renderLearningLoop() {
  const ds = datasetState();
  els.gradeName.textContent = gradeShortName(ds.gradeLevel);
  els.gradeDetail.textContent = gradeFullName(ds.gradeLevel);

  const latest = ds.monthlyHistory?.[0];
  if (latest) {
    const direction = latest.after > latest.before ? "昇級" : latest.after < latest.before ? "降級" : "維持";
    els.monthlyStatus.textContent = `前回${latest.score}% ${direction}`;
  } else {
    els.monthlyStatus.textContent = "月例テスト未実施";
  }

  const spiralCount = data.questions.filter((question) => weeklySpiralBoost(question) > 0).length;
  els.spiralStatus.textContent = spiralCount > 0 ? `7日前の類題 ${spiralCount}問候補` : "7日前の類題";

  const hoursSince = ds.lastLearningFinishedAt ? Math.floor((Date.now() - ds.lastLearningFinishedAt) / (60 * 60 * 1000)) : null;
  if (hoursSince === null) {
    els.alertStatus.textContent = "初回学習待ち";
  } else if (todayKey() === ds.lastLearningDate) {
    els.alertStatus.textContent = "今日は学習済み";
  } else if (hoursSince >= 24) {
    els.alertStatus.textContent = "未学習アラート対象";
  } else {
    els.alertStatus.textContent = `あと${24 - hoursSince}時間で通知`;
  }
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
  renderLearningLoop();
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

function retryVariantNow() {
  if (!currentQuestion) return;
  const baseId = currentQuestion.base_id || currentQuestion.id;
  const baseQuestion = data.questions.find((question) => question.id === baseId) || currentQuestion;
  currentQuestion = withGeneratedVariant(baseQuestion, true);
  currentQuestion.practice_only = true;
  els.answerInput.value = "";
  els.answerPanel.classList.add("hidden");
  const variantLabel = activeDataset?.subject === "社会" ? "聞き方替え" : "数字替え";
  els.questionDifficulty.textContent = `${currentQuestion.difficulty || "basic"} / ${variantLabel}`;
  els.questionText.textContent = currentQuestion.prompt;
  els.correctAnswer.textContent = currentQuestion.answer;
  els.explanation.textContent = currentQuestion.explanation || "";
  renderSolutionSteps(currentQuestion);
  els.retryVariantButton.classList.remove("hidden");
  setGradeButtonsEnabled(true);
}

function setGradeButtonsEnabled(enabled) {
  document.querySelectorAll(".grade-button").forEach((button) => {
    button.disabled = !enabled;
  });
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
  const subject = activeDataset?.subject || "学習";
  new Notification("今日の10問", {
    body: `前回の学習から24時間たちました。${subject}を10問だけ進めよう。`,
    tag: "entrance-study-daily",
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
  els.buildMonthlyButton.addEventListener("click", buildMonthlyExam);
  els.showAnswerButton.addEventListener("click", showAnswer);
  els.retryVariantButton.addEventListener("click", retryVariantNow);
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
