import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Coins,
  HeartHandshake,
  MapPin,
  Mic,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CITIZENSHIP_STATUS_OPTIONS,
  DISABILITY_CARD_COLORS,
  DISABILITY_CATEGORY_OPTIONS,
  DISABILITY_OPTIONS,
  EDUCATION_STATUS_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  GENDER_OPTIONS,
  HOUSING_CONDITION_OPTIONS,
  MARITAL_OPTIONS,
  NEPAL_DISTRICTS,
  NEPAL_PROVINCES,
  OCCUPATION_OPTIONS,
  getProvinceForDistrict,
  t,
} from '../shared/i18n';
import {
  MAX_MONTHLY_INCOME,
  MIN_POSITIVE_INCOME,
  calculateAgeFromDob,
  toNepaliDigits,
  validateProfileInput,
} from '../shared/rulesEngine';
import type {
  CitizenProfileInput,
  CitizenshipStatus,
  DisabilityCardColor,
  DisabilityCategory,
  EducationStatus,
  HouseholdMember,
  HousingCondition,
} from '../shared/types';

type SpeechRecConstructor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};

const QUIZ_DRAFT_KEY = 'haq_quiz_draft_v2';

// Age MUST start empty (""), never prefilled with 60!
// Monthly income starts empty without fixed preset buttons, or user selects "No income".
function createEmptyForm(): CitizenProfileInput {
  return {
    name: '',
    age: Number.NaN,
    date_of_birth: '',
    gender: 'female',
    country: 'Nepal',
    province: 'Bagmati',
    district: 'Chitwan',
    municipality: '',
    ward_number: '',
    permanent_address: '',
    current_address: '',
    mobile_number: '',
    email: '',
    family_size: 1,
    citizenship_status: 'nepali_citizen',
    education_status: 'none',
    housing_condition: 'safe_concrete',
    household_members: [],

    marital_status: 'married',
    employment_status: 'unemployed',
    occupation: 'farmer',
    occupation_other: '',
    monthly_income: Number.NaN,
    no_income: false,
    household_monthly_income: Number.NaN,
    household_no_income: false,
    dependents_count: 0,
    receives_other_allowances: false,
    other_allowances_detail: '',
    financial_notes: '',

    disability: 'none',
    disability_category: 'physical',
    has_disability_card: false,
    disability_card_color: 'none',
    is_widow_or_widower: false,
    is_senior_citizen: false,
    is_single_woman: false,
    is_orphan_or_vulnerable_child: false,
    other_eligibility_category: '',
    citizenship_number: '',
    consent_given: false,
  };
}

const TOTAL_STEPS = 6;

