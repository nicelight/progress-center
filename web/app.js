import { VERSION, AGE_MIN, AGE_MAX, getQuestions, validateAnswers, summarize } from '/questionnaire.js';
import { setupDirectionCube } from './directions.js';
import { setupSculpture } from './sculpture.js';
import { setupConsultation } from './consultation-ui.js';

const content = document.querySelector('#quiz-content');
const card = document.querySelector('#quiz-card');
const dialog = document.querySelector('#site-dialog');
const dialogContent = document.querySelector('#dialog-content');
const state = { step: 0, years: '', months: '', ageMonths: null, chronologicalAgeMonths: null, correctedAge: false, correctedMonths: '', answers: {}, result: null, requestId: null, submission: 'idle' };
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function setupQuizStars() {
  const stars = new Set();
  let inView = false;
  const random = (min, max) => min + Math.random() * (max - min);
  const targetCount = () => Math.floor(random(3, 8));

  function addStar(initial = false) {
    const star = document.createElement('span');
    const duration = random(2, 6);
    star.className = 'quiz-star';
    star.setAttribute('aria-hidden', 'true');
    star.style.left = random(2, 95) + '%';
    star.style.top = random(2, 95) + '%';
    star.style.width = random(4, 13) + 'px';
    star.style.animationDuration = duration + 's';
    star.style.animationDelay = (initial ? -random(0, duration * .8) : 0) + 's';
    star.addEventListener('animationend', () => {
      stars.delete(star);
      star.remove();
      // Change the density gradually while the other stars finish their cycles.
      const count = Math.min(2, targetCount() - stars.size);
      for (let i = 0; i < count; i++) addStar();
    }, { once: true });
    stars.add(star);
    card.prepend(star);
  }

  function update() {
    const active = inView && !document.hidden && !reducedMotion.matches;
    card.classList.toggle('aurora-active', active);
    if (active) {
      if (!stars.size) {
        const count = targetCount();
        for (let i = 0; i < count; i++) addStar(true);
      }
    } else {
      for (const star of stars) star.remove();
      stars.clear();
    }
  }
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; update(); }).observe(card);
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener('change', update);
}
setupQuizStars();

