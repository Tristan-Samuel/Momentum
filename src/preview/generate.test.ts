import { describe, expect, it } from 'vitest';
import { defaultProgression, defaultRoutine } from '@/database/seed';
import {
  amountSeries,
  buildPreviewLog,
  endAmount,
  previewRir,
  startAmount,
  type PreviewInput,
} from '@/preview/generate';
import type { ExerciseConfiguration, ProgramExercise, Routine, WorkoutProgram } from '@/types';
import { dayKey } from '@/utils/streak';

const STAMP = '2026-01-01T00:00:00.000Z';

function program(id: string, name = id, order = 0): WorkoutProgram {
  return { id, name, order, createdAt: STAMP, updatedAt: STAMP, syncStatus: 'local' };
}

function exercise(
  programId: string,
  exerciseId: string,
  patch: Partial<ExerciseConfiguration> & { targets?: number[] } = {},
): ProgramExercise {
  const sets = patch.sets ?? 2;
  const minReps = patch.minReps ?? 6;
  const maxReps = patch.maxReps ?? 12;
  const targets = patch.targets ?? Array.from({ length: sets }, () => 8);
  const { targets: _targets, ...rest } = patch;
  const config: ExerciseConfiguration = {
    id: `config-${programId}-${exerciseId}`,
    programId,
    exerciseId,
    order: 0,
    sets,
    minReps,
    maxReps,
    tempo: { eccentric: 3, bottomPause: 0, concentric: 1, topPause: 0 },
    restAfterSetSeconds: 60,
    transitionAfterExerciseSeconds: 30,
    targetRirMin: 1,
    targetRirMax: 2,
    progressionType: 'rep-range',
    measure: 'reps',
    progressionStep: 1,
    laterality: 'bilateral',
    unilateralOrder: 'right-then-left',
    resistanceLabel: 'Bodyweight',
    createdAt: STAMP,
    updatedAt: STAMP,
    syncStatus: 'local',
    ...rest,
  };
  return {
    ...config,
    exercise: {
      id: exerciseId,
      name: exerciseId,
      createdAt: STAMP,
      updatedAt: STAMP,
      syncStatus: 'local',
    },
    progression: { ...defaultProgression(config), currentTargets: targets },
  };
}

function routine(patch: Partial<Routine>): Routine {
  return { ...defaultRoutine(), ...patch, id: patch.id ?? 'routine' };
}

function log(input: Partial<PreviewInput> & Pick<PreviewInput, 'routines'>): ReturnType<typeof buildPreviewLog> {
  const programs = input.programs ?? [program('program')];
  const prepared =
    input.prepared ??
    programs.map((row) => ({
      program: row,
      exercises: [exercise(row.id, 'pull', { targets: [8, 8] })],
    }));
  return buildPreviewLog({
    routines: input.routines,
    programs,
    prepared,
    weeklyGoal: input.weeklyGoal ?? 4,
  });
}

function keysOn(days: number[]): string[] {
  const keys: string[] = [];
  for (let cursor = new Date(2026, 9, 15); cursor <= new Date(2026, 11, 14); cursor = addDay(cursor)) {
    if (days.includes(cursor.getDay())) keys.push(dayKey(cursor));
  }
  return keys;
}

function addDay(date: Date): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + 1);
  return next;
}

function weekdayRoutine(id: string, programId: string): Routine {
  return routine({
    id,
    mode: 'weekdays',
    weekdays: [null, programId, programId, null, programId, null, programId],
  });
}

describe('sample history amounts', () => {
  it('ends one above the current target and starts at most two below', () => {
    expect(endAmount(8, 6, 12)).toBe(9);
    expect(endAmount(12, 6, 12)).toBe(12);
    expect(endAmount(20, 6, 12)).toBe(12);
    expect(endAmount(3, 6, 12)).toBe(7);
    expect(startAmount(9, 6, 'reps')).toBe(7);
    expect(startAmount(9, 8, 'reps')).toBe(8);
    expect(startAmount(46, 15, 'seconds')).toBe(36);
  });

  it('climbs without dropping or leaving the range', () => {
    const values = amountSeries(7, 9, 35);
    expect(values[0]).toBe(7);
    expect(values.at(-1)).toBe(9);
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]).toBeGreaterThanOrEqual(values[index - 1]);
    }
  });

  it('cycles RIR inside the target band and never uses 0', () => {
    expect([0, 1, 2, 3, 4, 5].map((index) => previewRir(index, 1, 2))).toEqual([2, 1, 2, 2, 1, 2]);
    expect(previewRir(1, 0, 0)).toBe(1);
    expect(previewRir(0, 0, 2)).toBe(2);
  });
});

