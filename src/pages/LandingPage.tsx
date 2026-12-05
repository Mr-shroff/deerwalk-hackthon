import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileDown, Landmark, Sparkles, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../shared/i18n';

import { toNepaliDigits } from '../shared/rulesEngine';

export function LandingPage() {
  const { lang, bigText, speak, schemes } = useApp();

  const heroTitle = bigText
    ? t(
        lang,
        'Answer 8 Easy Questions. Get Your Government Money.',
        '८ सरल प्रश्नको उत्तर दिनुहोस्। आफ्नो सरकारी भत्ता र सहयोग पाउनुहोस्।'
      )
    : t(
        lang,
        'Ask 8 questions. Claim what you’re owed.',
        '८ प्रश्नको उत्तर दिनुहोस्। आफूले पाउने सरकारी अधिकार लिनुहोस्।'
      );

  const heroSub = bigText
    ? t(
        lang,
        'Find out which Nepal government allowances you can get, how much money per year, and print your ready-to-submit form.',
        'तपाईंले कुन–कुन सरकारी भत्ता पाउनुहुन्छ, वर्षमा कति पैसा आउँछ, र वडामा बुझाउने भरिएको फारम यहीँबाट निकाल्नुहोस्।'
      )
    : t(
        lang,
        'Millions of Nepali citizens qualify for government allowances and never claim them because forms and rules are buried. Haq checks your eligibility in 60 seconds and fills out the paperwork for you.',
        'लाखौँ नेपाली नागरिक सरकारी भत्ता र सुविधाका लागि योग्य हुँदाहुँदै पनि जानकारी र फारमको झन्झटले वञ्चित छन्। हकले ६० सेकेन्डमा तपाईंको योग्यता जाँच गरी भरिएको फारम तयार पारिदिन्छ।'
      );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12 space-y-12 sm:space-y-16">
      {/* Hero Section */}
      <section className="haq-gradient-primary rounded-3xl overflow-hidden shadow-sm border border-[#123B32]/20 grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-6 text-white">
          <p className="text-sm font-semibold text-[#F5D58D] tracking-wide">
            {t(
              lang,
              'Nepal Social Security & Welfare Eligibility Guide',
              'नेपाल सामाजिक सुरक्षा तथा नागरिक हक मार्गदर्शन'
            )}
          </p>

          <h1
            style={{ textWrap: 'balance', fontSize: 'clamp(1.85rem, 3.8vw, 3.25rem)' }}
            className="font-bold tracking-tight text-white leading-[1.18]"
          >
            {heroTitle}
          </h1>

          <p className="text-base sm:text-lg text-[#DCEBE3] leading-relaxed max-w-2xl">
            {heroSub}
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            {/* Primary CTA */}
            <Link
              to="/quiz"
              className="min-h-[54px] px-7 py-3.5 haq-gradient-gold text-[#123B32] font-bold rounded-xl hover:brightness-95 transition-all inline-flex items-center justify-center gap-2.5 text-base whitespace-nowrap shadow-sm"
            >
              <span>{t(lang, 'Start 8-Question Check', '८ प्रश्न जाँच सुरु गर्नुहोस्')}</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </Link>

            {/* 1.4 Demo Persona Loader */}
            <Link
              to="/results/kamala"
              className="min-h-[54px] px-6 py-3.5 bg-white/12 border border-white/30 text-white font-semibold rounded-xl hover:bg-white/20 transition-colors inline-flex items-center justify-center gap-2 text-base whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#F5D58D] shrink-0" />
              <span>
                {t(lang, 'Try Demo: Kamala (68, Chitwan)', 'नमुना हेर्नुहोस्: कमला (६८, चितवन)')}
              </span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm text-[#DCEBE3]">
            <button
              type="button"
              onClick={() => speak(`${heroTitle}. ${heroSub}`)}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl bg-white/15 border border-white/25 hover:bg-white/25 text-white font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Volume2 className="w-4 h-4 text-[#F5D58D]" />
              <span>{t(lang, 'Listen to this page', 'यो जानकारी सुन्नुहोस्')}</span>
            </button>
            <span aria-hidden="true" className="hidden sm:inline text-white/50">
              ·
            </span>
            <span>{t(lang, 'Free to use · Private & offline-ready', 'निःशुल्क · पूर्ण रूपमा गोप्य')}</span>
          </div>
        </div>

        {/* Hero Visual */}
        <div className="lg:col-span-5 relative min-h-[260px] sm:min-h-[340px] lg:min-h-full bg-[#123B32]">
          <img
            src="/src/assets/images/hero_nepal_elder_1796454866321.jpg"
            alt={t(
              lang,
              'Elderly Nepali woman sitting peacefully in a sunlit Chitwan courtyard',
              'चितवनको आँगनमा बसिरहनुभएकी नेपाली ज्येष्ठ नागरिक आमा'
            )}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#123B32]/95 via-[#123B32]/65 to-transparent p-5 sm:p-6 text-white">
            <p className="text-xs font-medium text-[#F5D58D]">
              {t(lang, 'Example Case · Chitwan District', 'उदाहरण कथा · चितवन जिल्ला')}
            </p>
            <p className="text-base sm:text-lg font-bold mt-0.5 tabular-nums text-white">
              {t(
                lang,
                'Kamala (68) qualifies for 4 schemes · NPR 45,600/year',
                'कमला (६८) ले ४ योजनाबाट वार्षिक रु. ४५,६०० पाउनुहुन्छ'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* 3-Step Mechanism Section */}
      <section className="space-y-6 sm:space-y-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#123B32] tracking-tight">
            {t(lang, 'How Haq Works in Under 10 Minutes', '१० मिनेटभित्रै कसरी काम गर्छ?')}
          </h2>
          <p className="mt-2 text-[#68766F] text-base leading-relaxed">
            {t(
              lang,
              'Exact government eligibility rules decide what you qualify for — never guesswork.',
              'कुनै अनुमान होइन, नेपाल सरकारका स्पष्ट नियमअनुसार तपाईंको योग्यता पक्का गरिन्छ।'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          <div className="haq-card rounded-2xl p-6 space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#DCEBE3] text-[#123B32] flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-[#21866A]" />
            </div>
            <h3 className="text-lg font-bold text-[#123B32]">
              {t(lang, '01. Answer 8 Simple Questions', '०१. ८ सजिलो प्रश्नको उत्तर दिनुहोस्')}
            </h3>
            <p className="text-sm text-[#68766F] leading-relaxed">
              {t(
                lang,
                'Share your age, marital status, occupation, monthly income, and district — by typing, tapping, or speaking.',
                'आफ्नो उमेर, वैवाहिक स्थिति, पेसा, मासिक आम्दानी र जिल्ला छान्नुहोस् — लेखेर वा बोलेर पनि भर्न सकिन्छ।'
              )}
            </p>
          </div>

          <div className="haq-card rounded-2xl p-6 space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#DCEBE3] text-[#123B32] flex items-center justify-center">
              <Landmark className="w-6 h-6 text-[#21866A]" />
            </div>
            <h3 className="text-lg font-bold text-[#123B32]">
              {t(lang, '02. See Every Rupee You Are Owed', '०२. पाउने कुल वार्षिक रकम हेर्नुहोस्')}
            </h3>
            <p className="text-sm text-[#68766F] leading-relaxed">
              {t(
                lang,
                'Instantly see every scheme you qualify for, the exact annual NPR total, and plain-language reasons why.',
                'तपाईंले पाउने सबै योजना, वर्षभरिको कुल रकम (रु.) र किन पाउनुहुन्छ भन्ने सरल कारण तुरुन्तै देख्नुहुनेछ।'
              )}
            </p>
          </div>

          <div className="haq-card rounded-2xl p-6 space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#DCEBE3] text-[#123B32] flex items-center justify-center">
              <FileDown className="w-6 h-6 text-[#21866A]" />
            </div>
            <h3 className="text-lg font-bold text-[#123B32]">
              {t(lang, '03. Download Pre-Filled PDF Form', '०३. भरिएको फारम (PDF) डाउनलोड गर्नुहोस्')}
            </h3>
            <p className="text-sm text-[#68766F] leading-relaxed">
              {t(
                lang,
                'Print your pre-filled one-page application with a document checklist and take it straight to your Ward Office.',
                'तपाईंको नाम र विवरण भरिएको १-पाने फारम, चाहिने कागजात सूची र नजिकको वडा कार्यालयको ठेगाना पाउनुहोस्।'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Ward Office Trust Section */}
      <section className="haq-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 h-60 sm:h-72 lg:h-auto bg-[#DCEBE3]">
          <img
            src="/src/assets/images/nepal_ward_desk_1796454866078.jpg"
            alt={t(
              lang,
              'Local Ward and Municipality citizen service desk in Nepal',
              'नेपालको स्थानीय वडा तथा नगरपालिका नागरिक सेवा डेस्क'
            )}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#123B32] tracking-tight">
            {t(
              lang,
              'Save Your Profile & Track Applications Across Visits',
              'आफ्नो विवरण सुरक्षित राख्नुहोस् र आवेदनको स्थिति हेर्नुहोस्'
            )}
          </h2>
          <p className="text-[#68766F] leading-relaxed text-base">
            {t(
              lang,
              'Create a free account to store profiles for yourself, your parents, or grandparents in our database, track which schemes you have applied for, and get renewal reminders.',
              'निःशुल्क खाता खोलेर आफ्नो, आमाबुबा वा हजुरआमाको विवरण सुरक्षित राख्नुहोस्, आवेदन दिएको योजना चिन्ह लगाउनुहोस्, र नवीकरण मिति थाहा पाउनुहोस्।'
            )}
          </p>
          <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-2">
            <Link
              to="/signup"
              className="min-h-[48px] px-6 py-3 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity inline-flex items-center justify-center"
            >
              {t(lang, 'Create Free Account', 'निःशुल्क खाता खोल्नुहोस्')}
            </Link>
            <Link
              to="/schemes"
              className="min-h-[48px] px-6 py-3 border border-[#D9E2DC] bg-white text-[#123B32] font-semibold rounded-xl hover:bg-[#F6F7F2] transition-colors inline-flex items-center justify-center"
            >
              {t(
                lang,
                `Browse All ${schemes.length || 14} Schemes`,
                `सबै ${toNepaliDigits(schemes.length || 14)} योजना हेर्नुहोस्`
              )}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
