import { describe, expect, it } from 'vitest';
import { EXPORTER_PARTS, EXPORTER_SOURCE, exporterParts } from './guide';

const lines = (s: string) => s.split(/\r?\n/).filter((l) => l.trim());

describe('exporter script and its explanations', () => {
  it('has no comments in the script (the explanations sit beside it)', () => {
    expect(EXPORTER_SOURCE).not.toMatch(/^\s*#/m);
    expect(EXPORTER_SOURCE).not.toContain('<#');
  });

  it('finds every part, in order, starting on line 1', () => {
    const parts = exporterParts();
    expect(parts).toHaveLength(EXPORTER_PARTS.length);
    expect(parts[0].code.split('\n')[0]).toBe('& {');
    for (const [i, p] of parts.entries()) {
      expect(p.code.split('\n')[0].trim().startsWith(EXPORTER_PARTS[i].start), p.title).toBe(true);
      expect(p.title).toMatch(/^[A-Z][^A-Z]*$/);
      expect(p.text.length).toBeGreaterThan(20);
    }
  });

  it('covers the whole script: the parts put back together are the script, to its last line', () => {
    const parts = exporterParts();
    expect(parts.flatMap((p) => lines(p.code))).toEqual(lines(EXPORTER_SOURCE));
    expect(parts.at(-1)!.code.endsWith('}')).toBe(true);
  });

  it('fails when a start line is gone or out of order', () => {
    const without = EXPORTER_SOURCE.replace('function Find-HistoryUrl', 'function Find-Link');
    expect(() => exporterParts(without)).toThrow(/Finding your history link/);
    const reordered = [EXPORTER_PARTS[0], EXPORTER_PARTS[3], EXPORTER_PARTS[2]];
    expect(() => exporterParts(EXPORTER_SOURCE, reordered)).toThrow();
    expect(() => exporterParts(EXPORTER_SOURCE, EXPORTER_PARTS.slice(1))).toThrow(/line 1/);
  });
});
