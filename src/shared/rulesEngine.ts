import { DOCUMENT_TYPE_LABELS, getProvinceForDistrict } from './i18n';
import type {
  BenefitPeriod,
  CitizenProfileInput,
  DisabilityStatus,
  DocumentType,
  EligibilitySummary,
  Gender,
  Language,
  MaritalStatus,
  Occupation,
  RecommendationTier,
  RequiredDocumentSpec,
  SchemeMatchResult,
  WelfareScheme,
} from './types';

const GENDER_LABEL: Record<Gender, { en: string; ne: string }> = {
  female: { en: 'female', ne: 'महिला' },
  male: { en: 'male', ne: 'पुरुष' },
  other: { en: 'other', ne: 'अन्य' },
};

const MARITAL_LABEL: Record<MaritalStatus, { en: string; ne: string }> = {
  single: { en: 'single', ne: 'अविवाहित' },
  married: { en: 'married', ne: 'विवाहित' },
  widowed: { en: 'widowed', ne: 'विधवा / विदुर' },
  separated: { en: 'legally separated', ne: 'कानूनी रूपमा अलग बसेको' },
  divorced: { en: 'divorced', ne: 'सम्बन्धविच्छेद' },
};

const OCCUPATION_LABEL: Record<Occupation, { en: string; ne: string }> = {
  farmer: { en: 'farmer', ne: 'किसान' },
  agricultural_worker: { en: 'agricultural worker', ne: 'कृषि मजदुर' },
  laborer: { en: 'daily-wage labourer', ne: 'दैनिक ज्यालादारी मजदुर' },
  construction_worker: { en: 'construction worker', ne: 'निर्माण मजदुर' },
  factory_worker: { en: 'factory worker', ne: 'कारखाना श्रमिक' },
  shopkeeper: { en: 'shopkeeper', ne: 'पसले' },
  small_business_owner: { en: 'small business owner', ne: 'साना व्यवसाय सञ्चालक' },
  self_employed: { en: 'self-employed', ne: 'स्वरोजगार' },
  government_employee: { en: 'government employee', ne: 'सरकारी कर्मचारी' },
  private_employee: { en: 'private-sector employee', ne: 'निजी क्षेत्रको कर्मचारी' },
  teacher: { en: 'teacher', ne: 'शिक्षक' },
  student: { en: 'student', ne: 'विद्यार्थी' },
  homemaker: { en: 'homemaker', ne: 'गृहिणी / घरधन्दा' },
  unemployed: { en: 'unemployed', ne: 'बेरोजगार' },
  retired: { en: 'retired', ne: 'सेवानिवृत्त' },
  domestic_worker: { en: 'domestic worker', ne: 'घरेलु कामदार' },
  transport_worker: { en: 'transport worker', ne: 'यातायात मजदुर' },
  driver: { en: 'driver', ne: 'चालक' },
  migrant_worker: { en: 'migrant worker', ne: 'वैदेशिक श्रमिक' },
  artisan: { en: 'artisan or traditional worker', ne: 'सीपमूलक कालिगढ' },
  other: { en: 'other occupation', ne: 'अन्य पेसा' },
  // Legacy aliases
  none: { en: 'not currently employed', ne: 'हाल रोजगारीमा नभएको' },
  salaried: { en: 'salaried employee', ne: 'तलब खाने जागिरे' },
};

const DISABILITY_LABEL: Record<DisabilityStatus, { en: string; ne: string }> = {
  none: { en: 'no disability reported', ne: 'अपाङ्गता नभएको' },
  partial: { en: 'partial disability', ne: 'आंशिक अपाङ्गता' },
  full: { en: 'severe / full disability', ne: 'पूर्ण वा गम्भीर अपाङ्गता' },
};

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export const MIN_POSITIVE_INCOME = 100;
export const MAX_MONTHLY_INCOME = 1_000_000;

export function toNepaliDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => NEPALI_DIGITS[Number(d)] ?? d);
}

export function formatNpr(amount: number, lang: Language = 'en'): string {
  const formatted = Math.round(amount).toLocaleString('en-US');
  return lang === 'ne' ? `रु. ${toNepaliDigits(formatted)}` : `NPR ${formatted}`;
}

