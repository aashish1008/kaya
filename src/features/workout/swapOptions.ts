import type { Exercise } from '../../db/schema';

export type SwapOption = { exercise: Exercise; note: string };

/** Build the swap list: easier, current, harder, then up to 2 others for the same muscle. */
export function swapOptions(current: Exercise, all: Exercise[]): SwapOption[] {
  const byId = new Map(all.map((e) => [e.id, e]));
  const easier = current.easier_id ? byId.get(current.easier_id) : undefined;
  const harder = current.harder_id ? byId.get(current.harder_id) : undefined;
  const others = all
    .filter(
      (e) =>
        e.primary_muscle === current.primary_muscle &&
        e.id !== current.id &&
        e.id !== easier?.id &&
        e.id !== harder?.id,
    )
    .slice(0, 2);
  return [
    ...(easier ? [{ exercise: easier, note: `Easier · ${easier.equipment}` }] : []),
    { exercise: current, note: 'Current' },
    ...(harder ? [{ exercise: harder, note: `Harder · ${harder.equipment}` }] : []),
    ...others.map((e) => ({ exercise: e, note: `Same muscle · ${e.equipment}` })),
  ];
}
