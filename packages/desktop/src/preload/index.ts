import { contextBridge, ipcRenderer } from 'electron';

/**
 * The preload exposes no Node or Electron APIs to the page. Its only jobs:
 * 1. forward the core MessagePort from main to the page (MessagePorts cannot
 *    cross contextBridge, so we use window.postMessage with a transfer list);
 * 2. expose a few static facts and narrowly-scoped desktop capabilities.
 */

ipcRenderer.on('nexus:core-port', (event) => {
  // '*' is safe: the target is this same window (navigation is blocked in main), and
  // file:// pages have an opaque origin that cannot be used as targetOrigin.
  window.postMessage({ type: 'nexus:core-port' }, '*', event.ports);
});

const THEME_SOURCES = new Set(['system', 'light', 'dark']);

/** Notification requests cross into main, so validate the shape here first (ADR 0021). */
function asNotice(value: unknown): { title: string; body: string; conversationId: string } | null {
  if (typeof value !== 'object' || value === null) return null;
  const { title, body, conversationId } = value as Record<string, unknown>;
  if (typeof title !== 'string' || typeof body !== 'string' || typeof conversationId !== 'string')
    return null;
  if (!title.trim() || !conversationId) return null;
  return { title, body, conversationId };
}

contextBridge.exposeInMainWorld('nexusDesktop', {
  platform: process.platform,
  /** Native folder picker. Resolves with an absolute path, or null if cancelled. */
  pickDirectory(): Promise<string | null> {
    return ipcRenderer.invoke('nexus:pick-directory');
  },
  setTheme(source: unknown) {
    if (typeof source === 'string' && THEME_SOURCES.has(source)) {
      void ipcRenderer.invoke('nexus:set-theme', source);
    }
  },
  /** Reveals a core-produced file in Finder/Explorer. Main validates the path. */
  revealPath(path: string) {
    void ipcRenderer.invoke('nexus:reveal-path', path);
  },
  /** Shows an OS notification (ADR 0021); main validates and clips it again. */
  notify(notice: unknown) {
    const clean = asNotice(notice);
    if (clean) void ipcRenderer.invoke('nexus:notify', clean);
  },
  /** Click on a notification → callback with the conversation to open (ADR 0021). */
  onNotificationClick(handler: (conversationId: string) => void): () => void {
    if (typeof handler !== 'function') return () => {};
    const listener = (_event: unknown, conversationId: unknown) => {
      if (typeof conversationId === 'string') handler(conversationId);
    };
    ipcRenderer.on('nexus:notification-click', listener);
    return () => {
      ipcRenderer.removeListener('nexus:notification-click', listener);
    };
  },
});
