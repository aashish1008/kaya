import { LEN, blend, joints, reach, type Joints, type Pose } from './rig';

/** Equipment drawn with the figure. Points are in the 200 × 160 view box. */
export type Prop =
  | { kind: 'bench'; x1: number; x2: number; y: number }
  | { kind: 'incline'; seat: [number, number]; back: [number, number]; y: number }
  | { kind: 'seat'; x: number; y: number; back?: number }
  | { kind: 'bar' } // barbell plate at the hands
  | { kind: 'dumbbells' }
  | { kind: 'handle' } // machine handle at the hands
  | { kind: 'cable'; from: [number, number] }
  | { kind: 'cable2'; from: [number, number]; from2: [number, number] } // front view, both arms
  | { kind: 'rail'; y: number; x1: number; x2: number } // pull-up bar / dip bars / chair arms
  | { kind: 'platform' } // leg press plate at the feet
  | { kind: 'pad'; at: 'ankle' | 'shin' } // leg extension / curl roller
  | { kind: 'wheel' }
  | { kind: 'step'; x1: number; x2: number; y: number }; // calf block / bench for split squat

export type Motion = {
  /** Side view (default) or front view (arms mirrored, for flies and raises). */
  view?: 'side' | 'front';
  /** Start of the rep (stretched) and finish (after the effort). */
  start: Pose;
  finish: Pose;
  props: Prop[];
  /** Holds (plank): no movement, a slow "breathing" pulse instead. */
  hold?: boolean;
  /** Hanging from a bar: no floor line (feet don't touch it). */
  noFloor?: boolean;
  /** Joint that stays planted through the rep (hands on a bar, toes or knees on the floor). */
  anchor?: 'hand' | 'knee' | 'toe';
  /** Exact pose at progress t (0 = start, 1 = finish) when straight blending isn't true to life. */
  at?: (t: number) => Pose;
};

const FLOOR = 150;

// ---- Base poses -------------------------------------------------------------------
const stand = (over: Partial<Pose> = {}): Pose => ({
  hip: { x: 100, y: 85 },
  torso: -90,
  arm: { upper: 90, lower: 90 },
  leg: { thigh: 90, shin: 90, foot: 0 },
  ...over,
});
const seated = (over: Partial<Pose> = {}): Pose => ({
  hip: { x: 92, y: 115 },
  torso: -90,
  arm: { upper: 90, lower: 90 },
  leg: { thigh: 0, shin: 90, foot: 0 },
  ...over,
});
const lying = (over: Partial<Pose> = {}): Pose => ({
  hip: { x: 112, y: 106 },
  torso: 180,
  arm: { upper: -90, lower: -90 },
  leg: { thigh: 20, shin: 90, foot: 0 },
  ...over,
});
const floorBack = (over: Partial<Pose> = {}): Pose => ({
  hip: { x: 112, y: 142 },
  torso: 180,
  arm: { upper: 0, lower: 0 },
  leg: { thigh: -45, shin: 45, foot: 0 },
  ...over,
});

const FLAT_BENCH: Prop = { kind: 'bench', x1: 40, x2: 128, y: 110 };
const SEAT: Prop = { kind: 'seat', x: 92, y: 117, back: 80 };
const STOOL: Prop = { kind: 'seat', x: 92, y: 117 };

// ---- Patterns -----------------------------------------------------------------------
const benchPress = (prop: Prop): Motion => ({
  start: lying({ arm: { upper: 100, lower: -78 } }),
  finish: lying({ arm: { upper: -90, lower: -90 } }),
  props: [FLAT_BENCH, prop],
});

const inclinePress = (prop: Prop): Motion => {
  const base = { hip: { x: 112, y: 112 }, torso: -140, leg: { thigh: 10, shin: 90, foot: 0 } };
  return {
    start: { ...base, arm: { upper: 105, lower: -62 } },
    finish: { ...base, arm: { upper: -100, lower: -100 } },
    props: [{ kind: 'incline', seat: [100, 135], back: [62, 76], y: 114 }, prop],
  };
};

const seatedPressForward: Motion = {
  start: seated({ arm: { upper: 165, lower: 0 } }),
  finish: seated({ arm: { upper: 2, lower: 0 } }),
  props: [SEAT, { kind: 'handle' }],
};

const overheadPress = (base: (o?: Partial<Pose>) => Pose, props: Prop[]): Motion => ({
  start: base({ arm: { upper: 70, lower: -95 } }),
  finish: base({ arm: { upper: -92, lower: -92 } }),
  props,
});

