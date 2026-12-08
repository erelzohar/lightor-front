/**
 * LT-395: each business prices in its own currency. The AI picks it from the
 * business's country when it builds the site and the owner can change it in
 * Settings; configs from before it are in shekels.
 */
export const CURRENCIES = ['ILS', 'USD', 'CAD', 'EUR', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const DEFAULT_CURRENCY: Currency = 'ILS';

// LT-760 (the product owner, 2026-12-08): a Canadian dollar is a plain "$", as Canadians write it, never "CA$".
const SYMBOL: Record<Currency, string> = { ILS: '₪', USD: '$', CAD: '$', EUR: '€', GBP: '£' };

export const currencyOf = (raw: unknown): Currency => {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return (CURRENCIES as readonly string[]).includes(code) ? (code as Currency) : DEFAULT_CURRENCY;
};

/** The sign a price of this currency (or none: shekels) is written with. */
export const currencySymbol = (currency?: unknown): string => SYMBOL[currencyOf(currency)];

/**
 * Prices arrive as free strings ('70', '100 ₪', 'from 20'): the sign goes in
 * front of a plain number only, anything else stays as the owner wrote it.
 */
export const formatPrice = (price: string | undefined, currency?: unknown): string => {
  const p = price?.trim() ?? '';
  if (!p) return '';
  return /^\d+(\.\d+)?$/.test(p) ? `${currencySymbol(currency)}${p}` : p;
};
