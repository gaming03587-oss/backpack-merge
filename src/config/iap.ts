import type { IapProductId } from '../types';

export interface IapProductDef {
  id: IapProductId;
  consumable: boolean;
  shards: number;
  grantsNoAds: boolean;
  devPrice: string;
}

export const IAP_PRODUCTS: Record<IapProductId, IapProductDef> = {
  no_ads: {
    id: 'no_ads',
    consumable: false,
    shards: 0,
    grantsNoAds: true,
    devPrice: 'DEV 49',
  },
  starter_pack: {
    id: 'starter_pack',
    consumable: false,
    shards: 120,
    grantsNoAds: true,
    devPrice: 'DEV 99',
  },
  shards_small: {
    id: 'shards_small',
    consumable: true,
    shards: 60,
    grantsNoAds: false,
    devPrice: 'DEV 49',
  },
  shards_large: {
    id: 'shards_large',
    consumable: true,
    shards: 250,
    grantsNoAds: false,
    devPrice: 'DEV 149',
  },
};

export const IAP_PRODUCT_ORDER: IapProductId[] = [
  'starter_pack',
  'no_ads',
  'shards_small',
  'shards_large',
];

export function isKnownIapProductId(tag: string): tag is IapProductId {
  return Object.prototype.hasOwnProperty.call(IAP_PRODUCTS, tag);
}
