import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Download,
  Edit3,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Share2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useVoisaxStore } from '../store/useVoisaxStore';
import type { AudioFormat, GenerationRecord } from '../types/voisax';
import {
  decodeBase64ToBytes,
  DEFAULT_SAMPLE_RATE,
  encodePcmToMp3,
  extractPcmFromAudioBytes,
  formatDuration,
} from '../utils/audio';

interface WaveformPlayerProps {
  record: GenerationRecord;
  onSaveToLibrary?: (record: GenerationRecord) => void;
  onRegenerate?: () => void;
  onRename?: (id: string, newTitle: string) => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  isSaved?: boolean;
  compact?: boolean;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  record,
  onSaveToLibrary,
  onRegenerate,
  onRename,
  onTimeUpdate,
  isSaved = false,
  compact = false,
}) => {
  const { t } = useTranslation();
  const settings = useVoisaxStore((s) => s.settings);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(record.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState(settings.defaultSpeed || 1);
  const [isEncodingMp3, setIsEncodingMp3] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(record.title);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const audioUrl = useMemo(() => {
    if (!record.audioBase64) return null;
    const bytes = decodeBase64ToBytes(record.audioBase64);
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
  }, [record.audioBase64]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    setDraftTitle(record.title);
    setCurrentTime(0);
    setIsPlaying(false);
    setDuration(record.durationSec || 0);
  }, [record.id, record.title, record.durationSec]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (settings.autoPlayAfterGen && !compact) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [audioUrl, settings.autoPlayAfterGen, compact]);

  useEffect(() => {
    if (!settings.backgroundPlayback || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: record.title,
        artist: record.voiceNames.join(' & '),
        album: 'Voisax AI Voice Studio',
      });
      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play();
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => skipBy(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => skipBy(10));
    } catch {
      // MediaSession optional
    }
  });

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const skipBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.max(0, Math.min(duration || audio.duration || 0, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const target = ratio * duration;
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  const triggerDownload = async (fmt: AudioFormat) => {
    if (!record.audioBase64) return;
    const safeName = (record.title || 'voisax-audio').replace(/[^\w\u0600-\u06FF-]+/g, '_');
    const bytes = decodeBase64ToBytes(record.audioBase64);

    if (fmt === 'wav') {
      const copy = new Uint8Array(bytes.length);
      copy.set(bytes);
      const blob = new Blob([copy], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_Voisax_AI.wav`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    setIsEncodingMp3(true);
    try {
      const { pcm, sampleRate } = extractPcmFromAudioBytes(bytes, DEFAULT_SAMPLE_RATE);
      const kbps = settings.audioQuality === 'high' ? 192 : 128;
      const mp3Bytes = await encodePcmToMp3(pcm, sampleRate, kbps);
      const copy = new Uint8Array(mp3Bytes.length);
      copy.set(mp3Bytes);
      const blob = new Blob([copy], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_Voisax_AI.mp3`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsEncodingMp3(false);
    }
  };

  const handleShare = async () => {
    if (!record.audioBase64) return;
    const bytes = decodeBase64ToBytes(record.audioBase64);
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const file = new File([copy], `${record.title || 'voisax'}.wav`, { type: 'audio/wav' });

    if (navigator.share) {
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: record.title,
            text: `${record.title} — Voisax AI Audio`,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: record.title,
          text: `${record.text.slice(0, 140)} — Voisax AI`,
        });
        return;
      } catch {
        // User cancelled share
      }
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(record.text);
      setShareNote(t('player.saved'));
      setTimeout(() => setShareNote(null), 2000);
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const bars = record.waveform.length > 0 ? record.waveform : Array.from({ length: 48 }, () => 0.35);

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            const tNow = e.currentTarget.currentTime;
            const dNow = e.currentTarget.duration || duration;
            setCurrentTime(tNow);
            onTimeUpdate?.(tNow, dNow);
          }}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Header row with title + inline rename */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          {isRenaming ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onRename?.(record.id, draftTitle.trim() || record.title);
                setIsRenaming(false);
              }}
            >
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full max-w-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                autoFocus
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('app.save')}
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {record.title}
              </h3>
              {onRename && (
                <button
                  type="button"
                  onClick={() => setIsRenaming(true)}
                  aria-label={t('app.rename')}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            <span>{record.voiceNames.join(' · ')}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="uppercase">{record.language}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatDuration(duration)}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={t('studio.speed')}
          className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          {playbackRate}x
        </button>
      </div>

      {/* Interactive Waveform Visualization */}
      <div
        className="flex items-center gap-1 h-14 px-2 rounded-xl bg-stone-50 dark:bg-slate-900/70 cursor-pointer select-none"
        role="slider"
        aria-label="Audio progress"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const isRtl = document.documentElement.dir === 'rtl';
          const raw = (e.clientX - rect.left) / rect.width;
          const ratio = Math.max(0, Math.min(1, isRtl ? 1 - raw : raw));
          handleSeek(ratio);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') skipBy(5);
          if (e.key === 'ArrowLeft') skipBy(-5);
        }}
      >
        {bars.map((peak, idx) => {
          const barRatio = idx / bars.length;
          const active = barRatio <= progressRatio;
          return (
            <div
              key={idx}
              className={`flex-1 rounded-full transition-colors duration-150 ${
                active
                  ? 'bg-[#E86A53]'
                  : 'bg-stone-300 dark:bg-slate-700'
              }`}
              style={{ height: `${Math.max(18, Math.round(peak * 100))}%` }}
            />
          );
        })}
      </div>

      {/* Transport & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => skipBy(-10)}
            aria-label={t('player.back10')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            disabled={!audioUrl}
            aria-label={isPlaying ? t('player.pause') : t('player.play')}
            className="min-h-[44px] px-5 flex items-center justify-center gap-2 rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? t('player.pause') : t('player.play')}</span>
          </button>

          <button
            type="button"
            onClick={() => skipBy(10)}
            aria-label={t('player.forward10')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 ms-1">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSaveToLibrary && (
            <button
              type="button"
              onClick={() => onSaveToLibrary(record)}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isSaved
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800'
              }`}
            >
              {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{isSaved ? t('player.saved') : t('player.saveLibrary')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => triggerDownload('wav')}
            disabled={!record.audioBase64}
            className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('player.downloadWav')}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerDownload('mp3')}
            disabled={!record.audioBase64 || isEncodingMp3}
            className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isEncodingMp3 ? t('player.encodingMp3') : t('player.downloadMp3')}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label={t('player.share')}
            className="min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{shareNote || t('player.share')}</span>
          </button>

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label={t('player.regenerate')}
              className="min-h-[40px] px-3 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('player.regenerate')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Synthetic AI Audio Ethics Notice */}
      <p className="text-[11px] text-slate-400 dark:text-slate-500 border-t border-stone-100 dark:border-slate-800 pt-2.5">
        {t('app.aiNotice')}
      </p>
    </div>
  );
};
