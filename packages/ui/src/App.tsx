import type { RpcClient } from '@nexus/protocol';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CoreStore } from './model/coreStore';
import { type ThemePreference, useThemePreference } from './theme/themePreference';
import { Workspace } from './workspace/Workspace';

/** What the hosting shell (Electron today, a browser later) offers the UI. */
export type Platform = {
  /** Native translucent sidebar is available (macOS Electron). */
  vibrancy: boolean;
  /** Aligns native chrome with the in-app appearance choice. */
  setNativeTheme?: (preference: ThemePreference) => void;
  /** Native folder picker; absent in shells without one (users type the path). */
  pickDirectory?: () => Promise<string | null>;
  /** Reveals a local file in the OS file manager; absent outside desktop shells. */
  revealPath?: (path: string) => void;
  /** The shell can embed a real <webview> for the preview pane (ADR 0014). */
  webPreview?: boolean;
  /** Shows an OS notification; absent in shells without one (ADR 0021). */
  notify?: (notice: { title: string; body: string; conversationId: string }) => void;
  /** Subscribes to notification clicks; returns an unsubscribe function (ADR 0021). */
  onNotificationClick?: (handler: (conversationId: string) => void) => () => void;
};

export type AppProps = {
  /** Resolves once the core connection is ready. */
  connect: () => Promise<RpcClient>;
  platform: Platform;
};

export function App({ connect, platform }: AppProps) {
  const { preference, setPreference } = useThemePreference(platform.setNativeTheme);
  const [store] = useState(() => new CoreStore(connect));
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);

  useEffect(() => {
    void store.start();
  }, [store]);

  useEffect(() => {
    if (platform.vibrancy) document.documentElement.setAttribute('data-vibrancy', '');
    return () => document.documentElement.removeAttribute('data-vibrancy');
  }, [platform.vibrancy]);

  return (
    <Workspace
      store={store}
      snapshot={snapshot}
      pickDirectory={platform.pickDirectory ?? null}
      revealPath={platform.revealPath ?? null}
      webPreview={platform.webPreview ?? false}
      notify={platform.notify ?? null}
      onNotificationClick={platform.onNotificationClick ?? null}
      theme={preference}
      onThemeChange={setPreference}
    />
  );
}
