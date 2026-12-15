import { programsForRoutine, type ScheduleProgram } from '@/schedule/resolve';
import type {
  DifficultyRating,
  ExerciseConfigSnapshot,
  ExerciseSession,
  Measure,
  PreparedWorkout,
  ProgramExercise,
  Routine,
  SetSession,
  WorkoutProgram,
  WorkoutSession,
} from '@/types';
import { weakerLegReps } from '@/progression/algorithm';
import { estimateWorkoutSeconds } from '@/utils/duration';
import { resolveLoad } from '@/utils/load';
import type { ExerciseHistoryRow } from '@/utils/stats';
import { dayKey } from '@/utils/streak';

/** First local day of the sample log. */
export const PREVIEW_FIRST = new Date(2026, 9, 15);
/** Last local day of the sample log. Monday 14 Dec 2026. */
export const PREVIEW_LAST = new Date(2026, 11, 14);

const DAY_MS = 86_400_000;
/** High, low, high, high, low. For a 1–2 target that is 2, 1, 2, 2, 1. */
const RIR_LOW_SLOTS = new Set([1, 4]);

const SPREAD: Record<number, number[]> = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 6],
  5: [1, 2, 4, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};

export type PreviewDetail = {
  session: WorkoutSession;
  exercises: Array<{ exercise: ExerciseSession; sets: SetSession[] }>;
};

export type PreviewLog = {
  sessions: WorkoutSession[];
  byId: Map<string, PreviewDetail>;
  byExercise: Map<string, ExerciseHistoryRow[]>;
  volumes: Array<{ startedAt: string; amount: number }>;
  dates: string[];
};

export type PreviewInput = {
  routines: Routine[];
  programs: WorkoutProgram[];
  prepared: PreparedWorkout[];
  weeklyGoal: number;
};

export function isPreviewSessionId(id: string): boolean {
  return id.startsWith('preview:');
}

export function endAmount(current: number, minReps: number, maxReps: number): number {
  const low = Math.min(minReps, maxReps);
  const high = Math.max(minReps, maxReps);
  const target = Math.min(high, Math.max(low, Math.round(current)));
  return target < high ? target + 1 : target;
}

export function startAmount(end: number, minReps: number, measure: Measure): number {
  const drop = measure === 'seconds' ? 10 : 2;
  return Math.max(Math.min(minReps, end), end - drop);
}

export function amountSeries(start: number, end: number, count: number): number[] {
  if (count <= 0) return [];
  const low = Math.min(start, end);
  const high = Math.max(start, end);
  const values: number[] = [];
  let previous = low;
  for (let index = 0; index < count; index += 1) {
    const raw = count === 1 ? high : low + ((high - low) * index) / (count - 1);
    const rounded = Math.min(high, Math.max(low, Math.round(raw)));
    const value = Math.max(previous, rounded);
    previous = value;
    values.push(value);
  }
  values[values.length - 1] = high;
  return values;
}

export function previewRir(index: number, min: number, max: number): number {
  const low = Math.max(1, Math.round(Number.isFinite(min) ? min : 1));
  const high = Math.max(low, Math.round(Number.isFinite(max) ? max : low));
  return RIR_LOW_SLOTS.has(index % 5) ? low : high;
}

export function previewRating(rir: number, min: number): DifficultyRating {
  const low = Math.max(1, Math.round(Number.isFinite(min) ? min : 1));
  return rir <= low ? 'hard' : 'good';
}

export function spreadWeekdays(count: number): number[] {
  const n = Math.max(1, Math.min(7, Math.round(count) || 1));
  return SPREAD[n];
}

