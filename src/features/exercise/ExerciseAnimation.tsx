import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { FLOOR, MOTIONS, motionJoints, type Motion, type Prop } from './motions';
import { blend, joints, repProgress, type Joints, type Pose } from './rig';
import './animation.css';

type Props = { exerciseId: string; name: string };

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Front view: the far arm mirrors the near arm around the body's centre line. */
function frontJoints(p: Pose): Joints {
  const j = joints({ ...p, torso: -90, leg: { thigh: 90, shin: 90, foot: 90 } });
  const cx = j.hip.x;
  const shift = (pt: { x: number; y: number }, dx: number) => ({ x: pt.x + dx, y: pt.y });
  const mirror = (pt: { x: number; y: number }) => ({ x: 2 * cx - pt.x, y: pt.y });
  const sh = 10;
  const elbow = shift(j.elbow, sh);
  const hand = shift(j.hand, sh);
  const seatedFigure = p.leg.thigh < 45;
  const knee = seatedFigure ? { x: cx + 6, y: j.hip.y + 2 } : { x: cx + 6, y: j.hip.y + 33 };
  const ankle = seatedFigure ? { x: cx + 7, y: j.hip.y + 34 } : { x: cx + 7, y: FLOOR - 2 };
  return {
    ...j,
    shoulder: { x: cx + sh, y: j.shoulder.y },
    elbow,
    hand,
    farElbow: mirror(elbow),
    farHand: mirror(hand),
    knee,
    ankle,
    toe: { x: ankle.x + 4, y: ankle.y + 2 },
    farKnee: mirror(knee),
    farAnkle: mirror(ankle),
    farToe: { x: 2 * cx - ankle.x - 4, y: ankle.y + 2 },
  };
}

function PropShape({ prop, j }: { prop: Prop; j: Joints }) {
  switch (prop.kind) {
    case 'bench':
      return (
        <g className="ea-prop">
          <rect x={prop.x1} y={prop.y} width={prop.x2 - prop.x1} height={6} rx={2} />
          <line x1={prop.x1 + 8} y1={prop.y + 6} x2={prop.x1 + 8} y2={FLOOR} />
          <line x1={prop.x2 - 8} y1={prop.y + 6} x2={prop.x2 - 8} y2={FLOOR} />
        </g>
      );
    case 'incline':
      return (
        <g className="ea-prop">
          <line x1={prop.seat[0]} y1={prop.y} x2={prop.seat[1]} y2={prop.y} strokeWidth={6} />
          <line x1={prop.seat[0]} y1={prop.y} x2={prop.back[0]} y2={prop.back[1]} strokeWidth={6} />
          <line
            x1={(prop.seat[0] + prop.seat[1]) / 2}
            y1={prop.y}
            x2={(prop.seat[0] + prop.seat[1]) / 2}
            y2={FLOOR}
          />
        </g>
      );
    case 'seat':
      return (
        <g className="ea-prop">
          <line x1={prop.x - 14} y1={prop.y} x2={prop.x + 18} y2={prop.y} strokeWidth={6} />
          <line x1={prop.x} y1={prop.y} x2={prop.x} y2={FLOOR} />
          {prop.back ? (
            <line x1={prop.x - 12} y1={prop.y} x2={prop.x - 12} y2={prop.back} strokeWidth={5} />
          ) : null}
        </g>
      );
    case 'bar':
      return (
        <g className="ea-load">
          <circle cx={j.farHand.x} cy={j.farHand.y} r={9} className="ea-far" />
          <circle cx={j.hand.x} cy={j.hand.y} r={9} />
        </g>
      );
    case 'dumbbells':
      return (
        <g className="ea-load">
          <rect
            x={j.farHand.x - 7}
            y={j.farHand.y - 3}
            width={14}
            height={6}
            rx={3}
            className="ea-far"
          />
          <rect x={j.hand.x - 7} y={j.hand.y - 3} width={14} height={6} rx={3} />
        </g>
      );
    case 'handle':
      return (
        <g className="ea-load">
          <circle cx={j.farHand.x} cy={j.farHand.y} r={4} className="ea-far" />
          <circle cx={j.hand.x} cy={j.hand.y} r={4} />
        </g>
      );
    case 'cable':
      return (
        <g className="ea-cable">
          <circle cx={prop.from[0]} cy={prop.from[1]} r={4} />
          <line x1={prop.from[0]} y1={prop.from[1]} x2={j.hand.x} y2={j.hand.y} />
        </g>
      );
    case 'cable2':
      return (
        <g className="ea-cable">
          <circle cx={prop.from[0]} cy={prop.from[1]} r={4} />
          <circle cx={prop.from2[0]} cy={prop.from2[1]} r={4} />
          <line x1={prop.from[0]} y1={prop.from[1]} x2={j.farHand.x} y2={j.farHand.y} />
          <line x1={prop.from2[0]} y1={prop.from2[1]} x2={j.hand.x} y2={j.hand.y} />
        </g>
      );
    case 'rail': {
      // y 0 = a fixed bar at the hands' highest point (pull-up / dip bars follow the hands).
      if (prop.y === 0) {
        return (
          <line
            className="ea-prop"
            x1={j.hand.x - 24}
            y1={j.hand.y}
            x2={j.hand.x + 24}
            y2={j.hand.y}
            strokeWidth={4}
          />
        );
      }
      return (
        <line
          className="ea-prop"
          x1={prop.x1}
          y1={prop.y}
          x2={prop.x2}
          y2={prop.y}
          strokeWidth={4}
        />
      );
    }
    case 'platform': {
      const dx = j.toe.x - j.ankle.x;
      const dy = j.toe.y - j.ankle.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (dx / len) * 22;
      const ny = (dy / len) * 22;
      const cx = (j.ankle.x + j.toe.x) / 2;
      const cy = (j.ankle.y + j.toe.y) / 2;
      return (
        <line
          className="ea-load"
          x1={cx - nx}
          y1={cy - ny}
          x2={cx + nx}
          y2={cy + ny}
          strokeWidth={6}
        />
      );
    }
    case 'pad':
      return <circle className="ea-load" cx={j.ankle.x} cy={j.ankle.y} r={5} />;
    case 'wheel':
      return <circle className="ea-load ea-wheel" cx={j.hand.x} cy={j.hand.y} r={7} />;
    case 'step':
      return (
        <rect
          className="ea-prop"
          x={prop.x1}
          y={prop.y}
          width={prop.x2 - prop.x1}
          height={FLOOR - prop.y}
          rx={2}
        />
      );
  }
}

