import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Columns3,
  Copy,
  Edit3,
  FileDown,
  FileUp,
  ShieldAlert,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { GroundedChatPanel } from '../components/GroundedChatPanel';
import { useApp } from '../context/AppContext';
import {
  CATEGORY_LABELS,
  GOVERNMENT_LEVEL_LABELS,
  getDistrictLabel,
  t,
} from '../shared/i18n';
import {
  checkSchemeSelectionCompatibility,
  formatNpr,
  toNepaliDigits,
} from '../shared/rulesEngine';
import type {
  CitizenProfile,
  DistrictOffice,
  EligibilitySummary,
  SchemeMatchResult,
} from '../shared/types';

export function ResultsPage() {
  const { profileId } = useParams<{ profileId: string }>();
  const navigate = useNavigate();
  const { lang, schemes, speak, apiFetch } = useApp();

  const [profile, setProfile] = useState<CitizenProfile | null>(null);
  const [summary, setSummary] = useState<EligibilitySummary | null>(null);
  const [office, setOffice] = useState<DistrictOffice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showUnmatched, setShowUnmatched] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiFetch(`/api/profiles/${encodeURIComponent(profileId || 'kamala')}`);
        const data = await res.json();
        if (!res.ok) {
          if (active) setError(data.error || 'Could not load results.');
          return;
        }
        if (active) {
          setProfile(data.profile);
          setSummary(data.summary);
          setOffice(data.office || null);

          // Pre-select saved selections or top compatible eligible scheme(s)
          const savedSel: string[] = data.profile?.selectedSchemes || [];
          if (savedSel.length > 0) {
            setSelectedIds(savedSel);
          } else if (data.summary?.matched?.length > 0) {
            // Auto-select compatible eligible schemes cleanly without violating mutual exclusivity
            const autoIds: string[] = [];
            for (const m of data.summary.matched as SchemeMatchResult[]) {
              const candidate = [...autoIds, m.scheme.id];
              if (checkSchemeSelectionCompatibility(candidate, schemes.length ? schemes : data.summary.all.map((x: SchemeMatchResult) => x.scheme), lang).valid) {
                autoIds.push(m.scheme.id);
              }
            }
            setSelectedIds(autoIds);
          }

          try {
            window.localStorage.setItem(
              `haq_last_results_${data.profile.id}`,
              JSON.stringify(data)
            );
          } catch {
            // ignore storage errors
          }
        }
      } catch {
        try {
          const cached = window.localStorage.getItem(`haq_last_results_${profileId}`);
          if (cached && active) {
            const parsed = JSON.parse(cached);
            setProfile(parsed.profile);
            setSummary(parsed.summary);
            setOffice(parsed.office || null);
            return;
          }
        } catch {
          // ignore
        }
        if (active) {
          setError(t(lang, 'Could not load eligibility results.', 'नतिजा लोड गर्न सकिएन।'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profileId, apiFetch, lang]);

  const activeSchemesList = useMemo(() => {
    if (schemes.length > 0) return schemes;
    return summary ? summary.all.map((m) => m.scheme) : [];
  }, [schemes, summary]);

  const compatibility = useMemo(
    () => checkSchemeSelectionCompatibility(selectedIds, activeSchemesList, lang),
    [selectedIds, activeSchemesList, lang]
  );

  const selectedAnnualEstimate = useMemo(() => {
    if (!summary) return 0;
    return summary.all
      .filter((item) => selectedIds.includes(item.scheme.id))
      .reduce((sum, item) => sum + item.annualValue, 0);
  }, [summary, selectedIds]);

  const toggleSchemeSelection = (schemeId: string) => {
    setConfirmError('');
    setSelectedIds((prev) =>
      prev.includes(schemeId) ? prev.filter((id) => id !== schemeId) : [...prev, schemeId]
    );
  };

  const handleConfirmSelection = async () => {
    if (!profile) return;
    setConfirmError('');
    if (selectedIds.length === 0) {
      setConfirmError(
        t(
          lang,
          'Please select at least one allowance checkbox above before confirming.',
          'कृपया पुष्टि गर्नुअघि माथि कम्तीमा एउटा योजना छान्नुहोस्।'
        )
      );
      return;
    }
    if (!compatibility.valid) {
      setConfirmError(compatibility.conflicts[0].message);
      return;
    }

    setConfirming(true);
    try {
      const res = await apiFetch(
        `/api/profiles/${encodeURIComponent(profile.id)}/confirm-schemes`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schemeIds: selectedIds, lang }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setConfirmError(
          data.error || t(lang, 'Could not confirm selected allowances.', 'छनोट सुरक्षित गर्न सकिएन।')
        );
        return;
      }
      navigate(`/apply/${encodeURIComponent(profile.id)}`);
    } catch {
      setConfirmError(t(lang, 'Network error while confirming.', 'नेटवर्क समस्या भयो।'));
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="h-44 bg-[#DCEBE3] rounded-3xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-48 bg-[#DCEBE3]/60 rounded-2xl animate-pulse" />
          <div className="h-48 bg-[#DCEBE3]/60 rounded-2xl animate-pulse" />
        </div>
      </main>
    );
  }

  if (error || !profile || !summary) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="haq-card rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#123B32]">
            {t(lang, 'Profile Not Found', 'विवरण भेटिएन')}
          </h1>
          <p className="text-[#68766F]">{error}</p>
          <Link
            to="/quiz"
            className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl inline-flex items-center hover:opacity-95 transition-opacity"
          >
            {t(lang, 'Start Eligibility Check', 'नयाँ योग्यता जाँच सुरु गर्नुहोस्')}
          </Link>
        </div>
      </main>
    );
  }

  const headlineText =
    lang === 'ne'
      ? `तपाईं ${toNepaliDigits(summary.qualifiedCount)} योजनाका लागि योग्य हुनुहुन्छ — वार्षिक ${formatNpr(summary.totalAnnualValue, 'ne')} बराबर`
      : `You qualify for ${summary.qualifiedCount} schemes worth ${formatNpr(summary.totalAnnualValue, 'en')}/year`;

  const handleReadAloud = () => {
    const schemeLines = [...summary.matched, ...summary.potential]
      .map(
        (m) =>
          `${m.scheme.name[lang]}: ${m.tierLabel[lang]}. ${formatNpr(m.annualValue, lang)} प्रति वर्ष। ${m.reasons[lang][0] || ''}`
      )
      .join(' ');
    speak(`${headlineText}. ${schemeLines}`);
  };

  const handleCopyShareLink = async () => {
    const url = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
        return;
      }
    } catch {
      // fallback
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedLink(ok);
      if (ok) setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  const appliedIds = new Set(profile.appliedSchemes.map((a) => a.schemeId));
  const displayAge = lang === 'ne' ? toNepaliDigits(profile.age) : profile.age;
  const displayDistrict = getDistrictLabel(profile.district, lang);

  const renderSchemeCard = (item: SchemeMatchResult, variant: 'eligible' | 'potential') => {
    const isChecked = selectedIds.includes(item.scheme.id);
    const isApplied = appliedIds.has(item.scheme.id);
    const isGreen = variant === 'eligible';

    return (
      <article
        key={item.scheme.id}
        data-tier={item.tier}
        className={`haq-card haq-enter rounded-2xl p-6 flex flex-col justify-between gap-5 border-2 transition-colors ${
          isChecked
            ? 'border-[#21866A] bg-white'
            : isGreen
            ? 'border-[#B5D3C2]'
            : 'border-[#E8B65C]'
        }`}
      >
        <div className="space-y-3">
          {/* Tier status & metadata */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                isGreen ? 'text-[#21866A]' : 'text-[#9E660D]'
              }`}
            >
              {isGreen ? (
                <CheckCircle2 className="w-4 h-4 text-[#21866A] shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#E8B65C] shrink-0" />
              )}
              <span>{item.tierLabel[lang]}</span>
            </span>

            <span className="text-xs font-semibold text-[#68766F]">
              {GOVERNMENT_LEVEL_LABELS[item.scheme.government_level][lang]} ·{' '}
              {CATEGORY_LABELS[item.scheme.category][lang]}
            </span>
          </div>

          <h3 className="text-xl font-bold text-[#123B32] leading-snug">
            {item.scheme.name[lang]}
          </h3>

          <p className="text-2xl font-bold text-[#21866A] tabular-nums">
            {formatNpr(item.annualValue, lang)}
            <span className="text-sm font-medium text-[#68766F]">
              {t(lang, ' / year (estimated)', ' / वर्ष (अनुमानित)')}
            </span>
          </p>

          <p className="text-sm text-[#26332E] leading-relaxed">
            <span className="font-semibold text-[#123B32]">
              {isGreen
                ? t(
                    lang,
                    'Based on the information you provided, this scheme appears suitable for you.',
                    'तपाईंले दिनुभएको विवरणका आधारमा यो योजना तपाईंका लागि उपयुक्त देखिन्छ।'
                  )
                : t(
                    lang,
                    'This scheme may be suitable if local ward criteria are verified.',
                    'स्थानीय वडा मापदण्ड पुष्टि भएमा यो योजना तपाईंका लागि उपयुक्त हुन सक्छ।'
                  )}
            </span>{' '}
            {item.reasons[lang][0] || item.scheme.description[lang]}
          </p>

          {item.scheme.documents[lang].length > 0 && (
            <div className="p-3 rounded-xl bg-[#F6F7F2] border border-[#E6ECE7] text-xs text-[#26332E] space-y-1">
              <p className="font-bold text-[#123B32]">
                {t(lang, 'Required Documents:', 'चाहिने मुख्य कागजात:')}
              </p>
              <p>{item.scheme.documents[lang].slice(0, 3).join(' · ')}</p>
            </div>
          )}

          {!item.scheme.is_verified && (
            <p className="text-xs font-medium text-[#9E660D] bg-[#FEF9EC] border border-[#E8B65C]/60 rounded-lg px-3 py-2">
              {t(
                lang,
                'Unverified local/provincial notice: Confirm active status with your local Ward office before applying.',
                'स्थानीय/प्रदेश स्तरको अपुष्ट विवरण: आवेदन अघि वडा कार्यालयमा कार्यक्रम चालु भए/नभएको पुष्टि गर्नुहोस्।'
              )}
            </p>
          )}

          {item.potentialNotes[lang].length > 0 && (
            <p className="text-xs text-[#68766F] leading-relaxed">
              {item.potentialNotes[lang][0]}
            </p>
          )}

          <p className="text-xs text-[#68766F]">
            {t(lang, 'Source:', 'स्रोत:')} {item.scheme.official_source} ·{' '}
            {t(lang, 'Verified:', 'अद्यावधिक:')} {item.scheme.last_verified_date}
            {item.scheme.effective_date
              ? ` · ${t(lang, 'Effective:', 'लागू:')} ${item.scheme.effective_date}`
              : ''}
          </p>
          {item.scheme.processing_info && (
            <p className="text-xs text-[#68766F]">{item.scheme.processing_info[lang]}</p>
          )}

          {isApplied && (
            <p className="text-xs font-semibold text-[#123B32] inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#21866A]" />
              <span>{t(lang, 'Marked as Applied', 'आवेदन गरिएको')}</span>
            </p>
          )}
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E6ECE7]">
          {/* Selection Checkbox */}
          <label className="flex items-center gap-3 p-3 rounded-xl bg-[#F6F7F2] border border-[#D9E2DC] cursor-pointer hover:bg-[#DCEBE3]/50 transition-colors">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => toggleSchemeSelection(item.scheme.id)}
              className="w-5 h-5 accent-[#21866A] rounded shrink-0"
            />
            <span className="text-sm font-bold text-[#123B32]">
              {isChecked
                ? t(lang, 'Selected to Apply', 'आवेदनका लागि छानिएको')
                : t(lang, 'Select this Allowance to Apply', 'यो भत्ता आवेदन गर्न छान्नुहोस्')}
            </span>
          </label>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <Link
              to={`/schemes/${item.scheme.id}?profile_id=${profile.id}`}
              className="flex-1 min-w-[160px] min-h-[44px] px-4 py-2 border border-[#D9E2DC] bg-white text-[#123B32] text-sm font-semibold rounded-xl hover:bg-[#F6F7F2] transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <span>{t(lang, 'Details & Steps', 'विवरण हेर्नुहोस्')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
            <a
              href={`/api/profiles/${encodeURIComponent(profile.id)}/schemes/${encodeURIComponent(
                item.scheme.id
              )}/pdf`}
              aria-label={t(
                lang,
                `Download PDF for ${item.scheme.name.en}`,
                `${item.scheme.name.ne} को PDF डाउनलोड`
              )}
              className="min-h-[44px] px-4 py-2 border border-[#D9E2DC] bg-white text-[#123B32] text-sm font-semibold rounded-xl hover:bg-[#F6F7F2] transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <FileDown className="w-4 h-4 text-[#21866A]" />
              <span>PDF</span>
            </a>
          </div>
        </div>
      </article>
    );
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12 space-y-10">
      {/* Hero Summary */}
      <section className="haq-gradient-primary text-white rounded-3xl p-6 sm:p-10 space-y-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#DCEBE3]">
          <span className="font-medium">
            {profile.name} · {displayAge} {t(lang, 'yrs', 'वर्ष')} · {displayDistrict}
          </span>
          <Link
            to={`/quiz?profile_id=${profile.id}`}
            className="inline-flex items-center gap-1.5 font-semibold text-[#F5D58D] hover:underline"
          >
            <Edit3 className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'Edit My Answers', 'मेरो उत्तर सच्याउनुहोस्')}</span>
          </Link>
        </div>

        <h1
          style={{ textWrap: 'balance' }}
          className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight tabular-nums leading-snug text-white"
        >
          {headlineText}
        </h1>

        <p className="text-[#DCEBE3] max-w-3xl leading-relaxed">
          {t(
            lang,
            'These recommendations come from deterministic eligibility rules. Official government approval occurs only after document verification by an authorized officer.',
            'यो नतिजा आधिकारिक मापदण्डको जाँचमा आधारित छ। कागजात प्रमाणीकरणपछि मात्र आधिकारिक स्वीकृति प्रदान गरिन्छ।'
          )}
        </p>

        <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={handleReadAloud}
            className="min-h-[48px] px-5 py-2.5 haq-gradient-gold text-[#123B32] font-bold rounded-xl hover:brightness-95 transition-all inline-flex items-center justify-center gap-2"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'Read Results Aloud', 'नतिजा सुन्नुहोस्')}</span>
          </button>

          <a
            href={`/api/profiles/${encodeURIComponent(profile.id)}/summary-pdf`}
            className="min-h-[48px] px-5 py-2.5 bg-white/15 border border-white/30 text-white font-semibold rounded-xl hover:bg-white/25 transition-colors inline-flex items-center justify-center gap-2"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>{t(lang, 'Download Family Summary PDF', 'परिवार सारांश PDF डाउनलोड')}</span>
          </a>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="min-h-[48px] px-5 py-2.5 bg-white/15 border border-white/30 text-white font-semibold rounded-xl hover:bg-white/25 transition-colors inline-flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4 shrink-0" />
            <span>
              {copiedLink
                ? t(lang, 'Link Copied!', 'लिङ्क कपी भयो!')
                : t(lang, 'Share Results Link', 'नतिजा लिङ्क कपी गर्नुहोस्')}
            </span>
          </button>

          {(summary.matched.length + summary.potential.length) >= 2 && (
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="min-h-[48px] px-5 py-2.5 bg-white/15 border border-white/30 text-white font-semibold rounded-xl hover:bg-white/25 transition-colors inline-flex items-center justify-center gap-2"
            >
              <Columns3 className="w-4 h-4 shrink-0" />
              <span>{t(lang, 'Compare Schemes', 'योजनाहरू तुलना गर्नुहोस्')}</span>
            </button>
          )}
        </div>
      </section>

      {/* Sticky Selection Confirmation Bar */}
      {(summary.matched.length > 0 || summary.potential.length > 0) && (
        <section className="haq-card rounded-2xl p-5 sm:p-6 border-2 border-[#21866A]/40 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#123B32]">
                {t(
                  lang,
                  `Selected Allowances (${selectedIds.length}) — Estimated ${formatNpr(selectedAnnualEstimate, 'en')}/year`,
                  `छानिएका योजनाहरू (${toNepaliDigits(selectedIds.length)}) — अनुमानित ${formatNpr(selectedAnnualEstimate, 'ne')}/वर्ष`
                )}
              </h2>
              <p className="text-sm text-[#68766F]">
                {t(
                  lang,
                  'Tick the allowances you want to apply for below, then confirm to view your required verification documents.',
                  'तल आफूले आवेदन गर्न चाहेको योजनामा टिक लगाउनुहोस् र आवश्यक कागजात अपलोड गर्न पुष्टि गर्नुहोस्।'
                )}
              </p>
            </div>

            <button
              type="button"
              disabled={confirming || selectedIds.length === 0 || !compatibility.valid}
              onClick={handleConfirmSelection}
              className="min-h-[52px] px-6 py-3 haq-gradient-primary text-white font-bold rounded-xl hover:opacity-95 disabled:opacity-50 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <FileUp className="w-5 h-5 shrink-0" />
              <span>
                {confirming
                  ? t(lang, 'Saving Selection...', 'सुरक्षित हुँदैछ...')
                  : t(lang, 'Confirm My Selected Allowances', 'छानिएका भत्ताहरू पुष्टि गर्नुहोस्')}
              </span>
            </button>
          </div>

          {!compatibility.valid && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#C75B4B]/60 text-sm text-[#9E3C2E] flex items-start gap-2.5"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {compatibility.conflicts.map((c, idx) => (
                  <p key={idx} className="font-medium">
                    {c.message}
                  </p>
                ))}
              </div>
            </div>
          )}

          {confirmError && (
            <p role="alert" className="text-sm text-[#9E3C2E] font-medium">
              {confirmError}
            </p>
          )}
        </section>
      )}

      {/* Green Tier: Eligible Schemes */}
      <section className="space-y-5">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-6 h-6 text-[#21866A] shrink-0" />
          <h2 className="text-2xl font-bold text-[#123B32] tracking-tight">
            {t(
              lang,
              `Good Match for Your Profile (${summary.matched.length})`,
              `तपाईंको विवरणसँग मिल्ने योजनाहरू (${toNepaliDigits(summary.matched.length)})`
            )}
          </h2>
        </div>

        {summary.matched.length === 0 ? (
          <div className="haq-card rounded-2xl p-8 text-center space-y-3">
            <p className="text-lg font-semibold text-[#123B32]">
              {t(
                lang,
                'No fully confirmed federal schemes matched your current profile.',
                'हालको विवरणअनुसार पूर्ण रूपमा मिल्ने संघीय योजना भेटिएन।'
              )}
            </p>
            <p className="text-sm text-[#68766F]">
              {t(
                lang,
                'Check any potential matches or the full rule breakdown below.',
                'तलका सम्भावित योजना वा मापदण्ड विवरण हेर्नुहोस्।'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {summary.matched.map((item) => renderSchemeCard(item, 'eligible'))}
          </div>
        )}
      </section>

      {/* Yellow Tier: Potential Matches Requiring Verification */}
      {summary.potential.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-6 h-6 text-[#E8B65C] shrink-0" />
            <h2 className="text-2xl font-bold text-[#123B32] tracking-tight">
              {t(
                lang,
                `Potentially Eligible — Additional Verification Required (${summary.potential.length})`,
                `सम्भावित योग्य — थप प्रमाणीकरण आवश्यक (${toNepaliDigits(summary.potential.length)})`
              )}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {summary.potential.map((item) => renderSchemeCard(item, 'potential'))}
          </div>
        </section>
      )}

      {/* Nearest Office Quick Card */}
      {office && (
        <section className="haq-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-[#68766F]">
              {t(
                lang,
                `Your District Service Office (${office.district})`,
                `तपाईंको जिल्ला सेवा कार्यालय (${office.districtNe})`
              )}
            </p>
            <h3 className="text-lg font-bold text-[#123B32]">{office.officeName[lang]}</h3>
            <p className="text-sm text-[#26332E]">
              {office.address[lang]} · {office.hours[lang]} · {office.phone}
            </p>
          </div>
          <a
            href={office.mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-5 py-2.5 border border-[#D9E2DC] bg-white rounded-xl font-semibold text-sm text-[#123B32] hover:bg-[#F6F7F2] transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center"
          >
            {t(lang, 'Open Map', 'नक्सामा हेर्नुहोस्')}
          </a>
        </section>
      )}

      {/* Red Tier: Ineligible Schemes Transparency */}
      {summary.unmatched.length > 0 && (
        <section className="haq-card rounded-2xl overflow-hidden">
          <button
            type="button"
            aria-expanded={showUnmatched}
            onClick={() => setShowUnmatched(!showUnmatched)}
            className="w-full min-h-[64px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F6F7F2] transition-colors"
          >
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#123B32]">
                {t(
                  lang,
                  `Schemes That Do Not Match (${summary.unmatched.length})`,
                  `हाल मापदण्ड नपुगेका योजनाहरू (${toNepaliDigits(summary.unmatched.length)})`
                )}
              </h2>
              <p className="text-sm text-[#68766F]">
                {t(
                  lang,
                  'See the exact requirement that was not met.',
                  'कुन मापदण्ड नमिलेको हो भन्ने स्पष्ट कारण हेर्नुहोस्।'
                )}
              </p>
            </div>
            {showUnmatched ? (
              <ChevronUp className="w-5 h-5 text-[#123B32] shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#123B32] shrink-0" />
            )}
          </button>

          {showUnmatched && (
            <div className="divide-y divide-[#E6ECE7] border-t border-[#E6ECE7]">
              {summary.unmatched.map((item) => (
                <div key={item.scheme.id} className="px-6 py-4 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-[#C75B4B] mt-0.5 shrink-0" />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/schemes/${item.scheme.id}?profile_id=${profile.id}`}
                        className="font-bold text-[#123B32] hover:text-[#21866A] transition-colors"
                      >
                        {item.scheme.name[lang]}
                      </Link>
                      <span className="text-xs text-[#68766F] tabular-nums">
                        ({formatNpr(item.annualValue, lang)}
                        {t(lang, '/yr', '/वर्ष')})
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#C75B4B]">
                      {item.tierLabel[lang]}
                    </p>
                    <ul className="text-sm text-[#26332E] space-y-0.5">
                      {item.missing[lang].map((reason, i) => (
                        <li key={i}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <GroundedChatPanel />

      {/* Side-by-Side Scheme Comparison Modal */}
      {compareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'Compare Government Schemes', 'सरकारी योजनाहरूको तुलना')}
          className="fixed inset-0 z-50 bg-[#123B32]/65 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-[#D9E2DC] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#123B32]">
                  {t(lang, 'Side-by-Side Scheme Comparison', 'योजनाहरूको तुलनात्मक तालिका')}
                </h2>
                <p className="text-xs text-[#68766F]">
                  {t(
                    lang,
                    'Comparing up to 4 selected or top recommended schemes.',
                    'छानिएका वा शीर्ष सिफारिस गरिएका ४ सम्म योजनाहरूको तुलना।'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                aria-label={t(lang, 'Close comparison', 'बन्द गर्नुहोस्')}
                className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-[#F6F7F2] flex items-center justify-center"
              >
                <X className="w-5 h-5 text-[#123B32]" />
              </button>
            </div>

            <div className="overflow-auto p-5">
              {(() => {
                const pool = [...summary.matched, ...summary.potential];
                const chosen = pool.filter((m) => selectedIds.includes(m.scheme.id));
                const compareList = (chosen.length >= 2 ? chosen : pool).slice(0, 4);
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm min-w-[640px]">
                      <thead>
                        <tr className="border-b border-[#D9E2DC] bg-[#F6F7F2]">
                          <th className="p-3 font-bold text-[#68766F] w-36">
                            {t(lang, 'Field', 'विवरण')}
                          </th>
                          {compareList.map((m) => (
                            <th key={m.scheme.id} className="p-3 font-bold text-[#123B32]">
                              {m.scheme.name[lang]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6ECE7]">
                        <tr>
                          <td className="p-3 font-semibold text-[#68766F]">
                            {t(lang, 'Annual Benefit', 'वार्षिक लाभ')}
                          </td>
                          {compareList.map((m) => (
                            <td key={m.scheme.id} className="p-3 font-bold text-[#21866A] tabular-nums">
                              {formatNpr(m.annualValue, lang)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-[#68766F]">
                            {t(lang, 'Payment Cycle', 'भुक्तानी अवधि')}
                          </td>
                          {compareList.map((m) => (
                            <td key={m.scheme.id} className="p-3 text-[#26332E]">
                              {m.scheme.payment_frequency[lang]}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-[#68766F]">
                            {t(lang, 'Authority / Level', 'निकाय / तह')}
                          </td>
                          {compareList.map((m) => (
                            <td key={m.scheme.id} className="p-3 text-[#26332E] text-xs">
                              {GOVERNMENT_LEVEL_LABELS[m.scheme.government_level][lang]} ·{' '}
                              {m.scheme.official_source}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-[#68766F]">
                            {t(lang, 'Processing', 'प्रक्रिया समय')}
                          </td>
                          {compareList.map((m) => (
                            <td key={m.scheme.id} className="p-3 text-[#26332E] text-xs">
                              {m.scheme.processing_info?.[lang] || m.scheme.duration[lang]}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="p-3 font-semibold text-[#68766F]">
                            {t(lang, 'Key Documents', 'मुख्य कागजात')}
                          </td>
                          {compareList.map((m) => (
                            <td key={m.scheme.id} className="p-3 text-[#26332E] text-xs">
                              <ul className="list-disc list-inside space-y-0.5">
                                {m.scheme.documents[lang].slice(0, 3).map((d, idx) => (
                                  <li key={idx}>{d}</li>
                                ))}
                              </ul>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
