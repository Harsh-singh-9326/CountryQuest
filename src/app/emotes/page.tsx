'use client';

import { Check, Lock, Save, Smile, Star, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { QuickPlayCard } from '../../components/auth/QuickPlayCard';
import { GlobiEmote } from '../../components/emotes/GlobiEmote';
import { useSocket } from '../../components/providers/SocketProvider';
import { useAuth } from '../../components/providers/AuthProvider';
import {
  DEFAULT_EQUIPPED_EMOTES,
  EMOTE_CATALOG,
  EMOTE_COLLECTIONS,
  EMOTE_DECK_SIZE,
  NEW_EMOTE_IDS,
  getEmoteById,
  type EmoteCategory,
} from '../../shared/emotes';

type EmoteFilter = 'all' | 'new' | EmoteCategory;

export default function EmotesCollectionPage() {
  const { applyDeck } = useSocket();
  const { user, settings } = useAuth();
  const [equipped, setEquipped] = useState<string[]>(DEFAULT_EQUIPPED_EMOTES);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [muteEmotes, setMuteEmotes] = useState(false);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<EmoteFilter>('all');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);

  useEffect(() => {
    fetch('/api/emotes/deck', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.deck) {
          setEquipped(data.deck.equippedEmotes ?? DEFAULT_EQUIPPED_EMOTES);
          setFavorites(data.deck.favoriteEmotes ?? []);
          setMuteEmotes(Boolean(data.deck.muteEmotes));
        }
      });
  }, [user?.id]);

  const handleAssignToSlot = (emoteId: string) => {
    const emote = getEmoteById(emoteId);
    if (!emote || !emote.unlockedByDefault) return;

    setSaveMessage(null);
    setEquipped((prev) => {
      const next = [...prev];
      const existingIdx = next.indexOf(emoteId);
      if (existingIdx !== -1) {
        // Swap positions cleanly so deck always has 8 unique emotes
        const temp = next[activeSlot];
        next[activeSlot] = emoteId;
        next[existingIdx] = temp;
      } else {
        next[activeSlot] = emoteId;
      }
      return next;
    });
    setActiveSlot((s) => (s + 1) % EMOTE_DECK_SIZE);
  };

  const toggleFavorite = (emoteId: string) => {
    setSaveMessage(null);
    setFavorites((prev) =>
      prev.includes(emoteId) ? prev.filter((id) => id !== emoteId) : [...prev, emoteId],
    );
  };

  const handleSave = async (forceAllow = false) => {
    if (!user && !forceAllow) {
      setShowGuestPrompt(true);
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    const res = await fetch('/api/emotes/deck', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        equippedEmotes: equipped,
        favoriteEmotes: favorites,
        muteEmotes,
      }),
    });
    if (res.ok) applyDeck(equipped, muteEmotes);
    setSaving(false);
    setSaveMessage(res.ok ? 'Emote deck & preferences saved!' : 'Failed to save emote deck.');
  };

  const reducedMotion = settings ? !settings.animationsEnabled : false;
  const filteredCatalog =
    categoryFilter === 'all'
      ? [...EMOTE_CATALOG].sort(
          (a, b) =>
            Number(b.unlockedByDefault) - Number(a.unlockedByDefault) ||
            Number(NEW_EMOTE_IDS.has(b.id)) - Number(NEW_EMOTE_IDS.has(a.id)),
        )
      : categoryFilter === 'new'
        ? EMOTE_CATALOG.filter((e) => NEW_EMOTE_IDS.has(e.id))
        : EMOTE_CATALOG.filter((e) => e.category === categoryFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-400">
            <Smile className="h-4 w-4" /> Original Mascot • Globi Collection
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-white">
            Emote Deck & Collection
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Equip 8 animated Globi reactions for 1v1 matches. All 24 emotes (including 8 new Country
            Flair reactions!) are unlocked and free.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMuteEmotes((m) => !m)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              muteEmotes
                ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                : 'border-[#25334F] bg-[#11192B] text-slate-200'
            }`}
          >
            {muteEmotes ? (
              <>
                <VolumeX className="h-4 w-4 shrink-0" /> Emotes Muted
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 shrink-0 text-emerald-400" /> Emotes Active
              </>
            )}
          </button>

          {user ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="h-4 w-4 shrink-0" />
              {saving ? 'Saving...' : 'Save Deck'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowGuestPrompt((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
            >
              <Save className="h-4 w-4 shrink-0" />
              Enter Name to Save
            </button>
          )}
        </div>
      </div>

      {!user && showGuestPrompt && (
        <QuickPlayCard
          title="Enter Your Name to Save Deck"
          subtitle="No signup required — your equipped emotes will be saved immediately."
          ctaLabel="Continue & Save"
          onSuccess={() => {
            setShowGuestPrompt(false);
            void handleSave(true);
          }}
        />
      )}

      {saveMessage && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-2 text-xs text-emerald-200">
          {saveMessage}
        </div>
      )}

      {/* Equipped 8-Slot Emote Deck */}
      <section className="rounded-2xl border border-[#25334F] bg-[#11192B] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">
            Equipped Match Deck ({equipped.length}/{EMOTE_DECK_SIZE} Slots)
          </h2>
          <span className="text-xs text-slate-400">
            Select a slot below, then click any unlocked emote to assign it.
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
          {equipped.map((emoteId, idx) => {
            const emote = getEmoteById(emoteId);
            const selected = activeSlot === idx;
            return (
              <button
                key={`${emoteId}-${idx}`}
                type="button"
                onClick={() => setActiveSlot(idx)}
                className={`relative flex flex-col items-center justify-center rounded-xl border p-2.5 transition-all ${
                  selected
                    ? 'border-blue-500 bg-blue-600/20 ring-2 ring-blue-500/40'
                    : 'border-[#25334F] bg-[#0B111E] hover:border-slate-500'
                }`}
              >
                <span className="absolute top-1 left-1.5 font-mono text-[10px] text-slate-500">
                  {idx + 1}
                </span>
                <GlobiEmote emoteId={emoteId} size={56} animate={!reducedMotion} />
                <span className="mt-1 truncate w-full text-center text-[10px] font-medium text-slate-200">
                  {emote?.name ?? emoteId}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Collection Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: 'All 24 + Upcoming' },
            { key: 'new', label: 'New Country Flair (8)' },
            { key: 'geography_reactions', label: 'Geography Reactions' },
            { key: 'competitive_reactions', label: 'Competitive' },
            { key: 'celebration_friendly', label: 'Celebration & Friendly' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategoryFilter(tab.key as EmoteFilter)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                categoryFilter === tab.key
                  ? 'bg-blue-600 text-white'
                  : 'border border-[#25334F] bg-[#11192B] text-slate-300 hover:bg-[#182238]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-400">
          {EMOTE_COLLECTIONS.filter((c) => c.released).length} released collection •{' '}
          {EMOTE_COLLECTIONS.filter((c) => !c.released).length} upcoming
        </div>
      </div>

      {/* Emote Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {filteredCatalog.map((emote) => {
          const isEquipped = equipped.includes(emote.id);
          const isFav = favorites.includes(emote.id);
          const isNew = NEW_EMOTE_IDS.has(emote.id);
          const locked = !emote.unlockedByDefault;

          return (
            <div
              key={emote.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                locked
                  ? 'border-[#25334F]/70 bg-[#0B111E]/70 opacity-70'
                  : isEquipped
                    ? 'border-blue-500/50 bg-[#11192B]'
                    : 'border-[#25334F] bg-[#11192B]'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-[#182238] px-2 py-0.5 text-[10px] font-medium text-slate-400">
                    {locked ? 'Locked (Future)' : isEquipped ? 'Equipped' : 'Unlocked'}
                  </span>
                  {isNew && (
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                      NEW
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggleFavorite(emote.id)}
                  className="rounded p-1 text-slate-400 hover:text-amber-400"
                  aria-label="Toggle favorite"
                >
                  <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                </button>
              </div>

              <div className="flex justify-center py-1 relative">
                <GlobiEmote emoteId={emote.id} size={84} animate={!locked && !reducedMotion} />
                {locked && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="rounded-full bg-[#0B111E]/90 p-2 border border-[#25334F]">
                      <Lock className="h-4 w-4 text-slate-400" />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="text-sm font-semibold text-white">{emote.name}</div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {locked ? emote.unlockRequirement : emote.meaning}
                </p>
              </div>

              <button
                type="button"
                disabled={locked}
                onClick={() => handleAssignToSlot(emote.id)}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                  locked
                    ? 'border border-[#25334F] bg-[#0B111E] text-slate-500 cursor-not-allowed'
                    : isEquipped
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-blue-600 text-white hover:bg-blue-500'
                }`}
              >
                {locked ? (
                  'Future Collection'
                ) : isEquipped ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Move to Slot #{activeSlot + 1}
                  </>
                ) : (
                  `Equip to Slot #${activeSlot + 1}`
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
