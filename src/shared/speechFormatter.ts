import type { Language } from './types';

const DEVANAGARI_DIGITS_MAP: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const NEPALI_ONES: string[] = [
  'शून्य',
  'एक',
  'दुई',
  'तीन',
  'चार',
  'पाँच',
  'छ',
  'सात',
  'आठ',
  'नौ',
  'दश',
  'एघार',
  'बाह्र',
  'तेह्र',
  'चौध',
  'पन्ध्र',
  'सोह्र',
  'सत्र',
  'अठार',
  'उन्नाइस',
  'बीस',
  'एक्काइस',
  'बाइस',
  'तेइस',
  'चौबीस',
  'पच्चीस',
  'छब्बीस',
  'सत्ताइस',
  'अट्ठाइस',
  'उनान्तीस',
  'तीस',
  'एकतीस',
  'बत्तीस',
  'तेत्तीस',
  'चौँतीस',
  'पैंतीस',
  'छत्तीस',
  'सैंतीस',
  'अठतीस',
  'उनान्चालीस',
  'चालीस',
  'एकचालीस',
  'बयालीस',
  'त्रिचालीस',
  'चवालीस',
  'पैंतालीस',
  'छयालीस',
  'सच्चालीस',
  'अठचालीस',
  'उनान्पचास',
  'पचास',
  'एकाउन्न',
  'बाउन्न',
  'त्रिपन्न',
  'चवन्न',
  'पचपन्न',
  'छपन्न',
  'सन्ताउन्न',
  'अन्ठाउन्न',
  'उनान्साठी',
  'साठी',
  'एकसट्ठी',
  'बयसट्ठी',
  'त्रिसट्ठी',
  'चौंसट्ठी',
  'पैंसट्ठी',
  'छयसट्ठी',
  'सतसट्ठी',
  'अठसट्ठी',
  'उनान्सत्तरी',
  'सत्तरी',
  'एकहत्तर',
  'बहत्तर',
  'त्रिहत्तर',
  'चौहत्तर',
  'पचहत्तर',
  'छयहत्तर',
  'सतहत्तर',
  'अठहत्तर',
  'उनासी',
  'असी',
  'एकासी',
  'बयासी',
  'त्रियासी',
  'चौरासी',
  'पचासी',
  'छयासी',
  'सतासी',
  'अठासी',
  'उनान्नब्बे',
  'नब्बे',
  'एकानब्बे',
  'बयानब्बे',
  'त्रियानब्बे',
  'चौरानब्बे',
  'पन्चानब्बे',
  'छयानब्बे',
  'सन्तानब्बे',
  'अन्ठानब्बे',
  'उनान्सय',
];

export function devanagariToAsciiDigits(input: string): string {
  return input.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS_MAP[ch] ?? ch);
}

/**
 * Converts a non-negative integer (up to 99,99,99,999) into natural spoken Nepali words.
 */
export function numberToNepaliWords(n: number): string {
  if (!Number.isFinite(n) || n < 0) return String(n);
  const num = Math.floor(n);
  if (num < 100) return NEPALI_ONES[num] ?? String(num);

  const parts: string[] = [];
  let rem = num;

  const crore = Math.floor(rem / 10_000_000);
  if (crore > 0) {
    parts.push(`${numberToNepaliWords(crore)} करोड`);
    rem %= 10_000_000;
  }

  const lakh = Math.floor(rem / 100_000);
  if (lakh > 0) {
    parts.push(`${numberToNepaliWords(lakh)} लाख`);
    rem %= 100_000;
  }

  const thousand = Math.floor(rem / 1000);
  if (thousand > 0) {
    parts.push(`${numberToNepaliWords(thousand)} हजार`);
    rem %= 1000;
  }

  const hundred = Math.floor(rem / 100);
  if (hundred > 0) {
    parts.push(`${NEPALI_ONES[hundred]} सय`);
    rem %= 100;
  }

  if (rem > 0) {
    parts.push(NEPALI_ONES[rem]);
  }

  return parts.join(' ').trim();
}

