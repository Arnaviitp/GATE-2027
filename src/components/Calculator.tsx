import React, { useState } from 'react';
import { Calculator as CalcIcon, Check, Copy, Delete, X } from 'lucide-react';

interface CalculatorProps {
  open: boolean;
  onClose: () => void;
  canPasteNat?: boolean;
  onPasteNat?: (val: string) => void;
}

type Token =
  | { type: 'num'; val: number }
  | { type: 'id'; val: string }
  | { type: 'op'; val: string }
  | { type: 'paren'; val: '(' | ')' };

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      if ((expr[i] === 'e' || expr[i] === 'E') && /[0-9+-]/.test(expr[i + 1] || '')) {
        numStr += expr[i++];
        if (expr[i] === '+' || expr[i] === '-') numStr += expr[i++];
        while (i < expr.length && /[0-9]/.test(expr[i])) numStr += expr[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Invalid number');
      tokens.push({ type: 'num', val });
      continue;
    }
    if (/[a-zA-Zπ]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z0-9_π]/.test(expr[i])) id += expr[i++];
      tokens.push({ type: 'id', val: id });
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', val: ch });
      i++;
      continue;
    }
    if ('+-*/^!'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    if (ch === '×') {
      tokens.push({ type: 'op', val: '*' });
      i++;
      continue;
    }
    if (ch === '÷') {
      tokens.push({ type: 'op', val: '/' });
      i++;
      continue;
    }
    throw new Error(`Unexpected char: ${ch}`);
  }
  return tokens;
}

function evaluateExpression(expr: string, degMode: boolean, ansVal: number): number {
  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (x: number) => (degMode ? (x * Math.PI) / 180 : x);

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; val: string }).val.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; val: string }).val;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek()?.type === 'op' && ((peek() as { type: 'op'; val: string }).val === '*' || (peek() as { type: 'op'; val: string }).val === '/')) {
      const op = (consume() as { type: 'op'; val: string }).val;
      const right = parsePower();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as { type: 'op'; val: string }).val === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op') {
      const op = (peek() as { type: 'op'; val: string }).val;
      if (op === '+') {
        consume();
        return parseUnary();
      }
      if (op === '-') {
        consume();
        return -parseUnary();
      }
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; val: string }).val === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  }

  function parsePrimary(): number {
    const t = peek();
    if (!t) throw new Error('Unexpected end');

    if (t.type === 'num') {
      consume();
      return t.val;
    }

    if (t.type === 'paren' && t.val === '(') {
      consume();
      const val = parseExpr();
      const close = consume();
      if (!close || close.type !== 'paren' || close.val !== ')') {
        throw new Error('Missing )');
      }
      return val;
    }

    if (t.type === 'id') {
      consume();
      const name = t.val.toLowerCase();
      if (name === 'pi' || t.val === 'π') return Math.PI;
      if (name === 'e') return Math.E;
      if (name === 'ans') return ansVal;

      // Function call
      const next = peek();
      if (!next || next.type !== 'paren' || next.val !== '(') {
        throw new Error(`Unknown symbol ${t.val}`);
      }
      consume();
      const arg = parseExpr();
      const close = consume();
      if (!close || close.type !== 'paren' || close.val !== ')') {
        throw new Error('Missing )');
      }
      switch (name) {
        case 'sqrt':
          return Math.sqrt(arg);
        case 'ln':
          return Math.log(arg);
        case 'log':
        case 'log10':
          return Math.log10(arg);
        case 'log2':
          return Math.log2(arg);
        case 'exp':
          return Math.exp(arg);
        case 'sin':
          return Math.sin(toRad(arg));
        case 'cos':
          return Math.cos(toRad(arg));
        case 'tan':
          return Math.tan(toRad(arg));
        case 'abs':
          return Math.abs(arg);
        default:
          throw new Error(`Unknown fn ${t.val}`);
      }
    }

    throw new Error('Syntax error');
  }

  const res = parseExpr();
  if (pos < tokens.length) throw new Error('Unexpected token');
  return res;
}

export const Calculator: React.FC<CalculatorProps> = ({
  open,
  onClose,
  canPasteNat,
  onPasteNat,
}) => {
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState<string>('0');
  const [ans, setAns] = useState<number>(0);
  const [degMode, setDegMode] = useState(true);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const append = (s: string) => {
    setExpr((prev) => prev + s);
  };

  const evaluate = () => {
    if (!expr.trim()) return;
    try {
      const val = evaluateExpression(expr, degMode, ans);
      if (!Number.isFinite(val)) {
        setResult('Error');
        return;
      }
      const rounded = Math.abs(val) < 1e-12 ? 0 : Number(val.toPrecision(10));
      const str = String(rounded);
      setResult(str);
      setAns(rounded);
    } catch {
      setResult('Syntax Error');
    }
  };

  const handleClear = () => {
    setExpr('');
    setResult('0');
  };

  const handleBackspace = () => {
    setExpr((prev) => prev.slice(0, -1));
  };

  const handleCopyOrPaste = () => {
    if (result === 'Error' || result === 'Syntax Error') return;
    if (canPasteNat && onPasteNat) {
      onPasteNat(result);
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(result).catch(() => {});
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  const keys = [
    ['sin(', 'cos(', 'tan(', 'log(', 'ln('],
    ['sqrt(', 'log2(', 'exp(', '(', ')'],
    ['7', '8', '9', '/', '^'],
    ['4', '5', '6', '*', '!'],
    ['1', '2', '3', '-', 'π'],
    ['0', '.', 'ANS', '+', '='],
  ];

  return (
    <div className="calc-popover fade-in" role="dialog" aria-label="GATE Virtual Scientific Calculator">
      <div className="calc-head">
        <span className="calc-title">
          <CalcIcon size={15} /> GATE Virtual Calculator
        </span>
        <div className="calc-head-actions">
          <button
            type="button"
            className="calc-deg-btn"
            onClick={() => setDegMode((d) => !d)}
            title="Toggle Degrees / Radians"
          >
            {degMode ? 'DEG' : 'RAD'}
          </button>
          <button type="button" className="calc-close-btn" onClick={onClose} aria-label="Close calculator">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="calc-screen">
        <input
          type="text"
          className="calc-expr-input"
          value={expr}
          placeholder="Type expression e.g. 2^10 * log2(64)"
          onChange={(e) => setExpr(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              evaluate();
            }
          }}
        />
        <div className="calc-res-row">
          <span className="calc-res-val">{result}</span>
          <button type="button" className="calc-paste-btn" onClick={handleCopyOrPaste}>
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{canPasteNat ? 'Use in NAT' : 'Copy'}</span>
          </button>
        </div>
      </div>

      <div className="calc-ctrl-row">
        <button type="button" className="calc-key key-warn" onClick={handleClear}>
          AC
        </button>
        <button type="button" className="calc-key key-muted" onClick={handleBackspace}>
          <Delete size={14} /> Back
        </button>
        <button type="button" className="calc-key key-muted" onClick={() => append('e')}>
          e
        </button>
      </div>

      <div className="calc-grid">
        {keys.flat().map((k) => (
          <button
            key={k}
            type="button"
            className={`calc-key ${k === '=' ? 'key-eq' : /^[0-9.]$/.test(k) ? 'key-num' : 'key-fn'}`}
            onClick={() => {
              if (k === '=') evaluate();
              else append(k);
            }}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
};
