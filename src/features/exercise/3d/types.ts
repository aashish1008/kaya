import type { CameraSpec } from './scene';

/** A point or direction in metres: x = his left, y = up (floor 0), z = the way he faces at rest. */
export type V3 = readonly [number, number, number];

export type Side = 'l' | 'r';

/**
 * One body position. The engine turns the pelvis (the spine keeps its natural curve) so the
 * lower back points along `spine` with the
 * chest facing `facing`, puts the hips at `hip`, then solves arms and legs so the wrists and
 * ankles land exactly on `hands` and `feet` (two-joint IK, elbows/knees bending toward the poles).
 */
export type Pose = {
  hip: V3;
  spine: V3;
  facing: V3;
  /** Neck → head direction (default: the natural neck curve on top of the spine). */
  head?: V3;
  hands: Record<Side, V3>;
  feet: Record<Side, V3>;
  /** Direction the left elbow bends toward; the right one mirrors x. Default: out and back. */
  elbows?: V3;
  /** Direction the left knee bends toward; the right one mirrors x. Default: `facing`. */
  knees?: V3;
  /** Direction the toes point (default: `facing` flattened onto the floor). */
  toes?: V3;
  /** Direction the left palm faces; the right one mirrors x. Default: toward the body's midline. */
  palms?: V3;
};

export type Grip = 'open' | 'closed';

/** One piece of equipment (src/features/exercise/3d/equipment). Moving parts follow the body. */
export type EquipmentSpec =
  | { kind: 'mat' }
  /** Bench: back-pad angle in degrees (0 flat, 30–45 incline, 80 upright); seat front edge at `z`. */
  | { kind: 'bench'; angle: number; z?: number }
  /** Rack uprights with safety pins at `pins` metres and J-hooks at `hooks`. */
  | { kind: 'rack'; z: number; pins: number; hooks: number }
  | { kind: 'barbell'; ez?: boolean }
  /** Dumbbells in both hands, one hand, or one held at the chest in both hands (goblet). */
  /** `axis`: handle across the body (default) or front to back (neutral grip, palms in). */
  | { kind: 'dumbbells'; hold: 'both' | 'l' | 'r' | 'goblet'; axis?: 'across' | 'forward' }
  | { kind: 'smith' }
  /** Cable tower with a pulley at `pulley`; the attachment follows the hands. */
  | {
      kind: 'cable';
      pulley: V3;
      attach: 'rope' | 'bar' | 'handle' | 'vbar';
      hand: 'both' | 'l' | 'r';
    }
  | { kind: 'pec_deck'; reverse?: boolean }
  /** Seated press machine: back angle 0 (chest press), 30 (incline), 80 (shoulder press). */
  | { kind: 'press_machine'; angle: number }
  | { kind: 'lat_pulldown' }
  | { kind: 'seated_row' }
  | { kind: 'chest_row' }
  | { kind: 'leg_press' }
  | { kind: 'leg_extension' }
  | { kind: 'leg_curl' }
  | { kind: 'calf_raise' }
  | { kind: 'pullup_bar'; assisted?: boolean }
  | { kind: 'dip_bars'; assisted?: boolean }
  | { kind: 'captains_chair' }
  | { kind: 'ab_wheel' };

/** One exercise's animation: start and finish positions, held or repeated, and how to frame it. */
export type Motion3D = {
  equipment: EquipmentSpec[];
  camera: CameraSpec;
  start: Pose;
  finish: Pose;
  /** Holds (planks): no rep, the finish position is shown still. */
  hold?: boolean;
  /** Hands close around a bar or handle (default: closed unless the list is empty or a mat). */
  grip?: Grip;
  /**
   * How the hands travel between start and finish. Default: a straight line (presses, rows).
   * 'shoulder': an arc around the shoulder, so the arm keeps its bend (flies, raises).
   * 'elbow': an arc around a still elbow, one upper arm down the straighter arm (curls,
   * pushdowns, skull crushers).
   */
  handArc?: 'shoulder' | 'elbow';
  /** Feet swing in an arc around the hip joint (straight-leg raises). Default: straight line. */
  footArc?: 'hip';
  /** A position passed through on the way, at progress `t` (e.g. the lifted foot of a step). */
  via?: { t: number; pose: Pose };
};

/** Where the body ended up this frame (equipment follows it): wrists, ankles, knees, shoulders, hips. */
export type ContactName =
  | 'hand_l'
  | 'hand_r'
  /** Centre of the palm: where a bar or handle sits. */
  | 'grip_l'
  | 'grip_r'
  | 'foot_l'
  | 'foot_r'
  | 'knee_l'
  | 'knee_r'
  | 'shoulder_l'
  | 'shoulder_r'
  | 'hip';
export type Contacts = Record<ContactName, [number, number, number]>;
