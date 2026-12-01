/**
 * Parent-reported developmental observations for preparing a consultation.
 * This is an original, non-validated intake questionnaire, not an autism test.
 * The supplied age is the completed age in months used to select observations.
 * See docs/clinical-methodology.md for sources, limits and editorial decisions.
 */

export const VERSION = '2026-12-01.1';
export const AGE_MIN = 12;
export const AGE_MAX = 71;

const SOURCES = {
  cdc: 'https://www.cdc.gov/act-early/milestones/index.html',
  age: 'https://www.cdc.gov/act-early/digital-online-checklist/18-months.html',
  aap: 'https://www.aap.org/en/patient-care/developmental-surveillance-and-screening-patient-care/',
  nice: 'https://www.nice.org.uk/guidance/cg128/chapter/Recommendations',
  sensory: 'https://www.nice.org.uk/guidance/cg128/chapter/Appendix-Features-suggesting-possible-autism',
};

const MILESTONE_OPTIONS = [
  { value: 'yes', label: 'Да, обычно' },
  { value: 'emerging', label: 'Пока получается не всегда' },
  { value: 'not_yet', label: 'Пока нет' },
  { value: 'unknown', label: 'Не могу оценить', detail: 'Или не было возможности попробовать' },
];

const CONCERN_OPTIONS = [
  { value: 'speech', label: 'Речь или понимание речи' },
  { value: 'social', label: 'Общение или игра' },
  { value: 'movement', label: 'Движения или самостоятельность' },
  { value: 'sensory', label: 'Звуки, прикосновения или перемены' },
  { value: 'sleep_food', label: 'Сон или питание' },
  { value: 'hearing_vision', label: 'Слух или зрение' },
  { value: 'other', label: 'Другое' },
  { value: 'none', label: 'Ничего конкретного', detail: 'Хочу лучше понять развитие ребёнка' },
  { value: 'unknown', label: 'Пока трудно сформулировать' },
];

const DOMAINS = [
  { id: 'language', domain: 'Речь', label: 'Как ребёнок говорит' },
  { id: 'understanding', domain: 'Понимание', label: 'Как ребёнок понимает' },
  { id: 'social', domain: 'Общение', label: 'Как ребёнок общается' },
  { id: 'play', domain: 'Игра', label: 'Как ребёнок играет' },
  { id: 'movement', domain: 'Движения', label: 'Как ребёнок двигается' },
  { id: 'selfcare', domain: 'Самостоятельность', label: 'Повседневные навыки' },
];