const frontFly = (props: Prop[], seatedFigure: boolean): Motion => {
  const b = seatedFigure ? seated : stand;
  return {
    view: 'front',
    start: b({ arm: { upper: -5, lower: 8 } }),
    finish: b({ arm: { upper: 18, lower: 162 } }),
    props,
  };
};

const lateralRaise = (props: Prop[]): Motion => ({
  view: 'front',
  start: stand({ arm: { upper: 80, lower: 85 } }),
  finish: stand({ arm: { upper: 2, lower: 8 } }),
  props,
});

const reverseFly: Motion = {
  view: 'front',
  start: seated({ arm: { upper: 18, lower: 162 } }),
  finish: seated({ arm: { upper: -2, lower: 2 } }),
  props: [STOOL, { kind: 'handle' }],
};

const lyingFly: Motion = {
  start: lying({ arm: { upper: 160, lower: 175 } }),
  finish: lying({ arm: { upper: -95, lower: -85 } }),
  props: [FLAT_BENCH, { kind: 'dumbbells' }],
};

const pulldown: Motion = {
  start: seated({ arm: { upper: -95, lower: -95 }, torso: -100 }),
  finish: seated({ arm: { upper: 100, lower: -75 }, torso: -100 }),
  props: [STOOL, { kind: 'cable', from: [82, 4] }, { kind: 'rail', y: 112, x1: 108, x2: 130 }],
};

const seatedRow: Motion = {
  start: seated({
    torso: -80,
    arm: { upper: 2, lower: 0 },
    leg: { thigh: -5, shin: 40, foot: -80 },
  }),
  finish: seated({
    torso: -95,
    arm: { upper: 160, lower: 10 },
    leg: { thigh: -5, shin: 40, foot: -80 },
  }),
  props: [
    { kind: 'seat', x: 92, y: 117 },
    { kind: 'cable', from: [176, 118] },
  ],
};

const bentRow = (props: Prop[], over: Partial<Pose> = {}): Motion => {
  const base = {
    hip: { x: 92, y: 88 },
    torso: -25,
    leg: { thigh: 100, shin: 80, foot: 0 },
    ...over,
  };
  return {
    start: { ...base, arm: { upper: 90, lower: 90 } },
    finish: { ...base, arm: { upper: 205, lower: 95 } },
    props,
  };
};

const facePull: Motion = {
  start: stand({ arm: { upper: -10, lower: -10 } }),
  finish: stand({ arm: { upper: 200, lower: -40 } }),
  props: [{ kind: 'cable', from: [182, 40] }],
};

const curl = (props: Prop[], over: Partial<Pose> = {}): Motion => ({
  start: stand({ arm: { upper: 92, lower: 92 }, ...over }),
  finish: stand({ arm: { upper: 88, lower: -70 }, ...over }),
  props,
});

const inclineCurl: Motion = {
  start: {
    hip: { x: 112, y: 112 },
    torso: -130,
    leg: { thigh: 10, shin: 90, foot: 0 },
    arm: { upper: 100, lower: 100 },
  },
  finish: {
    hip: { x: 112, y: 112 },
    torso: -130,
    leg: { thigh: 10, shin: 90, foot: 0 },
    arm: { upper: 100, lower: -55 },
  },
  props: [{ kind: 'incline', seat: [100, 135], back: [70, 70], y: 114 }, { kind: 'dumbbells' }],
};

const bayesianCurl: Motion = {
  start: stand({
    arm: { upper: 120, lower: 120 },
    farLeg: { thigh: 110, shin: 90, foot: 0 },
    leg: { thigh: 78, shin: 92, foot: 0 },
  }),
  finish: stand({
    arm: { upper: 115, lower: -60 },
    farLeg: { thigh: 110, shin: 90, foot: 0 },
    leg: { thigh: 78, shin: 92, foot: 0 },
  }),
  props: [{ kind: 'cable', from: [24, 146] }],
};

const pushdown: Motion = {
  start: stand({ torso: -84, arm: { upper: 95, lower: -10 } }),
  finish: stand({ torso: -84, arm: { upper: 92, lower: 92 } }),
  props: [{ kind: 'cable', from: [130, 6] }],
};

