/**
 * Format monetary amounts stored in Millions of Euros (M€) into clean M€ or Md€ strings.
 */
export function formatMillions(amountM: number, showSign = false): string {
  const abs = Math.abs(amountM);
  const sign = amountM < 0 ? '-' : showSign && amountM > 0 ? '+' : '';
  if (abs >= 1000) {
    const md = (abs / 1000).toFixed(2).replace('.', ',');
    return `${sign}${md} Md€`;
  }
  const m = abs.toFixed(1).replace('.', ',');
  return `${sign}${m} M€`;
}
