import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { weights } from '../../db/repos/body';
import { targetsHistory } from '../../db/repos/profile';
import { DEFICIT_MAX_KCAL, KCAL_STEP } from '../../domain/constants';
import { addDays, formatDisplayDate, isLocalDate, type LocalDate } from '../../domain/localDate';
import { kcalText } from '../food/foodNav';
import { change } from './checkinText';
import './checkin.css';

/** New targets (Targets.dc.html): what the accepted check-in changed, and the next check-in. */
export function NewTargetsScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const param = useParams().date ?? '';
  const date = isLocalDate(param) ? (param as LocalDate) : null;
  const data = useLiveQuery(async () => {
    const [history, w] = await Promise.all([targetsHistory(db), weights(db)]);
    const after = history.find((t) => t.reason.startsWith(`Check-in ${date}:`));
    const before = after ? history.find((t) => t.effective_from < after.effective_from) : undefined;
    return { after, before, weightKg: w.at(-1)?.weight_kg ?? null };
  }, [db, date]);
  if (!data) return null;
  const { after, before, weightKg } = data;
  if (!date || !after || !before) {
    return (
      <SubScreen title="New targets" backTo="/">
        <p className="empty">No new targets were saved for this check-in.</p>
      </SubScreen>
    );
  }
  const deficit = after.tdee_estimate - after.kcal;
  const same = (a: number, b: number) => a === b;
  const perKg = weightKg ? (after.protein_g / weightKg).toFixed(1) : null;
  return (
    <SubScreen
      title="New targets"
      eyebrow={`From ${formatDisplayDate(after.effective_from)}`}
      backTo="/"
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          onClick={() => navigate('/', { replace: true })}
        >
          Done
        </button>
      }
    >
      <ListCard label="Targets">
        <ListRow
          title="Calories"
          sub={deficit > 0 ? `≈ ${kcalText(deficit)} below maintenance` : 'at maintenance'}
          value={change(before.kcal, after.kcal)}
          tone={same(before.kcal, after.kcal) ? undefined : 'accent'}
        />
        <ListRow
          title="Protein"
          sub={`${perKg ? `≈ ${perKg} g per kg` : 'per kg of body weight'}${same(before.protein_g, after.protein_g) ? ' · unchanged' : ''}`}
          value={change(before.protein_g, after.protein_g, ' g')}
          tone={same(before.protein_g, after.protein_g) ? undefined : 'accent'}
        />
        <ListRow
          title="Carbs"
          sub={same(before.carbs_g, after.carbs_g) ? 'unchanged' : 'most of the change'}
          value={change(before.carbs_g, after.carbs_g, ' g')}
          tone={same(before.carbs_g, after.carbs_g) ? undefined : 'accent'}
        />
        <ListRow
          title="Fat"
          sub="≥ 0.6 g per kg"
          value={change(before.fat_g, after.fat_g, ' g')}
          tone={same(before.fat_g, after.fat_g) ? undefined : 'accent'}
        />
        <ListRow
          title="Steps"
          sub={same(before.steps, after.steps) ? 'unchanged' : 'a day'}
          value={change(before.steps, after.steps)}
          tone={same(before.steps, after.steps) ? undefined : 'accent'}
        />
      </ListCard>

      {before.kcal > after.kcal && deficit + KCAL_STEP > DEFICIT_MAX_KCAL ? (
        <p className="hint">
          The deficit is now near the {DEFICIT_MAX_KCAL} kcal limit, which helps protect muscle. If
          loss stalls again, Kaya will add steps instead of cutting more food.
        </p>
      ) : null}

      <section className="list-card" aria-label="Next check-in">
        <span className="list-card__title">Next check-in</span>
        <ListRow
          title={formatDisplayDate(addDays(date, 7))}
          sub="Weigh in each morning · log food on at least 6 of 7 days"
        />
      </section>
    </SubScreen>
  );
}
