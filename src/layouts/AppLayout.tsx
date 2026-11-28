import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Calculator,
  ChevronRight,
  DownloadCloud,
  FileSpreadsheet,
  FileWarning,
  FolderClock,
  Landmark,
  Lightbulb,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  PhoneCall,
  ShieldCheck,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import { LanguageToggle } from '../components/LanguageToggle.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { translateCity, translateState } from '../utils/i18nHelpers.ts';

interface NavGroup {
  labelEn: string;
  labelHi: string;
  items: Array<{
    to: string;
    en: string;
    hi: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelEn: 'Bills & Analytics',
    labelHi: 'बिजली बिल व विश्लेषण',
    items: [
      { to: '/app/dashboard', en: 'Dashboard', hi: 'डैशबोर्ड', icon: BarChart3 },
      { to: '/app/fetch-bill', en: 'Fetch & Analyze Bill', hi: 'बिल फ़ेच व विश्लेषण', icon: DownloadCloud },
      { to: '/app/analyzer', en: 'Bill Scan & Compare', hi: 'बिल स्कैन व तुलना', icon: FileSpreadsheet },
      { to: '/app/tools', en: 'Smart Tools', hi: 'स्मार्ट टूल्स', icon: Calculator },
      { to: '/app/reports', en: 'Reports & History', hi: 'रिपोर्ट व इतिहास', icon: FolderClock },
    ],
  },
  {
    labelEn: 'Guidance & Solar',
    labelHi: 'सलाह व सोलर',
    items: [
      { to: '/app/assistant', en: 'AI Assistant & Voice', hi: 'एआई सहायक व वॉइस', icon: MessageSquare },
      { to: '/app/recommendations', en: 'Saving Tips', hi: 'बचत सुझाव', icon: Lightbulb },
      { to: '/app/solar', en: 'Solar Guidance', hi: 'सोलर मार्गदर्शन', icon: Sun },
      { to: '/app/energy-map', en: 'Solar & DISCOM Map', hi: 'सोलर व बिजली दफ्तर मैप', icon: MapPin },
    ],
  },
  {
    labelEn: 'Government Benefits & Help',
    labelHi: 'सरकारी लाभ व सहायता',
    items: [
      { to: '/app/gov-help', en: 'Benefits & Help Hub', hi: 'लाभ व सहायता केंद्र', icon: ShieldCheck },
      { to: '/app/gov-help/benefits', en: 'Gov Benefit Finder', hi: 'सरकारी योजना खोजक', icon: Landmark },
      { to: '/app/gov-help/solar-subsidy', en: 'Solar Subsidy Calc', hi: 'सोलर सब्सिडी कैलकुलेटर', icon: Sun },
      { to: '/app/gov-help/complaints', en: 'Complaint Assistant', hi: 'बिजली शिकायत सहायक', icon: FileWarning },
    ],
  },
  {
    labelEn: 'Account',
    labelHi: 'खाता',
    items: [
      { to: '/app/profile', en: 'Household Profile', hi: 'घरेलू प्रोफ़ाइल', icon: UserCircle },
    ],
  },
];

const ROUTE_META: Record<
  string,
  { sectionEn: string; sectionHi: string; en: string; hi: string }