export function buildPreviewLog(input: PreviewInput): PreviewLog {
  const planned = planSessions(input);
  const preparedById = new Map(input.prepared.map((row) => [row.program.id, row]));
  const appearances = new Map<string, ProgramExercise[]>();
  for (const slot of planned) {
    for (const item of preparedById.get(slot.program.id)?.exercises ?? []) {
      const list = appearances.get(item.exerciseId) ?? [];
      list.push(item);
      appearances.set(item.exerciseId, list);
    }
  }

  const series = new Map<string, number[]>();
  for (const [exerciseId, items] of appearances) {
    const sets = Math.max(...items.map((item) => item.sets));
    for (let setIndex = 0; setIndex < sets; setIndex += 1) {
      const item = items.find((row) => setIndex < row.sets) ?? items[0];
      const measure = item.measure ?? 'reps';
      const current =
        item.progression.currentTargets[setIndex] ??
        item.progression.currentTargets[0] ??
        item.minReps;
      const end = endAmount(current, item.minReps, item.maxReps);
      const start = startAmount(end, item.minReps, measure);
      series.set(`${exerciseId}:${setIndex}`, amountSeries(start, end, items.length));
    }
  }

  const seen = new Map<string, number>();
  const details: PreviewDetail[] = [];
  for (const slot of planned) {
    const prepared = preparedById.get(slot.program.id);
    const exercises = (prepared?.exercises ?? []).map((item) => {
      const index = seen.get(item.exerciseId) ?? 0;
      seen.set(item.exerciseId, index + 1);
      return buildExercise(slot, item, index, series);
    });
    details.push(buildSession(slot, exercises));
  }

  const newest = [...details].sort(byNewest);
  const byId = new Map(details.map((detail) => [detail.session.id, detail]));
  const byExercise = new Map<string, ExerciseHistoryRow[]>();
  for (const detail of details) {
    for (const row of detail.exercises) {
      const list = byExercise.get(row.exercise.exerciseId) ?? [];
      list.push({ session: detail.session, exercise: row.exercise, sets: row.sets });
      byExercise.set(row.exercise.exerciseId, list);
    }
  }
  const volumes = details.map((detail) => ({
    startedAt: detail.session.startedAt,
    amount: repAmount(detail),
  }));

  return {
    sessions: newest.map((detail) => detail.session),
    byId,
    byExercise,
    volumes,
    dates: details.map((detail) => detail.session.startedAt),
  };
}

type PlannedSession = {
  when: Date;
  routine: Routine;
  program: WorkoutProgram;
};

function planSessions(input: PreviewInput): PlannedSession[] {
  const programs: ScheduleProgram[] = input.programs.map((program) => ({
    id: program.id,
    name: program.name,
    order: program.order ?? 0,
  }));
  const byId = new Map(input.programs.map((program) => [program.id, program]));
  const enabled = input.routines.filter((routine) => routine.enabled).sort(byReminder);
  const cursors = new Map<string, number>();
  const planned: PlannedSession[] = [];

  for (const day of previewDays()) {
    for (const routine of enabled) {
      const programId = programIdFor(routine, day, programs, cursors, input.weeklyGoal);
      const program = programId ? byId.get(programId) : undefined;
      if (!program) continue;
      planned.push({
        when: atReminder(day, routine),
        routine,
        program,
      });
    }
  }
  return planned;
}

function programIdFor(
  routine: Routine,
  day: Date,
  programs: ScheduleProgram[],
  cursors: Map<string, number>,
  weeklyGoal: number,
): string | null {
  const listed = programsForRoutine(routine, programs);
  const pool = listed.length > 0 ? listed : programs;

  if (routine.mode === 'weekdays') {
    const assigned = routine.weekdays[day.getDay()] ?? null;
    return assigned && programs.some((program) => program.id === assigned) ? assigned : null;
  }

  if (routine.mode === 'shift') return shiftProgram(routine, pool, day);

  const count = routine.mode === 'weekly_count' ? routine.weeklyCount : weeklyGoal;
  if (!spreadWeekdays(count).includes(day.getDay()) || pool.length === 0) return null;
  const index = cursors.get(routine.id) ?? 0;
  cursors.set(routine.id, index + 1);
  return pool[index % pool.length].id;
}

function shiftProgram(routine: Routine, pool: ScheduleProgram[], day: Date): string | null {
  const known = new Set(pool.map((program) => program.id));
  const source = routine.shift.length > 0 ? routine.shift : pool.map((program) => program.id);
  const pattern = source.map((id) => (id && known.has(id) ? id : null));
  if (!pattern.some((id) => id !== null)) return null;
  const anchor = parseDay(routine.anchorDate) ?? PREVIEW_FIRST;
  const days = diffDays(anchor, day);
  return pattern[mod(days, pattern.length)];
}

