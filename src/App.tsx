/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { AdminPanelView } from './components/AdminPanelView';
import { Catalog2DShelves } from './components/Catalog2DShelves';
import { CollectionAndStatsView } from './components/CollectionAndStatsView';
import { GlobalMiniPlayer } from './components/GlobalMiniPlayer';
import { ListeningRoomView } from './components/ListeningRoomView';
import { StaloMtvView } from './components/StaloMtvView';
import { TopNavBar } from './components/TopNavBar';
import { VinylInspectorModal } from './components/VinylInspectorModal';
import { RecordStore3D } from './scenes/RecordStore3D';
import { Turntable3DView } from './scenes/Turntable3DView';
import { hydrateStaloRuntime, useStaloStore } from './store/useStaloStore';

export default function App() {
  const activeView = useStaloStore((s) => s.activeView);
  const theme = useStaloStore((s) => s.preferences.theme);
  const isDriveConnected = useStaloStore((s) => s.isDriveConnected);
  const initDriveAuthListener = useStaloStore((s) => s.initDriveAuthListener);

  useEffect(() => {
    hydrateStaloRuntime();
    initDriveAuthListener();

    // Register lightweight PWA Service Worker for visual asset caching
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore registration failure in restricted preview frames
      });
    }
  }, [initDriveAuthListener]);

  // Automatic periodic sync scheduler for Google Drive collections with autoSyncEnabled
  useEffect(() => {
    if (!isDriveConnected) return;

    const timer = window.setInterval(() => {
      const state = useStaloStore.getState();
      if (!state.isDriveConnected || state.driveSyncProgress.active) return;

      const now = Date.now();
      const due = state.driveCollections.find((col) => {
        if (!col.autoSyncEnabled) return false;
        if (!col.lastSyncedAt) return true;
        const elapsedMin = (now - new Date(col.lastSyncedAt).getTime()) / 60000;
        return elapsedMin >= col.autoSyncIntervalMinutes;
      });

      if (due) {
        void state.syncSingleDriveCollection(due.id);
      }
    }, 60_000);

    return () => window.clearInterval(timer);
  }, [isDriveConnected]);

  return (
    <div className="min-h-dvh flex flex-col bg-[#F6FAFD] text-[#111111] dark:bg-[#0E0E10] dark:text-[#FFFFFF]">
      <TopNavBar />

      <main className="flex-1 w-full">
        {activeView === 'store3d' && <RecordStore3D />}
        {activeView === 'catalog2d' && <Catalog2DShelves />}
        {activeView === 'turntable' && <Turntable3DView />}
        {activeView === 'listening-room' && <ListeningRoomView />}
        {activeView === 'stalo-mtv' && <StaloMtvView />}
        {activeView === 'collection' && <CollectionAndStatsView />}
        {activeView === 'admin' && <AdminPanelView />}
      </main>

      <VinylInspectorModal />
      <GlobalMiniPlayer />

      <Toaster
        position="top-right"
        theme={theme}
        toastOptions={{
          style: {
            border: '2.5px solid #111111',
            borderRadius: '0px',
            boxShadow: '3px 3px 0px #111111',
            fontWeight: 700,
          },
        }}
      />
    </div>
  );
}
