import type { Exercise } from '../../db/schema';
import './animation.css';

type Props = { howto: NonNullable<Exercise['howto']> };

/** The full how-to: set up, do it, breathing, common mistakes, where you should feel it. */
export function HowTo({ howto }: Props) {
  return (
    <section className="list-card howto-card" aria-labelledby="howto-title">
      <span id="howto-title" className="list-card__title">
        How to
      </span>
      <div className="howto-part">
        <h3 className="howto-part__title">Set up</h3>
        <ul className="howto-list">
          {howto.setup.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
      <div className="howto-part">
        <h3 className="howto-part__title">Do it</h3>
        <ol className="howto-list">
          {howto.steps.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      </div>
      <div className="howto-part">
        <h3 className="howto-part__title">Breathing</h3>
        <p className="howto-text">{howto.breathe}</p>
        {/hold/i.test(howto.breathe) ? (
          <p className="howto-text howto-text--muted">
            If you have high blood pressure, breathe out steadily through the effort instead of
            holding your breath.
          </p>
        ) : null}
      </div>
      <div className="howto-part">
        <h3 className="howto-part__title">Common mistakes</h3>
        <ul className="howto-list howto-list--warn">
          {howto.mistakes.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
      <div className="howto-part howto-part--feel">
        <h3 className="howto-part__title">You should feel it in</h3>
        <p className="howto-text">{howto.feel}</p>
      </div>
    </section>
  );
}
