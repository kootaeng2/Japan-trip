import { CITY_REQUIRED, activeMinutes, costParts, lodgingShare, mins, missing, num, overlaps, rank, slot, toKRW } from './calc.js';
import { openStore } from './store.js';
import { DRAFTS } from './draft.js';
import { FLIGHTS, SEED, flightFields } from './data.js';

const CITIES = { fukuoka: '후쿠오카', osaka: '오사카', takamatsu: '다카마쓰', tokyo: '도쿄' };
const KANJI = { fukuoka: '福岡', osaka: '大阪', takamatsu: '高松', tokyo: '東京' };
const STARTS = ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'];
const DEFAULTS = { people: 2, budget: 600000, cost: 50, time: 30, pref: 20, start: STARTS[0], city: '', rate: '', rateDate: '' };
const CITY_FIELDS = [
  ['flight', '왕복 항공권 (1인)', 'number'], ['airport', '공항', 'text'],
  ['arrive', '가는 편 도착', 'time'], ['depart', '오는 편 출발', 'time'],
  ['hotel', '숙소 1박 (객실)', 'number'], ['rooms', '객실 수', 'number'],
  ['transfer', '공항↔시내 왕복 (원)', 'number'], ['transferMin', '공항↔시내 편도 (분)', 'number'],
  ['local', '현지 교통비 (1일)', 'number'], ['food', '식비 (1일)', 'number'],
  ['admission', '입장·체험비 합계', 'number'], ['pref', '선호도 (1~5)', 'number'],
  ['source', '출처 URL', 'url'], ['checked', '확인일', 'date'],
];

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null && k !== false));
  return node;
};
const won = (v) => (v == null ? '미정' : `${Math.round(v).toLocaleString('ko-KR')}원`);
const hours = (m) => `${Math.floor(m / 60)}시간 ${m % 60}분`;
const safeUrl = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const link = (url, text) => safeUrl(url) && el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);
const dayLabel = (start, i) => {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${'일월화수목금토'[d.getUTCDay()]})`;
};

let store, docs = {}, editing = null;

const settings = () => {
  const s = { ...DEFAULTS, ...docs.settings };
  s.people = Math.max(1, Math.floor(num(s.people) ?? 2));
  if (!STARTS.includes(s.start)) s.start = STARTS[0];
  if (!CITIES[s.city]) s.city = '';
  return s;
};
const cityData = (id) => ({ rooms: 1, ...SEED[id], ...docs[`city-${id}`] });
const items = () => Object.entries(docs)
  .filter(([id, d]) => id.startsWith('item-') && mins(d.start) !== null)
  .map(([id, d]) => ({ ...d, id, day: [0, 1, 2, 3].includes(d.day) ? d.day : 0 }))
  .sort((a, b) => a.day - b.day || mins(a.start) - mins(b.start));

// 입력 중인 칸은 원격 변경으로 덮어쓰지 않는다.
const fill = (input, value) => { if (input !== document.activeElement) input.value = value ?? ''; };

const flightList = (id) => el('ul', { className: 'flights' }, ...FLIGHTS[id].map((x) => el('li', {},
  el('p', {}, el('b', {}, `${dayLabel(x.date, 0)} 출발, ${won(x.price)}`), ` 위탁 ${x.kg}kg`),
  el('p', {}, `가는 편 ${x.out}`), el('p', {}, `오는 편 ${x.back}`),
  el('button', { type: 'button', onclick: () => {
    store.patch(`city-${id}`, flightFields(id, x));
    store.patch('settings', { start: x.date });
  } }, '이 항공편 적용'))));

function buildStatic() {
  for (const [id, name] of Object.entries(CITIES)) {
    const form = el('form', { className: 'fields' }, ...CITY_FIELDS.map(([key, label, type]) =>
      el('label', { className: type === 'url' ? 'wide' : '' }, label, el('input', {
        name: key, type, placeholder: '미정',
        ...(type === 'number' && { min: key === 'rooms' || key === 'pref' ? '1' : '0', step: '1', inputMode: 'numeric' }),
        ...(key === 'pref' && { max: '5' }),
      }))));
    form.addEventListener('change', (e) => e.target.checkValidity()
      ? store.patch(`city-${id}`, { [e.target.name]: e.target.value })
      : e.target.reportValidity());
    form.addEventListener('submit', (e) => e.preventDefault());
    $('#cities').append(el('details', { id: `d-${id}` }, el('summary', {}, name, el('span')), flightList(id), form));
    $('#trip').city.append(new Option(name, id));
  }
  $('#trip').city.prepend(new Option('미정', ''));
  $('#trip').start.append(...STARTS.map((d) => new Option(dayLabel(d, 0), d)));
  for (const form of [$('#settings'), $('#trip')]) {
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('change', ({ target }) => target.checkValidity()
      ? store.patch('settings', { [target.name]: target.value })
      : target.reportValidity());
  }
}

function renderCompare(s) {
  for (const key of ['people', 'budget', 'cost', 'time', 'pref']) fill($('#settings')[key], s[key]);
  const cities = {};
  for (const id of Object.keys(CITIES)) {
    cities[id] = cityData(id);
    const box = $(`#d-${id}`);
    for (const [key] of CITY_FIELDS) fill(box.querySelector(`[name=${key}]`), cities[id][key]);
    const lack = missing(cities[id]).length;
    box.querySelector('span').textContent = lack ? `${lack}개 미정` : '입력 완료';
  }
  const weights = { cost: +s.cost, time: +s.time, pref: +s.pref };
  const out = [];
  const sum = weights.cost + weights.time + weights.pref;
  if (sum !== 100) out.push(el('p', { className: 'warn' }, `비율 합계가 ${sum}%입니다. 100%로 맞추면 순위가 나옵니다.`));
  const rows = sum === 100 ? rank(cities, s.people, weights) : [];
  const max = Math.max(...rows.map((r) => r.total));
  const rest = Object.keys(CITIES).filter((id) => !rows.some((r) => r.id === id));
  // 원격 변경으로 다시 그려도 펼친 줄은 유지한다.
  const open = new Set([...document.querySelectorAll('.board details[open]')].map((d) => d.dataset.id));
  const pick = (id, label) => el('button', { type: 'button', className: s.city === id ? 'picked' : '',
    onclick: () => store.patch('settings', { city: id }) }, s.city === id ? '확정됨' : label);
  const line = (id, rankNo, total, time, score, ...body) => el('li', { className: s.city === id ? 'chosen' : '' },
    el('details', { open: open.has(id) }, el('summary', {},
      el('span', { className: 'no' }, rankNo),
      el('span', { className: 'name' }, CITIES[id], el('small', { lang: 'ja' }, KANJI[id])),
      el('span', { className: 'total-cell' }, total),
      el('span', { className: 'time-cell' }, time),
      el('b', {}, score)), el('div', { className: 'more' }, ...body, flightList(id))));
  const lines = [
    ...rows.map((r, n) => {
      const over = r.parts.항공 + r.parts.숙박 - (num(s.budget) ?? Infinity);
      return line(r.id, n + 1, el('span', { className: over > 0 ? 'warn' : '' }, won(r.total)), `${Math.round(r.time / 60)}시간`, r.score.toFixed(1),
        over > 0 && el('p', { className: 'warn' }, `항공+숙박이 예산 ${won(over)} 초과`),
        el('p', {}, `활동 가능 ${hours(r.time)}`),
        el('div', { className: 'bar', ariaHidden: 'true' }, ...Object.values(r.parts).map((v, i) =>
          el('i', { className: `p${i}`, style: `width:${(v / max) * 100}%` }))),
        el('dl', {}, ...Object.entries(r.parts).map(([k, v], i) => el('div', {}, el('dt', { className: `p${i}` }, k), el('dd', {}, won(v))))),
        el('p', { className: 'actions' }, pick(r.id, '이 도시로 확정'), link(cities[r.id].source, '출처 보기')));
    }),
    ...rest.map((id) => {
      const lack = missing(cities[id]);
      const air = num(cities[id].flight);
      return line(id, '-', air === null ? '미정' : `항공 ${air / 10000}만`, '미정', '--',
        el('p', {}, lack.length ? `빠진 값: ${lack.join(', ')}` : '비율 합계를 맞춰 주세요.'),
        el('p', { className: 'actions' },
          el('button', { type: 'button', onclick: () => {
            const box = $(`#d-${id}`);
            box.open = true;
            box.scrollIntoView({ block: 'start' });
          } }, '값 넣기'),
          pick(id, '바로 확정')));
    }),
  ];
  lines.forEach((li, n) => { li.firstChild.dataset.id = (rows[n]?.id ?? rest[n - rows.length]); });
  out.push(el('div', { className: 'board' },
    el('p', { className: 'head', ariaHidden: 'true' }, ...['순위', '행선지', '1인 총액', '활동', '점수'].map((t) => el('span', {}, t))),
    el('ol', {}, ...lines)),
    el('p', { className: 'hint' }, '행선지를 누르면 비용 구성과 확정 버튼이 나옵니다.'));
  $('#ranking').replaceChildren(...out);
}

