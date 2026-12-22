import {
  ArrowRight,
  Calendar,
  CloudSun,
  Shirt,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  OutfitRecord,
  PlannerEvent,
  TryOnResult,
  UserProfile,
  WardrobeItem,
  WeatherInfo,
} from '../types.ts';
import { StudioImage } from './StudioImage.tsx';

interface OverviewViewProps {
  profile: UserProfile;
  wardrobe: WardrobeItem[];
  outfits: OutfitRecord[];
  events: PlannerEvent[];
  tryOns: TryOnResult[];
  weather: WeatherInfo | null;
  onNavigate: (tab: string) => void;
}

export function OverviewView({
  profile,
  wardrobe,
  outfits,
  events,
  tryOns,
  weather,
  onNavigate,
}: OverviewViewProps) {
  const availableCount = wardrobe.filter((w) => w.status === 'available').length;
  const laundryCount = wardrobe.filter((w) => w.status === 'laundry').length;
  const savedOutfits = outfits.filter((o) => o.isSaved).length;
  const upcomingEvents = events.filter((e) => e.status === 'scheduled').slice(0, 3);
  const featuredTryOn = tryOns[0];

  return (
    <div className="space-y-8">
      {/* Compact Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 glass-card rounded-3xl p-7 md:p-9 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
              {profile.location} Atelier
            </p>
            <h1
              className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Good day, {profile.displayName || profile.email.split('@')[0]}.
            </h1>
            <p className="text-sm md:text-base text-[#655558] max-w-xl leading-relaxed">
              StyleAI tracks availability across your wardrobe, matches looks for your weather, and renders garments on a model inside your clean studio.
            </p>
          </div>

          {weather && (
            <div className="rounded-2xl bg-[#410711]/6 border border-[#410711]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CloudSun className="w-6 h-6 text-[#410711] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#1e1617] tabular-nums">
                    {weather.city} · {weather.temperatureC}°C · {weather.condition}
                  </p>
                  <p className="text-xs text-[#655558] mt-0.5">{weather.dressingTip}</p>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('tryon')}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-4 h-4" />
              <span>Open Try-On Studio</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('outfits')}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate outfit</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 glass-card rounded-3xl overflow-hidden relative min-h-[340px]">
          {featuredTryOn ? (
            <>
              <StudioImage
                src={featuredTryOn.resultImageUrl}
                alt={featuredTryOn.garmentName}
                className="w-full h-full object-top"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/75 via-black/30 to-transparent text-white flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-white/80">Latest studio render</p>
                  <p className="font-display text-2xl font-medium">
                    {featuredTryOn.garmentName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tryon')}
                  className="p-2.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white cursor-pointer"
                  aria-label="Open Try-On Studio"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-[#655558]">
              <Wand2 className="w-8 h-8 mb-3 text-[#410711]" />
              <p className="font-display text-2xl text-[#1e1617]">No studio renders yet</p>
              <button
                type="button"
                onClick={() => onNavigate('tryon')}
                className="mt-3 text-sm text-[#410711] underline underline-offset-4 cursor-pointer"
              >
                Upload a garment to preview
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 4-Column Tabular Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('wardrobe')}
          className="glass-card rounded-2xl p-5 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
        >
          <p className="text-xs text-[#655558]">Wardrobe pieces</p>
          <p className="font-display text-4xl font-semibold text-[#1e1617] mt-1 tabular-nums">
            {wardrobe.length}
          </p>
          <p className="text-xs text-[#410711] mt-1 tabular-nums">
            {availableCount} available · {laundryCount} laundry
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('outfits')}
          className="glass-card rounded-2xl p-5 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
        >
          <p className="text-xs text-[#655558]">Curated outfits</p>
          <p className="font-display text-4xl font-semibold text-[#1e1617] mt-1 tabular-nums">
            {outfits.length}
          </p>
          <p className="text-xs text-[#410711] mt-1 tabular-nums">{savedOutfits} saved looks</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="glass-card rounded-2xl p-5 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
        >
          <p className="text-xs text-[#655558]">Upcoming plans</p>
          <p className="font-display text-4xl font-semibold text-[#1e1617] mt-1 tabular-nums">
            {upcomingEvents.length}
          </p>
          <p className="text-xs text-[#410711] mt-1">
            {upcomingEvents[0]?.date || 'Nothing scheduled'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tryon')}
          className="glass-card rounded-2xl p-5 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
        >
          <p className="text-xs text-[#655558]">Try-On gallery</p>
          <p className="font-display text-4xl font-semibold text-[#1e1617] mt-1 tabular-nums">
            {tryOns.length}
          </p>
          <p className="text-xs text-[#410711] mt-1">Clean studio renders</p>
        </button>
      </section>

      {/* Bottom Split: Recent Wardrobe & Upcoming Plans */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#1e1617] flex items-center gap-2">
              <Shirt className="w-5 h-5 text-[#410711]" />
              <span>Wardrobe highlights</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('wardrobe')}
              className="text-xs font-medium text-[#410711] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {wardrobe.slice(0, 4).map((item) => (
              <div
                key={item.id}
                onClick={() => onNavigate('wardrobe')}
                className="rounded-2xl overflow-hidden bg-[#f2eeee] cursor-pointer group"
              >
                <div className="aspect-[3/4] overflow-hidden">
                  <StudioImage
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full group-hover:scale-[1.03] transition-transform"
                  />
                </div>
                <div className="p-2.5 bg-white/75">
                  <p className="text-xs font-medium text-[#1e1617] truncate">{item.name}</p>
                  <p className="text-[11px] text-[#655558]">{item.color}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#1e1617] flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#410711]" />
              <span>Next on calendar</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#410711] hover:underline cursor-pointer"
            >
              Open planner
            </button>
          </div>
          {upcomingEvents.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-[#655558]">No outfits scheduled yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-[#410711] underline underline-offset-4 cursor-pointer"
              >
                Plan your week
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl bg-white/70 border border-[#410711]/10 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#1e1617]">{ev.title}</p>
                    <p className="text-xs text-[#655558] tabular-nums">
                      {ev.date} · {ev.occasion}
                    </p>
                  </div>
                  {(ev.conflicts?.length || 0) > 0 && (
                    <span className="text-[11px] font-medium text-[#8f1d2c]">
                      Conflict alert
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