let lastDialogTrigger, toastTimer, consultation;
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function plural(n, forms) { const a = n % 10, b = n % 100; return forms[b >= 11 && b <= 19 ? 2 : a === 1 ? 0 : a >= 2 && a <= 4 ? 1 : 2]; }
function ageLabel(months) { const y = Math.floor(months / 12), m = months % 12; return [y ? `${y} ${plural(y, ['год', 'года', 'лет'])}` : '', m || !y ? `${m} ${plural(m, ['месяц', 'месяца', 'месяцев'])}` : ''].filter(Boolean).join(' '); }
function selected(a, b) { return String(a) === String(b) ? ' selected' : ''; }
function isChecked(value, answer) { return Array.isArray(answer) ? answer.includes(value) : answer === value; }
function toast(message) { clearTimeout(toastTimer); const el = document.querySelector('.toast'); el.textContent = message; el.hidden = false; toastTimer = setTimeout(() => { el.hidden = true; }, 4200); }
function focusCard() {
  if (card.getBoundingClientRect().top < 90 || card.getBoundingClientRect().top > innerHeight * .45) card.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
  const h = content.querySelector('h3,legend'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
function progress(label, counter, position) {
  document.querySelector('#quiz-step-label').textContent = label;
  document.querySelector('#quiz-counter').textContent = counter;
  document.querySelector('#quiz-progress-fill').style.width = `${position * 10}%`;
  document.querySelector('.quiz-progress').setAttribute('aria-valuenow', position);
}
function renderAge() {
  state.step = 0; consultation?.refresh(); progress('ЗНАКОМИМСЯ', '1 из 10', 1);
  content.innerHTML = `<form id="age-form"><h3 class="question-title">Сколько лет вашему ребёнку?</h3><p class="question-help">Вопросы будут соответствовать возрасту. Укажите полные годы и оставшиеся месяцы.</p><div class="age-fields"><label class="field-label" for="age-years">Полных лет<select id="age-years" required><option value="">Выберите</option>${Array.from({length:8}, (_,i) => `<option value="${i}"${selected(i,state.years)}>${i} ${plural(i,['год','года','лет'])}</option>`).join('')}<option value="8"${selected(8,state.years)}>8 и старше</option></select></label><label class="field-label" for="age-months">Ещё месяцев<select id="age-months" required><option value="">Выберите</option>${Array.from({length:12},(_,i)=>`<option value="${i}"${selected(i,state.months)}>${i} ${plural(i,['месяц','месяца','месяцев'])}</option>`).join('')}</select></label></div><details class="preterm-details"${state.correctedAge?' open':''}><summary>Если ребёнок родился раньше срока</summary><p>До двух лет для выбора вопросов может использоваться скорректированный возраст. Его можно уточнить у педиатра.</p><label class="check-label"><input id="corrected-age" type="checkbox"${state.correctedAge?' checked':''}>Ребёнок родился раньше 37 недель и ему ещё нет двух лет</label><div id="corrected-fields" class="preterm-corrected"${state.correctedAge?'':' hidden'}><label class="field-label" for="corrected-months">Скорректированный возраст в полных месяцах<input id="corrected-months" type="number" inputmode="numeric" min="0" max="23" step="1" placeholder="Возраст, уточнённый с педиатром" value="${esc(state.correctedMonths)}"></label><p>Если пока не знаете — оставьте поле пустым. Мы подскажем другой следующий шаг.</p></div></details><p class="quiz-instruction">Вспоминайте обычные ситуации дома. Не нужно специально проверять ребёнка. Учитывайте речь на всех языках, которыми он пользуется.</p>${Object.keys(state.answers).length?'<p class="source-note">Если изменить возраст, ответы нужно будет дать заново.</p>':''}<p class="form-error" id="age-error" role="alert" hidden></p><div class="form-actions single-action"><button class="button button-primary" type="submit">Продолжить</button></div></form>`;
  const correction = document.querySelector('#corrected-age');
  const correctionFields = document.querySelector('#corrected-fields');
  const monthsInput = document.querySelector('#corrected-months');
  function syncCorrection() {
    correction.disabled = Number(document.querySelector('#age-years').value) >= 2;
    if (correction.disabled) correction.checked = false;
    correctionFields.hidden = !correction.checked;
    monthsInput.disabled = !correction.checked;
  }
  syncCorrection();
  document.querySelector('#age-form').addEventListener('input', () => { state.started = true; });
  correction.addEventListener('change', syncCorrection);
  document.querySelector('#age-years').addEventListener('change', e => {
    const m = document.querySelector('#age-months');
    if (Number(e.target.value) >= 8) { m.value='0'; m.disabled=true; } else m.disabled=false;
    syncCorrection();
  });
  if(Number(state.years)>=8) document.querySelector('#age-months').disabled=true;
  document.querySelector('#age-form').addEventListener('submit', e => {
    e.preventDefault();
    const y=document.querySelector('#age-years'),m=document.querySelector('#age-months'); if(y.value===''||m.value==='')return;
    const chronological=Number(y.value)*12+Number(m.value), corrected=correction.checked, value=corrected ? monthsInput.value : '', error=document.querySelector('#age-error');
    if(corrected && chronological>=24){error.textContent='Скорректированный возраст в этой анкете используется только до двух лет.';error.hidden=false;return;}
    if(corrected && value!=='' && (!Number.isInteger(Number(value))||Number(value)<0||Number(value)>chronological)){error.textContent='Скорректированный возраст не может быть больше календарного. Проверьте число полных месяцев.';error.hidden=false;return;}
    Object.assign(state,{years:y.value,months:m.value,chronologicalAgeMonths:chronological,correctedAge:corrected,correctedMonths:value});
    if(corrected && value===''){renderOutside('corrected');focusCard();return;}
    const age=corrected?Number(value):chronological;
    if(state.ageMonths!==age){state.answers={};state.result=null;state.submission='idle';state.requestId=null;}
    state.ageMonths=age;consultation?.refresh();
    if(age<AGE_MIN||age>AGE_MAX){renderOutside(age<AGE_MIN?'young':'older');focusCard();return;}
    state.step=1;renderQuestion();focusCard();
  });
}
function renderOutside(reason) {
  progress('ПОДХОДЯЩИЙ СЛЕДУЮЩИЙ ШАГ','О возрасте',1);
  const copy = reason==='corrected' ? ['Сначала уточним возраст для вопросов','Для ребёнка, родившегося раньше срока, важно учитывать скорректированный возраст. Уточните его с педиатром, чтобы вопросы подходили именно вашему ребёнку.','Сохраните свои наблюдения о речи, движениях и общении. Их можно обсудить с педиатром независимо от анкеты.'] : reason==='young' ? ['Для самых маленьких — другой подход','Эти вопросы рассчитаны на возраст от 12 месяцев. Для вашего ребёнка нужны другие ориентиры — мы не будем делать выводы по неподходящей анкете.','Начните с педиатра: расскажите о том, что получается и что беспокоит. «Прогресс» указывает работу с детьми от полутора лет.'] : ['Для этого возраста нужны другие вопросы','Эта короткая анкета рассчитана на детей от года до пяти лет включительно. Для ребёнка постарше лучше обсудить навыки и трудности непосредственно со специалистом.','Можно написать центру и уточнить, какой формат консультации подойдёт вашей семье.'];
  content.innerHTML=`<div class="outside-route"><h3>${copy[0]}</h3><p>${copy[1]}</p><p>${copy[2]}</p><div class="inline-notice neutral">Если ребёнок перестал пользоваться привычным навыком, обсудите это с педиатром в ближайшее время, не ожидая ответа центра.</div><a class="button button-primary" href="#consultation-title">Получить консультацию</a><button class="text-link" id="change-age" type="button">Изменить возраст</button></div>`;
  document.querySelector('#change-age').addEventListener('click',()=>{renderAge();focusCard();});
}
function renderQuestion() {
  const q=getQuestions(state.ageMonths)[state.step-1];if(!q){renderAge();return;}
  progress(q.label.toLocaleUpperCase('ru'),`${state.step+1} из 10`,state.step+1);
  const answer=state.answers[q.id], has=q.type==='multi'?Array.isArray(answer)&&answer.length>0:typeof answer==='string';
  content.innerHTML=`<form id="question-form"><fieldset class="quiz-fieldset"><legend class="question-title">${esc(q.title)}</legend><p class="question-help">${esc(q.help)}</p>${q.type==='multi'?'<p class="multi-hint">Можно выбрать несколько вариантов.</p>':''}<div class="answer-options">${q.options.map(o=>`<label class="answer-option${isChecked(o.value,answer)?' selected':''}"><input type="${q.type==='multi'?'checkbox':'radio'}" name="answer" value="${esc(o.value)}"${isChecked(o.value,answer)?' checked':''}><span>${esc(o.label)}${o.detail?`<small>${esc(o.detail)}</small>`:''}</span></label>`).join('')}</div></fieldset><div id="regression-notice" class="inline-notice" role="status"${q.id==='regression'&&answer==='yes'?'':' hidden'}><strong>Важно обсудить это с педиатром</strong>Если ребёнок перестал пользоваться привычным навыком, обратитесь к врачу в ближайшее время. Не откладывайте обращение в ожидании ответа центра.</div><div class="form-actions"><button type="button" class="back-button" id="quiz-back">Назад</button><button type="submit" class="button button-primary" id="quiz-next"${has?'':' disabled'}>${state.step===9?'Посмотреть итог':'Продолжить'}</button></div></form>`;
  document.querySelector('#question-form').addEventListener('change',e=>{
    if(e.target.name!=='answer')return;let value;
    if(q.type==='multi'){
      const inputs=[...content.querySelectorAll('input[name="answer"]')], exclusive=['none','unknown'];
      if(e.target.checked&&exclusive.includes(e.target.value))inputs.forEach(i=>{if(i!==e.target)i.checked=false;});
      else if(e.target.checked)inputs.forEach(i=>{if(exclusive.includes(i.value))i.checked=false;});
      value=inputs.filter(i=>i.checked).map(i=>i.value);
    }else value=e.target.value;
    state.answers[q.id]=value;state.result=null;
    content.querySelectorAll('.answer-option').forEach(l=>l.classList.toggle('selected',l.querySelector('input').checked));
    document.querySelector('#quiz-next').disabled=Array.isArray(value)?!value.length:!value;
    if(q.id==='regression')document.querySelector('#regression-notice').hidden=value!=='yes';
  });
  document.querySelector('#quiz-back').addEventListener('click',()=>{state.step--;state.step===0?renderAge():renderQuestion();focusCard();});
  document.querySelector('#question-form').addEventListener('submit',e=>{
    e.preventDefault();const a=state.answers[q.id];if(!a||(Array.isArray(a)&&!a.length))return;
    if(state.step<9){state.step++;renderQuestion();}else{
      const valid=validateAnswers(state.ageMonths,state.answers);if(!valid.valid){toast(valid.error||'Проверьте ответы.');return;}
      state.result=summarize(state.ageMonths,state.answers);renderResult();
    }focusCard();
  });
}
function answerText(q){const values=Array.isArray(state.answers[q.id])?state.answers[q.id]:[state.answers[q.id]];return values.map(v=>q.options.find(o=>o.value===v)?.label||'').join('; ');}
function allAnswersHTML(){return `<div class="result-answer-list"><div class="result-answer-item"><p>1. Сколько лет вашему ребёнку?</p><strong>${esc(ageLabel(state.chronologicalAgeMonths))}${state.correctedAge?`; для вопросов — ${esc(ageLabel(state.ageMonths))}, скорректированный возраст со слов родителя`:''}</strong></div>${getQuestions(state.ageMonths).map((q,i)=>`<div class="result-answer-item"><p>${i+2}. ${esc(q.title)}</p><strong>${esc(answerText(q))}</strong></div>`).join('')}</div>`;}
function group(title,items,cls){return items.length?`<details class="result-group ${cls}"><summary>${esc(title)}<span class="result-group-chevron" aria-hidden="true"></span></summary><div class="result-tags">${items.map(i=>`<span class="result-tag">${esc(i.text)}</span>`).join('')}</div></details>`:'';}
function renderResult(){
  const consultationLink = '<a class="result-consultation" href="#consultation-title">Бесплатная консультация онлайн</a>';
  const r=state.result;if(!r)return;progress('ВАШИ НАБЛЮДЕНИЯ','Готово',10);
  content.innerHTML=`<div class="result-header"><span class="result-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></span><div><h3>${esc(r.title)}</h3><p class="result-meta">${esc(ageLabel(state.chronologicalAgeMonths))}${state.correctedAge?` · вопросы по скорректированному возрасту ${esc(ageLabel(state.ageMonths))}`:''}</p></div></div><p class="result-description">${esc(r.description)}</p>${consultationLink}${r.regression?'<details class="result-group"><summary>Что важно<span class="result-group-chevron" aria-hidden="true"></span></summary><div class="inline-notice"><strong>Обращение к врачу — отдельный следующий шаг</strong>Не ждите ответа центра, чтобы обсудить с педиатром возможную потерю навыков.</div></details>':''}${group('Что уже получается',r.strengths,'strengths')}${group('Что стоит обсудить',r.topics,'topics')}${group('Что ещё можно уточнить',r.unknown,'unknown')}<div class="result-recommendations">${r.recommendations.map(t=>`<p>${esc(t)}</p>`).join('')}</div><details class="result-answer-details"><summary>Посмотреть все мои ответы</summary>${allAnswersHTML()}</details><button type="button" class="result-reset" id="restart-quiz">Пройти тест заново</button>${consultationLink}`;
  consultation?.refresh();
  document.querySelector('#restart-quiz').addEventListener('click',()=>{
    Object.assign(state,{started:false,step:0,years:'',months:'',ageMonths:null,chronologicalAgeMonths:null,correctedAge:false,correctedMonths:'',answers:{},result:null,requestId:null,submission:'idle'});
    consultation?.reset();renderAge();focusCard();
  });
}
function openDialog(html,trigger){lastDialogTrigger=trigger||document.activeElement;dialogContent.innerHTML=html;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;const title=dialogContent.querySelector('#dialog-title');if(title){title.tabIndex=-1;title.focus({preventScroll:true});}}
const modals={
  method:`<h2 id="dialog-title">О вопросах и результате</h2><div class="dialog-prose"><p>Это авторская анкета наблюдений для подготовки к консультации. Она не является валидированным скринингом, диагностикой аутизма или оценкой «нормы».</p><h3>Почему вопросы меняются с возрастом</h3><p>Мы используем возрастные ориентиры CDC: 12, 15, 18, 24, 30, 36, 48 и 60 месяцев. Выбирается уже достигнутый ориентир, чтобы не спрашивать о навыке раньше соответствующего возраста. Анкета рассчитана на детей 12–71 месяца.</p><h3>Что учитывается</h3><p>Беспокойства семьи, речь, понимание, общение, игра, движения, самостоятельность и повседневные трудности. При ответе о потере навыка отдельно рекомендуется обратиться к педиатру. «Не могу оценить» не считается отсутствием навыка.</p><h3>Чего результат не говорит</h3><p>Баллов и процентов риска нет. Даже если все перечисленные навыки уже проявляются, короткая анкета не исключает трудностей. Родительское беспокойство само по себе заслуживает разговора со специалистом.</p><p>Это самостоятельная подборка наблюдений на основе профессиональных рекомендаций. Она не является сокращением M-CHAT-R/F и не заменяет его. Формулировки и логика требуют клинического согласования центром перед использованием в работе.</p><h3>Профессиональные источники</h3><ul><li><a href="https://www.cdc.gov/act-early/milestones/index.html" target="_blank" rel="noopener noreferrer">CDC — возрастные ориентиры развития</a></li><li><a href="https://www.aap.org/en/patient-care/developmental-surveillance-and-screening-patient-care/" target="_blank" rel="noopener noreferrer">AAP — наблюдение за развитием и скрининг</a></li><li><a href="https://www.nice.org.uk/guidance/cg128/chapter/Recommendations" target="_blank" rel="noopener noreferrer">NICE CG128 — оценка особенностей развития и регресса</a></li><li><a href="https://www.healthychildren.org/English/ages-stages/baby/preemie/Pages/Preemie-Milestones.aspx" target="_blank" rel="noopener noreferrer">AAP — скорректированный возраст при недоношенности</a></li><li><a href="https://www.mchatscreen.com/mchat-rf/" target="_blank" rel="noopener noreferrer">M-CHAT-R/F — оригинальный инструмент и условия применения</a></li></ul><p class="dialog-source">Редакция ${VERSION}. Русские формулировки — редакционная адаптация, не официальный перевод диагностического инструмента.</p></div>`,
  privacy:`<h2 id="dialog-title">Как используются ответы</h2><div class="dialog-prose"><h3>Пока вы проходите анкету</h3><p>Ответы обрабатываются в открытой вкладке. Они не записываются в localStorage или cookie и не передаются центру до вашего обращения. После обновления или закрытия страницы они исчезнут. Сайт не запрашивает имя ребёнка, дату рождения или контакты семьи.</p><h3>Когда вы выбираете бесплатную консультацию</h3><p>Если анкета завершена, нажатие «в Instagram» или «в Телеграмм» означает согласие законного представителя на передачу возраста, ответов, итога, версии анкеты, выбранного канала и номера обращения центру через Telegram. Сервер проверяет ответы и формирует сводку. Если отправка недоступна или доставка не подтверждена, сайт сообщает об этом. Постоянной базы анкет на сайте нет.</p><p>В уведомлении нет имени или аккаунта родителя. Номер анкеты в подготовленном сообщении позволяет сотруднику центра сопоставить сводку с перепиской после того, как вы сами отправите сообщение. Открытие чата ещё не означает подтверждённую запись.</p><p>Копия сводки остаётся у получателя в Telegram. Эта передача использует сторонний сервис; ознакомьтесь с <a href="https://telegram.org/privacy" target="_blank" rel="noopener noreferrer">политикой Telegram</a>. По вопросам о переданных данных или их удалении свяжитесь с центром: <a href="tel:+992927500555">+992 92 750 05 55</a>.</p><h3>Сообщение в мессенджере</h3><p>В Telegram ссылка передаёт короткое приветствие, возраст в полных месяцах и номер анкеты в черновик сообщения. Эти сведения присутствуют в ссылке и могут остаться в истории браузера. Ответы о развитии в ссылку не добавляются.</p><p>Instagram не предоставляет поддерживаемого способа заполнить поле сообщения такой ссылкой. При нажатии сайт копирует приветствие, возраст и номер анкеты в буфер обмена и открывает Direct. Вставьте текст, проверьте его и отправьте. Если браузер запретил копирование, текст можно выделить на странице. Для браузера без приложения Instagram доступна ссылка на профиль.</p><p>Если вы ещё не завершили анкету, центр получит код обращения, выбранный мессенджер и отметку о том, начата ли анкета. Частичные ответы останутся в этой вкладке. Возраст добавляется только если вы его указали.</p><h3>Технические данные</h3><p>Рекламных счётчиков и аналитики поведения в этой версии нет. Инфраструктура хостинга и сторонние сервисы могут обрабатывать технические сведения о соединении. Приложение не записывает содержимое анкет в свои журналы.</p></div>`
};
document.querySelectorAll('[data-modal]').forEach(b=>b.addEventListener('click',()=>openDialog(modals[b.dataset.modal],b)));
document.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog.addEventListener('close',()=>{if(lastDialogTrigger?.isConnected)lastDialogTrigger.focus({preventScroll:true});});
const menu=document.querySelector('#mobile-menu'),toggle=document.querySelector('.menu-toggle');
toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');menu.hidden=!open;});
menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{menu.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Открыть меню');}));
window.addEventListener('scroll',()=>document.querySelector('.site-header').classList.toggle('scrolled',scrollY>15),{passive:true});
if('IntersectionObserver' in window&&!reducedMotion.matches){document.documentElement.classList.add('js-reveal');const o=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-visible');o.unobserve(e.target);}}),{threshold:.08});document.querySelectorAll('.reveal').forEach(el=>o.observe(el));}
const art=document.querySelector('.hero-art');
setupSculpture(art);
setupDirectionCube(document.querySelector('.directions'));
consultation = setupConsultation(() => state);
renderAge();