function renderPlan(s) {
  for (const key of ['start', 'city', 'rate', 'rateDate']) fill($('#trip')[key], s[key]);
  const list = items(), clash = overlaps(list);
  $('#draft').hidden = !s.city || list.length > 0;
  let grand = 0, unknown = 0;
  const days = [0, 1, 2, 3].map((day) => {
    const mine = list.filter((i) => i.day === day);
    let total = 0;
    const rows = mine.map((i) => {
      const krw = toKRW(i.price, i.cur, s.rate);
      if (krw === null) unknown++; else total += krw;
      const price = num(i.price) === null ? '가격 미정' : `${(+i.price).toLocaleString('ko-KR')}${i.cur === 'JPY' ? '엔' : '원'}`;
      return el('li', { className: clash.has(i.id) ? 'clash' : '' },
        el('time', {}, i.start, el('span', {}, i.end ?? '')),
        el('div', {},
          el('button', { type: 'button', className: 'title', onclick: () => openEditor(i) }, String(i.title ?? '제목 없음')),
          el('p', {}, `${slot(i.start)}, ${i.cat ?? ''}, ${price}`),
          i.place && el('p', {}, String(i.place), ' ', link(i.map, '지도')),
          !i.place && link(i.map, '지도'),
          i.memo && el('p', { className: 'memo' }, String(i.memo)),
          clash.has(i.id) && el('p', { className: 'warn' }, '다른 일정과 시간이 겹칩니다.')));
    });
    grand += total;
    return el('article', {},
      el('h2', {}, `${day + 1}일차`, el('span', {}, dayLabel(s.start, day))),
      rows.length ? el('ol', { className: 'timetable' }, ...rows) : el('p', { className: 'hint' }, '아직 일정이 없습니다.'),
      el('p', { className: 'daysum' }, `합계 ${won(total)}, 1인 ${won(total / s.people)}`),
      el('button', { type: 'button', onclick: () => openEditor({ day }) }, `${day + 1}일차에 일정 추가`));
  });
  days.push(el('p', { className: 'total' }, `전체 ${won(grand)}, 1인 ${won(grand / s.people)}`),
    el('p', { className: 'hint' }, unknown ? `가격이나 환율이 미정인 ${unknown}건은 합계에서 빠졌습니다.` : ''),
    el('p', { className: 'hint' }, s.rate ? `환율 100엔 = ${s.rate}원, 입력일 ${s.rateDate || '미정'}` : '환율 미정: 엔화 가격은 합계에 넣지 않습니다.'));
  $('#days').replaceChildren(...days);
}

