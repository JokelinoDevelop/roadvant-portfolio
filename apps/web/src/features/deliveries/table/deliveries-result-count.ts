type ResultCountRange = {
  end: number;
  start: number;
  total: number;
};

/** The pagination footer's "Showing 1–10 of 42 loads" label. */
export function deliveriesResultCount({ end, start, total }: ResultCountRange) {
  if (total === 0) {
    return "0 loads";
  }

  if (start === 0) {
    return `0 of ${total} loads on this page`;
  }

  return `Showing ${start}–${end} of ${total} loads`;
}