export function annualizeBenefit(amount: number, period: BenefitPeriod): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  switch (period) {
    case 'monthly':
      return amount * 12;
    case 'quarterly':
      return amount * 4;
    case 'annual':
    case 'one_time':
      return amount;
    default:
      return amount;
  }
}

/**
 * Calculates completed integer age in years from an ISO YYYY-MM-DD date string.
 * Returns null if invalid or in the future.
 */
export function calculateAgeFromDob(dobIso: string, nowDate: Date = new Date()): number | null {
  if (!dobIso || !/^\d{4}-\d{2}-\d{2}$/.test(dobIso.trim())) return null;
  const [y, m, d] = dobIso.split('-').map(Number);
  const birth = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(birth.getTime())) return null;
  if (
    birth.getUTCFullYear() !== y ||
    birth.getUTCMonth() !== m - 1 ||
    birth.getUTCDate() !== d
  ) {
    return null;
  }

  const nowY = nowDate.getUTCFullYear();
  const nowM = nowDate.getUTCMonth();
  const nowD = nowDate.getUTCDate();
  let age = nowY - y;
  if (nowM < m - 1 || (nowM === m - 1 && nowD < d)) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

export function validateMonthlyIncomeValue(
  rawIncome: number | undefined | null,
  noIncome: boolean | undefined,
  lang: Language = 'en'
): string | null {
  if (noIncome) return null;
  if (rawIncome === undefined || rawIncome === null || Number.isNaN(Number(rawIncome))) {
    return lang === 'ne'
      ? 'कृपया मासिक आम्दानी (रु. १०० देखि रु. १०,००,०००) लेख्नुहोस् वा "आम्दानी छैन" छान्नुहोस्।'
      : 'Please enter a whole monthly income between NPR 100 and NPR 1,000,000, or choose "No income".';
  }
  const num = Number(rawIncome);
  if (!Number.isInteger(num)) {
    return lang === 'ne'
      ? 'कृपया पूरा अंक (दशमलव बिना) मात्र लेख्नुहोस्।'
      : 'Please enter a whole number without decimals.';
  }
  if (num === 0) {
    // Allow 0 only when explicitly passed in legacy/API calls, OR instruct user on UI to pick No income
    return null;
  }
  if (num < MIN_POSITIVE_INCOME || num > MAX_MONTHLY_INCOME) {
    return lang === 'ne'
      ? 'मासिक आम्दानी रु. १०० देखि रु. १०,००,००० भित्र हुनुपर्छ (वा "आम्दानी छैन" छान्नुहोस्)।'
      : 'Monthly income must be between NPR 100 and NPR 1,000,000 (or select "No income").';
  }
  return null;
}