function renderBudget(s) {
  const city = s.city ? cityData(s.city) : {};
  const lines = { 항공: num(city.flight), 숙박: lodgingShare(city, s.people) };
  const byCat = {}, byDay = [0, 0, 0, 0];
  let unknown = 0;
  for (const i of items()) {
    const krw = toKRW(i.price, i.cur, s.rate);
    if (krw === null) { unknown++; continue; }
    byCat[i.cat] = (byCat[i.cat] ?? 0) + krw / s.people;
    byDay[i.day] += krw / s.people;
  }
  // 예산은 항공+숙박만. 일정 지출은 따로 보여준다.
  const spent = (lines.항공 ?? 0) + (lines.숙박 ?? 0);
  const extra = Object.values(byCat).reduce((a, b) => a + b, 0);
  const left = num(s.budget) === null ? null : s.budget - spent;
  const table = (caption, rows) => el('table', {}, el('caption', {}, caption),
    ...rows.map(([k, v]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, won(v)))));
  const gaps = [lines.항공 === null && '항공권', lines.숙박 === null && '숙박', unknown && `일정 ${unknown}건`].filter(Boolean);
  $('#summary').replaceChildren(
    el('h2', {}, left < 0 ? `항공+숙박 1인 ${won(-left)} 초과` : `항공+숙박 예산 ${won(left)} 남음`),
    el('p', {}, `예산 ${won(num(s.budget))}, 항공+숙박 ${won(spent)}, 그 밖의 일정 지출 ${won(extra)}`),
    el('p', { className: 'warn' }, gaps.length ? `미정이라 빠진 값: ${gaps.join(', ')}` : ''),
    table('분류별 (1인)', [...Object.entries(lines).map(([k, v]) => [`${k} (도시 비교)`, v]), ...Object.entries(byCat)]),
    table('날짜별 일정 지출 (1인)', byDay.map((v, i) => [dayLabel(s.start, i), v])),
    el('p', { className: 'hint' }, '항공권과 숙박은 확정한 도시의 입력값을 씁니다. 일정 항목에 다시 넣으면 두 번 계산됩니다.'));
}

