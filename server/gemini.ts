import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  CitizenProfileInput,
  DocumentOcrSummary,
  DocumentType,
  Language,
  SchemeMatchResult,
  WelfareScheme,
} from '../src/shared/types.js';

export function isMockModeEnabled(): boolean {
  if (process.env.MOCK_MODE === 'true') return true;
  const key = process.env.GEMINI_API_KEY?.trim();
  return !key || key === 'MY_GEMINI_API_KEY';
}

function getAiClient(): GoogleGenAI | null {
  if (isMockModeEnabled()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildMockExplanation(
  profile: CitizenProfileInput | null,
  match: SchemeMatchResult | null,
  scheme: WelfareScheme,
  lang: Language
): string {
  if (lang === 'ne') {
    if (profile && match?.qualifies) {
      const reason = match.reasons.ne[0] || '';
      return `${scheme.description.ne} ${reason} यसबाट तपाईंलाई वार्षिक रु. ${match.annualValue.toLocaleString('en-US')} बराबरको सहयोग मिल्नेछ।`;
    }
    return `${scheme.description.ne} योग्य नागरिकले आवश्यक कागजातसहित वडा कार्यालयमा निवेदन दिन सक्नुहुन्छ।`;
  }

  if (profile && match?.qualifies) {
    const rawReason = (match.reasons.en[0] || '').replace(/\.$/, '');
    const reasonClause = rawReason
      ? `${rawReason.charAt(0).toLowerCase() + rawReason.slice(1)}, `
      : '';
    return `${scheme.description.en} Because ${reasonClause}you can claim NPR ${match.annualValue.toLocaleString('en-US')} per year.`;
  }
  return `${scheme.description.en} Eligible Nepali citizens can apply at their local Ward or Municipality office with the required documents.`;
}

export async function generateGroundedExplanation(params: {
  profile: CitizenProfileInput | null;
  match: SchemeMatchResult | null;
  scheme: WelfareScheme;
  lang: Language;
}): Promise<{ explanation: string; mode: 'gemini' | 'mock' }> {
  const { profile, match, scheme, lang } = params;
  const ai = getAiClient();

  if (!ai) {
    return {
      explanation: buildMockExplanation(profile, match, scheme, lang),
      mode: 'mock',
    };
  }

  try {
    const targetLanguage = lang === 'ne' ? 'simple everyday Nepali (Devanagari)' : 'simple plain English';
    const prompt = [
      `Write exactly 2 short, clear sentences in ${targetLanguage} explaining:`,
      `1) What this Nepal welfare scheme provides.`,
      `2) Why the user qualifies (or general eligibility if no profile is provided).`,
      `STRICT GROUNDING RULES: Only state numbers and facts from the JSON below. Never invent new amounts or criteria.`,
      `Scheme JSON: ${JSON.stringify({
        name: scheme.name[lang],
        description: scheme.description[lang],
        government_level: scheme.government_level,
        official_source: scheme.official_source,
        is_verified: scheme.is_verified,
        benefit_amount: scheme.benefit_amount,
        benefit_period: scheme.benefit_period,
        criteria: scheme.criteria,
      })}`,
      profile && match
        ? `User Profile & Deterministic Match: ${JSON.stringify({
            name: profile.name,
            age: profile.age,
            district: profile.district,
            qualifies: match.qualifies,
            annualValue: match.annualValue,
            reasons: match.reasons[lang],
          })}`
        : 'No user profile loaded.',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are Haq, a plain-language Nepali civic assistant. Never invent eligibility rules or monetary amounts. Keep sentences respectful and accessible for older adults.',
      },
    });

    const text = response.text?.trim();
    if (text) {
      return { explanation: text, mode: 'gemini' };
    }
  } catch (err) {
    console.warn('Gemini explain fallback to mock mode:', err);
  }

  return {
    explanation: buildMockExplanation(profile, match, scheme, lang),
    mode: 'mock',
  };
}

