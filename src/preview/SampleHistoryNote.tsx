import { usePreviewHistory } from '@/preview/flag';

export function SampleHistoryNote() {
  const on = usePreviewHistory();
  if (!on) return null;
  return (
    <p className="mt-3 text-sm text-[var(--muted)]">
      Sample history is on for this device. Saved workouts are unchanged and stay hidden until you
      turn it off in Settings.
    </p>
  );
}
