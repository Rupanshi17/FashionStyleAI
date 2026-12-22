import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { OutfitRecord, PlannerEvent } from '../types.ts';

interface PlannerViewProps {
  events: PlannerEvent[];
  outfits: OutfitRecord[];
  initialOutfitId?: number | null;
  onClearInitialOutfit: () => void;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function PlannerView({
  events,
  outfits,
  initialOutfitId,
  onClearInitialOutfit,
  onRefresh,
  onError,
  onNotice,
}: PlannerViewProps) {
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [title, setTitle] = useState('');
  const [occasion, setOccasion] = useState('Work');
  const [reminderTime, setReminderTime] = useState('08:00');
  const [outfitId, setOutfitId] = useState<string>(initialOutfitId ? String(initialOutfitId) : '');
  const [notes, setNotes] = useState('');
  const [showForm, setShowForm] = useState(Boolean(initialOutfitId));

  useEffect(() => {
    if (initialOutfitId) {
      setOutfitId(String(initialOutfitId));
      setShowForm(true);
    }
  }, [initialOutfitId]);

  const outfitMap = useMemo(() => new Map(outfits.map((o) => [o.id, o])), [outfits]);

  const weekDates = useMemo(() => {
    const base = new Date(selectedDate + 'T00:00:00');
    const day = base.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + mondayOffset + i);
      return d.toISOString().slice(0, 10);
    });
  }, [selectedDate]);

  const monthDates = useMemo(() => {
    const base = new Date(selectedDate + 'T00:00:00');
    const year = base.getFullYear();
    const month = base.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = new Date(year, month, i + 1);
      return d.toISOString().slice(0, 10);
    });
  }, [selectedDate]);

  async function handleEnableBrowserNotifications() {
    if (typeof Notification === 'undefined') {
      onError('Browser notifications are not supported on this device.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onNotice('Browser reminders enabled for scheduled outfits.');
    } else {
      onError('Notifications permission was not granted.');
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/planner', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || `${occasion} look`,
          date: selectedDate,
          occasion,
          reminderTime,
          outfitId: outfitId ? Number(outfitId) : null,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error || 'Could not schedule outfit.');
        return;
      }
      setTitle('');
      setNotes('');
      setOutfitId('');
      setShowForm(false);
      onClearInitialOutfit();
      await onRefresh();
      onNotice('Outfit scheduled on your calendar.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Scheduling failed.');
    }
  }

  async function updateStatus(id: number, status: 'worn' | 'cancelled' | 'scheduled') {
    try {
      await authFetch(`/api/planner/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onNotice(
        status === 'worn'
          ? 'Marked as worn and updated garment wear counts.'
          : `Event marked as ${status}.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update event.');
    }
  }

  async function removeEvent(id: number) {
    try {
      await authFetch(`/api/planner/${id}`, { method: 'DELETE' });
      await onRefresh();
      onNotice('Plan deleted.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete plan.');
    }
  }

  const dailyEvents = events.filter((e) => e.date === selectedDate);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
            Schedule & Conflict Detection
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] mt-1">
            Outfit Planner
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#410711]/6">
            {(['daily', 'weekly', 'monthly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer ${
                  viewMode === m ? 'bg-white text-[#410711] shadow-sm' : 'text-[#655558]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleEnableBrowserNotifications}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-xs font-medium text-[#410711] cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>Reminders</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Plan outfit</span>
          </button>
        </div>
      </div>

      {/* Add Plan Drawer */}
      {showForm && (
        <form onSubmit={handleCreate} className="glass-card-strong rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
              Schedule an outfit
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                onClearInitialOutfit();
              }}
              className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title (e.g., Gallery Dinner)"
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
            <input
              type="date"
              required
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm tabular-nums"
            />
            <select
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            >
              <option>Work</option>
              <option>Dinner</option>
              <option>Casual</option>
              <option>Event</option>
              <option>Travel</option>
            </select>
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={outfitId}
              onChange={(e) => setOutfitId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            >
              <option value="">Select an outfit (optional)</option>
              {outfits.map((o) => (
                <option key={o.id} value={String(o.id)}>
                  {o.name} ({o.occasion})
                </option>
              ))}
            </select>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dress code or styling note"
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#410711]/15 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium cursor-pointer"
            >
              Save to calendar
            </button>
          </div>
        </form>
      )}

      {/* Date Picker Bar */}
      <div className="flex items-center justify-between gap-4 glass-card rounded-2xl px-5 py-3">
        <span className="text-xs font-medium text-[#655558]">Focus date</span>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-3 py-1.5 rounded-xl bg-white/80 border border-[#410711]/15 text-sm tabular-nums"
        />
      </div>

      {/* Calendar Views */}
      {viewMode === 'daily' && (
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-3xl font-semibold text-[#1e1617] tabular-nums">
            {selectedDate}
          </h2>
          {dailyEvents.length === 0 ? (
            <p className="text-sm text-[#655558] py-6">
              Nothing planned for this date. Click Plan outfit above to schedule a look.
            </p>
          ) : (
            <div className="space-y-3">
              {dailyEvents.map((ev) => (
                <EventCard
                  key={ev.id}
                  event={ev}
                  outfitName={ev.outfitId ? outfitMap.get(ev.outfitId)?.name : undefined}
                  onMarkWorn={() => updateStatus(ev.id, 'worn')}
                  onCancel={() => updateStatus(ev.id, 'cancelled')}
                  onDelete={() => removeEvent(ev.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {viewMode === 'weekly' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((d) => {
            const dayEvents = events.filter((e) => e.date === d);
            const weekday = new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
              weekday: 'short',
            });
            const isSelected = d === selectedDate;
            return (
              <div
                key={d}
                onClick={() => setSelectedDate(d)}
                className={`glass-card rounded-2xl p-3.5 min-h-[170px] flex flex-col gap-2 cursor-pointer transition-all ${
                  isSelected ? 'ring-2 ring-[#410711]' : ''
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#410711]">{weekday}</span>
                  <span className="text-[#655558] tabular-nums">{d.slice(8)}</span>
                </div>
                <div className="space-y-2 flex-1">
                  {dayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded-xl p-2 text-xs border ${
                        ev.status === 'cancelled'
                          ? 'bg-white/40 border-[#410711]/10 line-through text-[#655558]'
                          : ev.status === 'worn'
                            ? 'bg-[#410711]/8 border-[#410711]/20 text-[#1e1617]'
                            : 'bg-white/90 border-[#410711]/15 text-[#1e1617]'
                      }`}
                    >
                      <p className="font-medium truncate">{ev.title}</p>
                      {(ev.conflicts?.length || 0) > 0 && (
                        <p className="text-[11px] text-[#8f1d2c] mt-0.5 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>Conflict</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'monthly' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-7 gap-2.5">
          {monthDates.map((d) => {
            const count = events.filter((e) => e.date === d && e.status !== 'cancelled').length;
            const hasConflict = events.some(
              (e) => e.date === d && (e.conflicts?.length || 0) > 0,
            );
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setSelectedDate(d);
                  setViewMode('daily');
                }}
                className={`glass-card rounded-2xl p-3 text-left min-h-[76px] flex flex-col justify-between cursor-pointer ${
                  d === selectedDate ? 'ring-2 ring-[#410711]' : ''
                }`}
              >
                <span className="text-xs font-medium text-[#1e1617] tabular-nums">
                  {Number(d.slice(8))}
                </span>
                {count > 0 && (
                  <span
                    className={`text-[11px] tabular-nums ${
                      hasConflict ? 'text-[#8f1d2c] font-medium' : 'text-[#410711]'
                    }`}
                  >
                    {count} {count === 1 ? 'look' : 'looks'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Full Events List with Conflict Details */}
      {events.length > 0 && viewMode !== 'daily' && (
        <div className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
            Scheduled plans & conflict checks
          </h2>
          {events.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              outfitName={ev.outfitId ? outfitMap.get(ev.outfitId)?.name : undefined}
              onMarkWorn={() => updateStatus(ev.id, 'worn')}
              onCancel={() => updateStatus(ev.id, 'cancelled')}
              onDelete={() => removeEvent(ev.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EventCard({
  event,
  outfitName,
  onMarkWorn,
  onCancel,
  onDelete,
}: {
  event: PlannerEvent;
  outfitName?: string;
  onMarkWorn: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="glass-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="space-y-1">
        <p className="text-xs text-[#655558] tabular-nums">
          {event.date}
          {event.reminderTime ? ` · ${event.reminderTime}` : ''} · {event.occasion} ·{' '}
          <span className="capitalize text-[#410711]">{event.status}</span>
        </p>
        <h3 className="font-display text-2xl font-semibold text-[#1e1617]">{event.title}</h3>
        {outfitName && <p className="text-xs text-[#655558]">Look: {outfitName}</p>}
        {event.conflicts && event.conflicts.length > 0 && (
          <div className="pt-1 space-y-1">
            {event.conflicts.map((c, idx) => (
              <p
                key={idx}
                className="text-xs text-[#8f1d2c] flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{c.message}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {event.status === 'scheduled' && (
          <>
            <button
              type="button"
              onClick={onMarkWorn}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#410711] text-white text-xs font-medium cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Mark worn</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#410711]/15 text-xs text-[#655558] cursor-pointer"
            >
              Cancel
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onDelete}
          className="p-2 rounded-xl bg-white border border-[#410711]/15 text-[#8f1d2c] cursor-pointer"
          aria-label="Delete event"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
