import { useRef, useState } from 'react';
import {
  Camera,
  Heart,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  AlertTriangle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { WardrobeCategory, WardrobeItem, WardrobeStatus } from '../types.ts';
import { StudioImage } from './StudioImage.tsx';

interface WardrobeViewProps {
  items: WardrobeItem[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
  onTryOnItem: (item: WardrobeItem) => void;
}

const CATEGORIES: Array<'All' | WardrobeCategory> = [
  'All',
  'Tops',
  'Bottoms',
  'Dresses',
  'Outerwear',
  'Footwear',
  'Accessories',
];

const SEASONS = ['All Season', 'Spring/Summer', 'Fall/Winter', 'Transitional'];

async function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function WardrobeView({
  items,
  onRefresh,
  onError,
  onNotice,
  onTryOnItem,
}: WardrobeViewProps) {
  const multiInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<'All' | WardrobeCategory>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'wears'>('newest');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | WardrobeStatus>('all');

  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [editing, setEditing] = useState<WardrobeItem | null>(null);
  const [duplicateDraft, setDuplicateDraft] = useState<{
    payload: Record<string, unknown>;
    existingName: string;
  } | null>(null);

  const filtered = items
    .filter((i) => (category === 'All' ? true : i.category === category))
    .filter((i) => (onlyFavorites ? i.isFavorite : true))
    .filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter))
    .filter((i) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.color.toLowerCase().includes(q) ||
        i.style.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        (i.brand || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'wears') return b.wearCount - a.wearCount;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

  async function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    let added = 0;

    for (const file of Array.from(fileList)) {
      try {
        setUploadStatus(`Analyzing ${file.name}...`);
        const imageUrl = await readFileDataUrl(file);

        // Auto-tag with Gemini vision
        let meta = {
          name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          category: 'Tops' as WardrobeCategory,
          color: 'Neutral',
          secondaryColor: '',
          pattern: 'Solid',
          style: 'Minimalist',
          season: 'All Season',
          notes: '',
        };

        try {
          const tagRes = await authFetch('/api/ai/analyze-garment', {
            method: 'POST',
            body: JSON.stringify({ imageUrl }),
          });
          if (tagRes.ok) {
            const tagJson = await tagRes.json();
            if (tagJson.analysis) {
              meta = { ...meta, ...tagJson.analysis };
            }
          }
        } catch {
          // Proceed with editable default if auto-tagging hits quota
        }

        const payload = { ...meta, imageUrl };
        const createRes = await authFetch('/api/wardrobe', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        if (createRes.status === 409) {
          const dupJson = await createRes.json();
          setDuplicateDraft({
            payload,
            existingName: dupJson.duplicate?.name || 'an existing item',
          });
          setUploading(false);
          setUploadStatus('');
          return;
        }

        if (!createRes.ok) {
          const errJson = await createRes.json();
          throw new Error(errJson.error || 'Could not save garment.');
        }
        added += 1;
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Upload failed.');
      }
    }

    setUploading(false);
    setUploadStatus('');
    if (added > 0) {
      await onRefresh();
      onNotice(
        `Added ${added} ${added === 1 ? 'garment' : 'garments'} with automatic AI tagging.`,
      );
    }
  }

  async function confirmAddDuplicate() {
    if (!duplicateDraft) return;
    try {
      const res = await authFetch('/api/wardrobe', {
        method: 'POST',
        body: JSON.stringify({ ...duplicateDraft.payload, allowDuplicate: true }),
      });
      if (!res.ok) throw new Error('Could not save item.');
      setDuplicateDraft(null);
      await onRefresh();
      onNotice('Item added to wardrobe.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save duplicate item.');
    }
  }

  async function toggleFavorite(item: WardrobeItem) {
    try {
      await authFetch(`/api/wardrobe/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isFavorite: !item.isFavorite }),
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update favorite.');
    }
  }

  async function cycleStatus(item: WardrobeItem) {
    const next: WardrobeStatus =
      item.status === 'available'
        ? 'laundry'
        : item.status === 'laundry'
          ? 'archived'
          : 'available';
    try {
      await authFetch(`/api/wardrobe/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await onRefresh();
      onNotice(`${item.name} marked as ${next}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update status.');
    }
  }

  async function saveEdit() {
    if (!editing) return;
    try {
      const res = await authFetch(`/api/wardrobe/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editing.name,
          category: editing.category,
          color: editing.color,
          pattern: editing.pattern,
          style: editing.style,
          season: editing.season,
          brand: editing.brand || '',
          size: editing.size || '',
          status: editing.status,
          notes: editing.notes || '',
        }),
      });
      if (!res.ok) throw new Error('Could not save changes.');
      setEditing(null);
      await onRefresh();
      onNotice('Garment details updated.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update garment.');
    }
  }

  async function deleteItem(id: number) {
    try {
      await authFetch(`/api/wardrobe/${id}`, { method: 'DELETE' });
      await onRefresh();
      onNotice('Item removed from wardrobe.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete garment.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
            Digital Collection
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] mt-1">
            Your Wardrobe
          </h1>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <input
            ref={multiInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => processFiles(e.target.files)}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => processFiles(e.target.files)}
          />
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-sm font-medium text-[#410711] cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>Camera</span>
          </button>
          <button
            type="button"
            onClick={() => multiInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {uploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{uploading ? uploadStatus || 'Uploading...' : 'Add garments'}</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="glass-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#410711] text-white'
                    : 'text-[#655558] hover:text-[#1e1617] hover:bg-white/70'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#655558] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search color, style, name..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white/80 border border-[#410711]/12 text-xs text-[#1e1617] focus:outline-none focus:ring-2 focus:ring-[#410711]/20"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | WardrobeStatus)}
              className="px-3 py-1.5 rounded-xl bg-white/80 border border-[#410711]/12 text-xs text-[#1e1617]"
            >
              <option value="all">All status</option>
              <option value="available">Available</option>
              <option value="laundry">In laundry</option>
              <option value="archived">Archived</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'wears')}
              className="px-3 py-1.5 rounded-xl bg-white/80 border border-[#410711]/12 text-xs text-[#1e1617]"
            >
              <option value="newest">Newest</option>
              <option value="name">Name</option>
              <option value="wears">Most worn</option>
            </select>
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                onlyFavorites
                  ? 'bg-[#410711] text-white border-[#410711]'
                  : 'bg-white/80 text-[#410711] border-[#410711]/12'
              }`}
              aria-label="Filter favorites"
            >
              <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Wardrobe Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-3">
          <Upload className="w-8 h-8 mx-auto text-[#410711]/70 stroke-[1.4]" />
          <h3 className="font-display text-2xl text-[#1e1617]">No matching garments</h3>
          <p className="text-sm text-[#655558]">
            Upload clothing photos from your camera or gallery to let StyleAI tag them automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="glass-card rounded-3xl overflow-hidden flex flex-col transition-transform hover:-translate-y-0.5"
            >
              <div className="aspect-[3/4] bg-[#f3f0ef] relative overflow-hidden">
                <StudioImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-full h-full"
                />
                <button
                  type="button"
                  onClick={() => toggleFavorite(item)}
                  className="absolute top-3 right-3 p-2 rounded-full bg-white/85 backdrop-blur-sm text-[#410711] hover:bg-white cursor-pointer"
                  aria-label="Toggle favorite"
                >
                  <Heart className={`w-4 h-4 ${item.isFavorite ? 'fill-[#410711]' : ''}`} />
                </button>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs text-[#655558]">
                    {item.category} · {item.color} · {item.season}
                  </p>
                  <h3 className="font-display text-2xl leading-tight font-semibold text-[#1e1617]">
                    {item.name}
                  </h3>
                  <p className="text-xs text-[#655558] tabular-nums">
                    {item.style} · {item.wearCount} {item.wearCount === 1 ? 'wear' : 'wears'} ·{' '}
                    <button
                      type="button"
                      onClick={() => cycleStatus(item)}
                      className="underline underline-offset-2 text-[#410711] cursor-pointer capitalize"
                    >
                      {item.status}
                    </button>
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t hairline-divider">
                  <button
                    type="button"
                    onClick={() => onTryOnItem(item)}
                    className="text-xs font-medium text-[#410711] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                  >
                    Try on model
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(item)}
                      className="p-1.5 rounded-lg text-[#655558] hover:text-[#410711] hover:bg-white/70 cursor-pointer"
                      aria-label="Edit item"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteItem(item.id)}
                      className="p-1.5 rounded-lg text-[#655558] hover:text-[#8f1d2c] hover:bg-[#8f1d2c]/8 cursor-pointer"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Duplicate Detection Modal */}
      {duplicateDraft && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card-strong rounded-3xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center gap-3 text-[#410711]">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-display text-2xl font-semibold">Duplicate detected</h3>
            </div>
            <p className="text-sm text-[#655558]">
              This photograph matches <strong>{duplicateDraft.existingName}</strong> already saved in your wardrobe. Would you still like to add it as a separate item?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDuplicateDraft(null)}
                className="px-4 py-2 rounded-xl text-sm font-medium border border-[#410711]/15 text-[#1e1617] hover:bg-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAddDuplicate}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-[#410711] text-white hover:bg-[#5c101d] cursor-pointer"
              >
                Add anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Garment Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card-strong rounded-3xl p-6 max-w-lg w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#1e1617]">
                Edit garment details
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-[#655558] block mb-1">Name</label>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#655558] block mb-1">Category</label>
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#655558] block mb-1">Color</label>
                <input
                  value={editing.color}
                  onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#655558] block mb-1">Style</label>
                <input
                  value={editing.style}
                  onChange={(e) => setEditing({ ...editing, style: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#655558] block mb-1">Season</label>
                <select
                  value={editing.season}
                  onChange={(e) => setEditing({ ...editing, season: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                >
                  {SEASONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#655558] block mb-1">Brand</label>
                <input
                  value={editing.brand || ''}
                  onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#655558] block mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                >
                  <option value="available">Available</option>
                  <option value="laundry">In laundry</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-[#655558] block mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editing.notes || ''}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#410711]/15 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl text-sm border border-[#410711]/15 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="px-5 py-2 rounded-xl text-sm font-medium bg-[#410711] text-white hover:bg-[#5c101d] cursor-pointer"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