// Every row is [question, observed skill, optional context]. Skill descriptions
// are infinitives so summaries can report observations without implying a diagnosis.
const BRANCHES = [
  {
    min: 12,
    source: 'https://www.cdc.gov/act-early/milestones/1-year.html',
    rows: [
      ['Называет ли ребёнок близкого человека «мама», «папа» или своим постоянным словом?', 'называть близкого человека постоянным словом', 'Учитывайте слова на любом языке семьи. Произношение может быть нечётким.'],
      ['Когда вы говорите знакомое «нельзя» или «нет», бывает ли, что ребёнок ненадолго останавливается?', 'реагировать на знакомое «нет» короткой остановкой', 'Это наблюдение о понимании слова, а не проверка послушания.'],
      ['Машет ли ребёнок рукой на прощание?', 'прощаться жестом руки', 'Вспомните привычное прощание с близкими.'],
      ['Играет ли ребёнок вместе с вами в простую игру, например «ладушки»?', 'участвовать вместе со взрослым в простой игре', 'Подойдёт знакомая игра с повторяющимися действиями.'],
      ['Подтягивается ли ребёнок, чтобы встать у опоры?', 'подтягиваться и вставать у опоры', 'Не нужно специально ставить ребёнка или проверять это сейчас.'],
      ['Пьёт ли ребёнок из открытой чашки, которую держит взрослый?', 'пить из открытой чашки с поддержкой взрослого', 'Если ещё не пробовали, выберите «Не могу оценить».'],
    ],
  },
  {
    min: 15,
    source: 'https://www.cdc.gov/act-early/milestones/15-months.html',
    rows: [
      ['Пробует ли ребёнок говорить хотя бы одно-два слова кроме «мама» и «папа», пусть пока нечётко?', 'пробовать говорить одно-два слова кроме «мама» и «папа»', 'Учитывайте слова на всех языках, которыми пользуется ребёнок.'],
      ['Выполняет ли ребёнок простую просьбу вместе с вашим жестом?', 'выполнять знакомую просьбу с подсказкой жестом', 'Например, даёт игрушку, когда вы просите и протягиваете руку.'],
      ['Показывает ли ребёнок вам предмет, который ему нравится?', 'показывать близкому интересный предмет', 'Вспомните моменты, когда ребёнок сам хочет чем-то поделиться.'],
      ['Пробует ли ребёнок использовать знакомые вещи по назначению?', 'пробовать использовать знакомые вещи по назначению', 'Например, подносит игрушечный телефон к уху или листает книжку.'],
      ['Делает ли ребёнок несколько шагов самостоятельно?', 'делать несколько самостоятельных шагов', 'Имеются в виду шаги без поддержки человека или мебели.'],
      ['Берёт ли ребёнок подходящие кусочки еды пальцами и подносит ко рту?', 'есть подходящие кусочки еды пальцами', 'Вспомните обычное кормление под присмотром взрослого.'],
    ],
  },
  {
    min: 18,
    source: 'https://www.cdc.gov/act-early/milestones/18-months.html',
    rows: [
      ['Пробует ли ребёнок говорить не менее трёх слов кроме «мама» и «папа»?', 'пробовать говорить не менее трёх слов кроме «мама» и «папа»', 'Учитывайте слова на всех языках семьи, даже если они звучат нечётко.'],
      ['Выполняет ли ребёнок знакомую простую просьбу без указательного жеста?', 'выполнять знакомую простую просьбу без подсказки жестом', 'Например, «дай мяч», когда вы не показываете на него.'],
      ['Показывает ли ребёнок пальцем что-то интересное, чтобы поделиться этим с вами?', 'показывать пальцем интересное, чтобы поделиться впечатлением', 'Например, замечает птицу или машину и обращает ваше внимание.'],
      ['Использует ли ребёнок игрушку в простой игре, например катает машинку?', 'использовать игрушку в простой игре', 'Подойдёт и другая привычная игрушка.'],
      ['Ходит ли ребёнок без поддержки человека или мебели?', 'ходить без поддержки', 'Вспомните обычное передвижение дома.'],
      ['Пробует ли ребёнок самостоятельно пользоваться ложкой?', 'пробовать пользоваться ложкой', 'Пока можно проливать или нуждаться в помощи.'],
    ],
  },
  {
    min: 24,
    source: 'https://www.cdc.gov/act-early/milestones/2-years.html',
    rows: [
      ['Соединяет ли ребёнок два слова, например «дай воды» или «мама иди»?', 'соединять два слова в короткую фразу', 'Учитывайте речь на любом языке семьи, в том числе сочетания из разных языков.'],
      ['Показывает ли ребёнок знакомый предмет на картинке, когда вы его называете?', 'находить знакомый предмет на картинке по названию', 'Например, вы спрашиваете: «Где мишка?» Если не пробовали, так и отметьте.'],
      ['Замечает ли ребёнок, что другой человек расстроен или плачет?', 'замечать, что другой человек расстроен', 'Например, останавливается, смотрит или меняет выражение лица. Не обязательно подходить или обнимать.'],
      ['Соединяет ли ребёнок в игре две подходящие игрушки?', 'соединять подходящие предметы в игре', 'Например, кладёт игрушечную еду на тарелку.'],
      ['Бегает ли ребёнок?', 'бегать', 'Вспомните привычные игры и прогулки.'],
      ['Ест ли ребёнок ложкой самостоятельно, даже если иногда проливает?', 'самостоятельно есть ложкой', 'Аккуратность сейчас не главное.'],
    ],
  },
  {
    min: 30,
    source: 'https://www.cdc.gov/act-early/milestones/30-months.html',
    rows: [
      ['Говорит ли ребёнок короткими фразами, в которых есть действие?', 'говорить короткими фразами со словом-действием', 'Например, «кошка спит» или «папа идёт». Учитывайте все языки семьи.'],
      ['Выполняет ли ребёнок два знакомых действия по одной просьбе?', 'выполнять два знакомых действия по одной просьбе', 'Например, «положи мяч и закрой дверь».'],
      ['Играет ли ребёнок рядом с другими детьми и хотя бы иногда вместе с ними?', 'играть рядом с детьми и иногда вместе с ними', 'Если возможности играть со сверстниками не было, выберите «Не могу оценить».'],
      ['Использует ли ребёнок предмет «понарошку», например кубик как еду для игрушки?', 'использовать предмет вместо другого в игре «понарошку»', 'Подойдут любые похожие примеры из привычной игры.'],
      ['Прыгает ли ребёнок, отрывая обе ноги от пола?', 'прыгать, отрывая обе ноги от пола', 'Не нужно специально проверять это сейчас.'],
      ['Снимает ли ребёнок сам простую свободную одежду?', 'самостоятельно снимать простую свободную одежду', 'Например, расстёгнутую кофту или свободные брюки.'],
    ],
  },
  {
    min: 36,
    source: 'https://www.cdc.gov/act-early/milestones/3-years.html',
    inherited: 'https://www.cdc.gov/act-early/milestones/30-months.html',
    rows: [
      ['Получается ли небольшой разговор, в котором вы и ребёнок отвечаете друг другу хотя бы по два раза?', 'поддерживать небольшой разговор с ответами друг другу', 'Например, вы задали вопрос, ребёнок ответил, вы продолжили — и он снова откликнулся словами.'],
      ['Выполняет ли ребёнок два знакомых действия по одной просьбе?', 'выполнять два знакомых действия по одной просьбе', 'Например, «положи книгу и принеси мяч».'],
      ['Замечает ли ребёнок других детей и присоединяется к их игре?', 'присоединяться к игре других детей', 'Если возможностей играть со сверстниками не было, выберите «Не могу оценить».'],
      ['Использует ли ребёнок предметы в игре «понарошку»?', 'использовать предмет вместо другого в игре «понарошку»', 'Например, кубик вместо еды или телефона.'],
      ['Пробует ли ребёнок нарисовать круг после вашего примера?', 'рисовать круг после примера взрослого', 'Круг не должен быть ровным. Если ещё не пробовали рисовать, отметьте это.'],
      ['Надевает ли ребёнок самостоятельно простую одежду?', 'самостоятельно надевать простую одежду', 'Например, свободные брюки или кофту.'],
    ],
  },
  {
    min: 48,
    source: 'https://www.cdc.gov/act-early/milestones/4-years.html',
    rows: [
      ['Говорит ли ребёнок предложениями из четырёх и более слов?', 'говорить предложениями из четырёх и более слов', 'Учитывайте речь на любом языке семьи.'],
      ['Отвечает ли ребёнок на простой вопрос о назначении вещи?', 'объяснять назначение знакомой вещи', 'Например, «для чего нужна чашка?» или «для чего нужен карандаш?».'],
      ['Просит ли ребёнок поиграть с другими детьми?', 'выражать желание поиграть с другими детьми', 'Если возможности общаться со сверстниками не было, выберите «Не могу оценить».'],
      ['Изображает ли ребёнок в игре персонажа или роль?', 'изображать персонажа или роль в игре', 'Например, врача, продавца или животное.'],
      ['Ловит ли ребёнок большой мяч большую часть попыток?', 'ловить большой мяч', 'Если такой игры ещё не было, выберите «Не могу оценить».'],
      ['Расстёгивает ли ребёнок некоторые пуговицы самостоятельно?', 'самостоятельно расстёгивать некоторые пуговицы', 'Если одеждой с пуговицами не пользуется, можно выбрать «Не могу оценить».'],
    ],
  },
  {
    min: 60,
    source: 'https://www.cdc.gov/act-early/milestones/5-years.html',
    rows: [
      ['Может ли ребёнок рассказать короткую историю хотя бы из двух связанных событий?', 'рассказывать короткую историю из двух связанных событий', 'История может быть придуманной или о том, что произошло. Учитывайте любой язык семьи.'],
      ['Отвечает ли ребёнок на простые вопросы о только что услышанной истории?', 'отвечать на простые вопросы об услышанной истории', 'Подойдёт короткая знакомая сказка или ваш рассказ.'],
      ['Получается ли у ребёнка соблюдать простое правило или очередь в игре с другими детьми?', 'соблюдать простое правило или очередь в совместной игре', 'Не обязательно получается каждый раз. Если такой игры не было, отметьте это.'],
      ['Может ли ребёнок заниматься интересной игрой, рисованием или слушанием истории около пяти минут?', 'заниматься интересной игрой или занятием около пяти минут', 'Время у экрана здесь не учитывается. Речь о занятии, подходящем ребёнку.'],
      ['Прыгает ли ребёнок на одной ноге?', 'прыгать на одной ноге', 'Вспомните обычные игры. Не нужно устраивать проверку сейчас.'],
      ['Застёгивает ли ребёнок некоторые пуговицы самостоятельно?', 'самостоятельно застёгивать некоторые пуговицы', 'Если одеждой с пуговицами не пользуется, можно выбрать «Не могу оценить».'],
    ],
  },
];

