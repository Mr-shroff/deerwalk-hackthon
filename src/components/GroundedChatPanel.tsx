import React, { useState } from 'react';
import { HelpCircle, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  sourceSchemeName?: string | null;
  outOfScope?: boolean;
}

export function GroundedChatPanel({ schemeId }: { schemeId?: string }) {
  const { lang, apiFetch } = useApp();
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const starterQuestions =
    lang === 'ne'
      ? [
          'यसको लागि के कागजात चाहिन्छ?',
          'फारम कहाँ र कसरी बुझाउने?',
          'कति पैसा र कहिले पाइन्छ?',
        ]
      : [
          'What documents do I need?',
          'Where do I submit the form?',
          'How much and how often is this paid?',
        ];

  const ask = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setError('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, schemeId, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error || t(lang, 'Could not get an answer right now.', 'अहिले उत्तर पाउन सकिएन।')
        );
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer,
          sourceSchemeName: data.sourceSchemeName,
          outOfScope: data.outOfScope,
        },
      ]);
    } catch {
      setError(
        t(
          lang,
          'Connection error. Please call the helpline listed on this page.',
          'नेटवर्क समस्या भयो। कृपया यस पृष्ठमा दिइएको हेल्पलाइनमा फोन गर्नुहोस्।'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(question);
  };

  return (
    <section
      aria-label={t(lang, 'Ask a Question', 'प्रश्न सोध्नुहोस्')}
      className="haq-card rounded-2xl p-5 sm:p-6"
    >
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-[#DCEBE3] flex items-center justify-center shrink-0">
          <HelpCircle className="w-5 h-5 text-[#21866A]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-[#123B32]">
            {t(lang, 'Ask a Question About These Schemes', 'यी योजनाबारे प्रश्न सोध्नुहोस्')}
          </h2>
          <p className="text-sm text-[#68766F]">
            {t(
              lang,
              'Answers come strictly from official scheme rules and documents.',
              'उत्तरहरू आधिकारिक सरकारी नियम र कागजात विवरणबाट मात्र दिइन्छ।'
            )}
          </p>
        </div>
      </div>

      {/* 6.5 Suggested starter questions */}
      <div className="flex flex-wrap gap-2 mb-4">
        {starterQuestions.map((sq) => (
          <button
            key={sq}
            type="button"
            onClick={() => ask(sq)}
            className="min-h-[42px] px-3.5 py-2 text-sm font-medium bg-[#F6F7F2] hover:bg-[#DCEBE3] border border-[#D9E2DC] text-[#123B32] rounded-xl transition-colors text-left"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* Conversation history */}
      {messages.length > 0 && (
        <div className="space-y-3 mb-4 max-h-72 overflow-y-auto pr-1">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-3.5 ${
                m.role === 'user'
                  ? 'bg-[#123B32] text-white ml-4 sm:ml-8'
                  : 'bg-[#F6F7F2] border border-[#D9E2DC] text-[#26332E] mr-2 sm:mr-6'
              }`}
            >
              <p className="text-sm leading-relaxed">{m.text}</p>
              {m.role === 'assistant' && m.sourceSchemeName && (
                <p className="mt-2 text-xs font-semibold text-[#68766F]">
                  {t(lang, 'Source:', 'स्रोत:')} {m.sourceSchemeName}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-[#9E3C2E] font-medium mb-3">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor="chat-question-input" className="sr-only">
          {t(lang, 'Ask a question', 'प्रश्न लेख्नुहोस्')}
        </label>
        <input
          id="chat-question-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t(
            lang,
            'Type a question (e.g., What documents do I need?)',
            'प्रश्न लेख्नुहोस् (जस्तै: के कागजात चाहिन्छ?)'
          )}
          className="flex-1 min-w-0 min-h-[48px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
        />
        <button
          type="submit"
          disabled={loading}
          className="min-h-[48px] px-5 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Send className="w-4 h-4 shrink-0" />
          <span>{loading ? t(lang, 'Checking...', 'खोज्दै...') : t(lang, 'Ask', 'सोध्नुहोस्')}</span>
        </button>
      </form>
    </section>
  );
}
