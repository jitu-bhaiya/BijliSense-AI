import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  LogOut,
  Menu,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import { LanguageToggle } from '../components/LanguageToggle.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';

const ADMIN_NAV_ITEMS = [
  { to: '/admin', end: true, en: 'Admin Overview', hi: 'एडमिन अवलोकन', icon: BarChart3 },
  { to: '/admin/households', end: false, en: 'Households & Roles', hi: 'परिवार और भूमिकाएं', icon: Users },
  { to: '/admin/activity', end: false, en: 'Audit & Solar Activity', hi: 'ऑडिट और सोलर गतिविधि', icon: Activity },
];

const ADMIN_ROUTE_TITLES: Record<string, { en: string; hi: string }> = {
  '/admin': { en: 'Admin Dashboard', hi: 'एडमिन डैशबोर्ड' },
  '/admin/households': { en: 'Household Directory & Roles', hi: 'परिवार निर्देशिका और भूमिकाएं' },
  '/admin/activity': { en: 'Platform Activity & Moderation', hi: 'प्लेटफ़ॉर्म गतिविधि और मॉडरेशन' },
};

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { language, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const routeEntry = ADMIN_ROUTE_TITLES[location.pathname];
  const currentTitle = routeEntry
    ? language === 'hi'
      ? routeEntry.hi
      : routeEntry.en
    : t('Admin Dashboard', 'एडमिन डैशबोर्ड');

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
    navigate('/auth/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#091529] text-slate-200 px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] border-r border-white/10 pt-safe">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <NavLink to="/admin" onClick={() => setMobileMenuOpen(false)}>
            <BrandMark light />
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-white/10"
            aria-label={t('Close navigation menu', 'नेविगेशन मेनू बंद करें')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-2 rounded-lg bg-teal-500/15 border border-teal-400/25 px-3 py-2 flex items-center gap-2 text-xs font-semibold text-teal-300">
          <Shield className="h-4 w-4 shrink-0" />
          <span>{t('Administrator Console', 'एडमिनिस्ट्रेटर कंसोल')}</span>
        </div>

        <nav className="space-y-1" aria-label="Admin Navigation">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{language === 'hi' ? item.hi : item.en}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-white/10 pt-4 space-y-3 px-2">
        <div className="text-xs text-slate-300 space-y-0.5">
          <p className="font-medium text-white truncate">
            {user?.fullName || t('System Administrator', 'सिस्टम एडमिनिस्ट्रेटर')}
          </p>
          <p className="text-teal-300/90 text-[11px] font-medium">
            {t('Admin Account', 'एडमिन खाता')}
          </p>
          <p className="text-slate-400 truncate">{user?.email || t('Admin', 'एडमिन')}</p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t('Sign Out', 'साइन आउट')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden overscroll-contain" role="dialog" aria-modal="true" aria-label={t('Admin navigation menu', 'एडमिन नेविगेशन मेनू')}>
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-dvh shadow-xl overscroll-contain">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 transition-colors">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label={t('Open navigation menu', 'नेविगेशन मेनू खोलें')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 min-w-0">
              <span className="hidden sm:inline text-teal-700 dark:text-teal-400 font-semibold whitespace-nowrap shrink-0">
                {t('BijliSense Admin', 'बिजलीसेन्स एडमिन')}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-display text-sm sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <LanguageToggle variant="compact" />
            <ThemeToggle variant="compact" />
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t('Sign Out', 'साइन आउट')}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] max-w-[1320px] w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
