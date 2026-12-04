import { describe, expect, it } from 'vitest';

import { siteColor } from '../chartColors';

describe('siteColor', () => {
  it('输出 zrender emphasis 可解析的逗号分隔 HSL，且同名颜色稳定', () => {
    const color = siteColor('Alpha');

    expect(color).toMatch(/^hsl\(\d+(?:\.\d+)?, \d+%, \d+%\)$/);
    expect(siteColor('Alpha')).toBe(color);
  });

  it('同一站点明暗主题分别保持稳定', () => {
    expect(siteColor('Alpha', true)).toBe(siteColor('Alpha', true));
    expect(siteColor('Alpha', false)).toBe(siteColor('Alpha', false));
    expect(siteColor('Alpha', true)).not.toBe(siteColor('Alpha', false));
  });
});