const overheadExtension: Motion = {
  start: stand({
    torso: -80,
    arm: { upper: -75, lower: 125 },
    farLeg: { thigh: 105, shin: 90, foot: 0 },
    leg: { thigh: 75, shin: 95, foot: 0 },
  }),
  finish: stand({
    torso: -80,
    arm: { upper: -60, lower: -60 },
    farLeg: { thigh: 105, shin: 90, foot: 0 },
    leg: { thigh: 75, shin: 95, foot: 0 },
  }),
  props: [{ kind: 'cable', from: [40, 120] }],
};

const skullCrusher: Motion = {
  start: lying({ arm: { upper: -105, lower: 150 } }),
  finish: lying({ arm: { upper: -100, lower: -100 } }),
  props: [FLAT_BENCH, { kind: 'bar' }],
};

const squat = (props: Prop[], arms: Pose['arm']): Motion => ({
  start: stand({ arm: arms }),
  finish: { hip: { x: 82, y: 112 }, torso: -55, arm: arms, leg: { thigh: 10, shin: 115, foot: 0 } },
  props,
  anchor: 'toe',
});

const hinge = (props: Prop[], deep = false): Motion => ({
  start: stand(),
  finish: {
    hip: { x: 86, y: deep ? 98 : 88 },
    torso: deep ? -35 : -15,
    arm: { upper: 90, lower: 90 },
    leg: { thigh: deep ? 55 : 80, shin: deep ? 110 : 100, foot: 0 },
  },
  props,
  anchor: 'toe',
});

const lunge = (props: Prop[], rearOnBench = false): Motion => ({
  start: stand({
    leg: { thigh: 75, shin: 100, foot: 0 },
    farLeg: rearOnBench ? { thigh: 115, shin: 20, foot: 180 } : { thigh: 110, shin: 85, foot: 0 },
  }),
  finish: {
    hip: { x: 92, y: 110 },
    torso: -90,
    arm: { upper: 90, lower: 90 },
    leg: { thigh: 5, shin: 90, foot: 0 },
    farLeg: rearOnBench
      ? { thigh: 115, shin: -10, foot: 180 }
      : { thigh: 115, shin: 175, foot: 90 },
  },
  props,
  anchor: 'toe',
});

const legPress: Motion = {
  start: {
    hip: { x: 70, y: 118 },
    torso: -150,
    arm: { upper: 60, lower: 20 },
    leg: { thigh: -60, shin: 70, foot: -30 },
  },
  finish: {
    hip: { x: 70, y: 118 },
    torso: -150,
    arm: { upper: 60, lower: 20 },
    leg: { thigh: -30, shin: -30, foot: -110 },
  },
  props: [{ kind: 'incline', seat: [60, 100], back: [38, 92], y: 122 }, { kind: 'platform' }],
};

const legExtension: Motion = {
  start: seated({ leg: { thigh: 0, shin: 90, foot: 0 }, arm: { upper: 100, lower: 30 } }),
  finish: seated({ leg: { thigh: 0, shin: 2, foot: -90 }, arm: { upper: 100, lower: 30 } }),
  props: [SEAT, { kind: 'pad', at: 'ankle' }],
};

const legCurl: Motion = {
  start: seated({ leg: { thigh: 0, shin: 5, foot: -90 }, arm: { upper: 100, lower: 30 } }),
  finish: seated({ leg: { thigh: 0, shin: 110, foot: 30 }, arm: { upper: 100, lower: 30 } }),
  props: [SEAT, { kind: 'pad', at: 'ankle' }],
};

const calfRaise: Motion = {
  start: stand({ hip: { x: 100, y: 79 }, leg: { thigh: 90, shin: 90, foot: 20 } }),
  finish: stand({ hip: { x: 100, y: 71 }, leg: { thigh: 90, shin: 90, foot: 60 } }),
  props: [{ kind: 'step', x1: 92, x2: 120, y: 144 }],
  anchor: 'toe',
};

const plankPose = (over: Partial<Pose> = {}): Pose => ({
  hip: { x: 104, y: 124 },
  torso: 183,
  arm: { upper: 90, lower: 180 },
  leg: { thigh: 2, shin: 3, foot: 90 },
  ...over,
});

const plank: Motion = {
  start: plankPose(),
  finish: plankPose({ hip: { x: 104, y: 123 } }),
  props: [],
  hold: true,
};
const longLeverPlank: Motion = {
  start: plankPose({ arm: { upper: 120, lower: 175 } }),
  finish: plankPose({ arm: { upper: 120, lower: 175 }, hip: { x: 104, y: 123 } }),
  props: [],
  hold: true,
};

