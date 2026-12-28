import { CITY_REQUIRED, activeMinutes, costParts, lodgingShare, mins, missing, num, overlaps, slot, toKRW } from './calc.js';
import { openStore } from './store.js';
import { DRAFTS } from './draft.js';
import { FLIGHTS, SEED, flightFields } from './data.js';

const CITY = 'city-osaka';
const STARTS = ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'];
const DEFAULTS = { people: 2, budget: 600000, start: STARTS[0], rate: '', rateDate: '' };
const COST_FIELDS = [
  ['flight', '왕복 항공권 (1인)', 'number'], ['arrive', '가는 편 도착', 'time'], ['depart', '오는 편 출발', 'time'],
  ['hotel', '숙소 1박 (객실 기준)', 'number'], ['rooms', '객실 수', 'number'],
  ['transfer', '공항↔시내 왕복 (원)', 'number'], ['transferMin', '공항↔시내 편도 (분)', 'number'],
  ['local', '현지 교통비 (1일)', 'number'], ['food', '식비 (1일)', 'number'],
  ['admission', '입장·체험비 합계', 'number'],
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
  return s;
};
const cityData = () => ({ rooms: 1, ...SEED, ...docs[CITY] });
const items = () => Object.entries(docs)
  .filter(([id, d]) => id.startsWith('item-') && mins(d.start) !== null)
  .map(([id, d]) => ({ ...d, id, day: [0, 1, 2, 3].includes(d.day) ? d.day : 0 }))
  .sort((a, b) => a.day - b.day || mins(a.start) - mins(b.start));

// 입력 중인 칸은 원격 변경으로 덮어쓰지 않는다.
const fill = (input, value) => { if (input !== document.activeElement) input.value = value ?? ''; };

function buildStatic() {
  const costs = $('#costs');
  costs.append(...COST_FIELDS.map(([key, label, type]) =>
    el('label', { className: type === 'url' ? 'wide' : '' }, label, el('input', {
      name: key, type, placeholder: '미정',
      ...(type === 'number' && { min: key === 'rooms' ? '1' : '0', step: '1', inputMode: 'numeric' }),
    }))));
  costs.addEventListener('change', (e) => e.target.checkValidity()
    ? store.patch(CITY, { [e.target.name]: e.target.value })
    : e.target.reportValidity());
  $('#trip').start.append(...STARTS.map((d) => new Option(dayLabel(d, 0), d)));
  for (const form of [costs, $('#settings'), $('#trip')]) form.addEventListener('submit', (e) => e.preventDefault());
  for (const form of [$('#settings'), $('#trip')]) {
    form.addEventListener('change', ({ target }) => target.checkValidity()
      ? store.patch('settings', { [target.name]: target.value })
      : target.reportValidity());
  }
}

// replaceChildren은 false/null을 글자로 찍으므로 거른다.
const put = (node, ...kids) => node.replaceChildren(...kids.filter((k) => k != null && k !== false));

function renderCompare(s) {
  for (const key of ['people', 'budget']) fill($('#settings')[key], s[key]);
  const c = cityData();
  for (const [key] of COST_FIELDS) fill($('#costs')[key], c[key]);

  const air = num(c.flight), stay = lodgingShare(c, s.people), budget = num(s.budget);
  const used = (air ?? 0) + (stay ?? 0), left = budget === null ? null : budget - used;
  const scale = Math.max(budget ?? 0, used) || 1;
  const gaps = [air === null && '항공권', stay === null && '숙소'].filter(Boolean);
  put($('#gauge'),
    el('p', { className: `big${left < 0 ? ' warn' : ''}` }, left === null ? '예산 미정' : left < 0 ? `예산 ${won(-left)} 초과` : `남은 예산 ${won(left)}`),
    el('p', { className: 'hint' }, `1인 항공+숙박, 예산 ${won(budget)}`),
    el('div', { className: 'track', ariaHidden: 'true' },
      el('i', { className: 'p0', style: `width:${((air ?? 0) / scale) * 100}%` }),
      el('i', { className: 'p1', style: `width:${((stay ?? 0) / scale) * 100}%` }),
      budget !== null && el('b', { style: `left:${(budget / scale) * 100}%` })),
    el('dl', {}, el('div', {}, el('dt', { className: 'p0' }, '항공'), el('dd', {}, won(air))),
      el('div', {}, el('dt', { className: 'p1' }, '숙박 3박'), el('dd', {}, won(stay)))),
    gaps.length && el('p', { className: 'hint' }, `${gaps.join(', ')} 값이 없어 합계에서 빠졌습니다.`));

  $('#flights').replaceChildren(...FLIGHTS.map((x) => {
    const picked = String(x.price) === String(c.flight) && x.arrive === c.arrive && x.depart === c.depart && x.date === s.start;
    return el('li', {}, el('button', { type: 'button', className: picked ? 'picked' : '', ariaPressed: String(picked),
      onclick: () => { store.patch(CITY, flightFields(x)); store.patch('settings', { start: x.date }); } },
      el('b', {}, `${dayLabel(x.date, 0)} 출발, ${won(x.price)}`, picked && ' (선택됨)'),
      el('span', {}, `위탁 ${x.kg}kg`), el('span', {}, `가는 편 ${x.out}`), el('span', {}, `오는 편 ${x.back}`)));
  }));

  const lack = missing(c);
  if (lack.length) {
    put($('#total'), el('p', { className: 'hint' }, `전체 비용은 값이 더 필요합니다: ${lack.join(', ')}`));
  } else {
    const parts = costParts(c, s.people);
    put($('#total'),
      el('p', { className: 'big' }, `여행 전체 1인 ${won(Object.values(parts).reduce((x, y) => x + y, 0))}`),
      el('p', {}, `활동 가능 ${hours(activeMinutes(c))}`),
      el('dl', {}, ...Object.entries(parts).map(([k, v], i) => el('div', {}, el('dt', { className: `p${i}` }, k), el('dd', {}, won(v))))),
      link(c.source, '출처 보기'));
  }
}

function renderPlan(s) {
  for (const key of ['start', 'rate', 'rateDate']) fill($('#trip')[key], s[key]);
  const list = items(), clash = overlaps(list);
  $('#draft').hidden = list.length > 0;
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
  const city = cityData();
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
    table('분류별 (1인)', [...Object.entries(lines).map(([k, v]) => [`${k} (오사카 탭)`, v]), ...Object.entries(byCat)]),
    table('날짜별 일정 지출 (1인)', byDay.map((v, i) => [dayLabel(s.start, i), v])),
    el('p', { className: 'hint' }, '항공권과 숙박은 오사카 탭의 입력값을 씁니다. 일정 항목에 다시 넣으면 두 번 계산됩니다.'));
}

function renderHeader(s) {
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
  DRAFTS.osaka.forEach(([day, start, end, cat, title, place], n) => store.patch(`item-draft-${n}`, {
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
