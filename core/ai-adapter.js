'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameMindAIAdapter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {

function extractJson(text) {
  if (typeof text !== 'string' || !text.trim()) throw new TypeError('استجابة النموذج فارغة');
  const cleaned = text.trim().replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\s*\`\`\`$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new TypeError('استجابة النموذج ليست JSON صالحاً');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function validateProposal(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('بنية الاقتراح غير صالحة');
  if (typeof value.title !== 'string' || !value.title.trim() || value.title.length > 120) throw new TypeError('عنوان الاقتراح غير صالح');
  if (typeof value.reason !== 'string' || !value.reason.trim() || value.reason.length > 600) throw new TypeError('سبب الاقتراح غير صالح');
  if (value.change === undefined || typeof value.change !== 'object' || value.change === null || Array.isArray(value.change)) {
    throw new TypeError('تفاصيل التغيير يجب أن تكون كائناً');
  }
  return { title: value.title.trim(), reason: value.reason.trim(), change: value.change };
}

function createAiAdapter({ generateText, engine }) {
  if (typeof generateText !== 'function') throw new TypeError('موفر النموذج مطلوب');
  if (!engine || typeof engine.proposeImprovement !== 'function') throw new TypeError('محرك Game Mind مطلوب');

  return {
    async createProposal({ gameId, gameName, context = {} }) {
      if (typeof gameId !== 'string' || !gameId.trim()) throw new TypeError('معرف اللعبة مطلوب');
      if (typeof gameName !== 'string' || !gameName.trim()) throw new TypeError('اسم اللعبة مطلوب');
      const prompt = [
        'أنت مساعد تحليل لعب. قدم اقتراحاً مشروعاً وآمناً لتحسين التخطيط أو إدارة الموارد.',
        'لا تنفذ أوامر ولا تطلب بيانات حسابات. أعد JSON فقط بالمفاتيح title و reason و change.',
        'يجب أن يكون change كائناً يصف اقتراحاً قابلاً للمراجعة، وليس أمراً تنفيذياً.',
        JSON.stringify({ gameName, context })
      ].join('\n\n');
      const raw = await generateText(prompt);
      const proposal = validateProposal(extractJson(raw));
      return engine.proposeImprovement(gameId, proposal);
    }
  };
}

return { createAiAdapter, extractJson, validateProposal };
});