const pushup = (knees: boolean): Motion => {
  // Body is a straight line from feet (or knees) to shoulders. Shoulders rise from 18 above
  // the floor to straight arms; the hands stay planted under the shoulders.
  // The body pivots on the knees (thigh) or the toes (thigh + shin + foot in one line).
  const pivot = knees
    ? { x: 140, len: LEN.thigh }
    : { x: 170, len: LEN.thigh + LEN.shin + LEN.foot };
  const span = pivot.len + LEN.torso;
  const top = LEN.upper + LEN.lower - 0.01;
  const pose = (lift: number): Pose => {
    const r = Math.asin(lift / span);
    const a = (r * 180) / Math.PI;
    const hip = { x: pivot.x - pivot.len * Math.cos(r), y: FLOOR - pivot.len * Math.sin(r) };
    const shoulder = { x: hip.x - LEN.torso * Math.cos(r), y: hip.y - LEN.torso * Math.sin(r) };
    return {
      hip,
      torso: 180 + a,
      arm: reach(shoulder, { x: shoulder.x + 2, y: FLOOR }, -1),
      // Knee push-up: shins flat on the floor behind the knees.
      leg: knees ? { thigh: a, shin: 0, foot: 0 } : { thigh: a, shin: a, foot: a },
    };
  };
  const at = (t: number) => pose(18 + (top - 18) * t);
  return { start: at(0), finish: at(1), at, props: [] };
};

const BAR = { x: 100, y: 6 };
const hangLegs = { thigh: 100, shin: 150, foot: 180 };
const pullup = (props: Prop[]): Motion => {
  const at = (t: number): Pose => {
    const shoulder = { x: 100, y: 55 - 24 * t };
    return {
      hip: { x: 100, y: shoulder.y + LEN.torso },
      torso: -90,
      arm: reach(shoulder, BAR, 1),
      leg: hangLegs,
    };
  };
  return { start: at(0), finish: at(1), at, props, noFloor: true };
};

const DIP_BARS = { x: 100, y: 80 };
const dip = (props: Prop[]): Motion => {
  const at = (t: number): Pose => {
    const shoulder = { x: 118 - 18 * t, y: 50 - 18.5 * t };
    const torso = -76 - 8 * t;
    const r = (torso * Math.PI) / 180;
    return {
      hip: { x: shoulder.x - LEN.torso * Math.cos(r), y: shoulder.y - LEN.torso * Math.sin(r) },
      torso,
      arm: reach(shoulder, DIP_BARS, -1),
      leg: hangLegs,
    };
  };
  return { start: at(0), finish: at(1), at, props };
};

const crunch: Motion = {
  start: floorBack({ arm: { upper: -60, lower: -150 } }),
  finish: floorBack({ torso: -150, arm: { upper: -90, lower: -170 } }),
  props: [],
};

const reverseCrunch: Motion = {
  start: floorBack({ leg: { thigh: -45, shin: 30, foot: 0 } }),
  finish: floorBack({
    hip: { x: 112, y: 138 },
    torso: 175,
    leg: { thigh: -110, shin: -10, foot: 0 },
  }),
  props: [],
};

const cableCrunch: Motion = {
  start: {
    hip: { x: 104, y: 117 },
    torso: -85,
    arm: { upper: -115, lower: 160 },
    leg: { thigh: 90, shin: 180, foot: 180 },
  },
  finish: {
    hip: { x: 104, y: 117 },
    torso: -20,
    arm: { upper: -40, lower: 95 },
    leg: { thigh: 90, shin: 180, foot: 180 },
  },
  props: [{ kind: 'cable', from: [118, 6] }],
};

const kneeRaise = (props: Prop[], legsStraight = false, toes = false): Motion => {
  const hang = { hip: { x: 100, y: 93 }, torso: -90, arm: { upper: -90, lower: -90 } };
  return {
    start: { ...hang, leg: { thigh: 95, shin: 105, foot: 20 } },
    finish: {
      ...hang,
      hip: { x: 98, y: 91 },
      leg: toes
        ? { thigh: -60, shin: -70, foot: -90 }
        : legsStraight
          ? { thigh: 0, shin: 0, foot: -80 }
          : { thigh: -10, shin: 95, foot: 10 },
    },
    props,
    noFloor: true,
    anchor: 'hand',
  };
};

