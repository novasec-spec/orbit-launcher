/**
 * Small, safe arithmetic evaluator for the search bar (no eval).
 * Supports + - * / % ^, parentheses, decimals, unary minus,
 * "x" as multiply and a trailing "%" (percent of 1).
 */
type Tok = { t: 'num'; v: number } | { t: 'op'; v: string } | { t: 'lp' } | { t: 'rp' };

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3, 'neg': 4 };

function tokenize(src: string): Tok[] | null {
  const s = src.replace(/\s+/g, '').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/,/g, '');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const v = Number(s.slice(i, j));
      if (Number.isNaN(v)) return null;
      out.push({ t: 'num', v });
      i = j;
    } else if ('+-*/%^'.includes(c)) {
      const prev = out[out.length - 1];
      const unary = c === '-' && (!prev || prev.t === 'op' || prev.t === 'lp');
      out.push({ t: 'op', v: unary ? 'neg' : c });
      i++;
    } else if (c === '(') {
      out.push({ t: 'lp' });
      i++;
    } else if (c === ')') {
      out.push({ t: 'rp' });
      i++;
    } else return null;
  }
  return out;
}

export function evaluate(src: string): number | null {
  if (!/[0-9]/.test(src) || !/[-+*/x×÷^%()]/i.test(src)) return null;
  const toks = tokenize(src);
  if (!toks || toks.length === 0) return null;
  const output: Tok[] = [];
  const ops: Tok[] = [];
  for (const tk of toks) {
    if (tk.t === 'num') output.push(tk);
    else if (tk.t === 'op') {
      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top.t !== 'op') break;
        const right = tk.v === '^' || tk.v === 'neg';
        if (PREC[top.v] > PREC[tk.v] || (!right && PREC[top.v] === PREC[tk.v])) output.push(ops.pop()!);
        else break;
      }
      ops.push(tk);
    } else if (tk.t === 'lp') ops.push(tk);
    else {
      while (ops.length && ops[ops.length - 1].t !== 'lp') output.push(ops.pop()!);
      if (!ops.length) return null;
      ops.pop();
    }
  }
  while (ops.length) {
    const o = ops.pop()!;
    if (o.t === 'lp') return null;
    output.push(o);
  }
  const st: number[] = [];
  for (const tk of output) {
    if (tk.t === 'num') st.push(tk.v);
    else if (tk.t === 'op') {
      if (tk.v === 'neg') {
        if (!st.length) return null;
        st.push(-st.pop()!);
        continue;
      }
      // trailing percent: "50%" means 0.5
      if (tk.v === '%' && st.length === 1) {
        st.push(st.pop()! / 100);
        continue;
      }
      const b = st.pop();
      const a = st.pop();
      if (a === undefined || b === undefined) return null;
      switch (tk.v) {
        case '+': st.push(a + b); break;
        case '-': st.push(a - b); break;
        case '*': st.push(a * b); break;
        case '/': st.push(a / b); break;
        case '%': st.push(a % b); break;
        case '^': st.push(Math.pow(a, b)); break;
      }
    }
  }
  if (st.length !== 1 || !Number.isFinite(st[0])) return null;
  return Math.round(st[0] * 1e10) / 1e10;
}
