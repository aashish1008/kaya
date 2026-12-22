import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Muscle } from '../../../domain/volume';
import { muscleLabel } from '../../plan/labels';
import { ExerciseAnimation } from '../ExerciseAnimation';
import { repProgress } from '../rig';
import { buildEquipment } from './equipment';
import { loadMan, type Man } from './man';
import { MOTIONS3D } from './motions';
import { applyPose, motionPose } from './pose';
import { createStage, type Stage } from './scene';
import './view3d.css';

type Props = {
  exerciseId: string;
  name: string;
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
};

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function webglAvailable(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/**
 * The exercise in 3D: the man does one rep on the equipment, worked muscles glowing (red main,
 * orange helpers). Drag to turn him. Reduce Motion → start and finish stills. Without WebGL,
 * or if the GPU drops the context, the 2D line figure shows instead.
 */
export default function ExerciseView3D({ exerciseId, name, primary, secondary }: Props) {
  const motion = MOTIONS3D[exerciseId];
  const [failed, setFailed] = useState(() => !motion || !webglAvailable());
  const [still] = useState(reducedMotion);
  const [paused, setPaused] = useState(false);
  const [stills, setStills] = useState<{ start: string; finish: string } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  const muscleKey = `${primary.join(',')}|${secondary.join(',')}`;

  useEffect(() => {
    const el = canvas.current;
    const box = wrap.current;
    if (failed || !motion || !el || !box) return;
    let stage: Stage;
    try {
      stage = createStage(el);
    } catch {
      // No usable GPU: fall back to the 2D figure (after this effect).
      void Promise.resolve().then(() => setFailed(true));
      return;
    }
    let cancelled = false;
    let raf = 0;
    let man: Man | null = null;
    let onScreen = true;
    const lost = (e: Event) => {
      e.preventDefault();
      setFailed(true);
    };
    el.addEventListener('webglcontextlost', lost);
    const equipment = buildEquipment(motion.equipment);
    stage.scene.add(equipment.group);
    stage.setCamera(motion.camera);
    const fit = () => {
      const r = box.getBoundingClientRect();
      stage.resize(Math.max(1, r.width), Math.max(1, r.height));
    };
    const io =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([e]) => {
            onScreen = e?.isIntersecting ?? true;
          })
        : null;
    io?.observe(box);
    const grip =
      motion.grip ?? (motion.equipment.every((e) => e.kind === 'mat') ? 'open' : 'closed');

    loadMan()
      .then((m) => {
        if (cancelled) return;
        man = m;
        stage.scene.add(m.root);
        m.setMuscles([...primary], [...secondary]);
        fit();
        const draw = (t: number) => {
          equipment.update(applyPose(m, motionPose(motion, t), grip));
          m.setSqueeze(motion.hold ? 1 : t);
          stage.render();
        };
        if (still) {
          draw(0);
          const start = el.toDataURL();
          draw(1);
          setStills({ start, finish: el.toDataURL() });
          return;
        }
        const t0 = performance.now();
        let t = 0;
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (!onScreen || document.visibilityState === 'hidden') return;
          if (!pausedRef.current) t = motion.hold ? 1 : repProgress(now - t0);
          draw(t);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    window.addEventListener('resize', fit);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
      window.removeEventListener('resize', fit);
      el.removeEventListener('webglcontextlost', lost);
      if (man) stage.scene.remove(man.root);
      stage.dispose();
    };
    // muscleKey stands for primary/secondary (arrays are new on every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed, motion, still, muscleKey]);

  if (failed) return <ExerciseAnimation exerciseId={exerciseId} name={name} />;

  const label = `${name}: ${motion?.hold ? 'the position to hold' : 'one rep'}, worked muscles highlighted`;
  return (
    <section className="ea ev3" aria-labelledby="ev3-title">
      <div className="ea__head">
        <span id="ev3-title" className="list-card__title">
          {motion?.hold ? 'Position' : 'Movement'}
        </span>
        {!still && !motion?.hold ? (
          <button
            type="button"
            className="ea__toggle"
            aria-label={paused ? 'Play animation' : 'Pause animation'}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? (
              <Play size={18} aria-hidden="true" />
            ) : (
              <Pause size={18} aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
      <div
        ref={wrap}
        className={`ev3__view${stills ? ' ev3__view--hidden' : ''}`}
        aria-hidden={stills ? true : undefined}
      >
        <canvas ref={canvas} className="ev3__canvas" role="img" aria-label={label} />
      </div>
      {stills ? (
        <div className="ea__pair">
          <figure className="ea__still">
            <img
              className="ev3__still"
              src={stills.start}
              alt={`${name}: ${motion?.hold ? 'position' : 'start position'}`}
            />
            {motion?.hold ? null : <figcaption>Start</figcaption>}
          </figure>
          {motion?.hold ? null : (
            <figure className="ea__still">
              <img className="ev3__still" src={stills.finish} alt={`${name}: finish position`} />
              <figcaption>Finish</figcaption>
            </figure>
          )}
        </div>
      ) : null}
      <ul className="ev3__legend" aria-label="Muscles worked">
        {primary.map((m) => (
          <li key={m}>
            <span className="ev3__dot ev3__dot--main" aria-hidden="true" />
            {muscleLabel(m)} (main)
          </li>
        ))}
        {secondary
          .filter((m) => !primary.includes(m))
          .map((m) => (
            <li key={m}>
              <span className="ev3__dot ev3__dot--help" aria-hidden="true" />
              {muscleLabel(m)}
            </li>
          ))}
      </ul>
      <p className="ea__note">
        {motion?.hold
          ? 'Hold still and breathe.'
          : 'Up in about 1 second, a short pause, then down slowly in about 2 seconds.'}
        {stills ? null : ' Drag sideways to turn him around.'}
      </p>
    </section>
  );
}
