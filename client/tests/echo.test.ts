import { describe, it, expect } from 'vitest';
import { isEcho, stripEcho } from '../src/logic/echo';

const Q = 'Gaon kaunsa hai? Rampur, Ramnagar, Belha, Sirsa ya Dhanpur?';

describe('echo of the question (barge-in)', () => {
  it('the question heard back in Devanagari or Roman is echo', () => {
    expect(isEcho('गांव कौन सा है', Q)).toBe(true);
    expect(isEcho('गांव कौन सा है रामपुर रामनगर', Q)).toBe(true);
    expect(isEcho('gaon kaunsa hai', Q)).toBe(true);
  });

  it('words that are not in the question are the user', () => {
    expect(isEcho('सात महीने', Q)).toBe(false);
    expect(isEcho('chaar', Q)).toBe(false);
    expect(isEcho('BP ek sau tees', 'Hb kitna hai?')).toBe(false);
  });

  it('nothing heard is not echo', () => {
    expect(isEcho('', Q)).toBe(false);
  });

  it('strips the echo and keeps the answer said after it', () => {
    expect(stripEcho('गांव कौन सा है रामपुर रामनगर बेलहा सिरसा या धनपुर रामपुर', Q)).toBe('रामपुर');
    expect(stripEcho('गांव कौन सा है चार महीने', Q)).toBe('चार महीने');
  });

  it('only echo leaves nothing (listen again)', () => {
    expect(stripEcho('गांव कौन सा है', Q)).toBe('');
  });

  it('an answer with no echo is kept', () => {
    expect(stripEcho('सात महीने', 'Kitne mahine ka garbh hai?')).toBe('सात महीने');
  });
});
