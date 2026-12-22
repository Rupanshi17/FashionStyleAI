import { useState, type FormEvent } from 'react';
import {
  ExternalLink,
  RefreshCw,
  Send,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ChatMessage, ShoppingGapSuggestion, WeatherInfo } from '../types.ts';

interface StylistAssistantViewProps {
  messages: ChatMessage[];
  weather: WeatherInfo | null;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

const PROMPTS = [
  'Style my oxblood pieces for an evening gallery dinner.',
  'What color pairings flatter my existing wardrobe best?',
  'What should I wear today based on the weather?',
  'How can I turn my work pieces into relaxed weekend looks?',
];

export function StylistAssistantView({
  messages,
  weather,
  onRefresh,
  onError,
  onNotice,
}: StylistAssistantViewProps) {
  const [subTab, setSubTab] = useState<'chat' | 'shopping'>('chat');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [gaps, setGaps] = useState<ShoppingGapSuggestion[]>([]);
  const [loadingGaps, setLoadingGaps] = useState(false);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setInput('');
    try {
      const res = await authFetch('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          weatherSummary: weather
            ? `${weather.city}: ${weather.temperatureC}°C, ${weather.condition}`
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error || 'Could not reach your stylist.');
        return;
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  async function clearHistory() {
    try {
      await authFetch('/api/assistant/messages', { method: 'DELETE' });
      await onRefresh();
      onNotice('Conversation cleared.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not clear history.');
    }
  }

  async function loadShoppingGaps() {
    setLoadingGaps(true);
    try {
      const res = await authFetch('/api/ai/shopping-gaps', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error || 'Could not analyze wardrobe gaps.');
        return;
      }
      setGaps(json.suggestions || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gap analysis failed.');
    } finally {
      setLoadingGaps(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#410711]/75 uppercase">
            Closet-Aware Guidance
          </p>
          <h1 className="font-display text-4xl md:text-5xl font-medium text-[#1e1617] mt-1">
            AI Fashion Assistant
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#410711]/6">
          <button
            type="button"
            onClick={() => setSubTab('chat')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              subTab === 'chat' ? 'bg-white text-[#410711] shadow-sm' : 'text-[#655558]'
            }`}
          >
            Stylist chat
          </button>
          <button
            type="button"
            onClick={() => setSubTab('shopping')}
            className={`px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              subTab === 'shopping' ? 'bg-white text-[#410711] shadow-sm' : 'text-[#655558]'
            }`}
          >
            Smart shopping gaps
          </button>
        </div>
      </div>

      {subTab === 'chat' ? (
        <div className="glass-card rounded-3xl p-5 md:p-6 flex flex-col min-h-[540px] max-h-[68vh]">
          <div className="flex items-center justify-between pb-4 border-b hairline-divider">
            <p className="text-xs text-[#655558]">
              Grounded in your live wardrobe inventory and current city weather
            </p>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="flex items-center gap-1 text-xs text-[#655558] hover:text-[#8f1d2c] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-5 space-y-4 pr-1">
            {messages.length === 0 ? (
              <div className="space-y-4 py-6 text-center">
                <p className="font-display text-3xl text-[#1e1617]">
                  Ask your personal stylist anything.
                </p>
                <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                  {PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="px-4 py-2 rounded-xl bg-white/80 hover:bg-white border border-[#410711]/15 text-xs text-[#410711] cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#410711] text-white'
                        : 'bg-white/85 border border-[#410711]/10 text-[#1e1617]'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-white/80 border border-[#410711]/10 text-xs text-[#655558] flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#410711]" />
                  <span>Reviewing your wardrobe...</span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="pt-4 border-t hairline-divider flex gap-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for an outfit idea, color match, or occasion tip..."
              className="flex-1 px-4 py-3 rounded-xl bg-white/90 border border-[#410711]/15 text-sm text-[#1e1617] focus:outline-none focus:ring-2 focus:ring-[#410711]/25"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-5 py-3 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
                Mindful Wardrobe Gap Analysis
              </h2>
              <p className="text-sm text-[#655558]">
                Discover only the 3 missing staple pieces that unlock the most new combinations inside your budget.
              </p>
            </div>
            <button
              type="button"
              onClick={loadShoppingGaps}
              disabled={loadingGaps}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {loadingGaps ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ShoppingBag className="w-4 h-4" />
              )}
              <span>{loadingGaps ? 'Analyzing...' : 'Analyze gaps'}</span>
            </button>
          </div>

          {gaps.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {gaps.map((g, i) => (
                <div key={i} className="glass-card rounded-3xl p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <p className="text-xs text-[#410711] font-medium">
                      {g.category} · {g.colorRecommendation}
                    </p>
                    <h3 className="font-display text-2xl font-semibold text-[#1e1617]">
                      {g.title}
                    </h3>
                    <p className="text-sm text-[#655558] leading-relaxed">
                      {g.whyItUnlocksWardrobe}
                    </p>
                    <p className="text-xs text-[#655558] tabular-nums pt-1">
                      Target budget: {g.estimatedBudgetRange}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-3 border-t hairline-divider">
                    {g.retailerLinks.map((link) => (
                      <a
                        key={link.label}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-[#410711]/15 text-xs font-medium text-[#410711]"
                      >
                        <span>{link.label}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
