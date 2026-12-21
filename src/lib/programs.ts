import { z } from 'zod';
import programsJson from '../../data/programs.json';
import type { WeekPattern } from './calendar';

const slot = z.string().min(1);

const weekPatternSchema = z
  .array(
    z.object({
      week: z.enum(['odd', 'even', 'every']),
      label: z.string().min(1),
      schedule: z.object({
        mon: slot,
        tue: slot,
        wed: slot,
        thu: slot,
        fri: slot,
        sat: slot,
        sun: slot,
      }),
    }),
  )
  .min(1);

const programSchema = z.object({
  id: z.string(),
  name: z.string(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  week_pattern: weekPatternSchema.optional(),
  days: z.array(z.object({ id: z.string(), name: z.string() }).loose()),
});

const fileSchema = z.object({ version: z.number(), programs: z.array(programSchema.loose()) });

export type ProgramMeta = z.infer<typeof programSchema>;

export function parsePrograms(data: unknown): ProgramMeta[] {
  return fileSchema.parse(data).programs;
}

/** The week pattern of a program, with every slot checked against the program's day ids. */
export function weekPatternOf(programs: readonly ProgramMeta[], programId: string): WeekPattern {
  const program = programs.find((p) => p.id === programId);
  if (!program?.week_pattern) throw new Error(`Program ${programId} has no week_pattern`);
  const ids = new Set(program.days.map((d) => d.id));
  for (const entry of program.week_pattern) {
    for (const value of Object.values(entry.schedule)) {
      for (const id of value.split('|')) {
        if (id !== 'rest' && !ids.has(id)) {
          throw new Error(`week_pattern of ${programId} refers to unknown day ${id}`);
        }
      }
    }
  }
  return program.week_pattern;
}

export const seedPrograms = (): ProgramMeta[] => parsePrograms(programsJson);
