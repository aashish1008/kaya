import { useMemo, useState } from 'react';
import { Check, ChevronRight, Minus, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router';
import { ChoiceChips } from '../../components/ChoiceChips';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { allFoods } from '../../db/repos/food';
import type { Food } from '../../db/schema';
import {
  DEFAULT_OIL_TSP,
  KATORI_G,
  TSP_OIL_G,
  OIL_CHOICES_TSP,
  cookingParts,
  dishName,
  type CookMethod,
} from '../../domain/cooking';
import { parseNumber } from '../../lib/number';
import { usePlateStore } from '../../stores/plateStore';
import { useFoodParams } from './foodNav';
import '../../components/screen.css';
import './food.css';

type Veg = { name: string; raw?: Food; cooked?: Food };

const METHODS: { value: CookMethod; label: string; sub: string }[] = [
  { value: 'raw', label: 'Raw / salad', sub: 'Cut, nothing cooked' },
  { value: 'boiled', label: 'Boiled or steamed', sub: 'No oil' },
  { value: 'fry', label: 'Fry (dry sabzi)', sub: 'Cooked in oil, no gravy' },
  { value: 'curry', label: 'Curry (tomato–onion gravy)', sub: 'With tomato, onion and oil' },
];
/** Known dishes: logged as they are, not built from parts. */
const DISHES = [
  'Aloo gobi',
  'Aloo bhindi fry',
  'Bhindi masala',
  'Bhindi fry',
  'Mixed veg sabzi',
  'Beans poriyal',
  'Aloo matar',
  'Baingan bharta',
];
const tspText = (t: number) => `${String(t).replace('.5', '½').replace(/^0½/, '½')} tsp`;
const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** "I cooked vegetables" (v1.2.0): what, how, how much, oil → the parts go on the plate. */
export function CookGuideScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { query } = useFoodParams();
  const addMany = usePlateStore((s) => s.addMany);
  const foods = useLiveQuery(() => allFoods(db), [db]);
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [method, setMethod] = useState<CookMethod | null>(null);
  const [katoriText, setKatoriText] = useState('1');
  const [oil, setOil] = useState<number>(DEFAULT_OIL_TSP);

  const { vegs, byName } = useMemo(() => {
    const map = new Map<string, Veg>();
    for (const f of foods ?? []) {
      if (f.category !== 'vegetable') continue;
      const m = /^(.*), (raw|cooked)$/.exec(f.name);
      if (!m?.[1]) continue;
      const v = map.get(m[1]) ?? { name: m[1] };
      if (m[2] === 'raw') v.raw = f;
      else v.cooked = f;
      map.set(m[1], v);
    }
    return {
      vegs: [...map.values()].sort((a, b) => a.name.localeCompare(b.name)),
      byName: new Map((foods ?? []).map((f) => [f.name, f])),
    };
  }, [foods]);
  if (!foods) return null;

  // In the order tapped, so the dish name reads the way it was picked.
  const chosen = picked.flatMap((name) => vegs.find((v) => v.name === name) ?? []);
  const allHave = (k: 'raw' | 'cooked') => chosen.length > 0 && chosen.every((v) => v[k]);
  const katori = parseNumber(katoriText) ?? 0;
  // ½ to 10 katoris: every part then stays within 1–3000 g.
  const katoriOk = katori >= 0.5 && katori <= 10;
  const grams = katoriOk ? Math.round(katori * KATORI_G) : 0;
  const needsOil = method === 'fry' || method === 'curry';
  const totalSteps = method === null || needsOil ? 4 : 3;

  const finish = () => {
    if (!method || grams <= 0) return;
    const dish = dishName(
      chosen.map((v) => v.name),
      method,
    );
    const items = cookingParts(
      chosen.map((v) => v.name),
      method,
      grams,
      oil,
    ).flatMap((p) => {
      const food =
        p.role === 'veg'
          ? chosen.find((v) => v.name === p.veg)?.[method === 'raw' ? 'raw' : 'cooked']
          : byName.get(
              p.role === 'tomato'
                ? 'Tomato, raw'
                : p.role === 'onion'
                  ? 'Onion, raw'
                  : 'Cooking oil',
            );
      if (!food || p.grams <= 0) return [];
      // Oil in teaspoons, so the plate steps it by 1 tsp rather than 10 g.
      return p.role === 'oil'
        ? [
            {
              foodId: food.id,
              unitName: '1 tsp',
              qty: Math.round((p.grams / TSP_OIL_G) * 100) / 100,
              dish,
            },
          ]
        : [{ foodId: food.id, unitName: 'grams', qty: p.grams, dish }];
    });
    addMany(items);
    navigate(`/food/plate?${query}`, { replace: true });
  };

  const titles = [
    'What did you cook?',
    'How did you cook it?',
    'How much did you eat?',
    'How much oil?',
  ];
  const primary =
    step === 1 ? (
      <button
        type="button"
        className="btn-lg btn-lg--primary"
        disabled={!picked.length}
        onClick={() => setStep(2)}
      >
        Next
      </button>
    ) : step === 3 && needsOil ? (
      <button
        type="button"
        className="btn-lg btn-lg--primary"
        disabled={grams <= 0}
        onClick={() => setStep(4)}
      >
        Next
      </button>
    ) : step >= 3 ? (
      <button
        type="button"
        className="btn-lg btn-lg--primary"
        disabled={grams <= 0}
        onClick={finish}
      >
        Add to plate
      </button>
    ) : undefined;

  return (
    <SubScreen
      historyBack
      title={titles[step - 1] ?? ''}
      eyebrow={`I cooked vegetables · step ${step} of ${totalSteps}`}
      backTo={`/food/add?${query}`}
      onBack={(goBack) => (step > 1 ? setStep(step - 1) : goBack())}
      actions={primary}
    >
      {step === 1 ? (
        <>
          <ChoiceChips
            multiple
            label="Pick one or more"
            options={vegs.map((v) => ({ value: v.name, label: v.name }))}
            value={picked}
            onChange={(v) =>
              setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))
            }
          />
          <section className="list-card">
            <h2 className="list-card__title">Already a dish?</h2>
            {DISHES.flatMap((name) => {
              const f = byName.get(name);
              return f
                ? [
                    <Link
                      key={f.id}
                      className="cook-dish"
                      to={`/food/portion/${f.id}?${query}`}
                      state={{ fromAdd: true }}
                    >
                      <span className="list-row__title">{name}</span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </Link>,
                  ]
                : [];
            })}
          </section>
        </>
      ) : null}

      {step === 2 ? (
        <div className="list-card">
          {METHODS.map((m) => {
            const ok = m.value === 'raw' ? allHave('raw') : allHave('cooked');
            return (
              <button
                key={m.value}
                type="button"
                className="list-row"
                disabled={!ok}
                onClick={() => {
                  setMethod(m.value);
                  setStep(3);
                }}
              >
                <span className="list-row__main">
                  <span className="list-row__title">{m.label}</span>
                  <span className="list-row__sub">
                    {ok ? m.sub : 'Not for every vegetable you picked'}
                  </span>
                </span>
                {method === m.value ? (
                  <Check size={20} aria-hidden="true" className="list-row__value tone-accent" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {step === 3 ? (
        <>
          <div className="portion-amount">
            <button
              type="button"
              className="portion-step"
              aria-label="Less"
              disabled={katori <= 0.5}
              onClick={() => setKatoriText(fmt(Math.max(0.5, katori - 0.5)))}
            >
              <Minus size={22} aria-hidden="true" />
            </button>
            <label className="portion-qty">
              <input
                aria-label="Katoris"
                inputMode="decimal"
                type="text"
                value={katoriText}
                style={{ width: `${Math.max(1, katoriText.length) + 0.6}ch` }}
                onChange={(e) => setKatoriText(e.target.value)}
              />
              <span className="portion-unit">{katori === 1 ? 'katori' : 'katoris'}</span>
            </label>
            <button
              type="button"
              className="portion-step"
              aria-label="More"
              disabled={katori >= 10}
              onClick={() => setKatoriText(fmt(Math.min(10, katori + 0.5)))}
            >
              <Plus size={22} aria-hidden="true" />
            </button>
          </div>
          {katoriOk ? (
            <p className="portion-grams">= {grams} g</p>
          ) : (
            <p className="field__error" role="alert">
              Between ½ and 10 katoris.
            </p>
          )}
          <p className="muted-note">1 katori is about {KATORI_G} g.</p>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <ChoiceChips
            solid
            label="Oil per katori"
            options={OIL_CHOICES_TSP.map((t) => ({ value: t, label: tspText(t) }))}
            value={oil}
            onChange={setOil}
          />
          <p className="muted-note">
            Home sabzis usually use about 2½ tsp per katori. Change it if you used less or more.
          </p>
        </>
      ) : null}
    </SubScreen>
  );
}