function buildExercise(
  slot: PlannedSession,
  item: ProgramExercise,
  index: number,
  series: Map<string, number[]>,
): { exercise: ExerciseSession; sets: SetSession[] } {
  const sessionId = previewSessionId(slot);
  const exerciseSessionId = `preview:${sessionId}:ex:${item.exerciseId}`;
  const targets = Array.from({ length: item.sets }, (_, setIndex) => {
    const values = series.get(`${item.exerciseId}:${setIndex}`);
    return values?.[index] ?? endAmount(item.minReps, item.minReps, item.maxReps);
  });
  const rir = previewRir(index, item.targetRirMin, item.targetRirMax);
  const stamp = slot.when.toISOString();
  const exercise: ExerciseSession = {
    id: exerciseSessionId,
    workoutSessionId: sessionId,
    exerciseId: item.exerciseId,
    order: item.order,
    nameSnapshot: item.exercise.name,
    configSnapshot: snapshotOf(item),
    targetRepsPerSet: targets,
    difficultyRating: previewRating(rir, item.targetRirMin),
    rir,
    formQuality: 'good',
    completedAt: stamp,
    createdAt: stamp,
    updatedAt: stamp,
    syncStatus: 'local',
  };
  const sets = targets.map((amount, setIndex) => buildSet(slot, item, exerciseSessionId, setIndex, amount));
  return { exercise, sets };
}

function buildSet(
  slot: PlannedSession,
  item: ProgramExercise,
  exerciseSessionId: string,
  setIndex: number,
  amount: number,
): SetSession {
  const unilateral = item.laterality === 'unilateral';
  const stamp = slot.when.toISOString();
  const rest = setIndex < item.sets - 1 ? item.restAfterSetSeconds : null;
  return {
    id: `preview:${exerciseSessionId}:set:${setIndex}`,
    workoutSessionId: previewSessionId(slot),
    exerciseSessionId,
    setIndex,
    prescribedTarget: amount,
    actualTarget: amount,
    completedReps: unilateral ? weakerLegReps(amount, amount) : amount,
    leftReps: unilateral ? amount : null,
    rightReps: unilateral ? amount : null,
    skipped: false,
    targetReduced: false,
    tempoSnapshot: item.tempo,
    restSecondsPlanned: rest,
    restSecondsActual: rest,
    startedAt: stamp,
    completedAt: stamp,
    createdAt: stamp,
    updatedAt: stamp,
    syncStatus: 'local',
  };
}

function buildSession(
  slot: PlannedSession,
  exercises: Array<{ exercise: ExerciseSession; sets: SetSession[] }>,
): PreviewDetail {
  const timed = (exercises.length ? lookupTimed(slot, exercises) : []);
  const durationMs = Math.round(estimateWorkoutSeconds(timed) * 1000);
  const started = slot.when;
  const completed = new Date(started.getTime() + durationMs);
  const stamp = started.toISOString();
  const done = completed.toISOString();
  const sets = exercises.flatMap((row) => row.sets);
  const session: WorkoutSession = {
    id: previewSessionId(slot),
    programId: slot.program.id,
    programNameSnapshot: slot.program.name,
    status: 'completed',
    startedAt: stamp,
    completedAt: done,
    durationMs,
    engineSnapshot: null,
    engineSnapshotAt: null,
    totalSets: sets.length,
    totalReps: sets.reduce((sum, set) => sum + set.completedReps, 0),
    createdAt: stamp,
    updatedAt: done,
    syncStatus: 'local',
  };
  const stamped = exercises.map((row) => ({
    exercise: { ...row.exercise, completedAt: done },
    sets: row.sets.map((set) => ({ ...set, completedAt: done })),
  }));
  return { session, exercises: stamped };
}

