import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Download, HardDrive, CircleCheck, CircleDashed, RefreshCcw, MonitorDown, Info, ExternalLink,
} from 'lucide-react';
import { api, apiUrl, getErrorMessage, formatDate } from '../lib/api';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { DownloadItem } from '../components/types-extra';

const STATUS_META: Record<string, { label: string; cls: string; icon: typeof CircleCheck }> = {
  not_installed: { label: 'Not Installed', cls: 'bg-ink-700 text-slate-400', icon: CircleDashed },
  queued: { label: 'Queued', cls: 'bg-amber-500/15 text-amber-400', icon: CircleDashed },
  installing: { label: 'Installing', cls: 'bg-neon-blue/15 text-neon-blue', icon: RefreshCcw },
  installed: { label: 'Installed', cls: 'bg-neon-green/15 text-neon-green', icon: CircleCheck },
  update_available: { label: 'Update Available', cls: 'bg-accent/20 text-accent-soft', icon: RefreshCcw },
};

export default function DownloadsPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['downloads'],
    queryFn: () => api.get('/downloads').then((r) => r.data),
  });

  const setStatus = useMutation({
    mutationFn: ({ gameId, status, installDir }: { gameId: string; status: string; installDir?: string }) =>
      api.put(`/downloads/${gameId}/status`, { status, installDir }),
    onSuccess: () => {
      toast('Install state saved', 'success');
      qc.invalidateQueries({ queryKey: ['downloads'] });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (isLoading) return <Loading label="Loading downloads…" />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;
  const items: DownloadItem[] = data?.items || [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <div className="flex items-center gap-3 mb-1">
        <span className="p-2 rounded-lg bg-accent/15 text-accent-soft"><Download size={22} /></span>
        <h1 className="font-display text-2xl font-bold text-white">Downloads</h1>
      </div>
      <p className="text-sm text-slate-500 mb-6">Manage installation status for the games in your library.</p>

      {/* honest-platform notice */}
      <div className="card p-4 mb-6 flex gap-3 border-ink-600">
        <Info size={18} className="text-neon-blue shrink-0 mt-0.5" />
        <div className="text-xs text-slate-400 leading-relaxed">
          <p className="font-semibold text-slate-200 mb-0.5">How GameON downloads work</p>
          A browser page can't write game files to your disk the way Steam's desktop app does, so GameON tracks your
          <span className="text-slate-200"> installation state</span> and points you to the publisher's official installer.
          Full in-app download management arrives with the <span className="text-accent-soft">GameON Desktop Launcher</span>,
          which will connect to this same library through GameON's API.
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Nothing to download yet"
          subtitle="Games you purchase or claim appear here with their installation status."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <DownloadRow key={item.gameId} item={item} onStatus={(s, dir) => setStatus.mutate({ gameId: item.gameId, status: s, installDir: dir })} />
          ))}
        </div>
      )}
    </div>
  );
}

function DownloadRow({ item, onStatus }: { item: DownloadItem; onStatus: (status: string, installDir?: string) => void }) {
  const [dirOpen, setDirOpen] = useState(false);
  const [dir, setDir] = useState(item.installDir || '');
  const meta = STATUS_META[item.status] || STATUS_META.not_installed;
  const Icon = meta.icon;

  return (
    <div className="card p-4">
      <div className="flex items-center gap-4 flex-wrap">
        <Link to={`/games/${item.slug}`} className="w-24 shrink-0">
          <div className="aspect-[16/9] rounded-lg overflow-hidden bg-ink-800">
            {item.coverUrl && <img src={item.coverUrl} alt={item.title} className="w-full h-full object-cover" loading="lazy" />}
          </div>
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/games/${item.slug}`} className="font-semibold text-sm text-slate-100 hover:text-accent-soft">{item.title}</Link>
          <p className="text-xs text-slate-500 mt-0.5">
            Acquired {item.acquiredAt ? formatDate(item.acquiredAt) : '—'} · via {item.acquiredVia === 'purchase' ? 'purchase' : item.acquiredVia}
          </p>
          {item.installDir && (
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1"><HardDrive size={10} /> {item.installDir}</p>
          )}
        </div>
        <span className={`chip ${meta.cls} flex items-center gap-1`}>
          <Icon size={11} className={item.status === 'installing' ? 'animate-spin' : ''} /> {meta.label}
        </span>
        <div className="flex gap-2">
          <button
            className="btn-primary text-xs"
            onClick={() => setDirOpen((v) => !v)}
          >
            <MonitorDown size={13} /> {item.status === 'installed' ? 'Manage' : 'Install'}
          </button>
        </div>
      </div>

      {dirOpen && (
        <div className="mt-3 pt-3 border-t border-ink-700 space-y-2">
          <label className="label">Installation folder (optional note — where you installed it on this machine)</label>
          <div className="flex gap-2">
            <input className="input flex-1" value={dir} onChange={(e) => setDir(e.target.value)} placeholder="e.g. D:\Games\GameON\title" />
            <button
              className="btn-secondary text-xs"
              onClick={() => { onStatus('installed', dir); setDirOpen(false); }}
            >
              <CircleCheck size={13} /> Mark installed
            </button>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {item.status !== 'installed' && (
              <button className="btn-ghost text-xs" onClick={() => onStatus('queued')}>Queue for install</button>
            )}
            {item.status === 'installed' && (
              <button className="btn-ghost text-xs" onClick={() => { onStatus('update_available'); setDirOpen(false); }}>
                <RefreshCcw size={12} /> Flag update available
              </button>
            )}
            <button className="btn-ghost text-xs" onClick={() => { onStatus('not_installed'); setDirOpen(false); }}>Reset to Not Installed</button>
            <a
              className="btn-ghost text-xs"
              href={apiUrl(`/downloads/${item.gameId}/manifest`)}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={12} /> View manifest
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