> = {
  '/app/dashboard': {
    sectionEn: 'Consumer Portal',
    sectionHi: 'उपभोक्ता पोर्टल',
    en: 'Dashboard',
    hi: 'डैशबोर्ड',
  },
  '/app/fetch-bill': {
    sectionEn: 'Bills & Analytics',
    sectionHi: 'बिजली बिल व विश्लेषण',
    en: 'Fetch & Analyze Electricity Bill',
    hi: 'बिजली बिल फ़ेच व विश्लेषण',
  },
  '/app/analyzer': {
    sectionEn: 'Bills & Analytics',
    sectionHi: 'बिजली बिल व विश्लेषण',
    en: 'Bill Scan & Comparison',
    hi: 'बिल स्कैन व तुलना',
  },
  '/app/tools': {
    sectionEn: 'Bills & Analytics',
    sectionHi: 'बिजली बिल व विश्लेषण',
    en: 'Smart Energy Tools',
    hi: 'स्मार्ट ऊर्जा टूल्स',
  },
  '/app/reports': {
    sectionEn: 'Bills & Analytics',
    sectionHi: 'बिजली बिल व विश्लेषण',
    en: 'Reports & History',
    hi: 'रिपोर्ट व इतिहास',
  },
  '/app/assistant': {
    sectionEn: 'Guidance & Solar',
    sectionHi: 'सलाह व सोलर',
    en: 'AI Assistant & Voice',
    hi: 'एआई सहायक व वॉइस',
  },
  '/app/energy-map': {
    sectionEn: 'Guidance & Solar',
    sectionHi: 'सलाह व सोलर',
    en: 'Solar, DISCOM & EV Map',
    hi: 'सोलर, बिजली दफ्तर व ईवी मैप',
  },
  '/app/recommendations': {
    sectionEn: 'Guidance & Solar',
    sectionHi: 'सलाह व सोलर',
    en: 'Saving Tips',
    hi: 'बचत सुझाव',
  },
  '/app/solar': {
    sectionEn: 'Guidance & Solar',
    sectionHi: 'सलाह व सोलर',
    en: 'Rooftop Solar Guidance',
    hi: 'रूफटॉप सोलर मार्गदर्शन',
  },
  '/app/gov-help': {
    sectionEn: 'Government Benefits & Help',
    sectionHi: 'सरकारी लाभ व सहायता',
    en: 'Benefits & Help Hub',
    hi: 'लाभ व सहायता केंद्र',
  },
  '/app/gov-help/benefits': {
    sectionEn: 'Government Benefits & Help',
    sectionHi: 'सरकारी लाभ व सहायता',
    en: 'Government Benefit Finder',
    hi: 'सरकारी योजना खोजक',
  },
  '/app/gov-help/solar-subsidy': {
    sectionEn: 'Government Benefits & Help',
    sectionHi: 'सरकारी लाभ व सहायता',
    en: 'Solar Subsidy Calculator',
    hi: 'सोलर सब्सिडी कैलकुलेटर',
  },
  '/app/gov-help/complaints': {
    sectionEn: 'Government Benefits & Help',
    sectionHi: 'सरकारी लाभ व सहायता',
    en: 'Electricity Complaint Assistant',
    hi: 'बिजली शिकायत सहायक',
  },
  '/app/profile': {
    sectionEn: 'Account',
    sectionHi: 'खाता',
    en: 'Household Profile',
    hi: 'घरेलू प्रोफ़ाइल',
  },
};