function supportedAge(ageMonths) {
  return Number.isInteger(ageMonths) && ageMonths >= AGE_MIN && ageMonths <= AGE_MAX;
}

function branchFor(ageMonths) {
  return supportedAge(ageMonths) ? [...BRANCHES].reverse().find(branch => ageMonths >= branch.min) : null;
}

function copyOptions(options) {
  return options.map(option => ({ ...option }));
}

export function getQuestions(ageMonths) {
  const branch = branchFor(ageMonths);
  if (!branch) return [];

  return [
    {
      id: 'regression',
      domain: 'Изменения навыков',
      label: 'Что изменилось',
      title: 'Было ли так, что ребёнок перестал пользоваться навыком, который раньше уверенно использовал?',
      help: 'Например, словами, жестами, движениями или привычным способом общения. Речь не об одном неудачном дне.',
      type: 'single',
      options: [
        { value: 'no', label: 'Нет' },
        { value: 'yes', label: 'Да' },
        { value: 'unknown', label: 'Не уверен(а)' },
      ],
      references: [SOURCES.nice, SOURCES.cdc],
    },
    {
      id: 'concern',
      domain: 'Ваши вопросы',
      label: 'Что волнует вас',
      title: 'Что сейчас больше всего беспокоит вас в развитии ребёнка?',
      help: 'Можно выбрать несколько тем. Ваши наблюдения важны, даже если окружающие не разделяют беспокойство.',
      type: 'multi',
      options: copyOptions(CONCERN_OPTIONS),
      references: [SOURCES.aap, SOURCES.nice],
    },
    ...DOMAINS.map((domain, index) => ({
      ...domain,
      title: branch.rows[index][0],
      help: branch.rows[index][2] || 'Вспомните обычные ситуации дома. Не нужно специально проверять ребёнка сейчас.',
      type: 'single',
      options: copyOptions(MILESTONE_OPTIONS),
      references: [branch.source, ...(branch.inherited && (index === 1 || index === 3) ? [branch.inherited] : [])],
    })),
    {
      id: 'daily',
      domain: 'Повседневная жизнь',
      label: 'Что требует поддержки',
      title: 'Бывает ли, что звуки, прикосновения, перемены или сильные переживания заметно мешают ребёнку в повседневной жизни?',
      help: 'Например, мешают есть, спать, играть или выходить из дома. Здесь важно, какая поддержка нужна ребёнку и семье.',
      type: 'single',
      options: [
        { value: 'no', label: 'Обычно не мешают' },
        { value: 'sometimes', label: 'Иногда мешают', detail: 'С поддержкой справляемся' },
        { value: 'often', label: 'Часто мешают', detail: 'Повседневные дела становятся трудными' },
        { value: 'unknown', label: 'Не могу оценить' },
      ],
      references: [SOURCES.sensory, SOURCES.nice],
    },
  ];
}

