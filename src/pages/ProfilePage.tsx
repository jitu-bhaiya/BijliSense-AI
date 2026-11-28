import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { LanguageToggle } from '../components/LanguageToggle.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { authApi } from '../services/api.ts';
import { INDIAN_STATES, ROOF_TYPES } from '../utils/indianStates.ts';
import { translateRoofType, translateState } from '../utils/i18nHelpers.ts';

const inputCls =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

export default function ProfilePage() {
  const { user, setUserState } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi'>(
    user?.preferredLanguage || 'en'
  );
  const [state, setState] = useState(user?.profile?.state || 'Karnataka');
  const [city, setCity] = useState(user?.profile?.city || '');
  const [electricityProvider, setElectricityProvider] = useState(
    user?.profile?.electricityProvider || ''
  );
  const [familyMembers, setFamilyMembers] = useState(user?.profile?.familyMembers || 4);
  const [homeType, setHomeType] = useState(user?.profile?.homeType || '3BHK Apartment');
  const [rooftopAreaSqft, setRooftopAreaSqft] = useState(
    user?.profile?.rooftopAreaSqft ? String(user.profile.rooftopAreaSqft) : ''
  );
  const [roofType, setRoofType] = useState(user?.profile?.roofType || 'Flat RCC Concrete');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      const res = await authApi.updateProfile({
        fullName,
        preferredLanguage,
        state,
        city,
        electricityProvider,
        familyMembers,
        homeType,
        rooftopAreaSqft: rooftopAreaSqft.trim() ? Number(rooftopAreaSqft) : null,
        roofType,
      });
      setUserState(res.user);
      setLanguage(preferredLanguage);
      setSavedMsg(t('Household profile saved.', 'घरेलू प्रोफ़ाइल सहेजी गई।'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          {t('Household Profile & Preferences', 'घरेलू प्रोफ़ाइल व प्राथमिकताएं')}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t(
            'Keep your location, DISCOM, display theme, and rooftop details updated for sharper AI & solar guidance.',
            'बेहतर एआई व सोलर सलाह के लिए अपना स्थान, बिजली कंपनी, भाषा और थीम अपडेट रखें।'
          )}
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 text-sm text-red-800 dark:text-red-300">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedMsg && (
        <div className="flex items-start gap-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 p-3 text-sm text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Full Name', 'पूरा नाम')}
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Email (Read-Only)', 'ईमेल (बदला नहीं जा सकता)')}
            </label>
            <input
              id="prof-email"
              type="email"
              disabled
              value={user?.email || t('Not linked', 'लिंक नहीं')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-sm text-slate-500 dark:text-slate-400"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Mobile Number (Read-Only)', 'मोबाइल नंबर (बदला नहीं जा सकता)')}
            </label>
            <input
              id="prof-phone"
              type="text"
              disabled
              value={user?.phone || t('Not linked', 'लिंक नहीं')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-sm text-slate-500 dark:text-slate-400 font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-state" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('State', 'राज्य')}
            </label>
            <select
              id="prof-state"
              value={state}
              onChange={(e) => setState(e.target.value)}
              className={inputCls}
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {translateState(s, language)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="prof-city" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('City', 'शहर')}
            </label>
            <input
              id="prof-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="prof-provider" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Electricity Provider', 'बिजली कंपनी')}
            </label>
            <input
              id="prof-provider"
              type="text"
              value={electricityProvider}
              onChange={(e) => setElectricityProvider(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="prof-family" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Family Members', 'परिवार के सदस्य')}
            </label>
            <input
              id="prof-family"
              type="number"
              min={1}
              max={20}
              value={familyMembers}
              onChange={(e) => setFamilyMembers(Number(e.target.value) || 1)}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="prof-home" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Home Type', 'घर का प्रकार')}
            </label>
            <input
              id="prof-home"
              type="text"
              value={homeType}
              onChange={(e) => setHomeType(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-area" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Rooftop Area (sq ft)', 'छत का क्षेत्रफल (वर्ग फुट)')}
            </label>
            <input
              id="prof-area"
              type="number"
              min={0}
              value={rooftopAreaSqft}
              onChange={(e) => setRooftopAreaSqft(e.target.value)}
              placeholder={t('Optional', 'वैकल्पिक')}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="prof-roof" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('Roof Type', 'छत का प्रकार')}
            </label>
            <select
              id="prof-roof"
              value={roofType}
              onChange={(e) => setRoofType(e.target.value)}
              className={inputCls}
            >
              {ROOF_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {translateRoofType(rt, language)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('Default AI & Account Language', 'डिफ़ॉल्ट भाषा (एआई व अकाउंट)')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreferredLanguage('en');
                  setLanguage('en');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                  preferredLanguage === 'en'
                    ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-600 text-teal-800 dark:text-teal-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreferredLanguage('hi');
                  setLanguage('hi');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                  preferredLanguage === 'hi'
                    ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-600 text-teal-800 dark:text-teal-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('App Interface Language', 'ऐप की भाषा')}
            </label>
            <LanguageToggle />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t('Display Theme (Bright / Dark)', 'थीम (ब्राइट / डार्क)')}
            </label>
            <ThemeToggle />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60"
          >
            {saving ? t('Saving Profile...', 'सहेजा जा रहा है...') : t('Save Changes', 'बदलाव सहेजें')}
          </button>
        </div>
      </form>
    </div>
  );
}
