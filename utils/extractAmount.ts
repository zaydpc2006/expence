export type ScanType = 'receipt' | 'bill' | 'income';

const ignoredTitleLine = /^(?:receipt|invoice|tax invoice|sales receipt|copy|original|thank you|welcome|cashier|terminal|date|time|tel|phone|vat|tax|subtotal|total|amount due|balance due|www\.|https?:\/\/)/i;

export function extractTitle(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').replace(/[|*_]+/g, '').trim())
    .filter(Boolean);

  for (const line of lines.slice(0, 10)) {
    if (line.length < 2 || line.length > 64 || ignoredTitleLine.test(line)) continue;
    if (/^\d[\d\s/.:,-]*$/.test(line) || /^[\W\d]+$/.test(line)) continue;
    if (/\b(?:street|road|avenue|phone|tel|fax)\b/i.test(line)) continue;
    return line;
  }

  return null;
}

const preferredTerms: Record<ScanType, RegExp[]> = {
  receipt: [/grand\s+total/i, /amount\s+due/i, /total\s+due/i, /total\s+amount/i, /montant\s+(?:total|à\s+payer)/i, /total\s+ttc/i, /\btotal\b/i],
  bill: [/amount\s+due/i, /balance\s+due/i, /total\s+due/i, /amount\s+payable/i, /total\s+payable/i, /montant\s+(?:à\s+payer|dû)/i, /solde\s+à\s+payer/i, /\btotal\b/i],
  income: [/net\s+(?:pay|salary|income)/i, /take[ -]?home/i, /salaire\s+net/i, /net\s+à\s+payer/i, /salary/i, /earnings/i, /gross\s+pay/i, /\btotal\b/i],
};

const moneyPattern = /(?:[$€£]\s*)?\d{1,3}(?:[,.\s]\d{3})*(?:[.,]\d{2})?|(?:[$€£]\s*)?\d+(?:[.,]\d{2})?/g;

function normalizeAmount(value: string): string | null {
  let amount = value.replace(/[$€£\s]/g, '');
  const lastComma = amount.lastIndexOf(',');
  const lastDot = amount.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    const decimalSeparator = lastComma > lastDot ? ',' : '.';
    const groupingSeparator = decimalSeparator === ',' ? '.' : ',';
    amount = amount.split(groupingSeparator).join('');
    if (decimalSeparator === ',') amount = amount.replace(',', '.');
  } else if (lastComma >= 0) {
    amount = /,\d{2}$/.test(amount) ? amount.replace(',', '.') : amount.replace(/,/g, '');
  } else if (lastDot >= 0 && !/\.\d{2}$/.test(amount)) {
    amount = amount.replace(/\./g, '');
  }

  const parsed = Number(amount);
  return Number.isFinite(parsed) && parsed > 0 ? parsed.toFixed(2) : null;
}

function amountsIn(line: string): string[] {
  return [...line.matchAll(moneyPattern)]
    .map((match) => normalizeAmount(match[0]))
    .filter((amount): amount is string => amount !== null);
}

export function extractAmount(text: string, type: ScanType): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  for (const term of preferredTerms[type]) {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      if (!term.test(lines[index])) continue;
      const lineAmounts = amountsIn(lines[index]);
      if (lineAmounts.length) return lineAmounts[lineAmounts.length - 1];

      const nextAmounts = amountsIn(lines[index + 1] ?? '');
      if (nextAmounts.length) return nextAmounts[nextAmounts.length - 1];
    }
  }

  const allAmounts = lines.flatMap(amountsIn);
  return allAmounts.length ? allAmounts[allAmounts.length - 1] : null;
}
