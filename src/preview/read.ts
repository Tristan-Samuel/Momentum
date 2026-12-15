import {
  getExerciseHistory,
  getSessionDetail,
  getSettings,
  lastCompletedSession,
  listPreparedPrograms,
  listRepVolumes,
  listRoutines,
  listSessions,
  listWorkoutDates,
} from '@/database/repository';
import { previewHistoryEnabled } from '@/preview/flag';
import { buildPreviewLog, isPreviewSessionId, type PreviewLog } from '@/preview/generate';
import type { WorkoutSession } from '@/types';
import type { ExerciseHistoryRow } from '@/utils/stats';

export async function loadPreviewLog(): Promise<PreviewLog> {
  const [routines, prepared, settings] = await Promise.all([
    listRoutines(),
    listPreparedPrograms(),
    getSettings(),
  ]);
  return buildPreviewLog({
    routines,
    programs: prepared.map((row) => row.program),
    prepared,
    weeklyGoal: settings.weeklyGoal,
  });
}

export async function listVisibleSessions(): Promise<WorkoutSession[]> {
  if (!previewOn()) return listSessions();
  return (await loadPreviewLog()).sessions;
}

export async function visibleSessionDetail(sessionId: string) {
  if (isPreviewSessionId(sessionId)) {
    if (!previewOn()) return null;
    return (await loadPreviewLog()).byId.get(sessionId) ?? null;
  }
  return getSessionDetail(sessionId);
}

export async function visibleExerciseHistory(exerciseId: string): Promise<ExerciseHistoryRow[]> {
  if (!previewOn()) return getExerciseHistory(exerciseId);
  return (await loadPreviewLog()).byExercise.get(exerciseId) ?? [];
}

export async function previewExerciseHistory(exerciseId: string): Promise<ExerciseHistoryRow[]> {
  if (!previewOn()) return [];
  return (await loadPreviewLog()).byExercise.get(exerciseId) ?? [];
}

export async function listVisibleRepVolumes(): Promise<Array<{ startedAt: string; amount: number }>> {
  if (!previewOn()) return listRepVolumes();
  return (await loadPreviewLog()).volumes;
}

export async function visibleWorkoutDates(): Promise<string[]> {
  if (!previewOn()) return listWorkoutDates();
  return (await loadPreviewLog()).dates;
}

export async function lastVisibleSession(): Promise<WorkoutSession | undefined> {
  if (!previewOn()) return lastCompletedSession();
  return (await loadPreviewLog()).sessions[0];
}

function previewOn(): boolean {
  return previewHistoryEnabled();
}
