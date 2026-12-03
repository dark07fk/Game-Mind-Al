'use strict';

/**
 * Game Mind AI core.
 * Pure in-memory domain logic: no network, filesystem, or automatic model training.
 */

const VALID_PROPOSAL_STATES = new Set(['pending', 'approved', 'rejected']);

class GameMindEngine {
  constructor() {
    this.games = new Map();
  }

  addGame({ id, name }) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('معرف اللعبة مطلوب');
    if (typeof name !== 'string' || !name.trim()) throw new TypeError('اسم اللعبة مطلوب');
    if (this.games.has(id)) throw new Error('اللعبة موجودة بالفعل');
    const profile = { id, name: name.trim(), sessions: [], proposals: [] };
    this.games.set(id, profile);
    return this.getGame(id);
  }

  getGame(gameId) {
    const game = this.games.get(gameId);
    return game ? structuredClone(game) : null;
  }

  listGames() {
    return [...this.games.values()].map(game => ({
      id: game.id,
      name: game.name,
      sessionCount: game.sessions.length,
      pendingProposalCount: game.proposals.filter(p => p.status === 'pending').length
    }));
  }

  recordSession(gameId, { date, metrics = {}, note = '' } = {}) {
    const game = this.#requireGame(gameId);
    if (!date || Number.isNaN(Date.parse(date))) throw new TypeError('تاريخ الجلسة غير صالح');
    if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
      throw new TypeError('المقاييس يجب أن تكون كائناً');
    }
    for (const [key, value] of Object.entries(metrics)) {
      if (!key.trim() || typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError('كل مقياس يجب أن يكون رقماً صالحاً وله اسم');
      }
    }
    const session = {
      id: `session-${game.sessions.length + 1}`,
      date: new Date(date).toISOString(),
      metrics: { ...metrics },
      note: String(note)
    };
    game.sessions.push(session);
    return structuredClone(session);
  }

  evaluate(gameId, metric) {
    const game = this.#requireGame(gameId);
    if (typeof metric !== 'string' || !metric.trim()) throw new TypeError('اسم المقياس مطلوب');
    const values = game.sessions
      .map(session => session.metrics[metric])
      .filter(value => typeof value === 'number' && Number.isFinite(value));
    if (values.length === 0) {
      return { gameId, metric, sampleCount: 0, latest: null, average: null, trend: 'insufficient-data' };
    }
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    let trend = 'stable';
    if (values.length >= 2) {
      const delta = values[values.length - 1] - values[values.length - 2];
      trend = delta > 0 ? 'increasing' : delta < 0 ? 'decreasing' : 'stable';
    }
    return { gameId, metric, sampleCount: values.length, latest: values[values.length - 1], average, trend };
  }

  proposeImprovement(gameId, { title, reason, change }) {
    const game = this.#requireGame(gameId);
    if (![title, reason].every(value => typeof value === 'string' && value.trim())) {
      throw new TypeError('عنوان الاقتراح وسببه مطلوبان');
    }
    if (change === undefined) throw new TypeError('تفاصيل التغيير المقترح مطلوبة');
    const proposal = {
      id: `proposal-${game.proposals.length + 1}`,
      title: title.trim(),
      reason: reason.trim(),
      change: structuredClone(change),
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    game.proposals.push(proposal);
    return structuredClone(proposal);
  }

  decideProposal(gameId, proposalId, decision) {
    const game = this.#requireGame(gameId);
    if (!['approve', 'reject'].includes(decision)) throw new TypeError('القرار يجب أن يكون approve أو reject');
    const proposal = game.proposals.find(item => item.id === proposalId);
    if (!proposal) throw new Error('الاقتراح غير موجود');
    if (proposal.status !== 'pending') throw new Error('تم اتخاذ قرار بشأن هذا الاقتراح مسبقاً');
    proposal.status = decision === 'approve' ? 'approved' : 'rejected';
    proposal.decidedAt = new Date().toISOString();
    return structuredClone(proposal);
  }

  #requireGame(gameId) {
    const game = this.games.get(gameId);
    if (!game) throw new Error('اللعبة غير مسجلة');
    return game;
  }
}

module.exports = { GameMindEngine };
