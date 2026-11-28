import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FileWarning,
  Landmark,
  PhoneCall,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { govHelpApi } from '../services/api.ts';
import { INDIAN_STATES } from '../utils/indianStates.ts';
import { copyTextToClipboard } from '../utils/clipboard.ts';
import { translateState } from '../utils/i18nHelpers.ts';
import {
  NATIONAL_POWER_HELPLINES,
  resolveDiscomHelpline,
  sanitizeTelHref,
} from '../data/helplines.ts';

export default function GovHelpHubPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [savedComplaintsCount, setSavedComplaintsCount] = useState<number>(0);
  const [activeSchemesCount, setActiveSchemesCount] = useState<number | null>(null);

  const userState = user?.profile?.state || 'Maharashtra';
  const userDiscom = user?.profile?.electricityProvider || '';
  const [selectedHelplineState, setSelectedHelplineState] = useState<string>(userState);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  useEffect(() => {
    if (user?.profile?.state) {
      setSelectedHelplineState(user.profile.state);
    }
  }, [user?.profile?.state]);

  const stateHelpline = resolveDiscomHelpline(
    selectedHelplineState,
    selectedHelplineState === userState ? userDiscom : undefined
  );

  const handleCopyHelpline = async (num: string) => {
    const ok = await copyTextToClipboard(num);
    if (ok) {
      setCopiedNum(num);
      window.setTimeout(() => setCopiedNum(null), 1800);
    }
  };

  useEffect(() => {
    let mounted = true;
    Promise.all([
      govHelpApi.listComplaints().catch(() => ({ complaints: [] })),
      govHelpApi
        .getSchemes({
          state: userState,
          discom: userDiscom,
          consumerCategory: 'domestic',
          connectionType: 'residential',
        })
        .catch(() => null),
    ]).then(([complaintsRes, schemesRes]) => {
      if (!mounted) return;
      setSavedComplaintsCount(complaintsRes.complaints.length);
      if (schemesRes) {
        setActiveSchemesCount(schemesRes.summary.confirmed + schemesRes.summary.potential);
      }
    });
    return () => {
      mounted = false;
    };
  }, [userState, userDiscom]);

  const cards = [
    {
      to: '/app/gov-help/benefits',
      icon: Landmark,
      accent: 'text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/70',
      title: t('Government Benefit Finder', 'सरकारी लाभ व योजना खोजक'),
      subtitle: t(
        'Discover verified central and state electricity subsidies based on your state, DISCOM, and connection type.',
        'अपने राज्य, बिजली कंपनी और कनेक्शन के आधार पर सत्यापित केंद्रीय व राज्य बिजली सब्सिडी योजनाएं खोजें।'
      ),
      bullets: [
        t('PM Surya Ghar, PM-KUSUM & verified state electricity subsidies', 'पीएम सूर्य घर, पीएम-कुसुम व सत्यापित राज्य बिजली सब्सिडी'),
        t('Confirmed vs. potential eligibility clarity & document checklists', 'पुष्ट बनाम संभावित पात्रता और आवश्यक दस्तावेज़ सूची'),
        t('Step-by-step application guides with official government portals', 'आधिकारिक सरकारी पोर्टल लिंक व चरणबद्ध आवेदन गाइड'),
      ],
      stat:
        activeSchemesCount !== null
          ? t(
              `${activeSchemesCount} schemes matched for ${userState}`,
              `${translateState(userState, 'hi')} के लिए ${activeSchemesCount} योजनाएं उपलब्ध`
            )
          : t(`Tailored for ${userState}`, `${translateState(userState, 'hi')} के लिए तैयार`),
      cta: t('Explore Government Schemes', 'सरकारी योजनाएं देखें'),
    },
    {
      to: '/app/gov-help/solar-subsidy',
      icon: Sun,
      accent: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/70',
      title: t('Solar Subsidy Calculator', 'सोलर सब्सिडी कैलकुलेटर'),
      subtitle: t(
        'Calculate rooftop solar system capacity, installation cost, central/state subsidies, payback period, and 10-year bill comparison.',
        'रूफटॉप सोलर क्षमता, लागत, केंद्रीय/राज्य सब्सिडी, पेबैक अवधि और 10-वर्षीय बिजली बिल तुलना की गणना करें।'
      ),
      bullets: [
        t('Deterministic backend calculations for residential, RWA & commercial', 'घरेलू, आरडब्ल्यूए और व्यावसायिक के लिए सटीक गणना'),
        t('Strict residential vs. commercial subsidy rules (₹0 commercial subsidy)', 'व्यावसायिक व मौजूदा सोलर कनेक्शन के लिए सख्त पात्रता नियम'),
        t('Interactive cost breakdown & Before vs. After solar expense charts', 'इंटरैक्टिव लागत विवरण व सोलर से पहले/बाद तुलना चार्ट'),
      ],
      stat: t('PM Surya Ghar up to ₹78,000 (Residential)', 'पीएम सूर्य घर अधिकतम ₹78,000 (घरेलू)'),
      cta: t('Open Subsidy Calculator', 'सब्सिडी कैलकुलेटर खोलें'),
    },
    {
      to: '/app/gov-help/complaints',
      icon: FileWarning,
      accent: 'text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/70',
      title: t('Electricity Complaint Assistant', 'बिजली शिकायत सहायक'),
      subtitle: t(
        'Understand billing or meter issues, generate formal DISCOM complaints in Hindi or English, and track resolution steps.',
        'अधिक बिल, खराब मीटर या बिजली कटौती समझें, हिंदी/अंग्रेज़ी में औपचारिक शिकायत तैयार करें और स्थिति ट्रैक करें।'
      ),
      bullets: [
        t('AI-assisted diagnosis & formal complaint drafting (Hindi / English)', 'एआई समस्या विश्लेषण व हिंदी/अंग्रेज़ी में औपचारिक शिकायत ड्राफ्ट'),
        t('Official DISCOM portals, 1912 helpline & CGRF/Ombudsman roadmap', 'आधिकारिक बिजली पोर्टल, 1912 हेल्पलाइन व सीजीआरएफ एस्केलेशन गाइड'),
        t('Personal complaint tracker with reference numbers & manual status updates', 'रेफरेंस नंबर व मैनुअल स्टेटस अपडेट के साथ शिकायत इतिहास'),
      ],
      stat: t(
        `${savedComplaintsCount} saved complaint${savedComplaintsCount === 1 ? '' : 's'} tracked`,
        `${savedComplaintsCount} सहेजी गई शिकायतें`
      ),
      cta: t('Draft or Track Complaint', 'शिकायत लिखें या ट्रैक करें'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2 max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
            <ShieldCheck className="h-4 w-4" />
            <span>{t('Verified Government Sources & Consumer Rights', 'सत्यापित सरकारी स्रोत व उपभोक्ता अधिकार')}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0A192F] dark:text-white tracking-tight">
            {t('Government Benefits & Help', 'सरकारी लाभ व सहायता केंद्र')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t(
              'Access verified central and state electricity schemes, calculate accurate rooftop solar subsidies, and draft formal DISCOM grievance letters with official escalation guidance.',
              'सत्यापित केंद्र व राज्य बिजली योजनाएं खोजें, सटीक रूफटॉप सोलर सब्सिडी की गणना करें, और आधिकारिक एस्केलेशन गाइड के साथ औपचारिक बिजली शिकायत तैयार करें।'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href="tel:1912"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 hover:border-teal-600 px-4 py-2.5 text-xs space-y-0.5 transition-colors"
          >
            <p className="text-slate-500 dark:text-slate-400 font-medium">
              {t('National Power Helpline', 'राष्ट्रीय बिजली हेल्पलाइन')}
            </p>
            <div className="flex items-center gap-1.5 font-mono text-base font-bold text-[#0A192F] dark:text-white tabular-nums">
              <PhoneCall className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>1912</span>
            </div>
          </a>
          <a
            href="https://pmsuryaghar.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-xs font-semibold text-[#0A192F] dark:text-slate-200 hover:border-teal-600 transition-colors"
          >
            <span>pmsuryaghar.gov.in</span>
            <ExternalLink className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
          </a>
        </div>
      </div>

      {/* Three Service Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.to}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6 hover:border-teal-600/60 dark:hover:border-teal-500/50 transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className={`h-10 w-10 rounded-lg border flex items-center justify-center ${card.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-right">
                    {card.stat}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-bold text-[#0A192F] dark:text-white">
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {card.subtitle}
                  </p>
                </div>

                <ul className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {card.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                to={card.to}
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg text-xs sm:text-sm font-semibold bg-[#0A192F] dark:bg-teal-600 text-white hover:bg-[#132A4A] dark:hover:bg-teal-500 transition-colors"
              >
                <span>{card.cta}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          );
        })}
      </div>

      {/* Verified Electricity & Solar Helpline Directory (Unified Hairline Ledger) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] dark:bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <PhoneCall className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#0A192F] dark:text-white">
                {t('Verified Electricity & Solar Helpline Directory', 'सत्यापित बिजली व सोलर हेल्पलाइन निर्देशिका')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t(
                  'Call official toll-free national and state DISCOM helplines directly for outages, billing disputes, or solar queries.',
                  'बिजली कटौती, गलत बिल या सोलर सब्सिडी सहायता के लिए सीधे आधिकारिक टोल-फ्री हेल्पलाइन पर कॉल करें।'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="hub-helpline-state" className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {t('State:', 'राज्य:')}
            </label>
            <select
              id="hub-helpline-state"
              value={selectedHelplineState}
              onChange={(e) => setSelectedHelplineState(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs sm:text-sm font-medium text-[#0A192F] dark:text-slate-100"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {translateState(st, language)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
          {/* Selected State DISCOM Helpline Column */}
          <div className="p-5 bg-teal-50/35 dark:bg-teal-950/20 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {language === 'hi'
                  ? `${translateState(selectedHelplineState, 'hi')} बिजली विभाग`
                  : `${selectedHelplineState} DISCOM`}
              </p>
              <p className="text-xs font-bold text-[#0A192F] dark:text-white">
                {language === 'hi' ? stateHelpline.discomLabelHi : stateHelpline.discomLabel}
              </p>
              <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
                <a
                  href={sanitizeTelHref(stateHelpline.primaryNumber)}
                  className="font-mono text-xl font-bold text-[#0A192F] dark:text-white hover:text-teal-700 dark:hover:text-teal-300 tabular-nums"
                >
                  {stateHelpline.primaryNumber}
                </a>
                {stateHelpline.alternateNumbers?.map((alt) => (
                  <a
                    key={alt}
                    href={sanitizeTelHref(alt)}
                    className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 tabular-nums"
                  >
                    {alt}
                  </a>
                ))}
              </div>
              {stateHelpline.whatsappOrSms && (
                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  {language === 'hi' && stateHelpline.whatsappOrSmsHi
                    ? stateHelpline.whatsappOrSmsHi
                    : stateHelpline.whatsappOrSms}
                </p>
              )}
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {language === 'hi' ? stateHelpline.noteHi : stateHelpline.noteEn}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-teal-200/70 dark:border-teal-800/50">
              <a
                href={sanitizeTelHref(stateHelpline.primaryNumber)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold transition-colors"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{t('Call Now', 'कॉल करें')}</span>
              </a>
              <a
                href={stateHelpline.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline ml-auto"
              >
                <span>{t('Portal', 'पोर्टल')}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {/* 3 National Helplines */}
          {NATIONAL_POWER_HELPLINES.map((item) => (
            <div
              key={item.id}
              className="p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#0A192F] dark:text-white">
                  {language === 'hi' ? item.titleHi : item.titleEn}
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <a
                    href={sanitizeTelHref(item.number)}
                    className="font-mono text-xl font-bold text-[#0A192F] dark:text-white hover:text-teal-700 dark:hover:text-teal-400 tabular-nums"
                  >
                    {item.number}
                  </a>
                  {item.alternateNumber && (
                    <a
                      href={sanitizeTelHref(item.alternateNumber)}
                      className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-teal-600 tabular-nums"
                    >
                      / {item.alternateNumber}
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {language === 'hi' ? item.descHi : item.descEn}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <a
                  href={sanitizeTelHref(item.number)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A192F] dark:bg-slate-800 hover:bg-[#132A4A] dark:hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  <span>{t('Call', 'कॉल')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyHelpline(item.number)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {copiedNum === item.number ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedNum === item.number ? t('Copied', 'कॉपी हुआ') : t('Copy', 'कॉपी')}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Transparency Note */}
      <div className="rounded-xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        <strong className="text-slate-800 dark:text-slate-200">
          {t('Official Source Transparency:', 'आधिकारिक स्रोत पारदर्शिता:')}
        </strong>{' '}
        {t(
          'BijliSense AI provides verified scheme guidelines, deterministic solar subsidy estimates, and formal grievance drafting. We are not a government agency and do not automatically file applications or complaints on government/DISCOM portals—always complete final submission on the official linked portal.',
          'बिजलीसेन्स एआई सत्यापित सरकारी योजनाओं की जानकारी, सटीक सोलर सब्सिडी अनुमान और औपचारिक शिकायत ड्राफ्ट प्रदान करता है। हम कोई सरकारी एजेंसी नहीं हैं और आपके लिए सरकारी या बिजली विभाग के पोर्टल पर स्वतः आवेदन जमा नहीं करते—अंतिम आवेदन हमेशा दिए गए आधिकारिक पोर्टल पर करें।'
        )}
      </div>
    </div>
  );
}
