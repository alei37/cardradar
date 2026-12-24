import type { CardType, Platform, RegionCode } from './types.js';

export interface ParsedVariant {
  region?: string;
  regionCode: RegionCode;
  edition: string;
  cardType: CardType;
  isLooseCart: boolean;
}

export function normalizeRegion(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const text = raw.trim();
  if (!text) return undefined;
  if (/港版|港行|香港|港中|\bHK\b|\bCHT\b/i.test(text)) return '港版';
  if (/日版|日行|日本|日文版|\bJP\b|\bJPN\b/i.test(text)) return '日版';
  if (/美版|美行|美国|北美|\bUS\b|\bUSA\b/i.test(text)) return '美版';
  if (/欧版|欧行|欧洲|\bEU\b|\bEUR\b/i.test(text)) return '欧版';
  if (/国行|腾讯版|中国大陆|\bCN\b|\bCHN\b/i.test(text)) return '国行';
  return undefined;
}

export function regionToCode(region?: string | null): RegionCode {
  switch (normalizeRegion(region)) {
    case '港版':
      return 'HK';
    case '日版':
      return 'JP';
    case '美版':
      return 'US';
    case '欧版':
      return 'EU';
    case '国行':
      return 'CN';
    default:
      return 'UNKNOWN';
  }
}

export function parseListingVariant(title: string, fallbackPlatform: Platform = 'switch'): ParsedVariant {
  const text = String(title || '');
  const region = normalizeRegion(text);
  const regionCode = regionToCode(region);

  let edition = '标准版';
  if (/含\s*dlc|带\s*dlc|全\s*dlc|完整版|终极版|年度版|plus\s*expansion|complete\s*edition|\+\s*dlc|季票版/i.test(text)) {
    edition = '含DLC完整版';
  } else if (/典藏版|限定版|豪华收藏|collector|limited\s*edition|特装版/i.test(text)) {
    edition = '典藏版';
  }

  let cardType: CardType;
  if (/钥匙卡|game[\s-]*key\s*card|game[\s-]*key|key\s*card|\blp-[a-z0-9-]+/i.test(text)) {
    cardType = 'key_card';
  } else if (/双版本|双兼容|ns1\s*[+/&]\s*ns2|switch\s*2\s*edition|switch2\s*edition|\bln-[a-z0-9-]+/i.test(text)) {
    cardType = 'ns2_hybrid';
  } else if (/switch\s*2|switch2|\bns2\b|\blb-[a-z0-9-]+/i.test(text)) {
    cardType = 'ns2_full';
  } else {
    cardType = fallbackPlatform === 'switch2' ? 'ns2_full' : 'ns1';
  }

  const isLooseCart = /裸卡|无盒|仅卡带|单卡无盒|散卡/i.test(text);

  return {
    region,
    regionCode,
    edition,
    cardType,
    isLooseCart,
  };
}

export function cardTypeLabel(cardType?: CardType | null): string {
  switch (cardType) {
    case 'key_card':
      return 'Switch 2 钥匙卡';
    case 'ns2_full':
      return 'Switch 2 完整卡带';
    case 'ns2_hybrid':
      return 'Switch 2 双兼容卡带';
    case 'ns1':
    default:
      return 'Switch 1 实体卡带';
  }
}

export function cardTypeShortLabel(cardType?: CardType | null): string {
  switch (cardType) {
    case 'key_card':
      return 'Switch 2 钥匙卡';
    case 'ns2_full':
      return 'Switch 2 完整卡带';
    case 'ns2_hybrid':
      return 'Switch 2 双兼容';
    case 'ns1':
    default:
      return 'Switch 1 实体卡带';
  }
}

export function cardTypePrefix(cardType?: CardType | null): string {
  switch (cardType) {
    case 'key_card':
      return 'LP-H';
    case 'ns2_full':
      return 'LB-H';
    case 'ns2_hybrid':
      return 'LN-H';
    case 'ns1':
    default:
      return 'LA-H';
  }
}

export function defaultCardTypeForPlatform(platform?: Platform | null): CardType {
  return platform === 'switch2' ? 'ns2_full' : 'ns1';
}

export function formatVariantLabel(region?: string | null, edition?: string | null, cardType?: CardType | null): string {
  const parts: string[] = [];
  if (region && region !== '未标注') parts.push(region);
  if (edition && edition !== '标准版') parts.push(edition);
  if (cardType === 'key_card') parts.push('Switch 2 钥匙卡');
  else if (cardType === 'ns2_hybrid') parts.push('Switch 2 双兼容卡带');
  else if (cardType === 'ns2_full') parts.push('Switch 2 完整卡带');
  if (parts.length === 0) return region || '标准版';
  return parts.join(' · ');
}
