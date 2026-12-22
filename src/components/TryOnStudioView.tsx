import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  AlertCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { TryOnResult, WardrobeCategory, WardrobeItem } from '../types.ts';
import { StudioImage } from './StudioImage.tsx';

interface TryOnStudioViewProps {
  results: TryOnResult[];
  wardrobe: WardrobeItem[];
  initialItem?: WardrobeItem | null;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

const MODEL_PRESETS = [
  'Studio Classic',
  'Minimalist Editorial',
  'Menswear Studio',
  'Curved Silhouette',
];

const CATEGORIES: WardrobeCategory[] = [
  'Dresses',
  'Tops',
  'Bottoms',
  'Outerwear',
  'Footwear',
  'Accessories',
];

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

async function assetPathToDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:image/')) return src;
  const res = await fetch(src);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not load wardrobe image.'));
    reader.readAsDataURL(blob);
  });
}

export function TryOnStudioView({
  results,
  wardrobe,
  initialItem,
  onRefresh,
  onError,
  onNotice,
}: TryOnStudioViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const [garmentPreview, setGarmentPreview] = useState<string>(
    initialItem?.imageUrl || wardrobe[0]?.imageUrl || '',
  );
  const [garmentName, setGarmentName] = useState<string>(
    initialItem?.name || wardrobe[0]?.name || 'Uploaded Garment',
  );
  const [garmentCategory, setGarmentCategory] = useState<WardrobeCategory>(
    (initialItem?.category as WardrobeCategory) ||
      (wardrobe[0]?.category as WardrobeCategory) ||
      'Dresses',
  );

  useEffect(() => {
    if (initialItem) {
      setGarmentPreview(initialItem.imageUrl);
      setGarmentName(initialItem.name);
      setGarmentCategory(initialItem.category as WardrobeCategory);
    }
  }, [initialItem]);
  const [modelPreset, setModelPreset] = useState<string>('Studio Classic');
  const [stylingNotes, setStylingNotes] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [briefLoading, setBriefLoading] = useState(false);
  const [stylingBrief, setStylingBrief] = useState<{
    silhouetteSummary: string;
    fabricAndDrape: string;
    studioPairing: string[];
    colorHarmony: string[];
    bestOccasions: string[];
    fitAndCareTip: string;
  } | null>(null);
  const [localError, setLocalError] = useState('');
  const [activeResult, setActiveResult] = useState<TryOnResult | null>(
    results[0] || null,
  );

  async function handleGenerateBrief() {
    setLocalError('');
    if (!garmentPreview) {
      setLocalError('Upload a garment image or choose an item from your wardrobe first.');
      return;
    }
    setBriefLoading(true);
    try {
      const dataUrl = await assetPathToDataUrl(garmentPreview);
      const res = await authFetch('/api/ai/try-on-brief', {
        method: 'POST',
        body: JSON.stringify({
          garmentImageUrl: dataUrl,
          garmentName: garmentName || 'Uploaded Garment',
          garmentCategory,
          modelPreset,
          stylingNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLocalError(json.error || 'Could not analyze garment.');
        onError(json.error || 'Could not analyze garment.');
        return;
      }
      setStylingBrief(json.brief);
      onNotice('Studio styling brief ready using your free Gemini key.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate styling brief.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setBriefLoading(false);
    }
  }

  async function handleFileSelect(files: FileList | null) {
    if (!files || !files[0]) return;
    setLocalError('');
    try {
      const dataUrl = await fileToDataUrl(files[0]);
      setGarmentPreview(dataUrl);
      const baseName = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setGarmentName(baseName || 'Uploaded Garment');

      // Automatically identify uploaded garment details via vision API
      const res = await authFetch('/api/ai/analyze-garment', {
        method: 'POST',
        body: JSON.stringify({ imageUrl: dataUrl }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.analysis?.name) setGarmentName(json.analysis.name);
        if (json.analysis?.category) setGarmentCategory(json.analysis.category);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to read image.');
    }
  }

  async function handleGenerate(override?: {
    garmentImageUrl: string;
    garmentName: string;
    garmentCategory: string;
    modelPreset: string;
    stylingNotes?: string;
  }) {
    setLocalError('');
    const sourceUrl = override?.garmentImageUrl || garmentPreview;
    if (!sourceUrl) {
      setLocalError('Upload a garment image or choose an item from your wardrobe first.');
      return;
    }

    setGenerating(true);
    try {
      const dataUrl = await assetPathToDataUrl(sourceUrl);
      const res = await authFetch('/api/ai/try-on', {
        method: 'POST',
        body: JSON.stringify({
          garmentImageUrl: dataUrl,
          garmentName: override?.garmentName || garmentName || 'Uploaded Garment',
          garmentCategory: override?.garmentCategory || garmentCategory,
          modelPreset: override?.modelPreset || modelPreset,
          stylingNotes: override?.stylingNotes ?? stylingNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json.error || 'Virtual try-on could not be generated.';
        setLocalError(msg);
        onError(msg);
        return;
      }
      setActiveResult(json.result);
      await onRefresh();
      onNotice('Studio virtual try-on image generated and saved.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate virtual try-on.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      const res = await authFetch(`/api/try-on/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete studio render.');
      if (activeResult?.id === id) {
        setActiveResult(results.find((r) => r.id !== id) || null);
      }
      await onRefresh();
      onNotice('Studio render deleted.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete render.');
    }
  }

  function handleDownload(item: TryOnResult) {
    const a = document.createElement('a');
    a.href = item.resultImageUrl;
    a.download = `${item.garmentName.toLowerCase().replace(/\s+/g, '-')}-tryon.png`;
    a.click();
  }

  async function handleShare(item: TryOnResult) {
    const shareText = `Previewed "${item.garmentName}" in StyleAI Virtual Try-On Studio.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'StyleAI Virtual Try-On', text: shareText });
        return;
      } catch {
        // User cancelled share
      }
    }
    await navigator.clipboard.writeText(shareText);
    onNotice('Look details copied to clipboard.');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
            Clean Studio Try-On
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] mt-1">
            Virtual Try-On Studio
          </h1>
        </div>
        <p className="text-sm text-[#655558] max-w-md">
          Upload any dress, top, or outer layer to generate a model wearing that garment in a soft alabaster cyclorama studio.
        </p>
      </div>

      {/* Main Studio Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Controls & Garment Upload */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-5 flex flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
              1. Garment input
            </h2>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files)}
              />
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711] cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711] cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Camera</span>
              </button>
            </div>
          </div>

          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#f2eeee] border border-dashed border-[#410711]/20 flex items-center justify-center">
            {garmentPreview ? (
              <StudioImage
                src={garmentPreview}
                alt={garmentName}
                objectFit="contain"
                className="w-full h-full p-2"
              />
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex flex-col items-center gap-2 text-[#655558] hover:text-[#410711] cursor-pointer"
              >
                <Upload className="w-7 h-7 stroke-[1.5]" />
                <span className="text-sm font-medium">Upload clothing photo</span>
              </button>
            )}
          </div>

          {/* Quick Pick from Wardrobe */}
          {wardrobe.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#655558]">Or pick from your wardrobe</p>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {wardrobe.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setGarmentPreview(item.imageUrl);
                      setGarmentName(item.name);
                      setGarmentCategory(item.category as WardrobeCategory);
                    }}
                    className={`w-14 h-16 rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                      garmentPreview === item.imageUrl
                        ? 'border-[#410711] scale-[1.03]'
                        : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                    title={item.name}
                  >
                    <StudioImage src={item.imageUrl} alt={item.name} className="w-full h-full" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#655558] mb-1">
                Garment name
              </label>
              <input
                type="text"
                value={garmentName}
                onChange={(e) => setGarmentName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/80 border border-[#410711]/15 text-sm text-[#1e1617] focus:outline-none focus:ring-2 focus:ring-[#410711]/25"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#655558] mb-1">
                Category
              </label>
              <select
                value={garmentCategory}
                onChange={(e) => setGarmentCategory(e.target.value as WardrobeCategory)}
                className="w-full px-3.5 py-2 rounded-xl bg-white/80 border border-[#410711]/15 text-sm text-[#1e1617] focus:outline-none focus:ring-2 focus:ring-[#410711]/25"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#655558]">Model preset</label>
            <div className="grid grid-cols-2 gap-2">
              {MODEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setModelPreset(preset)}
                  className={`px-3 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                    modelPreset === preset
                      ? 'bg-[#410711] text-white border-[#410711]'
                      : 'bg-white/70 text-[#1e1617] border-[#410711]/15 hover:bg-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#655558] mb-1">
              Studio styling direction (optional)
            </label>
            <input
              type="text"
              value={stylingNotes}
              onChange={(e) => setStylingNotes(e.target.value)}
              placeholder="e.g., Soft natural pose, minimalist gold earrings"
              className="w-full px-3.5 py-2 rounded-xl bg-white/80 border border-[#410711]/15 text-sm text-[#1e1617] placeholder:text-[#655558]/60 focus:outline-none focus:ring-2 focus:ring-[#410711]/25"
            />
          </div>

          {localError && (
            <div className="flex items-start gap-2.5 text-xs text-[#8f1d2c] bg-[#8f1d2c]/8 rounded-xl p-3.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{localError}</span>
            </div>
          )}

          <div className="mt-auto space-y-2.5">
            <button
              type="button"
              onClick={handleGenerateBrief}
              disabled={briefLoading || generating}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {briefLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Analyzing garment...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Studio styling brief (Free)</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate()}
              disabled={generating || briefLoading}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/85 hover:bg-white border border-[#410711]/20 text-[#410711] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              {generating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Rendering studio portrait...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>Render model photo (Paid key)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Clean Studio Model Output */}
        <div className="lg:col-span-7 glass-card rounded-3xl p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
                2. Clean studio result
              </h2>
              {activeResult && (
                <p className="text-xs text-[#655558] mt-0.5">
                  {activeResult.garmentName} · {activeResult.garmentCategory} ·{' '}
                  {activeResult.modelPreset}
                </p>
              )}
            </div>

            {activeResult && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleGenerate({
                      garmentImageUrl: activeResult.garmentImageUrl,
                      garmentName: activeResult.garmentName,
                      garmentCategory: activeResult.garmentCategory,
                      modelPreset: activeResult.modelPreset,
                      stylingNotes: activeResult.promptNotes || '',
                    })
                  }
                  disabled={generating}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(activeResult)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(activeResult)}
                  className="p-1.5 rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-[#410711] cursor-pointer"
                  aria-label="Share studio look"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(activeResult.id)}
                  className="p-1.5 rounded-xl bg-white/80 hover:bg-[#8f1d2c]/10 border border-[#410711]/15 text-[#8f1d2c] cursor-pointer"
                  aria-label="Delete studio look"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[460px]">
            {activeResult ? (
              <>
                <div className="md:col-span-4 rounded-2xl overflow-hidden bg-[#f2eeee] relative">
                  <StudioImage
                    src={activeResult.garmentImageUrl}
                    alt={`Reference ${activeResult.garmentName}`}
                    objectFit="contain"
                    className="w-full h-full p-2"
                  />
                  <span className="absolute bottom-3 left-3 text-[11px] font-medium text-[#410711] bg-white/85 backdrop-blur-sm px-2.5 py-1 rounded-lg">
                    Source garment
                  </span>
                </div>
                <div className="md:col-span-8 rounded-2xl overflow-hidden bg-[#eceae9] relative">
                  {generating ? (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-[#410711] p-6 text-center">
                      <RefreshCw className="w-8 h-8 animate-spin stroke-[1.5]" />
                      <p className="font-display text-2xl">Draping garment in studio...</p>
                      <p className="text-xs text-[#655558]">
                        Preserving exact cut, color, and fabric texture on a clean backdrop.
                      </p>
                    </div>
                  ) : (
                    <StudioImage
                      src={activeResult.resultImageUrl}
                      alt={`Model wearing ${activeResult.garmentName} in studio`}
                      className="w-full h-full object-top"
                    />
                  )}
                </div>
              </>
            ) : (
              <div className="md:col-span-12 rounded-2xl bg-[#f2eeee] flex flex-col items-center justify-center p-10 text-center text-[#655558]">
                <Wand2 className="w-8 h-8 mb-3 stroke-[1.4] text-[#410711]" />
                <p className="font-display text-2xl text-[#1e1617]">Your studio canvas is ready</p>
                <p className="text-sm mt-1 max-w-sm">
                  Upload any garment photo on the left and click Generate studio try-on to preview it on a model.
                </p>
              </div>
            )}
          </div>

          {stylingBrief && (
            <div className="rounded-2xl bg-white/80 border border-[#410711]/12 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl font-semibold text-[#1e1617]">
                  Studio styling brief · {garmentName}
                </h3>
                <button
                  type="button"
                  onClick={() => setStylingBrief(null)}
                  className="text-xs text-[#655558] hover:text-[#410711] cursor-pointer"
                >
                  Hide
                </button>
              </div>
              <p className="text-sm text-[#1e1617] leading-relaxed">
                {stylingBrief.silhouetteSummary}
              </p>
              <p className="text-xs text-[#655558] leading-relaxed">
                <span className="font-medium text-[#410711]">Fabric & drape:</span>{' '}
                {stylingBrief.fabricAndDrape}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                <div>
                  <p className="font-medium text-[#410711] mb-1">Recommended pairings</p>
                  <ul className="space-y-1 text-[#655558]">
                    {stylingBrief.studioPairing.map((p, idx) => (
                      <li key={idx}>· {p}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <p className="text-[#655558]">
                    <span className="font-medium text-[#410711]">Color harmony:</span>{' '}
                    {stylingBrief.colorHarmony.join(' · ')}
                  </p>
                  <p className="text-[#655558]">
                    <span className="font-medium text-[#410711]">Occasions:</span>{' '}
                    {stylingBrief.bestOccasions.join(' · ')}
                  </p>
                  <p className="text-[#655558]">
                    <span className="font-medium text-[#410711]">Fit & care:</span>{' '}
                    {stylingBrief.fitAndCareTip}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Saved Studio Gallery */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl font-medium text-[#1e1617]">
            Saved Studio Renders
          </h2>
          <span className="text-xs text-[#655558] tabular-nums">
            {results.length} {results.length === 1 ? 'look' : 'looks'}
          </span>
        </div>

        {results.length === 0 ? (
          <div className="glass-card rounded-3xl p-8 text-center text-sm text-[#655558]">
            No studio renders saved yet. Generate your first virtual try-on above.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {results.map((item) => (
              <div
                key={item.id}
                onClick={() => setActiveResult(item)}
                className={`glass-card rounded-2xl overflow-hidden cursor-pointer transition-all hover:-translate-y-0.5 ${
                  activeResult?.id === item.id ? 'ring-2 ring-[#410711]' : ''
                }`}
              >
                <div className="aspect-[3/4] bg-[#eceae9]">
                  <StudioImage
                    src={item.resultImageUrl}
                    alt={item.garmentName}
                    className="w-full h-full object-top"
                  />
                </div>
                <div className="p-3 space-y-0.5">
                  <p className="text-sm font-medium text-[#1e1617] truncate">
                    {item.garmentName}
                  </p>
                  <p className="text-xs text-[#655558] truncate">{item.modelPreset}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