function renderHeader(s) {
  const name = s.city ? CITIES[s.city] : '행선지미정';
  const dest = $('#dest');
  // 바뀔 때만 다시 만들어 플랩 애니메이션이 한 번만 돈다.
  if (dest.ariaLabel !== name) {
    dest.ariaLabel = name;
    dest.replaceChildren(...[...name].map((c, i) => el('span', { ariaHidden: 'true', style: `animation-delay:${i * 90}ms` }, c)));
  }
  $('#kanji').textContent = s.city ? KANJI[s.city] : '行先未定';
  $('#party').textContent = `${s.people}명`;
  const today = new Date().toLocaleDateString('sv-SE');
  const left = Math.round((Date.parse(s.start) - Date.parse(today)) / 86400000);
  $('#dday').textContent = left > 0 ? `D-${left}` : left === 0 ? '오늘 출발' : '';
}

function render() {
  const s = settings();
  renderHeader(s);
  renderCompare(s);
  renderPlan(s);
  renderBudget(s);
}

function openEditor(item) {
  editing = item;
  const form = $('#item'), s = settings();
  form.day.replaceChildren(...[0, 1, 2, 3].map((i) => new Option(dayLabel(s.start, i), i)));
  form.reset();
  for (const [k, v] of Object.entries(item)) if (form.elements[k]) form.elements[k].value = v ?? '';
  form.end.setCustomValidity('');
  form.querySelector('.danger').hidden = !item.id;
  $('#editor').returnValue = '';
  $('#editor').showModal();
}

$('#item').addEventListener('input', (e) => e.currentTarget.end.setCustomValidity(''));
$('#item').addEventListener('submit', (e) => {
  const f = e.currentTarget;
  if (e.submitter.value === 'save' && mins(f.end.value) <= mins(f.start.value)) {
    e.preventDefault();
    f.end.setCustomValidity('종료는 시작보다 늦어야 합니다.');
    f.end.reportValidity();
  } else if (e.submitter.value === 'delete' && !confirm('이 일정을 삭제할까요?')) e.preventDefault();
});
$('#editor').addEventListener('close', () => {
  const action = $('#editor').returnValue, f = $('#item');
  if (action === 'delete') return store.remove(editing.id);
  if (action !== 'save') return;
  const data = Object.fromEntries(new FormData(f));
  data.day = +data.day;
  data.title = data.title.trim();
  // 기존 항목은 바꾼 필드만 저장해 동행의 수정을 덮지 않는다.
  if (editing.id) {
    const changed = Object.fromEntries(Object.entries(data).filter(([k, v]) => v !== (editing[k] ?? '')));
    if (Object.keys(changed).length) store.patch(editing.id, changed);
  } else store.patch(`item-${crypto.randomUUID()}`, data);
});

$('#draft').addEventListener('click', () => {
  // 고정 ID라 두 기기에서 동시에 눌러도 중복되지 않는다.
  DRAFTS[settings().city].forEach(([day, start, end, cat, title, place], n) => store.patch(`item-draft-${n}`, {
    day, start, end, cat, title, place, price: '', cur: 'JPY', memo: '초안. 1월 영업일과 시간 확인 필요',
    map: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`,
  }));
});

document.querySelector('nav').addEventListener('click', ({ target }) => {
  if (!target.dataset.tab) return;
  for (const b of document.querySelectorAll('nav button')) b.ariaPressed = String(b === target);
  for (const sec of document.querySelectorAll('main > section')) sec.hidden = sec.id !== target.dataset.tab;
});

const themeLabel = () => {
  $('#theme').textContent = document.documentElement.dataset.theme === 'dark' ? '라이트로 보기' : '블랙으로 보기';
};
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch {}
  themeLabel();
});
themeLabel();

$('#copy').addEventListener('click', async ({ target }) => {
  try {
    await navigator.clipboard.writeText(location.href);
    target.textContent = '복사했습니다';
  } catch {
    target.textContent = '주소창에서 직접 복사하세요';
  }
});

const STATUS = {
  wait: '불러오는 중', local: '이 기기에만 저장됩니다.', saving: '저장 중', synced: '동행과 동기화됨',
  offline: '오프라인. 연결되면 동기화합니다.',
};
const setStatus = (kind, message) => {
  $('#status').textContent = message ?? STATUS[kind];
  $('#status').className = kind === 'error' ? 'warn' : '';
  $('#share').hidden = !['synced', 'saving', 'offline'].includes(kind);
};

buildStatic();
// 첫 데이터가 오기 전에는 입력을 막아, 기존 값을 빈 값으로 덮지 않는다.
openStore((next) => {
  docs = next;
  $('main').hidden = false;
  queueMicrotask(render);
}, setStatus).then((s) => { store = s; })
  .catch(() => setStatus('error', '저장소에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.'));
