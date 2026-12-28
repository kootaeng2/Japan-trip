import { mins, num, overlaps, slot, toKRW } from './calc.js';
import { openStore } from './store.js';
import { DRAFTS } from './draft.js';
import { FLIGHTS, START } from './data.js';

const DEFAULTS = { people: 2, rate: '', rateDate: '' };

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null && k !== false));
  return node;
};
const won = (v) => (v == null ? '미정' : `${Math.round(v).toLocaleString('ko-KR')}원`);
const safeUrl = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const link = (url, text) => safeUrl(url) && el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);
const dayLabel = (start, i) => {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${'일월화수목금토'[d.getUTCDay()]})`;
};

let store, docs = {}, editing = null;

const settings = () => {
  const s = { ...DEFAULTS, ...docs.settings, start: START };
  s.people = Math.max(1, Math.floor(num(s.people) ?? 2));
  return s;
};
const items = () => Object.entries(docs)
  .filter(([id, d]) => id.startsWith('item-') && mins(d.start) !== null)
  .map(([id, d]) => ({ ...d, id, day: [0, 1, 2, 3].includes(d.day) ? d.day : 0 }));

// 입력 중인 칸은 원격 변경으로 덮어쓰지 않는다.
const fill = (input, value) => { if (input !== document.activeElement) input.value = value ?? ''; };

function buildStatic() {
  $('#trip').addEventListener('submit', (e) => e.preventDefault());
  $('#trip').addEventListener('change', ({ target }) => target.checkValidity()
    ? store.patch('settings', { [target.name]: target.value })
    : target.reportValidity());
  $('#flights').append(...FLIGHTS.map((f) => el('li', {},
    el('b', {}, dayLabel(START, f.day)), el('span', {}, f.no),
    el('time', {}, f.start, el('span', {}, f.from)), el('i', { ariaHidden: 'true' }), el('time', {}, f.end, el('span', {}, f.to)))));
}

function renderPlan(s) {
  for (const key of ['rate', 'rateDate']) fill($('#trip')[key], s[key]);
  const mine0 = items();
  $('#draft').hidden = mine0.length > 0;
  // 항공편은 고정 행으로 넣어 겹침 검사에도 포함한다.
  const list = [...mine0, ...FLIGHTS.map((f) => ({ ...f, fixed: true }))]
    .sort((a, b) => a.day - b.day || mins(a.start) - mins(b.start));
  const clash = overlaps(list);
  let grand = 0, unknown = 0;
  const days = [0, 1, 2, 3].map((day) => {
    const mine = list.filter((i) => i.day === day);
    let total = 0;
    const rows = mine.map((i) => {
      if (i.fixed) return el('li', { className: `fixed${clash.has(i.id) ? ' clash' : ''}` },
        el('time', {}, i.start, el('span', {}, i.end)),
        el('div', {}, el('p', { className: 'title' }, `${i.from} → ${i.to}`), el('p', {}, i.no),
          clash.has(i.id) && el('p', { className: 'warn' }, '항공편과 시간이 겹칩니다.')));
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

function renderHeader(s) {
  $('#party').textContent = `${s.people}명`;
  const today = new Date().toLocaleDateString('sv-SE');
  const left = Math.round((Date.parse(s.start) - Date.parse(today)) / 86400000);
  $('#dday').textContent = left > 0 ? `D-${left}` : left === 0 ? '오늘 출발' : '';
}

function render() {
  const s = settings();
  renderHeader(s);
  renderPlan(s);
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
