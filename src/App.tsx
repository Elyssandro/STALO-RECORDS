/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { Catalog2DShelves } from './components/Catalog2DShelves';
import { CollectionAndStatsView } from './components/CollectionAndStatsView';
import { GlobalMiniPlayer } from './components/GlobalMiniPlayer';
import { ListeningRoomView } from './components/ListeningRoomView';
import { TopNavBar } from './components/TopNavBar';
import { VinylInspectorModal } from './components/VinylInspectorModal';
import { RecordStore3D } from './scenes/RecordStore3D';
import { Turntable3DView } from './scenes/Turntable3DView';
import { hydrateStaloRuntime, useStaloStore } from './store/useStaloStore';

export default function App() {
  const activeView = useStaloStore((s) => s.activeView);
  const theme = useStaloStore((s) => s.preferences.theme);

  useEffect(() => {
    hydrateStaloRuntime();

    // Register lightweight PWA Service Worker for visual asset caching
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore registration failure in restricted preview frames
      });
    }
  }, []);

  return (
    <div className="min-h-dvh flex flex-col bg-[#F6FAFD] text-[#111111] dark:bg-[#0E0E10] dark:text-[#FFFFFF]">
      <TopNavBar />

      <main className="flex-1 w-full">
        {activeView === 'store3d' && <RecordStore3D />}
        {activeView === 'catalog2d' && <Catalog2DShelves />}
        {activeView === 'turntable' && <Turntable3DView />}
        {activeView === 'listening-room' && <ListeningRoomView />}
        {activeView === 'collection' && <CollectionAndStatsView />}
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
