'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  class GameMindEngine {
    constructor() { this.games = new Map(); }

    addGame({ id, name }) {
      if (typeof id !== 'string' || !id.trim()) throw new TypeError('معرف اللعبة مطلوب');
      if (typeof name !== 'string' || !name.trim()) throw new TypeError('اسم اللعبة مطلوب');
      if (this.games.has(id)) throw new Error('اللعبة موجودة بالفعل');
      const profile = { id, name: name.trim(), sessions: [], proposals: [] };
      this.games.set(id, profile);
      return this.getGame(id);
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
      const game = this.#requireGame(gameId);
      if (!date || Number.isNaN(Date.parse(date))) throw new TypeError('تاريخ الجلسة غير صالح');
      if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) throw new TypeError('المقاييس يجب أن تكون كائناً');
      for (const [key, value] of Object.entries(metrics)) {
        if (!key.trim() || typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('كل مقياس يجب أن يكون رقماً صالحاً وله اسم');
      }
      const session = { id: 'session-' + (game.sessions.length + 1), date: new Date(date).toISOString(), metrics: { ...metrics }, note: String(note) };
      game.sessions.push(session);
      return structuredClone(session);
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
      const game = this.#requireGame(gameId);
      if (![title, reason].every(v => typeof v === 'string' && v.trim())) throw new TypeError('عنوان الاقتراح وسببه مطلوبان');
      if (change === undefined) throw new TypeError('تفاصيل التغيير المقترح مطلوبة');
      const proposal = { id: 'proposal-' + (game.proposals.length + 1), title: title.trim(), reason: reason.trim(), change: structuredClone(change), status: 'pending', createdAt: new Date().toISOString() };
      game.proposals.push(proposal);
      return structuredClone(proposal);
    }

    decideProposal(gameId, proposalId, decision) {
      const game = this.#requireGame(gameId);
      if (!['approve', 'reject'].includes(decision)) throw new TypeError('قرار غير صالح');
      const proposal = game.proposals.find(p => p.id === proposalId);
      if (!proposal) throw new Error('الاقتراح غير موجود');
      if (proposal.status !== 'pending') throw new Error('تم اتخاذ قرار بشأن هذا الاقتراح مسبقاً');
      proposal.status = decision === 'approve' ? 'approved' : 'rejected';
      proposal.decidedAt = new Date().toISOString();
      return structuredClone(proposal);
    }

    exportState() { return [...this.games.values()].map(game => structuredClone(game)); }

    importState(profiles) {
      if (!Array.isArray(profiles)) throw new TypeError('بيانات الحفظ غير صالحة');
      const restored = new Map();
      for (const profile of profiles) {
        if (!profile || typeof profile.id !== 'string' || typeof profile.name !== 'string' ||
            !Array.isArray(profile.sessions) || !Array.isArray(profile.proposals) || restored.has(profile.id)) {
          throw new TypeError('ملف لعبة تالف أو مكرر');
        }
        restored.set(profile.id, structuredClone(profile));
      }
      this.games = restored;
      return this.listGames();
    }

    #requireGame(id) {
      const game = this.games.get(id);
      if (!game) throw new Error('اللعبة غير مسجلة');
      return game;
    }
  }
  return { GameMindEngine };
});