/**
 * Requires the complete nine-answer object, with no extra keys or duplicate
 * multi-select values. 'none' and 'unknown' are individually exclusive choices.
 */
export function validateAnswers(ageMonths, answers) {
  if (!supportedAge(ageMonths)) {
    return { valid: false, error: 'Эта версия анкеты предназначена для возраста от 12 до 71 полного месяца.' };
  }
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return { valid: false, error: 'Не удалось прочитать ответы. Пожалуйста, пройдите анкету ещё раз.' };
  }

  const questions = getQuestions(ageMonths);
  const keys = Object.keys(answers);
  if (keys.length !== questions.length || keys.some(key => !questions.some(question => question.id === key))) {
    return { valid: false, error: 'Для итоговой сводки нужны ответы на все девять вопросов после выбора возраста.' };
  }

  for (const question of questions) {
    if (!Object.prototype.hasOwnProperty.call(answers, question.id)) {
      return { valid: false, error: `Пожалуйста, ответьте на вопрос «${question.label}».` };
    }
    const answer = answers[question.id];
    const allowed = new Set(question.options.map(option => option.value));
    if (question.type === 'single') {
      if (typeof answer !== 'string' || !allowed.has(answer)) {
        return { valid: false, error: `Проверьте ответ на вопрос «${question.label}».` };
      }
      continue;
    }
    if (!Array.isArray(answer) || answer.length === 0 || answer.length > allowed.size ||
        answer.some(value => typeof value !== 'string' || !allowed.has(value)) || new Set(answer).size !== answer.length) {
      return { valid: false, error: `Проверьте выбранные варианты в вопросе «${question.label}».` };
    }
    if (answer.length > 1 && (answer.includes('none') || answer.includes('unknown'))) {
      return { valid: false, error: 'Варианты «Ничего конкретного» и «Пока трудно сформулировать» выбираются отдельно от других тем.' };
    }
  }
  return { valid: true };
}