export function validateProfileInput(
  input: Partial<CitizenProfileInput>,
  lang: Language = 'en',
  options?: { strictIncomeBounds?: boolean; requireConsent?: boolean }
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.name || input.name.trim().length < 2) {
    errors.name =
      lang === 'ne'
        ? 'कृपया कम्तीमा २ अक्षरको पूरा कानूनी नाम लेख्नुहोस्।'
        : 'Please enter your full legal name (at least 2 characters).';
  }

  if (input.date_of_birth && input.date_of_birth.trim() !== '') {
    const dobAge = calculateAgeFromDob(input.date_of_birth);
    if (dobAge === null) {
      errors.date_of_birth =
        lang === 'ne'
          ? 'कृपया सही जन्म मिति छान्नुहोस्।'
          : 'Please enter a valid date of birth (age 0–120).';
    }
  }

  const ageNum = Number(input.age);
  if (
    input.age === undefined ||
    input.age === null ||
    Number.isNaN(ageNum) ||
    !Number.isInteger(ageNum) ||
    ageNum < 0 ||
    ageNum > 120
  ) {
    errors.age =
      lang === 'ne'
        ? 'कृपया ० देखि १२० वर्ष भित्रको सही पूर्ण उमेर लेख्नुहोस्।'
        : 'Please enter a valid whole-number age between 0 and 120.';
  }

  if (!input.gender) {
    errors.gender =
      lang === 'ne' ? 'कृपया लिङ्ग छान्नुहोस्।' : 'Please select a gender.';
  }

  if (!input.marital_status) {
    errors.marital_status =
      lang === 'ne' ? 'कृपया वैवाहिक स्थिति छान्नुहोस्।' : 'Please select marital status.';
  }

  if (!input.occupation) {
    errors.occupation =
      lang === 'ne' ? 'कृपया पेसा वा काम छान्नुहोस्।' : 'Please select an occupation.';
  } else if (
    input.occupation === 'other' &&
    (!input.occupation_other || input.occupation_other.trim().length < 2)
  ) {
    errors.occupation_other =
      lang === 'ne'
        ? 'कृपया आफ्नो पेसा खुलाएर लेख्नुहोस्।'
        : 'Please specify your occupation.';
  }

  if (input.no_income) {
    // Valid 0 income
  } else if (options?.strictIncomeBounds) {
    if (
      input.monthly_income === undefined ||
      input.monthly_income === null ||
      Number.isNaN(Number(input.monthly_income)) ||
      !Number.isInteger(Number(input.monthly_income)) ||
      Number(input.monthly_income) < MIN_POSITIVE_INCOME ||
      Number(input.monthly_income) > MAX_MONTHLY_INCOME
    ) {
      errors.monthly_income =
        lang === 'ne'
          ? 'मासिक आम्दानी रु. १०० देखि रु. १०,००,००० भित्रको पूर्ण अंक हुनुपर्छ, वा "आम्दानी छैन" छान्नुहोस्।'
          : 'Please enter a whole-number monthly income between NPR 100 and NPR 1,000,000, or check "No income".';
    }
  } else if (
    input.monthly_income === undefined ||
    input.monthly_income === null ||
    Number.isNaN(Number(input.monthly_income)) ||
    Number(input.monthly_income) < 0 ||
    Number(input.monthly_income) > MAX_MONTHLY_INCOME
  ) {
    errors.monthly_income =
      lang === 'ne'
        ? 'मासिक आम्दानी रु. ० देखि रु. १०,००,००० भित्र हुनुपर्छ।'
        : 'Monthly income must be between NPR 0 and NPR 1,000,000.';
  }

  if (!input.disability) {
    errors.disability =
      lang === 'ne' ? 'कृपया अपाङ्गता स्थिति छान्नुहोस्।' : 'Please select disability status.';
  }

  if (!input.district || input.district.trim().length === 0) {
    errors.district =
      lang === 'ne' ? 'कृपया आफ्नो जिल्ला छान्नुहोस्।' : 'Please select your district.';
  }

  if (input.mobile_number && input.mobile_number.trim() !== '') {
    const cleanPhone = input.mobile_number.replace(/[\s-]/g, '');
    if (!/^(?:\+?977)?9[678]\d{8}$/.test(cleanPhone) && !/^\d{7,15}$/.test(cleanPhone)) {
      errors.mobile_number =
        lang === 'ne'
          ? 'कृपया सही मोबाइल नम्बर लेख्नुहोस् (जस्तै: 98XXXXXXXX)।'
          : 'Please enter a valid mobile number (e.g. 98XXXXXXXX).';
    }
  }

  if (input.email && input.email.trim() !== '') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
      errors.email =
        lang === 'ne'
          ? 'कृपया सही इमेल ठेगाना लेख्नुहोस्।'
          : 'Please enter a valid email address.';
    }
  }

  if (input.family_size !== undefined && input.family_size !== null) {
    const fam = Number(input.family_size);
    if (!Number.isInteger(fam) || fam < 1 || fam > 40) {
      errors.family_size =
        lang === 'ne'
          ? 'परिवार संख्या १ देखि ४० भित्र हुनुपर्छ।'
          : 'Family size must be between 1 and 40.';
    }
  }

  if (options?.requireConsent && !input.consent_given) {
    errors.consent_given =
      lang === 'ne'
        ? 'तपाईंको विवरण सुरक्षित गर्नुअघि गोपनीयता सहमतिमा टिक लगाउनुहोस्।'
        : 'Please confirm your privacy consent before saving your personal details.';
  }

  return errors;
}

