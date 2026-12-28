// 저장소는 { docId: 필드들 } 모음. patch는 바뀐 필드만 병합해 동시 수정을 덜 덮어쓴다.
import { firebaseConfig } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';

export async function openStore(onData, onStatus) {
  return firebaseConfig ? firestoreStore(onData, onStatus) : localStore(onData, onStatus);
}

function localStore(onData, onStatus) {
  const KEY = 'japan-trip';
  const read = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return null; }
  };
  const emit = () => {
    const docs = read();
    if (docs) onData(docs);
    else onStatus('error', '저장된 데이터를 읽지 못했습니다. 기존 데이터는 지우지 않았습니다.');
  };
  const write = (change) => {
    const docs = read();
    if (!docs) return emit();
    change(docs);
    try {
      localStorage.setItem(KEY, JSON.stringify(docs));
      onStatus('local');
    } catch {
      onStatus('error', '저장하지 못했습니다. 브라우저 저장 공간과 사생활 보호 모드를 확인하세요.');
    }
    emit();
  };
  addEventListener('storage', (e) => e.key === KEY && emit());
  onStatus('local');
  emit();
  return {
    patch: (id, fields) => write((d) => { d[id] = { ...d[id], ...fields }; }),
    remove: (id) => write((d) => { delete d[id]; }),
  };
}

async function firestoreStore(onData, onStatus) {
  const [{ initializeApp }, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-firestore.js`),
  ]);
  let tripId = location.hash.slice(1);
  if (!/^[0-9a-f]{32,}$/.test(tripId)) {
    tripId = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
    history.replaceState(null, '', `#${tripId}`);
  }
  addEventListener('hashchange', () => location.reload());
  const db = fs.getFirestore(initializeApp(firebaseConfig));
  const col = fs.collection(db, 'trips', tripId, 'docs');
  const fail = () => onStatus('error', '저장하거나 불러오지 못했습니다. 연결과 보안 규칙을 확인하세요.');
  let got = false;
  setTimeout(() => got || onStatus('error', '서버에서 일정을 받지 못했습니다. 인터넷 연결과 광고 차단 앱을 확인하고 새로고침하세요.'), 15000);
  fs.onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
    // 서버 응답 전의 빈 캐시는 그리지 않는다.
    if (snap.metadata.fromCache && snap.empty) return onStatus('wait');
    got = true;
    onData(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()])));
    onStatus(snap.metadata.hasPendingWrites ? 'saving' : snap.metadata.fromCache ? 'offline' : 'synced');
  }, fail);
  return {
    patch: (id, fields) => fs.setDoc(fs.doc(col, id), fields, { merge: true }).catch(fail),
    remove: (id) => fs.deleteDoc(fs.doc(col, id)).catch(fail),
  };
}
