import { get as getBlob, put as putBlob } from '@vercel/blob';

const SIGNAL_TTL_MS = 90 * 1000;

class CallSignalStore {
  constructor() {
    this.memorySignals = new Map();
    this.queues = new Map();
  }

  get useBlob() {
    return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
  }

  _blobKey(userId) {
    return `teamspace/calls/${userId}.json`;
  }

  _enqueue(userId, task) {
    const prev = this.queues.get(userId) || Promise.resolve();
    const next = prev.then(task, task);
    this.queues.set(
      userId,
      next.catch(() => {})
    );
    return next;
  }

  _prune(signals) {
    const cutoff = Date.now() - SIGNAL_TTL_MS;
    return (Array.isArray(signals) ? signals : []).filter((s) => (s.ts || 0) >= cutoff);
  }

  async pushSignal(targetUserId, signal) {
    if (!targetUserId || !signal?.signalId) return;
    const entry = {
      ...signal,
      ts: Date.now(),
    };

    if (!this.useBlob) {
      const existing = this._prune(this.memorySignals.get(targetUserId) || []);
      if (!existing.some((s) => s.signalId === entry.signalId)) {
        existing.push(entry);
      }
      this.memorySignals.set(targetUserId, existing);
      return;
    }

    return this._enqueue(targetUserId, async () => {
      const key = this._blobKey(targetUserId);
      for (let attempt = 0; attempt < 6; attempt++) {
        let existing = [];
        let etag;
        try {
          const res = await getBlob(key, { access: 'private', useCache: false });
          if (res && res.statusCode === 200) {
            etag = res.blob.etag;
            existing = JSON.parse(await new Response(res.stream).text());
          }
        } catch {
          existing = [];
        }

        const next = this._prune(existing);
        if (!next.some((s) => s.signalId === entry.signalId)) {
          next.push(entry);
        }

        try {
          await putBlob(key, JSON.stringify(next), {
            access: 'private',
            allowOverwrite: true,
            addRandomSuffix: false,
            contentType: 'application/json',
            ...(attempt < 5 && etag ? { ifMatch: etag } : {}),
          });
          return;
        } catch (err) {
          const isConflict =
            err?.name === 'BlobPreconditionFailedError' ||
            /precondition|etag|mismatch|412/i.test(String(err?.message || ''));
          if (attempt < 5 && isConflict) {
            await new Promise((r) => setTimeout(r, 35 + Math.floor(Math.random() * 90)));
            continue;
          }
          console.warn('[CallSignals] Blob write error:', err.message);
          return;
        }
      }
    });
  }

  async getSignals(userId, ifNoneMatch = '') {
    if (!userId) return { signals: [], etag: '', unchanged: false };

    if (!this.useBlob) {
      const pruned = this._prune(this.memorySignals.get(userId) || []);
      this.memorySignals.set(userId, pruned);
      return { signals: pruned, etag: '', unchanged: false };
    }

    try {
      const res = await getBlob(this._blobKey(userId), {
        access: 'private',
        useCache: false,
        ...(ifNoneMatch ? { ifNoneMatch } : {}),
      });
      if (!res) return { signals: [], etag: '', unchanged: false };
      if (res.statusCode === 304) return { signals: [], etag: ifNoneMatch, unchanged: true };
      const parsed = JSON.parse(await new Response(res.stream).text());
      return {
        signals: this._prune(parsed),
        etag: res.blob.etag || '',
        unchanged: false,
      };
    } catch {
      return { signals: [], etag: '', unchanged: false };
    }
  }
}

export const callSignals = new CallSignalStore();
