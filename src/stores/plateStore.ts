import { create } from 'zustand';

/** One food on the plate: amount in one of the food's units; `dish` for cooking-guide parts. */
export type PlateItem = {
  key: string;
  foodId: string;
  unitName: string;
  qty: number;
  dish?: string | undefined;
};
type NewItem = Omit<PlateItem, 'key'>;

type PlateState = {
  items: PlateItem[];
  add: (item: NewItem) => void;
  addMany: (items: readonly NewItem[]) => void;
  setQty: (key: string, qty: number) => void;
  setUnit: (key: string, unitName: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  has: (foodId: string) => boolean;
};

let next = 1;
const withKey = (i: NewItem): PlateItem => ({ ...i, key: `p${next++}` });

/**
 * UI-only (v1.2.0): foods picked on Add food before they are logged together. Kept while
 * moving between Add food, Portion, the cooking guide and the plate; nothing is saved until
 * the plate is added.
 */
export const usePlateStore = create<PlateState>()((set, get) => ({
  items: [],
  add: (item) =>
    set((s) => {
      const same = item.dish
        ? undefined
        : s.items.find((i) => !i.dish && i.foodId === item.foodId && i.unitName === item.unitName);
      if (!same) return { items: [...s.items, withKey(item)] };
      return {
        items: s.items.map((i) => (i === same ? { ...i, qty: i.qty + item.qty } : i)),
      };
    }),
  addMany: (items) => set((s) => ({ items: [...s.items, ...items.map(withKey)] })),
  setQty: (key, qty) =>
    set((s) => ({ items: s.items.map((i) => (i.key === key ? { ...i, qty } : i)) })),
  setUnit: (key, unitName, qty) =>
    set((s) => ({ items: s.items.map((i) => (i.key === key ? { ...i, unitName, qty } : i)) })),
  remove: (key) => set((s) => ({ items: s.items.filter((i) => i.key !== key) })),
  clear: () => set({ items: [] }),
  has: (foodId) => get().items.some((i) => i.foodId === foodId),
}));