function lookupTimed(
  slot: PlannedSession,
  exercises: Array<{ exercise: ExerciseSession; sets: SetSession[] }>,
): ProgramExercise[] {
  return exercises.map((row) => {
    const targets = row.sets.map((set) => set.actualTarget);
    return {
      id: row.exercise.id,
      programId: slot.program.id,
      exerciseId: row.exercise.exerciseId,
      order: row.exercise.order,
      sets: row.sets.length,
      minReps: row.exercise.configSnapshot.minReps,
      maxReps: row.exercise.configSnapshot.maxReps,
      tempo: row.exercise.configSnapshot.tempo,
      startPosition: row.exercise.configSnapshot.startPosition,
      restAfterSetSeconds: row.exercise.configSnapshot.restAfterSetSeconds,
      transitionAfterExerciseSeconds: row.exercise.configSnapshot.transitionAfterExerciseSeconds,
      targetRirMin: row.exercise.configSnapshot.targetRirMin,
      targetRirMax: row.exercise.configSnapshot.targetRirMax,
      progressionType: row.exercise.configSnapshot.progressionType,
      measure: row.exercise.configSnapshot.measure ?? 'reps',
      progressionStep: row.exercise.configSnapshot.progressionStep ?? 1,
      laterality: row.exercise.configSnapshot.laterality,
      unilateralOrder: row.exercise.configSnapshot.unilateralOrder,
      resistanceLabel: row.exercise.configSnapshot.resistanceLabel,
      createdAt: row.exercise.createdAt,
      updatedAt: row.exercise.updatedAt,
      syncStatus: 'local',
      exercise: {
        id: row.exercise.exerciseId,
        name: row.exercise.nameSnapshot,
        createdAt: row.exercise.createdAt,
        updatedAt: row.exercise.updatedAt,
        syncStatus: 'local',
      },
      progression: {
        id: `preview-progression-${row.exercise.exerciseId}`,
        exerciseId: row.exercise.exerciseId,
        resistanceLabel: row.exercise.configSnapshot.resistanceLabel,
        currentTargets: targets,
        lastCompletedReps: [],
        lastRir: row.exercise.rir,
        lastDifficultyRating: row.exercise.difficultyRating,
        lastFormQuality: row.exercise.formQuality,
        recommendedNextTargets: targets,
        recommendedResistanceChange: null,
        personalBestReps: 0,
        personalBestDate: null,
        lastWorkoutDate: null,
        lifetimeReps: 0,
        lifetimeSets: 0,
        createdAt: row.exercise.createdAt,
        updatedAt: row.exercise.updatedAt,
        syncStatus: 'local',
      },
    };
  });
}

function snapshotOf(item: ProgramExercise): ExerciseConfigSnapshot {
  const load = resolveLoad({
    ...item,
    ...item.progression,
    resistanceLabel: item.progression.resistanceLabel,
  });
  return {
    name: item.exercise.name,
    sets: item.sets,
    minReps: item.minReps,
    maxReps: item.maxReps,
    tempo: item.tempo,
    startPosition: item.startPosition,
    restAfterSetSeconds: item.restAfterSetSeconds,
    transitionAfterExerciseSeconds: item.transitionAfterExerciseSeconds,
    targetRirMin: item.targetRirMin,
    targetRirMax: item.targetRirMax,
    progressionType: item.progressionType,
    measure: item.measure,
    progressionStep: item.progressionStep,
    laterality: item.laterality,
    unilateralOrder: item.unilateralOrder,
    resistanceLabel: item.progression.resistanceLabel,
    ...load,
  };
}

function repAmount(detail: PreviewDetail): number {
  let total = 0;
  for (const row of detail.exercises) {
    if ((row.exercise.configSnapshot.measure ?? 'reps') !== 'reps') continue;
    for (const set of row.sets) {
      if (set.skipped) continue;
      total +=
        set.leftReps != null || set.rightReps != null
          ? weakerLegReps(set.leftReps, set.rightReps)
          : set.completedReps;
    }
  }
  return total;
}

function previewSessionId(slot: PlannedSession): string {
  return `preview:${dayKey(slot.when)}:${slot.routine.id}`;
}

function previewDays(): Date[] {
  const days: Date[] = [];
  for (let cursor = startOfDay(PREVIEW_FIRST); cursor.getTime() <= PREVIEW_LAST.getTime(); cursor = addDays(cursor, 1)) {
    days.push(cursor);
  }
  return days;
}

function atReminder(day: Date, routine: Routine): Date {
  const hour = clamp(Math.round(routine.reminderHour) || 0, 0, 23);
  const minute = clamp(Math.round(routine.reminderMinute) || 0, 0, 59);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
}

function byReminder(a: Routine, b: Routine): number {
  const time = a.reminderHour * 60 + a.reminderMinute - (b.reminderHour * 60 + b.reminderMinute);
  return time || a.order - b.order;
}

function byNewest(a: PreviewDetail, b: PreviewDetail): number {
  return b.session.startedAt.localeCompare(a.session.startedAt) || b.session.id.localeCompare(a.session.id);
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function diffDays(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

function parseDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function mod(value: number, length: number): number {
  return ((value % length) + length) % length;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
