import type { Motion3D } from '../types';
import { LOWER } from './lower';
import { UPPER } from './upper';

/**
 * Paths between start and finish (accuracy review, 29/12/2026). Flies and raises sweep around
 * the shoulder with the same elbow bend; curls and extensions turn around a still elbow;
 * straight-leg raises swing from the hip. Everything else moves in a straight line.
 */
const HAND_ARCS: Record<string, NonNullable<Motion3D['handArc']>> = {
  pec_deck: 'shoulder',
  reverse_pec_deck: 'shoulder',
  cable_fly: 'shoulder',
  db_fly: 'shoulder',
  db_lateral_raise: 'shoulder',
  cable_lateral_raise: 'shoulder',
  leanaway_lateral_raise: 'shoulder',
  incline_db_curl: 'elbow',
  bayesian_cable_curl: 'elbow',
  rope_pushdown: 'elbow',
  skull_crusher: 'elbow',
};
const FOOT_ARCS: Record<string, NonNullable<Motion3D['footArc']>> = {
  hanging_leg_raise: 'hip',
};

const all: Record<string, Motion3D> = { ...UPPER, ...LOWER };

/** One 3D motion per exercise id. */
export const MOTIONS3D: Record<string, Motion3D> = Object.fromEntries(
  Object.entries(all).map(([id, m]) => [
    id,
    {
      ...m,
      ...(HAND_ARCS[id] ? { handArc: HAND_ARCS[id] } : {}),
      ...(FOOT_ARCS[id] ? { footArc: FOOT_ARCS[id] } : {}),
    },
  ]),
);
