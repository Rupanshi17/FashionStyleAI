import { useState, type FormEvent } from 'react';
import { Download, LogOut, Trash2 } from 'lucide-react';
import { authFetch, logOut } from '../lib/firebase.ts';
import type { UserProfile } from '../types.ts';

interface ProfileSettingsViewProps {
  profile: UserProfile;
  onRefreshProfile: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export function ProfileSettingsView({
  profile,
  onRefreshProfile,
  onError,
  onNotice,
}: ProfileSettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [location, setLocation] = useState(profile.location || 'Singapore');
  const [budgetMonthly, setBudgetMonthly] = useState(profile.budgetMonthly || 300);
  const [clothingSize, setClothingSize] = useState(profile.clothingSize || 'M');
  const [shoeSize, setShoeSize] = useState(profile.shoeSize || '38');
  const [colorsText, setColorsText] = useState((profile.preferredColors || []).join(', '));
  const [stylesText, setStylesText] = useState((profile.preferredStyles || []).join(', '));
  const [occasionsText, setOccasionsText] = useState(
    (profile.preferredOccasions || []).join(', '),
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(profile.notificationsEnabled);
  const [weatherAlertsEnabled, setWeatherAlertsEnabled] = useState(profile.weatherAlertsEnabled);
  const [laundryWarningsEnabled, setLaundryWarningsEnabled] = useState(
    profile.laundryWarningsEnabled,
  );
  const [privacyHideProfile, setPrivacyHideProfile] = useState(profile.privacyHideProfile);
  const [subscriptionTier, setSubscriptionTier] = useState(profile.subscriptionTier || 'Free');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const splitList = (s: string) =>
        s
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);

      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          location,
          budgetMonthly: Number(budgetMonthly) || 0,
          clothingSize,
          shoeSize,
          preferredColors: splitList(colorsText),
          preferredStyles: splitList(stylesText),
          preferredOccasions: splitList(occasionsText),
          notificationsEnabled,
          weatherAlertsEnabled,
          laundryWarningsEnabled,
          privacyHideProfile,
          subscriptionTier,
        }),
      });
      if (!res.ok) throw new Error('Could not save profile settings.');
      await onRefreshProfile();
      onNotice('Profile preferences saved.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleExportData() {
    try {
      const res = await authFetch('/api/profile/export');
      if (!res.ok) throw new Error('Export failed.');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `styleai-wardrobe-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotice('Your wardrobe data export has been downloaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Export failed.');
    }
  }

  async function handleDeleteAccount() {
    try {
      await authFetch('/api/profile', { method: 'DELETE' });
      await logOut();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete account.');
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
          Account & Preferences
        </p>
        <h1 className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] mt-1">
          Profile & Settings
        </h1>
      </div>

      {/* Personal Details */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#1e1617]">Personal profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">Display name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">Email</label>
            <input
              value={profile.email}
              disabled
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f2eeee] border border-[#410711]/10 text-sm text-[#655558]"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">
              City (for live weather alerts)
            </label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">
              Monthly budget (USD)
            </label>
            <input
              type="number"
              min={0}
              value={budgetMonthly}
              onChange={(e) => setBudgetMonthly(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">Clothing size</label>
            <input
              value={clothingSize}
              onChange={(e) => setClothingSize(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">Shoe size</label>
            <input
              value={shoeSize}
              onChange={(e) => setShoeSize(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Style Preferences */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#1e1617]">Style preferences</h2>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">
              Preferred colors (comma separated)
            </label>
            <input
              value={colorsText}
              onChange={(e) => setColorsText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">
              Fashion styles (comma separated)
            </label>
            <input
              value={stylesText}
              onChange={(e) => setStylesText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#655558] block mb-1">
              Preferred occasions (comma separated)
            </label>
            <input
              value={occasionsText}
              onChange={(e) => setOccasionsText(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Notifications, Privacy & Membership */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 space-y-3.5">
          <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
            Alerts & privacy
          </h2>
          {[
            {
              label: 'Daily outfit suggestions',
              checked: notificationsEnabled,
              set: setNotificationsEnabled,
            },
            {
              label: 'Live weather dressing alerts',
              checked: weatherAlertsEnabled,
              set: setWeatherAlertsEnabled,
            },
            {
              label: 'Laundry conflict warnings',
              checked: laundryWarningsEnabled,
              set: setLaundryWarningsEnabled,
            },
            {
              label: 'Keep profile private',
              checked: privacyHideProfile,
              set: setPrivacyHideProfile,
            },
          ].map((row) => (
            <label
              key={row.label}
              className="flex items-center justify-between text-sm text-[#1e1617] cursor-pointer"
            >
              <span>{row.label}</span>
              <input
                type="checkbox"
                checked={row.checked}
                onChange={(e) => row.set(e.target.checked)}
                className="w-4 h-4 accent-[#410711]"
              />
            </label>
          ))}
        </div>

        <div className="glass-card rounded-3xl p-6 space-y-3.5">
          <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
            Membership plan
          </h2>
          <p className="text-xs text-[#655558]">
            Choose your preferred StyleAI tier. Live billing checkout activates when Stripe credentials are connected.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-1">
            {['Free', 'Atelier Pro'].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setSubscriptionTier(tier)}
                className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all ${
                  subscriptionTier === tier
                    ? 'bg-[#410711] text-white border-[#410711]'
                    : 'bg-white/80 text-[#1e1617] border-[#410711]/15'
                }`}
              >
                <p className="text-sm font-semibold">{tier}</p>
                <p
                  className={`text-xs mt-0.5 tabular-nums ${
                    subscriptionTier === tier ? 'text-white/80' : 'text-[#655558]'
                  }`}
                >
                  {tier === 'Free' ? '$0 / mo' : '$14 / mo'}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Save & Account Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportData}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/85 border border-[#410711]/15 text-xs font-medium text-[#410711] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON data</span>
          </button>
          <button
            type="button"
            onClick={() => logOut()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/85 border border-[#410711]/15 text-xs font-medium text-[#1e1617] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log out</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/85 border border-[#8f1d2c]/25 text-xs font-medium text-[#8f1d2c] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete account</span>
          </button>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save preferences'}
        </button>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card-strong rounded-3xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-display text-2xl font-semibold text-[#1e1617]">
              Delete your StyleAI account?
            </h3>
            <p className="text-sm text-[#655558]">
              This permanently removes your profile, wardrobe, generated outfits, calendar plans, and studio try-on images.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl text-sm border border-[#410711]/15 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-[#8f1d2c] text-white cursor-pointer"
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
