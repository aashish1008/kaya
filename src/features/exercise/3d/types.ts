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

/** Pieces of equipment the scene can build (src/features/exercise/3d/equipment). */
export type EquipmentId =
  | 'none'
  | 'mat'
  | 'bench_flat'
  | 'bench_incline'
  | 'bench_decline'
  | 'bench_upright'
  | 'barbell'
  | 'barbell_rack'
  | 'barbell_floor'
  | 'ez_bar'
  | 'dumbbells'
  | 'dumbbell_one'
  | 'smith'
  | 'cable_low'
  | 'cable_high'
  | 'cable_mid'
  | 'cable_rope_high'
  | 'cable_rope_face'
  | 'cable_crossover'
  | 'lat_pulldown'
  | 'seated_row'
  | 'pec_deck'
  | 'rear_delt_deck'
  | 'chest_press'
  | 'incline_press_machine'
  | 'shoulder_press_machine'
  | 'leg_press'
  | 'leg_extension'
  | 'leg_curl'
  | 'calf_raise'
  | 'chest_supported_row'
  | 'pullup_bar'
  | 'dip_bars'
  | 'assisted_machine'
  | 'captains_chair'
  | 'ab_wheel'
  | 'box';

/** One exercise's animation: start and finish positions, held or repeated, and how to frame it. */
export type Motion3D = {
  equipment: EquipmentId;
  camera: CameraSpec;
  start: Pose;
  finish: Pose;
  /** Holds (planks): no rep, the finish position is shown still. */
  hold?: boolean;
  /** Hands close around a bar or handle (default closed when equipment is not 'none'/'mat'). */
  grip?: Grip;
};

/** Where the hands and feet ended up this frame (equipment follows them). */
export type Contacts = Record<'hand_l' | 'hand_r' | 'foot_l' | 'foot_r', [number, number, number]>;
