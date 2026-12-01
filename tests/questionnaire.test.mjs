import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGE_MIN,
  AGE_MAX,
  VERSION,
  getQuestions,
  validateAnswers,
  summarize,
} from '../shared/questionnaire.js';

const skillIds = ['language', 'understanding', 'social', 'play', 'movement', 'selfcare'];

function completeAnswers(overrides = {}) {
  return {
    regression: 'no',
    concern: ['none'],
    language: 'yes',
    understanding: 'yes',
    social: 'yes',
    play: 'yes',
    movement: 'yes',
    selfcare: 'yes',
    daily: 'no',
    ...overrides,
  };
}

test('age boundaries never use the next, older milestone checklist', () => {
  // These are the eight published CDC age checkpoints selected for this intake.
  const cohorts = [
    [12, 14, '1-year.html'],
    [15, 17, '15-months.html'],
    [18, 23, '18-months.html'],
    [24, 29, '2-years.html'],
    [30, 35, '30-months.html'],
    [36, 47, '3-years.html'],
    [48, 59, '4-years.html'],
    [60, 71, '5-years.html'],
  ];
  for (const [first, last, source] of cohorts) {
    for (const age of [first, last]) {
      const questions = getQuestions(age);
      assert.equal(questions.length, 9, `${age} months must give nine questions after age`);
      assert.equal(new Set(questions.map(question => question.id)).size, 9);
      for (const id of skillIds) {
        const question = questions.find(item => item.id === id);
        assert.ok(question.references.includes(`https://www.cdc.gov/act-early/milestones/${source}`), `${age} months / ${id}`);
      }
      assert.equal(validateAnswers(age, completeAnswers()).valid, true);
    }
  }
});

test('reported skill loss always takes the pediatrician route, even when other skills are present', () => {
  for (const age of [AGE_MIN, 24, 36, AGE_MAX]) {
    const result = summarize(age, completeAnswers({ regression: 'yes' }));
    assert.equal(result.priority, 'pediatrician');
    assert.equal(result.regression, true);
    assert.match(result.description, /педиатр/iu);
    assert.match(result.recommendations.join(' '), /не откладывайте.*ожидании ответа центра/iu);
    assert.match(result.topics.map(item => item.text).join(' '), /возможной потере/iu);
    assert.doesNotMatch(result.summaryText, /регресс подтвержд[её]н/iu);
  }
});

test('uncertainty about skill loss is preserved and does not become confirmed regression', () => {
  const result = summarize(24, completeAnswers({ regression: 'unknown' }));
  assert.equal(result.regression, false);
  assert.equal(result.priority, 'discuss');
  assert.ok(result.unknown.some(item => /ранее устойчивым навыком/iu.test(item.text)));
  assert.match(result.recommendations.join(' '), /сомнения.*педиатром/iu);
  assert.doesNotMatch(result.summaryText, /регресс подтвержд[её]н|вы сообщили о возможной потере/iu);
});

test('parent concerns remain actionable when every listed milestone is reported present', () => {
  const result = summarize(48, completeAnswers({ concern: ['hearing_vision', 'speech'] }));
  assert.equal(result.strengths.length, skillIds.length);
  assert.equal(result.priority, 'discuss');
  assert.match(result.topics.map(item => item.text).join(' '), /слух или зрение/iu);
  assert.match(result.topics.map(item => item.text).join(' '), /речь или понимание речи/iu);
  assert.match(result.recommendations.join(' '), /сомнениях в слухе или зрении/iu);
});

test('a skill not observed is distinguished from an unknown observation and an emerging skill', () => {
  const unknown = summarize(30, completeAnswers({ play: 'unknown' }));
  const emerging = summarize(30, completeAnswers({ play: 'emerging' }));
  const absent = summarize(30, completeAnswers({ play: 'not_yet' }));

  assert.equal(unknown.topics.some(item => item.domain === 'Игра'), false);
  assert.equal(unknown.unknown.some(item => item.domain === 'Игра'), true);
  assert.match(unknown.recommendations.join(' '), /не означает отсутствие навыка/iu);
  assert.equal(emerging.priority, 'discuss');
  assert.match(emerging.topics.find(item => item.domain === 'Игра').text, /пока получается не всегда/iu);
  assert.equal(absent.priority, 'discuss');
  assert.match(absent.topics.find(item => item.domain === 'Игра').text, /пока не отметили навык/iu);
  assert.equal(absent.unknown.some(item => item.domain === 'Игра'), false);
});