function buildMockChatReply(
  question: string,
  schemes: WelfareScheme[],
  activeScheme: WelfareScheme | null,
  lang: Language
): { answer: string; sourceSchemeName: string | null; outOfScope: boolean; helpline: string } {
  const q = question.toLowerCase();
  const target =
    activeScheme ||
    schemes.find(
      (s) =>
        q.includes(s.id.replace(/-/g, ' ')) ||
        q.includes(s.name.en.toLowerCase()) ||
        q.includes(s.category) ||
        (q.includes('widow') && s.id === 'widow-pension') ||
        (q.includes('विधवा') && s.id === 'widow-pension') ||
        ((q.includes('senior') || q.includes('elder') || q.includes('ज्येष्ठ') || q.includes('वृद्ध')) &&
          s.id === 'senior-citizen-allowance') ||
        ((q.includes('health') || q.includes('insurance') || q.includes('बीमा')) &&
          s.id === 'health-insurance-subsidy') ||
        ((q.includes('farmer') || q.includes('seed') || q.includes('किसान')) &&
          s.id === 'farmer-seed-grant') ||
        ((q.includes('student') || q.includes('scholarship') || q.includes('विद्यार्थी')) &&
          s.id === 'student-scholarship') ||
        ((q.includes('disability') || q.includes('अपाङ्ग')) && s.id === 'disability-allowance') ||
        ((q.includes('house') || q.includes('housing') || q.includes('घर')) &&
          s.id === 'safe-housing-grant')
    ) ||
    schemes[0];

  const helpline = target?.helpline || '1140';

  // Detect clearly out-of-scope topics (weather, stocks, foreign visa, tax, cricket, cooking, etc.)
  const outOfScopeKeywords = [
    'weather',
    'cricket',
    'bitcoin',
    'stock',
    'visa',
    'passport',
    'recipe',
    'election',
    'अमेरिका',
    'मौसम',
    'क्रिकेट',
    'भिसा',
    'पासपोर्ट',
  ];
  const isClearlyOutOfScope = outOfScopeKeywords.some((kw) => q.includes(kw));

  const welfareTopicMatch =
    q.includes('doc') ||
    q.includes('paper') ||
    q.includes('bring') ||
    q.includes('कागज') ||
    q.includes('के चाहिन्छ') ||
    q.includes('where') ||
    q.includes('apply') ||
    q.includes('submit') ||
    q.includes('office') ||
    q.includes('कहाँ') ||
    q.includes('निवेदन') ||
    q.includes('how much') ||
    q.includes('money') ||
    q.includes('amount') ||
    q.includes('paid') ||
    q.includes('often') ||
    q.includes('कति') ||
    q.includes('पैसा') ||
    q.includes('भत्ता') ||
    q.includes('denied') ||
    q.includes('appeal') ||
    q.includes('helpline') ||
    q.includes('phone') ||
    q.includes('अस्वीकार') ||
    q.includes('फोन') ||
    q.includes('eligib') ||
    q.includes('qualif') ||
    q.includes('योग्य') ||
    q.includes('age') ||
    q.includes('उमेर') ||
    q.includes('scheme') ||
    q.includes('grant') ||
    q.includes('allowance') ||
    q.includes('pension') ||
    q.includes('subsidy') ||
    q.includes('scholarship') ||
    q.includes('widow') ||
    q.includes('senior') ||
    q.includes('health') ||
    q.includes('disability') ||
    q.includes('farmer') ||
    q.includes('student') ||
    q.includes('housing') ||
    q.includes('योजना') ||
    q.includes('अनुदान') ||
    q.includes('छात्रवृत्ति') ||
    q.includes('बीमा') ||
    q.includes('अपाङ्ग');

  if (isClearlyOutOfScope || !welfareTopicMatch) {
    return {
      answer:
        lang === 'ne'
          ? `मसँग त्यो जानकारी छैन — कृपया आधिकारिक हेल्पलाइन ${helpline} मा फोन गर्नुहोस्।`
          : `I don't have that info — call ${helpline}.`,
      sourceSchemeName: null,
      outOfScope: true,
      helpline,
    };
  }

  if (q.includes('doc') || q.includes('paper') || q.includes('bring') || q.includes('कागज') || q.includes('के चाहिन्छ')) {
    const docs = target.documents[lang].join(', ');
    return {
      answer:
        lang === 'ne'
          ? `${target.name.ne} का लागि आवश्यक कागजातहरू: ${docs}।`
          : `For ${target.name.en}, you need: ${docs}.`,
      sourceSchemeName: target.name[lang],
      outOfScope: false,
      helpline,
    };
  }

  if (q.includes('where') || q.includes('apply') || q.includes('submit') || q.includes('office') || q.includes('कहाँ') || q.includes('निवेदन')) {
    const steps = target.application_steps[lang].slice(0, 2).join(' ');
    return {
      answer:
        lang === 'ne'
          ? `${target.name.ne} को आवेदन प्रक्रिया: ${steps}`
          : `How to apply for ${target.name.en}: ${steps}`,
      sourceSchemeName: target.name[lang],
      outOfScope: false,
      helpline,
    };
  }

  if (q.includes('denied') || q.includes('appeal') || q.includes('अस्वीकार')) {
    const grievance = target.grievance_steps[lang].join(' ');
    return {
      answer: grievance,
      sourceSchemeName: target.name[lang],
      outOfScope: false,
      helpline,
    };
  }

  // Amount / frequency / eligibility summary
  return {
    answer:
      lang === 'ne'
        ? `${target.name.ne}: रु. ${target.benefit_amount.toLocaleString('en-US')} (${target.duration.ne})। हेल्पलाइन: ${target.helpline}।`
        : `${target.name.en} provides NPR ${target.benefit_amount.toLocaleString('en-US')} (${target.benefit_period}) — ${target.duration.en}. Helpline: ${target.helpline}.`,
    sourceSchemeName: target.name[lang],
    outOfScope: false,
    helpline,
  };
}

