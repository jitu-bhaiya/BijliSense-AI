import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  FileSpreadsheet,
  FileWarning,
  Landmark,
  MapPin,
  Mic,
  PhoneCall,
  Sun,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import { LanguageToggle } from '../components/LanguageToggle.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { NATIONAL_POWER_HELPLINES, sanitizeTelHref } from '../data/helplines.ts';
import { formatInr } from '../utils/indianStates.ts';

function ImageWithFallback({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0A192F] to-[#0F4C5C] text-white p-8 ${className}`}
      >
        <Sun className="h-10 w-10 text-teal-300 mb-3" />
        <p className="font-display text-base font-semibold text-center">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function LandingPage() {
  const { isAuthenticated, user, loginDemo } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [demoLoading, setDemoLoading] = useState(false);
  const [sampleMonthlyBill, setSampleMonthlyBill] = useState(3800);

  const dashboardHref = user?.role === 'admin' ? '/admin' : '/app/dashboard';

  const estUnitsKwh = Math.round(sampleMonthlyBill / 8.2);
  const estHabitSavingMin = Math.round(sampleMonthlyBill * 0.12);
  const estHabitSavingMax = Math.round(sampleMonthlyBill * 0.18);
  const estSolarKw = Math.max(1, Math.min(10, Math.round((estUnitsKwh / 120) * 2) / 2));

  const handleExploreDemo = async (targetPath: string) => {
    if (isAuthenticated) {
      navigate(user?.role === 'admin' ? '/admin' : targetPath);
      return;
    }
    setDemoLoading(true);
    try {
      await loginDemo();
      navigate(targetPath);
    } catch {
      navigate('/auth/login');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F4F7FA] dark:bg-[#060C18] text-[#0A192F] dark:text-slate-100 transition-colors">
      {/* Subtle 3px Sovereign Institutional Top Hairline */}
      <div className="h-[3px] w-full flex" aria-hidden="true">
        <div className="flex-1 bg-[#0A192F] dark:bg-slate-700" />
        <div className="flex-1 bg-[#0F766E]" />
        <div className="flex-1 bg-[#D97706]" />
      </div>

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0A1322]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandMark />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#services"
              className="hover:text-[#0A192F] dark:hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('Services', 'सेवाएं')}
            </a>
            <a
              href="#estimator"
              className="hover:text-[#0A192F] dark:hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('Savings Estimator', 'बचत अनुमान')}
            </a>
            <a
              href="#solar"
              className="hover:text-[#0A192F] dark:hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('Solar & Schemes', 'सोलर व योजनाएं')}
            </a>
            <a
              href="#helplines"
              className="hover:text-[#0A192F] dark:hover:text-white underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('Helpline 1912', 'हेल्पलाइन 1912')}
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={isAuthenticated ? dashboardHref : '/auth/login'}
              className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0A192F] dark:bg-teal-600 hover:bg-[#132A4A] dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated
                ? user?.role === 'admin'
                  ? t('Open Admin', 'एडमिन खोलें')
                  : t('Open Dashboard', 'डैशबोर्ड खोलें')
                : t('Consumer Sign In', 'उपभोक्ता साइन इन')}
            </Link>
          </div>
        </div>
      </header>

      {/* Institutional Hero Section */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-14 lg:pt-8 lg:pb-18">
          {/* Quiet Utility Bar (Language, Theme & Pan-India Coverage Metadata) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-10 border-b border-slate-200/80 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-[#0A192F] dark:text-slate-200">
                {t('All-India Electricity Consumer Portal', 'अखिल भारतीय बिजली उपभोक्ता पोर्टल')}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span>{t('28 States & 8 Union Territories', '28 राज्य व 8 केंद्र शासित प्रदेश')}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <a
                href="tel:1912"
                className="font-mono font-semibold text-teal-700 dark:text-teal-400 hover:underline tabular-nums"
              >
                {t('National Power Helpline: 1912', 'राष्ट्रीय बिजली हेल्पलाइन: 1912')}
              </a>
            </div>
            <div className="flex items-center gap-2">
              <LanguageToggle variant="compact" />
              <ThemeToggle variant="compact" />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 tracking-wide">
                {t(
                  'Electricity Bill Intelligence · Government Subsidies · Consumer Grievance Support',
                  'बिजली बिल विश्लेषण · सरकारी सब्सिडी · उपभोक्ता शिकायत सहायता'
                )}
              </p>

              <h1
                className="font-display font-bold tracking-tight text-[#0A192F] dark:text-white leading-[1.12]"
                style={{ fontSize: 'clamp(1.8rem, 4.5vw, 3.5rem)', textWrap: 'balance' }}
              >
                {t(
                  'Transparent Electricity Management for Every Indian Household.',
                  'हर भारतीय परिवार के लिए पारदर्शी बिजली बिल व सब्सिडी सेवाएं।'
                )}
              </h1>

              <p className="text-[15.5px] sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {t(
                  'Verify your DISCOM electricity bill against state tariff slabs, check confirmed eligibility for PM Surya Ghar and state subsidies, locate nearby offices on Maps, and prepare formal complaints in Hindi or English.',
                  'राज्य टैरिफ स्लैब के अनुसार अपना बिजली बिल जांचें, पीएम सूर्य घर और राज्य सब्सिडी की पात्रता जानें, मैप पर नज़दीकी बिजली दफ्तर खोजें और हिन्दी या अंग्रेज़ी में औपचारिक शिकायत तैयार करें।'
                )}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  disabled={demoLoading}
                  onClick={() => handleExploreDemo('/app/fetch-bill')}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#0A192F] dark:bg-teal-600 hover:bg-[#132A4A] dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <span>{t('Fetch & Analyze Electricity Bill', 'अपना बिजली बिल जांचें')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={demoLoading}
                  onClick={() => handleExploreDemo('/app/gov-help/benefits')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-teal-800 dark:text-teal-300 hover:text-[#0A192F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <span>{t('Check Government Subsidies', 'सरकारी सब्सिडी जांचें')}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{t('Verified Government Scheme Links', 'सत्यापित सरकारी योजना लिंक')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('Deterministic Tariff & Solar Math', 'सटीक टैरिफ व सोलर गणना')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('Pure Hindi & English Support', 'शुद्ध हिन्दी व अंग्रेज़ी समर्थन')}</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[310px] lg:min-h-[430px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
                <ImageWithFallback
                  src="/src/assets/images/bento_solar_terrace_evening_1795812094486.jpg"
                  alt="Modern Indian residence terrace fitted with rooftop solar panels at dusk"
                  className="w-full h-full object-cover"
                  fallbackTitle={t('Modern Indian Home with Rooftop Solar', 'रूफटॉप सोलर वाला आधुनिक भारतीय घर')}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060C18]/90 via-[#060C18]/45 to-transparent p-6 pt-16">
                  <div className="text-white space-y-1">
                    <p className="font-display text-sm font-semibold">
                      {t('Built for Indian Tariffs, DISCOMs & Rooftop Solar', 'भारतीय टैरिफ, बिजली विभाग और रूफटॉप सोलर के लिए निर्मित')}
                    </p>
                    <p className="text-xs text-slate-200/90">
                      {t(
                        'Bill Scan & Slab Audit · PM Surya Ghar Subsidy · DISCOM & Solar Map · 1912 Helpdesk',
                        'बिल स्कैन व स्लैब ऑडिट · पीएम सूर्य घर सब्सिडी · बिजली दफ्तर मैप · 1912 सहायता केंद्र'
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Quick-Access Citizen Services Ledger (Direct Navigation) */}
          <div className="mt-12 border border-slate-200 dark:border-slate-800 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {[
              {
                num: '01',
                path: '/app/fetch-bill',
                title: t('Bill Fetch & Analysis', 'बिल फ़ेच व विश्लेषण'),
                desc: t(
                  'Upload bill photos or PDFs, verify state slabs, and compare month-on-month spikes.',
                  'बिल फोटो या पीडीएफ स्कैन करें, राज्य स्लैब जांचें और मासिक बढ़ोतरी की तुलना करें।'
                ),
              },
              {
                num: '02',
                path: '/app/gov-help/benefits',
                title: t('Government Benefit Finder', 'सरकारी योजना खोजक'),
                desc: t(
                  'Check PM Surya Ghar, PM-KUSUM, and state electricity subsidies with official links.',
                  'आधिकारिक लिंक के साथ पीएम सूर्य घर, पीएम-कुसुम व राज्य बिजली सब्सिडी जांचें।'
                ),
              },
              {
                num: '03',
                path: '/app/gov-help/solar-subsidy',
                title: t('Solar Subsidy Calculator', 'सोलर सब्सिडी कैलकुलेटर'),
                desc: t(
                  'Calculate rooftop capacity, central/state subsidies, payback period, and 10-year savings.',
                  'रूफटॉप क्षमता, केंद्रीय/राज्य सब्सिडी, पेबैक अवधि और 10-वर्षीय बचत की गणना करें।'
                ),
              },
              {
                num: '04',
                path: '/app/gov-help/complaints',
                title: t('Complaint & 1912 Helpdesk', 'शिकायत व 1912 सहायता'),
                desc: t(
                  'Draft formal Hindi/English DISCOM complaints, call 1912, and follow CGRF escalation.',
                  'हिन्दी/अंग्रेज़ी में औपचारिक शिकायत तैयार करें, 1912 पर कॉल करें और स्थिति ट्रैक करें।'
                ),
              },
            ].map((item) => (
              <button
                key={item.num}
                type="button"
                disabled={demoLoading}
                onClick={() => handleExploreDemo(item.path)}
                className="group text-left p-5 hover:bg-white dark:hover:bg-slate-900 transition-colors flex flex-col justify-between gap-3 disabled:opacity-60"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                      {item.num}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400 group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <p className="font-display text-sm font-bold text-[#0A192F] dark:text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Household Tariff & Savings Estimator */}
      <section id="estimator" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="lg:col-span-6 p-6 sm:p-10 space-y-5">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {t('Household Savings Estimator', 'घरेलू बिजली बचत अनुमान')}
              </p>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                {t(
                  'Estimate monthly savings and rooftop solar size from your bill.',
                  'अपने मासिक बिल से संभावित बचत और सोलर क्षमता का तुरंत अनुमान लगाएं।'
                )}
              </h2>

              <div className="space-y-3 pt-2">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="landing-bill-slider" className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    {t('Average Monthly Electricity Bill', 'औसत मासिक बिजली बिल')}
                  </label>
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tabular-nums">
                    {formatInr(sampleMonthlyBill)}
                  </span>
                </div>
                <input
                  id="landing-bill-slider"
                  type="range"
                  min={1200}
                  max={12000}
                  step={100}
                  value={sampleMonthlyBill}
                  onChange={(e) => setSampleMonthlyBill(Number(e.target.value))}
                  className="w-full energy-slider"
                />
                <div className="flex justify-between text-xs font-mono text-slate-400 tabular-nums">
                  <span>₹1,200</span>
                  <span>₹6,500</span>
                  <span>₹12,000</span>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t(
                  'Indicative baseline calculated at ~₹8.2/kWh blended domestic tariff and 12–18% practical appliance optimization. Scan your real DISCOM bill inside for exact state slab analysis.',
                  'यह ~₹8.2/यूनिट औसत घरेलू दर और 12–18% व्यावहारिक बचत पर आधारित अनुमान है। सटीक राज्य स्लैब विश्लेषण के लिए अपना असली बिल स्कैन करें।'
                )}
              </p>
            </div>

            <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-8 bg-[#F8FAFC] dark:bg-slate-950/60">
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                <div className="p-4 space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Est. Usage', 'अनुमानित खपत')}</p>
                  <p className="font-mono text-2xl font-bold text-[#0A192F] dark:text-white tabular-nums">
                    {estUnitsKwh}
                    <span className="text-xs font-normal text-slate-500 ml-1">{t('kWh', 'यूनिट')}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('per month', 'प्रति माह')}</p>
                </div>

                <div className="p-4 space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Habit Savings', 'व्यावहारिक बचत')}</p>
                  <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatInr(estHabitSavingMin)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {t('up to', 'अधिकतम')} {formatInr(estHabitSavingMax)}/{t('mo', 'माह')}
                  </p>
                </div>

                <div className="p-4 space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Solar Match', 'सोलर क्षमता')}</p>
                  <p className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {estSolarKw}
                    <span className="text-xs font-normal text-slate-500 ml-1">{t('kW', 'किलोवाट')}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('indicative rooftop', 'अनुमानित छत आकार')}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-slate-200 dark:border-slate-800">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t('Want an exact breakdown from your actual DISCOM bill?', 'क्या आप अपने असली बिल का सटीक विश्लेषण चाहते हैं?')}
                </p>
                <button
                  type="button"
                  disabled={demoLoading}
                  onClick={() => handleExploreDemo('/app/analyzer')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>{t('Analyze My Real Bill', 'अपना असली बिल जांचें')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Official Consumer Services Architecture */}
      <section id="services" className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20 space-y-10">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              {t('Core Citizen Energy Services', 'प्रमुख उपभोक्ता ऊर्जा सेवाएं')}
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {t(
                'Unified tools for billing clarity, subsidies, and grievance redressal.',
                'बिजली बिल स्पष्टता, सरकारी सब्सिडी और शिकायत निवारण के लिए एकीकृत सेवाएं।'
              )}
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Service 01: Wide Card with Photography */}
            <div className="lg:col-span-7 bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                    {t('01. Bill Verification & Slab Audit', '01. बिल सत्यापन व स्लैब ऑडिट')}
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#0A192F] dark:text-white">
                    {t('Scan DISCOM bills and spot hidden tariff jumps', 'बिजली बिल स्कैन करें और अचानक बढ़ी दरों को पहचानें')}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t(
                      'Upload any bill photo or PDF to extract consumer numbers, units, and due dates automatically. Compare monthly changes and pay online with verified digital receipts.',
                      'बिल की फोटो या पीडीएफ अपलोड करें ताकि उपभोक्ता संख्या, यूनिट और देय तिथि अपने आप दर्ज हों। मासिक अंतर समझें और डिजिटल रसीद प्राप्त करें।'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExploreDemo('/app/fetch-bill')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline w-fit"
                >
                  <DownloadCloud className="h-4 w-4" />
                  <span>{t('Open Bill Fetch & Scanner', 'बिल फ़ेच व स्कैनर खोलें')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="md:col-span-6 min-h-[220px]">
                <ImageWithFallback
                  src="/src/assets/images/smart_meter_analysis_1795764279111.jpg"
                  alt="Electricity bill analysis and smart meter overview"
                  className="w-full h-full object-cover"
                  fallbackTitle={t('Smart Bill Analysis', 'स्मार्ट बिल विश्लेषण')}
                />
              </div>
            </div>

            {/* Service 02: Bilingual AI & Voice Desk */}
            <div className="lg:col-span-5 bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
              <div className="h-48 overflow-hidden">
                <ImageWithFallback
                  src="/src/assets/images/bento_indian_living_energy_1795812093743.jpg"
                  alt="Indian household living space with modern energy management"
                  className="w-full h-full object-cover"
                  fallbackTitle={t('Modern Indian Home Energy', 'आधुनिक भारतीय घरेलू ऊर्जा')}
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                    {t('02. Bilingual Voice & Chat Advisor', '02. हिन्दी व अंग्रेज़ी वॉइस सहायक')}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#0A192F] dark:text-white">
                    {t('Ask tariff, appliance & subsidy questions in your language', 'अपनी भाषा में टैरिफ, उपकरण और सब्सिडी के सवाल पूछें')}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t(
                      'Speak or type in Hindi or English to get clear explanations grounded in state electricity rules and live official references.',
                      'हिन्दी या अंग्रेज़ी में बोलकर या लिखकर राज्य बिजली नियमों व आधिकारिक संदर्भों के आधार पर स्पष्ट उत्तर पाएं।'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExploreDemo('/app/assistant')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline w-fit"
                >
                  <Mic className="h-4 w-4" />
                  <span>{t('Open AI Assistant & Voice', 'एआई सहायक व वॉइस खोलें')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Service 03: Local Solar, DISCOM & EV Map */}
            <div className="lg:col-span-5 bg-[#0A192F] text-white border border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="font-mono text-xs font-semibold text-teal-300">
                  {t('03. Local Solar, DISCOM & EV Map', '03. सोलर, बिजली दफ्तर व ईवी मैप')}
                </p>
                <h3 className="font-display text-xl font-bold">
                  {t('Locate real DISCOM offices, solar installers & EV stations', 'वास्तविक बिजली दफ्तर, सोलर इंस्टॉलर व ईवी स्टेशन खोजें')}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {t(
                    'Search any Indian city, locality, or PIN code on Google Maps to locate nearby electricity board customer offices, rooftop solar vendors, and EV charging points with directions.',
                    'किसी भी भारतीय शहर, इलाके या पिन कोड में नज़दीकी बिजली विभाग दफ्तर, सोलर इंस्टॉलर और ईवी चार्जिंग स्टेशन खोजें व सीधा रास्ता देखें।'
                  )}
                </p>
              </div>
              <div className="pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => handleExploreDemo('/app/energy-map')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{t('Open Energy Map', 'एनर्जी मैप खोलें')}</span>
                </button>
              </div>
            </div>

            {/* Service 04: Government Schemes, Complaints & Smart Meter Tools */}
            <div className="lg:col-span-7 bg-[#F8FAFC] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                  {t('04. Government Benefits, Complaints & Meter Tools', '04. सरकारी लाभ, शिकायत व मीटर टूल्स')}
                </p>
                <h3 className="font-display text-xl font-bold text-[#0A192F] dark:text-white">
                  {t('File formal grievances and prevent slab surprises', 'औपचारिक शिकायत दर्ज करें और स्लैब बढ़ोतरी पहले से रोकें')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                  {t(
                    'Draft formal DISCOM grievance letters for high bills or faulty meters, access official CGRF escalation steps, project mid-month meter readings, and split shared household bills.',
                    'अधिक बिल या खराब मीटर के लिए औपचारिक शिकायत पत्र तैयार करें, सीजीआरएफ एस्केलेशन प्रक्रिया जानें और माह के बीच मीटर रीडिंग से बिल का अनुमान लगाएं।'
                  )}
                </p>
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleExploreDemo('/app/gov-help/complaints')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0A192F] dark:bg-teal-600 text-white hover:bg-[#132A4A] dark:hover:bg-teal-500 rounded-lg transition-colors"
                >
                  <FileWarning className="h-3.5 w-3.5" />
                  <span>{t('Complaint Assistant', 'बिजली शिकायत सहायक')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExploreDemo('/app/tools')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 rounded-lg transition-colors"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>{t('Smart Meter Tools', 'स्मार्ट मीटर टूल्स')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Solar & Government Schemes Spotlight */}
      <section id="solar" className="max-w-7xl mx-auto px-6 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            {t('PM Surya Ghar & Rooftop Solar Planning', 'पीएम सूर्य घर व रूफटॉप सोलर प्लानिंग')}
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {t(
              'Honest subsidy math built around your rooftop area and consumer category.',
              'आपकी छत के क्षेत्रफल और उपभोक्ता श्रेणी के अनुसार पारदर्शी सब्सिडी गणना।'
            )}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {t(
              'Enter your state, city, monthly units, and rooftop square footage to compute indicative system capacity, central and state subsidies, payback period, and 10-year bill comparisons.',
              'अपना राज्य, शहर, मासिक यूनिट और छत का क्षेत्रफल दर्ज करें। बिजलीसेन्स अनुमानित सोलर क्षमता, केंद्र व राज्य सब्सिडी, पेबैक अवधि और 10-वर्षीय बचत की स्पष्ट गणना दिखाता है।'
            )}
          </p>
          <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <span>
                {t(
                  'Enforces strict residential vs. commercial subsidy rules with zero inflated claims.',
                  'घरेलू बनाम व्यावसायिक सब्सिडी नियमों का सख्ती से पालन करता है — कोई बढ़ा-चढ़ाकर दावा नहीं।'
                )}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <span>
                {t(
                  'Links directly to pmsuryaghar.gov.in, PM-KUSUM, and official state DISCOM portals.',
                  'सीधे आधिकारिक सरकारी पोर्टल और राज्य बिजली विभाग वेबसाइटों से जुड़ा हुआ।'
                )}
              </span>
            </li>
          </ul>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleExploreDemo('/app/gov-help/solar-subsidy')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors"
            >
              <span>{t('Open Solar Subsidy Calculator', 'सोलर सब्सिडी कैलकुलेटर खोलें')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleExploreDemo('/app/gov-help/benefits')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border border-slate-300 dark:border-slate-700 text-[#0A192F] dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 rounded-lg transition-colors"
            >
              <Landmark className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>{t('Browse All Schemes', 'सभी योजनाएं देखें')}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
          <ImageWithFallback
            src="/src/assets/images/rooftop_solar_system_1795764280014.jpg"
            alt="Rooftop solar panel installation on a residential Indian terrace"
            className="w-full h-full object-cover min-h-[280px]"
            fallbackTitle={t('Indicative Residential Rooftop Solar', 'घरेलू रूफटॉप सोलर सिस्टम')}
          />
        </div>
      </section>

      {/* Verified National Power Helplines Directory Band */}
      <section id="helplines" className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-14 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {t('Verified Citizen Helplines', 'सत्यापित राष्ट्रीय उपभोक्ता हेल्पलाइन')}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0A192F] dark:text-white">
                {t('Official 24x7 National Electricity & Solar Support', 'आधिकारिक 24x7 राष्ट्रीय बिजली व सोलर हेल्पलाइन')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleExploreDemo('/app/gov-help')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              <span>{t('View State-wise DISCOM Helplines', 'राज्यवार बिजली विभाग हेल्पलाइन देखें')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
            {NATIONAL_POWER_HELPLINES.map((item) => (
              <div key={item.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {language === 'hi' ? item.titleHi : item.titleEn}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <a
                      href={sanitizeTelHref(item.number)}
                      className="font-mono text-2xl font-bold text-[#0A192F] dark:text-white hover:text-teal-700 dark:hover:text-teal-400 tabular-nums"
                    >
                      {item.number}
                    </a>
                    {item.alternateNumber && (
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        / {item.alternateNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {language === 'hi' ? item.descHi : item.descEn}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                  <a
                    href={sanitizeTelHref(item.number)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    <span>{t('Call Toll-Free', 'टोल-फ्री कॉल करें')}</span>
                  </a>
                  {item.portalUrl && (
                    <a
                      href={item.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#0A192F] dark:hover:text-white"
                    >
                      <span>{t('Official Portal', 'आधिकारिक पोर्टल')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Authoritative Institutional Footer */}
      <footer className="bg-[#071426] text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-4 space-y-3">
            <BrandMark light />
            <p className="text-xs sm:text-sm text-slate-400 max-w-sm leading-relaxed">
              {t(
                'Smart Energy Decisions for Every Indian Household. Electricity bill verification, verified government scheme discovery, rooftop solar planning, and bilingual consumer guidance.',
                'हर भारतीय परिवार के लिए स्मार्ट ऊर्जा निर्णय। बिजली बिल जांच, सत्यापित सरकारी योजना खोज, रूफटॉप सोलर प्लानिंग और हिन्दी/अंग्रेज़ी उपभोक्ता सहायता।'
              )}
            </p>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-xs sm:text-sm">
            <p className="font-semibold text-white">{t('Services', 'सेवाएं')}</p>
            <ul className="space-y-2 text-slate-400">
              <li><a href="#estimator" className="hover:text-white transition-colors">{t('Savings Estimator', 'बचत अनुमान')}</a></li>
              <li><a href="#services" className="hover:text-white transition-colors">{t('Bill Verification', 'बिल सत्यापन')}</a></li>
              <li><a href="#solar" className="hover:text-white transition-colors">{t('Solar Subsidy', 'सोलर सब्सिडी')}</a></li>
              <li><Link to="/auth/register" className="hover:text-white transition-colors">{t('Create Account', 'खाता बनाएं')}</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-xs sm:text-sm">
            <p className="font-semibold text-white">{t('Official Reference Portals', 'आधिकारिक संदर्भ पोर्टल')}</p>
            <ul className="space-y-2 text-slate-400">
              <li>
                <a href="https://pmsuryaghar.gov.in/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1">
                  <span>{t('PM Surya Ghar National Portal', 'पीएम सूर्य घर राष्ट्रीय पोर्टल')}</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </li>
              <li>
                <a href="https://pmkusum.mnre.gov.in/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1">
                  <span>{t('PM-KUSUM Ministry Portal', 'पीएम-कुसुम मंत्रालय पोर्टल')}</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </li>
              <li>
                <a href="https://consumerhelpline.gov.in/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors inline-flex items-center gap-1">
                  <span>{t('National Consumer Helpline', 'राष्ट्रीय उपभोक्ता हेल्पलाइन')}</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-xs sm:text-sm">
            <p className="font-semibold text-white">{t('Contact & Public Notice', 'संपर्क व सार्वजनिक सूचना')}</p>
            <p className="text-slate-400 font-mono text-xs">support@bijlisense.in</p>
            <p className="text-xs text-slate-400 leading-relaxed pt-1">
              {t(
                'BijliSense AI is an independent consumer utility platform. Solar, tariff, and subsidy figures are indicative estimates; always confirm final approvals on official government or DISCOM portals.',
                'बिजलीसेन्स एआई एक स्वतंत्र उपभोक्ता ऊर्जा प्लेटफ़ॉर्म है। सोलर, टैरिफ और सब्सिडी आंकड़े अनुमानित हैं; अंतिम पुष्टि हमेशा आधिकारिक सरकारी या बिजली विभाग पोर्टल पर करें।'
              )}
            </p>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-6 py-4 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>© 2026 {t('BijliSense AI', 'बिजलीसेन्स एआई')}</span>
            <span>{t('Indian Household Energy & Consumer Benefits Platform', 'भारतीय घरेलू ऊर्जा एवं उपभोक्ता लाभ प्लेटफ़ॉर्म')}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