test('none and unknown in multi-select are exclusive, while distinct substantive concerns can coexist', () => {
  for (const concern of [['none'], ['unknown'], ['speech', 'social', 'sensory']]) {
    assert.equal(validateAnswers(24, completeAnswers({ concern })).valid, true);
  }
  for (const concern of [
    [], ['none', 'speech'], ['unknown', 'speech'], ['none', 'unknown'],
    ['speech', 'speech'], ['none', 'none'], ['made_up'], 'none', null,
  ]) {
    assert.equal(validateAnswers(24, completeAnswers({ concern })).valid, false, JSON.stringify(concern));
  }
});

test('complete positive answers never produce an all-clear or exclude developmental difficulties', () => {
  for (const age of [12, 18, 24, 30, 36, 48, 60, 71]) {
    const result = summarize(age, completeAnswers());
    assert.equal(result.priority, 'observe');
    assert.match(result.description, /не исключает трудностей/iu);
    assert.match(result.recommendations.join(' '), /плановые осмотры/iu);
    assert.doesNotMatch(result.summaryText, /вс[её] в норме|развитие в норме|аутизм исключ[её]н|низкий риск|консультация не нужна/iu);
  }
});

test('results contain observations and next steps, never numeric scores or a diagnostic classification', () => {
  const scenarios = [
    completeAnswers(),
    completeAnswers({ regression: 'yes', concern: ['speech', 'social'], daily: 'often' }),
    completeAnswers(Object.fromEntries(skillIds.map(id => [id, 'not_yet']))),
    completeAnswers(Object.fromEntries(skillIds.map(id => [id, 'unknown']))),
  ];
  function inspect(value) {
    if (!value || typeof value !== 'object') return;
    for (const [key, nested] of Object.entries(value)) {
      assert.doesNotMatch(key, /^(score|risk|probability|diagnosis|percent|percentage|severity)$/iu);
      if (nested && typeof nested === 'object') inspect(nested);
    }
  }
  for (const answers of scenarios) {
    const result = summarize(36, answers);
    inspect(result);
    assert.doesNotMatch(result.summaryText, /\d+(?:[.,]\d+)?\s*%|балл(?:ов|а)?\s*[:=]|(?:высокий|средний|низкий) риск аутизма|у ребёнка аутизм/iu);
    assert.match(result.summaryText, /не является диагностикой или валидированным скринингом/iu);
  }
});

test('incomplete, extra or invalid answers cannot silently produce a finished result', () => {
  const missing = completeAnswers();
  delete missing.language;
  const invalid = [
    missing,
    { ...completeAnswers(), age: 24 },
    completeAnswers({ language: 'sometimes' }),
    completeAnswers({ regression: true }),
    completeAnswers({ daily: ['no'] }),
    {}, [], null,
  ];
  for (const answers of invalid) {
    const validation = validateAnswers(24, answers);
    assert.equal(validation.valid, false);
    assert.equal(typeof validation.error, 'string');
    assert.throws(() => summarize(24, answers));
  }
});

test('unsupported ages take a separate route, and completed summaries preserve every exact answer', () => {
  for (const age of [AGE_MIN - 1, AGE_MAX + 1, -1, 24.5, '24', NaN]) {
    assert.deepEqual(getQuestions(age), []);
    assert.equal(validateAnswers(age, completeAnswers()).valid, false);
    const result = summarize(age, completeAnswers());
    assert.equal(result.strengths.length, 0);
    assert.equal(result.topics.length, 0);
    assert.match(result.description, /не будем делать выводы/iu);
  }
  const answers = completeAnswers({
    regression: 'yes', concern: ['speech', 'social', 'sleep_food'],
    language: 'not_yet', understanding: 'unknown', daily: 'often',
  });
  const result = summarize(36, answers);
  assert.ok(result.summaryText.includes(VERSION));
  for (const question of getQuestions(36)) {
    assert.ok(result.summaryText.includes(question.title), `Missing exact question: ${question.id}`);
    const values = question.type === 'multi' ? answers[question.id] : [answers[question.id]];
    const labels = values.map(value => question.options.find(option => option.value === value).label);
    assert.ok(result.summaryText.includes(`Ответ родителя: ${labels.join('; ')}`), `Missing exact answer: ${question.id}`);
  }
});
