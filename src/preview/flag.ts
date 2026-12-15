import { useEffect, useState } from 'react';

const KEY = 'momentum.previewHistory';
const EVENT = 'momentum-preview-history';

export function previewHistoryEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setPreviewHistoryEnabled(on: boolean): void {
  if (on) localStorage.setItem(KEY, '1');
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

export function usePreviewHistory(): boolean {
  const [on, setOn] = useState(previewHistoryEnabled);

  useEffect(() => {
    const sync = () => setOn(previewHistoryEnabled());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return on;
}
