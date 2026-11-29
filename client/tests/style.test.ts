import { describe, it, expect } from 'vitest';
import { createStyler } from '../src/logic/style';

/** A fixed sequence of "random" numbers. */
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('createStyler: same meaning, different words', () => {
  it('never says a sentence the same way twice in a row', () => {
    const vary = createStyler(() => 0);        // always the first allowed choice
    const said = [1, 2, 3, 4].map(() => vary('Sahi hai?'));
    for (let i = 1; i < said.length; i++) expect(said[i]).not.toBe(said[i - 1]);
    expect(said.every((s) => ['Sahi hai?', 'Sab sahi hai?', 'Theek hai na?'].includes(s))).toBe(true);
  });

  it('keeps the values in the sentence', () => {
    const vary = createStyler(seq(0.99));
    expect(vary('Gaon Belha suna, sahi hai?')).toBe('Maine Gaon Belha suna, sahi?');
    expect(vary('BP 140 by 90 kar diya.')).toMatch(/BP 140 by 90/);
    expect(vary('Theek hai, Sunita ji, Rampur.')).toMatch(/, Sunita ji, Rampur\.$/);
  });

  it('works sentence by sentence and leaves unknown sentences alone', () => {
    const vary = createStyler(seq(0.99));
    expect(vary('Dhyan dein: Hb 6.5 bahut kam hai. Aaj hi ANM ya PHC ko refer karein. Sahi hai?'))
      .toBe('Dhyan dein: Hb 6.5 bahut kam hai. Aaj hi ANM ya PHC ko refer karein. Theek hai na?');
  });

  it('does not split on the dot inside a number', () => {
    const vary = createStyler(() => 0);
    expect(vary('Hb 9.5 kar diya.')).toBe('Hb 9.5 kar diya.');
  });

  it('specific sentences win over general patterns', () => {
    const vary = createStyler(seq(0.5));
    expect(['Pichla badlav wapas kar diya.', 'Wapas kar diya.', 'Pehle jaisa kar diya.'])
      .toContain(vary('Pichla badlav wapas kar diya.'));
    expect(['Sab clear kar diya.', 'Sab hata diya.', 'Form khaali kar diya.']).toContain(vary('Sab clear kar diya.'));
  });

  it('never invents a submit', () => {
    const vary = createStyler();
    for (let i = 0; i < 20; i++) expect(vary('Theek hai. Form bhar diya. Check karke Submit dabaayein.')).toMatch(/Submit dabaayein\.$/);
  });
});
