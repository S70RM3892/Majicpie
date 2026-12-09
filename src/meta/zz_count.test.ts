import { it } from 'vitest';
import { ACHIEVEMENTS } from './achievements';
import { SKINS } from './skins';
it('count', () => { console.log('ACH', ACHIEVEMENTS.length, 'SKINS', SKINS.length, JSON.stringify(SKINS.reduce((a: Record<string, number>, s) => ((a[s.unlock.k] = (a[s.unlock.k] ?? 0) + 1), a), {}))); });
