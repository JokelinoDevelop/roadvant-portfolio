/** What asking for a check-in does, for the question before it is sent. */
export function checkInConfirmation(loadNumber: string) {
  return `The driver of ${loadNumber} gets a question on their phone asking how the load is going, and answers once stopped.`;
}