describe('sample history schedule', () => {
  it('uses the stored weekdays from 15 Oct through 14 Dec', () => {
    expect(new Date(2026, 9, 15).getDay()).toBe(4);
    expect(new Date(2026, 11, 14).getDay()).toBe(1);
    const expected = keysOn([1, 2, 4, 6]);
    const built = log({ routines: [weekdayRoutine('training', 'program')] });
    const keys = built.dates.map((iso) => dayKey(new Date(iso)));
    expect(keys).toEqual(expected);
    expect(keys[0]).toBe('2026-10-15');
    expect(keys.at(-1)).toBe('2026-12-14');
    expect(built.sessions.every((session) => session.id.startsWith('preview:'))).toBe(true);
    expect(built.sessions[0].startedAt).toBe(built.dates.at(-1));
  });

  it('places a 4-day rotation on Monday, Tuesday, Thursday, and Saturday', () => {
    const built = log({
      routines: [routine({ mode: 'rotation', weeklyCount: 1 })],
      weeklyGoal: 4,
    });
    expect(built.dates.map((iso) => dayKey(new Date(iso)))).toEqual(keysOn([1, 2, 4, 6]));
  });

  it('walks a shift from its anchor even when missed days would stick', () => {
    const built = log({
      routines: [
        routine({
          mode: 'shift',
          shift: ['program', null],
          anchorDate: '2026-10-15',
          skipMissed: true,
        }),
      ],
    });
    const keys = built.dates.map((iso) => dayKey(new Date(iso)));
    expect(keys[0]).toBe('2026-10-15');
    expect(keys).not.toContain('2026-10-16');
    expect(keys).toContain('2026-10-17');
    expect(keys.at(-1)).toBe('2026-12-14');
  });

  it('keeps a second routine and skips a disabled one', () => {
    const built = log({
      routines: [
        weekdayRoutine('morning', 'program'),
        { ...weekdayRoutine('evening', 'program'), reminderHour: 18, order: 1 },
        { ...weekdayRoutine('off', 'program'), enabled: false },
      ],
    });
    const expected = keysOn([1, 2, 4, 6]);
    expect(built.sessions).toHaveLength(expected.length * 2);
    expect(new Set(built.dates.map((iso) => dayKey(new Date(iso))))).toEqual(new Set(expected));
  });
});

describe('sample history sessions', () => {
  it('keeps reps near the current targets and cycles RIR', () => {
    const built = log({
      routines: [weekdayRoutine('training', 'program')],
      prepared: [
        {
          program: program('program'),
          exercises: [exercise('program', 'pull', { targets: [8, 8], minReps: 6, maxReps: 12 })],
        },
      ],
    });
    const rows = built.byExercise.get('pull') ?? [];
    expect(rows[0].sets.map((set) => set.completedReps)).toEqual([7, 7]);
    expect(rows.at(-1)?.sets.map((set) => set.completedReps)).toEqual([9, 9]);
    const pattern = [2, 1, 2, 2, 1];
    rows.forEach((row, index) => {
      expect(row.exercise.rir).toBe(pattern[index % 5]);
      expect(row.exercise.difficultyRating).toBe(row.exercise.rir === 1 ? 'hard' : 'good');
      expect(row.exercise.formQuality).toBe('good');
      for (let setIndex = 1; setIndex < row.sets.length; setIndex += 1) {
        expect(row.sets[setIndex].completedReps).toBeGreaterThanOrEqual(6);
        expect(row.sets[setIndex].completedReps).toBeLessThanOrEqual(12);
      }
      if (index > 0) {
        expect(row.sets[0].completedReps).toBeGreaterThanOrEqual(rows[index - 1].sets[0].completedReps);
      }
    });
  });

  it('does not add a rep once the target is already the max', () => {
    const built = log({
      routines: [weekdayRoutine('training', 'program')],
      prepared: [
        {
          program: program('program'),
          exercises: [exercise('program', 'pull', { targets: [12], sets: 1, minReps: 6, maxReps: 12 })],
        },
      ],
    });
    const rows = built.byExercise.get('pull') ?? [];
    expect(rows[0].sets[0].completedReps).toBe(10);
    expect(rows.at(-1)?.sets[0].completedReps).toBe(12);
  });

  it('caps a hold climb at 10 seconds', () => {
    const built = log({
      routines: [weekdayRoutine('training', 'program')],
      prepared: [
        {
          program: program('program'),
          exercises: [
            exercise('program', 'plank', {
              measure: 'seconds',
              targets: [40],
              sets: 1,
              minReps: 15,
              maxReps: 60,
            }),
          ],
        },
      ],
    });
    const rows = built.byExercise.get('plank') ?? [];
    const first = rows[0].sets[0].completedReps;
    const last = rows.at(-1)?.sets[0].completedReps ?? 0;
    expect(first).toBe(31);
    expect(last).toBe(41);
    expect(last - first).toBeLessThanOrEqual(10);
    expect(rows.every((row) => (row.exercise.configSnapshot.measure ?? 'reps') === 'seconds')).toBe(true);
  });

  it('stores both sides for a one-sided exercise', () => {
    const built = log({
      routines: [weekdayRoutine('training', 'program')],
      prepared: [
        {
          program: program('program'),
          exercises: [
            exercise('program', 'pistol', {
              laterality: 'unilateral',
              targets: [6, 6],
              minReps: 5,
              maxReps: 8,
            }),
          ],
        },
      ],
    });
    const set = built.byExercise.get('pistol')?.[0].sets[0];
    expect(set?.leftReps).toBe(set?.completedReps);
    expect(set?.rightReps).toBe(set?.completedReps);
    expect(set?.completedReps).toBeGreaterThanOrEqual(5);
    expect(set?.completedReps).toBeLessThanOrEqual(8);
  });
});
