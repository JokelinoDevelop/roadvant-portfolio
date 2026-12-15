/** Rate inputs are ordinary money inputs: dollars with up to two decimals. */
export {
  centsToMoneyInput as centsToRateInput,
  MONEY_INPUT_PATTERN as RATE_INPUT_PATTERN,
  moneyInputToCents as rateInputToCents,
} from "@/lib/money";
