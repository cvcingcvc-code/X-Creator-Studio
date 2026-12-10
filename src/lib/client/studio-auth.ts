'use client';

const PASSCODE_STORAGE_KEY = 'x_creator_studio_passcode';
export const PASSCODE_REQUIRED_EVENT = 'studio:passcode-required';

let interceptorInstalled = false;

export function getStoredPasscode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(PASSCODE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredPasscode(passcode: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = passcode.trim();
    if (cleaned) {
      window.sessionStorage.setItem(PASSCODE_STORAGE_KEY, cleaned);
    } else {
      window.sessionStorage.removeItem(PASSCODE_STORAGE_KEY);
    }
  } catch {}
}

/**
 * 为所有同源 /api/* 请求自动附加 x-studio-passcode 请求头；
 * 若服务端返回 401 UNAUTHORIZED_PASSCODE，派发全局事件弹出解锁弹窗。
 */
export function installStudioFetchInterceptor(): void {
  if (typeof window === 'undefined' || interceptorInstalled) return;
  interceptorInstalled = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    const isSameOriginApi =
      urlStr.startsWith('/api/') ||
      (urlStr.startsWith(window.location.origin) &&
        new URL(urlStr).pathname.startsWith('/api/'));

    let nextInit = init;
    if (isSameOriginApi) {
      const passcode = getStoredPasscode();
      if (passcode) {
        const headers = new Headers(
          init?.headers || (input instanceof Request ? input.headers : undefined)
        );
        if (!headers.has('x-studio-passcode')) {
          headers.set('x-studio-passcode', passcode);
        }
        nextInit = { ...init, headers };
      }
    }

    const res = await originalFetch(input, nextInit);

    if (isSameOriginApi && res.status === 401) {
      try {
        const cloned = res.clone();
        const body = await cloned.json();
        if (body?.code === 'UNAUTHORIZED_PASSCODE') {
          window.dispatchEvent(new CustomEvent(PASSCODE_REQUIRED_EVENT));
        }
      } catch {
        window.dispatchEvent(new CustomEvent(PASSCODE_REQUIRED_EVENT));
      }
    }

    return res;
  };
}
