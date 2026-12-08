import { describe, expect, it } from 'vitest';
import {
  CM_PER_IN, KG_PER_LB, KM_PER_MI, cmToUnit, displayWeight, formatDuration, kgToUnit, kmToUnit, paceToUnit, parseDecimal,
  parseDuration, sameWeight, unitToCm, unitToKg, unitToKm,
} from '@/lib/domain/units';

describe('weight conversion', () => {
  it('converts kg and lb with the exact factor', () => {
    expect(kgToUnit(100, 'lb')).toBeCloseTo(220.462, 3);
    expect(unitToKg(225, 'lb')).toBeCloseTo(225 * KG_PER_LB, 10);
    expect(kgToUnit(80, 'kg')).toBe(80);
  });
  it('round-trips without drift', () => {
    let kg = 102.5;
    for (let i = 0; i < 1000; i++) kg = unitToKg(kgToUnit(kg, 'lb'), 'lb');
    expect(kg).toBeCloseTo(102.5, 9);
  });
  it('displays rounded values only', () => {
    expect(displayWeight(unitToKg(135, 'lb'), 'lb')).toBe(135);
    expect(displayWeight(61.234, 'kg')).toBe(61.23);
  });
  it('treats weights equal to 0.01 kg as the same (no false records from conversion)', () => {
    expect(sameWeight(unitToKg(kgToUnit(100, 'lb'), 'lb'), 100)).toBe(true);
    expect(sameWeight(100, 100.02)).toBe(false);
  });
});

describe('distance and length conversion', () => {
  it('km ↔ miles', () => {
    expect(kmToUnit(KM_PER_MI, 'mi')).toBeCloseTo(1, 12);
    expect(unitToKm(26.2, 'mi')).toBeCloseTo(42.165, 3);
  });
  it('cm ↔ inches', () => {
    expect(cmToUnit(CM_PER_IN * 10, 'in')).toBeCloseTo(10, 12);
    expect(unitToCm(32, 'in')).toBeCloseTo(81.28, 10);
  });
  it('pace per km → per mile', () => {
    expect(paceToUnit(300, 'mi')).toBeCloseTo(300 * KM_PER_MI, 10);
  });
});

describe('parsing', () => {
  it('parses decimals with comma or dot', () => {
    expect(parseDecimal('62,5')).toBe(62.5);
    expect(parseDecimal('62.5')).toBe(62.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });
  it('parses durations', () => {
    expect(parseDuration('45')).toBe(2700);
    expect(parseDuration('25:30')).toBe(1530);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('1:75')).toBeNull();
    expect(formatDuration(3723)).toBe('1:02:03');
    expect(formatDuration(65)).toBe('1:05');
  });
});
