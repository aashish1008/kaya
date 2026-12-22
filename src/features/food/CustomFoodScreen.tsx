import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ChoiceChips } from '../../components/ChoiceChips';
import { NumberField } from '../../components/NumberField';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { saveCustomFood } from '../../db/repos/food';
import { logDiagnostic } from '../../db/repos/meta';
import { LIMITS } from '../../db/schema';
import { atwaterCheck } from '../../domain/nutrition';
import { useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

type Basis = 'per100g' | 'perServing';
type Num = number | null;

/** Create food (CustomFood.dc.html): per 100 g or per serving, saved as your own (unverified). */
export function CustomFoodScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { query } = useFoodParams();
  const [name, setName] = useState('');
  const [basis, setBasis] = useState<Basis>('per100g');
  const [servingName, setServingName] = useState('');
  const [servingG, setServingG] = useState<Num>(null);
  const [kcal, setKcal] = useState<Num>(null);
  const [protein, setProtein] = useState<Num>(null);
  const [carbs, setCarbs] = useState<Num>(null);
  const [fat, setFat] = useState<Num>(null);
  const [fibre, setFibre] = useState<Num>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const perServing = basis === 'perServing';
  const macrosIn = kcal != null && protein != null && carbs != null && fat != null;
  const check = macrosIn
    ? atwaterCheck({ kcal, protein_g: protein, carbs_g: carbs, fat_g: fat })
    : null;
  // Values as per 100 g, to check them against what any food can hold.
  const scale = perServing ? (servingG && servingG > 0 ? 100 / servingG : null) : 1;
  const kcal100 = kcal != null && scale ? kcal * scale : null;
  const macro100 = Math.max(protein ?? 0, carbs ?? 0, fat ?? 0, fibre ?? 0) * (scale ?? 1);
  const problem =
    kcal100 != null && kcal100 > LIMITS.kcalPer100g[1]
      ? `That's more than any food can have: up to ${LIMITS.kcalPer100g[1]} kcal in 100 g.`
      : macro100 > 100
        ? "Protein, carbs, fat or fibre can't be more than 100 g in 100 g of food."
        : perServing && servingG != null && servingG > LIMITS.foodGrams[1]
          ? `A serving can be up to ${LIMITS.foodGrams[1]} g.`
          : null;
  const ready =
    name.trim() !== '' &&
    kcal != null &&
    protein != null &&
    carbs != null &&
    fat != null &&
    problem == null &&
    (!perServing || (servingName.trim() !== '' && servingG != null && servingG > 0));

  const save = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const food = await saveCustomFood(db, {
        name: name.trim(),
        aliases: '',
        category: 'dish',
        basis,
        kcal,
        protein_g: protein,
        carbs_g: carbs,
        fat_g: fat,
        fibre_g: fibre,
        serving_name: perServing ? servingName.trim() : null,
        serving_g: perServing ? servingG : null,
        state: 'na',
      });
      navigate(`/food/portion/${food.id}?${query}`, { replace: true, state: { fromAdd: true } });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'custom_food' });
      setError("Couldn't save this food. Check the values and try again.");
      setBusy(false);
    }
  };

  const per = perServing ? 'per serving' : 'per 100 g';
  return (
    <SubScreen
      historyBack
      title="Create food"
      eyebrow="Saved to your foods"
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          disabled={!ready || busy}
          onClick={() => void save()}
        >
          Save food
        </button>
      }
    >
      <div className="field">
        <label className="field__label" htmlFor="cf-name">
          Name
        </label>
        <input
          id="cf-name"
          className="text-field"
          type="text"
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <ChoiceChips
        solid
        label="Values are"
        options={[
          { value: 'per100g', label: 'Per 100 g' },
          { value: 'perServing', label: 'Per serving' },
        ]}
        value={basis}
        onChange={setBasis}
      />
      {perServing ? (
        <div className="grid2">
          <div className="field">
            <label className="field__label" htmlFor="cf-sname">
              Serving name
            </label>
            <input
              id="cf-sname"
              className="text-field"
              type="text"
              maxLength={30}
              placeholder="1 katori"
              value={servingName}
              onChange={(e) => setServingName(e.target.value)}
            />
          </div>
          <NumberField
            label="Serving size"
            unit="g"
            value={servingG}
            onChange={setServingG}
            decimals={0}
          />
        </div>
      ) : null}
      <div className="grid2">
        <NumberField
          label="Calories"
          unit="kcal"
          value={kcal}
          onChange={setKcal}
          decimals={0}
          integer
        />
        <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} decimals={1} />
      </div>
      <div className="grid3">
        <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} decimals={1} />
        <NumberField label="Fat" unit="g" value={fat} onChange={setFat} decimals={1} />
        <NumberField label="Fibre" unit="g" value={fibre} onChange={setFibre} decimals={1} />
      </div>
      <p className="muted-note" aria-live="polite">
        {check
          ? check.ok
            ? `Check: 4×protein + 4×carbs + 9×fat = ${check.computed} kcal, close to the ${kcal} you entered (${per}).`
            : `Check: 4×protein + 4×carbs + 9×fat = ${check.computed} kcal, but you entered ${kcal}. Fibre-rich foods can be a little lower; otherwise check the label.`
          : `Enter values ${per}. Use a label or IFCT values where you can.`}
      </p>
      {problem ? (
        <p className="field__error" role="alert">
          {problem}
        </p>
      ) : null}
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
    </SubScreen>
  );
}
