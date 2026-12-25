import type { Food } from '../../db/schema';

const SOURCE: Record<Food['source'], string> = {
  IFCT2017: 'IFCT',
  NVIF: 'NVIF',
  INDB: 'INDB',
  USDA: 'USDA',
  LABEL: 'label',
  RECIPE: 'recipe',
  USER: 'your food',
};
const SOURCE_LONG: Record<Food['source'], string> = {
  IFCT2017: 'IFCT 2017',
  NVIF: 'Nutritive Value of Indian Foods',
  INDB: 'Indian Nutrient Databank (recipe estimate)',
  USDA: 'USDA FoodData Central',
  LABEL: 'product label',
  RECIPE: 'recipe estimate from USDA and INDB values',
  USER: 'your own food',
};

export const sourceLabel = (f: Pick<Food, 'source'>) => SOURCE[f.source];

/** "Source: IFCT 2017 · value being checked" (Portion eyebrow). */
export const sourceLine = (f: Pick<Food, 'source' | 'verified'>) =>
  `Source: ${SOURCE_LONG[f.source]}${f.verified ? '' : ' · value being checked'}`;