const TIER_LABELS: Record<RecommendationTier, { en: string; ne: string }> = {
  eligible: {
    en: 'Good match for your profile.',
    ne: 'तपाईंको विवरणसँग राम्रोसँग मेल खान्छ।',
  },
  potential: {
    en: 'Potentially eligible — additional verification required.',
    ne: 'सम्भावित योग्य — थप प्रमाणीकरण आवश्यक छ।',
  },
  ineligible: {
    en: 'Currently does not appear to meet the eligibility requirements.',
    ne: 'हालको विवरणअनुसार मापदण्ड पूरा नभएको देखिन्छ।',
  },
};

/**
 * Deterministic rules engine (zero LLM calls).
 * Evaluates federal, provincial, and local schemes into Green (eligible), Yellow (potential), or Red (ineligible).
 */
export function evaluateScheme(
  profile: CitizenProfileInput,
  scheme: WelfareScheme
): SchemeMatchResult {
  const criteria = scheme.criteria;
  const reasonsEn: string[] = [];
  const reasonsNe: string[] = [];
  const missingEn: string[] = [];
  const missingNe: string[] = [];
  const potentialEn: string[] = [];
  const potentialNe: string[] = [];

  const effectiveIncome = profile.no_income ? 0 : Number(profile.monthly_income || 0);
  const resolvedProvince = (profile.province || getProvinceForDistrict(profile.district)).trim();

  if (criteria.min_age !== undefined) {
    if (profile.age >= criteria.min_age) {
      reasonsEn.push(`You are ${profile.age}, minimum age is ${criteria.min_age}.`);
      reasonsNe.push(`तपाईंको उमेर ${profile.age} वर्ष छ (न्यूनतम ${criteria.min_age} वर्ष चाहिने)।`);
    } else {
      missingEn.push(`Age ${profile.age} is below minimum ${criteria.min_age}.`);
      missingNe.push(`तपाईंको उमेर ${profile.age} वर्ष छ, कम्तीमा ${criteria.min_age} वर्ष हुनुपर्छ।`);
    }
  }

  if (criteria.max_age !== undefined) {
    if (profile.age <= criteria.max_age) {
      reasonsEn.push(`You are ${profile.age}, within the maximum age of ${criteria.max_age}.`);
      reasonsNe.push(`तपाईंको उमेर ${profile.age} वर्ष छ (अधिकतम ${criteria.max_age} वर्षभित्र)।`);
    } else {
      missingEn.push(`Age ${profile.age} exceeds maximum limit of ${criteria.max_age}.`);
      missingNe.push(`तपाईंको उमेर ${profile.age} वर्ष छ, अधिकतम सीमा ${criteria.max_age} वर्ष हो।`);
    }
  }

  if (criteria.marital_status && criteria.marital_status.length > 0) {
    const matchesMarital =
      criteria.marital_status.includes(profile.marital_status) ||
      (criteria.marital_status.includes('widowed') && Boolean(profile.is_widow_or_widower));
    if (matchesMarital) {
      reasonsEn.push(
        `Your status (${MARITAL_LABEL[profile.marital_status].en}) meets the scheme rule.`
      );
      reasonsNe.push(
        `तपाईंको स्थिति (${MARITAL_LABEL[profile.marital_status].ne}) मापदण्डसँग मेल खान्छ।`
      );
    } else {
      const allowedEn = criteria.marital_status.map((m) => MARITAL_LABEL[m].en).join(', ');
      const allowedNe = criteria.marital_status.map((m) => MARITAL_LABEL[m].ne).join(', ');
      missingEn.push(`Requires marital status: ${allowedEn}.`);
      missingNe.push(`वैवाहिक स्थिति ${allowedNe} हुनुपर्छ।`);
    }
  }

  if (criteria.requires_single_woman) {
    if (
      profile.gender === 'female' &&
      (profile.is_single_woman ||
        profile.marital_status === 'widowed' ||
        profile.marital_status === 'single' ||
        profile.marital_status === 'separated' ||
        profile.marital_status === 'divorced')
    ) {
      reasonsEn.push('Profile qualifies under single woman eligibility category.');
      reasonsNe.push('एकल महिला योग्यता श्रेणीसँग विवरण मेल खान्छ।');
    } else {
      missingEn.push('Designated for single, widowed, or separated women.');
      missingNe.push('यो योजना एकल वा विधवा महिलाका लागि मात्र हो।');
    }
  }

  if (criteria.requires_orphan_or_vulnerable_child) {
    if (profile.is_orphan_or_vulnerable_child) {
      reasonsEn.push('Profile indicates orphan or vulnerable child protection status.');
      reasonsNe.push('अनाथ वा जोखिमपूर्ण बालबालिका संरक्षण श्रेणी उल्लेख गरिएको छ।');
    } else {
      missingEn.push('Designated for certified orphan or vulnerable children under 18.');
      missingNe.push('यो योजना प्रमाणित अनाथ वा जोखिममा रहेका बालबालिकाका लागि मात्र हो।');
    }
  }

  if (criteria.requires_endangered_community) {
    const catText = (profile.other_eligibility_category || '').toLowerCase();
    const isEndangered =
      catText.includes('endangered') ||
      catText.includes('indigenous') ||
      catText.includes('लोपोन्मुख') ||
      catText.includes('आदिवासी');
    if (isEndangered) {
      reasonsEn.push('Profile lists endangered indigenous community category.');
      reasonsNe.push('विवरणमा लोपोन्मुख आदिवासी जनजाति श्रेणी उल्लेख छ।');
    } else {
      missingEn.push('Designated for officially listed endangered indigenous communities.');
      missingNe.push('यो योजना नेपाल सरकारद्वारा सूचीकृत लोपोन्मुख आदिवासी जनजातिका लागि हो।');
    }
  }

  if (criteria.requires_maternity_or_postnatal) {
    const catText = (profile.other_eligibility_category || '').toLowerCase();
    const isMaternity =
      catText.includes('pregnan') ||
      catText.includes('matern') ||
      catText.includes('postnatal') ||
      catText.includes('सुत्केरी') ||
      catText.includes('गर्भवती');
    if (isMaternity) {
      reasonsEn.push('Profile indicates pregnancy or postnatal maternity support need.');
      reasonsNe.push('विवरणमा गर्भवती वा सुत्केरी अवस्था उल्लेख गरिएको छ।');
    } else {
      missingEn.push('Designated for pregnant women and new mothers delivering at listed health facilities.');
      missingNe.push('यो योजना गर्भवती तथा स्वास्थ्य संस्थामा सुत्केरी हुने आमाका लागि हो।');
    }
  }

  if (criteria.requires_disaster_impact) {
    const catText = (profile.other_eligibility_category || '').toLowerCase();
    const isDisaster =
      profile.housing_condition === 'homeless_or_at_risk' ||
      catText.includes('disaster') ||
      catText.includes('flood') ||
      catText.includes('landslide') ||
      catText.includes('earthquake') ||
      catText.includes('विपद्') ||
      catText.includes('बाढी') ||
      catText.includes('पहिरो');
    if (isDisaster) {
      reasonsEn.push('Profile indicates disaster-affected or at-risk household dwelling.');
      reasonsNe.push('विपद् प्रभावित वा जोखिमपूर्ण आवास अवस्था उल्लेख गरिएको छ।');
    } else {
      missingEn.push('Designated for households verified as affected by natural disasters or emergencies.');
      missingNe.push('यो सहायता प्राकृतिक विपद् वा आकस्मिक घटनाबाट प्रभावित परिवारका लागि हो।');
    }
  }

  if (criteria.gender && criteria.gender.length > 0) {
    if (criteria.gender.includes(profile.gender)) {
      reasonsEn.push(`Your profile matches eligible gender (${GENDER_LABEL[profile.gender].en}).`);
      reasonsNe.push(`यो योजना ${GENDER_LABEL[profile.gender].ne} आवेदकका लागि खुला छ।`);
    } else {
      const allowedEn = criteria.gender.map((g) => GENDER_LABEL[g].en).join(' / ');
      const allowedNe = criteria.gender.map((g) => GENDER_LABEL[g].ne).join(' / ');
      missingEn.push(`Scheme is specifically designated for ${allowedEn} applicants.`);
      missingNe.push(`यो योजना ${allowedNe} आवेदकका लागि मात्र हो।`);
    }
  }

  if (criteria.max_monthly_income !== undefined) {
    if (effectiveIncome <= criteria.max_monthly_income) {
      reasonsEn.push(
        `Monthly income NPR ${effectiveIncome.toLocaleString('en-US')} is within limit NPR ${criteria.max_monthly_income.toLocaleString('en-US')}.`
      );
      reasonsNe.push(
        `मासिक आम्दानी रु. ${effectiveIncome.toLocaleString('en-US')} सीमा (रु. ${criteria.max_monthly_income.toLocaleString('en-US')}) भित्र छ।`
      );
    } else {
      missingEn.push(
        `Income NPR ${effectiveIncome.toLocaleString('en-US')} exceeds limit NPR ${criteria.max_monthly_income.toLocaleString('en-US')}.`
      );
      missingNe.push(
        `मासिक आम्दानी रु. ${effectiveIncome.toLocaleString('en-US')} सीमा (रु. ${criteria.max_monthly_income.toLocaleString('en-US')}) भन्दा बढी छ।`
      );
    }
  }

  if (criteria.disability_required) {
    if (profile.disability !== 'none') {
      reasonsEn.push(`Profile records ${DISABILITY_LABEL[profile.disability].en}.`);
      reasonsNe.push(`तपाईंको विवरणमा ${DISABILITY_LABEL[profile.disability].ne} उल्लेख छ।`);
      const hasRedOrBlueCard =
        profile.disability_card_color === 'red' || profile.disability_card_color === 'blue';
      if (profile.disability === 'partial' && !hasRedOrBlueCard) {
        potentialEn.push(
          'Partial disability requires Ward/Municipal Red or Blue card verification for cash allowance.'
        );
        potentialNe.push(
          'आंशिक अपाङ्गताका लागि नगरपालिकाको रातो वा नीलो कार्ड प्रमाणीकरण आवश्यक पर्छ।'
        );
      }
    } else {
      missingEn.push('Requires a certified disability status (currently none).');
      missingNe.push('यसका लागि अपाङ्गता परिचयपत्र / अवस्था आवश्यक पर्छ।');
    }
  }

  if (criteria.occupations && criteria.occupations.length > 0) {
    const occLabel = OCCUPATION_LABEL[profile.occupation] || {
      en: profile.occupation_other || profile.occupation,
      ne: profile.occupation_other || profile.occupation,
    };
    if (criteria.occupations.includes(profile.occupation)) {
      reasonsEn.push(`Your occupation (${occLabel.en}) qualifies.`);
      reasonsNe.push(`तपाईंको पेसा (${occLabel.ne}) यो योजनामा पर्छ।`);
    } else {
      const allowedEn = criteria.occupations
        .map((o) => OCCUPATION_LABEL[o]?.en || o)
        .join(' or ');
      const allowedNe = criteria.occupations
        .map((o) => OCCUPATION_LABEL[o]?.ne || o)
        .join(' वा ');
      missingEn.push(`Only open to ${allowedEn} (your profile lists ${occLabel.en}).`);
      missingNe.push(`यो योजना ${allowedNe} का लागि मात्र हो (तपाईंको पेसा: ${occLabel.ne})।`);
    }
  }

  if (criteria.provinces && criteria.provinces.length > 0) {
    const matchesProvince = criteria.provinces.some(
      (p) => p.trim().toLowerCase() === resolvedProvince.toLowerCase()
    );
    if (matchesProvince) {
      reasonsEn.push(`Available in ${resolvedProvince} Province.`);
      reasonsNe.push(`यो योजना ${resolvedProvince} प्रदेशमा लागू छ।`);
    } else {
      missingEn.push(`Limited to ${criteria.provinces.join(', ')} Province.`);
      missingNe.push(`यो योजना ${criteria.provinces.join(', ')} प्रदेशमा मात्र सीमित छ।`);
    }
  }

  if (criteria.districts && criteria.districts.length > 0) {
    const normalizedDistrict = profile.district.trim().toLowerCase();
    const matchesDistrict = criteria.districts.some(
      (d) => d.trim().toLowerCase() === normalizedDistrict
    );
    if (matchesDistrict) {
      reasonsEn.push(`Available in your district (${profile.district}).`);
      reasonsNe.push(`यो योजना तपाईंको जिल्ला (${profile.district}) मा लागू छ।`);
    } else {
      missingEn.push(`Not currently active in ${profile.district}.`);
      missingNe.push(`यो योजना हाल ${profile.district} जिल्लामा उपलब्ध छैन।`);
    }
  }

  // Check if local verification or unverified scheme status puts it into Yellow (potential)
  if (missingEn.length === 0) {
    if (!scheme.is_verified) {
      potentialEn.push(
        'Scheme details are marked unverified and require confirmation at your local Ward / Municipal office.'
      );
      potentialNe.push(
        'यो योजनाको विवरण स्थानीय वडा वा नगरपालिकाबाट प्रत्यक्ष पुष्टि गर्न आवश्यक छ।'
      );
    }
    if (criteria.requires_local_verification && !profile.municipality) {
      potentialEn.push(
        'Requires municipality & ward residency verification before eligibility is confirmed.'
      );
      potentialNe.push(
        'योग्यता यकिन गर्न नगरपालिका तथा वडा बसोबास विवरण प्रमाणीकरण आवश्यक छ।'
      );
    }
    if (
      scheme.government_level !== 'federal' &&
      criteria.requires_local_verification &&
      profile.municipality
    ) {
      potentialEn.push(
        'Provincial/local grants depend on active annual municipal budget and ward approval.'
      );
      potentialNe.push(
        'प्रदेश तथा स्थानीय अनुदान स्थानीय तहको चालु बजेट र वडा स्वीकृतिमा निर्भर हुन्छ।'
      );
    }
  }

  const tier: RecommendationTier =
    missingEn.length > 0
      ? 'ineligible'
      : potentialEn.length > 0
      ? 'potential'
      : 'eligible';

  const qualifies = tier === 'eligible';
  const annualValue = annualizeBenefit(scheme.benefit_amount, scheme.benefit_period);

  return {
    scheme,
    qualifies,
    tier,
    tierLabel: TIER_LABELS[tier],
    annualValue,
    reasons: { en: reasonsEn, ne: reasonsNe },
    missing: { en: missingEn, ne: missingNe },
    potentialNotes: { en: potentialEn, ne: potentialNe },
  };
}

