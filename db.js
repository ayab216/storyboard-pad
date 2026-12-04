// IndexedDB 存储：projects（项目元数据）和 blobs（每格每层的 PNG、缩略图、海报帧）
const DB_NAME = 'storyboard-pad';
let dbp = null;

function open() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

const wrap = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = t => new Promise((res, rej) => {
  t.oncomplete = () => res();
  t.onerror = () => rej(t.error);
  t.onabort = () => rej(t.error || new Error('存储事务中止（可能是空间不足）'));
});

async function store(name, mode = 'readonly') {
  const d = await open();
  const t = d.transaction(name, mode);
  return [t, t.objectStore(name)];
}

export async function listProjects() { const [, s] = await store('projects'); return wrap(s.getAll()); }
export async function getProject(id) { const [, s] = await store('projects'); return wrap(s.get(id)); }
export async function putProject(p) { const [t, s] = await store('projects', 'readwrite'); s.put(p); return done(t); }

export async function deleteProject(id) {
  const d = await open();
  const t = d.transaction(['projects', 'blobs'], 'readwrite');
  t.objectStore('projects').delete(id);
  t.objectStore('blobs').delete(IDBKeyRange.bound(id + '/', id + '/￿'));
  return done(t);
}

export async function getBlob(k) { const [, s] = await store('blobs'); return wrap(s.get(k)); }
export async function putBlobs(entries) {
  const [t, s] = await store('blobs', 'readwrite');
  for (const [k, v] of entries) s.put(v, k);
  return done(t);
}
export async function deleteBlobs(keys) {
  if (!keys.length) return;
  const [t, s] = await store('blobs', 'readwrite');
  for (const k of keys) s.delete(k);
  return done(t);
}
export async function deletePrefix(prefix) {
  const [t, s] = await store('blobs', 'readwrite');
  s.delete(IDBKeyRange.bound(prefix, prefix + '￿'));
  return done(t);
}
