import { useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  RefreshCw,
  Repeat,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Sparkles,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OutfitRecord, WardrobeItem, WeatherInfo } from '../types.ts';
import { StudioImage } from './StudioImage.tsx';

interface OutfitGeneratorViewProps {
  outfits: OutfitRecord[];
  wardrobe: WardrobeItem[];
  weather: WeatherInfo | null;
  onRefresh: () => Promise<void>;
  onScheduleOutfit: (outfit: OutfitRecord) => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

const OCCASIONS = ['Work', 'Dinner', 'Casual Weekend', 'Formal Event', 'Travel', 'Date Night'];
const SEASONS = ['All Season', 'Spring/Summer', 'Fall/Winter', 'Transitional'];

export function OutfitGeneratorView({
  outfits,
  wardrobe,
  weather,
  onRefresh,
  onScheduleOutfit,
  onError,
  onNotice,
}: OutfitGeneratorViewProps) {
  const [occasion, setOccasion] = useState('Work');
  const [season, setSeason] = useState('All Season');
  const [count, setCount] = useState(3);
  const [generating, setGenerating] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [swapState, setSwapState] = useState<{
    outfit: OutfitRecord;
    replaceItemId: number;
  } | null>(null);

  const itemMap = new Map(wardrobe.map((w) => [w.id, w]));
  const visible = savedOnly ? outfits.filter((o) => o.isSaved) : outfits;

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await authFetch('/api/ai/generate-outfits', {
        method: 'POST',
        body: JSON.stringify({
          occasion,
          season,
          count,
          weatherSummary: weather
            ? `${weather.temperatureC}°C, ${weather.condition} in ${weather.city}`
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error || 'Could not generate outfits.');
        return;
      }
      await onRefresh();
      onNotice(`Generated ${json.outfits.length} tailored outfits from your wardrobe.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Outfit generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function updateOutfit(id: number, data: Record<string, unknown>, msg?: string) {
    try {
      const res = await authFetch(`/api/outfits/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error('Could not update outfit.');
      await onRefresh();
      if (msg) onNotice(msg);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function deleteOutfit(id: number) {
    try {
      await authFetch(`/api/outfits/${id}`, { method: 'DELETE' });
      await onRefresh();
      onNotice('Outfit removed.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  async function handleReplaceItem(newItemId: number) {
    if (!swapState) return;
    const nextIds = swapState.outfit.itemIds.map((id) =>
      id === swapState.replaceItemId ? newItemId : id,
    );
    await updateOutfit(
      swapState.outfit.id,
      { itemIds: [...new Set(nextIds)] },
      'Garment swapped in outfit.',
    );
    setSwapState(null);
  }

  async function handleShare(outfit: OutfitRecord) {
    const pieces = outfit.itemIds
      .map((id) => itemMap.get(id)?.name)
      .filter(Boolean)
      .join(', ');
    const text = `${outfit.name} (${outfit.occasion}) — ${pieces}. Curated by StyleAI.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: outfit.name, text });
        return;
      } catch {
        // cancelled
      }
    }
    await navigator.clipboard.writeText(text);
    onNotice('Outfit summary copied to clipboard.');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
            Closet-Only Matching
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] mt-1">
            AI Outfit Generator
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#410711]/6">
          <button
            type="button"
            onClick={() => setSavedOnly(false)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              !savedOnly ? 'bg-white text-[#410711] shadow-sm' : 'text-[#655558]'
            }`}
          >
            All outfits
          </button>
          <button
            type="button"
            onClick={() => setSavedOnly(true)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              savedOnly ? 'bg-white text-[#410711] shadow-sm' : 'text-[#655558]'
            }`}
          >
            Saved
          </button>
        </div>
      </div>

      {/* Generator Control Bar */}
      <div className="glass-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="text-xs font-medium text-[#655558] block mb-1.5">Occasion</label>
          <select
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 border border-[#410711]/15 text-sm text-[#1e1617]"
          >
            {OCCASIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-[#655558] block mb-1.5">Season</label>
          <select
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 border border-[#410711]/15 text-sm text-[#1e1617]"
          >
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-[#655558] block mb-1.5">
            Combinations
          </label>
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/85 border border-[#410711]/15 text-sm text-[#1e1617] tabular-nums"
          >
            <option value={2}>2 outfits</option>
            <option value={3}>3 outfits</option>
            <option value={4}>4 outfits</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
        >
          {generating ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Styling...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate looks</span>
            </>
          )}
        </button>
      </div>

      {/* Outfits Grid */}
      {visible.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-[#655558]">
          No outfits here yet. Select an occasion above to match items from your wardrobe.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visible.map((outfit) => {
            const pieces = outfit.itemIds
              .map((id) => itemMap.get(id))
              .filter((x): x is WardrobeItem => Boolean(x));

            return (
              <article
                key={outfit.id}
                className="glass-card rounded-3xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <p className="text-xs text-[#655558]">
                    {outfit.occasion} · {outfit.season}
                    {outfit.colorHarmony ? ` · ${outfit.colorHarmony}` : ''}
                  </p>
                  <h3 className="font-display text-3xl font-semibold text-[#1e1617]">
                    {outfit.name}
                  </h3>
                  <p className="text-sm text-[#655558] leading-relaxed">{outfit.rationale}</p>
                </div>

                {/* Pieces Strip with Swap */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {pieces.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl overflow-hidden bg-[#f2eeee] relative group flex flex-col"
                    >
                      <div className="aspect-[3/4] overflow-hidden relative">
                        <StudioImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full"
                        />
                        <button
                          type="button"
                          onClick={() => setSwapState({ outfit, replaceItemId: item.id })}
                          className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-white/90 text-[#410711] opacity-95 hover:bg-white cursor-pointer"
                          title="Replace piece"
                        >
                          <Repeat className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="p-2 bg-white/80">
                        <p className="text-xs font-medium text-[#1e1617] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#655558]">
                          {item.status === 'laundry' ? 'In laundry' : item.category}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t hairline-divider">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateOutfit(outfit.id, {
                          feedback: outfit.feedback === 'like' ? null : 'like',
                        })
                      }
                      className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                        outfit.feedback === 'like'
                          ? 'bg-[#410711] text-white border-[#410711]'
                          : 'bg-white/75 text-[#655558] border-[#410711]/12 hover:text-[#410711]'
                      }`}
                      aria-label="Like outfit"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateOutfit(outfit.id, {
                          feedback: outfit.feedback === 'dislike' ? null : 'dislike',
                        })
                      }
                      className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                        outfit.feedback === 'dislike'
                          ? 'bg-[#8f1d2c] text-white border-[#8f1d2c]'
                          : 'bg-white/75 text-[#655558] border-[#410711]/12 hover:text-[#8f1d2c]'
                      }`}
                      aria-label="Dislike outfit"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateOutfit(
                          outfit.id,
                          { isSaved: !outfit.isSaved },
                          !outfit.isSaved ? 'Saved to favorites.' : 'Removed from saved.',
                        )
                      }
                      className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                        outfit.isSaved
                          ? 'bg-[#410711] text-white border-[#410711]'
                          : 'bg-white/75 text-[#655558] border-[#410711]/12 hover:text-[#410711]'
                      }`}
                      aria-label="Save outfit"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShare(outfit)}
                      className="p-2 rounded-xl border bg-white/75 text-[#655558] border-[#410711]/12 hover:text-[#410711] cursor-pointer"
                      aria-label="Share outfit"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteOutfit(outfit.id)}
                      className="p-2 rounded-xl border bg-white/75 text-[#655558] border-[#410711]/12 hover:text-[#8f1d2c] cursor-pointer"
                      aria-label="Delete outfit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onScheduleOutfit(outfit)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white border border-[#410711]/18 text-xs font-medium text-[#410711] cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Schedule on calendar</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Swap Garment Modal */}
      {swapState && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card-strong rounded-3xl p-6 max-w-2xl w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#1e1617]">
                Replace garment in “{swapState.outfit.name}”
              </h3>
              <button
                type="button"
                onClick={() => setSwapState(null)}
                className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[60vh] overflow-y-auto pr-1">
              {wardrobe
                .filter((w) => w.status === 'available' && w.id !== swapState.replaceItemId)
                .map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => handleReplaceItem(candidate.id)}
                    className="rounded-2xl overflow-hidden bg-white border border-[#410711]/12 text-left hover:border-[#410711] cursor-pointer"
                  >
                    <div className="aspect-[3/4]">
                      <StudioImage
                        src={candidate.imageUrl}
                        alt={candidate.name}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-medium text-[#1e1617] truncate">
                        {candidate.name}
                      </p>
                      <p className="text-[11px] text-[#655558]">{candidate.category}</p>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
