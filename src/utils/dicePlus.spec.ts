import { describe, it, expect } from 'vitest';
import { ROLL_AS_MAX_LENGTH, rollAsName } from './dicePlus';

describe('dicePlus.ts', () => {
    describe('rollAsName', () => {
        it('prefers the on-map token name so numbered siblings stay apart', () => {
            expect(rollAsName('Goblin 2', 'Goblin')).toBe('Goblin 2');
        });

        it('falls back to the stat block name when the token is unnamed', () => {
            expect(rollAsName('', undefined, 'Goblin Boss')).toBe('Goblin Boss');
        });

        it('skips missing candidates instead of returning a blank name', () => {
            expect(rollAsName(undefined, null, 'Assassin')).toBe('Assassin');
        });

        it('returns undefined when nothing usable is supplied', () => {
            expect(rollAsName(undefined, null)).toBeUndefined();
            expect(rollAsName('', '   ')).toBeUndefined();
        });

        it('strips 5e.tools markup from stat block names', () => {
            expect(rollAsName(undefined, '{@i Goblin} Boss')).toBe('Goblin Boss');
            expect(rollAsName('{@creature goblin|MM}')).toBe('goblin');
        });

        it('collapses whitespace left behind by markup', () => {
            expect(rollAsName('Ancient   Red    Dragon')).toBe('Ancient Red Dragon');
            expect(rollAsName(' {@i Zariel}  ')).toBe('Zariel');
        });

        it('caps the name at the length Dice+ allows', () => {
            const long = 'Ancient Red Dragon (Innate Spellcasting Variant)';
            const result = rollAsName(long)!;
            expect(result.length).toBeLessThanOrEqual(ROLL_AS_MAX_LENGTH);
            // Cut at the cap, then the trailing space the cut left behind goes.
            expect(result).toBe(long.slice(0, ROLL_AS_MAX_LENGTH).trim());
            expect(long.startsWith(result)).toBe(true);
            expect(long.length).toBeGreaterThan(ROLL_AS_MAX_LENGTH);
        });

        it('leaves a name at exactly the cap untouched', () => {
            const exact = 'x'.repeat(ROLL_AS_MAX_LENGTH);
            expect(rollAsName(exact)).toBe(exact);
        });
    });
});
