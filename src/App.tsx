import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  Calendar,
  Home,
  MessageSquare,
  Shirt,
  Sparkles,
  User as UserIcon,
  Wand2,
  X,
} from 'lucide-react';
import { auth, authFetch } from './lib/firebase.ts';
import type {
  AppNotification,
  ChatMessage,
  OutfitRecord,
  PlannerEvent,
  TryOnResult,
  UserProfile,
  WardrobeItem,
  WeatherInfo,
} from './types.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { TryOnStudioView } from './components/TryOnStudioView.tsx';
import { WardrobeView } from './components/WardrobeView.tsx';
import { OutfitGeneratorView } from './components/OutfitGeneratorView.tsx';
import { PlannerView } from './components/PlannerView.tsx';
import { StylistAssistantView } from './components/StylistAssistantView.tsx';
import { ProfileSettingsView } from './components/ProfileSettingsView.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';

type TabKey = 'overview' | 'tryon' | 'wardrobe' | 'outfits' | 'planner' | 'stylist' | 'profile';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Home }> = [
  { key: 'overview', label: 'Atelier', icon: Home },
  { key: 'tryon', label: 'Try-On', icon: Wand2 },
  { key: 'wardrobe', label: 'Wardrobe', icon: Shirt },
  { key: 'outfits', label: 'Outfits', icon: Sparkles },
  { key: 'planner', label: 'Planner', icon: Calendar },
  { key: 'stylist', label: 'Stylist', icon: MessageSquare },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [tab, setTab] = useState<TabKey>('overview');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<OutfitRecord[]>([]);
  const [events, setEvents] = useState<PlannerEvent[]>([]);
  const [tryOns, setTryOns] = useState<TryOnResult[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ kind: 'error' | 'notice'; text: string } | null>(null);
  const [pendingOutfitId, setPendingOutfitId] = useState<number | null>(null);
  const [pendingTryOnItem, setPendingTryOnItem] = useState<WardrobeItem | null>(null);

  const showError = useCallback((text: string) => {
    setToast({ kind: 'error', text });
  }, []);

  const showNotice = useCallback((text: string) => {
    setToast({ kind: 'notice', text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshAll = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingData(true);
    try {
      const [profRes, wardRes, outRes, planRes, tryRes, msgRes, notifRes] =
        await Promise.all([
          authFetch('/api/profile'),
          authFetch('/api/wardrobe'),
          authFetch('/api/outfits'),
          authFetch('/api/planner'),
          authFetch('/api/try-on'),
          authFetch('/api/assistant/messages'),
          authFetch('/api/notifications'),
        ]);

      if (profRes.ok) {
        const { profile: p } = await profRes.json();
        setProfile(p);
        if (p?.location) {
          fetch(`/api/weather?city=${encodeURIComponent(p.location)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (json?.weather) setWeather(json.weather);
            })
            .catch(() => {});
        }
      }
      if (wardRes.ok) setWardrobe((await wardRes.json()).items || []);
      if (outRes.ok) setOutfits((await outRes.json()).outfits || []);
      if (planRes.ok) setEvents((await planRes.json()).events || []);
      if (tryRes.ok) setTryOns((await tryRes.json()).results || []);
      if (msgRes.ok) setMessages((await msgRes.json()).messages || []);
      if (notifRes.ok) setNotifications((await notifRes.json()).notifications || []);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to sync your wardrobe.');
    } finally {
      setLoadingData(false);
    }
  }, [showError]);

  useEffect(() => {
    if (firebaseUser) {
      refreshAll();
    } else {
      setProfile(null);
      setWardrobe([]);
      setOutfits([]);
      setEvents([]);
      setTryOns([]);
      setMessages([]);
      setNotifications([]);
    }
  }, [firebaseUser, refreshAll]);

  if (!authReady) {
    return (
      <div className="min-h-screen atelier-canvas flex items-center justify-center">
        <p className="font-display text-3xl text-[#410711]">StyleAI</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate />;
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen atelier-canvas flex flex-col pb-20 lg:pb-12">
      {/* Top Bar Contract: Brand — Single-line Nav — Primary Profile Action */}
      <header className="sticky top-0 z-30 border-b hairline-divider bg-[#f7f4f3]/80 backdrop-blur-xl">
        <div className="w-full max-w-[1400px] mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className="font-display text-3xl font-semibold tracking-tight text-[#410711] whitespace-nowrap shrink-0 cursor-pointer"
          >
            StyleAI
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#655558]">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  tab === item.key
                    ? 'text-[#410711] border-b border-[#410711]'
                    : 'hover:text-[#410711]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative p-2 rounded-full hover:bg-white/80 text-[#410711] transition-colors cursor-pointer"
              aria-label="Open notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#410711] text-white text-[10px] font-medium flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'profile'
                  ? 'bg-[#410711] text-white'
                  : 'bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711]'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Profile</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-5 md:px-10 py-8">
        {toast && (
          <div
            className={`mb-6 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-sm ${
              toast.kind === 'error'
                ? 'bg-[#8f1d2c]/10 text-[#8f1d2c] border border-[#8f1d2c]/20'
                : 'bg-[#410711] text-white'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 opacity-80 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loadingData && !profile ? (
          <div className="py-24 text-center space-y-2">
            <p className="font-display text-3xl text-[#410711]">Preparing your atelier...</p>
            <p className="text-sm text-[#655558]">Loading your wardrobe and studio looks.</p>
          </div>
        ) : (
          <>
            {tab === 'overview' && profile && (
              <OverviewView
                profile={profile}
                wardrobe={wardrobe}
                outfits={outfits}
                events={events}
                tryOns={tryOns}
                weather={weather}
                onNavigate={(t) => setTab(t as TabKey)}
              />
            )}

            {tab === 'tryon' && (
              <TryOnStudioView
                results={tryOns}
                wardrobe={wardrobe}
                initialItem={pendingTryOnItem}
                onRefresh={refreshAll}
                onError={showError}
                onNotice={showNotice}
              />
            )}

            {tab === 'wardrobe' && (
              <WardrobeView
                items={wardrobe}
                onRefresh={refreshAll}
                onError={showError}
                onNotice={showNotice}
                onTryOnItem={(item) => {
                  setPendingTryOnItem(item);
                  setTab('tryon');
                }}
              />
            )}

            {tab === 'outfits' && (
              <OutfitGeneratorView
                outfits={outfits}
                wardrobe={wardrobe}
                weather={weather}
                onRefresh={refreshAll}
                onScheduleOutfit={(o) => {
                  setPendingOutfitId(o.id);
                  setTab('planner');
                }}
                onError={showError}
                onNotice={showNotice}
              />
            )}

            {tab === 'planner' && (
              <PlannerView
                events={events}
                outfits={outfits}
                initialOutfitId={pendingOutfitId}
                onClearInitialOutfit={() => setPendingOutfitId(null)}
                onRefresh={refreshAll}
                onError={showError}
                onNotice={showNotice}
              />
            )}

            {tab === 'stylist' && (
              <StylistAssistantView
                messages={messages}
                weather={weather}
                onRefresh={refreshAll}
                onError={showError}
                onNotice={showNotice}
              />
            )}

            {tab === 'profile' && profile && (
              <ProfileSettingsView
                profile={profile}
                onRefreshProfile={refreshAll}
                onError={showError}
                onNotice={showNotice}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t hairline-divider bg-[#fcfbfb]/90 backdrop-blur-xl px-2 py-2 flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[11px] font-medium cursor-pointer ${
                active ? 'text-[#410711]' : 'text-[#655558]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <NotificationsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        notifications={notifications}
        weather={weather}
        onRefresh={refreshAll}
      />
    </div>
  );
}
