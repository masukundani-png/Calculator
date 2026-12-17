import { MathEngineError } from './decimalEngine.ts';

export interface FinanceOutput {
  title: string;
  primaryLabel: string;
  primaryValue: string;
  metrics: Array<{ label: string; value: string }>;
  assumptions: string[];
  series?: Array<{ label: string; balance: number; principal: number; interest: number }>;
}

const fmtMoney = (v: number) =>
  Number.isFinite(v)
    ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : 'Undefined';

const fmtPct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(4)}%` : 'Undefined');

export function calcSimpleInterest(principal: number, annualRatePct: number, years: number): FinanceOutput {
  if (principal < 0 || years < 0) throw new MathEngineError('Principal and time must be non-negative.');
  const r = annualRatePct / 100;
  const interest = principal * r * years;
  const total = principal + interest;
  return {
    title: 'Simple Interest',
    primaryLabel: 'Total Amount',
    primaryValue: fmtMoney(total),
    metrics: [
      { label: 'Principal', value: fmtMoney(principal) },
      { label: 'Interest earned', value: fmtMoney(interest) },
      { label: 'Annual rate', value: `${annualRatePct}%` },
      { label: 'Duration', value: `${years} years` },
    ],
    assumptions: ['No compounding; interest accrues strictly on initial principal (I = P·r·t).', 'Annual rate convention (ACT/365 simplified to exact years).'],
  };
}

export function calcCompoundInterest(
  principal: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear: number,
  contributionPerPeriod = 0,
): FinanceOutput {
  if (principal < 0 || years < 0 || compoundsPerYear <= 0) {
    throw new MathEngineError('Enter valid non-negative principal, years, and compounding frequency > 0.');
  }
  const r = annualRatePct / 100;
  const n = compoundsPerYear;
  const ratePerPeriod = r / n;
  const totalPeriods = n * years;
  const fvPrincipal = principal * Math.pow(1 + ratePerPeriod, totalPeriods);
  const fvContrib =
    contributionPerPeriod === 0
      ? 0
      : ratePerPeriod === 0
        ? contributionPerPeriod * totalPeriods
        : contributionPerPeriod * ((Math.pow(1 + ratePerPeriod, totalPeriods) - 1) / ratePerPeriod);
  const fv = fvPrincipal + fvContrib;
  const totalContrib = principal + contributionPerPeriod * totalPeriods;
  const totalInterest = fv - totalContrib;
  const ear = Math.pow(1 + ratePerPeriod, n) - 1;

  const series: FinanceOutput['series'] = [];
  const stepYears = Math.max(1, Math.ceil(years / 20));
  for (let y = 0; y <= years; y += stepYears) {
    const k = n * y;
    const bp = principal * Math.pow(1 + ratePerPeriod, k);
    const bc =
      contributionPerPeriod === 0
        ? 0
        : ratePerPeriod === 0
          ? contributionPerPeriod * k
          : contributionPerPeriod * ((Math.pow(1 + ratePerPeriod, k) - 1) / ratePerPeriod);
    const paid = principal + contributionPerPeriod * k;
    series.push({ label: `Y${y}`, balance: bp + bc, principal: paid, interest: bp + bc - paid });
  }
  if (series.length > 0 && series[series.length - 1].label !== `Y${years}`) {
    series.push({ label: `Y${years}`, balance: fv, principal: totalContrib, interest: totalInterest });
  }

  return {
    title: 'Compound Interest & Future Value',
    primaryLabel: 'Future Value',
    primaryValue: fmtMoney(fv),
    metrics: [
      { label: 'Total contributed', value: fmtMoney(totalContrib) },
      { label: 'Total interest', value: fmtMoney(totalInterest) },
      { label: 'Effective annual rate (EAR)', value: fmtPct(ear) },
      { label: 'Total periods', value: String(Math.round(totalPeriods)) },
    ],
    assumptions: [
      `Nominal annual rate compounded ${n} time${n === 1 ? '' : 's'} per year.`,
      'Recurring contributions occur at the end of each compounding period (ordinary timing).',
      'Constant interest rate with no taxes, fees, or inflation.',
    ],
    series,
  };
}

export function calcPresentValue(
  futureValue: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear: number,
): FinanceOutput {
  if (years < 0 || compoundsPerYear <= 0) throw new MathEngineError('Enter valid years and compounding frequency.');
  const r = annualRatePct / 100 / compoundsPerYear;
  const periods = years * compoundsPerYear;
  const pv = futureValue / Math.pow(1 + r, periods);
  return {
    title: 'Present Value',
    primaryLabel: 'Present Value',
    primaryValue: fmtMoney(pv),
    metrics: [
      { label: 'Future value', value: fmtMoney(futureValue) },
      { label: 'Total discount', value: fmtMoney(futureValue - pv) },
      { label: 'Discount factor', value: (1 / Math.pow(1 + r, periods)).toFixed(6) },
      { label: 'Effective annual rate', value: fmtPct(Math.pow(1 + r, compoundsPerYear) - 1) },
    ],
    assumptions: [
      `Discounted over ${periods} periods at ${(r * 100).toFixed(4)}% per period.`,
      'Single lump-sum cash flow received at the end of the horizon.',
    ],
  };
}

export function calcNpvIrr(discountRatePct: number, cashFlows: number[]): FinanceOutput {
  if (cashFlows.length < 2) throw new MathEngineError('Enter at least 2 cash flows (e.g. -10000, 3000, 4000, 5000).');
  const r = discountRatePct / 100;
  const npvAt = (rate: number) => cashFlows.reduce((sum, cf, t) => sum + cf / Math.pow(1 + rate, t), 0);
  const npv = npvAt(r);

  // Solve IRR via Newton-Raphson with bracketed bisection fallback
  let irr: number | null = null;
  let guess = 0.1;
  for (let i = 0; i < 100; i++) {
    let f = 0;
    let df = 0;
    for (let t = 0; t < cashFlows.length; t++) {
      const denom = Math.pow(1 + guess, t);
      f += cashFlows[t] / denom;
      if (t > 0) df -= (t * cashFlows[t]) / (denom * (1 + guess));
    }
    if (Math.abs(f) < 1e-10) {
      irr = guess;
      break;
    }
    if (Math.abs(df) < 1e-12) break;
    const next = guess - f / df;
    if (!Number.isFinite(next) || next <= -0.9999 || next > 100) break;
    guess = next;
  }

  if (irr === null) {
    // Scan [-0.95, 5] for a sign change
    let lo = -0.95;
    let fLo = npvAt(lo);
    for (let step = 1; step <= 200; step++) {
      const hi = -0.95 + (step * 5.95) / 200;
      const fHi = npvAt(hi);
      if (Number.isFinite(fLo) && Number.isFinite(fHi) && fLo * fHi <= 0) {
        let a = lo;
        let b = hi;
        for (let k = 0; k < 80; k++) {
          const m = (a + b) / 2;
          if (npvAt(a) * npvAt(m) <= 0) b = m;
          else a = m;
        }
        irr = (a + b) / 2;
        break;
      }
      lo = hi;
      fLo = fHi;
    }
  }

  const netCash = cashFlows.reduce((a, b) => a + b, 0);
  const initialOutflow = cashFlows[0] < 0 ? -cashFlows[0] : 0;
  const pi = initialOutflow > 0 ? (npv + initialOutflow) / initialOutflow : null;

  return {
    title: 'NPV & Internal Rate of Return',
    primaryLabel: 'Net Present Value',
    primaryValue: fmtMoney(npv),
    metrics: [
      { label: 'Internal rate of return (IRR)', value: irr !== null ? fmtPct(irr) : 'No real IRR in (-95%, 500%)' },
      { label: 'Undiscounted net cash flow', value: fmtMoney(netCash) },
      { label: 'Profitability index', value: pi !== null ? pi.toFixed(4) : 'N/A' },
      { label: 'Periods (t = 0…N)', value: String(cashFlows.length - 1) },
    ],
    assumptions: [
      'First cash flow occurs at t = 0; subsequent flows occur at equal-length period ends.',
      'IRR assumes intermediate positive cash flows are reinvested at the IRR.',
      'Non-conventional cash flows with multiple sign changes may yield multiple IRRs.',
    ],
  };
}

export function calcAnnuity(
  payment: number,
  annualRatePct: number,
  years: number,
  periodsPerYear: number,
  due: boolean,
): FinanceOutput {
  if (years <= 0 || periodsPerYear <= 0) throw new MathEngineError('Enter valid years and payment frequency.');
  const r = annualRatePct / 100 / periodsPerYear;
  const n = years * periodsPerYear;
  const timingFactor = due ? 1 + r : 1;
  const pv = r === 0 ? payment * n : payment * ((1 - Math.pow(1 + r, -n)) / r) * timingFactor;
  const fv = r === 0 ? payment * n : payment * ((Math.pow(1 + r, n) - 1) / r) * timingFactor;
  const totalPaid = payment * n;
  return {
    title: due ? 'Annuity Due' : 'Ordinary Annuity',
    primaryLabel: 'Present Value',
    primaryValue: fmtMoney(pv),
    metrics: [
      { label: 'Future value', value: fmtMoney(fv) },
      { label: 'Total payments', value: fmtMoney(totalPaid) },
      { label: 'Total periods', value: String(Math.round(n)) },
      { label: 'Rate per period', value: fmtPct(r) },
    ],
    assumptions: [
      `Payment timing: ${due ? 'beginning of each period (annuity due)' : 'end of each period (ordinary annuity)'}.`,
      `Compounding matches payment frequency (${periodsPerYear}/year).`,
    ],
  };
}

export function calcLoan(
  principal: number,
  annualRatePct: number,
  years: number,
  paymentsPerYear = 12,
): FinanceOutput {
  if (principal <= 0 || years <= 0 || paymentsPerYear <= 0) {
    throw new MathEngineError('Loan principal, term, and frequency must be positive.');
  }
  const r = annualRatePct / 100 / paymentsPerYear;
  const n = Math.round(years * paymentsPerYear);
  const pmt = r === 0 ? principal / n : (principal * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);
  const totalPaid = pmt * n;
  const totalInterest = totalPaid - principal;

  let balance = principal;
  let cumPrincipal = 0;
  let cumInterest = 0;
  const series: FinanceOutput['series'] = [{ label: 'Start', balance, principal: 0, interest: 0 }];
  const stride = Math.max(1, Math.floor(n / 18));
  for (let k = 1; k <= n; k++) {
    const interest = balance * r;
    const prin = Math.min(balance, pmt - interest);
    balance = Math.max(0, balance - prin);
    cumPrincipal += prin;
    cumInterest += interest;
    if (k % stride === 0 || k === n) {
      series.push({
        label: paymentsPerYear === 12 ? `M${k}` : `P${k}`,
        balance,
        principal: cumPrincipal,
        interest: cumInterest,
      });
    }
  }

  return {
    title: 'Loan Amortization',
    primaryLabel: 'Periodic Payment',
    primaryValue: fmtMoney(pmt),
    metrics: [
      { label: 'Total interest paid', value: fmtMoney(totalInterest) },
      { label: 'Total repayment', value: fmtMoney(totalPaid) },
      { label: 'Number of payments', value: String(n) },
      { label: 'Effective annual rate', value: fmtPct(Math.pow(1 + r, paymentsPerYear) - 1) },
    ],
    assumptions: [
      `Fixed-rate, fully amortizing loan with ${paymentsPerYear} equal end-of-period payments per year.`,
      'Nominal APR divided evenly by payment frequency; excludes origination fees or insurance.',
    ],
    series,
  };
}

export function calcEffectiveRate(nominalRatePct: number, compoundsPerYear: number): FinanceOutput {
  if (compoundsPerYear <= 0) throw new MathEngineError('Compounding frequency must be > 0.');
  const r = nominalRatePct / 100;
  const ear = Math.pow(1 + r / compoundsPerYear, compoundsPerYear) - 1;
  const cont = Math.exp(r) - 1;
  return {
    title: 'Effective Annual Rate (EAR)',
    primaryLabel: 'Effective Annual Rate',
    primaryValue: fmtPct(ear),
    metrics: [
      { label: 'Nominal APR', value: `${nominalRatePct}%` },
      { label: 'Periodic rate', value: fmtPct(r / compoundsPerYear) },
      { label: 'Continuous compounding', value: fmtPct(cont) },
      { label: 'Compounding / year', value: String(compoundsPerYear) },
    ],
    assumptions: ['EAR = (1 + r / m)^m − 1.', 'Continuous limit shown as e^r − 1 for comparison.'],
  };
}

export function calcBond(
  faceValue: number,
  couponRatePct: number,
  yearsToMaturity: number,
  ytmPct: number,
  couponsPerYear = 2,
  marketPriceOverride?: number,
): FinanceOutput {
  if (faceValue <= 0 || yearsToMaturity <= 0 || couponsPerYear <= 0) {
    throw new MathEngineError('Face value, years to maturity, and coupon frequency must be positive.');
  }
  const n = Math.round(yearsToMaturity * couponsPerYear);
  const coupon = (faceValue * (couponRatePct / 100)) / couponsPerYear;

  const priceAtYtm = (annualYtm: number) => {
    const y = annualYtm / couponsPerYear;
    if (Math.abs(y) < 1e-12) return coupon * n + faceValue;
    return coupon * ((1 - Math.pow(1 + y, -n)) / y) + faceValue / Math.pow(1 + y, n);
  };

  if (marketPriceOverride !== undefined && marketPriceOverride > 0) {
    // Solve YTM from market price
    let lo = -0.5;
    let hi = 2.0;
    while (priceAtYtm(hi) > marketPriceOverride && hi < 20) hi *= 2;
    for (let i = 0; i < 90; i++) {
      const mid = (lo + hi) / 2;
      if (priceAtYtm(mid) > marketPriceOverride) lo = mid;
      else hi = mid;
    }
    const solvedYtm = (lo + hi) / 2;
    const currentYield = (coupon * couponsPerYear) / marketPriceOverride;
    return {
      title: 'Bond Yield to Maturity',
      primaryLabel: 'Yield to Maturity (YTM)',
      primaryValue: fmtPct(solvedYtm),
      metrics: [
        { label: 'Market price', value: fmtMoney(marketPriceOverride) },
        { label: 'Periodic coupon', value: fmtMoney(coupon) },
        { label: 'Current yield', value: fmtPct(currentYield) },
        { label: 'Coupon periods', value: String(n) },
      ],
      assumptions: [
        `Bond-equivalent yield convention (${couponsPerYear} coupon${couponsPerYear === 1 ? '' : 's'}/year).`,
        'Assumes flat yield curve, no default, and coupons reinvested at YTM.',
      ],
    };
  }

  const price = priceAtYtm(ytmPct / 100);
  const y = ytmPct / 100 / couponsPerYear;
  let macaulayNum = 0;
  for (let t = 1; t <= n; t++) {
    const cf = t === n ? coupon + faceValue : coupon;
    macaulayNum += (t / couponsPerYear) * (cf / Math.pow(1 + y, t));
  }
  const macaulayDur = macaulayNum / price;
  const modDur = macaulayDur / (1 + y);
  const currentYield = (coupon * couponsPerYear) / price;

  return {
    title: 'Bond Pricing',
    primaryLabel: 'Fair Bond Price',
    primaryValue: fmtMoney(price),
    metrics: [
      { label: 'Periodic coupon', value: fmtMoney(coupon) },
      { label: 'Current yield', value: fmtPct(currentYield) },
      { label: 'Macaulay duration', value: `${macaulayDur.toFixed(3)} yrs` },
      { label: 'Modified duration', value: `${modDur.toFixed(3)} yrs` },
    ],
    assumptions: [
      `Clean price on a coupon date (${couponsPerYear} coupon${couponsPerYear === 1 ? '' : 's'}/year, ${n} remaining periods).`,
      'Standard level-coupon fixed-rate bond held to maturity.',
    ],
  };
}