/**
 * Normalizes text for natural SpeechSynthesis pronunciation in Nepali or English.
 * Expands currency symbols, converts digits to spoken words in Nepali, strips UI symbols,
 * and ensures clean spacing for natural pausing.
 */
export function formatTextForSpeech(rawText: string, lang: Language): string {
  if (!rawText) return '';
  let text = rawText.trim();

  // Strip decorative UI characters and markdown formatting so TTS never reads "bullet" or "middle dot"
  text = text
    .replace(/[*#_~`<>]/g, ' ')
    .replace(/[·•|—–]/g, ', ')
    .replace(/\s*\/\s*yr\b/gi, lang === 'ne' ? ' प्रति वर्ष' : ' per year')
    .replace(/\s*\/\s*year\b/gi, lang === 'ne' ? ' प्रति वर्ष' : ' per year')
    .replace(/\s*\/\s*वर्ष/g, ' प्रति वर्ष')
    .replace(/\s*\/\s*महिना/g, ' प्रति महिना');

  if (lang === 'ne') {
    // Expand currency abbreviations cleanly before converting numbers
    text = text
      .replace(/रु\.\s*([०-९0-9,]+)/g, '$1 रुपैयाँ')
      .replace(/\bNPR\s*([०-९0-9,]+)/gi, '$1 रुपैयाँ')
      .replace(/\bRs\.?\s*([०-९0-9,]+)/gi, '$1 रुपैयाँ')
      .replace(/\byrs?\b/gi, 'वर्ष')
      .replace(/%/g, ' प्रतिशत');

    // Convert Devanagari and ASCII numbers (including comma-grouped numbers like ४५,६००) into Nepali words
    text = text.replace(/[०-९0-9][०-९0-9,]*/g, (token) => {
      const ascii = devanagariToAsciiDigits(token).replace(/,/g, '');
      if (!/^\d+$/.test(ascii)) return token;
      const val = Number(ascii);
      if (val > 999_999_999) return ascii;
      // Preserve telephone / helpline numbers as individual digits if > 9999 without commas or short helplines like 1140 / 16600...
      if (!token.includes(',') && ascii.length >= 4 && /^(114\d|1098|1138|1660|9[678]\d{8}|0\d)/.test(ascii)) {
        return ascii
          .split('')
          .map((d) => NEPALI_ONES[Number(d)] ?? d)
          .join(' ');
      }
      return numberToNepaliWords(val);
    });

    // Ensure clean Nepali danda (।) spacing
    text = text.replace(/।+/g, '। ').replace(/\s+/g, ' ').trim();
    return text;
  }

  // English normalization
  text = text
    .replace(/\bNPR\s+([\d,]+)/gi, '$1 Nepalese rupees')
    .replace(/रु\.\s*([०-९0-9,]+)/g, (_m, n) => `${devanagariToAsciiDigits(n)} Nepalese rupees`)
    .replace(/\byrs?\b/gi, 'years')
    .replace(/%/g, ' percent')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

/**
 * Splits normalized speech text into natural sentence chunks (under ~180 chars each)
 * to prevent Web Speech API utterance truncation on Android & Chromium.
 */
export function splitSpeechChunks(normalizedText: string): string[] {
  if (!normalizedText) return [];
  const rawSentences = normalizedText
    .split(/(?<=[।.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= 180) {
      chunks.push(sentence);
    } else {
      const subParts = sentence.split(/,\s+/).map((p) => p.trim()).filter(Boolean);
      let buf = '';
      for (const part of subParts) {
        if ((buf + ', ' + part).length > 170 && buf) {
          chunks.push(buf);
          buf = part;
        } else {
          buf = buf ? `${buf}, ${part}` : part;
        }
      }
      if (buf) chunks.push(buf);
    }
  }
  return chunks;
}
