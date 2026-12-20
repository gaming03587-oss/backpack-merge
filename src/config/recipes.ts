import type { ItemId } from '../types';

export interface CraftRecipe {
  id: string;
  ingredients: readonly [ItemId, ItemId];
  result: ItemId;
}

export const CRAFT_RECIPES: readonly CraftRecipe[] = [
  {
    id: 'recipe_flame_blade',
    ingredients: ['sword', 'fire_orb'],
    result: 'flame_blade',
  },
  {
    id: 'recipe_venom_fang',
    ingredients: ['dagger', 'poison_staff'],
    result: 'venom_fang',
  },
  {
    id: 'recipe_aegis',
    ingredients: ['shield', 'helm'],
    result: 'aegis',
  },
  {
    id: 'recipe_blood_elixir',
    ingredients: ['potion', 'vamp_fang'],
    result: 'blood_elixir',
  },
];

export function findCraftRecipe(a: ItemId, b: ItemId): CraftRecipe | null {
  if (a === b) return null;
  for (const r of CRAFT_RECIPES) {
    const [i1, i2] = r.ingredients;
    if ((a === i1 && b === i2) || (a === i2 && b === i1)) {
      return r;
    }
  }
  return null;
}
