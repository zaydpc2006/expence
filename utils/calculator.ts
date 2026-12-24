export type Operator = '+' | '−' | '×' | '÷';
export type CalculatorState = {
  entry: string; stored: number | null; operator: Operator | null;
  waiting: boolean; evaluated: boolean; repeat: { operator: Operator; operand: number } | null; error: boolean;
};
export const initialCalculator: CalculatorState = { entry: '0', stored: null, operator: null, waiting: false, evaluated: false, repeat: null, error: false };
const isOperator = (key: string): key is Operator => ['+', '−', '×', '÷'].includes(key);
function calculate(a: number, op: Operator, b: number) {
  if (op === '+') return a + b;
  if (op === '−') return a - b;
  if (op === '×') return a * b;
  return b === 0 ? NaN : a / b;
}
function formatted(value: number) { return String(Number(value.toPrecision(12))); }
function failure(): CalculatorState { return { ...initialCalculator, entry: 'Error', error: true }; }

export function setCalculatorEntry(state: CalculatorState, value: number): CalculatorState {
  if (!Number.isFinite(value)) return failure();
  return { ...(state.evaluated || state.error ? initialCalculator : state), entry: formatted(value), waiting: false, evaluated: false, repeat: null };
}

export function calculatorReducer(state: CalculatorState, key: string): CalculatorState {
  if (key === 'AC') return initialCalculator;
  if (state.error) return /^\d$|^\.$/.test(key) ? calculatorReducer(initialCalculator, key) : initialCalculator;
  if (key === 'CE') return { ...(state.evaluated ? initialCalculator : state), entry: '0', waiting: false, evaluated: false, repeat: null };
  if (key === '1/x' || key === 'x²' || key === '√x') {
    const value = Number(state.entry);
    return setCalculatorEntry(state, key === '1/x' ? (value === 0 ? NaN : 1 / value) : key === 'x²' ? value * value : Math.sqrt(value));
  }
  if (/^\d$|^\.$/.test(key)) {
    const fresh = state.waiting || state.evaluated;
    const base = state.evaluated ? initialCalculator : state;
    const entry = fresh ? '0' : state.entry;
    if (key === '.') return { ...base, entry: entry.includes('.') ? entry : entry + '.', waiting: false, evaluated: false };
    if (entry.replace(/[^\d]/g, '').length >= 12) return state;
    return { ...base, entry: entry === '0' ? key : entry === '-0' ? '-' + key : entry + key, waiting: false, evaluated: false };
  }
  if (isOperator(key)) {
    const result = state.stored !== null && state.operator && !state.waiting
      ? calculate(state.stored, state.operator, Number(state.entry)) : Number(state.entry);
    if (!Number.isFinite(result)) return failure();
    return { ...state, entry: formatted(result), stored: result, operator: key, waiting: true, evaluated: false, repeat: null };
  }
  if (key === '=') {
    const op = state.operator ?? (state.evaluated ? state.repeat?.operator : null);
    const left = state.stored ?? Number(state.entry);
    const right = state.operator ? Number(state.entry) : state.repeat?.operand;
    if (!op || right === undefined) return state;
    const result = calculate(left, op, right);
    if (!Number.isFinite(result)) return failure();
    return { ...initialCalculator, entry: formatted(result), evaluated: true, repeat: { operator: op, operand: right } };
  }
  if (key === '%') {
    const value = Number(state.entry);
    const result = state.stored !== null && (state.operator === '+' || state.operator === '−') ? state.stored * value / 100 : value / 100;
    return { ...state, entry: formatted(result), waiting: false, evaluated: false, repeat: null };
  }
  if (key === '±') {
    const entry = state.waiting ? '0' : state.entry;
    return { ...state, entry: entry.startsWith('-') ? entry.slice(1) : '-' + entry, waiting: false, evaluated: false };
  }
  if (key === '⌫') {
    if (state.waiting) return state;
    const next = state.entry.slice(0, -1);
    return { ...(state.evaluated ? initialCalculator : state), entry: next === '' || next === '-' || next.includes('e') ? '0' : next, evaluated: false };
  }
  return state;
}