const chairRaise: Motion = {
  start: {
    hip: { x: 100, y: 88 },
    torso: -90,
    arm: { upper: 90, lower: 0 },
    leg: { thigh: 92, shin: 92, foot: 10 },
  },
  finish: {
    hip: { x: 98, y: 86 },
    torso: -95,
    arm: { upper: 90, lower: 0 },
    leg: { thigh: -10, shin: 95, foot: 10 },
  },
  props: [
    { kind: 'rail', y: 66, x1: 96, x2: 128 },
    { kind: 'seat', x: 86, y: 30, back: 0 },
  ],
  // Feet hang free on a captain's chair.
  noFloor: true,
};

const deadBug: Motion = {
  start: floorBack({ arm: { upper: -90, lower: -90 }, leg: { thigh: -90, shin: 0, foot: 0 } }),
  finish: floorBack({
    arm: { upper: -90, lower: -90 },
    farArm: { upper: 175, lower: 175 },
    leg: { thigh: -5, shin: -2, foot: -70 },
    farLeg: { thigh: -90, shin: 0, foot: 0 },
  }),
  props: [],
};

const sidePlank: Motion = {
  start: {
    hip: { x: 104, y: 120 },
    torso: 195,
    arm: { upper: 90, lower: 180 },
    farArm: { upper: -90, lower: -90 },
    leg: { thigh: 8, shin: 8, foot: 80 },
  },
  finish: {
    hip: { x: 104, y: 119 },
    torso: 195,
    arm: { upper: 90, lower: 180 },
    farArm: { upper: -90, lower: -90 },
    leg: { thigh: 8, shin: 8, foot: 80 },
  },
  props: [],
  hold: true,
};

const WHEEL_R = 7;
const abWheel = (knees: boolean): Motion => {
  if (knees) {
    // Knees fixed on the floor; hips move forward as the wheel rolls out; hands stay on it.
    const knee = { x: 56, y: FLOOR };
    const at = (t: number): Pose => {
      const th = ((-75 + 45 * t) * Math.PI) / 180; // thigh: knee → hip
      const hip = { x: knee.x + LEN.thigh * Math.cos(th), y: knee.y + LEN.thigh * Math.sin(th) };
      const torso = -45 + 38 * t;
      const r = (torso * Math.PI) / 180;
      const shoulder = { x: hip.x + LEN.torso * Math.cos(r), y: hip.y + LEN.torso * Math.sin(r) };
      const wheel = { x: shoulder.x + 6 + 30 * t, y: FLOOR - WHEEL_R };
      return {
        hip,
        torso,
        arm: reach(shoulder, wheel, -1),
        leg: { thigh: (th * 180) / Math.PI + 180, shin: 180, foot: 180 },
      };
    };
    return { start: at(0), finish: at(1), at, props: [{ kind: 'wheel' }] };
  }
  const leg = { thigh: 8, shin: 6, foot: 90 };
  return {
    start: { hip: { x: 120, y: 108 }, torso: 205, arm: { upper: 90, lower: 90 }, leg },
    finish: { hip: { x: 120, y: 124 }, torso: 183, arm: { upper: 165, lower: 172 }, leg },
    props: [{ kind: 'wheel' }],
  };
};

const pallof: Motion = {
  start: stand({ arm: { upper: 150, lower: -10 } }),
  finish: stand({ arm: { upper: 0, lower: 0 } }),
  props: [{ kind: 'cable', from: [182, 52] }],
};

