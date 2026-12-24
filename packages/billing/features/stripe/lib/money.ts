/**
 * Money as Stripe counts it: whole numbers of a currency's smallest unit, which for most is a
 * hundredth. The rest are those its documentation lists (docs.stripe.com/currencies): the Icelandic
 * króna and the Ugandan shilling have no cents, and Stripe counts them in hundredths all the same.
 */
const WHOLE = new Set(
  "bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf".split(" "),
);
const THOUSANDTHS = new Set("bhd jod kwd omr tnd".split(" "));

/** How many of Stripe's units make one of a currency (`usd`). */
const unitsIn = (currency: string): number =>
  WHOLE.has(currency) ? 1 : THOUSANDTHS.has(currency) ? 1000 : 100;

/** An amount Stripe says, in the currency's main unit. */
export const mainOf = (units: number, currency: string): number => units / unitsIn(currency);

/** A price in Stripe's units, rounded up to what it charges: thousandths go by tens. */
export const unitsOf = (price: number, currency: string): number => {
  const units = unitsIn(currency);
  const step = units === 1000 ? 10 : 1;
  return Math.ceil(price * units / step) * step;
};
