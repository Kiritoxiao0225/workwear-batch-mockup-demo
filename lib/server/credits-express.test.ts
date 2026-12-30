import { describe, expect, it } from 'vitest';
import {
  ceilingMicroCents,
  expressMicroCents,
  expressPriceSnapshot,
  microToCents,
  type PriceSnapshot,
} from './credits';

const sampleSnapshot: PriceSnapshot = {
  takenAt: '2026-12-30T00:00:00.000Z',
  unit: 'micro_cents',
  rounding: 'ceil_at_settlement',
  prices: [
    { action: 'analyze', costMicroCents: 10000, multiplierMilli: 2000, userMicroCents: 20000 },
    { action: 'generate', costMicroCents: 17000, multiplierMilli: 2000, userMicroCents: 34000 },
    { action: 'enhance', costMicroCents: 600, multiplierMilli: 2000, userMicroCents: 1200 },
    { action: 'cutout', costMicroCents: 14200, multiplierMilli: 2000, userMicroCents: 28400 },
    { action: 'recognize', costMicroCents: 4000, multiplierMilli: 2000, userMicroCents: 8000 },
  ],
};

describe('express channel pricing (1.5x)', () => {
  it('scales generate micro-cents by 1.5 with exact integer ceiling', () => {
    expect(expressMicroCents(34000)).toBe(51000);
    expect(expressMicroCents(1001)).toBe(1502);
    expect(expressMicroCents(0)).toBe(0);
  });

  it('scales only generate inside expressPriceSnapshot while keeping other actions unchanged', () => {
    const express = expressPriceSnapshot(sampleSnapshot);
    expect(express.prices.find(p => p.action === 'generate')?.userMicroCents).toBe(51000);
    expect(express.prices.find(p => p.action === 'cutout')?.userMicroCents).toBe(28400);
    expect(express.prices.find(p => p.action === 'enhance')?.userMicroCents).toBe(1200);
    expect(express.prices.find(p => p.action === 'analyze')?.userMicroCents).toBe(20000);
    // Does not mutate the original snapshot
    expect(sampleSnapshot.prices.find(p => p.action === 'generate')?.userMicroCents).toBe(34000);
  });

  it('computes standard vs express production ceilings consistently (transparent and opaque)', () => {
    const standardCeiling = ceilingMicroCents(sampleSnapshot, { route: 'generate', wallet: 'standard' });
    const expressCeiling = ceilingMicroCents(sampleSnapshot, { route: 'generate', wallet: 'express' });
    expect(standardCeiling).toBe(34000 + 28400);
    expect(expressCeiling).toBe(51000 + 28400);
    expect(microToCents(standardCeiling)).toBe(63);
    expect(microToCents(expressCeiling)).toBe(80);
    // Opaque jobs never invoke cutout, so they do not hold cutout ceiling
    const standardOpaque = ceilingMicroCents(sampleSnapshot, { route: 'generate', wallet: 'standard', transparentBackground: false });
    const expressOpaque = ceilingMicroCents(sampleSnapshot, { route: 'generate', wallet: 'express', transparentBackground: false });
    expect(microToCents(standardOpaque)).toBe(34);
    expect(microToCents(expressOpaque)).toBe(51);
    expect(ceilingMicroCents(sampleSnapshot, { route: 'reuse', transparentBackground: false })).toBe(0);
    // Passing an already-scaled express snapshot without wallet gives the exact same ceiling
    expect(ceilingMicroCents(expressPriceSnapshot(sampleSnapshot), { route: 'generate' })).toBe(expressCeiling);
    expect(ceilingMicroCents(expressPriceSnapshot(sampleSnapshot), { route: 'generate', transparentBackground: false })).toBe(expressOpaque);
  });
});
