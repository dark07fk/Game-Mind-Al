'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STORAGE_VERSION = 1;

  class GameMindEngine {
    constructor({ storage = null, storageKey = 'game-mind-state-v1' } = {}) {
      if (storage !== null &&
          (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function')) {
        throw new TypeError('موفر التخزين المحلي غير صالح');
      }
      if (typeof storageKey !== 'string' || !storageKey.trim()) {
        throw new TypeError('مفتاح التخزين مطلوب');
      }
      this.games = new Map();
      this.storage = storage;
      this.storageKey = storageKey;
      this.persistenceError = null;
      this.persistenceStatus = storage ? 'ready' : 'memory-only';
      if (storage) this.#restore();
    }

    #restore() {
      try {
        const raw = this.storage.getItem(this.storageKey);
        if (raw === null || raw === '') return;
        const envelope = JSON.parse(raw);
        // Migrate the app's previous raw-array save format without discarding data.
        if (Array.isArray(envelope)) {
          this.#replaceState(envelope);
          this.#persist();
          this.persistenceStatus = 'migrated';
          return;
        }
        if (!envelope || envelope.version !== STORAGE_VERSION || !Array.isArray(envelope.profiles)) {
          throw new TypeError('إصدار بيانات الذاكرة غير مدعوم');
        }
        this.#replaceState(envelope.profiles);
        this.persistenceStatus = 'loaded';
      } catch (error) {
        this.persistenceStatus = 'load-error';
        this.persistenceError = error && error.message ? error.message : 'تعذر تحميل الذاكرة';
      }
    }

    #persist() {
      if (!this.storage) return;
      this.storage.setItem(this.storageKey, JSON.stringify({
        version: STORAGE_VERSION,
        profiles: this.exportState()
      }));
      this.persistenceStatus = 'saved';
      this.persistenceError = null;
    }

    #mutate(operation) {
      const before = this.exportState();
      try {
        const result = operation();
        this.#persist();
        return result;
      } catch (error) {
        this.#replaceState(before);
        if (this.storage) {
          this.persistenceStatus = 'save-error';
          this.persistenceError = error && error.message ? error.message : 'تعذر حفظ الذاكرة';
        }
        throw error;
      }
    }

    addGame({ id, name }) {
      return this.#mutate(() => {
        if (typeof id !== 'string' || !id.trim()) throw new TypeError('معرف اللعبة مطلوب');
        if (typeof name !== 'string' || !name.trim()) throw new TypeError('اسم اللعبة مطلوب');
        if (this.games.has(id)) throw new Error('اللعبة موجودة بالفعل');
        const profile = { id, name: name.trim(), sessions: [], proposals: [] };
        this.games.set(id, profile);
        return this.getGame(id);
      });
    }

    getGame(id) {
      const game = this.games.get(id);
      return game ? structuredClone(game) : null;
    }

    listGames() {
      return [...this.games.values()].map(game => ({
        id: game.id, name: game.name, sessionCount: game.sessions.length,
        pendingProposalCount: game.proposals.filter(p => p.status === 'pending').length
      }));
    }

    recordSession(gameId, { date, metrics = {}, note = '' } = {}) {
      return this.#mutate(() => {
        const game = this.#requireGame(gameId);
        if (!date || Number.isNaN(Date.parse(date))) throw new TypeError('تاريخ الجلسة غير صالح');
        if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) throw new TypeError('المقاييس يجب أن تكون كائناً');
        for (const [key, value] of Object.entries(metrics)) {
          if (!key.trim() || typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('كل مقياس يجب أن يكون رقماً صالحاً وله اسم');
        }
        const session = { id: 'session-' + (game.sessions.length + 1), date: new Date(date).toISOString(), metrics: { ...metrics }, note: String(note) };
        game.sessions.push(session);
        return structuredClone(session);
      });
    }

    evaluate(gameId, metric) {
      const game = this.#requireGame(gameId);
      if (typeof metric !== 'string' || !metric.trim()) throw new TypeError('اسم المقياس مطلوب');
      const values = game.sessions.map(s => s.metrics[metric]).filter(v => typeof v === 'number' && Number.isFinite(v));
      if (!values.length) return { gameId, metric, sampleCount: 0, latest: null, average: null, trend: 'insufficient-data' };
      const average = values.reduce((a, b) => a + b, 0) / values.length;
      const delta = values.length > 1 ? values.at(-1) - values.at(-2) : 0;
      return { gameId, metric, sampleCount: values.length, latest: values.at(-1), average, trend: delta > 0 ? 'increasing' : delta < 0 ? 'decreasing' : 'stable' };
    }

    proposeImprovement(gameId, { title, reason, change }) {
      return this.#mutate(() => {
        const game = this.#requireGame(gameId);
        if (![title, reason].every(v => typeof v === 'string' && v.trim())) throw new TypeError('عنوان الاقتراح وسببه مطلوبان');
        if (change === undefined) throw new TypeError('تفاصيل التغيير المقترح مطلوبة');
        const proposal = { id: 'proposal-' + (game.proposals.length + 1), title: title.trim(), reason: reason.trim(), change: structuredClone(change), status: 'pending', createdAt: new Date().toISOString() };
        game.proposals.push(proposal);
        return structuredClone(proposal);
      });
    }

    decideProposal(gameId, proposalId, decision) {
      return this.#mutate(() => {
        const game = this.#requireGame(gameId);
        if (!['approve', 'reject'].includes(decision)) throw new TypeError('قرار غير صالح');
        const proposal = game.proposals.find(p => p.id === proposalId);
        if (!proposal) throw new Error('الاقتراح غير موجود');
        if (proposal.status !== 'pending') throw new Error('تم اتخاذ قرار بشأن هذا الاقتراح مسبقاً');
        proposal.status = decision === 'approve' ? 'approved' : 'rejected';
        proposal.decidedAt = new Date().toISOString();
        return structuredClone(proposal);
      });
    }

    exportState() { return [...this.games.values()].map(game => structuredClone(game)); }

    #replaceState(profiles) {
      if (!Array.isArray(profiles)) throw new TypeError('بيانات الحفظ غير صالحة');
      const restored = new Map();
      for (const profile of profiles) {
        if (!profile || typeof profile.id !== 'string' || !profile.id.trim() ||
            typeof profile.name !== 'string' || !profile.name.trim() ||
            !Array.isArray(profile.sessions) || !Array.isArray(profile.proposals) || restored.has(profile.id)) {
          throw new TypeError('ملف لعبة تالف أو مكرر');
        }
        for (const session of profile.sessions) {
          if (!session || typeof session.id !== 'string' || !session.metrics ||
              typeof session.metrics !== 'object' || Array.isArray(session.metrics)) {
            throw new TypeError('سجل خبرة تالف');
          }
        }
        for (const proposal of profile.proposals) {
          if (!proposal || typeof proposal.id !== 'string' ||
              !['pending', 'approved', 'rejected'].includes(proposal.status)) {
            throw new TypeError('اقتراح تحسين تالف');
          }
        }
        restored.set(profile.id, structuredClone(profile));
      }
      this.games = restored;
      return this.listGames();
    }

    importState(profiles) {
      return this.#mutate(() => this.#replaceState(profiles));
    }

    save() {
      this.#persist();
      return this.getPersistenceStatus();
    }

    getPersistenceStatus() {
      return { enabled: Boolean(this.storage), status: this.persistenceStatus, error: this.persistenceError };
    }

    #requireGame(id) {
      const game = this.games.get(id);
      if (!game) throw new Error('اللعبة غير مسجلة');
      return game;
    }
  }
  return { GameMindEngine, STORAGE_VERSION };
});
