import { lazy, Suspense } from 'react';
import type { Exercise } from '../../db/schema';
import type { Muscle } from '../../domain/volume';
import { ExerciseAnimation } from './ExerciseAnimation';
import { HowTo } from './HowTo';
import { equipmentLabel } from '../plan/labels';

// three.js and the 3D man load only when an exercise is shown (and are precached for offline).
const ExerciseView3D = lazy(() => import('./3d/ExerciseView3D'));

/** The moving figure and the how-to of an exercise (Exercise detail and the preview sheet). */
export function ExerciseHowToView({ exercise: ex }: { exercise: Exercise }) {
  const cues = ex.cues ? ex.cues.split('\n').filter(Boolean) : [];
  return (
    <>
      <Suspense fallback={<ExerciseAnimation exerciseId={ex.id} name={ex.name} />}>
        <ExerciseView3D
          exerciseId={ex.id}
          name={ex.name}
          primary={[ex.primary_muscle as Muscle]}
          secondary={ex.secondary_muscles as Muscle[]}
        />
      </Suspense>
      {ex.howto ? (
        <HowTo howto={ex.howto} />
      ) : cues.length ? (
        <section className="list-card" aria-labelledby="howto-title">
          <span id="howto-title" className="list-card__title">
            How to
          </span>
          <ol className="howto">
            {cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}

/** Equipment, compound/isolation, and how the weight works (assisted, timed). */
export function ExerciseTags({ exercise: ex }: { exercise: Exercise }) {
  return (
    <div className="tags">
      <span className="tag">{equipmentLabel(ex.equipment)}</span>
      <span className="tag">{ex.mechanic === 'compound' ? 'Compound' : 'Isolation'}</span>
      {ex.load === 'assisted' ? <span className="tag">More weight = more help</span> : null}
      {ex.load === 'time' ? <span className="tag">Hold for time</span> : null}
    </div>
  );
}
