import type { DesktopUpdateState } from '../vite-env';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.10';
export const GITHUB_REPO_OWNER = 'bambam1995';
export const GITHUB_REPO_NAME = 'dailybiblereading';
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;

export function compareSemver(a: string, b: string): number {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function isDesktopApp(): boolean {
  return Boolean(typeof window !== 'undefined' && window.desktopUpdater);
}

export function detectPlatformLabel(): string {
  if (typeof window === 'undefined') return 'Web';
  if (window.desktopApp?.platform === 'win32') return 'Windows Desktop';
  if (window.desktopApp?.platform === 'darwin') return 'macOS Desktop';
  if (/android/i.test(navigator.userAgent)) return 'Android';
  return 'Web / PWA';
}

export async function checkWebOrAndroidUpdate(): Promise<DesktopUpdateState> {
  const isAndroid = /android/i.test(navigator.userAgent);
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`,
      { headers: { Accept: 'application/vnd.github+json' } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const release = await res.json();
    const latestVersion = String(release.tag_name || '').replace(/^v/i, '');
    if (latestVersion && compareSemver(latestVersion, APP_VERSION) > 0) {
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const apkAsset = isAndroid
        ? assets.find((a: { name?: string }) => (a.name || '').toLowerCase().endsWith('.apk'))
        : null;
      return {
        status: 'available',
        currentVersion: APP_VERSION,
        version: latestVersion,
        percent: 0,
        downloadUrl: apkAsset?.browser_download_url || release.html_url || RELEASES_PAGE_URL,
        releaseUrl: release.html_url || RELEASES_PAGE_URL,
        platform: isAndroid ? 'android' : 'web',
        error: null,
      };
    }
    return {
      status: 'up_to_date',
      currentVersion: APP_VERSION,
      version: null,
      percent: 0,
      downloadUrl: null,
      releaseUrl: release.html_url || RELEASES_PAGE_URL,
      platform: isAndroid ? 'android' : 'web',
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion: APP_VERSION,
      version: null,
      percent: 0,
      downloadUrl: null,
      releaseUrl: RELEASES_PAGE_URL,
      platform: isAndroid ? 'android' : 'web',
      error: err instanceof Error ? err.message : 'Unable to check for updates.',
    };
  }
}

export function createInitialUpdateState(): DesktopUpdateState {
  return {
    status: 'idle',
    currentVersion: APP_VERSION,
    version: null,
    percent: 0,
    downloadUrl: null,
    releaseUrl: RELEASES_PAGE_URL,
    platform: isDesktopApp() ? window.desktopApp?.platform || 'desktop' : 'web',
    error: null,
  };
}
