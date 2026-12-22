import type { Motion3D } from '../types';
import { LOWER } from './lower';
import { UPPER } from './upper';

/** One 3D motion per exercise id. */
export const MOTIONS3D: Record<string, Motion3D> = { ...UPPER, ...LOWER };