function getInitials(name?: string | null): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { language, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const routeEntry = ROUTE_META[location.pathname];
  const currentSection = routeEntry
    ? language === 'hi'
      ? routeEntry.sectionHi
      : routeEntry.sectionEn
    : t('Consumer Portal', 'उपभोक्ता पोर्टल');
  const currentTitle = routeEntry
    ? language === 'hi'
      ? routeEntry.hi
      : routeEntry.en
    : t('Workspace', 'वर्कस्पेस');

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#071426] text-slate-200 border-r border-white/[0.08] pt-safe">
      {/* Subtle 2px Institutional Top Accent */}
      <div className="h-[2px] w-full flex shrink-0" aria-hidden="true">
        <div className="flex-1 bg-teal-500/80" />
        <div className="flex-1 bg-amber-500/75" />
      </div>

      <div className="flex flex-col flex-1 min-h-0 px-3.5 py-4 gap-5">
        <div className="flex items-center justify-between px-2.5 shrink-0">
          <NavLink to="/" onClick={() => setMobileMenuOpen(false)}>
            <BrandMark light />
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-white/10 transition-colors"
            aria-label={t('Close navigation menu', 'नेविगेशन मेनू बंद करें')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav
          className="flex-1 overflow-y-auto sidebar-scroll space-y-5 pr-1"
          aria-label={t('Workspace Navigation', 'पोर्टल नेविगेशन')}
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.labelEn} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-medium text-slate-400 tracking-wide">
                {language === 'hi' ? group.labelHi : group.labelEn}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/app/gov-help'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap ${
                        isActive
                          ? 'bg-white/[0.10] text-white ring-1 ring-inset ring-teal-400/30'
                          : 'text-slate-300/90 hover:bg-white/[0.05] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive ? 'text-teal-300' : 'text-slate-400 group-hover:text-slate-200'
                          }`}
                        />
                        <span className="truncate">{language === 'hi' ? item.hi : item.en}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Institutional Helpline + Account Footer */}
      <div className="px-3.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 border-t border-white/[0.08] space-y-3 shrink-0">
        <a
          href="tel:1912"
          className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] px-3 py-2 text-xs transition-colors"
        >
          <span className="inline-flex items-center gap-2 text-slate-300 font-medium truncate">
            <PhoneCall className="h-3.5 w-3.5 text-teal-300 shrink-0" />
            <span className="truncate">{t('Power Helpline', 'बिजली हेल्पलाइन')}</span>
          </span>
          <span className="font-mono font-bold text-white tabular-nums shrink-0">1912</span>
        </a>

        <div className="flex items-center gap-2.5 px-1.5">
          <div className="h-8 w-8 rounded-lg bg-teal-500/20 border border-teal-400/25 text-teal-200 font-display text-xs font-bold flex items-center justify-center shrink-0">
            {getInitials(user?.fullName)}
          </div>
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-semibold text-white truncate">
              {user?.fullName || t('Household User', 'उपयोगकर्ता')}
            </p>
            <p className="text-slate-400 text-[11px] truncate">
              {user?.profile?.city
                ? `${translateCity(user.profile.city, language)}, ${translateState(user.profile.state, language)}`
                : user?.role === 'admin'
                  ? t('Administrator', 'एडमिनिस्ट्रेटर')
                  : user?.email || user?.phone}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.07] hover:text-white transition-colors"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          <span>{t('Sign Out', 'साइन आउट')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#F4F7FA] dark:bg-[#060C18] text-[#0A192F] dark:text-slate-100 flex transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden overscroll-contain" role="dialog" aria-modal="true" aria-label={t('Navigation menu', 'नेविगेशन मेनू')}>
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[86vw] h-dvh shadow-2xl overscroll-contain">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0A1322]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 transition-colors">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              aria-label={t('Open navigation menu', 'नेविगेशन मेनू खोलें')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-1.5 min-w-0 text-sm">
              <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {currentSection}
              </span>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-slate-400 shrink-0" />
              <h1 className="font-display text-sm sm:text-base font-bold text-[#0A192F] dark:text-white truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <LanguageToggle variant="compact" />
            <ThemeToggle variant="compact" />
            <NavLink
              to="/app/analyzer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0A192F] dark:bg-teal-600 hover:bg-[#132A4A] dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{t('Scan Bill', 'बिल स्कैन करें')}</span>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:pb-10 max-w-[1320px] w-full mx-auto min-w-0">
          <Outlet />
        </main>

        {/* Mobile Bottom Quick-Nav (iPhone Safe-Area Aware) */}
        <nav
          aria-label={t('Mobile quick navigation', 'मोबाइल त्वरित नेविगेशन')}
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0A1322]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
        >
          <div className="grid grid-cols-4 h-14 px-1">
            {[
              { to: '/app/dashboard', en: 'Home', hi: 'होम', icon: BarChart3 },
              { to: '/app/fetch-bill', en: 'Fetch Bill', hi: 'बिल फ़ेच', icon: DownloadCloud },
              { to: '/app/gov-help', en: 'Benefits', hi: 'सरकारी लाभ', icon: ShieldCheck },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[11px] font-medium transition-colors px-1 ${
                      isActive
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate max-w-full">{language === 'hi' ? tab.hi : tab.en}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center min-h-[44px] gap-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-[#0A192F] dark:hover:text-white px-1"
            >
              <Menu className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full">{t('Menu', 'मेनू')}</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
