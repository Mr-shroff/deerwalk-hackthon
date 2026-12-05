import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CATEGORY_LABELS, GOVERNMENT_LEVEL_LABELS, t } from '../shared/i18n';
import { annualizeBenefit, formatNpr } from '../shared/rulesEngine';
import type { SchemeCategory } from '../shared/types';

const CATEGORIES: (SchemeCategory | 'all')[] = [
  'all',
  'pension',
  'health',
  'maternity',
  'education',
  'disability',
  'agriculture',
  'housing',
  'emergency',
];

export function LibraryPage() {
  const { lang, schemes, dataLoading } = useApp();
  const [category, setCategory] = useState<SchemeCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return schemes.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      return (
        s.name.en.toLowerCase().includes(q) ||
        s.name.ne.toLowerCase().includes(q) ||
        s.description.en.toLowerCase().includes(q) ||
        s.description.ne.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [schemes, category, query]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#123B32] tracking-tight">
            {t(lang, 'Nepal Government Welfare Schemes', 'नेपाल सरकारका सामाजिक सुरक्षा योजनाहरू')}
          </h1>
          <p className="mt-2 text-[#68766F] max-w-2xl">
            {t(
              lang,
              'Browse every scheme, or take the 8-question quiz to find out which ones you qualify for.',
              'सबै योजनाहरू हेर्नुहोस्, वा ८ प्रश्नको जाँच गरेर आफू योग्य योजना पत्ता लगाउनुहोस्।'
            )}
          </p>
        </div>

        <Link
          to="/quiz"
          className="min-h-[48px] px-5 py-3 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <span>{t(lang, 'Check My Eligibility', 'मेरो योग्यता जाँच गर्नुहोस्')}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>
      </div>

      {/* Scheme Information Centre Guidance Banner */}
      <section className="haq-card rounded-2xl p-5 bg-[#DCEBE3]/45 border border-[#B5D3C2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm font-bold text-[#123B32]">
            {t(
              lang,
              'Nepal Scheme Information Centre — Transparent Criteria & Official Sources',
              'नेपाल सरकारी योजना जानकारी केन्द्र — स्पष्ट मापदण्ड र आधिकारिक स्रोत'
            )}
          </p>
          <p className="text-xs text-[#26332E]">
            {t(
              lang,
              'Each allowance card shows official source, effective rules, and expected Ward/Municipality processing timeline.',
              'प्रत्येक योजनामा आधिकारिक स्रोत, लागू मापदण्ड र वडा/नगरपालिकाको प्रक्रिया समय देखाइएको छ।'
            )}
          </p>
        </div>
        <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white border border-[#B5D3C2] text-[#123B32] shrink-0">
          {t(lang, `Total Active Schemes: ${schemes.length}`, `कुल सक्रिय योजना: ${schemes.length}`)}
        </span>
      </section>

      {/* Search & Category Filter */}
      <div className="space-y-4">
        <div className="relative max-w-lg">
          <Search className="w-5 h-5 text-[#68766F] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="scheme-search" className="sr-only">
            {t(lang, 'Search schemes', 'योजना खोज्नुहोस्')}
          </label>
          <input
            id="scheme-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              lang,
              'Search by name or keyword (e.g. widow, farmer, health)...',
              'योजनाको नाम वा शब्द खोज्नुहोस् (जस्तै: विधवा, किसान, स्वास्थ्य)...'
            )}
            className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border border-[#D9E2DC] bg-white text-[#26332E] focus:outline-none focus:ring-2 focus:ring-[#21866A]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-[#123B32] text-white'
                  : 'bg-white border border-[#D9E2DC] text-[#26332E] hover:bg-[#DCEBE3]/60'
              }`}
            >
              {CATEGORY_LABELS[cat][lang]}
            </button>
          ))}
        </div>
      </div>

      {/* Scheme Grid */}
      {dataLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 bg-[#DCEBE3]/60 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="haq-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-lg font-semibold text-[#123B32]">
            {t(lang, 'No schemes match your search.', 'खोजिएको शब्दसँग मिल्ने योजना भेटिएन।')}
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setQuery('');
            }}
            className="min-h-[44px] px-5 py-2 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity"
          >
            {t(lang, 'Reset Filters', 'फिल्टर हटाउनुहोस्')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {filtered.map((s) => {
            const annual = annualizeBenefit(s.benefit_amount, s.benefit_period);
            return (
              <article
                key={s.id}
                className="haq-card haq-enter rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#68766F]">
                    <span>
                      {CATEGORY_LABELS[s.category][lang]} ·{' '}
                      {GOVERNMENT_LEVEL_LABELS[s.government_level][lang]}
                    </span>
                    {!s.is_verified && (
                      <span className="px-2 py-0.5 rounded bg-[#FEF9EC] border border-[#E8B65C] text-[#7A520E] font-semibold">
                        {t(lang, 'Verify locally', 'स्थानीय पुष्टि आवश्यक')}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-[#123B32] leading-snug">{s.name[lang]}</h2>
                  <p className="text-xl font-bold text-[#21866A] tabular-nums">
                    {formatNpr(annual, lang)}
                    <span className="text-xs font-medium text-[#68766F]">
                      {t(lang, ' / year', ' / वर्ष')}
                    </span>
                  </p>
                  <p className="text-sm text-[#26332E] leading-relaxed line-clamp-3">
                    {s.description[lang]}
                  </p>
                  {(s.processing_info || s.effective_date) && (
                    <p className="text-xs text-[#68766F] pt-1">
                      {s.processing_info ? s.processing_info[lang] : ''}
                      {s.effective_date ? ` · ${t(lang, 'Effective:', 'लागू मिति:')} ${s.effective_date}` : ''}
                    </p>
                  )}
                </div>

                <Link
                  to={`/schemes/${s.id}`}
                  className="min-h-[46px] px-4 py-2.5 border border-[#D9E2DC] bg-[#F6F7F2] text-[#123B32] font-semibold rounded-xl hover:bg-[#DCEBE3] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>{t(lang, 'Open Details', 'विवरण हेर्नुहोस्')}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
