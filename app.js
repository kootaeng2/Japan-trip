import { mins, num, overlaps, slot, toKRW, likes } from './calc.js';
import { openStore } from './store.js';
import { START } from './data.js';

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

const priceText = (i) => (num(i.price) === null ? '가격 미정' : `1인 ${(+i.price).toLocaleString('ko-KR')}${i.cur === 'JPY' ? '엔' : '원'}`);

// 시작 시각이 없는 item 문서라 일정표에는 나오지 않는다. item- 으로 시작해 기존 Firestore 규칙을 그대로 쓴다.
const PLACE = 'item-place-';
// shortcut: 좋아요는 기기 단위이고 규칙의 20필드 제한으로 장소당 6대까지. 더 필요하면 로그인을 붙인다.
let likeKey = `like_${crypto.randomUUID().slice(0, 8)}`;
try { likeKey = localStorage.getItem('like-key') ?? likeKey; localStorage.setItem('like-key', likeKey); } catch {}

const deleteButton = (d) => el('button', { type: 'button', className: 'danger', ariaLabel: `${d.title ?? '제목 없음'} 삭제`,
  onclick: () => { if (confirm(`'${d.title ?? '제목 없음'}'을(를) 삭제할까요? 되돌릴 수 없습니다.`)) store.remove(d.id); } }, '삭제');

let view = 'plan';
let filter = { cat: '', area: '', book: false };
let map, pins, pinKey = '', picking = null; // picking: 지도를 누르면 핀을 찍을 장소 ID
let store, docs = {}, editing = null;
// 여행 중이면 오늘 일차 탭을 먼저 연다.
let current = Math.min(3, Math.max(0, Math.round((Date.parse(new Date().toLocaleDateString('sv-SE')) - Date.parse(START)) / 86400000)));

const settings = () => {
  const s = { ...DEFAULTS, ...docs.settings, start: START };
  s.people = Math.max(1, Math.floor(num(s.people) ?? 2));
  return s;
};
// 항공편·숙소는 settings 문서에 저장돼 있다(공개 저장소에 두지 않으려고).
const flights = () => (Array.isArray(docs.settings?.flights) ? docs.settings.flights : [])
  .filter((f) => f && mins(f.start) !== null && mins(f.end) !== null && [0, 3].includes(f.day));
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
  document.querySelectorAll('#views button').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; renderView(); renderPlaces(); }));
  $('#tabs').append(...[0, 1, 2, 3].map((day) => el('button', { type: 'button',
    onclick: () => { current = day; renderPlan(settings()); } }, `${day + 1}일차`, el('small', {}, dayLabel(START, day).replace(/^\d+월 /, '')))));
}

const ticket = (f, day) => {
  const m = mins(f.end) - mins(f.start); // 한국과 일본은 같은 시간대
  const [date, dow] = dayLabel(START, day).split(' (');
  return el('div', { className: 'ticket' },
    el('div', { className: 'main' },
      el('p', { className: 'air' }, day === 0 ? '가는 편' : '오는 편', ', ', f.no),
      el('div', { className: 'route' },
        el('div', {}, el('b', {}, f.fromCode), el('time', {}, f.start), el('span', {}, f.from)),
        el('p', { className: 'dur' }, `${Math.floor(m / 60)}시간 ${m % 60}분`),
        el('div', { className: 'r' }, el('b', {}, f.toCode), el('time', {}, f.end), el('span', {}, f.to)))),
    el('div', { className: 'stub' }, el('span', {}, '탑승일'), el('b', {}, date.replace('월 ', '/').replace('일', '')), el('span', {}, `${dow.replace(')', '')}요일`)));
};

// replaceChildren은 false/null을 글자로 찍으므로 거른다.
const put = (node, ...kids) => node.replaceChildren(...kids.filter((k) => k != null && k !== false));

