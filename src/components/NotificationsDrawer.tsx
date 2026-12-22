import { Bell, CheckCheck, CloudSun, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AppNotification, WeatherInfo } from '../types.ts';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  weather: WeatherInfo | null;
  onRefresh: () => Promise<void>;
}

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  weather,
  onRefresh,
}: NotificationsDrawerProps) {
  if (!open) return null;

  async function markRead(id: number) {
    await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await onRefresh();
  }

  async function markAllRead() {
    await authFetch('/api/notifications/mark-all-read', { method: 'POST' });
    await onRefresh();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-xs">
      <div className="w-full max-w-md glass-card-strong h-full p-6 flex flex-col gap-5 shadow-2xl">
        <div className="flex items-center justify-between border-b hairline-divider pb-4">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#410711]" />
            <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
              Notifications & Alerts
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-medium text-[#410711] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {weather && (
          <div className="glass-oxblood rounded-2xl p-4 text-white space-y-1.5">
            <div className="flex items-center justify-between text-xs text-white/80">
              <span className="flex items-center gap-1.5">
                <CloudSun className="w-3.5 h-3.5" />
                {weather.city} weather alert
              </span>
              <span className="tabular-nums">{weather.temperatureC}°C · {weather.condition}</span>
            </div>
            <p className="text-xs leading-relaxed text-white/95">{weather.dressingTip}</p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {notifications.length === 0 ? (
            <p className="text-sm text-[#655558] text-center py-12">
              All clear. No alerts or reminders right now.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.isRead && markRead(n.id)}
                className={`rounded-2xl p-4 border transition-colors cursor-pointer ${
                  n.isRead
                    ? 'bg-white/40 border-[#410711]/8 opacity-75'
                    : 'bg-white/85 border-[#410711]/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#410711]">
                    {n.type}
                  </span>
                  {!n.isRead && (
                    <span className="text-[11px] font-medium text-[#410711]">Unread</span>
                  )}
                </div>
                <p className="text-sm font-semibold text-[#1e1617]">{n.title}</p>
                <p className="text-xs text-[#655558] mt-1 leading-relaxed">{n.message}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
