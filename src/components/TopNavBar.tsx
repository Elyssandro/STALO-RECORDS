import React, { useState } from 'react';
import { Download, Moon, ShieldCheck, Sun } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';
import { useStaloStore } from '../store/useStaloStore';
import type { AppView } from '../types/music';

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'store3d', label: 'Loja 3D' },
  { id: 'catalog2d', label: 'Estantes 2D' },
  { id: 'turntable', label: 'Vitrola' },
  { id: 'listening-room', label: 'Audição' },
  { id: 'stalo-mtv', label: 'STALO MTV' },
  { id: 'collection', label: 'Coleção' },
];

const MOBILE_NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  ...NAV_ITEMS,
  { id: 'admin', label: 'Admin' },
];

export const TopNavBar: React.FC = () => {
  const activeView = useStaloStore((s) => s.activeView);
  const theme = useStaloStore((s) => s.preferences.theme);
  const isDriveConnected = useStaloStore((s) => s.isDriveConnected);
  const setActiveView = useStaloStore((s) => s.setActiveView);
  const toggleTheme = useStaloStore((s) => s.toggleTheme);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      {/* Strict 3-Zone Top Bar Contract (64px height, single-line controls) */}
      <header className="sticky top-0 z-40 h-16 w-full bg-white dark:bg-[#141418] border-b-[3px] border-[#111111] dark:border-white/25">
        <div className="mx-auto max-w-[1440px] h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          {/* Zone 1: Single text element Brand Wordmark */}
          <button
            onClick={() => setActiveView('store3d')}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#111111] dark:text-white whitespace-nowrap shrink-0"
          >
            STALO <span className="text-[#FF408F]">RECORDS</span>
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-5 text-sm font-bold text-[#111111] dark:text-zinc-200"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-[3px] transition-colors ${
                    active
                      ? 'border-[#FF408F] text-[#FF408F]'
                      : 'border-transparent hover:border-[#A2D9F7]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Admin + Theme + conditional PWA Install */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActiveView('admin')}
              aria-label="Abrir Painel Administrativo Google Drive"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold pop-border pop-press whitespace-nowrap shrink-0 ${
                activeView === 'admin'
                  ? 'bg-[#FF408F] text-white'
                  : isDriveConnected
                    ? 'bg-[#FFE34D] text-[#111111]'
                    : 'bg-white dark:bg-[#23232B] text-[#111111] dark:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </button>

            {!isInstalled && (isInstallable || isIOS) && (
              <button
                onClick={() => {
                  if (isInstallable) void install();
                  else setShowIOSGuide(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[#FFE34D] text-[#111111] pop-border pop-press whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Instalar
              </button>
            )}

            <button
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[#A2D9F7] dark:bg-[#23232B] text-[#111111] dark:text-white pop-border pop-press whitespace-nowrap shrink-0"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-[#FFE34D]" />}
              <span className="hidden sm:inline">{theme === 'light' ? 'Escuro' : 'Claro'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Navigation Strip (visible only < md, compact height) */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden sticky top-16 z-30 flex items-center justify-start gap-1 bg-[#F6FAFD] dark:bg-[#18181C] border-b-2 border-[#111111] dark:border-white/20 px-2 py-1.5 overflow-x-auto"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 border-2 ${
                active
                  ? 'bg-[#FF408F] text-white border-[#111111]'
                  : 'border-transparent text-[#111111] dark:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Offline Notification Banner */}
      {!isOnline && (
        <div className="bg-[#FFE34D] text-[#111111] text-center text-xs font-extrabold py-1.5 border-b-2 border-[#111111]">
          Modo Offline — Recursos visuais e catálogo local disponíveis. Músicas em nuvem requerem conexão.
        </div>
      )}

      {/* iOS Safari Guided Install Modal */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/70 p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#18181C] p-6 pop-border pop-shadow"
          >
            <h3 className="font-display text-lg font-extrabold text-[#111111] dark:text-white">
              Instalar STALO RECORDS no iPhone
            </h3>
            <p className="mt-2 text-sm text-[#4A5568] dark:text-zinc-300 leading-relaxed">
              1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
              <br />
              2. Role e toque em <strong>Adicionar à Tela de Início</strong>.
            </p>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full py-2.5 text-xs font-extrabold bg-[#A2D9F7] text-[#111111] pop-border"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