function Figure({ motion, t }: { motion: Motion; t: number }) {
  const pose = motion.at ? motion.at(t) : blend(motion.start, motion.finish, t);
  const j = motion.view === 'front' ? frontJoints(pose) : motionJoints(motion, t);
  const seg = (a: { x: number; y: number }, b: { x: number; y: number }, cls = '') => (
    <line className={cls} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
  );
  const neck = motion.view === 'front' ? { x: j.hip.x, y: j.shoulder.y } : j.shoulder;
  return (
    <g>
      {motion.noFloor ? null : <line className="ea-floor" x1={0} y1={FLOOR} x2={200} y2={FLOOR} />}
      {motion.props
        .filter((p) => p.kind !== 'bar' && p.kind !== 'dumbbells' && p.kind !== 'handle')
        .map((p, i) => (
          <PropShape key={`b${i}`} prop={p} j={j} />
        ))}
      <g className="ea-body">
        {/* far limbs first, dimmer */}
        <g className="ea-far">
          {seg(
            motion.view === 'front'
              ? { x: 2 * j.hip.x - j.shoulder.x, y: j.shoulder.y }
              : j.shoulder,
            j.farElbow,
          )}
          {seg(j.farElbow, j.farHand)}
          {seg(motion.view === 'front' ? { x: j.hip.x - 5, y: j.hip.y } : j.hip, j.farKnee)}
          {seg(j.farKnee, j.farAnkle)}
          {seg(j.farAnkle, j.farToe)}
        </g>
        {seg(j.hip, neck, 'ea-torso')}
        {motion.view === 'front'
          ? seg({ x: 2 * j.hip.x - j.shoulder.x, y: j.shoulder.y }, j.shoulder)
          : null}
        <circle className="ea-head" cx={j.head.x} cy={j.head.y} r={9} />
        {seg(motion.view === 'front' ? { x: j.hip.x + 5, y: j.hip.y } : j.hip, j.knee)}
        {seg(j.knee, j.ankle)}
        {seg(j.ankle, j.toe)}
        {seg(j.shoulder, j.elbow)}
        {seg(j.elbow, j.hand)}
      </g>
      {motion.props
        .filter((p) => p.kind === 'bar' || p.kind === 'dumbbells' || p.kind === 'handle')
        .map((p, i) => (
          <PropShape key={`l${i}`} prop={p} j={j} />
        ))}
    </g>
  );
}

/**
 * Looping line animation of one rep (offline, no external files). Respects Reduce Motion
 * (shows start and finish side by side) and can be paused (WCAG 2.2.2).
 */
export function ExerciseAnimation({ exerciseId, name }: Props) {
  const motion = MOTIONS[exerciseId];
  const [still] = useState(reducedMotion);
  const [playing, setPlaying] = useState(!still);
  const [t, setT] = useState(0);

  useEffect(() => {
    if (!playing || !motion) return;
    let frame = 0;
    const startAt = performance.now();
    const tick = (now: number) => {
      setT(motion.hold ? (Math.sin((now - startAt) / 700) + 1) / 2 : repProgress(now - startAt));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, motion]);

  if (!motion) return null;
  const label = motion.hold
    ? `Animation of ${name}: hold this position.`
    : `Animation of ${name}: moving from the start position to the finish and back.`;

  return (
    <section className="ea" aria-labelledby="ea-title">
      <div className="ea__head">
        <span id="ea-title" className="list-card__title">
          {motion.hold ? 'Position' : 'Movement'}
        </span>
        {!still && !motion.hold ? (
          <button
            type="button"
            className="ea__toggle"
            aria-label={playing ? 'Pause animation' : 'Play animation'}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? (
              <Pause size={18} aria-hidden="true" />
            ) : (
              <Play size={18} aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
      {still || !playing ? (
        <div className="ea__pair">
          <figure className="ea__still">
            <svg viewBox="0 0 200 160" role="img" aria-label={`${name}: start position`}>
              <Figure motion={motion} t={0} />
            </svg>
            <figcaption>Start</figcaption>
          </figure>
          {motion.hold ? null : (
            <figure className="ea__still">
              <svg viewBox="0 0 200 160" role="img" aria-label={`${name}: finish position`}>
                <Figure motion={motion} t={1} />
              </svg>
              <figcaption>Finish</figcaption>
            </figure>
          )}
        </div>
      ) : (
        <svg className="ea__svg" viewBox="0 0 200 160" role="img" aria-label={label}>
          <Figure motion={motion} t={t} />
        </svg>
      )}
      <p className="ea__note">
        {motion.hold
          ? 'Hold still and breathe; the figure shows the shape to keep.'
          : 'Up in about 1 second, a short pause, then down slowly in about 2 seconds.'}
      </p>
    </section>
  );
}