export function matchSchemes(
  profile: CitizenProfileInput,
  schemes: WelfareScheme[]
): EligibilitySummary {
  const activeSchemes = schemes.filter((s) => s.active !== false);
  const all = activeSchemes.map((scheme) => evaluateScheme(profile, scheme));

  const matched = all
    .filter((r) => r.tier === 'eligible')
    .sort((a, b) => b.annualValue - a.annualValue);

  const potential = all
    .filter((r) => r.tier === 'potential')
    .sort((a, b) => b.annualValue - a.annualValue);

  const unmatched = all
    .filter((r) => r.tier === 'ineligible')
    .sort((a, b) => b.annualValue - a.annualValue);

  const totalAnnualValue = matched.reduce((sum, r) => sum + r.annualValue, 0);

  return {
    totalAnnualValue,
    qualifiedCount: matched.length,
    potentialCount: potential.length,
    matched,
    potential,
    unmatched,
    all,
  };
}

/**
 * Checks whether selected schemes respect mutual-exclusivity rules (e.g. primary cash social security pensions).
 */
export function checkSchemeSelectionCompatibility(
  selectedSchemeIds: string[],
  schemes: WelfareScheme[],
  lang: Language = 'en'
): { valid: boolean; conflicts: { a: string; b: string; message: string }[] } {
  const conflicts: { a: string; b: string; message: string }[] = [];
  const seenPairs = new Set<string>();

  for (const id of selectedSchemeIds) {
    const scheme = schemes.find((s) => s.id === id);
    if (!scheme?.incompatible_with) continue;
    for (const otherId of scheme.incompatible_with) {
      if (!selectedSchemeIds.includes(otherId)) continue;
      const pairKey = [id, otherId].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      const otherScheme = schemes.find((s) => s.id === otherId);
      const nameA = scheme.name[lang];
      const nameB = otherScheme?.name[lang] || otherId;
      conflicts.push({
        a: id,
        b: otherId,
        message:
          lang === 'ne'
            ? `सामाजिक सुरक्षा ऐनअनुसार "${nameA}" र "${nameB}" एकैसाथ लिन मिल्दैन। कृपया एक मात्र छान्नुहोस्।`
            : `Under Nepal's Social Security rules, "${nameA}" and "${nameB}" cannot both be claimed simultaneously. Please select only one primary cash allowance.`,
      });
    }
  }

  return { valid: conflicts.length === 0, conflicts };
}