function renderInfo() {
  const fl = flights(), h = docs.settings?.hotel;
  put($('#flights'), ...fl.map((f) => ticket(f, f.day)),
    !fl.length && el('p', { className: 'warn' }, '이 코드에는 항공편 정보가 없습니다. 코드를 확인하세요.'));
  put($('#hotel'), ...(h ? [
    el('p', { className: 'air' }, String(h.room ?? '')),
    el('h3', {}, String(h.name ?? '')),
    el('p', {}, String(h.address ?? ''), ' ', h.address && link(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.address)}`, '지도')),
    el('p', { className: 'hint' }, String(h.near ?? '')),
    el('dl', {}, el('div', {}, el('dt', {}, '체크인'), el('dd', {}, String(h.checkIn ?? ''))),
      el('div', {}, el('dt', {}, '체크아웃'), el('dd', {}, String(h.checkOut ?? ''))))] : [el('p', { className: 'hint' }, '숙소 정보 없음')]));
}

function renderPlan(s) {
  for (const key of ['rate', 'rateDate']) fill($('#trip')[key], s[key]);
  const mine0 = items();
  // 항공편은 고정 행으로 넣어 겹침 검사에도 포함한다.
  const list = [...mine0, ...flights().map((f) => ({ ...f, fixed: true }))]
    .sort((a, b) => a.day - b.day || mins(a.start) - mins(b.start));
  const clash = overlaps(list);
  let grand = 0, unknown = 0;
  const days = [0, 1, 2, 3].map((day) => {
    // 항공편은 겹침 검사에만 쓰고 위의 항공편 칸에 따로 보여준다.
    const mine = list.filter((i) => i.day === day && !i.fixed);
    let total = 0;
    const rows = mine.map((i) => {
      const krw = toKRW(i.price, i.cur, s.rate);
      if (krw === null) unknown++; else total += krw;
      return el('li', { className: `${i.cat === '이동' ? 'move' : ''} ${clash.has(i.id) ? 'clash' : ''}`.trim() },
        el('time', {}, i.start, el('span', {}, i.end ?? '')),
        el('div', {},
          el('button', { type: 'button', className: 'title', onclick: () => openEditor(i) }, String(i.title ?? '제목 없음')),
          el('p', {}, `${slot(i.start)}, ${i.cat ?? ''}, ${priceText(i)}`),
          i.place && el('p', {}, String(i.place), ' ', link(i.map, '지도')),
          !i.place && link(i.map, '지도'),
          i.memo && el('p', { className: 'memo' }, String(i.memo)),
          clash.has(i.id) && el('p', { className: 'warn' }, '다른 일정과 시간이 겹칩니다.'),
          el('div', { className: 'actions' }, deleteButton(i))));
    });
    grand += total;
    return el('article', { hidden: day !== current },
      rows.length ? el('ol', { className: 'timetable' }, ...rows) : el('p', { className: 'hint' }, '아직 일정이 없습니다.'),
      el('p', { className: 'daysum' }, `1인 ${won(total)}, ${s.people}명 ${won(total * s.people)}`),
      el('button', { type: 'button', onclick: () => openEditor({ day }) }, `${day + 1}일차에 일정 추가`));
  });
  days.push(el('p', { className: 'total' }, `전체 1인 ${won(grand)}, ${s.people}명 ${won(grand * s.people)}`),
    el('p', { className: 'hint' }, unknown ? `가격이나 환율이 미정인 ${unknown}건은 합계에서 빠졌습니다.` : ''),
    el('p', { className: 'hint' }, s.rate ? `환율 100엔 = ${s.rate}원, 입력일 ${s.rateDate || '미정'}` : '환율 미정: 엔화 가격은 합계에 넣지 않습니다.'));
  $('#days').replaceChildren(...days);
  document.querySelectorAll('#tabs button').forEach((b, n) => { b.ariaPressed = String(n === current); });
}

function renderPlaces() {
  const focused = document.activeElement?.id;
  const planned = items();
  // 지역 목록은 편집 창의 선택지가 기준. 목록에 없는 값과 빈 값은 '지역 미정'으로 맨 뒤에 둔다.
  const areas = [...[...$('#item').area].slice(1).map((o) => o.value), '지역 미정'];
  const areaOf = (p) => (areas.includes(p.area) ? p.area : '지역 미정');
  const all = Object.entries(docs).filter(([id]) => id.startsWith(PLACE)).map(([id, d]) => ({ ...d, id }))
    .sort((a, b) => areas.indexOf(areaOf(a)) - areas.indexOf(areaOf(b)) || likes(b) - likes(a) || String(a.title).localeCompare(String(b.title), 'ko'));
  const byKind = all.filter((p) => (!filter.cat || p.cat === filter.cat) && (!filter.book || p.book));
  const list = byKind.filter((p) => !filter.area || areaOf(p) === filter.area);
  const chip = (text, change, on, count) => el('button', { type: 'button', id: `chip-${text}`, ariaPressed: String(on),
    onclick: () => { filter = { ...filter, ...change }; picking = null; renderPlaces(); } }, text, count != null && el('small', {}, ` ${count}`));
  const must = all.filter((p) => p.book === '필수').length, should = all.filter((p) => p.book === '권장').length;
  put($('#filter'),
    el('div', { className: 'head' }, el('h2', {}, '맛집·할거리 후보'),
      el('button', { type: 'button', onclick: () => openEditor({ isPlace: true, cat: filter.cat || '관광', area: filter.area === '지역 미정' ? '' : filter.area }) }, '+ 추가')),
    el('p', { className: 'hint' }, '가고 싶은 곳에 좋아요를 누르고, 일정에 추가로 날짜를 정해 옮기세요.'),
    must + should > 0 && el('div', { className: 'notice' }, el('b', {}, `예약 필수 ${must}곳, 권장 ${should}곳`), el('br'), '1월 초는 연휴라 붐빌 수 있으니 미리 예약하세요.'),
    el('div', { className: 'chips', role: 'group', ariaLabel: '지역' }, chip('전체', { area: '' }, !filter.area, byKind.length),
      ...areas.filter((a) => a === filter.area || all.some((p) => areaOf(p) === a))
        .map((a) => chip(a, { area: a }, filter.area === a, byKind.filter((p) => areaOf(p) === a).length))),
    el('div', { className: 'chips', role: 'group', ariaLabel: '종류' }, ...[['모든 종류', ''], ['음식', '식사'], ['관광', '관광'], ['쇼핑', '쇼핑']]
      .map(([text, cat]) => chip(text, { cat }, filter.cat === cat)), chip('예약 필요한 곳만', { book: !filter.book }, filter.book)));
  renderMap(list);
  const rows = list.map((p, n) => {
    const liked = p[likeKey] === true;
    const when = planned.filter((i) => i.from === p.id).map((i) => `${i.day + 1}일차 ${i.start}`).join(', ');
    const photo = safeUrl(p.photo);
    return el('li', { id: `row-${p.id}`, className: photo ? 'photo' : '' },
      photo && el('figure', {},
        el('img', { src: photo, alt: String(p.title ?? ''), onerror: (e) => e.target.remove() }),
        p.credit && el('figcaption', {}, '사진: ', link(p.photoSrc, String(p.credit)) || String(p.credit))),
      el('div', {},
      el('button', { type: 'button', className: 'title', onclick: () => openEditor(p) }, `${n + 1}. ${p.title ?? '제목 없음'}`),
      el('p', {}, `${p.cat ?? ''}, ${priceText(p)}`, p.book && el('em', {}, `, 예약 ${p.book}`)),
      (p.place || p.map) && el('p', {}, String(p.place ?? ''), ' ', link(p.map, '지도') || ''),
      p.memo && el('p', { className: 'memo' }, String(p.memo)),
      when && el('p', {}, `일정에 있음: ${when}`),
      el('div', { className: 'actions' },
        el('button', { type: 'button', id: `like-${p.id}`, className: liked ? 'picked' : '', ariaPressed: String(liked),
          onclick: () => store.patch(p.id, { [likeKey]: !liked }) }, `좋아요 ${likes(p)}`),
        el('button', { type: 'button', onclick: () => openEditor({ ...p, id: undefined, from: p.id, day: current }) }, '일정에 추가'),
        window.L && el('button', { type: 'button', onclick: () => {
          picking = picking === p.id ? null : p.id;
          renderPlaces();
          if (picking) $('#map').scrollIntoView({ block: 'center' });
        } }, picking === p.id ? '핀 찍기 취소' : hasPin(p) ? '핀 옮기기' : '핀 찍기'),
        deleteButton(p))));
  });
  put($('#place-list'),
    ...areas.flatMap((name) => {
      const mine = rows.filter((_, i) => areaOf(list[i]) === name);
      return mine.length ? [el('h2', {}, `${name} ${mine.length}곳`), el('ul', { className: 'places' }, ...mine)] : [];
    }),
    !rows.length && el('p', { className: 'hint' }, all.length ? '조건에 맞는 장소가 없습니다.' : '아직 장소가 없습니다. 가고 싶은 곳을 추가하세요.'));
  // 다시 그려도 좋아요·필터 버튼의 키보드 포커스를 유지한다.
  if (/^(like|chip)-/.test(focused)) document.getElementById(focused)?.focus();
}

const hasPin = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng);

function renderMap(list) {
  // 지도를 못 받아도 목록은 그대로 쓴다. 숨겨진 상태에서는 크기가 0이라 탭을 열 때 만든다.
  if (!window.L) { $('#map').hidden = true; $('#map-hint').textContent = '지도를 불러오지 못했습니다.'; return; }
  if (view !== 'places') return;
  if (!map) {
    map = L.map('map').setView([34.6687, 135.5013], 12); // 난바
    // OSM은 Referer 없는 요청을 막는다. 페이지 기본값은 no-referrer다.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    pins = L.layerGroup().addTo(map);
    map.on('click', ({ latlng }) => {
      if (!picking) return;
      const id = picking;
      picking = null;
      if (docs[id]) store.patch(id, { lat: latlng.lat, lng: latlng.lng });
    });
  }
  $('#map').classList.toggle('picking', !!picking);
  const target = list.find((p) => p.id === picking);
  const missing = list.filter((p) => !hasPin(p)).length;
  $('#map-hint').textContent = target ? `${hasPin(target) ? '' : '핀이 아직 없습니다. '}지도에서 '${target.title}' 위치를 누르세요.` : missing ? `핀이 없는 장소 ${missing}곳은 '핀 찍기'로 표시할 수 있습니다.` : '';

  // 같은 자리의 장소는 핀 하나로 묶는다.
  const spots = new Map();
  list.forEach((p, n) => {
    if (!hasPin(p)) return;
    const at = `${p.lat},${p.lng}`;
    spots.set(at, [...(spots.get(at) ?? []), { ...p, n: n + 1 }]);
  });
  const key = JSON.stringify([...spots].map(([at, ps]) => [at, ps.map((p) => [p.n, p.title])]));
  if (key === pinKey) return;
  const where = (k) => JSON.parse(k || '[]').map(([at]) => at).sort().join();
  const moved = where(key) !== where(pinKey);
  pinKey = key;
  pins.clearLayers();
  for (const ps of spots.values()) {
    L.marker([ps[0].lat, ps[0].lng], { title: ps.map((p) => p.title).join(', '),
      icon: L.divIcon({ className: 'pin', iconSize: [0, 0], html: el('span', {}, ps.map((p) => p.n).join('·')) }) })
      .bindPopup(el('div', {}, ...ps.map((p) => el('button', { type: 'button',
        onclick: () => document.getElementById(`row-${p.id}`)?.scrollIntoView({ block: 'center' }) }, `${p.n}. ${p.title}`))))
      // 멀리서 보면 핀이 겹치므로 누르면 그 자리로 확대한다.
      .on('click', ({ latlng }) => { if (map.getZoom() < 15) map.setView(latlng, 15); })
      .addTo(pins);
  }
  if (moved && spots.size) map.fitBounds([...spots.values()].map(([p]) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 15 });
}

// 장소 이름만 OpenStreetMap 검색에 보내 간사이 안에서 좌표를 찾는다. 못 찾으면 핀 없이 두고 직접 찍게 한다.
async function locate(id, name, isNew) {
  let hit;
  try {
    const q = new URLSearchParams({ q: name, format: 'jsonv2', limit: 1, countrycodes: 'jp', viewbox: '135.0,35.2,136.0,34.3', bounded: 1 });
    [hit] = await (await fetch(`https://nominatim.openstreetmap.org/search?${q}`, { referrerPolicy: 'strict-origin-when-cross-origin' })).json();
  } catch {}
  if (docs[id]) store.patch(id, { lat: hit ? +hit.lat : null, lng: hit ? +hit.lon : null });
  // 새 장소를 못 찾으면 바로 지도를 눌러 찍을 수 있게 한다.
  if (isNew && !hit && docs[id] && window.L && view === 'places' && !picking && !$('#editor').open) {
    picking = id;
    renderPlaces();
    $('#map').scrollIntoView({ block: 'center' });
  }
}

// 예약 방법은 장소처럼 시작 시각이 없는 item 문서라 일정표에는 나오지 않는다.
const BOOK = 'item-book-';
function renderBooks() {
  const focused = document.activeElement?.id;
  const list = Object.entries(docs).filter(([id]) => id.startsWith(BOOK)).map(([id, d]) => ({ ...d, id }))
    .sort((a, b) => (num(a.order) ?? 999) - (num(b.order) ?? 999));
  const todo = list.filter((b) => b.need === true), left = todo.filter((b) => b.done !== true).length;
  const row = (b) => {
    const tel = String(b.tel ?? '').replace(/[^\d+]/g, '');
    return el('li', { className: b.done === true ? 'done' : '' },
      el('h3', {}, String(b.title ?? '제목 없음')),
      el('p', {}, String(b.when ?? ''), b.status && el('em', {}, `, ${b.status}`)),
      el('ol', {}, ...String(b.how ?? '').split('\n').filter(Boolean).map((t) => el('li', {}, t))),
      (safeUrl(b.link) || tel) && el('p', { className: 'links' }, link(b.link, String(b.linkText || '예약 페이지')) || '', ' ', tel && el('a', { href: `tel:${tel}` }, `전화 ${b.tel}`)),
      b.need === true && el('div', { className: 'actions' }, el('button', { type: 'button', id: `book-${b.id}`, className: b.done === true ? 'picked' : '', ariaPressed: String(b.done === true),
        onclick: () => store.patch(b.id, { done: b.done !== true }) }, b.done === true ? '완료함' : '완료로 표시')));
  };
  const rest = list.filter((b) => b.need !== true);
  put($('#books'),
    el('div', { className: 'head' }, el('h2', {}, '예약 정리')),
    todo.length > 0 && el('p', { className: 'hint' }, left ? `할 일 ${todo.length}개 중 ${left}개 남았습니다.` : '모두 끝냈습니다.'),
    todo.length > 0 && el('ul', { className: 'places books' }, ...todo.map(row)),
    rest.length > 0 && el('h2', {}, '예약 없이 가는 곳'),
    rest.length > 0 && el('ul', { className: 'places books' }, ...rest.map(row)),
    !list.length && el('p', { className: 'hint' }, '아직 정리한 예약이 없습니다.'));
  if (/^book-/.test(focused)) document.getElementById(focused)?.focus();
}

function renderView() {
  for (const b of document.querySelectorAll('#views button')) {
    b.ariaPressed = String(b.dataset.view === view);
    $(`#${b.dataset.view}`).hidden = b.dataset.view !== view;
  }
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
  renderInfo();
  renderPlan(s);
  renderPlaces();
  renderBooks();
  renderView();
}

function openEditor(item) {
  const isPlace = item.isPlace || !!item.id?.startsWith(PLACE);
  editing = { ...item, isPlace };
  const form = $('#item'), s = settings();
  form.day.replaceChildren(...[0, 1, 2, 3].map((i) => new Option(dayLabel(s.start, i), i)));
  form.reset();
  // 장소에는 날짜와 시각이 없다. disabled면 필수 검사와 저장에서 빠진다.
  // 새 장소는 이름·분류·지역만 받고, 나머지는 저장한 뒤 제목을 눌러 채운다.
  const quick = isPlace && !item.id;
  for (const box of form.querySelectorAll('[data-when], [data-place], [data-more]')) {
    const { when, place, more } = box.dataset;
    const off = (when != null && isPlace) || (place != null && !isPlace) || (more != null && quick);
    box.hidden = off;
    (box.matches('fieldset') ? box : box.querySelector('input, select, textarea')).disabled = off;
  }
  $('#title-label').textContent = isPlace ? '장소 이름' : '제목';
  $('#editor').ariaLabel = isPlace ? '장소 편집' : '일정 편집';
  for (const [k, v] of Object.entries(item)) if (form.elements[k]) form.elements[k].value = v ?? '';
  form.end.setCustomValidity('');
  form.querySelector('.danger').hidden = !item.id;
  $('#editor').returnValue = '';
  $('#editor').showModal();
  for (const r of form.querySelectorAll('.pick :checked')) r.parentNode.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#editor').scrollTop = 0;
}

$('#item').addEventListener('input', (e) => e.currentTarget.end.setCustomValidity(''));
$('#item').addEventListener('submit', (e) => {
  const f = e.currentTarget;
  if (e.submitter.value === 'save' && !editing.isPlace && mins(f.end.value) <= mins(f.start.value)) {
    e.preventDefault();
    f.end.setCustomValidity('종료는 시작보다 늦어야 합니다.');
    f.end.reportValidity();
  } else if (e.submitter.value === 'delete' && !confirm(`이 ${editing.isPlace ? '장소를' : '일정을'} 삭제할까요?`)) e.preventDefault();
});
$('#editor').addEventListener('close', () => {
  const action = $('#editor').returnValue, f = $('#item');
  if (action === 'delete') return store.remove(editing.id);
  if (action !== 'save') return;
  const data = Object.fromEntries(new FormData(f));
  if (!editing.isPlace) data.day = +data.day;
  data.title = data.title.trim();
  current = data.day ?? current;
  // 기존 항목은 바꾼 필드만 저장해 동행의 수정을 덮지 않는다.
  if (editing.id) {
    const changed = Object.fromEntries(Object.entries(data).filter(([k, v]) => v !== (editing[k] ?? '')));
    // 사진을 바꾸면 이전 사진의 출처는 지운다.
    if ('photo' in changed) Object.assign(changed, { credit: '', photoSrc: '' });
    if (Object.keys(changed).length) store.patch(editing.id, changed);
    if (editing.isPlace && 'place' in changed) locate(editing.id, data.place || data.title);
  } else {
    if (editing.from) data.from = editing.from;
    const id = `${editing.isPlace ? PLACE : 'item-'}${crypto.randomUUID()}`;
    // 걸러 둔 조건 때문에 방금 추가한 장소와 핀이 안 보이는 일을 막는다.
    if (editing.isPlace) filter = { cat: '', area: '', book: false };
    store.patch(id, data);
    if (editing.isPlace) locate(id, data.title, true);
  }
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
    await navigator.clipboard.writeText(location.origin + location.pathname);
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

// shortcut: 짧은 코드는 누구나 대입해 볼 수 있다. 더 막으려면 Firebase 로그인을 붙인다.
const codeToId = async (code) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`japan-trip:${code}`)))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');
const TRIP_KEY = 'trip-id';

function start(tripId) {
  $('#gate').hidden = true;
  setStatus('wait');
  // 첫 데이터가 오기 전에는 입력을 막아, 기존 값을 빈 값으로 덮지 않는다.
  openStore((next) => {
    docs = next;
    $('main').hidden = false;
    queueMicrotask(render);
  }, setStatus, tripId).then((s) => { store = s; })
    .catch(() => setStatus('error', '저장소에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.'));
}

$('#gate').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = await codeToId(e.currentTarget.code.value.trim());
  try { localStorage.setItem(TRIP_KEY, id); } catch {}
  start(id);
});
$('#leave').addEventListener('click', () => {
  try { localStorage.removeItem(TRIP_KEY); } catch {}
  location.reload();
});

buildStatic();
// 예전 링크의 # 뒤 값은 더 쓰지 않는다.
if (location.hash) history.replaceState(null, '', location.pathname);
let saved = null;
try { saved = localStorage.getItem(TRIP_KEY); } catch {}
if (/^[0-9a-f]{64}$/.test(saved ?? '')) start(saved);
else { $('#gate').hidden = false; setStatus('', '입장 코드를 입력하세요.'); }
