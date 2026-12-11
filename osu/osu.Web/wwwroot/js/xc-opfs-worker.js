// xc-osu! OPFS worker (xc softworks): performs off-UI-thread Origin Private File System I/O
// for content-addressed game files (/xc/xc-osu/files/*).
// Uses flat URI-encoded filenames inside a single OPFS directory ("xc-files") for O(1) lookup,
// createSyncAccessHandle() for writes (supported in Chromium, Firefox, Safari/WebKit), and
// Blob.slice().arrayBuffer() for lock-free concurrent reads.

let dir = null;
const locks = new Map(); // key -> Promise chain (serializes writes/deletes per key)
const INDEX_KEY = '.xc-index';
const PROBE_KEY = '.xc-probe';
const indexSizes = new Map(); // encoded OPFS key -> byte size
let indexFlushTimer = null;

function enqueue(key, fn) {
  const prev = locks.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.then(() => { if (locks.get(key) === tail) locks.delete(key); },
                         () => { if (locks.get(key) === tail) locks.delete(key); });
  locks.set(key, tail);
  return next;
}

async function ensureDir() {
  if (dir) return dir;
  const root = await navigator.storage.getDirectory();
  dir = await root.getDirectoryHandle('xc-files', { create: true });
  return dir;
}

async function writeKey(key, buf) {
  const d = await ensureDir();
  const fh = await d.getFileHandle(key, { create: true });
  if (typeof fh.createSyncAccessHandle === 'function') {
    const h = await fh.createSyncAccessHandle();
    try {
      h.truncate(0);
      if (buf.byteLength > 0) h.write(new Uint8Array(buf), { at: 0 });
      h.flush();
    } finally {
      h.close();
    }
  } else if (typeof fh.createWritable === 'function') {
    const w = await fh.createWritable();
    await w.write(buf);
    await w.close();
  } else {
    throw new Error('OPFS write API unavailable');
  }
}

async function readKey(key, offset, length) {
  const d = await ensureDir();
  const fh = await d.getFileHandle(key);
  const file = await fh.getFile();
  const slice = (offset === 0 && length >= file.size) ? file : file.slice(offset, offset + length);
  return slice.arrayBuffer();
}

async function readPersistedIndex(d) {
  const map = new Map();
  try {
    const fh = await d.getFileHandle(INDEX_KEY);
    const text = await (await fh.getFile()).text();
    for (const line of text.split('\n')) {
      const tab = line.indexOf('\t');
      if (tab <= 0) continue;
      const sz = Number(line.slice(tab + 1));
      if (Number.isFinite(sz) && sz >= 0) map.set(line.slice(0, tab), sz);
    }
  } catch { }
  return map;
}

async function flushPersistedIndex() {
  if (indexFlushTimer) { clearTimeout(indexFlushTimer); indexFlushTimer = null; }
  await enqueue(INDEX_KEY, async () => {
    const lines = [];
    for (const [k, sz] of indexSizes) lines.push(`${k}\t${sz}`);
    const bytes = new TextEncoder().encode(lines.join('\n'));
    try { await writeKey(INDEX_KEY, bytes.buffer); } catch { }
  });
}

function scheduleIndexFlush(immediate = false) {
  if (immediate) { flushPersistedIndex(); return; }
  if (indexFlushTimer) clearTimeout(indexFlushTimer);
  indexFlushTimer = setTimeout(() => { indexFlushTimer = null; flushPersistedIndex(); }, 250);
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (!msg || !msg.op) return;
  const { id, op } = msg;
  try {
    if (op === 'init') {
      const d = await ensureDir();
      // Smoke-test write API availability on an ephemeral probe file (some private modes allow getDirectory but reject sync handles).
      await writeKey(PROBE_KEY, new ArrayBuffer(0));
      try { await d.removeEntry(PROBE_KEY); } catch { }

      // Load persisted size index so returning visits skip 1,000+ serial handle.getFile() IPC calls (~1.2s -> ~15ms).
      const cached = await readPersistedIndex(d);
      indexSizes.clear();
      const entries = [];
      const missing = [];
      for await (const [name, handle] of d.entries()) {
        if (handle.kind !== 'file' || name === PROBE_KEY || name === INDEX_KEY) continue;
        const sz = cached.get(name);
        if (sz !== undefined) {
          indexSizes.set(name, sz);
          entries.push([decodeURIComponent(name), sz]);
        } else {
          missing.push([name, handle]);
        }
      }

      // Resolve any unindexed files in parallel batches of 32 instead of serially.
      const BATCH = 32;
      for (let i = 0; i < missing.length; i += BATCH) {
        const slice = missing.slice(i, i + BATCH);
        const resolved = await Promise.all(slice.map(async ([name, handle]) => {
          try {
            const f = await handle.getFile();
            return [name, f.size];
          } catch { return null; }
        }));
        for (const item of resolved) {
          if (!item) continue;
          indexSizes.set(item[0], item[1]);
          entries.push([decodeURIComponent(item[0]), item[1]]);
        }
      }

      if (missing.length > 0 || cached.size !== indexSizes.size)
        scheduleIndexFlush(false);

      self.postMessage({ id, ok: true, entries });
      return;
    }

    if (op === 'read') {
      const key = encodeURIComponent(msg.path);
      // Wait for any in-flight write to the same key before reading.
      const pending = locks.get(key);
      if (pending) await pending;
      const buf = await readKey(key, msg.offset | 0, msg.length | 0);
      self.postMessage({ id, ok: true, buf }, [buf]);
      return;
    }

    if (op === 'write') {
      const key = encodeURIComponent(msg.path);
      const len = msg.buf?.byteLength || 0;
      const prev = indexSizes.get(key);
      await enqueue(key, () => writeKey(key, msg.buf));
      indexSizes.set(key, len);
      // Flush immediately if an existing file changed size; debounce normal content-addressed adds.
      scheduleIndexFlush(prev !== undefined && prev !== len);
      self.postMessage({ id, ok: true });
      return;
    }

    if (op === 'remove') {
      const key = encodeURIComponent(msg.path);
      await enqueue(key, async () => {
        const d = await ensureDir();
        try { await d.removeEntry(key); } catch (err) { if (err?.name !== 'NotFoundError') throw err; }
      });
      if (indexSizes.delete(key)) scheduleIndexFlush(false);
      self.postMessage({ id, ok: true });
      return;
    }

    if (op === 'move') {
      const srcKey = encodeURIComponent(msg.from);
      const dstKey = encodeURIComponent(msg.to);
      if (srcKey === dstKey) { self.postMessage({ id, ok: true }); return; }
      let movedSize = 0;
      await enqueue(srcKey, async () => {
        const buf = await readKey(srcKey, 0, Number.MAX_SAFE_INTEGER);
        movedSize = buf.byteLength;
        await enqueue(dstKey, () => writeKey(dstKey, buf));
        const d = await ensureDir();
        try { await d.removeEntry(srcKey); } catch { }
      });
      indexSizes.delete(srcKey);
      indexSizes.set(dstKey, movedSize);
      scheduleIndexFlush(false);
      self.postMessage({ id, ok: true });
      return;
    }

    self.postMessage({ id, ok: false, error: 'unknown op: ' + op });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
