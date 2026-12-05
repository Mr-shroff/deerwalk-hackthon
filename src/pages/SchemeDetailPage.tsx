import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileDown,
  MapPin,
  Phone,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { GroundedChatPanel } from '../components/GroundedChatPanel';
import { useApp } from '../context/AppContext';
import {
  BENEFIT_PERIOD_LABELS,
  CATEGORY_LABELS,
  GOVERNMENT_LEVEL_LABELS,
  t,
} from '../shared/i18n';
import { computeDaysUntilRenewal, evaluateScheme, formatNpr, toNepaliDigits } from '../shared/rulesEngine';
import type { CitizenProfile, DistrictOffice, SchemeMatchResult } from '../shared/types';

export function SchemeDetailPage() {
  const { schemeId } = useParams<{ schemeId: string }>();
  const [searchParams] = useSearchParams();
  const profileId = searchParams.get('profile_id');

  const { lang, schemes, offices, dataLoading, speak, apiFetch } = useApp();
  const scheme = schemes.find((s) => s.id === schemeId) || null;

  const [profile, setProfile] = useState<CitizenProfile | null>(null);
  const [explanation, setExplanation] = useState<string>('');
  const [explainerLoading, setExplainerLoading] = useState<boolean>(true);
  const [checkedDocs, setCheckedDocs] = useState<Record<number, boolean>>({});
  const [showGrievance, setShowGrievance] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');

  useEffect(() => {
    setCheckedDocs({});
    setShowGrievance(false);
    setApplyError('');
  }, [schemeId]);

  useEffect(() => {
    if (!scheme) return;
    let active = true;

    async function loadDetail() {
      setExplainerLoading(true);
      let loadedProfile: CitizenProfile | null = null;

      if (profileId) {
        try {
          const pRes = await apiFetch(`/api/profiles/${encodeURIComponent(profileId)}`);
          if (pRes.ok) {
            const pData = await pRes.json();
            loadedProfile = pData.profile;
          }
        } catch {
          // ignore offline
        }
      }

      if (active) setProfile(loadedProfile);

      try {
        const aiRes = await apiFetch('/api/ai/explain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: loadedProfile?.id ?? null,
            schemeId: scheme!.id,
            lang,
          }),
        });
        if (aiRes.ok && active) {
          const aiData = await aiRes.json();
          setExplanation(aiData.explanation);
        }
      } catch {
        if (active && scheme) {
          setExplanation(scheme.description[lang]);
        }
      } finally {
        if (active) setExplainerLoading(false);
      }
    }

    loadDetail();
    return () => {
      active = false;
    };
  }, [scheme, profileId, lang, apiFetch]);

  if (dataLoading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-56 bg-[#DCEBE3]/70 rounded-2xl animate-pulse" />
      </main>
    );
  }

  if (!scheme) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="haq-card rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Scheme Not Found', 'योजना भेटिएन')}
          </h1>
          <Link
            to="/schemes"
            className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center hover:opacity-95 transition-opacity"
          >
            {t(lang, 'Browse All Schemes', 'सबै योजना हेर्नुहोस्')}
          </Link>
        </div>
      </main>
    );
  }

  const match: SchemeMatchResult | null = profile ? evaluateScheme(profile, scheme) : null;
  const annualValue = match
    ? match.annualValue
    : scheme.benefit_period === 'monthly'
    ? scheme.benefit_amount * 12
    : scheme.benefit_amount;

  const districtOffice: DistrictOffice | null = profile
    ? offices.find((o) => o.district.toLowerCase() === profile.district.toLowerCase()) ||
      offices[0] ||
      null
    : offices[0] || null;

  const appliedRecord = profile?.appliedSchemes.find((a) => a.schemeId === scheme.id) || null;
  const renewalDays = appliedRecord
    ? computeDaysUntilRenewal(appliedRecord.appliedDate, scheme.benefit_period)
    : null;

  const handleMarkApplied = async () => {
    if (!profile) return;
    setApplying(true);
    setApplyError('');
    try {
      const res = await apiFetch(`/api/profiles/${encodeURIComponent(profile.id)}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schemeId: scheme.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApplyError(
          data.error || t(lang, 'Could not update status.', 'स्थिति अद्यावधिक गर्न सकिएन।')
        );
        return;
      }
      setProfile(data.profile);
    } catch {
      setApplyError(t(lang, 'Network error saving status.', 'नेटवर्क समस्या भयो।'));
    } finally {
      setApplying(false);
    }
  };

  const handleUnmarkApplied = async () => {
    if (!profile) return;
    setApplying(true);
    setApplyError('');
    try {
      const res = await apiFetch(
        `/api/profiles/${encodeURIComponent(profile.id)}/apply/${encodeURIComponent(scheme.id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        setApplyError(
          data.error || t(lang, 'Could not undo applied status.', 'आवेदन स्थिति हटाउन सकिएन।')
        );
        return;
      }
      setProfile(data.profile);
    } catch {
      setApplyError(t(lang, 'Network error updating status.', 'नेटवर्क समस्या भयो।'));
    } finally {
      setApplying(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12 space-y-8">
      <div>
        <Link
          to={profile ? `/results/${profile.id}` : '/schemes'}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#123B32] hover:text-[#21866A] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>
            {profile
              ? t(lang, 'Back to Your Results', 'नतिजामा फर्कनुहोस्')
              : t(lang, 'Back to All Schemes', 'सबै योजनामा फर्कनुहोस्')}
          </span>
        </Link>
      </div>

      {/* Header & Plain-Language Explainer */}
      <section className="haq-card haq-enter rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#68766F]">
            <span>
              {CATEGORY_LABELS[scheme.category][lang]} ·{' '}
              {GOVERNMENT_LEVEL_LABELS[scheme.government_level][lang]} · {scheme.form_name}
            </span>
            {!scheme.is_verified && (
              <span className="px-2 py-0.5 rounded bg-[#FEF9EC] border border-[#E8B65C] text-[#7A520E]">
                {t(
                  lang,
                  'Unverified local/provincial program — confirm with Ward Office',
                  'स्थानीय वा प्रदेश योजना — वडा कार्यालयमा पुष्टि गर्नुहोस्'
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => speak(`${scheme.name[lang]}. ${explanation}`)}
            className="min-h-[42px] px-4 py-1.5 rounded-xl bg-[#DCEBE3]/70 hover:bg-[#DCEBE3] text-sm font-semibold text-[#123B32] inline-flex items-center gap-1.5 transition-colors"
          >
            <Volume2 className="w-4 h-4 text-[#21866A]" />
            <span>{t(lang, 'Listen', 'सुन्नुहोस्')}</span>
          </button>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-[#123B32] leading-snug">
          {scheme.name[lang]}
        </h1>
        <p className="text-xs text-[#68766F]">
          {t(lang, 'Official Source:', 'आधिकारिक स्रोत:')} {scheme.official_source} ·{' '}
          {t(lang, 'Last verified:', 'अन्तिम अद्यावधिक:')} {scheme.last_verified_date}
          {scheme.effective_date
            ? ` · ${t(lang, 'Effective:', 'लागू मिति:')} ${scheme.effective_date}`
            : ''}
        </p>

        {/* 5.1 Plain-Language Explainer */}
        <div className="bg-[#F6F7F2] border border-[#D9E2DC] rounded-xl p-4 sm:p-5">
          {explainerLoading ? (
            <div className="h-12 bg-[#DCEBE3]/70 rounded animate-pulse" />
          ) : (
            <p className="text-[#26332E] leading-relaxed">{explanation}</p>
          )}
        </div>

        {/* 5.2 Benefit Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="bg-[#DCEBE3] border border-[#B5D3C2] rounded-xl p-4">
            <p className="text-xs font-semibold text-[#123B32]">
              {t(lang, 'Annual Value', 'वार्षिक कुल रकम')}
            </p>
            <p className="text-2xl font-bold text-[#123B32] tabular-nums mt-1">
              {formatNpr(annualValue, lang)}
            </p>
          </div>
          <div className="bg-[#F6F7F2] border border-[#D9E2DC] rounded-xl p-4">
            <p className="text-xs font-semibold text-[#68766F]">
              {t(lang, 'Payout Amount', 'किस्ता रकम')}
            </p>
            <p className="text-lg font-bold text-[#123B32] tabular-nums mt-1">
              {formatNpr(scheme.benefit_amount, lang)} ({BENEFIT_PERIOD_LABELS[scheme.benefit_period][lang]})
            </p>
          </div>
          <div className="bg-[#F6F7F2] border border-[#D9E2DC] rounded-xl p-4">
            <p className="text-xs font-semibold text-[#68766F]">
              {t(lang, 'Duration', 'अवधि')}
            </p>
            <p className="text-sm font-semibold text-[#26332E] mt-1">{scheme.duration[lang]}</p>
          </div>
        </div>

        {scheme.processing_info && (
          <div className="p-3.5 rounded-xl bg-[#FEF9EC] border border-[#E8B65C]/60 text-xs text-[#26332E]">
            <strong className="text-[#123B32]">
              {t(lang, 'Processing & Verification Timeline:', 'प्रक्रिया र प्रमाणीकरण समय:')}
            </strong>{' '}
            {scheme.processing_info[lang]}
          </div>
        )}

        {/* 5.5 Pre-filled PDF Download + 5.8 Mark as Applied */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          {profile ? (
            <>
              <a
                href={`/api/profiles/${encodeURIComponent(profile.id)}/schemes/${encodeURIComponent(
                  scheme.id
                )}/pdf`}
                className="flex-1 min-h-[54px] px-6 py-3 haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 text-center"
              >
                <FileDown className="w-5 h-5 shrink-0" />
                <span>
                  {t(lang, 'Get Pre-Filled Form (PDF)', 'भरिएको फारम डाउनलोड गर्नुहोस् (PDF)')}
                </span>
              </a>

              {appliedRecord ? (
                <div className="min-h-[54px] px-4 py-2.5 bg-[#DCEBE3] border border-[#21866A] text-[#123B32] font-semibold rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-[#21866A] shrink-0" />
                    <span>
                      {t(
                        lang,
                        `Applied (${appliedRecord.appliedDate}) · Renews in ${renewalDays} days`,
                        `आवेदन भयो (${toNepaliDigits(appliedRecord.appliedDate)}) · ${toNepaliDigits(renewalDays ?? 0)} दिनमा नवीकरण`
                      )}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={applying}
                    onClick={handleUnmarkApplied}
                    aria-label={t(lang, 'Undo applied status', 'आवेदन स्थिति हटाउनुहोस्')}
                    className="min-h-[38px] px-3 py-1 text-xs font-semibold rounded-lg border border-[#21866A]/40 bg-white text-[#123B32] hover:bg-[#F6F7F2] disabled:opacity-50 inline-flex items-center gap-1 shrink-0 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t(lang, 'Undo', 'हटाउनुहोस्')}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={applying}
                  onClick={handleMarkApplied}
                  className="min-h-[54px] px-5 py-3 border border-[#D9E2DC] bg-white text-[#123B32] font-semibold rounded-xl hover:bg-[#F6F7F2] transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                >
                  <CalendarClock className="w-5 h-5 text-[#21866A]" />
                  <span>{t(lang, 'Mark as Applied', 'आवेदन गरिसकेँ')}</span>
                </button>
              )}
            </>
          ) : (
            <Link
              to="/quiz"
              className="w-full min-h-[54px] px-6 py-3 haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 text-center"
            >
              <span>
                {t(
                  lang,
                  'Answer 8 Questions to Pre-Fill Your PDF Form',
                  'भरिएको PDF फारम निकाल्न ८ प्रश्नको उत्तर दिनुहोस्'
                )}
              </span>
            </Link>
          )}
        </div>

        {applyError && (
          <p role="alert" className="text-sm text-[#9E3C2E] font-medium">
            {applyError}
          </p>
        )}
      </section>

      {/* 5.3 Document Checklist + 5.4 Application Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="haq-card rounded-2xl p-6 space-y-4">
          <h2 className="text-xl font-bold text-[#123B32]">
            {t(lang, 'Documents to Bring', 'साथमा लानुपर्ने कागजातहरू')}
          </h2>
          <p className="text-sm text-[#68766F]">
            {t(
              lang,
              'Tick off each document as you gather it:',
              'तयार भएका कागजातमा टिक लगाउनुहोस्:'
            )}
          </p>
          <ul className="space-y-2.5">
            {scheme.documents[lang].map((docText, idx) => (
              <li key={idx}>
                <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl hover:bg-[#F6F7F2] transition-colors">
                  <input
                    type="checkbox"
                    checked={Boolean(checkedDocs[idx])}
                    onChange={(e) =>
                      setCheckedDocs((prev) => ({ ...prev, [idx]: e.target.checked }))
                    }
                    className="w-5 h-5 mt-0.5 accent-[#21866A] rounded shrink-0"
                  />
                  <span
                    className={`text-sm leading-relaxed ${
                      checkedDocs[idx] ? 'line-through text-[#68766F]' : 'text-[#26332E]'
                    }`}
                  >
                    {docText}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className="haq-card rounded-2xl p-6 space-y-4">
          <h2 className="text-xl font-bold text-[#123B32]">
            {t(lang, 'Step-by-Step Instructions', 'आवेदन दिने तरिका')}
          </h2>
          <ol className="space-y-3.5">
            {scheme.application_steps[lang].map((stepText, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-[#123B32] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {lang === 'ne' ? toNepaliDigits(idx + 1) : idx + 1}
                </span>
                <span className="text-sm text-[#26332E] leading-relaxed">{stepText}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* 5.6 Office Locator & 5.7 Helpline */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {districtOffice && (
          <section className="haq-card rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#68766F]">
              <MapPin className="w-4 h-4 text-[#21866A] shrink-0" />
              <span>
                {t(
                  lang,
                  `Where to Submit (${districtOffice.district})`,
                  `बुझाउने कार्यालय (${districtOffice.districtNe})`
                )}
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#123B32]">{districtOffice.officeName[lang]}</h3>
            <p className="text-sm text-[#26332E]">{districtOffice.address[lang]}</p>
            <p className="text-sm text-[#68766F]">{districtOffice.hours[lang]}</p>
            <p className="text-sm font-semibold text-[#123B32] tabular-nums">
              {t(lang, 'Phone:', 'फोन:')} {districtOffice.phone}
            </p>
            <a
              href={districtOffice.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#21866A] hover:text-[#123B32] hover:underline pt-1"
            >
              <span>{t(lang, 'View Office on Google Maps', 'गुगल नक्सामा बाटो हेर्नुहोस्')}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </section>
        )}

        <section className="haq-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#68766F]">
            <Phone className="w-4 h-4 text-[#21866A] shrink-0" />
            <span>{t(lang, 'Official Helpline & Verification', 'आधिकारिक हेल्पलाइन')}</span>
          </div>
          <div>
            <p className="text-sm text-[#68766F]">
              {t(
                lang,
                'Call this toll-free/government number if you get stuck:',
                'कुनै समस्या परेमा यहाँ फोन गर्नुहोस्:'
              )}
            </p>
            <p className="text-3xl font-bold text-[#123B32] tabular-nums mt-1">{scheme.helpline}</p>
          </div>
          <div className="pt-3 border-t border-[#E6ECE7]">
            <a
              href={scheme.official_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#123B32] hover:text-[#21866A] transition-colors"
            >
              <span>{t(lang, 'Official Government Portal', 'सरकारी आधिकारिक वेबसाइट')}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </section>
      </div>

      {/* 8.1 What if I'm denied? */}
      <section className="haq-card rounded-2xl overflow-hidden">
        <button
          type="button"
          aria-expanded={showGrievance}
          onClick={() => setShowGrievance(!showGrievance)}
          className="w-full min-h-[58px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F6F7F2] transition-colors"
        >
          <span className="inline-flex items-center gap-2.5 font-bold text-[#123B32]">
            <AlertCircle className="w-5 h-5 text-[#B57B1B] shrink-0" />
            <span>
              {t(
                lang,
                'What if my application is denied?',
                'यदि मेरो निवेदन अस्वीकृत भयो भने के गर्ने?'
              )}
            </span>
          </span>
          <span className="text-sm font-semibold text-[#21866A] whitespace-nowrap shrink-0">
            {showGrievance
              ? t(lang, 'Hide', 'लुकाउनुहोस्')
              : t(lang, 'See Appeal Steps', 'पुनरावेदन तरिका')}
          </span>
        </button>
        {showGrievance && (
          <div className="px-6 pb-6 pt-3 border-t border-[#E6ECE7] space-y-2">
            <ol className="list-decimal list-inside space-y-2 text-sm text-[#26332E] leading-relaxed">
              {scheme.grievance_steps[lang].map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Module 6 Grounded Q&A */}
      <GroundedChatPanel schemeId={scheme.id} />
    </main>
  );
}