// ---- Exercise → motion -------------------------------------------------------------
export const MOTIONS: Record<string, Motion> = {
  knee_pushup: pushup(true),
  pushup: pushup(false),
  machine_chest_press: seatedPressForward,
  db_bench_press: benchPress({ kind: 'dumbbells' }),
  bb_bench_press: benchPress({ kind: 'bar' }),
  paused_bench_press: benchPress({ kind: 'bar' }),
  incline_machine_press: { ...inclinePress({ kind: 'handle' }) },
  incline_db_press: inclinePress({ kind: 'dumbbells' }),
  incline_bb_press: inclinePress({ kind: 'bar' }),
  pec_deck: frontFly([STOOL, { kind: 'handle' }], true),
  cable_fly: frontFly([{ kind: 'cable2', from: [30, 40], from2: [170, 40] }], false),
  db_fly: lyingFly,
  assisted_dip: dip([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  dip: dip([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  weighted_dip: dip([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  lat_pulldown: pulldown,
  assisted_pullup: pullup([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  pullup: pullup([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  weighted_pullup: pullup([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  seated_cable_row: seatedRow,
  chest_supported_row: bentRow(
    [{ kind: 'incline', seat: [70, 96], back: [118, 64], y: 120 }, { kind: 'handle' }],
    // Seated on the pad, knees forward, feet on the floor.
    { hip: { x: 84, y: 100 }, torso: -40, leg: { thigh: 30, shin: 100, foot: 0 } },
  ),
  one_arm_db_row: bentRow([{ kind: 'bench', x1: 120, x2: 176, y: 108 }, { kind: 'dumbbells' }]),
  bb_row: bentRow([{ kind: 'bar' }]),
  face_pull: facePull,
  reverse_pec_deck: reverseFly,
  machine_shoulder_press: overheadPress(seated, [SEAT, { kind: 'handle' }]),
  seated_db_ohp: overheadPress(seated, [SEAT, { kind: 'dumbbells' }]),
  bb_ohp: overheadPress(stand, [{ kind: 'bar' }]),
  db_lateral_raise: lateralRaise([{ kind: 'dumbbells' }]),
  cable_lateral_raise: lateralRaise([{ kind: 'cable', from: [60, 146] }]),
  leanaway_lateral_raise: lateralRaise([{ kind: 'cable', from: [60, 146] }]),
  cable_curl: curl([{ kind: 'cable', from: [132, 146] }]),
  db_curl: curl([{ kind: 'dumbbells' }]),
  ez_curl: curl([{ kind: 'bar' }]),
  bb_curl: curl([{ kind: 'bar' }]),
  incline_db_curl: inclineCurl,
  bayesian_cable_curl: bayesianCurl,
  hammer_curl: curl([{ kind: 'dumbbells' }]),
  rope_pushdown: pushdown,
  overhead_cable_ext: overheadExtension,
  skull_crusher: skullCrusher,
  close_grip_bench: benchPress({ kind: 'bar' }),
  leg_press: legPress,
  goblet_squat: squat([{ kind: 'dumbbells' }], { upper: 60, lower: -110 }),
  smith_squat: squat([{ kind: 'rail', y: 38, x1: 70, x2: 130 }], { upper: -150, lower: 60 }),
  back_squat: squat([{ kind: 'bar' }], { upper: -150, lower: 60 }),
  front_squat: squat([{ kind: 'bar' }], { upper: 10, lower: -150 }),
  db_rdl: hinge([{ kind: 'dumbbells' }]),
  bb_rdl: hinge([{ kind: 'bar' }]),
  deadlift: hinge([{ kind: 'bar' }], true),
  split_squat: lunge([{ kind: 'dumbbells' }]),
  walking_lunge: lunge([{ kind: 'dumbbells' }]),
  bulgarian_split_squat: lunge(
    [{ kind: 'dumbbells' }, { kind: 'bench', x1: 34, x2: 70, y: 120 }],
    true,
  ),
  leg_extension: legExtension,
  leg_curl: legCurl,
  calf_raise: calfRaise,
  dead_bug: deadBug,
  plank,
  side_plank: sidePlank,
  long_lever_plank: longLeverPlank,
  crunch,
  reverse_crunch: reverseCrunch,
  cable_crunch: cableCrunch,
  captains_chair_knee_raise: chairRaise,
  hanging_knee_raise: kneeRaise([{ kind: 'rail', y: 0, x1: 0, x2: 0 }]),
  hanging_leg_raise: kneeRaise([{ kind: 'rail', y: 0, x1: 0, x2: 0 }], true),
  toes_to_bar: kneeRaise([{ kind: 'rail', y: 0, x1: 0, x2: 0 }], true, true),
  ab_wheel_knees: abWheel(true),
  ab_wheel_full: abWheel(false),
  pallof_press: pallof,
};

export { FLOOR };

/** Joints for a motion at progress t (side view), keeping the anchor joint where it starts. */
export function motionJoints(m: Motion, t: number): Joints {
  const j = joints(m.at ? m.at(t) : blend(m.start, m.finish, t));
  if (!m.anchor) return j;
  const fixed = joints(m.start)[m.anchor];
  const dx = fixed.x - j[m.anchor].x;
  const dy = fixed.y - j[m.anchor].y;
  const out = {} as Joints;
  for (const k of Object.keys(j) as (keyof Joints)[]) out[k] = { x: j[k].x + dx, y: j[k].y + dy };
  return out;
}