export async function answerGroundedQuestion(params: {
  question: string;
  schemes: WelfareScheme[];
  activeScheme: WelfareScheme | null;
  lang: Language;
}): Promise<{
  answer: string;
  sourceSchemeName: string | null;
  outOfScope: boolean;
  helpline: string;
  mode: 'gemini' | 'mock';
}> {
  const { question, schemes, activeScheme, lang } = params;
  const fallbackHelpline = activeScheme?.helpline || '1140';
  const ai = getAiClient();

  if (!ai) {
    return {
      ...buildMockChatReply(question, schemes, activeScheme, lang),
      mode: 'mock',
    };
  }

  try {
    const contextSchemes = activeScheme ? [activeScheme] : schemes;
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `User Question: "${question}"`,
        `Reply language: ${lang === 'ne' ? 'Nepali (Devanagari)' : 'English'}.`,
        `Official Scheme Data JSON:\n${JSON.stringify(contextSchemes)}`,
      ].join('\n\n'),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'You are Haq Q&A assistant. Answer ONLY using facts explicitly present in the provided Official Scheme Data JSON.',
          'NEVER hallucinate, guess, or invent benefit amounts, rules, dates, or external schemes.',
          `If the question cannot be answered from the provided JSON, respond strictly with: "${
            lang === 'ne'
              ? `मसँग त्यो जानकारी छैन — कृपया हेल्पलाइन ${fallbackHelpline} मा फोन गर्नुहोस्।`
              : `I don't have that info — call ${fallbackHelpline}.`
          }"`,
          'Return valid JSON with keys: "answer" (string), "sourceSchemeId" (string or null), "outOfScope" (boolean).',
        ].join(' '),
        responseMimeType: 'application/json',
      },
    });

    const raw = (response.text ?? '').trim();
    const parsed = JSON.parse(raw) as {
      answer?: string;
      sourceSchemeId?: string | null;
      outOfScope?: boolean;
    };

    if (parsed.answer) {
      const matchedScheme = schemes.find((s) => s.id === parsed.sourceSchemeId) || activeScheme;
      return {
        answer: parsed.answer,
        sourceSchemeName: parsed.outOfScope ? null : matchedScheme?.name[lang] ?? null,
        outOfScope: Boolean(parsed.outOfScope),
        helpline: matchedScheme?.helpline || fallbackHelpline,
        mode: 'gemini',
      };
    }
  } catch (err) {
    console.warn('Gemini chat fallback to mock mode:', err);
  }

  return {
    ...buildMockChatReply(question, schemes, activeScheme, lang),
    mode: 'mock',
  };
}

export async function extractDocumentOcrSummary(params: {
  buffer: Buffer;
  mimeType: string;
  docType: DocumentType;
}): Promise<DocumentOcrSummary> {
  const checkedAt = new Date().toISOString();
  const ai = getAiClient();

  if (!ai) {
    return {
      extractedName: null,
      extractedDob: null,
      documentReadable: true,
      note: 'Automated OCR unavailable in offline/mock mode; manual officer inspection recommended.',
      mode: 'mock',
      checkedAt,
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          inlineData: {
            data: params.buffer.toString('base64'),
            mimeType: params.mimeType,
          },
        },
        `Inspect this uploaded Nepal civic supporting document (${params.docType}) purely as an advisory OCR helper. Extract any visible full name and date of birth if readable, and indicate whether the image/PDF text appears legible. Never claim official authenticity verification.`,
      ],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        systemInstruction:
          'Return strictly JSON with keys: "extractedName" (string|null), "extractedDob" (string|null), "documentReadable" (boolean), "note" (short neutral 1-sentence string). Never fabricate details that are not legible.',
      },
    });

    const raw = (response.text ?? '').trim();
    const parsed = JSON.parse(raw) as {
      extractedName?: string | null;
      extractedDob?: string | null;
      documentReadable?: boolean;
      note?: string;
    };

    const readable = typeof parsed.documentReadable === 'boolean' ? parsed.documentReadable : true;
    return {
      extractedName: parsed.extractedName ? String(parsed.extractedName).slice(0, 120) : null,
      extractedDob: parsed.extractedDob ? String(parsed.extractedDob).slice(0, 40) : null,
      documentReadable: readable,
      note:
        parsed.note?.trim() ||
        (readable
          ? 'Advisory OCR summary extracted for officer review.'
          : 'Document appears blurry or partially unreadable; manual officer inspection recommended.'),
      mode: 'gemini',
      checkedAt,
    };
  } catch (err) {
    console.warn('Gemini OCR fallback to safe manual inspection note:', err);
    return {
      extractedName: null,
      extractedDob: null,
      documentReadable: true,
      note: 'Automated OCR check could not complete; manual officer inspection recommended.',
      mode: 'mock',
      checkedAt,
    };
  }
}