function outsideAgeSummary(ageMonths) {
  const tooYoung = typeof ageMonths === 'number' && ageMonths < AGE_MIN;
  const title = tooYoung ? 'Для малышей до года нужен другой набор наблюдений' : 'Для этого возраста нужен другой набор наблюдений';
  const description = 'Эта короткая анкета рассчитана на детей от 1 года до 5 лет включительно. По ней мы не будем делать выводы о развитии ребёнка другого возраста.';
  const recommendations = [
    'Если развитие ребёнка вызывает вопросы, обсудите их с педиатром.',
    'Если ребёнок перестал пользоваться ранее устойчивым навыком, свяжитесь с педиатром в ближайшее время и не ждите ответа центра.',
    'Возможность консультации в центре можно уточнить напрямую.',
  ];
  return {
    priority: 'discuss', title, description, strengths: [], topics: [], unknown: [], recommendations,
    regression: false,
    summaryText: [title, description, ...recommendations].join('\n'),
  };
}

/**
 * Summarizes observations, never calculates diagnostic likelihood or a score.
 * Outside the supported age range it returns an explicit non-assessment route.
 * Within the supported range it throws for incomplete/invalid answers.
 */
export function summarize(ageMonths, answers) {
  if (!supportedAge(ageMonths)) return outsideAgeSummary(ageMonths);
  const validation = validateAnswers(ageMonths, answers);
  if (!validation.valid) throw new Error(validation.error);

  const questions = getQuestions(ageMonths);
  const branch = branchFor(ageMonths);
  const strengths = [];
  const topics = [];
  const unknown = [];
  const recommendations = [];
  const regression = answers.regression === 'yes';

  if (regression) {
    topics.push({ domain: 'Изменения навыков', text: 'Вы сообщили о возможной потере ранее устойчивого навыка. Причину важно уточнить с врачом.' });
  } else if (answers.regression === 'unknown') {
    unknown.push({ domain: 'Изменения навыков', text: 'Пока неясно, перестал ли ребёнок пользоваться ранее устойчивым навыком.' });
  }

  const concernValues = answers.concern.filter(value => value !== 'none' && value !== 'unknown');
  for (const value of concernValues) {
    const option = CONCERN_OPTIONS.find(item => item.value === value);
    topics.push({ domain: 'Ваши вопросы', text: `Вас беспокоит: ${option.label.toLocaleLowerCase('ru')}.` });
  }
  if (answers.concern.includes('unknown')) {
    unknown.push({ domain: 'Ваши вопросы', text: 'Пока трудно сформулировать, что именно беспокоит. Это можно обсудить на консультации.' });
  }

  DOMAINS.forEach((domain, index) => {
    const value = answers[domain.id];
    const skill = branch.rows[index][1];
    if (value === 'yes') strengths.push({ domain: domain.domain, text: `По вашим наблюдениям, получается ${skill}.` });
    if (value === 'emerging') topics.push({ domain: domain.domain, text: `Пока получается не всегда: ${skill}.` });
    if (value === 'not_yet') topics.push({ domain: domain.domain, text: `Вы пока не отметили навык: ${skill}.` });
    if (value === 'unknown') unknown.push({ domain: domain.domain, text: `Нужно уточнить, получается ли ${skill}.` });
  });

  if (answers.daily === 'sometimes') {
    topics.push({ domain: 'Повседневная жизнь', text: 'Иногда звуки, прикосновения, перемены или переживания мешают повседневным делам. С поддержкой получается справляться.' });
  } else if (answers.daily === 'often') {
    topics.push({ domain: 'Повседневная жизнь', text: 'Вы отметили, что звуки, прикосновения, перемены или переживания часто мешают повседневным делам.' });
  } else if (answers.daily === 'unknown') {
    unknown.push({ domain: 'Повседневная жизнь', text: 'Пока неясно, насколько особенности восприятия или переживания мешают повседневным делам.' });
  }

  const needsDiscussion = topics.length > 0 || answers.regression === 'unknown' || answers.concern.includes('unknown');
  const priority = regression ? 'pediatrician' : needsDiscussion ? 'discuss' : 'observe';
  let title;
  let description;

  if (regression) {
    title = 'Важно обсудить изменение навыков с врачом';
    description = 'Вы сообщили, что ребёнок, возможно, перестал пользоваться привычным навыком. Короткая анкета не определяет причину. Свяжитесь с педиатром в ближайшее время.';
    recommendations.push('Не откладывайте обращение к педиатру в ожидании ответа центра. Врач уточнит, какие навыки изменились и какое обследование необходимо.');
  } else if (needsDiscussion) {
    title = 'Есть темы, которые стоит обсудить';
    description = 'Мы собрали ваши наблюдения, чтобы разговор со специалистом был предметным. То, что навык пока формируется или не был отмечен, само по себе не объясняет причину и не является диагнозом.';
    recommendations.push('Обсудите отмеченные темы с педиатром. При необходимости он предложит полноценную оценку развития.');
  } else if (unknown.length > 0) {
    title = 'Некоторые наблюдения ещё стоит уточнить';
    description = 'Вы отметили то, что уже удалось заметить. Ответ «Не могу оценить» не означает, что навыка нет. Эта анкета не охватывает всё развитие и не исключает трудностей.';
    recommendations.push('Можно понаблюдать за ребёнком в привычных ситуациях без проверки и давления. Если что-то беспокоит, обсудите это с педиатром.');
  } else {
    title = 'Вы собрали полезные наблюдения';
    description = 'Вы отметили, что перечисленные навыки у ребёнка уже проявляются. Короткая анкета не охватывает всё развитие и не исключает трудностей.';
    recommendations.push('Продолжайте плановые осмотры. Если у вас появятся вопросы или беспокойство, это повод обсудить развитие с педиатром.');
  }

  if (answers.regression === 'unknown') {
    recommendations.push('Если есть сомнения, что ребёнок утратил привычный навык, обсудите это с педиатром; не нужно ждать повторного прохождения анкеты.');
  }
  if (concernValues.includes('hearing_vision')) {
    recommendations.push('Сообщите педиатру о сомнениях в слухе или зрении: это важно учитывать при оценке общения и развития.');
  } else if (concernValues.includes('speech') || ['emerging', 'not_yet'].includes(answers.language) || ['emerging', 'not_yet'].includes(answers.understanding)) {
    recommendations.push('При вопросах о речи и понимании обсудите с педиатром, нужна ли проверка слуха и консультация специалиста по речи.');
  }
  if (unknown.length > 0) {
    recommendations.push('Неотмеченные наблюдения можно уточнить на консультации. Отсутствие возможности попробовать не означает отсутствие навыка.');
  }
  recommendations.push('При желании передайте эту сводку центру, чтобы обсудить подходящую поддержку. Решение о занятиях принимается после знакомства с ребёнком и семьёй.');

  const answerLines = questions.map(question => {
    const values = question.type === 'multi' ? answers[question.id] : [answers[question.id]];
    const labels = values.map(value => question.options.find(option => option.value === value)?.label || value);
    return `${question.title}\nОтвет родителя: ${labels.join('; ')}`;
  });
  const summaryText = [
    'Наблюдения родителя — подготовка к консультации',
    `Версия анкеты: ${VERSION}`,
    `Возраст для выбора вопросов: ${ageMonths} полных месяцев`,
    `Возрастной ориентир: ${branch.min} месяцев`,
    'Анкета не является диагностикой или валидированным скринингом.',
    '', title, description,
    ...(topics.length ? ['', 'Темы для обсуждения:', ...topics.map(item => `• ${item.domain}: ${item.text}`)] : []),
    ...(strengths.length ? ['', 'Что уже получается по наблюдениям родителя:', ...strengths.map(item => `• ${item.domain}: ${item.text}`)] : []),
    ...(unknown.length ? ['', 'Что ещё уточнить:', ...unknown.map(item => `• ${item.domain}: ${item.text}`)] : []),
    '', 'Следующий шаг:', ...recommendations.map(item => `• ${item}`),
    '', 'Все ответы:', ...answerLines.map((line, index) => `${index + 2}. ${line}`),
  ].join('\n');

  return { priority, title, description, strengths, topics, unknown, recommendations, regression, summaryText };
}
