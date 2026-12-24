import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultCardTypeForPlatform,
  formatVariantLabel,
  normalizeRegion,
  parseListingVariant,
  regionToCode,
} from '../packages/shared/src/variant.ts';

test('parseListingVariant detects every supported region', () => {
  const cases: { title: string; region: string; code: string }[] = [
    { title: '塞尔达传说 王国之泪 港版 中文 现货', region: '港版', code: 'HK' },
    { title: 'スプラトゥーン3 日版 新品', region: '日版', code: 'JP' },
    { title: 'Metroid Dread US Version 美版', region: '美版', code: 'US' },
    { title: 'FIFA 23 欧版 全区中文', region: '欧版', code: 'EU' },
    { title: '马力欧卡丁车8 国行 腾讯代理', region: '国行', code: 'CN' },
  ];
  for (const entry of cases) {
    const parsed = parseListingVariant(entry.title);
    assert.equal(parsed.region, entry.region, entry.title);
    assert.equal(parsed.regionCode, entry.code, entry.title);
  }
  assert.equal(parseListingVariant('Switch 游戏卡带 全新').region, undefined);
  assert.equal(parseListingVariant('Switch 游戏卡带 全新').regionCode, 'UNKNOWN');
});

test('parseListingVariant separates editions', () => {
  assert.equal(parseListingVariant('怪兽猎人 崛起 含DLC完整版 港版').edition, '含DLC完整版');
  assert.equal(parseListingVariant('塞尔达 王国之泪 + 季票版 港版').edition, '含DLC完整版');
  assert.equal(parseListingVariant('宝可梦 朱 典藏版 港版').edition, '典藏版');
  assert.equal(parseListingVariant('宝可梦 紫 Collector Edition 美版').edition, '典藏版');
  assert.equal(parseListingVariant('宝可梦 盾 标准版 日版').edition, '标准版');
});

test('parseListingVariant separates card types including Switch 2 key cards', () => {
  assert.equal(parseListingVariant('超级马力欧 奥德赛 港版').cardType, 'ns1');
  assert.equal(parseListingVariant('马力欧赛车世界 Switch 2 港版').cardType, 'ns2_full');
  assert.equal(parseListingVariant('塞尔达传说 王国之泪 Switch 2 Edition 双兼容 港版').cardType, 'ns2_hybrid');
  assert.equal(parseListingVariant('街霸6 港版 钥匙卡 Game-Key Card').cardType, 'key_card');
  assert.equal(parseListingVariant('生化危机 LP-H-1234 港版').cardType, 'key_card');
  assert.equal(parseListingVariant('马力欧 惊奇 LN-H-7788 港版').cardType, 'ns2_hybrid');
  assert.equal(parseListingVariant('Metroid Dread LB-H-0001 港版').cardType, 'ns2_full');
  // A Switch 2 platform fallback never downgrades an explicit Switch 1 key card title.
  assert.equal(parseListingVariant('塞尔达传说 王国之泪 港版', 'switch2').cardType, 'ns2_full');
  assert.equal(parseListingVariant('无名小游戏 港版').cardType, 'ns1');
});

test('parseListingVariant flags loose cartridges', () => {
  assert.equal(parseListingVariant('塞尔达 王国之泪 裸卡 无盒 港版').isLooseCart, true);
  assert.equal(parseListingVariant('塞尔达 王国之泪 二手 仅卡带 港版').isLooseCart, true);
  assert.equal(parseListingVariant('塞尔达 王国之泪 全新未拆 港版').isLooseCart, false);
});

test('region helpers normalise and format labels', () => {
  assert.equal(normalizeRegion('香港行货'), '港版');
  assert.equal(normalizeRegion('北美版'), '美版');
  assert.equal(normalizeRegion(''), undefined);
  assert.equal(regionToCode('日版'), 'JP');
  assert.equal(regionToCode(undefined), 'UNKNOWN');
  assert.equal(formatVariantLabel('港版', '标准版', 'ns1'), '港版');
  assert.equal(
    formatVariantLabel('港版', '含DLC完整版', 'key_card'),
    '港版 · 含DLC完整版 · Switch 2 钥匙卡',
  );
  assert.equal(defaultCardTypeForPlatform('switch2'), 'ns2_full');
  assert.equal(defaultCardTypeForPlatform('switch'), 'ns1');
});
