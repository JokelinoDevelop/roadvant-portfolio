import { isSupportedCurrency } from "@roadvant/shared/accessorials";

export type CurrencyOption = { code: string; name: string };

let supportedCurrencies: CurrencyOption[] | null = null;

/**
 * Every currency the API accepts for an amount (ISO 4217 with cents), with
 * its English name, sorted by code. Built once on first use: the runtime's
 * currency list does not change while the page is open.
 */
export function listSupportedCurrencies(): CurrencyOption[] {
  if (!supportedCurrencies) {
    const names = new Intl.DisplayNames("en", { type: "currency" });

    supportedCurrencies = Intl.supportedValuesOf("currency")
      .filter(isSupportedCurrency)
      .map((code) => ({ code, name: names.of(code) ?? code }));
  }

  return supportedCurrencies;
}