export function QuizPage() {
  const { lang, bigText, voiceMode, speak, apiFetch } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editProfileId = searchParams.get('profile_id');

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<CitizenProfileInput>(() => createEmptyForm());
  const [ageText, setAgeText] = useState<string>('');
  const [incomeText, setIncomeText] = useState<string>('');
  const [householdIncomeText, setHouseholdIncomeText] = useState<string>('');
  const [sameAsPermanent, setSameAsPermanent] = useState<boolean>(false);
  const [stepError, setStepError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [loadingExisting, setLoadingExisting] = useState(Boolean(editProfileId));
  const [memberDraft, setMemberDraft] = useState<{
    name: string;
    relationship: string;
    age: string;
    is_dependent: boolean;
  }>({ name: '', relationship: '', age: '', is_dependent: false });

  // Restore saved draft when starting fresh (never stores citizenship_number)
  useEffect(() => {
    if (editProfileId) return;
    try {
      const raw = window.localStorage.getItem(QUIZ_DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        step?: number;
        form?: Partial<CitizenProfileInput>;
        ageText?: string;
        incomeText?: string;
        householdIncomeText?: string;
      };
      if (parsed.form) {
        setForm((prev) => ({
          ...prev,
          ...parsed.form,
          age: parsed.ageText ? Number(parsed.ageText) : Number.NaN,
          monthly_income: parsed.form?.no_income
            ? 0
            : parsed.incomeText
            ? Number(parsed.incomeText)
            : Number.NaN,
        }));
      }
      if (typeof parsed.ageText === 'string') setAgeText(parsed.ageText);
      if (typeof parsed.incomeText === 'string') setIncomeText(parsed.incomeText);
      if (typeof parsed.householdIncomeText === 'string') {
        setHouseholdIncomeText(parsed.householdIncomeText);
      }
      if (typeof parsed.step === 'number' && parsed.step >= 0 && parsed.step < TOTAL_STEPS) {
        setStep(parsed.step);
      }
    } catch {
      // ignore corrupted draft
    }
  }, [editProfileId]);

  // Autosave progress safely (excluding sensitive citizenship_number)
  useEffect(() => {
    if (editProfileId || loadingExisting) return;
    try {
      const safeForm = { ...form, citizenship_number: undefined };
      window.localStorage.setItem(
        QUIZ_DRAFT_KEY,
        JSON.stringify({
          step,
          form: safeForm,
          ageText,
          incomeText,
          householdIncomeText,
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [step, form, ageText, incomeText, householdIncomeText, editProfileId, loadingExisting]);

  // Resume / edit saved profile
  useEffect(() => {
    if (!editProfileId) return;
    let active = true;
    async function loadProfile() {
      try {
        const res = await apiFetch(`/api/profiles/${encodeURIComponent(editProfileId!)}`);
        if (res.ok && active) {
          const data = await res.json();
          const p = data.profile as CitizenProfileInput;
          const isNoInc = Boolean(p.no_income) || Number(p.monthly_income) === 0;
          const isHhNoInc = Boolean(p.household_no_income);
          setForm({
            ...createEmptyForm(),
            ...p,
            no_income: isNoInc,
            household_no_income: isHhNoInc,
            consent_given: true,
            citizenship_number: '',
          });
          setAgeText(p.age !== undefined && p.age !== null ? String(p.age) : '');
          setIncomeText(isNoInc ? '' : String(p.monthly_income));
          setHouseholdIncomeText(
            !isHhNoInc && p.household_monthly_income ? String(p.household_monthly_income) : ''
          );
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingExisting(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [editProfileId, apiFetch]);

  const stepsMeta = [
    {
      key: 'personal',
      icon: User,
      en: '1. Personal Identity & Privacy Consent',
      ne: '१. व्यक्तिगत परिचय र गोपनीयता सहमति',
      hintEn: 'Enter your legal name, age (or date of birth), and confirm privacy consent.',
      hintNe: 'तपाईंको कानूनी नाम, उमेर (वा जन्म मिति) लेख्नुहोस् र सहमति पुष्टि गर्नुहोस्।',
    },
    {
      key: 'location',
      icon: MapPin,
      en: '2. Address & Contact Details',
      ne: '२. ठेगाना र सम्पर्क विवरण',
      hintEn: 'Helps match federal, provincial, and municipal allowances in your area.',
      hintNe: 'तपाईंको प्रदेश, जिल्ला र नगरपालिकाको योजना पत्ता लगाउन मद्दत गर्छ।',
    },
    {
      key: 'family',
      icon: HeartHandshake,
      en: '3. Family & Marital Details',
      ne: '३. पारिवारिक तथा वैवाहिक विवरण',
      hintEn: 'Helps check family, widow, and household eligibility rules.',
      hintNe: 'परिवार, आश्रित सदस्य र वैवाहिक स्थितिका आधारमा योजना जाँच गर्न।',
    },
    {
      key: 'occupation',
      icon: Briefcase,
      en: '4. Employment & Occupation',
      ne: '४. रोजगारी तथा पेसा विवरण',
      hintEn: 'Select your current employment status and main occupation.',
      hintNe: 'आफ्नो रोजगारी अवस्था र मुख्य पेसा छान्नुहोस्।',
    },
    {
      key: 'financial',
      icon: Coins,
      en: '5. Individual & Household Income',
      ne: '५. व्यक्तिगत तथा पारिवारिक मासिक आम्दानी',
      hintEn: 'Enter whole-number NPR income (100 to 1,000,000) or choose "No income".',
      hintNe: 'रु. १०० देखि रु. १०,००,००० भित्रको आम्दानी लेख्नुहोस् वा "आम्दानी छैन" छान्नुहोस्।',
    },
    {
      key: 'social',
      icon: Accessibility,
      en: '6. Social & Official Eligibility Categories',
      ne: '६. सामाजिक सुरक्षा तथा विशेष योग्यता श्रेणी',
      hintEn: 'Select any legally recognized eligibility categories that apply to you.',
      hintNe: 'तपाईंमा लागू हुने आधिकारिक सामाजिक सुरक्षा श्रेणीहरू छान्नुहोस्।',
    },
  ] as const;

  const currentStep = stepsMeta[step];

  useEffect(() => {
    if (voiceMode && !loadingExisting) {
      speak(
        lang === 'ne'
          ? `${currentStep.ne}। ${currentStep.hintNe}`
          : `${currentStep.en}. ${currentStep.hintEn}`
      );
    }
  }, [
    step,
    voiceMode,
    lang,
    loadingExisting,
    currentStep.en,
    currentStep.ne,
    currentStep.hintEn,
    currentStep.hintNe,
    speak,
  ]);

  const fillKamalaDemo = () => {
    const demo: CitizenProfileInput = {
      ...createEmptyForm(),
      name: 'Kamala Devi Thapa (कमला देवी थापा)',
      age: 68,
      date_of_birth: '1958-04-12',
      gender: 'female',
      country: 'Nepal',
      province: 'Bagmati',
      district: 'Chitwan',
      municipality: 'Bharatpur Metropolitan City',
      ward_number: '10',
      permanent_address: 'Bharatpur-10, Chitwan',
      current_address: 'Bharatpur-10, Chitwan',
      mobile_number: '9845000000',
      family_size: 2,
      dependents_count: 0,
      marital_status: 'widowed',
      employment_status: 'retired',
      occupation: 'retired',
      monthly_income: 8000,
      no_income: false,
      household_monthly_income: 8000,
      household_no_income: false,
      disability: 'none',
      is_widow_or_widower: true,
      is_senior_citizen: true,
      is_single_woman: true,
      consent_given: true,
    };
    setForm(demo);
    setAgeText('68');
    setIncomeText('8000');
    setHouseholdIncomeText('8000');
    setStepError('');
    setSubmitError('');
  };

  const resetDraft = () => {
    window.localStorage.removeItem(QUIZ_DRAFT_KEY);
    setForm(createEmptyForm());
    setAgeText('');
    setIncomeText('');
    setHouseholdIncomeText('');
    setSameAsPermanent(false);
    setStep(0);
    setStepError('');
    setSubmitError('');
  };

  const handleDobChange = (dobValue: string) => {
    const calculated = calculateAgeFromDob(dobValue);
    setForm((prev) => ({
      ...prev,
      date_of_birth: dobValue,
      age: calculated !== null ? calculated : prev.age,
      is_senior_citizen: calculated !== null ? calculated >= 60 : prev.is_senior_citizen,
    }));
    if (calculated !== null) {
      setAgeText(String(calculated));
    }
    setStepError('');
  };

  const handleAgeChange = (val: string) => {
    setAgeText(val);
    const trimmed = val.trim();
    const num = trimmed === '' ? Number.NaN : Number(trimmed);
    setForm((prev) => ({
      ...prev,
      age: num,
      is_senior_citizen: !Number.isNaN(num) && num >= 60 ? true : prev.is_senior_citizen,
    }));
    setStepError('');
  };

  const handleVoiceNameInput = () => {
    setVoiceNote('');
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecConstructor;
      webkitSpeechRecognition?: SpeechRecConstructor;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote(
        t(
          lang,
          'Voice typing is not supported in this browser. Please type your name.',
          'यस ब्राउजरमा आवाजबाट टाइप गर्ने सुविधा छैन। कृपया लेख्नुहोस्।'
        )
      );
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = lang === 'ne' ? 'ne-NP' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setForm((prev) => ({ ...prev, name: transcript }));
          setStepError('');
        }
      };
      rec.onerror = () => {
        setVoiceNote(
          t(lang, 'Could not hear clearly. Please type.', 'राम्ररी सुनिएन। कृपया लेख्नुहोस्।')
        );
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const buildCandidateForm = (): CitizenProfileInput => {
    const parsedAge = ageText.trim() === '' ? Number.NaN : Number(ageText.trim());
    const parsedIncome = form.no_income
      ? 0
      : incomeText.trim() === ''
      ? Number.NaN
      : Number(incomeText.trim());
    const parsedHhIncome = form.household_no_income
      ? 0
      : householdIncomeText.trim() === ''
      ? undefined
      : Number(householdIncomeText.trim());
    return {
      ...form,
      age: parsedAge,
      monthly_income: parsedIncome,
      household_monthly_income: parsedHhIncome,
      current_address: sameAsPermanent ? form.permanent_address : form.current_address,
    };
  };

  const validateCurrentStep = (): boolean => {
    setStepError('');
    const candidate = buildCandidateForm();
    const errors = validateProfileInput(candidate, lang, {
      strictIncomeBounds: true,
      requireConsent: true,
    });

    if (step === 0) {
      const stepErr =
        errors.consent_given || errors.name || errors.date_of_birth || errors.age || errors.gender;
      if (stepErr) {
        setStepError(stepErr);
        return false;
      }
    } else if (step === 1) {
      const stepErr = errors.district || errors.mobile_number || errors.email;
      if (stepErr) {
        setStepError(stepErr);
        return false;
      }
    } else if (step === 2) {
      const stepErr = errors.family_size || errors.marital_status;
      if (stepErr) {
        setStepError(stepErr);
        return false;
      }
    } else if (step === 3) {
      const stepErr = errors.occupation || errors.occupation_other;
      if (stepErr) {
        setStepError(stepErr);
        return false;
      }
    } else if (step === 4) {
      if (errors.monthly_income) {
        setStepError(errors.monthly_income);
        return false;
      }
      if (
        !candidate.household_no_income &&
        householdIncomeText.trim() !== '' &&
        (!Number.isInteger(Number(householdIncomeText)) ||
          Number(householdIncomeText) < MIN_POSITIVE_INCOME ||
          Number(householdIncomeText) > MAX_MONTHLY_INCOME)
      ) {
        setStepError(
          t(
            lang,
            'Total household income must be a whole number between NPR 100 and NPR 1,000,000, or check "Household has no income".',
            'कुल पारिवारिक आम्दानी रु. १०० देखि रु. १०,००,००० भित्रको पूर्ण अंक हुनुपर्छ, वा "परिवारको आम्दानी छैन" छान्नुहोस्।'
          )
        );
        return false;
      }
    } else if (step === 5) {
      if (errors.disability) {
        setStepError(errors.disability);
        return false;
      }
    }

    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setVoiceNote('');
    if (step < TOTAL_STEPS - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    setStepError('');
    setVoiceNote('');
    if (step > 0) {
      setStep(step - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < TOTAL_STEPS - 1) {
      handleNext();
      return;
    }
    if (!validateCurrentStep()) return;

    const candidate = buildCandidateForm();
    const allErrors = validateProfileInput(candidate, lang, {
      strictIncomeBounds: true,
      requireConsent: true,
    });
    const firstErr = Object.values(allErrors)[0];
    if (firstErr) {
      setSubmitError(firstErr);
      return;
    }

    setSaving(true);
    setSubmitError('');
    try {
      const isUpdatingExisting = Boolean(editProfileId && editProfileId !== 'kamala');
      const url = isUpdatingExisting
        ? `/api/profiles/${encodeURIComponent(editProfileId!)}`
        : '/api/profiles';
      const method = isUpdatingExisting ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: { ...candidate, consent_timestamp: new Date().toISOString() },
          lang,
          strictIncomeBounds: true,
          requireConsent: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(
          data.error || t(lang, 'Could not save profile.', 'विवरण सुरक्षित गर्न सकिएन।')
        );
        return;
      }
      window.localStorage.removeItem(QUIZ_DRAFT_KEY);
      navigate(`/results/${data.profile.id}`);
    } catch {
      setSubmitError(
        t(
          lang,
          'Connection issue while saving. Please try again.',
          'सुरक्षित गर्दा नेटवर्क समस्या भयो। कृपया फेरि प्रयास गर्नुहोस्।'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingExisting) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="haq-card rounded-2xl p-8 animate-pulse space-y-4">
          <div className="h-6 bg-[#DCEBE3] rounded w-1/2" />
          <div className="h-14 bg-[#F6F7F2] rounded" />
        </div>
      </main>
    );
  }

  const StepIcon = currentStep.icon;
  const progressPct = Math.round(((step + 1) / TOTAL_STEPS) * 100);

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-5">
      {/* Header row with step counter, Kamala demo, and clear draft */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-[#123B32] tabular-nums">
          {t(
            lang,
            `Step ${step + 1} of ${TOTAL_STEPS}`,
            `चरण ${toNepaliDigits(step + 1)} / ${toNepaliDigits(TOTAL_STEPS)}`
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetDraft}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#D9E2DC] bg-white text-[#68766F] hover:text-[#123B32] hover:bg-[#F6F7F2] transition-colors inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'Reset Form', 'फारम खाली गर्नुहोस्')}</span>
          </button>
          <button
            type="button"
            onClick={fillKamalaDemo}
            className="min-h-[40px] px-3.5 py-1.5 text-sm font-semibold rounded-xl haq-gradient-gold border border-[#D4A040] text-[#123B32] hover:brightness-95 transition-all inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'Pre-fill Kamala (Demo)', 'कमलाको नमुना भर्नुहोस्')}</span>
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-label={t(lang, 'Eligibility questionnaire progress', 'योग्यता फारम प्रगति')}
        className="w-full h-3 bg-[#DCEBE3] rounded-full overflow-hidden"
      >
        <div
          className="h-full haq-gradient-secondary transition-all duration-200 rounded-full"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Main Questionnaire Card */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="haq-card haq-enter rounded-2xl p-5 sm:p-8 space-y-6"
      >
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#DCEBE3] text-[#123B32] flex items-center justify-center shrink-0">
              <StepIcon className="w-6 h-6 text-[#21866A]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-[#123B32] leading-snug">
                {lang === 'ne' ? currentStep.ne : currentStep.en}
              </h1>
              <p className="mt-1 text-sm text-[#68766F] leading-relaxed">
                {lang === 'ne' ? currentStep.hintNe : currentStep.hintEn}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              speak(
                lang === 'ne'
                  ? `${currentStep.ne}। ${currentStep.hintNe}`
                  : `${currentStep.en}. ${currentStep.hintEn}`
              )
            }
            aria-label={t(lang, 'Read this step aloud', 'यो भाग सुन्नुहोस्')}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#D9E2DC] bg-[#F6F7F2] hover:bg-[#DCEBE3] text-[#123B32] flex items-center justify-center shrink-0 transition-colors"
          >
            <Volume2 className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: Personal + Explicit Consent + Empty Age + DOB Auto-Calc */}
        {step === 0 && (
          <div className="space-y-5">
            {/* Explicit Privacy Consent */}
            <div className="p-4 rounded-xl bg-[#DCEBE3]/50 border border-[#B5D3C2] space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#123B32]">
                <ShieldCheck className="w-4 h-4 text-[#21866A] shrink-0" />
                <span>{t(lang, 'Privacy & Data Consent', 'गोपनीयता र तथ्याङ्क सहमति')}</span>
              </div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  id="quiz-consent"
                  type="checkbox"
                  checked={Boolean(form.consent_given)}
                  onChange={(e) => {
                    setForm({ ...form, consent_given: e.target.checked });
                    setStepError('');
                  }}
                  className="w-5 h-5 mt-0.5 accent-[#21866A] rounded shrink-0"
                />
                <span className="text-sm text-[#26332E] leading-relaxed">
                  {t(
                    lang,
                    'I agree to let HAQ store my personal, financial, and eligibility details securely solely to check welfare eligibility and support verification. I can export or delete my data anytime.',
                    'हक (HAQ) ले सरकारी भत्ता योग्यता जाँच र प्रमाणीकरणका लागि मात्र मेरो व्यक्तिगत र आर्थिक विवरण सुरक्षित राख्न मेरो सहमति छ। म चाहेको बेला मेरो विवरण डाउनलोड वा मेटाउन सक्छु।'
                  )}
                </span>
              </label>
            </div>

            {/* Full Legal Name */}
            <div>
              <label htmlFor="quiz-name" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                {t(lang, 'Full Legal Name *', 'पूरा कानूनी नाम *')}
              </label>
              <div className="flex gap-2">
                <input
                  id="quiz-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    setStepError('');
                  }}
                  placeholder={t(lang, 'e.g. Kamala Devi Thapa', 'जस्तै: कमला देवी थापा')}
                  className={`flex-1 min-w-0 min-h-[52px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A] ${
                    bigText ? 'text-xl' : 'text-base'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleVoiceNameInput}
                  aria-label={t(lang, 'Speak your name', 'नाम बोल्नुहोस्')}
                  className={`min-h-[52px] min-w-[52px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                    listening
                      ? 'haq-gradient-primary text-white border-[#123B32]'
                      : 'bg-[#F6F7F2] text-[#123B32] border-[#D9E2DC] hover:bg-[#DCEBE3]'
                  }`}
                >
                  <Mic className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Date of Birth & Age (Age MUST start empty; DOB auto-calculates age) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quiz-dob" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Date of Birth (Optional)', 'जन्म मिति (ऐच्छिक)')}
                </label>
                <input
                  id="quiz-dob"
                  type="date"
                  value={form.date_of_birth || ''}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => handleDobChange(e.target.value)}
                  className="w-full min-h-[52px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
                <p className="mt-1 text-xs text-[#68766F]">
                  {t(
                    lang,
                    'Entering date of birth automatically calculates your age.',
                    'जन्म मिति राख्दा उमेर स्वतः गणना हुन्छ।'
                  )}
                </p>
              </div>

              <div>
                <label htmlFor="quiz-age" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Age in Completed Years (0–120) *', 'उमेर (०–१२० वर्ष) *')}
                </label>
                <input
                  id="quiz-age"
                  type="number"
                  min={0}
                  max={120}
                  step={1}
                  value={ageText}
                  onChange={(e) => handleAgeChange(e.target.value)}
                  placeholder={t(lang, 'Enter your age', 'आफ्नो उमेर लेख्नुहोस्')}
                  className="w-full min-h-[52px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] text-lg font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>
            </div>

            {/* Gender */}
            <div>
              <span className="block text-sm font-semibold text-[#123B32] mb-1.5">
                {t(
                  lang,
                  'Gender (used only where required by official scheme criteria) *',
                  'लिङ्ग (आधिकारिक योजना मापदण्डमा आवश्यक पर्दा मात्र प्रयोग गरिन्छ) *'
                )}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {GENDER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, gender: opt.value });
                      setStepError('');
                    }}
                    className={`min-h-[50px] px-4 py-2.5 rounded-xl border text-left font-semibold flex items-center justify-between gap-2 transition-colors ${
                      form.gender === opt.value
                        ? 'bg-[#DCEBE3]/70 border-[#21866A] text-[#123B32]'
                        : 'bg-white border-[#D9E2DC] text-[#26332E] hover:bg-[#F6F7F2]'
                    }`}
                  >
                    <span>{lang === 'ne' ? opt.ne : opt.en}</span>
                    {form.gender === opt.value && <Check className="w-4 h-4 text-[#21866A] shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Citizenship & Education Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quiz-citizenship-status" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Citizenship Status', 'नागरिकता अवस्था')}
                </label>
                <select
                  id="quiz-citizenship-status"
                  value={form.citizenship_status || 'has_citizenship'}
                  onChange={(e) =>
                    setForm({ ...form, citizenship_status: e.target.value as CitizenshipStatus })
                  }
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-medium focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                >
                  {CITIZENSHIP_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {lang === 'ne' ? opt.ne : opt.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="quiz-education-status" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Education Status', 'शैक्षिक अवस्था')}
                </label>
                <select
                  id="quiz-education-status"
                  value={form.education_status || 'literate_basic'}
                  onChange={(e) =>
                    setForm({ ...form, education_status: e.target.value as EducationStatus })
                  }
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-medium focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                >
                  {EDUCATION_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {lang === 'ne' ? opt.ne : opt.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Location & Contact */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="quiz-country" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Country', 'देश')}
                </label>
                <input
                  id="quiz-country"
                  type="text"
                  value={form.country || 'Nepal'}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>

              <div>
                <label htmlFor="quiz-province" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Province *', 'प्रदेश *')}
                </label>
                <select
                  id="quiz-province"
                  value={form.province || 'Bagmati'}
                  onChange={(e) => setForm({ ...form, province: e.target.value })}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-medium focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                >
                  {NEPAL_PROVINCES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {lang === 'ne' ? p.ne : p.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="quiz-district" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'District *', 'जिल्ला *')}
                </label>
                <select
                  id="quiz-district"
                  value={form.district}
                  onChange={(e) => {
                    const nextDist = e.target.value;
                    setForm({
                      ...form,
                      district: nextDist,
                      province: getProvinceForDistrict(nextDist),
                    });
                    setStepError('');
                  }}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-medium focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                >
                  {NEPAL_DISTRICTS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {lang === 'ne' ? `${d.ne} (${d.en})` : `${d.en} (${d.ne})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="quiz-municipality" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Municipality / Rural Municipality', 'नगरपालिका / गाउँपालिका')}
                </label>
                <input
                  id="quiz-municipality"
                  type="text"
                  value={form.municipality || ''}
                  onChange={(e) => setForm({ ...form, municipality: e.target.value })}
                  placeholder={t(lang, 'e.g. Bharatpur Metropolitan City', 'जस्तै: भरतपुर महानगरपालिका')}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>

              <div>
                <label htmlFor="quiz-ward" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Ward No.', 'वडा नं.')}
                </label>
                <input
                  id="quiz-ward"
                  type="text"
                  value={form.ward_number || ''}
                  onChange={(e) => setForm({ ...form, ward_number: e.target.value })}
                  placeholder={t(lang, 'e.g. 10', 'जस्तै: १०')}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quiz-perm-addr" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Permanent Address', 'स्थायी ठेगाना')}
                </label>
                <input
                  id="quiz-perm-addr"
                  type="text"
                  value={form.permanent_address || ''}
                  onChange={(e) => setForm({ ...form, permanent_address: e.target.value })}
                  placeholder={t(lang, 'Tole / Village / Ward', 'टोल / गाउँ / वडा')}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="quiz-curr-addr" className="block text-sm font-semibold text-[#123B32]">
                    {t(lang, 'Current Address', 'हालको ठेगाना')}
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#21866A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sameAsPermanent}
                      onChange={(e) => setSameAsPermanent(e.target.checked)}
                      className="accent-[#21866A]"
                    />
                    <span>{t(lang, 'Same as permanent', 'स्थायी जस्तै')}</span>
                  </label>
                </div>
                <input
                  id="quiz-curr-addr"
                  type="text"
                  disabled={sameAsPermanent}
                  value={sameAsPermanent ? form.permanent_address || '' : form.current_address || ''}
                  onChange={(e) => setForm({ ...form, current_address: e.target.value })}
                  placeholder={t(lang, 'Where you live now', 'हाल बसोबास गर्ने ठेगाना')}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] disabled:bg-[#F6F7F2] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quiz-mobile" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Mobile Number', 'मोबाइल नम्बर')}
                </label>
                <input
                  id="quiz-mobile"
                  type="tel"
                  value={form.mobile_number || ''}
                  onChange={(e) => {
                    setForm({ ...form, mobile_number: e.target.value });
                    setStepError('');
                  }}
                  placeholder={t(lang, 'e.g. 9841000000', 'जस्तै: 9841000000')}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>

              <div>
                <label htmlFor="quiz-email" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Email Address (if available)', 'इमेल ठेगाना (छ भने)')}
                </label>
                <input
                  id="quiz-email"
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value });
                    setStepError('');
                  }}
                  placeholder={t(lang, 'Optional email', 'ऐच्छिक इमेल')}
                  className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="quiz-housing" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                {t(lang, 'Housing & Living Condition', 'आवास तथा बसोबासको अवस्था')}
              </label>
              <select
                id="quiz-housing"
                value={form.housing_condition || 'own_safe'}
                onChange={(e) =>
                  setForm({ ...form, housing_condition: e.target.value as HousingCondition })
                }
                className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-medium focus:outline-none focus:ring-2 focus:ring-[#21866A]"
              >
                {HOUSING_CONDITION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {lang === 'ne' ? opt.ne : opt.en}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* STEP 3: Family & Marital Status */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quiz-family-size" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Total Family Size', 'परिवारको कुल सदस्य संख्या')}
                </label>
                <input
                  id="quiz-family-size"
                  type="number"
                  min={1}
                  max={40}
                  value={form.family_size ?? 1}
                  onChange={(e) => {
                    setForm({ ...form, family_size: Number(e.target.value) });
                    setStepError('');
                  }}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>

              <div>
                <label htmlFor="quiz-dependents" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                  {t(lang, 'Number of Dependent Family Members', 'तपाईंमा आश्रित परिवार सदस्य संख्या')}
                </label>
                <input
                  id="quiz-dependents"
                  type="number"
                  min={0}
                  max={30}
                  value={form.dependents_count ?? 0}
                  onChange={(e) =>
                    setForm({ ...form, dependents_count: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>
            </div>

            <div>
              <span className="block text-sm font-semibold text-[#123B32] mb-2">
                {t(lang, 'Marital Status *', 'वैवाहिक स्थिति *')}
              </span>
              <div className="grid grid-cols-1 gap-2.5">
                {MARITAL_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        marital_status: opt.value,
                        is_widow_or_widower: opt.value === 'widowed',
                      });
                      setStepError('');
                    }}
                    className={`min-h-[52px] px-4 py-3 rounded-xl border text-left font-semibold flex items-center justify-between gap-3 transition-colors ${
                      form.marital_status === opt.value
                        ? 'bg-[#DCEBE3]/70 border-[#21866A] text-[#123B32]'
                        : 'bg-white border-[#D9E2DC] text-[#26332E] hover:bg-[#F6F7F2]'
                    }`}
                  >
                    <span>{lang === 'ne' ? opt.ne : opt.en}</span>
                    {form.marital_status === opt.value && (
                      <Check className="w-5 h-5 text-[#21866A] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Household Members Builder */}
            <div className="p-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#123B32]">
                  {t(lang, 'Household Members (Optional)', 'परिवारका सदस्यहरू (ऐच्छिक)')}
                </h2>
                <span className="text-xs text-[#68766F]">
                  {t(
                    lang,
                    `${(form.household_members || []).length} added`,
                    `${toNepaliDigits((form.household_members || []).length)} जना थपिएको`
                  )}
                </span>
              </div>

              {(form.household_members || []).length > 0 && (
                <ul className="space-y-2">
                  {(form.household_members || []).map((m: HouseholdMember, idx: number) => (
                    <li
                      key={`${m.name}-${idx}`}
                      className="px-3 py-2 rounded-lg bg-white border border-[#D9E2DC] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-[#123B32] font-semibold">
                        {m.name} · {m.relationship}
                        {m.age !== null && m.age !== undefined ? ` (${m.age} yrs)` : ''}
                        {m.is_dependent ? ` · ${t(lang, 'Dependent', 'आश्रित')}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            household_members: (form.household_members || []).filter((_, i) => i !== idx),
                          })
                        }
                        aria-label={t(lang, 'Remove family member', 'सदस्य हटाउनुहोस्')}
                        className="p-1 text-[#9E3C2E] hover:bg-[#FDF2F0] rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <input
                  type="text"
                  value={memberDraft.name}
                  onChange={(e) => setMemberDraft({ ...memberDraft, name: e.target.value })}
                  placeholder={t(lang, 'Member name', 'सदस्यको नाम')}
                  className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
                />
                <input
                  type="text"
                  value={memberDraft.relationship}
                  onChange={(e) => setMemberDraft({ ...memberDraft, relationship: e.target.value })}
                  placeholder={t(lang, 'Relation (e.g. Son)', 'नाता (जस्तै: छोरा)')}
                  className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
                />
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={memberDraft.age}
                  onChange={(e) => setMemberDraft({ ...memberDraft, age: e.target.value })}
                  placeholder={t(lang, 'Age', 'उमेर')}
                  className="min-h-[42px] px-3 rounded-xl border border-[#D9E2DC] bg-white"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 font-medium text-[#123B32] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberDraft.is_dependent}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, is_dependent: e.target.checked })
                      }
                      className="accent-[#21866A]"
                    />
                    <span>{t(lang, 'Dependent', 'आश्रित')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!memberDraft.name.trim()) return;
                      const nextMember: HouseholdMember = {
                        name: memberDraft.name.trim(),
                        relationship: memberDraft.relationship.trim() || 'family_member',
                        age: memberDraft.age.trim() ? Number(memberDraft.age) : null,
                        is_dependent: memberDraft.is_dependent,
                      };
                      setForm({
                        ...form,
                        household_members: [...(form.household_members || []), nextMember],
                      });
                      setMemberDraft({ name: '', relationship: '', age: '', is_dependent: false });
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[#DCEBE3] text-[#123B32] font-bold hover:bg-[#C6D9CE] inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Add', 'थप्नुहोस्')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Employment & 21 Occupations + Conditional "Other" */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <label htmlFor="quiz-employment" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                {t(lang, 'Employment Status', 'रोजगारीको अवस्था')}
              </label>
              <select
                id="quiz-employment"
                value={form.employment_status || 'unemployed'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    employment_status: e.target.value as CitizenProfileInput['employment_status'],
                  })
                }
                className="w-full min-h-[50px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-medium focus:outline-none focus:ring-2 focus:ring-[#21866A]"
              >
                {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {lang === 'ne' ? opt.ne : opt.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="quiz-occupation" className="block text-sm font-semibold text-[#123B32] mb-1.5">
                {t(lang, 'Occupation (21 categories) *', 'मुख्य पेसा / काम *')}
              </label>
              <select
                id="quiz-occupation"
                value={form.occupation}
                onChange={(e) => {
                  const val = e.target.value as CitizenProfileInput['occupation'];
                  setForm({
                    ...form,
                    occupation: val,
                    occupation_other: val === 'other' ? form.occupation_other : '',
                  });
                  setStepError('');
                }}
                className="w-full min-h-[52px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-semibold focus:outline-none focus:ring-2 focus:ring-[#21866A]"
              >
                {OCCUPATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {lang === 'ne' ? opt.ne : opt.en}
                  </option>
                ))}
              </select>
            </div>

            {/* Conditional "Other" occupation input */}
            {form.occupation === 'other' && (
              <div className="p-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] space-y-2">
                <label
                  htmlFor="quiz-occupation-other"
                  className="block text-sm font-semibold text-[#123B32]"
                >
                  {t(lang, 'Please specify your occupation *', 'कृपया आफ्नो पेसा खुलाएर लेख्नुहोस् *')}
                </label>
                <input
                  id="quiz-occupation-other"
                  type="text"
                  value={form.occupation_other || ''}
                  onChange={(e) => {
                    setForm({ ...form, occupation_other: e.target.value });
                    setStepError('');
                  }}
                  placeholder={t(lang, 'Type your occupation here...', 'यहाँ आफ्नो काम लेख्नुहोस्...')}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                />
              </div>
            )}

            {/* Conditional other allowances question */}
            <div className="p-4 rounded-xl border border-[#D9E2DC] bg-white space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.receives_other_allowances)}
                  onChange={(e) =>
                    setForm({ ...form, receives_other_allowances: e.target.checked })
                  }
                  className="w-5 h-5 mt-0.5 accent-[#21866A] rounded shrink-0"
                />
                <span className="text-sm font-semibold text-[#123B32]">
                  {t(
                    lang,
                    'I already receive another government allowance or pension',
                    'म पहिले नै अर्को सरकारी भत्ता वा पेन्सन पाइरहेको छु'
                  )}
                </span>
              </label>

              {form.receives_other_allowances && (
                <div>
                  <label htmlFor="quiz-other-allowance-detail" className="block text-xs font-semibold text-[#68766F] mb-1">
                    {t(lang, 'Which allowance do you currently receive?', 'कुन भत्ता वा पेन्सन पाउनुहुन्छ?')}
                  </label>
                  <input
                    id="quiz-other-allowance-detail"
                    type="text"
                    value={form.other_allowances_detail || ''}
                    onChange={(e) => setForm({ ...form, other_allowances_detail: e.target.value })}
                    placeholder={t(lang, 'e.g. Former government pension / Ward grant', 'जस्तै: सरकारी पेन्सन / स्थानीय भत्ता')}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9E2DC] bg-[#F6F7F2] text-sm text-[#26332E]"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: Flexible Monthly Income (NO PRESET BUTTONS, 100-1,000,000 + "No income" toggle) */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl border border-[#D9E2DC] bg-[#F6F7F2] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="quiz-income" className="text-sm font-bold text-[#123B32]">
                  {t(lang, 'Your Individual Monthly Income (NPR) *', 'तपाईंको व्यक्तिगत मासिक आम्दानी (रु.) *')}
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#123B32] cursor-pointer">
                  <input
                    id="quiz-no-income"
                    type="checkbox"
                    checked={Boolean(form.no_income)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((prev) => ({
                        ...prev,
                        no_income: checked,
                        monthly_income: checked ? 0 : Number.NaN,
                      }));
                      if (checked) setIncomeText('');
                      setStepError('');
                    }}
                    className="w-5 h-5 accent-[#21866A] rounded"
                  />
                  <span>{t(lang, 'No income', 'आम्दानी छैन')}</span>
                </label>
              </div>

              {!form.no_income && (
                <div className="flex items-center gap-2">
                  <span className="min-h-[52px] px-4 rounded-xl bg-[#DCEBE3] text-[#123B32] font-bold inline-flex items-center shrink-0">
                    NPR
                  </span>
                  <input
                    id="quiz-income"
                    type="number"
                    min={MIN_POSITIVE_INCOME}
                    max={MAX_MONTHLY_INCOME}
                    step={1}
                    value={incomeText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIncomeText(val);
                      setForm((prev) => ({
                        ...prev,
                        monthly_income: val.trim() === '' ? Number.NaN : Number(val),
                      }));
                      setStepError('');
                    }}
                    placeholder={t(
                      lang,
                      'Enter whole amount (100 to 1,000,000, e.g. 1229)',
                      'रु. १०० देखि रु. १०,००,००० भित्रको अंक लेख्नुहोस् (जस्तै: 1229)'
                    )}
                    className="flex-1 min-w-0 min-h-[52px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] text-lg font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                  />
                </div>
              )}

              <p className="text-xs text-[#68766F]">
                {form.no_income
                  ? t(lang, 'Recorded as NPR 0 (No personal income).', 'व्यक्तिगत आम्दानी रु. ० को रूपमा राखियो।')
                  : t(
                      lang,
                      'Accepts any whole number between NPR 100 and NPR 1,000,000 (no fixed presets).',
                      'रु. १०० देखि रु. १०,००,००० सम्मको जुनसुकै पूर्ण अंक राख्न सकिन्छ।'
                    )}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#D9E2DC] bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="quiz-hh-income" className="text-sm font-bold text-[#123B32]">
                  {t(lang, 'Total Household Monthly Income (NPR)', 'परिवारको कुल मासिक आम्दानी (रु.)')}
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#123B32] cursor-pointer">
                  <input
                    id="quiz-hh-no-income"
                    type="checkbox"
                    checked={Boolean(form.household_no_income)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((prev) => ({
                        ...prev,
                        household_no_income: checked,
                        household_monthly_income: checked ? 0 : undefined,
                      }));
                      if (checked) setHouseholdIncomeText('');
                      setStepError('');
                    }}
                    className="w-5 h-5 accent-[#21866A] rounded"
                  />
                  <span>{t(lang, 'Household has no income', 'परिवारको आम्दानी छैन')}</span>
                </label>
              </div>

              {!form.household_no_income && (
                <div className="flex items-center gap-2">
                  <span className="min-h-[50px] px-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] text-[#123B32] font-bold inline-flex items-center shrink-0">
                    NPR
                  </span>
                  <input
                    id="quiz-hh-income"
                    type="number"
                    min={MIN_POSITIVE_INCOME}
                    max={MAX_MONTHLY_INCOME}
                    step={1}
                    value={householdIncomeText}
                    onChange={(e) => {
                      setHouseholdIncomeText(e.target.value);
                      setStepError('');
                    }}
                    placeholder={t(lang, 'Optional total household income (100–1,000,000)', 'ऐच्छिक कुल पारिवारिक आम्दानी')}
                    className="flex-1 min-w-0 min-h-[50px] px-4 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#21866A]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="quiz-financial-notes" className="block text-xs font-semibold text-[#68766F] mb-1">
                  {t(lang, 'Other Financial Circumstances (Optional)', 'अन्य आर्थिक अवस्था (ऐच्छिक)')}
                </label>
                <input
                  id="quiz-financial-notes"
                  type="text"
                  value={form.financial_notes || ''}
                  onChange={(e) => setForm({ ...form, financial_notes: e.target.value })}
                  placeholder={t(lang, 'e.g. Seasonal farming income only, high medical bills', 'जस्तै: मौसमी खेती मात्र, औषधि उपचार खर्च')}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D9E2DC] bg-[#F6F7F2] text-sm text-[#26332E]"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: Social & Official Categories */}
        {step === 5 && (
          <div className="space-y-5">
            <div>
              <span className="block text-sm font-semibold text-[#123B32] mb-2">
                {t(lang, 'Disability Status *', 'अपाङ्गता अवस्था *')}
              </span>
              <div className="grid grid-cols-1 gap-2.5">
                {DISABILITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, disability: opt.value });
                      setStepError('');
                    }}
                    className={`min-h-[52px] px-4 py-3 rounded-xl border text-left font-semibold flex items-center justify-between gap-3 transition-colors ${
                      form.disability === opt.value
                        ? 'bg-[#DCEBE3]/70 border-[#21866A] text-[#123B32]'
                        : 'bg-white border-[#D9E2DC] text-[#26332E] hover:bg-[#F6F7F2]'
                    }`}
                  >
                    <span>{lang === 'ne' ? opt.ne : opt.en}</span>
                    {form.disability === opt.value && (
                      <Check className="w-5 h-5 text-[#21866A] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {form.disability !== 'none' && (
              <div className="p-4 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="quiz-disability-cat" className="block text-xs font-semibold text-[#123B32] mb-1">
                      {t(lang, 'Disability Category', 'अपाङ्गताको प्रकार')}
                    </label>
                    <select
                      id="quiz-disability-cat"
                      value={form.disability_category || 'physical'}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          disability_category: e.target.value as DisabilityCategory,
                        })
                      }
                      className="w-full min-h-[46px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm font-medium text-[#123B32]"
                    >
                      {DISABILITY_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {lang === 'ne' ? opt.ne : opt.en}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="quiz-disability-card-color" className="block text-xs font-semibold text-[#123B32] mb-1">
                      {t(lang, 'Disability ID Card Color (if issued)', 'अपाङ्गता परिचयपत्रको रङ (छ भने)')}
                    </label>
                    <select
                      id="quiz-disability-card-color"
                      value={form.disability_card_color || 'none'}
                      onChange={(e) => {
                        const col = e.target.value as DisabilityCardColor;
                        setForm({
                          ...form,
                          disability_card_color: col,
                          has_disability_card: col !== 'none',
                        });
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-[#D9E2DC] bg-white text-sm font-medium text-[#123B32]"
                    >
                      {DISABILITY_CARD_COLORS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {lang === 'ne' ? opt.ne : opt.en}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-sm font-medium text-[#123B32] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.has_disability_card)}
                    onChange={(e) =>
                      setForm({ ...form, has_disability_card: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#21866A]"
                  />
                  <span>
                    {t(
                      lang,
                      'I already hold an official Municipality / District Disability Identity Card',
                      'मसँग नगरपालिका / जिल्लाबाट जारी आधिकारिक अपाङ्गता परिचयपत्र छ'
                    )}
                  </span>
                </label>
              </div>
            )}

            <div className="space-y-2.5">
              <span className="block text-sm font-semibold text-[#123B32]">
                {t(lang, 'Additional Official Categories (Check any that apply)', 'अन्य आधिकारिक योग्यता श्रेणी (लागू भएमा छान्नुहोस्)')}
              </span>

              <label className="flex items-center gap-3 p-3 rounded-xl border border-[#D9E2DC] bg-white cursor-pointer hover:bg-[#F6F7F2]">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_senior_citizen)}
                  onChange={(e) => setForm({ ...form, is_senior_citizen: e.target.checked })}
                  className="w-5 h-5 accent-[#21866A] rounded"
                />
                <span className="text-sm font-medium text-[#26332E]">
                  {t(lang, 'Senior Citizen (60+ years)', 'ज्येष्ठ नागरिक (६० वर्ष वा माथि)')}
                </span>
              </label>

              <label className="flex items-center gap-3 p-3 rounded-xl border border-[#D9E2DC] bg-white cursor-pointer hover:bg-[#F6F7F2]">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_widow_or_widower)}
                  onChange={(e) => setForm({ ...form, is_widow_or_widower: e.target.checked })}
                  className="w-5 h-5 accent-[#21866A] rounded"
                />
                <span className="text-sm font-medium text-[#26332E]">
                  {t(lang, 'Widow or Widower', 'विधवा वा विदुर')}
                </span>
              </label>

              {(form.gender === 'female' || form.gender === 'other') && (
                <label className="flex items-center gap-3 p-3 rounded-xl border border-[#D9E2DC] bg-white cursor-pointer hover:bg-[#F6F7F2]">
                  <input
                    type="checkbox"
                    checked={Boolean(form.is_single_woman)}
                    onChange={(e) => setForm({ ...form, is_single_woman: e.target.checked })}
                    className="w-5 h-5 accent-[#21866A] rounded"
                  />
                  <span className="text-sm font-medium text-[#26332E]">
                    {t(lang, 'Single Woman (living independently)', 'असहाय / एकल महिला')}
                  </span>
                </label>
              )}

              {(Number.isNaN(Number(ageText)) || Number(ageText) < 21 || form.is_orphan_or_vulnerable_child) && (
                <label className="flex items-center gap-3 p-3 rounded-xl border border-[#D9E2DC] bg-white cursor-pointer hover:bg-[#F6F7F2]">
                  <input
                    type="checkbox"
                    checked={Boolean(form.is_orphan_or_vulnerable_child)}
                    onChange={(e) =>
                      setForm({ ...form, is_orphan_or_vulnerable_child: e.target.checked })
                    }
                    className="w-5 h-5 accent-[#21866A] rounded"
                  />
                  <span className="text-sm font-medium text-[#26332E]">
                    {t(lang, 'Orphan or Vulnerable Child (under 18)', 'अनाथ वा जोखिममा रहेका बालबालिका (१८ वर्षमुनि)')}
                  </span>
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quiz-other-cat" className="block text-xs font-semibold text-[#68766F] mb-1">
                  {t(lang, 'Other Recognized Category (Optional)', 'अन्य कानूनी श्रेणी (ऐच्छिक)')}
                </label>
                <input
                  id="quiz-other-cat"
                  type="text"
                  value={form.other_eligibility_category || ''}
                  onChange={(e) => setForm({ ...form, other_eligibility_category: e.target.value })}
                  placeholder={t(lang, 'e.g. Endangered community', 'जस्तै: लोपोन्मुख समुदाय')}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-sm text-[#26332E]"
                />
              </div>

              <div>
                <label htmlFor="quiz-citizenship-no" className="block text-xs font-semibold text-[#68766F] mb-1">
                  {t(lang, 'Citizenship / NID No. (Optional, encrypted)', 'नागरिकता नं. (ऐच्छिक, गोप्य सुरक्षित)')}
                </label>
                <input
                  id="quiz-citizenship-no"
                  type="text"
                  value={form.citizenship_number || ''}
                  onChange={(e) => setForm({ ...form, citizenship_number: e.target.value })}
                  placeholder={t(lang, 'Stored encrypted if entered', 'राखेमा गोप्य रूपमा सुरक्षित हुन्छ')}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D9E2DC] bg-white text-sm text-[#26332E]"
                />
              </div>
            </div>
          </div>
        )}

        {voiceNote && (
          <p className="text-sm text-[#123B32] bg-[#F5D58D]/40 border border-[#E8B65C] rounded-xl p-3 font-medium">
            {voiceNote}
          </p>
        )}

        {stepError && (
          <p
            role="alert"
            className="text-sm text-[#9E3C2E] bg-[#FDF2F0] border border-[#C75B4B]/50 rounded-xl p-3.5 font-medium"
          >
            {stepError}
          </p>
        )}

        {submitError && (
          <p
            role="alert"
            className="text-sm text-[#9E3C2E] bg-[#FDF2F0] border border-[#C75B4B]/50 rounded-xl p-3.5 font-medium"
          >
            {submitError}
          </p>
        )}

        {/* Navigation Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-[#E6ECE7]">
          <button
            key="prev-step-btn"
            type="button"
            onClick={handleBack}
            disabled={step === 0}
            className="min-h-[50px] px-5 rounded-xl border border-[#D9E2DC] bg-white text-[#123B32] font-semibold hover:bg-[#F6F7F2] disabled:opacity-40 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'Back', 'पछाडि')}</span>
          </button>

          {step < TOTAL_STEPS - 1 ? (
            <button
              key="next-step-btn"
              type="button"
              onClick={handleNext}
              className="min-h-[52px] px-7 haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2"
            >
              <span>{t(lang, 'Next Step', 'अर्को चरण')}</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </button>
          ) : (
            <button
              key="submit-quiz-btn"
              type="submit"
              disabled={saving}
              className="min-h-[54px] px-7 haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5 shrink-0" />
              <span>
                {saving
                  ? t(lang, 'Evaluating Eligibility...', 'योग्यता जाँच हुँदैछ...')
                  : t(lang, 'See My Recommended Allowances', 'मेरो सिफारिस नतिजा हेर्नुहोस्')}
              </span>
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
