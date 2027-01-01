export interface DesktopUpdateState {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'up_to_date' | 'error';
  currentVersion: string;
  version: string | null;
  percent: number;
  downloadUrl: string | null;
  releaseUrl?: string | null;
  platform: string;
  error?: string | null;
}

declare global {
  const __APP_VERSION__: string;

  interface ImportMetaEnv {
    readonly VITE_ESV_PROXY_URL?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }

  interface Window {
    desktopApp?: {
      isDesktop: boolean;
      platform: string;
    };
    desktopUpdater?: {
      getState: () => Promise<DesktopUpdateState>;
      checkForUpdates: () => Promise<DesktopUpdateState>;
      downloadUpdate: () => Promise<DesktopUpdateState>;
      installUpdate: () => Promise<DesktopUpdateState>;
      openDownloadUrl: (url: string) => Promise<void>;
      onStatus: (callback: (state: DesktopUpdateState) => void) => () => void;
    };
  }
}
