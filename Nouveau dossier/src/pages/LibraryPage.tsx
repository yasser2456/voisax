import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Heart,
  Lock,
  Play,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WaveformPlayer } from '../components/WaveformPlayer';
import {
  deleteGenerationInCloud,
  updateGenerationInCloud,
} from '../services/firebase';
import {
  deleteCachedAudioClip,
  getCachedAudioClip,
} from '../services/offlineCache';
import { useVoisaxStore } from '../store/useVoisaxStore';
import type { GenerationRecord } from '../types/voisax';
import { formatDuration } from '../utils/audio';

export const LibraryPage: React.FC = () => {
  const { t } = useTranslation();

  const library = useVoisaxStore((s) => s.library);
  const updateLibraryRecord = useVoisaxStore((s) => s.updateLibraryRecord);
  const removeLibraryRecords = useVoisaxStore((s) => s.removeLibraryRecords);
  const settings = useVoisaxStore((s) => s.settings);
  const libraryUnlocked = useVoisaxStore((s) => s.libraryUnlocked);
  const setLibraryUnlocked = useVoisaxStore((s) => s.setLibraryUnlocked);
  const user = useVoisaxStore((s) => s.user);
  const setActiveTab = useVoisaxStore((s) => s.setActiveTab);

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'single' | 'duo' | 'batch' | 'favorites'>(
    'all'
  );
  const [sortBy, setSortBy] = useState<'newest' | 'duration'>('newest');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [playingRecord, setPlayingRecord] = useState<GenerationRecord | null>(null);
  const [passInput, setPassInput] = useState('');
  const [passError, setPassError] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = library.filter((item) => {
      if (filterType === 'single' && item.type !== 'single') return false;
      if (filterType === 'duo' && item.type !== 'duo') return false;
      if (filterType === 'batch' && item.type !== 'batch') return false;
      if (filterType === 'favorites' && !item.favorite) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        item.voiceNames.some((n) => n.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) =>
      sortBy === 'duration' ? b.durationSec - a.durationSec : b.createdAt - a.createdAt
    );
  }, [library, query, filterType, sortBy]);

  if (settings.passcodeHash && !libraryUnlocked) {
    return (
      <div className="max-w-md mx-auto my-12 rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-stone-100 dark:bg-slate-800 mx-auto flex items-center justify-center text-slate-600 dark:text-slate-300">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {t('library.lockedTitle')}
        </h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (btoa(passInput) === settings.passcodeHash) {
              setLibraryUnlocked(true);
              setPassError(false);
            } else {
              setPassError(true);
            }
          }}
        >
          <input
            type="password"
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
            placeholder={t('library.enterPasscode')}
            className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-4 py-2.5 text-sm text-center"
          />
          {passError && (
            <p className="text-xs text-rose-600">{t('library.wrongPasscode')}</p>
          )}
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-semibold"
          >
            {t('library.unlock')}
          </button>
        </form>
      </div>
    );
  }

  const handlePlayItem = async (item: GenerationRecord) => {
    const cached = item.audioBase64 || (await getCachedAudioClip(item.id));
    setPlayingRecord({
      ...item,
      audioBase64: cached || undefined,
    });
  };

  const handleToggleFav = async (item: GenerationRecord) => {
    const nextFav = !item.favorite;
    updateLibraryRecord(item.id, { favorite: nextFav });
    if (user) {
      await updateGenerationInCloud(item.id, { favorite: nextFav }).catch(() => {});
    }
  };

  const handleRename = async (id: string, newTitle: string) => {
    updateLibraryRecord(id, { title: newTitle });
    if (playingRecord?.id === id) {
      setPlayingRecord({ ...playingRecord, title: newTitle });
    }
    if (user) {
      await updateGenerationInCloud(id, { title: newTitle }).catch(() => {});
    }
  };

  const handleDeleteIds = async (ids: string[]) => {
    removeLibraryRecords(ids);
    if (playingRecord && ids.includes(playingRecord.id)) {
      setPlayingRecord(null);
    }
    for (const id of ids) {
      await deleteCachedAudioClip(id);
      if (user) {
        await deleteGenerationInCloud(id).catch(() => {});
      }
    }
    setSelectedIds([]);
    setBulkMode(false);
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t('library.title')} ({library.length})
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('library.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBulkMode((v) => !v);
              setSelectedIds([]);
            }}
            className="min-h-[38px] px-3.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {t('library.bulkSelect')}
          </button>

          {bulkMode && selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => handleDeleteIds(selectedIds)}
              className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {t('library.deleteSelected')} ({selectedIds.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('library.searchPlaceholder')}
            className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#151B23] ps-10 pe-4 py-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-slate-800/80 overflow-x-auto">
          {(['all', 'single', 'duo', 'batch', 'favorites'] as const).map((ft) => (
            <button
              key={ft}
              type="button"
              onClick={() => setFilterType(ft)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                filterType === ft
                  ? 'bg-white dark:bg-[#151B23] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {ft === 'all'
                ? t('library.filterAll')
                : ft === 'single'
                ? t('library.filterSingle')
                : ft === 'duo'
                ? t('library.filterDuo')
                : ft === 'batch'
                ? t('library.filterBatch')
                : t('library.filterFavorites')}
            </button>
          ))}
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'duration')}
          aria-label="Sort"
          className="rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#151B23] px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="newest">{t('library.sortNewest')}</option>
          <option value="duration">{t('library.sortDuration')}</option>
        </select>
      </div>

      {playingRecord && (
        <WaveformPlayer
          record={playingRecord}
          onRename={handleRename}
          compact
        />
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 dark:border-slate-700 p-10 text-center space-y-3">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
            {t('library.emptyTitle')}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t('library.emptyDesc')}
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="min-h-[42px] px-5 rounded-xl bg-[var(--voisax-accent)] text-white text-xs font-semibold"
          >
            {t('nav.studio')}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-stone-200 dark:divide-slate-800 rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] overflow-hidden">
          {filtered.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const dateStr = new Date(item.createdAt).toLocaleDateString();

            return (
              <div
                key={item.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-stone-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {bulkMode && (
                    <button
                      type="button"
                      onClick={() => toggleSelectId(item.id)}
                      aria-label={`Select ${item.title}`}
                      className="text-slate-500 hover:text-[var(--voisax-accent)]"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-[var(--voisax-accent)]" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handlePlayItem(item)}
                    aria-label={`${t('player.play')} ${item.title}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[var(--voisax-accent)]/10 text-[var(--voisax-accent)] dark:text-teal-300 hover:bg-[var(--voisax-accent)]/20 shrink-0"
                  >
                    <Play className="w-4 h-4" />
                  </button>

                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      <span className="uppercase">{item.type}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{item.voiceNames.join(', ')}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDuration(item.durationSec)}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{dateStr}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFav(item)}
                    aria-label={`Favorite ${item.title}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#E86A53]"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        item.favorite ? 'fill-[#E86A53] text-[#E86A53]' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteIds([item.id])}
                    aria-label={`${t('app.delete')} ${item.title}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