/**
 * Computes dynamic required documents based on selected schemes AND user circumstances.
 */
export function getRequiredDocumentsForSelection(
  profile: Partial<CitizenProfileInput> | null,
  selectedSchemeIds: string[],
  schemes: WelfareScheme[]
): RequiredDocumentSpec[] {
  const selected = schemes.filter((s) => selectedSchemeIds.includes(s.id));
  const docMap = new Map<DocumentType, RequiredDocumentSpec>();

  const addDoc = (
    docType: DocumentType,
    reasonEn: string,
    reasonNe: string,
    required = true
  ) => {
    const existing = docMap.get(docType);
    if (existing) {
      if (required) existing.required = true;
      return;
    }
    docMap.set(docType, {
      docType,
      label: DOCUMENT_TYPE_LABELS[docType],
      reason: { en: reasonEn, ne: reasonNe },
      required,
      acceptedFormats: ['.pdf', '.jpg', '.jpeg', '.png'],
    });
  };

  // Citizens always need primary ID proof
  addDoc(
    'citizenship_id',
    'Required for identity verification on all government allowances.',
    'सबै सरकारी भत्तामा पहिचान प्रमाणीकरणका लागि आवश्यक।'
  );

  for (const s of selected) {
    for (const dt of s.required_document_types || []) {
      addDoc(
        dt,
        `Required for ${s.name.en}.`,
        `${s.name.ne} योजनाका लागि आवश्यक।`,
        true
      );
    }
  }

  // Circumstance-based conditional documents
  if (profile?.disability && profile.disability !== 'none') {
    addDoc(
      'disability_card',
      'Requested because your profile indicates a disability status.',
      'तपाईंको विवरणमा अपाङ्गता अवस्था उल्लेख भएकोले आवश्यक।'
    );
  }
  if (profile?.marital_status === 'widowed' || profile?.is_widow_or_widower) {
    addDoc(
      'spouse_death_certificate',
      'Requested to verify widow/widower eligibility.',
      'विधवा / विदुर स्थिति प्रमाणीकरणका लागि आवश्यक।'
    );
  }
  if ((profile?.age ?? 0) >= 60 || profile?.is_senior_citizen) {
    addDoc(
      'dob_proof',
      'Confirms senior citizen age eligibility.',
      'ज्येष्ठ नागरिक उमेर प्रमाणीकरणका लागि।'
    );
  }

  return Array.from(docMap.values());
}

export function computeDaysUntilRenewal(
  appliedDateIso: string,
  period: BenefitPeriod,
  nowDate: Date = new Date()
): number {
  const applied = new Date(appliedDateIso);
  if (Number.isNaN(applied.getTime())) return 0;

  const renewal = new Date(applied);
  if (period === 'quarterly') {
    renewal.setMonth(renewal.getMonth() + 3);
  } else {
    renewal.setFullYear(renewal.getFullYear() + 1);
  }

  const diffMs = renewal.getTime() - nowDate.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}
