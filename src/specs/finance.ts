import { check, date, fix, money, num, numberList, percent, pos, select, unit, type Cell, type Specs } from './engine';
import { formatDuration } from './shared';

/* ---- Shared sums ---------------------------------------------------------- */

/** Level payment that clears `p` over `n` periods at `r` per period. */
const payment = (p: number, r: number, n: number) => (r === 0 ? p / n : (p * r) / -Math.expm1(-n * Math.log1p(r)));

interface Period {
  interest: number;
  principal: number;
  balance: number;
}

/** Month-by-month repayment, with an optional extra payment each month. */
function schedule(p: number, r: number, pay: number, limit = 1200): Period[] {
  const out: Period[] = [];
  let balance = p;
  while (balance > 0.005 && out.length < limit) {
    const interest = balance * r;
    const principal = Math.min(pay - interest, balance);
    if (principal <= 0) throw new Error('The payment does not cover the interest, so the balance never falls. Increase the payment.');
    balance -= principal;
    out.push({ interest, principal, balance: balance < 0.005 ? 0 : balance });
  }
  return out;
}
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const months = (n: number) => formatDuration(n);

const COMPOUND: [string, string][] = [
  ['12', 'Monthly'],
  ['1', 'Yearly'],
  ['2', 'Half-yearly'],
  ['4', 'Quarterly'],
  ['365', 'Daily'],
];
const rate = (k: string, label: string, value: number) => num(k, label, value, { min: 0, max: 1000 });
const years = (value: number, max = 100) => pos('years', 'Years', value, { max });

const specs: Specs = {
  'loan-calculator': {
    fields: [pos('amount', 'Loan amount', 200000), rate('rate', 'Annual interest rate (%)', 6), pos('years', 'Term (years)', 30, { max: 100 }), num('extra', 'Extra payment a month', 0, { min: 0 })],
    run: ({ n }) => {
      const count = Math.max(1, Math.round(n.years * 12));
      const r = n.rate / 1200;
      const pay = payment(n.amount, r, count);
      const rows: [string, Cell][] = [
        ['Monthly payment', money(pay)],
        ['Total repaid', money(pay * count)],
        ['Total interest', money(pay * count - n.amount)],
      ];
      if (n.extra > 0) {
        const s = schedule(n.amount, r, pay + n.extra);
        const interest = sum(s.map((x) => x.interest));
        rows.push(['Paid off in', months(s.length)], ['Interest with extra', money(interest)], ['Interest saved', money(Math.max(0, pay * count - n.amount - interest))]);
      }
      return { rows };
    },
    about: {
      seo: 'Loan Calculator: Monthly Payment and Interest',
      intro: 'A loan calculator for the monthly payment, total interest and total cost of a fixed-rate loan, and what an extra monthly payment would save.',
      notes: [
        'Uses the standard amortisation formula, payment = P × r ÷ (1 − (1 + r)⁻ⁿ), with the yearly rate divided by twelve.',
        'A rate of 0% is handled as equal instalments.',
        'An extra payment goes straight to the balance each month, which shortens the loan and cuts the interest.',
        'Fees, insurance and rate changes are not included, so a lender’s quote can be higher.',
      ],
      example: '200,000 at 6% for 30 years\nMonthly payment  1,199.10\nTotal interest   231,676.38',
      faq: [
        ['How is a monthly loan payment calculated?', 'Multiply the amount by the monthly rate and divide by 1 − (1 + monthly rate) to the power of minus the number of payments. For 200,000 at 6% over 360 months that is 1,199.10.'],
        ['Do extra payments reduce interest?', 'Yes. Interest is charged on the remaining balance, so anything that lowers the balance early lowers every later interest charge. Check first that the lender does not charge for early repayment.'],
        ['Why does my bank quote a different figure?', 'Banks may add fees or insurance, charge interest daily, or round each payment. The formula here covers the loan itself with monthly interest.'],
      ],
    },
  },
  'mortgage-calculator': {
    fields: [
      pos('price', 'Home price', 400000), num('down', 'Deposit', 80000, { min: 0 }), rate('rate', 'Annual interest rate (%)', 6.5), pos('years', 'Term (years)', 30, { max: 100 }),
      num('tax', 'Property tax a year', 4800, { min: 0 }), num('insurance', 'Home insurance a year', 1500, { min: 0 }), num('fees', 'Other monthly fees', 0, { min: 0 }),
    ],
    run: ({ n }) => {
      if (n.down >= n.price) throw new Error('The deposit must be less than the home price.');
      const loan = n.price - n.down;
      const count = Math.max(1, Math.round(n.years * 12));
      const pay = payment(loan, n.rate / 1200, count);
      return {
        rows: [
          ['Total a month', money(pay + (n.tax + n.insurance) / 12 + n.fees)],
          ['Principal and interest', money(pay)],
          ['Tax a month', money(n.tax / 12)],
          ['Insurance a month', money(n.insurance / 12)],
          ['Loan amount', money(loan)],
          ['Loan to value', percent((loan / n.price) * 100)],
          ['Total interest', money(pay * count - loan)],
        ],
      };
    },
    about: {
      seo: 'Mortgage Calculator with Tax and Insurance',
      intro: 'A mortgage calculator that adds property tax, home insurance and monthly fees to principal and interest, so you see the full monthly cost.',
      notes: [
        'The loan is the home price less the deposit, repaid in equal monthly payments at a fixed rate.',
        'Yearly tax and insurance are spread over twelve months.',
        'Mortgage insurance for small deposits is not worked out for you; add it under **Other monthly fees**.',
        'It does not model variable rates, interest-only periods or closing costs.',
      ],
      example: 'Price 400,000, deposit 80,000, 6.5%, 30 years\nPrincipal and interest  2,022.62\nWith tax and insurance  2,547.62',
      faq: [
        ['What is included in a mortgage payment?', 'Usually four parts: principal, interest, property tax and insurance. Lenders often collect the last two with the loan payment and pass them on.'],
        ['How much deposit do I need?', 'It depends on the lender and country. A deposit of 20% gives a loan-to-value of 80%, which is a common line for avoiding mortgage insurance and getting better rates.'],
        ['Is a shorter mortgage cheaper?', 'The monthly payment is higher but the total interest is much lower, because the balance falls faster and interest runs for fewer years.'],
      ],
    },
  },
  'amortization-schedule-calculator': {
    fields: [pos('amount', 'Loan amount', 25000), rate('rate', 'Annual interest rate (%)', 7), pos('months', 'Term (months)', 36, { int: true, max: 600 }), select('by', 'Show', [['month', 'Every month'], ['year', 'Yearly totals']])],
    run: ({ n, s }) => {
      const pay = payment(n.amount, n.rate / 1200, n.months);
      let balance = n.amount;
      const all: Period[] = Array.from({ length: n.months }, (_, i) => {
        const interest = (balance * n.rate) / 1200;
        const principal = i === n.months - 1 ? balance : pay - interest;
        balance = Math.max(0, balance - principal);
        return { interest, principal, balance };
      });
      const groups = s.by === 'year' ? Array.from({ length: Math.ceil(all.length / 12) }, (_, i) => all.slice(i * 12, i * 12 + 12)) : all.map((x) => [x]);
      return {
        rows: [['Monthly payment', money(pay)], ['Total interest', money(sum(all.map((x) => x.interest)))]],
        table: {
          caption: 'Schedule',
          head: [s.by === 'year' ? 'Year' : 'Month', 'Interest', 'Principal', 'Balance'],
          rows: groups.map((g, i) => [i + 1, money(sum(g.map((x) => x.interest))), money(sum(g.map((x) => x.principal))), money(g[g.length - 1].balance)]),
        },
      };
    },
    about: {
      seo: 'Amortization Schedule Calculator with CSV Export',
      intro: 'An amortization schedule calculator that lists the interest, principal and remaining balance for every payment of a loan, with a CSV export.',
      notes: ['Each month’s interest is the balance times one twelfth of the yearly rate; the rest of the payment reduces the balance.', 'The last payment clears whatever is left, so the balance ends at exactly zero.', 'Switch to yearly totals for a shorter table, for instance for a tax return.', 'Amounts are shown to two decimals but not rounded between months, so a lender’s table can differ by a few cents.'],
      example: '25,000 at 7% over 36 months: payment 771.93\nMonth 1: interest 145.83, principal 626.09, balance 24,373.91',
      faq: [
        ['What is an amortization schedule?', 'A table of every loan payment showing how much goes to interest, how much to the balance, and what is still owed afterwards.'],
        ['Why is so much of the early payment interest?', 'Interest is charged on the balance, which is largest at the start. As the balance falls, the same payment covers less interest and more principal.'],
        ['Can I open the schedule in Excel?', 'Yes. Press CSV above the table and open the file in Excel, Numbers or Google Sheets, or press Copy and paste straight into a sheet.'],
      ],
    },
  },
  'emi-calculator': {
    fields: [pos('amount', 'Loan amount', 1000000), rate('rate', 'Annual interest rate (%)', 9), pos('months', 'Tenure (months)', 120, { int: true, max: 600 })],
    run: ({ n }) => {
      const emi = payment(n.amount, n.rate / 1200, n.months);
      const total = emi * n.months;
      return { rows: [['EMI', money(emi)], ['Total interest', money(total - n.amount)], ['Total payable', money(total)], ['Interest share of total', percent(((total - n.amount) / total) * 100)]] };
    },
    about: {
      seo: 'EMI Calculator for Home, Car and Personal Loans',
      intro: 'An EMI calculator for home, car and personal loans: enter the amount, yearly rate and tenure in months to get the instalment and total interest.',
      notes: ['EMI = P × r × (1 + r)ⁿ ÷ ((1 + r)ⁿ − 1), where r is the monthly rate and n the number of months.', 'This is the reducing-balance method banks use, not the flat-rate method some dealers quote.', 'Processing fees and GST on them are not included.'],
      example: '10,00,000 at 9% for 120 months\nEMI 12,667.58, total interest 5,20,109.29',
      faq: [
        ['What is an EMI?', 'An equated monthly instalment: the same amount paid every month until the loan is cleared, made up of interest on the balance and a part of the principal.'],
        ['What is the difference between flat and reducing rates?', 'A flat rate charges interest on the original amount for the whole term. A reducing rate charges it on what is still owed, so a flat rate of 9% costs far more than a reducing rate of 9%.'],
        ['Does a longer tenure lower the EMI?', 'Yes, but it raises the total interest. Compare the total payable as well as the instalment before choosing.'],
      ],
    },
  },
  'compound-interest-calculator': {
    fields: [num('start', 'Starting amount', 10000, { min: 0 }), rate('rate', 'Annual interest rate (%)', 7), years(10), select('freq', 'Compounded', COMPOUND), num('monthly', 'Added each month', 100, { min: 0 })],
    run: ({ n, s }) => {
      const f = Number(s.freq);
      // The rate a month that gives the same growth as the chosen compounding.
      const m = Math.expm1((f / 12) * Math.log1p(n.rate / 100 / f));
      const at = (months: number) => n.start * (1 + m) ** months + n.monthly * (m === 0 ? months : ((1 + m) ** months - 1) / m);
      const total = Math.round(n.years * 12);
      const paid = n.start + n.monthly * total;
      const end = at(total);
      return {
        rows: [['Final balance', money(end)], ['Paid in', money(paid)], ['Interest earned', money(end - paid)], ['Effective yearly rate', percent(((1 + n.rate / 100 / f) ** f - 1) * 100, 3)]],
        table: {
          caption: 'Year by year', head: ['Year', 'Paid in', 'Interest', 'Balance'],
          rows: Array.from({ length: Math.ceil(total / 12) }, (_, i) => {
            const k = Math.min(total, (i + 1) * 12);
            const p = n.start + n.monthly * k;
            return [i + 1, money(p), money(at(k) - p), money(at(k))];
          }),
        },
      };
    },
    about: {
      seo: 'Compound Interest Calculator with Monthly Deposits',
      intro: 'A compound interest calculator with monthly deposits: see the final balance, the interest earned and a year-by-year table for any compounding period.',
      notes: ['Growth on the starting amount is P × (1 + r ÷ n)ⁿᵗ.', 'Deposits are added at the end of each month and grow at the monthly rate equivalent to the compounding you choose.', 'The effective yearly rate shows what the quoted rate is worth once compounding is counted.', 'Tax, fees and inflation are left out.'],
      example: '10,000 at 7% for 10 years, monthly, no deposits\nFinal balance 20,096.61',
      faq: [
        ['What is compound interest?', 'Interest that is added to the balance, so later interest is earned on it too. Simple interest, by contrast, is only ever paid on the starting amount.'],
        ['Does compounding more often make a big difference?', 'Less than people expect. At 7%, yearly compounding yields 7% and daily compounding yields about 7.25%. The rate and the time matter far more.'],
        ['How long does money take to double?', 'Divide 72 by the yearly rate for a quick estimate: about 10 years at 7%.'],
      ],
    },
  },
  'simple-interest-calculator': {
    fields: [pos('p', 'Principal', 5000), rate('rate', 'Annual interest rate (%)', 4), pos('time', 'Time', 3), select('u', 'Time in', [['1', 'Years'], ['12', 'Months'], ['365', 'Days']])],
    run: ({ n, s }) => {
      const t = n.time / Number(s.u);
      const i = (n.p * n.rate * t) / 100;
      return { rows: [['Interest', money(i)], ['Total', money(n.p + i)], ['Interest a year', money((n.p * n.rate) / 100)]] };
    },
    about: {
      intro: 'A simple interest calculator for the interest and total on a sum over years, months or days, using I = P × R × T with a 365-day year.',
      notes: ['Interest is only charged on the principal, never on earlier interest.', 'Months are twelfths of a year and days are 1/365 of a year.', 'For savings accounts and most loans, interest compounds, so use the compound interest calculator instead.'],
      example: '5,000 at 4% for 3 years\nInterest 600.00, total 5,600.00',
      faq: [
        ['What is the simple interest formula?', 'Interest = principal × rate × time, with the rate as a decimal and the time in years. 5,000 × 0.04 × 3 is 600.'],
        ['When is simple interest used?', 'For some short-term loans, late-payment charges, treasury bills and coupon bonds. Bank accounts and mortgages normally compound.'],
        ['Is simple or compound interest better?', 'For a borrower simple interest costs less over the same period; for a saver compound interest pays more. The two are equal for a single period.'],
      ],
    },
  },
  'sip-calculator': {
    fields: [pos('monthly', 'Monthly investment', 10000), rate('rate', 'Expected return a year (%)', 12), pos('years', 'Years', 10, { max: 60 }), num('step', 'Yearly step-up (%)', 0, { min: 0, max: 100 })],
    run: ({ n }) => {
      const r = n.rate / 1200;
      let value = 0;
      let paid = 0;
      const rows: Cell[][] = [];
      const total = Math.max(1, Math.round(n.years * 12));
      for (let m = 1; m <= total; m++) {
        const amount = n.monthly * (1 + n.step / 100) ** Math.floor((m - 1) / 12);
        paid += amount;
        value = (value + amount) * (1 + r);
        if (m % 12 === 0 || m === total) rows.push([Math.ceil(m / 12), money(paid), money(value - paid), money(value)]);
      }
      return { rows: [['Final value', money(value)], ['Invested', money(paid)], ['Estimated gain', money(value - paid)]], table: { caption: 'Year by year', head: ['Year', 'Invested', 'Gain', 'Value'], rows } };
    },
    about: {
      seo: 'SIP Calculator with Yearly Step-Up',
      intro: 'A SIP calculator for mutual fund instalments: enter the monthly amount, expected return and years, with an optional step-up every year.',
      notes: ['Each instalment is invested at the start of the month and grows at one twelfth of the yearly return, the convention Indian fund houses use.', 'With a step-up, the instalment rises by that percentage every twelve months.', 'Market returns are not steady or guaranteed, so treat the result as an illustration.'],
      example: '10,000 a month at 12% for 10 years\nInvested 12,00,000, final value 23,23,390.76',
      faq: [
        ['What is a SIP?', 'A systematic investment plan: a fixed amount invested in a mutual fund at regular intervals, usually monthly, instead of one lump sum.'],
        ['How are SIP returns calculated?', 'As the future value of an annuity due: M × ((1 + i)ⁿ − 1) ÷ i × (1 + i), where i is the monthly return and n the number of instalments.'],
        ['What does a step-up SIP do?', 'It raises the instalment every year, often in line with salary. Even a 10% step-up can add more than half again to the final value over ten to fifteen years.'],
      ],
    },
  },
  'savings-goal-calculator': {
    fields: [pos('goal', 'Goal', 20000), num('have', 'Already saved', 2000, { min: 0 }), rate('rate', 'Annual interest rate (%)', 4), select('mode', 'Work out', [['pay', 'Monthly saving needed'], ['time', 'Time it takes']]), pos('years', 'Years to goal', 3, { max: 100, when: (r) => r.mode !== 'time' }), pos('monthly', 'Saving a month', 500, { when: (r) => r.mode === 'time' })],
    run: ({ n, s }) => {
      if (n.have >= n.goal) return { rows: [['Still needed', money(0)]], note: 'You already have enough to meet the goal.', tone: 'success' };
      const r = n.rate / 1200;
      if (s.mode === 'time') {
        const count = r === 0 ? (n.goal - n.have) / n.monthly : Math.log((n.goal * r + n.monthly) / (n.have * r + n.monthly)) / Math.log1p(r);
        const whole = Math.ceil(count - 1e-9);
        if (whole > 1200) throw new Error('That takes more than 100 years. Save more each month or lower the goal.');
        return { rows: [['Time needed', months(whole)], ['Paid in', money(n.have + n.monthly * whole)]] };
      }
      const count = Math.max(1, Math.round(n.years * 12));
      const need = n.goal - n.have * (1 + r) ** count;
      if (need <= 0) return { rows: [['Saving a month', money(0)]], note: 'Interest alone takes the amount you have past the goal in that time.', tone: 'success' };
      const pay = r === 0 ? need / count : (need * r) / ((1 + r) ** count - 1);
      return { rows: [['Saving a month', money(pay)], ['Saving a week', money((pay * 12) / 52)], ['Paid in', money(n.have + pay * count)], ['Interest earned', money(n.goal - n.have - pay * count)]] };
    },
    about: {
      intro: 'A savings goal calculator that tells you how much to put away each month to reach a target by a date, or how long your current saving will take.',
      notes: ['Interest compounds monthly and deposits are made at the end of each month.', 'Choose **Monthly saving needed** to fix the date, or **Time it takes** to fix the deposit.', 'A time result is rounded up to the first month in which the goal is met.'],
      example: 'Goal 20,000, have 2,000, 4%, 3 years\nSaving a month 464.77',
      faq: [
        ['How much should I save each month to reach a goal?', 'Subtract what you already have, divide by the number of months, and take off a little for interest. The calculator does the interest part exactly.'],
        ['What interest rate should I enter?', 'The yearly rate on the account you will use, after tax if it is taxed. For money kept in cash, enter 0.'],
        ['Does it account for inflation?', 'No. For a goal several years away, raise the target first with the inflation calculator.'],
      ],
    },
  },
  'retirement-calculator': {
    fields: [num('age', 'Your age', 35, { min: 0, max: 100, int: true }), num('retire', 'Retire at', 65, { min: 1, max: 110, int: true }), num('have', 'Saved so far', 50000, { min: 0 }), num('monthly', 'Saving a month', 800, { min: 0 }), rate('rate', 'Return before retiring (%)', 6), num('infl', 'Inflation (%)', 2.5, { min: 0, max: 100 }), num('draw', 'Yearly withdrawal rate (%)', 4, { gt: 0, max: 100 })],
    run: ({ n }) => {
      const y = n.retire - n.age;
      if (y <= 0) throw new Error('The retirement age must be higher than your age.');
      const r = Math.expm1(Math.log1p(n.rate / 100) / 12);
      const m = y * 12;
      const pot = n.have * (1 + r) ** m + n.monthly * (r === 0 ? m : ((1 + r) ** m - 1) / r);
      const today = pot / (1 + n.infl / 100) ** y;
      return { rows: [['Pot at retirement', money(pot)], ['In today’s money', money(today)], ['Yearly income today', money((today * n.draw) / 100)], ['Monthly income today', money((today * n.draw) / 1200)], ['Years to go', y]] };
    },
    about: {
      seo: 'Retirement Calculator in Today’s Money',
      intro: 'A retirement calculator that projects your pot at retirement, converts it to today’s money and shows the income a chosen withdrawal rate would give.',
      notes: ['The return you enter is a yearly figure after compounding; the monthly rate is derived from it.', 'Inflation turns the future pot into today’s buying power.', 'Income is the pot in today’s money times the withdrawal rate; 4% is a widely used starting point, not a guarantee.', 'State pensions, tax and employer contributions are not added.'],
      example: 'Age 35 to 65, 50,000 saved, 800 a month, 6% return\nPot 1,066,784.94, or 508,581.92 in today’s money',
      faq: [
        ['What is the 4% rule?', 'A guideline from US market history: withdraw 4% of the pot in the first year and raise it with inflation, and the money has usually lasted 30 years. It is a rule of thumb, not a promise.'],
        ['What return should I assume?', 'Use a cautious long-run figure after fees for the mix of assets you hold. Try a rate one or two points lower as well to see how sensitive the plan is.'],
        ['Why show today’s money?', 'Because a large future sum buys less than it seems. At 2.5% inflation, prices roughly double in 28 years.'],
      ],
    },
  },
  'inflation-calculator': {
    fields: [num('amount', 'Amount', 1000, { min: 0 }), num('rate', 'Inflation a year (%)', 3, { gt: -100, max: 1000 }), num('years', 'Years', 20, { min: 0, max: 200 })],
    run: ({ n }) => {
      const f = (1 + n.rate / 100) ** n.years;
      return { rows: [['Future cost', money(n.amount * f)], ['Buying power today', money(n.amount / f)], ['Total price rise', percent((f - 1) * 100)], ['Value lost', percent((1 - 1 / f) * 100)]] };
    },
    about: {
      intro: 'An inflation calculator that shows what something will cost in future and what the same money will be worth, at any yearly inflation rate you enter.',
      notes: ['**Future cost** is the amount × (1 + rate)^years.', '**Buying power today** is the amount ÷ (1 + rate)^years: what that sum, paid in the future, is worth now.', 'It uses one steady rate that you supply. It does not hold historical price indices for any country.'],
      example: '1,000 at 3% for 20 years\nFuture cost 1,806.11, buying power 553.68',
      faq: [
        ['How do you adjust for inflation?', 'Multiply today’s price by (1 + inflation rate) for each year ahead, or divide a future amount by the same factor to bring it back to today.'],
        ['What inflation rate should I use?', 'Many central banks aim for 2%. For planning, 2% to 3% is common in developed economies and higher elsewhere; check your national statistics office for the recent figure.'],
        ['Can I enter deflation?', 'Yes. A negative rate gives falling prices and rising buying power.'],
      ],
    },
  },
  'roi-calculator': {
    fields: [pos('cost', 'Amount invested', 5000), num('back', 'Amount returned', 6500, { min: 0 }), pos('years', 'Years held', 2, { optional: true })],
    run: ({ n }) => {
      const gain = n.back - n.cost;
      const rows: [string, Cell][] = [['ROI', percent((gain / n.cost) * 100)], [gain < 0 ? 'Loss' : 'Gain', money(Math.abs(gain))], ['Multiple', `${fix(n.back / n.cost, 3)}×`]];
      if (!Number.isNaN(n.years)) rows.push(['Annualised ROI', percent(((n.back / n.cost) ** (1 / n.years) - 1) * 100)]);
      return { rows };
    },
    about: {
      seo: 'ROI Calculator: Return on Investment',
      intro: 'An ROI calculator that gives the percentage return, the gain or loss and, when you enter how long the money was invested, the annualised return.',
      notes: ['ROI = (returned − invested) ÷ invested × 100.', 'Annualised ROI is the steady yearly rate that would turn one amount into the other, so holdings of different lengths can be compared.', 'Include fees and tax in the amounts if you want a net figure.'],
      example: 'Invested 5,000, returned 6,500 after 2 years\nROI 30%, annualised 14.02%',
      faq: [
        ['What is a good ROI?', 'It depends on the risk and the time taken. Compare the annualised figure with what a lower-risk alternative, such as a savings account or index fund, would have paid.'],
        ['How is annualised ROI different from ROI divided by years?', 'Dividing ignores compounding. 30% over two years is 14.02% a year, because 1.1402 × 1.1402 is 1.30.'],
        ['Can ROI be negative?', 'Yes. If less comes back than was invested the ROI is below zero, down to −100% when everything is lost.'],
      ],
    },
  },
  'cagr-calculator': {
    fields: [pos('from', 'Starting value', 1000), pos('to', 'Ending value', 2000), pos('years', 'Years', 5, { max: 1000 })],
    run: ({ n }) => ({ rows: [['CAGR', percent(((n.to / n.from) ** (1 / n.years) - 1) * 100, 3)], ['Total growth', percent((n.to / n.from - 1) * 100)], ['Growth multiple', `${fix(n.to / n.from, 4)}×`]] }),
    about: {
      seo: 'CAGR Calculator: Compound Annual Growth Rate',
      intro: 'A CAGR calculator that finds the steady yearly growth rate between a starting and an ending value, for investments, revenue, users or prices.',
      notes: ['CAGR = (end ÷ start)^(1 ÷ years) − 1.', 'It smooths out the path: a value that crashed and recovered has the same CAGR as one that rose evenly.', 'Money added or taken out along the way is not accounted for; use an IRR for that.'],
      example: '1,000 to 2,000 in 5 years\nCAGR 14.87%',
      faq: [
        ['What does CAGR mean?', 'Compound annual growth rate: the constant yearly rate that would take the starting value to the ending value over the period.'],
        ['Is CAGR the same as average return?', 'No. The average of +50% and −50% is 0%, but 100 becomes 75, a CAGR of −13.4%. CAGR reflects what happened to the money.'],
        ['Can the years be a fraction?', 'Yes. Enter 2.5 for two and a half years, or divide the number of months by twelve.'],
      ],
    },
  },
  'npv-calculator': {
    fields: [num('rate', 'Discount rate (%)', 10, { gt: -100, max: 1000 }), pos('cost', 'Initial investment', 10000), { k: 'flows', label: 'Cash flow of each period', type: 'area', value: '', sample: '3000\n4200\n6800', hint: 'One per line or separated by spaces. Use a minus sign for money out.' }],
    run: ({ n, s }) => {
      const flows = numberList(s.flows);
      const r = 1 + n.rate / 100;
      const pv = sum(flows.map((f, i) => f / r ** (i + 1)));
      const npv = pv - n.cost;
      return {
        rows: [['NPV', money(npv)], ['Present value of inflows', money(pv)], ['Profitability index', fix(pv / n.cost, 4)]],
        note: npv >= 0 ? 'NPV is zero or more: the project earns at least the discount rate.' : 'NPV is below zero: the project earns less than the discount rate.',
        table: { caption: 'Discounted flows', head: ['Period', 'Cash flow', 'Discount factor', 'Present value'], rows: flows.map((f, i) => [i + 1, money(f), fix(1 / r ** (i + 1), 6), money(f / r ** (i + 1))]) },
      };
    },
    about: {
      seo: 'NPV Calculator: Net Present Value',
      intro: 'An NPV calculator that discounts a list of future cash flows, subtracts the initial investment and shows the present value of each period.',
      notes: ['NPV = Σ flowₜ ÷ (1 + r)ᵗ − initial investment, with the first flow one full period from now.', 'The profitability index is the present value of the inflows divided by the investment; above 1 means a positive NPV.', 'Periods must be equal in length and match the rate: a yearly rate for yearly flows.'],
      example: 'Rate 10%, invest 10,000, then 3,000, 4,200, 6,800\nNPV 1,307.29',
      faq: [
        ['What does a positive NPV mean?', 'The project returns more than the discount rate, so it adds value compared with putting the money into something that pays that rate.'],
        ['What discount rate should I use?', 'Usually the cost of capital, or the return available on an alternative of similar risk.'],
        ['Why does Excel’s NPV give another number?', 'Excel’s NPV function discounts every value you pass it, including the first. Pass it only the future flows and subtract the initial cost outside the function to match.'],
      ],
    },
  },
  'irr-calculator': {
    fields: [{ k: 'flows', label: 'Cash flows, first one today', type: 'area', value: '', sample: '-10000\n3000\n4200\n6800', hint: 'Money out is negative. One period per line.' }],
    run: ({ s }) => {
      const flows = numberList(s.flows);
      if (!flows.some((f) => f < 0) || !flows.some((f) => f > 0)) throw new Error('IRR needs at least one negative and one positive cash flow.');
      const npv = (r: number) => flows.reduceRight((acc, f) => f + acc / (1 + r), 0);
      // Scan from −99% upwards for sign changes, then bisect each one.
      const roots: number[] = [];
      let a = -0.99;
      for (let i = 1; i <= 2000; i++) {
        const b = -0.99 + (Math.expm1(i / 200) / Math.expm1(10)) * 1000 + i * 0.001;
        const fa = npv(a);
        const fb = npv(b);
        if (fa === 0 || fa * fb < 0) {
          let lo = a;
          let hi = b;
          for (let k = 0; k < 200; k++) {
            const mid = (lo + hi) / 2;
            if (npv(lo) * npv(mid) <= 0) hi = mid;
            else lo = mid;
          }
          roots.push((lo + hi) / 2);
        }
        a = b;
      }
      if (!roots.length) throw new Error('No IRR between −99% and 100,000% makes these flows balance.');
      return {
        rows: [...roots.slice(0, 5).map((r, i): [string, Cell] => [roots.length > 1 ? `IRR ${i + 1}` : 'IRR', percent(r * 100, 4)]), ['Net cash flow', money(sum(flows))], ['Periods', flows.length - 1]],
        note: roots.length > 1 ? 'The flows change sign more than once, so several rates balance them. Judge the project by its NPV instead.' : undefined,
      };
    },
    about: {
      seo: 'IRR Calculator: Internal Rate of Return',
      intro: 'An IRR calculator that finds the rate at which a series of cash flows has a net present value of zero, and warns when more than one rate fits.',
      notes: ['The first line is today; each following line is one period later.', 'The rate is found numerically, by locating every sign change of the NPV and narrowing it to at least four decimals.', 'The IRR is per period. For monthly flows, compound it: (1 + IRR)¹² − 1 for a yearly rate.'],
      example: '-10000, 3000, 4200, 6800\nIRR 16.3406%',
      faq: [
        ['What is IRR in simple terms?', 'The yearly growth rate an investment effectively earned, given when each amount went in and came out.'],
        ['When should I not trust IRR?', 'When flows switch between negative and positive several times, or when comparing projects of very different sizes. NPV is more reliable in both cases.'],
        ['What is the difference between IRR and ROI?', 'ROI compares the total gained with the total invested and ignores timing. IRR takes the timing of every flow into account.'],
      ],
    },
  },
  'payback-period-calculator': {
    fields: [pos('cost', 'Initial investment', 10000), { k: 'flows', label: 'Cash flow of each year', type: 'area', value: '', sample: '3000\n4000\n5000\n2000' }, num('rate', 'Discount rate (%)', 8, { min: 0, max: 1000 })],
    run: ({ n, s }) => {
      const flows = numberList(s.flows);
      const period = (list: number[]) => {
        let left = n.cost;
        for (let i = 0; i < list.length; i++) {
          if (list[i] >= left) return i + left / list[i];
          left -= list[i];
        }
        return null;
      };
      const show = (p: number | null): Cell => (p === null ? 'Not paid back' : unit(p, 'years', 3));
      const discounted = flows.map((f, i) => f / (1 + n.rate / 100) ** (i + 1));
      let a = -n.cost;
      let b = -n.cost;
      return {
        rows: [['Payback period', show(period(flows))], ['Discounted payback', show(period(discounted))]],
        table: { caption: 'Running total', head: ['Year', 'Cash flow', 'Total', 'Discounted total'], rows: flows.map((f, i) => [i + 1, money(f), money((a += f)), money((b += discounted[i]))]) },
      };
    },
    about: {
      intro: 'A payback period calculator for uneven yearly cash flows, with both the simple payback and the discounted payback that allows for the cost of money.',
      notes: ['Within the year that clears the investment, income is assumed to arrive evenly, which gives the fraction of a year.', 'Discounted payback divides each flow by (1 + rate)ʸᵉᵃʳ first, so it is always the longer of the two.', 'Payback ignores everything earned afterwards; use NPV to compare projects by value.'],
      example: 'Cost 10,000; flows 3,000, 4,000, 5,000\nPayback 2.6 years',
      faq: [
        ['How do you calculate the payback period?', 'Add up the cash flows until they cover the cost. With 10,000 spent and 7,000 back after two years, the remaining 3,000 out of a 5,000 third year takes 0.6 of it: 2.6 years.'],
        ['What is a good payback period?', 'Shorter is less risky. Many businesses look for two to four years on equipment, but long-lived assets such as solar panels are judged over far longer.'],
        ['Why use discounted payback?', 'Money received later is worth less. Discounting shows when the project has repaid its cost including the return you could have had elsewhere.'],
      ],
    },
  },
  'break-even-calculator': {
    fields: [num('fixed', 'Fixed costs', 10000, { min: 0 }), pos('price', 'Price per unit', 50), num('cost', 'Variable cost per unit', 30, { min: 0 }), num('profit', 'Target profit', 5000, { min: 0 })],
    run: ({ n }) => {
      const margin = n.price - n.cost;
      if (margin <= 0) throw new Error('The price must be higher than the variable cost, or no volume breaks even.');
      const units = n.fixed / margin;
      const whole = (x: number) => Math.ceil(x - 1e-9);
      return { rows: [['Break-even units', whole(units)], ['Break-even revenue', money(units * n.price)], ['Contribution per unit', money(margin)], ['Contribution margin', percent((margin / n.price) * 100)], ['Units for target profit', whole((n.fixed + n.profit) / margin)]] };
    },
    about: {
      seo: 'Break-Even Calculator: Units and Revenue',
      intro: 'A break-even calculator that shows how many units you must sell to cover fixed costs, the revenue that needs, and the volume for a target profit.',
      notes: ['Break-even units = fixed costs ÷ (price − variable cost), rounded up to a whole unit.', 'Break-even revenue uses the exact figure before rounding.', 'It assumes one product, one price and a cost per unit that does not change with volume.'],
      example: 'Fixed 10,000, price 50, cost 30\nBreak-even 500 units, revenue 25,000',
      faq: [
        ['What is a break-even point?', 'The sales volume at which revenue equals total costs. Below it you lose money, above it each further unit adds its contribution to profit.'],
        ['What counts as a fixed cost?', 'Anything you pay whatever you sell: rent, salaries, insurance, software. Materials, packaging and payment fees vary with each sale.'],
        ['How can I lower the break-even point?', 'Cut fixed costs, raise the price, or reduce the cost of each unit. Raising the contribution per unit has the fastest effect when it is small.'],
      ],
    },
  },
  'profit-margin-calculator': {
    lead: false,
    fields: [select('mode', 'Work out', [['margin', 'Margin from cost and price'], ['price', 'Price from cost and margin'], ['cost', 'Cost from price and margin']]), pos('cost', 'Cost', 60, { when: (r) => r.mode !== 'cost' }), pos('price', 'Selling price', 100, { when: (r) => r.mode !== 'price' }), num('m', 'Margin (%)', 40, { max: 99.99, when: (r) => r.mode !== 'margin' })],
    run: ({ n, s }) => {
      const cost = s.mode === 'cost' ? n.price * (1 - n.m / 100) : n.cost;
      const price = s.mode === 'price' ? n.cost / (1 - n.m / 100) : n.price;
      return { rows: [['Cost', money(cost)], ['Selling price', money(price)], ['Profit', money(price - cost)], ['Margin', percent(((price - cost) / price) * 100)], ['Markup', percent(((price - cost) / cost) * 100)]] };
    },
    about: {
      intro: 'A profit margin calculator that finds the margin from cost and price, the price for a margin you want, or the highest cost a price can carry.',
      notes: ['Margin = profit ÷ price. Markup = profit ÷ cost. Both are shown because they are often confused.', 'Price for a margin is cost ÷ (1 − margin).', 'A negative margin means the item sells at a loss.'],
      example: 'Cost 60, price 100\nProfit 40, margin 40%, markup 66.67%',
      faq: [
        ['What is the difference between margin and markup?', 'Margin is profit as a share of the selling price; markup is profit as a share of the cost. A 50% markup is a 33.3% margin.'],
        ['How do I price for a 30% margin?', 'Divide the cost by 0.7. Adding 30% to the cost gives a 23.1% margin, which is a common and costly mistake.'],
        ['Is this gross or net margin?', 'It depends on the cost you enter. The cost of goods alone gives gross margin; every expense included gives net margin.'],
      ],
    },
  },
  'markup-calculator': {
    fields: [pos('cost', 'Cost', 40), num('m', 'Markup (%)', 25, { min: 0, max: 100000 }), pos('qty', 'Quantity', 1)],
    run: ({ n }) => {
      const price = n.cost * (1 + n.m / 100);
      return { rows: [['Selling price', money(price)], ['Profit per unit', money(price - n.cost)], ['Margin', percent((1 - n.cost / price) * 100)], ['Total revenue', money(price * n.qty)], ['Total profit', money((price - n.cost) * n.qty)]] };
    },
    about: {
      intro: 'A markup calculator that adds a percentage to a cost and gives the selling price, the profit per unit and in total, and the margin it works out to.',
      notes: ['Price = cost × (1 + markup ÷ 100).', 'The margin shown is the same profit as a share of the selling price, so it is always smaller than the markup.', 'Enter a quantity to see revenue and profit for a batch.'],
      example: 'Cost 40, markup 25%\nPrice 50.00, margin 20%',
      faq: [
        ['How do I calculate a markup?', 'Multiply the cost by the markup percentage and add it on. 25% on 40 is 10, so the price is 50.'],
        ['What markup gives a 50% margin?', 'A 100% markup. Doubling the cost makes profit equal to half the price.'],
        ['What is keystone pricing?', 'A retail habit of doubling the wholesale cost, which is a 100% markup and a 50% margin.'],
      ],
    },
  },
  'discount-calculator': {
    fields: [num('price', 'Original price', 80, { min: 0 }), num('d', 'Discount (%)', 25, { min: 0, max: 100 }), num('d2', 'Extra discount (%)', 0, { min: 0, max: 100, hint: 'Taken off the already reduced price.' }), num('tax', 'Sales tax (%)', 0, { min: 0, max: 100 })],
    run: ({ n }) => {
      const sale = n.price * (1 - n.d / 100) * (1 - n.d2 / 100);
      return { rows: [['Sale price', money(sale)], ['You save', money(n.price - sale)], ['Total discount', percent((1 - (1 - n.d / 100) * (1 - n.d2 / 100)) * 100)], ['Price with tax', money(sale * (1 + n.tax / 100))]] };
    },
    about: {
      seo: 'Discount Calculator with Stacked Discounts',
      intro: 'A discount calculator for the sale price and the amount saved, including a second discount taken off the reduced price and sales tax added at the end.',
      notes: ['The second discount applies to the price after the first, the way shops stack a coupon on a sale item.', 'Two discounts never add up: 20% then 10% is 28% off, not 30%.', 'Tax is charged on the discounted price.'],
      example: '80 with 25% off\nSale price 60.00, you save 20.00',
      faq: [
        ['How do I work out a percentage off?', 'Multiply the price by one minus the discount. 25% off 80 is 80 × 0.75 = 60.'],
        ['How do I find the original price from the sale price?', 'Divide the sale price by one minus the discount: 60 ÷ 0.75 is 80.'],
        ['Does the order of two discounts matter?', 'No. 20% then 10% and 10% then 20% both leave 72% of the price. A fixed amount off combined with a percentage does depend on the order.'],
      ],
    },
  },
  'sales-tax-calculator': {
    lead: false,
    fields: [num('amount', 'Amount', 100, { min: 0 }), num('rate', 'Tax rate (%)', 8.25, { min: 0, max: 100 }), select('mode', 'The amount is', [['add', 'Before tax'], ['in', 'Including tax']])],
    run: ({ n, s }) => {
      const net = s.mode === 'add' ? n.amount : n.amount / (1 + n.rate / 100);
      const tax = (net * n.rate) / 100;
      return { rows: [['Before tax', money(net)], ['Tax', money(tax)], ['Total', money(net + tax)]] };
    },
    about: {
      seo: 'Sales Tax Calculator: Add or Remove Tax',
      intro: 'A sales tax calculator that adds tax to a price or takes it back out of a total, for any rate, showing the net price, the tax and the total.',
      notes: ['Before tax: tax = amount × rate.', 'Including tax: net = total ÷ (1 + rate). Subtracting the percentage from the total would take off too much.', 'It does not look up rates. State, county and city rates change, so check yours and add them together.'],
      example: '100 at 8.25%\nTax 8.25, total 108.25',
      faq: [
        ['How do I calculate the price before tax?', 'Divide the total by one plus the rate. At 8.25%, 108.25 ÷ 1.0825 is 100.'],
        ['Is sales tax the same as VAT?', 'The sum is the same, but the systems differ. Sales tax is charged once at the final sale and usually shown separately; VAT is collected at every stage and normally included in the shelf price.'],
        ['Is sales tax charged before or after a discount?', 'Usually after a store discount. With a manufacturer’s coupon some US states tax the full price, because the shop is paid back.'],
      ],
    },
  },
  'vat-calculator': {
    lead: false,
    fields: [num('amount', 'Amount', 100, { min: 0 }), select('preset', 'VAT rate', [['20', '20% (UK, France, Austria)'], ['19', '19% (Germany)'], ['21', '21% (Spain, Netherlands, Belgium)'], ['22', '22% (Italy)'], ['23', '23% (Ireland, Poland, Portugal)'], ['25', '25% (Sweden, Denmark, Norway)'], ['5', '5% (UK reduced, UAE)'], ['custom', 'Another rate']]), num('rate', 'Rate (%)', 15, { min: 0, max: 100, when: (r) => r.preset === 'custom' }), select('mode', 'What to do', [['add', 'Add VAT'], ['remove', 'Remove VAT']])],
    run: ({ n, s }) => {
      const r = (s.preset === 'custom' ? n.rate : Number(s.preset)) / 100;
      const net = s.mode === 'add' ? n.amount : n.amount / (1 + r);
      return { rows: [['Net (excluding VAT)', money(net)], ['VAT', money(net * r)], ['Gross (including VAT)', money(net * (1 + r))]] };
    },
    about: {
      seo: 'VAT Calculator: Add or Remove VAT',
      intro: 'A VAT calculator that adds VAT to a net price or removes it from a gross one, with common European rates built in and room for any other rate.',
      notes: ['Adding: gross = net × (1 + rate). Removing: net = gross ÷ (1 + rate).', 'The listed rates are standard rates; many goods have a reduced or zero rate.', 'Rates change by law, so confirm the current one with the tax authority before invoicing.'],
      example: '120 including 20% VAT\nNet 100.00, VAT 20.00',
      faq: [
        ['How do I take 20% VAT off a price?', 'Divide by 1.2. Taking 20% off the gross price is wrong: 120 less 20% is 96, but the net price is 100.'],
        ['How do I find just the VAT in a total?', 'At 20% it is one sixth of the gross price. In general it is gross × rate ÷ (100 + rate).'],
        ['What is the difference between net and gross?', 'Net is the price without VAT, gross is the price with it. Businesses that can reclaim VAT compare net prices; consumers pay gross.'],
      ],
    },
  },
  'gst-calculator': {
    lead: false,
    fields: [num('amount', 'Amount', 1000, { min: 0 }), select('rate', 'GST rate', [['18', '18%'], ['5', '5%'], ['12', '12%'], ['28', '28%'], ['40', '40%'], ['3', '3% (gold)'], ['10', '10% (Australia)'], ['15', '15% (New Zealand)'], ['9', '9% (Singapore)']]), select('mode', 'The amount is', [['add', 'Before GST'], ['in', 'Including GST']]), select('supply', 'Split', [['intra', 'CGST + SGST (same state)'], ['inter', 'IGST (between states)'], ['none', 'No split']])],
    run: ({ n, s }) => {
      const r = Number(s.rate) / 100;
      const net = s.mode === 'add' ? n.amount : n.amount / (1 + r);
      const gst = net * r;
      return { rows: [['Before GST', money(net)], ['GST', money(gst)], ...(s.supply === 'intra' ? ([['CGST', money(gst / 2)], ['SGST', money(gst / 2)]] as [string, Cell][]) : s.supply === 'inter' ? ([['IGST', money(gst)]] as [string, Cell][]) : []), ['Total', money(net + gst)]] };
    },
    about: {
      seo: 'GST Calculator with CGST, SGST and IGST',
      intro: 'A GST calculator that adds GST to a price or takes it out of a total, and splits it into CGST and SGST or IGST the way an Indian invoice needs.',
      notes: ['Within one state the tax is shared equally between CGST and SGST; between states it is charged as IGST.', 'Rates for Australia, New Zealand and Singapore are listed too. Choose **No split** for those.', 'The slab for a product depends on its HSN code, and slabs are revised from time to time, so check the current one.'],
      example: '1,000 before 18% GST\nCGST 90.00, SGST 90.00, total 1,180.00',
      faq: [
        ['How do I calculate GST from an inclusive price?', 'Divide the price by one plus the rate. 1,180 ÷ 1.18 is 1,000, so the GST is 180.'],
        ['What is the difference between CGST, SGST and IGST?', 'CGST goes to the central government and SGST to the state, half each, on sales within a state. IGST covers sales between states and imports and is collected by the centre.'],
        ['Does the split change the total?', 'No. The buyer pays the same amount; only the governments that receive it differ.'],
      ],
    },
  },
  'tip-calculator': {
    fields: [num('bill', 'Bill', 84.5, { min: 0 }), num('tip', 'Tip (%)', 15, { min: 0, max: 1000 }), num('people', 'People', 3, { min: 1, max: 1000, int: true }), check('round', 'Round each share up')],
    run: ({ n, b }) => {
      let total = n.bill * (1 + n.tip / 100);
      let each = total / n.people;
      if (b.round) {
        each = Math.ceil(each - 1e-9);
        total = each * n.people;
      }
      return { rows: [['Each pays', money(each)], ['Total', money(total)], ['Tip', money(total - n.bill)], ['Tip each', money((total - n.bill) / n.people)]] };
    },
    about: {
      seo: 'Tip Calculator and Bill Splitter',
      intro: 'A tip calculator and bill splitter: enter the bill, the tip percentage and the number of people to see the tip, the total and what each person pays.',
      notes: ['The tip is a percentage of the bill you enter. To tip on the amount before tax, enter that amount.', 'Rounding up makes each share a whole number and adds the difference to the tip.', 'The split is even; for separate orders, run each person’s part on its own.'],
      example: 'Bill 84.50, 15%, 3 people\nTip 12.68, total 97.18, each pays 32.39',
      faq: [
        ['How much should I tip?', 'It varies by country. In US restaurants 15% to 20% is usual, in much of Europe rounding up or 5% to 10% is enough, and in Japan tipping is not expected.'],
        ['Should I tip before or after tax?', 'Either is accepted. Tipping on the pre-tax amount is slightly less; many card machines work from the total including tax.'],
        ['How do I work out a 20% tip in my head?', 'Move the decimal point one place left for 10%, then double it: 84.50 gives 8.45, so 16.90.'],
      ],
    },
  },
  'salary-calculator': {
    lead: false,
    fields: [pos('amount', 'Pay', 25), select('per', 'Paid per', ['Hour', 'Day', 'Week', 'Fortnight', 'Month', 'Year']), pos('hours', 'Hours a week', 40, { max: 168 }), pos('days', 'Days a week', 5, { max: 7 }), pos('weeks', 'Paid weeks a year', 52, { max: 53 })],
    run: ({ n, s }) => {
      const perYear: Record<string, number> = { Hour: n.hours * n.weeks, Day: n.days * n.weeks, Week: n.weeks, Fortnight: n.weeks / 2, Month: 12, Year: 1 };
      const year = n.amount * perYear[s.per];
      const label: Record<string, string> = { Hour: 'Per hour', Day: 'Per day', Week: 'Per week', Fortnight: 'Per fortnight', Month: 'Per month', Year: 'Per year' };
      return { rows: Object.entries(perYear).reverse().map(([k, v]): [string, Cell] => [label[k], money(year / v)]) };
    },
    about: {
      seo: 'Salary Calculator: Hourly to Annual Pay',
      intro: 'A salary calculator that converts pay between hourly, daily, weekly, fortnightly, monthly and yearly, for the hours and paid weeks you actually work.',
      notes: ['Yearly pay is the starting point: an hourly wage × hours a week × paid weeks a year.', 'Lower the paid weeks to leave out unpaid holiday.', 'All figures are before tax.'],
      example: '25 an hour, 40 hours, 52 weeks\n52,000 a year, 4,333.33 a month',
      faq: [
        ['How do I convert an hourly wage to a salary?', 'Multiply by the hours in a week and then by 52. For 40 hours that is the wage × 2,080.'],
        ['Why is a month not four weeks of pay?', 'A year has 52 weeks, so an average month has 4.33. Four weeks of pay is about 8% less than a month’s salary.'],
        ['Is this take-home pay?', 'No. Income tax, social security and pension contributions differ by country and situation and are not deducted.'],
      ],
    },
  },
  'overtime-pay-calculator': {
    fields: [pos('rate', 'Hourly rate', 20), num('hours', 'Regular hours', 40, { min: 0, max: 168 }), num('ot', 'Overtime hours', 6, { min: 0, max: 168 }), num('mult', 'Overtime multiplier', 1.5, { min: 1, max: 10 }), num('dt', 'Double-time hours', 0, { min: 0, max: 168 })],
    run: ({ n }) => {
      const reg = n.rate * n.hours;
      const ot = n.rate * n.mult * n.ot;
      const dt = n.rate * 2 * n.dt;
      const hours = n.hours + n.ot + n.dt;
      if (hours > 168) throw new Error('A week has only 168 hours. Lower the hours.');
      return { rows: [['Total pay', money(reg + ot + dt)], ['Regular pay', money(reg)], ['Overtime pay', money(ot)], ['Double-time pay', money(dt)], ['Overtime rate', money(n.rate * n.mult)], ...(hours ? ([['Average hourly pay', money((reg + ot + dt) / hours)]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Overtime Pay Calculator: Time and a Half',
      intro: 'An overtime pay calculator for time and a half, double time or any other multiplier, showing regular pay, overtime pay and the total for the week.',
      notes: ['Overtime pay = hourly rate × multiplier × overtime hours.', 'Double-time hours are always paid at twice the hourly rate.', 'Which hours count as overtime depends on the law and your contract; in the US it is normally anything over 40 a week.'],
      example: '20 an hour, 40 hours plus 6 at 1.5×\nTotal pay 980.00',
      faq: [
        ['What is time and a half?', 'One and a half times the normal hourly rate. At 20 an hour, overtime is paid at 30.'],
        ['Is overtime taxed more?', 'Not at a special rate in most countries. It can fall into a higher tax band or have more withheld from that payslip, which is settled over the year.'],
        ['Do salaried staff get overtime?', 'It depends on the country, the salary and the duties. In the US, exempt employees do not; check the contract and local rules.'],
      ],
    },
  },
  'commission-calculator': {
    fields: [num('sales', 'Sales', 50000, { min: 0 }), num('rate', 'Commission (%)', 5, { min: 0, max: 100 }), num('base', 'Base pay', 2000, { min: 0 }), num('over', 'Higher rate above', '', { optional: true, min: 0, hint: 'Leave blank for one flat rate.' }), num('rate2', 'Higher rate (%)', 8, { min: 0, max: 100, when: (r) => r.over !== '' })],
    run: ({ n }) => {
      const tiered = !Number.isNaN(n.over);
      const low = tiered ? Math.min(n.sales, n.over) : n.sales;
      const c = (low * n.rate + (n.sales - low) * (tiered ? n.rate2 : 0)) / 100;
      return { rows: [['Commission', money(c)], ['Total pay', money(n.base + c)], ...(n.sales > 0 ? ([['Effective rate', percent((c / n.sales) * 100)]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'Commission Calculator with Tiered Rates',
      intro: 'A commission calculator for sales staff and agents: a flat percentage or two tiers with a higher rate above a threshold, plus any base pay.',
      notes: ['With a threshold, only the sales above it earn the higher rate, the usual accelerator arrangement.', 'The effective rate is the total commission as a share of all sales.', 'Refunds, draws and caps are not modelled.'],
      example: 'Sales 50,000 at 5%, base 2,000\nCommission 2,500.00, total 4,500.00',
      faq: [
        ['How is sales commission calculated?', 'Multiply the sales value by the commission rate. 5% of 50,000 is 2,500.'],
        ['What is tiered commission?', 'A higher rate applies once sales pass a target. Usually it covers only the part above the target; some plans apply it to everything, so check yours.'],
        ['Is commission paid on revenue or profit?', 'Either, depending on the plan. For commission on profit, enter the gross profit in place of the sales value.'],
      ],
    },
  },
  'credit-card-payoff-calculator': {
    fields: [pos('balance', 'Balance', 5000), rate('rate', 'APR (%)', 22), pos('pay', 'Payment a month', 200)],
    run: ({ n }) => {
      const s = schedule(n.balance, n.rate / 1200, n.pay, 1200);
      if ((s.length && s[s.length - 1].balance) > 0) throw new Error('At that payment the balance takes more than 100 years to clear. Increase the payment.');
      const interest = sum(s.map((x) => x.interest));
      const rows: Cell[][] = [];
      for (const extra of [0, 25, 50, 100, 200]) {
        const t = schedule(n.balance, n.rate / 1200, n.pay + extra);
        rows.push([money(n.pay + extra), months(t.length), money(sum(t.map((x) => x.interest)))]);
      }
      return { rows: [['Paid off in', months(s.length)], ['Total interest', money(interest)], ['Total paid', money(n.balance + interest)]], table: { caption: 'If you paid more', head: ['A month', 'Paid off in', 'Interest'], rows } };
    },
    about: {
      intro: 'A credit card payoff calculator that shows how long a balance takes to clear at a fixed monthly payment, the interest it costs, and what paying more saves.',
      notes: ['Interest is charged monthly at one twelfth of the APR, and the payment is made at the end of each month.', 'It assumes no new purchases, fees or rate changes.', 'If the payment does not even cover the interest, the page says so instead of giving a date.'],
      example: '5,000 at 22% paying 200 a month\nPaid off in 2 years 10 months, interest 1,749.88',
      faq: [
        ['Why does the minimum payment take so long?', 'The minimum is often a small percentage of the balance, so it shrinks as the balance does and mostly covers interest. A fixed payment clears the debt far sooner.'],
        ['Should I clear the card or save first?', 'Card rates are usually far above savings rates, so paying the card down normally wins once you have a small emergency fund.'],
        ['Does paying twice a month help?', 'Slightly, because most cards charge interest on the daily balance. Paying more in total matters much more than the timing.'],
      ],
    },
  },
  'debt-to-income-calculator': {
    fields: [pos('income', 'Gross monthly income', 6000), num('housing', 'Rent or mortgage', 1500, { min: 0 }), num('car', 'Car loans', 300, { min: 0 }), num('cards', 'Card minimum payments', 100, { min: 0 }), num('other', 'Other debt payments', 0, { min: 0 })],
    run: ({ n }) => {
      const debt = n.housing + n.car + n.cards + n.other;
      const dti = (debt / n.income) * 100;
      return { rows: [['Debt-to-income ratio', percent(dti)], ['Housing ratio', percent((n.housing / n.income) * 100)], ['Monthly debt', money(debt)], ['Room up to 36%', money(Math.max(0, n.income * 0.36 - debt))]], note: dti <= 36 ? 'At or below 36%, the level many lenders prefer.' : dti <= 43 ? 'Between 36% and 43%: many lenders still accept this, some with conditions.' : 'Above 43%: many mortgage lenders treat this as high.', tone: dti <= 36 ? 'success' : 'info' };
    },
    about: {
      seo: 'Debt-to-Income Ratio Calculator (DTI)',
      intro: 'A debt-to-income calculator that divides your monthly debt payments by gross income, the ratio lenders check, and shows how much room is left.',
      notes: ['DTI = monthly debt payments ÷ gross monthly income × 100.', 'The housing ratio, or front-end ratio, counts only rent or mortgage.', 'Living costs such as food, utilities and phone bills are not debt and are left out.', 'The 36% and 43% lines are common in US lending; other countries and lenders use their own.'],
      example: 'Income 6,000, debts 1,900\nDTI 31.67%',
      faq: [
        ['What is a good debt-to-income ratio?', 'Below 36% is generally seen as comfortable. Between 36% and 43% borrowing gets harder, and above that many mortgage lenders decline.'],
        ['Do I use gross or net income?', 'Gross income, before tax, because that is what lenders use.'],
        ['How can I lower my DTI?', 'Pay off debts with a high monthly payment for their size, avoid new borrowing, or raise income. Paying a card down lowers its minimum payment too.'],
      ],
    },
  },
  'refinance-calculator': {
    lead: 'Saving a month',
    fields: [pos('balance', 'Remaining balance', 250000), rate('rate', 'Current rate (%)', 7), pos('left', 'Months left', 300, { int: true, max: 600 }), rate('rate2', 'New rate (%)', 5.75), pos('term', 'New term (months)', 300, { int: true, max: 600 }), num('costs', 'Refinancing costs', 4000, { min: 0 })],
    run: ({ n }) => {
      const a = payment(n.balance, n.rate / 1200, n.left);
      const b = payment(n.balance, n.rate2 / 1200, n.term);
      const save = a - b;
      const life = a * n.left - (b * n.term + n.costs);
      return {
        rows: [['Current payment', money(a)], ['New payment', money(b)], ['Saving a month', money(save)], ['Costs recovered in', n.costs === 0 ? 'At once' : save > 0 ? months(Math.ceil(n.costs / save)) : 'Never'], ['Saving over the loan', money(life)]],
        note: life < 0 && save > 0 ? 'The monthly payment falls, but you pay more in total because the new loan runs longer or the costs are high.' : undefined,
      };
    },
    about: {
      seo: 'Refinance Calculator: Break-Even and Savings',
      intro: 'A refinance calculator that compares your current loan with a new one: the monthly saving, how long the costs take to recover, and the lifetime saving.',
      notes: ['Both payments are worked out on the same remaining balance.', 'Costs recovered in = refinancing costs ÷ monthly saving, rounded up. Leaving before then means a loss.', 'The lifetime figure compares everything still to be paid on each loan, costs included.'],
      example: '250,000, 300 months, 7% to 5.75%, costs 4,000\nSaving 194.18 a month, recovered in 1 year 9 months',
      faq: [
        ['When is refinancing worth it?', 'When you will keep the loan past the point at which the monthly savings have repaid the costs, and the total still to pay goes down.'],
        ['Why can a lower rate cost more in total?', 'Because the new loan may run longer. Stretching 20 remaining years to 30 lowers the payment but adds ten years of interest.'],
        ['What costs should I include?', 'Arrangement and valuation fees, legal work, points, and any early-repayment charge on the current loan.'],
      ],
    },
  },
  'loan-comparison-calculator': {
    fields: [pos('a', 'Loan A: amount', 20000), rate('ar', 'Loan A: rate (%)', 6), pos('am', 'Loan A: months', 60, { int: true, max: 600 }), num('af', 'Loan A: fees', 0, { min: 0 }), pos('b', 'Loan B: amount', 20000), rate('br', 'Loan B: rate (%)', 5), pos('bm', 'Loan B: months', 60, { int: true, max: 600 }), num('bf', 'Loan B: fees', 400, { min: 0 })],
    run: ({ n }) => {
      const one = (p: number, r: number, m: number, f: number) => {
        const pay = payment(p, r / 1200, m);
        return [pay, pay * m - p, f, pay * m - p + f];
      };
      const A = one(n.a, n.ar, n.am, n.af);
      const B = one(n.b, n.br, n.bm, n.bf);
      const gap = Math.abs(A[3] - B[3]);
      return {
        note: gap < 0.005 ? 'Both loans cost the same.' : `Loan ${A[3] < B[3] ? 'A' : 'B'} costs less in total.`,
        rows: [['Difference in cost', money(gap)], ['Difference a month', money(Math.abs(A[0] - B[0]))]],
        table: { caption: 'Side by side', head: ['', 'Loan A', 'Loan B'], rows: ['Monthly payment', 'Total interest', 'Fees', 'Total cost of borrowing'].map((l, i) => [l, money(A[i]), money(B[i])]) },
      };
    },
    about: {
      intro: 'A loan comparison calculator that sets two offers side by side: monthly payment, interest, fees and the total cost of borrowing for each.',
      notes: ['The cost of borrowing is the interest plus the fees, so a low rate with a high fee is compared fairly.', 'Amounts and terms may differ, but the comparison is most useful when both loans lend the same amount.', 'Fees are assumed to be paid up front, not added to the loan.'],
      example: '20,000 over 60 months: A at 6%, B at 5% with a 400 fee\nB costs less by 153.88',
      faq: [
        ['Should I pick the lower rate or the lower fee?', 'Compare the total cost. A fee matters more on a short or small loan, a rate matters more on a long or large one.'],
        ['Why does the longer loan have a smaller payment but a higher cost?', 'The same debt is spread over more months, so each payment is smaller but interest runs for longer.'],
        ['Is this the same as comparing APRs?', 'APR folds fees into one yearly rate, which helps when the terms match. The total cost in money is easier to compare when they do not.'],
      ],
    },
  },
  'rule-of-72-calculator': {
    fields: [select('mode', 'Work out', [['time', 'Years to double'], ['rate', 'Rate needed']]), num('rate', 'Annual rate (%)', 8, { gt: 0, max: 1000, when: (r) => r.mode === 'time' }), pos('years', 'Years to double in', 10, { max: 1000, when: (r) => r.mode === 'rate' })],
    run: ({ n, s }) =>
      s.mode === 'time'
        ? { rows: [['Rule of 72', unit(72 / n.rate, 'years', 2)], ['Exact, compounded yearly', unit(Math.LN2 / Math.log1p(n.rate / 100), 'years', 3)], ['To triple', unit(Math.log(3) / Math.log1p(n.rate / 100), 'years', 3)], ['To grow tenfold', unit(Math.LN10 / Math.log1p(n.rate / 100), 'years', 3)]] }
        : { rows: [['Rule of 72', percent(72 / n.years)], ['Exact, compounded yearly', percent((2 ** (1 / n.years) - 1) * 100, 3)]] },
    about: {
      intro: 'A rule of 72 calculator: divide 72 by the yearly rate to estimate how long money takes to double, and compare the estimate with the exact answer.',
      notes: ['The estimate is 72 ÷ rate; the exact time is ln 2 ÷ ln(1 + rate).', 'The rule is closest around 8% and drifts for very low or very high rates, which is why both are shown.', 'It works for anything that grows at a steady rate, including inflation and debt.'],
      example: '8% a year\nRule of 72: 9 years. Exact: 9.006 years',
      faq: [
        ['What is the rule of 72?', 'A mental shortcut: 72 divided by the yearly percentage gives the approximate years for a sum to double.'],
        ['Why 72 and not 70?', '70 is closer for continuous growth and low rates, but 72 is accurate around 8% and divides neatly by 2, 3, 4, 6, 8, 9 and 12.'],
        ['Can I use it for inflation?', 'Yes. At 3% inflation prices double, and cash loses half its value, in about 24 years.'],
      ],
    },
  },
  'apr-to-apy-calculator': {
    fields: [select('mode', 'Convert', [['apy', 'APR to APY'], ['apr', 'APY to APR']]), num('rate', 'Rate (%)', 12, { min: 0, max: 1000 }), select('freq', 'Compounded', [...COMPOUND, ['52', 'Weekly'], ['0', 'Continuously']])],
    run: ({ n, s }) => {
      const f = Number(s.freq);
      const r = n.rate / 100;
      const apy = (x: number, k: number) => (k ? Math.expm1(k * Math.log1p(x / k)) : Math.expm1(x));
      const apr = (y: number, k: number) => (k ? k * Math.expm1(Math.log1p(y) / k) : Math.log1p(y));
      const go = s.mode === 'apy' ? apy : apr;
      const names: [string, number][] = [['Yearly', 1], ['Half-yearly', 2], ['Quarterly', 4], ['Monthly', 12], ['Weekly', 52], ['Daily', 365], ['Continuously', 0]];
      const label = s.mode === 'apy' ? 'APY' : 'APR';
      return { rows: [[label, percent(go(r, f) * 100, 4)]], table: { caption: 'Every compounding period', head: ['Compounded', label], rows: names.map(([l, k]) => [l, percent(go(r, k) * 100, 4)]) } };
    },
    about: {
      seo: 'APR to APY Calculator and Converter',
      intro: 'An APR to APY calculator that converts a quoted yearly rate to the rate you really earn or pay after compounding, and back, for any compounding period.',
      notes: ['APY = (1 + APR ÷ n)ⁿ − 1, where n is the number of compounding periods a year.', 'Continuous compounding uses e^APR − 1.', 'The table shows the same rate under every period, so you can see how little daily compounding adds over monthly.'],
      example: '12% APR compounded monthly\nAPY 12.6825%',
      faq: [
        ['What is the difference between APR and APY?', 'APR is the yearly rate without compounding; APY includes it. Lenders tend to advertise APR and savings accounts APY, because each looks better that way.'],
        ['Is APY the same as AER or EAR?', 'Yes, in substance. AER is the UK name and effective annual rate the textbook one for the rate after compounding.'],
        ['Does a loan’s APR include fees?', 'In many countries the advertised APR must include certain fees. This converter only deals with compounding, not fees.'],
      ],
    },
  },
  'present-value-calculator': {
    fields: [num('fv', 'Future amount', 10000, { min: 0 }), num('rate', 'Discount rate a year (%)', 5, { gt: -100, max: 1000 }), num('years', 'Years', 8, { min: 0, max: 500 }), num('pmt', 'Payment each year', 0, { min: 0 })],
    run: ({ n }) => {
      const r = n.rate / 100;
      const f = (1 + r) ** -n.years;
      const lump = n.fv * f;
      const annuity = r === 0 ? n.pmt * n.years : (n.pmt * (1 - f)) / r;
      return { rows: [['Present value', money(lump + annuity)], ['Of the future amount', money(lump)], ['Of the payments', money(annuity)], ['Discount factor', fix(f, 6)]] };
    },
    about: {
      intro: 'A present value calculator that discounts a future sum, a stream of equal yearly payments, or both, to what they are worth today at your chosen rate.',
      notes: ['A single sum is divided by (1 + rate)^years.', 'Payments are treated as an ordinary annuity: one at the end of each year.', 'The discount factor is what 1 unit received at the end is worth now.'],
      example: '10,000 in 8 years at 5%\nPresent value 6,768.39',
      faq: [
        ['What is present value?', 'The amount you would need today, invested at the discount rate, to end up with the future sum.'],
        ['How do I choose a discount rate?', 'Use the return you could get elsewhere at similar risk, or expected inflation if you only want to adjust for prices.'],
        ['What does present value have to do with lottery payouts?', 'A prize paid over 30 years is worth less than its headline. The lump-sum option is roughly the present value of those payments.'],
      ],
    },
  },
  'future-value-calculator': {
    fields: [num('pv', 'Present amount', 1000, { min: 0 }), num('rate', 'Rate a period (%)', 5, { gt: -100, max: 1000 }), num('n', 'Periods', 10, { min: 0, max: 2000 }), num('pmt', 'Payment each period', 100, { min: 0 }), select('when', 'Payments made at', [['0', 'End of period'], ['1', 'Start of period']])],
    run: ({ n, s }) => {
      const r = n.rate / 100;
      const f = (1 + r) ** n.n;
      const a = n.pmt * (r === 0 ? n.n : (f - 1) / r) * (s.when === '1' ? 1 + r : 1);
      const paid = n.pv + n.pmt * n.n;
      return { rows: [['Future value', money(n.pv * f + a)], ['Of the present amount', money(n.pv * f)], ['Of the payments', money(a)], ['Growth', money(n.pv * f + a - paid)]] };
    },
    about: {
      seo: 'Future Value Calculator (FV) with Payments',
      intro: 'A future value calculator for a lump sum with regular payments, made at the start or end of each period, like the FV function in a spreadsheet.',
      notes: ['The rate and the payments are per period: use a monthly rate with a number of months.', 'Payments at the start of a period earn one more period of growth than payments at the end.', 'It matches Excel’s FV(rate, n, −payment, −present, type).'],
      example: '1,000 now and 100 a period at 5% for 10 periods\nFuture value 2,886.68',
      faq: [
        ['What is the future value formula?', 'FV = PV × (1 + r)ⁿ + PMT × ((1 + r)ⁿ − 1) ÷ r, with the second part multiplied by (1 + r) when payments come at the start.'],
        ['How do I use it for monthly saving?', 'Divide the yearly rate by 12, multiply the years by 12, and enter the monthly amount as the payment.'],
        ['What is an annuity due?', 'A series of payments made at the start of each period, like rent. An ordinary annuity pays at the end, like most loans.'],
      ],
    },
  },
  'annuity-calculator': {
    fields: [pos('pot', 'Starting pot', 300000), rate('rate', 'Annual growth (%)', 4), select('mode', 'Work out', [['pay', 'Income for a fixed time'], ['time', 'How long it lasts']]), pos('years', 'Years of income', 25, { max: 100, when: (r) => r.mode === 'pay' }), pos('pay', 'Income a month', 1800, { when: (r) => r.mode === 'time' })],
    run: ({ n, s }) => {
      const r = n.rate / 1200;
      if (s.mode === 'pay') {
        const m = Math.max(1, Math.round(n.years * 12));
        const pay = payment(n.pot, r, m);
        return { rows: [['Income a month', money(pay)], ['Income a year', money(pay * 12)], ['Total paid out', money(pay * m)], ['Growth', money(pay * m - n.pot)]] };
      }
      if (n.pay <= n.pot * r) return { rows: [['Lasts', 'Indefinitely'], ['Growth a month', money(n.pot * r)]], note: 'The growth covers the income, so the pot never runs out at this rate.', tone: 'success' };
      const m = r === 0 ? n.pot / n.pay : -Math.log1p((-n.pot * r) / n.pay) / Math.log1p(r);
      if (m > 12000) throw new Error('At that income the pot lasts more than 1,000 years. Enter a larger income.');
      return { rows: [['Lasts', months(Math.floor(m + 1e-9))], ['Total paid out', money(n.pay * m)]] };
    },
    about: {
      seo: 'Annuity Calculator: Income from a Lump Sum',
      intro: 'An annuity calculator that turns a pot of money into a steady monthly income for a set number of years, or shows how long a chosen income will last.',
      notes: ['Payments are made at the end of each month while the rest of the pot keeps growing at one twelfth of the yearly rate.', 'If growth covers the income, the page says the pot lasts indefinitely.', 'This is the arithmetic of a drawdown, not a quote for a lifetime annuity, which depends on age and health.'],
      example: '300,000 at 4% over 25 years\nIncome 1,583.51 a month',
      faq: [
        ['How much income will my savings give me?', 'Choose how many years it must last and a growth rate you believe in; the calculator finds the level payment that empties the pot on the last month.'],
        ['Does it allow for inflation?', 'Use a real rate: subtract inflation from the growth rate, and the income keeps its buying power.'],
        ['Is this an insurance annuity?', 'No. An insurer pays for life and prices that risk. Here the income simply stops when the money runs out.'],
      ],
    },
  },
  'depreciation-calculator': {
    fields: [pos('cost', 'Purchase cost', 20000), num('salvage', 'Salvage value', 2000, { min: 0 }), pos('life', 'Useful life (years)', 5, { int: true, max: 100 }), select('method', 'Method', [['sl', 'Straight line'], ['ddb', 'Double declining balance'], ['syd', 'Sum of the years’ digits']])],
    run: ({ n, s }) => {
      if (n.salvage > n.cost) throw new Error('The salvage value cannot be more than the cost.');
      let book = n.cost;
      let total = 0;
      const rows = Array.from({ length: n.life }, (_, i): Cell[] => {
        const base = n.cost - n.salvage;
        const d =
          s.method === 'sl' ? base / n.life
          : s.method === 'syd' ? (base * (n.life - i)) / ((n.life * (n.life + 1)) / 2)
          : Math.min((book * 2) / n.life, book - n.salvage);
        book -= d;
        total += d;
        return [i + 1, money(d), money(total), money(book)];
      });
      return { rows: [['First year', rows[0][1]], ['Total depreciation', money(total)], ['Final book value', money(book)]], table: { caption: 'Schedule', head: ['Year', 'Depreciation', 'Accumulated', 'Book value'], rows } };
    },
    about: {
      seo: 'Depreciation Calculator: 3 Methods with Schedule',
      intro: 'A depreciation calculator with a yearly schedule for the straight-line, double declining balance and sum-of-the-years’-digits methods.',
      notes: ['Straight line spreads cost less salvage evenly over the life.', 'Double declining balance takes 2 ÷ life of the book value each year and stops at the salvage value. It does not switch to straight line.', 'Sum of the years’ digits weights early years more heavily, but always ends on the salvage value.', 'Tax systems such as MACRS use their own tables and are not covered.'],
      example: '20,000, salvage 2,000, 5 years, straight line\n3,600 a year',
      faq: [
        ['Which depreciation method should I use?', 'Straight line is simplest and suits assets that wear evenly. Declining methods suit things that lose value quickly, such as vehicles and computers. Your accounting standard may decide for you.'],
        ['What is salvage value?', 'What the asset is expected to fetch at the end of its useful life. It is not depreciated.'],
        ['Is this what I can deduct for tax?', 'Not necessarily. Tax rules set their own methods, rates and first-year allowances.'],
      ],
    },
  },
  'bond-price-calculator': {
    fields: [pos('face', 'Face value', 1000), num('coupon', 'Coupon rate (%)', 5, { min: 0, max: 100 }), num('ytm', 'Yield to maturity (%)', 6, { min: 0, max: 100 }), pos('years', 'Years to maturity', 10, { max: 100 }), select('freq', 'Coupons a year', [['2', 'Two'], ['1', 'One'], ['4', 'Four'], ['12', 'Twelve']])],
    run: ({ n, s }) => {
      const f = Number(s.freq);
      const count = Math.max(1, Math.round(n.years * f));
      const c = (n.face * n.coupon) / 100 / f;
      const y = n.ytm / 100 / f;
      let price = 0;
      let weighted = 0;
      for (let i = 1; i <= count; i++) {
        const pv = (c + (i === count ? n.face : 0)) / (1 + y) ** i;
        price += pv;
        weighted += (pv * i) / f;
      }
      const mac = weighted / price;
      return { rows: [['Price', money(price)], ['Price per 100', money((price / n.face) * 100)], ['Current yield', percent(((c * f) / price) * 100, 3)], ['Macaulay duration', unit(mac, 'years', 3)], ['Modified duration', fix(mac / (1 + y), 3)], ['Trades at', Math.abs(price - n.face) < 0.005 ? 'Par' : price > n.face ? 'A premium' : 'A discount']] };
    },
    about: {
      seo: 'Bond Price Calculator with Duration',
      intro: 'A bond price calculator that discounts the coupons and face value at a yield to maturity, and adds current yield and Macaulay and modified duration.',
      notes: ['Price = the sum of every coupon and the face value, each divided by (1 + yield ÷ n) to the power of its period.', 'It prices the bond on a coupon date, so there is no accrued interest.', 'Modified duration estimates the percentage fall in price for a one-point rise in yield.', 'Set the coupon to 0 for a zero-coupon bond.'],
      example: 'Face 1,000, coupon 5%, yield 6%, 10 years, twice a year\nPrice 925.61',
      faq: [
        ['Why do bond prices fall when yields rise?', 'The coupons are fixed. When new bonds pay more, an older bond has to become cheaper to give a buyer the same return.'],
        ['What does trading at a discount mean?', 'The price is below face value, because the coupon is lower than the yield the market wants.'],
        ['What does duration tell me?', 'How sensitive the price is to yields. With a modified duration of 7.7, a one-point rise in yield cuts the price by about 7.7%.'],
      ],
    },
  },
  'stock-average-calculator': {
    fields: [{ k: 'lots', label: 'Purchases: shares and price', type: 'area', value: '', sample: '10 150\n20 120\n15 100', hint: 'One purchase per line: number of shares, then price per share.' }, pos('price', 'Current price', 130, { optional: true }), num('fee', 'Fee per purchase', 0, { min: 0 })],
    run: ({ n, s }) => {
      const lots = s.lots.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
        const [q, p, ...rest] = numberList(l.replace(/[@x×]/gi, ' '));
        if (!(q > 0) || !(p >= 0) || rest.length) throw new Error(`Line ${i + 1}: enter the number of shares and the price, for example “10 150”.`);
        return [q, p];
      });
      const shares = sum(lots.map(([q]) => q));
      const cost = sum(lots.map(([q, p]) => q * p)) + n.fee * lots.length;
      const rows: [string, Cell][] = [['Average price', money(cost / shares)], ['Shares', shares], ['Total cost', money(cost)]];
      if (!Number.isNaN(n.price)) {
        const gain = shares * n.price - cost;
        rows.push(['Value now', money(shares * n.price)], [gain < 0 ? 'Loss' : 'Gain', money(Math.abs(gain))]);
        if (cost > 0) rows.push(['Return', percent((gain / cost) * 100)]);
      }
      return { rows };
    },
    about: {
      seo: 'Stock Average Calculator: Average Cost per Share',
      intro: 'A stock average calculator that combines any number of purchases into one average price per share, and shows the gain or loss at the current price.',
      notes: ['Average price = total cost, including fees, ÷ total shares.', 'Fractional shares are fine, and the same sum works for crypto and funds.', 'Sales are not handled: tax rules differ on which shares count as sold first.'],
      example: '10 at 150, 20 at 120, 15 at 100\nAverage 120.00 for 45 shares',
      faq: [
        ['How do I calculate my average share price?', 'Add up what every purchase cost and divide by the number of shares. Averaging the prices alone is wrong unless each purchase was the same size.'],
        ['What does averaging down mean?', 'Buying more after a fall, which lowers the average cost and the price at which you break even. It also puts more money into a falling position.'],
        ['Is average cost right for tax?', 'Some countries require it, others use first-in first-out or specific lots. Check the rule where you file.'],
      ],
    },
  },
  'stock-profit-calculator': {
    fields: [pos('qty', 'Shares', 100), num('buy', 'Buy price', 42, { min: 0 }), num('sell', 'Sell price', 50, { min: 0 }), num('bf', 'Buying fee', 5, { min: 0 }), num('sf', 'Selling fee', 5, { min: 0 }), num('tax', 'Tax on gains (%)', 0, { min: 0, max: 100 })],
    run: ({ n }) => {
      const cost = n.qty * n.buy + n.bf;
      const back = n.qty * n.sell - n.sf;
      const gain = back - cost;
      const tax = gain > 0 ? (gain * n.tax) / 100 : 0;
      return { rows: [['Net profit', money(gain - tax)], ...(cost > 0 ? ([['Return', percent(((gain - tax) / cost) * 100)]] as [string, Cell][]) : []), ['Total cost', money(cost)], ['Proceeds', money(back)], ['Tax', money(tax)], ['Break-even sell price', money((cost + n.sf) / n.qty)]] };
    },
    about: {
      seo: 'Stock Profit Calculator with Fees and Tax',
      intro: 'A stock profit calculator that takes buying and selling fees and tax into account, and shows the net profit, the return and the break-even price.',
      notes: ['Profit = shares × sell price − selling fee − (shares × buy price + buying fee).', 'Tax applies only to a gain. Losses are shown before any relief.', 'Dividends and currency conversion are not included.'],
      example: '100 shares, 42 to 50, fees 5 + 5\nProfit 790.00, return 18.79%',
      faq: [
        ['What is the break-even price?', 'The selling price at which the proceeds just cover the purchase and both fees.'],
        ['Does this work for crypto or funds?', 'Yes. Any asset bought and sold at a price per unit works, including fractions of a unit.'],
        ['How are percentage fees entered?', 'Multiply the trade value by the percentage first. A 0.1% fee on 4,200 is 4.20.'],
      ],
    },
  },
  'dividend-calculator': {
    fields: [pos('price', 'Share price', 60), num('div', 'Dividend per share a year', 2.4, { min: 0 }), pos('shares', 'Shares', 100), num('growth', 'Dividend growth a year (%)', 4, { min: -50, max: 100 }), pos('years', 'Years', 10, { int: true, max: 100 })],
    run: ({ n }) => {
      let total = 0;
      const rows = Array.from({ length: n.years }, (_, i): Cell[] => {
        const d = n.div * (1 + n.growth / 100) ** i;
        total += d * n.shares;
        return [i + 1, money(d), money(d * n.shares), percent((d / n.price) * 100), money(total)];
      });
      return { rows: [['Dividend yield', percent((n.div / n.price) * 100, 3)], ['Income a year', money(n.div * n.shares)], ['Income a month', money((n.div * n.shares) / 12)], ['Income over the period', money(total)]], table: { caption: 'Year by year', head: ['Year', 'Per share', 'Income', 'Yield on cost', 'Total'], rows } };
    },
    about: {
      seo: 'Dividend Calculator: Yield and Yearly Income',
      intro: 'A dividend calculator for the yield, the yearly and monthly income from a holding, and how income and yield on cost grow if the dividend rises.',
      notes: ['Yield = yearly dividend per share ÷ share price.', 'Yield on cost divides each later dividend by the price you enter, which shows what your original money is earning.', 'Dividends are taken as cash, not reinvested, and are shown before tax.'],
      example: 'Price 60, dividend 2.40, 100 shares\nYield 4%, income 240.00 a year',
      faq: [
        ['How do I work out dividend yield?', 'Divide the dividends paid over a year by the share price. For a quarterly payer, add up the four payments first.'],
        ['Is a high yield good?', 'Not always. The yield rises when the price falls, which can mean the market expects the dividend to be cut.'],
        ['What is yield on cost?', 'The current dividend divided by what you paid. It rises as the dividend grows, even though the market yield may not.'],
      ],
    },
  },
  'fixed-deposit-calculator': {
    fields: [pos('p', 'Deposit', 100000), rate('rate', 'Annual interest rate (%)', 7), pos('months', 'Term (months)', 24, { max: 1200 }), select('freq', 'Compounded', [['4', 'Quarterly'], ['12', 'Monthly'], ['2', 'Half-yearly'], ['1', 'Yearly']])],
    run: ({ n, s }) => {
      const f = Number(s.freq);
      const v = n.p * (1 + n.rate / 100 / f) ** ((f * n.months) / 12);
      return { rows: [['Maturity value', money(v)], ['Interest', money(v - n.p)], ['Effective yearly yield', percent(((1 + n.rate / 100 / f) ** f - 1) * 100, 3)]] };
    },
    about: {
      seo: 'Fixed Deposit (FD) Calculator',
      intro: 'A fixed deposit calculator for the maturity value and interest on an FD, with quarterly, monthly, half-yearly or yearly compounding.',
      notes: ['Maturity = P × (1 + r ÷ n)^(n × years). Indian banks normally compound quarterly.', 'Part periods are compounded too; a bank may pay simple interest on the odd days, which differs slightly.', 'TDS or other tax on the interest is not deducted.'],
      example: '1,00,000 at 7% for 24 months, quarterly\nMaturity value 1,14,888.18',
      faq: [
        ['How is FD interest calculated?', 'The interest is added to the deposit every quarter and earns interest itself from then on. For a payout FD, interest is paid out and does not compound.'],
        ['Is FD interest taxed?', 'In India it is added to your income and taxed at your slab rate, and the bank deducts TDS above a yearly limit.'],
        ['What if I withdraw early?', 'Banks usually pay the rate for the time the deposit actually ran, less a penalty of around 0.5 to 1 point.'],
      ],
    },
  },
  'recurring-deposit-calculator': {
    fields: [pos('m', 'Monthly deposit', 5000), rate('rate', 'Annual interest rate (%)', 6.5), pos('months', 'Term (months)', 24, { int: true, max: 1200 })],
    run: ({ n }) => {
      const q = 1 + n.rate / 400;
      let total = 0;
      for (let k = n.months; k >= 1; k--) total += n.m * q ** (k / 3);
      return { rows: [['Maturity value', money(total)], ['Deposited', money(n.m * n.months)], ['Interest', money(total - n.m * n.months)]] };
    },
    about: {
      seo: 'Recurring Deposit (RD) Calculator',
      intro: 'A recurring deposit calculator for the maturity value of a fixed monthly deposit, with interest compounded quarterly as Indian banks and post offices do.',
      notes: ['Each instalment earns interest for the months it stays in: M × (1 + r ÷ 4)^(months ÷ 3), added up over all instalments.', 'Deposits are counted from the start of each month.', 'Penalties for missed instalments and tax are not included.'],
      example: '5,000 a month at 6.5% for 24 months\nMaturity value 1,28,425.30',
      faq: [
        ['What is a recurring deposit?', 'A bank deposit you build up with a fixed monthly payment at a rate that is set on the first day.'],
        ['RD or SIP?', 'An RD pays a known rate and the capital is protected by the bank’s deposit cover. A SIP invests in the market, so it can earn more or lose money.'],
        ['Why does my bank’s figure differ slightly?', 'Banks may count exact days and round each quarter. The gap is normally a few rupees.'],
      ],
    },
  },
  'cpm-calculator': {
    lead: false,
    fields: [select('mode', 'Work out', [['cpm', 'CPM'], ['cost', 'Cost'], ['imp', 'Impressions']]), num('cost', 'Cost', 250, { min: 0, when: (r) => r.mode !== 'cost' }), pos('imp', 'Impressions', 50000, { when: (r) => r.mode !== 'imp' }), pos('cpm', 'CPM', 5, { when: (r) => r.mode !== 'cpm' }), num('ctr', 'Click-through rate (%)', 1, { min: 0, max: 100, optional: true })],
    run: ({ n, s }) => {
      const cost = s.mode === 'cost' ? (n.cpm * n.imp) / 1000 : n.cost;
      const imp = s.mode === 'imp' ? (n.cost / n.cpm) * 1000 : n.imp;
      const clicks = (imp * n.ctr) / 100;
      return { rows: [['CPM', money(s.mode === 'cpm' ? (cost / imp) * 1000 : n.cpm)], ['Cost', money(cost)], ['Impressions', Math.round(imp)], ...(clicks > 0 ? ([['Clicks', Math.round(clicks)], ['Cost per click', money(cost / clicks)]] as [string, Cell][]) : [])] };
    },
    about: {
      seo: 'CPM Calculator: Cost per Thousand Impressions',
      intro: 'A CPM calculator that finds the cost per thousand impressions, the budget or the impressions from the other two, with clicks and cost per click.',
      notes: ['CPM = cost ÷ impressions × 1,000.', 'Add a click-through rate to see the clicks and the effective cost per click.', 'For publishers the same sum gives RPM: revenue ÷ page views × 1,000.'],
      example: '250 for 50,000 impressions\nCPM 5.00; at 1% CTR, CPC 0.50',
      faq: [
        ['What does CPM stand for?', 'Cost per mille, mille being Latin for thousand: the price of a thousand ad impressions.'],
        ['What is the difference between CPM and CPC?', 'With CPM you pay for views, with CPC for clicks. CPC = CPM ÷ (10 × click-through rate in percent).'],
        ['What is a good CPM?', 'It varies widely by country, audience, format and season. Compare the cost per click or per sale instead of the CPM alone.'],
      ],
    },
  },
  'conversion-rate-calculator': {
    fields: [pos('va', 'Visitors A', 10000, { int: true }), num('ca', 'Conversions A', 300, { min: 0, int: true }), pos('vb', 'Visitors B', 10000, { int: true }), num('cb', 'Conversions B', 360, { min: 0, int: true })],
    run: ({ n }) => {
      if (n.ca > n.va || n.cb > n.vb) throw new Error('Conversions cannot be more than visitors.');
      const a = n.ca / n.va;
      const b = n.cb / n.vb;
      const pool = (n.ca + n.cb) / (n.va + n.vb);
      const se = Math.sqrt(pool * (1 - pool) * (1 / n.va + 1 / n.vb));
      const rows: [string, Cell][] = [['Rate A', percent(a * 100, 3)], ['Rate B', percent(b * 100, 3)]];
      if (a > 0) rows.push(['Uplift of B over A', percent((b / a - 1) * 100)]);
      if (se === 0) return { rows, note: 'Both versions have the same rate, so there is nothing to test.' };
      const z = (b - a) / se;
      const p = 2 * (1 - normalCdf(Math.abs(z)));
      rows.push(['z-score', fix(z, 4)], ['p-value (two-sided)', p < 0.0001 ? 'below 0.0001' : fix(p, 4)]);
      return { rows, note: p < 0.05 ? 'The difference is significant at the 95% level.' : 'The difference is not significant at the 95% level: it could well be chance.', tone: p < 0.05 ? 'success' : 'info' };
    },
    about: {
      seo: 'Conversion Rate Calculator and A/B Test Significance',
      intro: 'A conversion rate calculator with an A/B test check: compare two versions, see the uplift, and find out whether the difference is statistically significant.',
      notes: ['Conversion rate = conversions ÷ visitors × 100.', 'Significance comes from a two-sided two-proportion z-test with a pooled standard error.', 'Decide the sample size before the test. Stopping as soon as the result looks significant makes false winners much more likely.', 'With only a handful of conversions the normal approximation is unreliable.'],
      example: 'A 300 of 10,000, B 360 of 10,000\nUplift 20%, p-value 0.0175',
      faq: [
        ['How do I calculate conversion rate?', 'Divide the people who did the thing you wanted by everyone who could have, and multiply by 100. 300 sales from 10,000 visitors is 3%.'],
        ['What does the p-value mean?', 'The chance of seeing a gap at least this big if both versions really performed the same. Below 0.05 is the usual line.'],
        ['How many visitors does an A/B test need?', 'More than most people expect. Detecting a rise from 3% to 3.6% with 80% power takes roughly 14,000 visitors per version.'],
      ],
    },
  },
  'roas-calculator': {
    fields: [pos('spend', 'Ad spend', 2000), num('rev', 'Revenue from ads', 9000, { min: 0 }), num('margin', 'Gross margin (%)', 40, { gt: 0, max: 100 })],
    run: ({ n }) => {
      const roas = n.rev / n.spend;
      const profit = (n.rev * n.margin) / 100 - n.spend;
      return { rows: [['ROAS', `${fix(roas, 2)}×`], ['ROAS as a percentage', percent(roas * 100)], ['ACoS', n.rev > 0 ? percent((n.spend / n.rev) * 100) : 'No revenue'], ['Break-even ROAS', `${fix(100 / n.margin, 2)}×`], [profit < 0 ? 'Loss after ads' : 'Profit after ads', money(Math.abs(profit))]], note: profit >= 0 ? 'The ads cover their cost at this margin.' : 'At this margin the ads cost more than they bring in.', tone: profit >= 0 ? 'success' : 'info' };
    },
    about: {
      seo: 'ROAS Calculator with Break-Even ROAS',
      intro: 'A ROAS calculator that divides ad revenue by ad spend, works out the break-even ROAS for your margin and shows the profit left after advertising.',
      notes: ['ROAS = revenue from ads ÷ ad spend.', 'Break-even ROAS = 1 ÷ gross margin. At a 40% margin you need 2.5× just to cover the ads.', 'ACoS, used by Amazon sellers, is the same ratio the other way up.', 'It counts only the revenue you attribute to ads, so the answer is as good as your tracking.'],
      example: 'Spend 2,000, revenue 9,000, margin 40%\nROAS 4.5×, profit after ads 1,600.00',
      faq: [
        ['What is a good ROAS?', 'Anything comfortably above your break-even ROAS. 4× is a common target, but a shop with a 20% margin needs 5× to break even.'],
        ['Is ROAS the same as ROI?', 'No. ROAS compares revenue with ad spend only. ROI compares profit with all costs.'],
        ['How do I convert ACoS to ROAS?', 'Divide 100 by the ACoS. An ACoS of 25% is a ROAS of 4×.'],
      ],
    },
  },
  'customer-lifetime-value-calculator': {
    fields: [pos('order', 'Average order value', 45), pos('freq', 'Orders a year', 6), pos('years', 'Customer lifetime (years)', 3), num('margin', 'Gross margin (%)', 55, { gt: 0, max: 100 }), pos('cac', 'Cost to acquire a customer', 90)],
    run: ({ n }) => {
      const rev = n.order * n.freq * n.years;
      const clv = (rev * n.margin) / 100;
      return { rows: [['Lifetime value', money(clv)], ['Lifetime revenue', money(rev)], ['LTV to CAC ratio', `${fix(clv / n.cac, 2)} : 1`], ['CAC recovered in', unit(n.cac / ((n.order * n.freq * n.margin) / 1200), 'months', 1)]] };
    },
    about: {
      seo: 'Customer Lifetime Value Calculator (CLV, LTV:CAC)',
      intro: 'A customer lifetime value calculator that turns order value, frequency, lifetime and margin into CLV, the LTV to CAC ratio and the payback time.',
      notes: ['Lifetime value = order value × orders a year × years × gross margin.', 'Payback divides the acquisition cost by the gross profit a customer brings each month.', 'Future income is not discounted, so very long lifetimes look better than they are.'],
      example: '45 × 6 a year × 3 years at 55%, CAC 90\nCLV 445.50, ratio 4.95 : 1',
      faq: [
        ['What is a good LTV to CAC ratio?', '3 to 1 is a widely quoted target. Close to 1 to 1 means customers barely repay their cost; far above 5 to 1 may mean you could spend more on growth.'],
        ['How do I estimate customer lifetime?', 'Divide 1 by the yearly churn rate. If a third of customers leave each year, the average lifetime is three years.'],
        ['Should CLV use revenue or profit?', 'Profit. Revenue-based figures flatter the ratio, because serving the customer costs money.'],
      ],
    },
  },
  'churn-rate-calculator': {
    fields: [pos('start', 'Customers at the start', 500, { int: true }), num('lost', 'Customers lost', 20, { min: 0, int: true }), num('new', 'New customers', 45, { min: 0, int: true }), select('per', 'Period', [['12', 'Month'], ['4', 'Quarter'], ['1', 'Year']])],
    run: ({ n, s }) => {
      if (n.lost > n.start) throw new Error('Customers lost cannot be more than customers at the start.');
      const c = n.lost / n.start;
      const f = Number(s.per);
      return { rows: [['Churn rate', percent(c * 100)], ['Retention rate', percent((1 - c) * 100)], ['Churn over a year', percent((1 - (1 - c) ** f) * 100)], ['Average lifetime', c === 0 ? 'No churn' : unit(12 / f / c, 'months', 1)], ['Customers at the end', n.start - n.lost + n.new], ['Net growth', percent(((n.new - n.lost) / n.start) * 100)]] };
    },
    about: {
      seo: 'Churn Rate Calculator: Monthly and Yearly',
      intro: 'A churn rate calculator that gives churn and retention for a month, quarter or year, the yearly equivalent, and the average customer lifetime.',
      notes: ['Churn = customers lost ÷ customers at the start. New customers are kept out of it.', 'The yearly figure compounds: 4% a month is 38.7% a year, not 48%.', 'Average lifetime is 1 ÷ churn, which assumes churn stays constant.'],
      example: '500 customers, 20 lost in a month\nChurn 4%, 38.73% over a year',
      faq: [
        ['How is churn rate calculated?', 'Divide the customers lost during a period by the customers you had when it began. Do not count people who joined and left within it.'],
        ['What is a good churn rate?', 'For business software 1% a month or less is strong; consumer subscriptions often see 4% to 7%. Compare with your own trend first.'],
        ['What is revenue churn?', 'The same ratio with recurring revenue in place of customers. To get it, enter revenue at the start and revenue lost.'],
      ],
    },
  },
  'freelance-rate-calculator': {
    fields: [pos('income', 'Income you want a year', 60000), num('costs', 'Business costs a year', 8000, { min: 0 }), num('tax', 'Tax on profit (%)', 25, { min: 0, max: 90 }), num('off', 'Weeks off a year', 6, { min: 0, max: 51 }), pos('hours', 'Hours worked a week', 40, { max: 168 }), num('bill', 'Billable time (%)', 65, { gt: 0, max: 100 })],
    run: ({ n }) => {
      const need = n.income / (1 - n.tax / 100) + n.costs;
      const hours = ((52 - n.off) * n.hours * n.bill) / 100;
      return { rows: [['Hourly rate', money(need / hours)], ['Day rate (8 hours)', money((need / hours) * 8)], ['Revenue needed', money(need)], ['Billable hours a year', fix(hours, 1)], ['Revenue needed a month', money(need / 12)]] };
    },
    about: {
      seo: 'Freelance Rate Calculator: Hourly and Day Rate',
      intro: 'A freelance rate calculator that works back from the take-home income you want to an hourly and day rate, counting tax, costs, holidays and unpaid time.',
      notes: ['Revenue needed = income ÷ (1 − tax) + costs.', 'Billable hours are the working weeks × hours × billable share. Admin, sales and training are not billable.', 'Tax is one flat rate on profit; use your expected average rate.'],
      example: '60,000 take-home, 8,000 costs, 25% tax, 6 weeks off, 65% billable\n73.58 an hour',
      faq: [
        ['How much of a freelancer’s time is billable?', 'Commonly 50% to 75%. The rest goes on finding work, quoting, invoicing and learning.'],
        ['Why is a freelance rate higher than a salary per hour?', 'It has to cover holidays, sick days, equipment, insurance, pension and unpaid time that an employer would otherwise pay for.'],
        ['Should I charge by the hour or by the project?', 'Use the hourly figure to check that a project price covers your time. Fixed prices reward working faster, but carry the risk of scope growing.'],
      ],
    },
  },
  'price-per-unit-calculator': {
    fields: [{ k: 'items', label: 'Items: price and quantity', type: 'area', value: '', sample: '3.49 500\n5.99 1000\n1.99 250', hint: 'One item per line: price, then quantity in the same unit. Add a name after them if you like.' }, pos('per', 'Show price per', 100)],
    run: ({ n, s }) => {
      const list = s.items.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 200).map((l, i) => {
        const m = /^[^\d.-]*(\d+(?:\.\d+)?|\.\d+)\s*[,;/\s]\s*(\d+(?:\.\d+)?|\.\d+)\s*(.*)$/.exec(l);
        if (!m || !(Number(m[2]) > 0)) throw new Error(`Line ${i + 1}: enter a price and a quantity, for example “3.49 500”.`);
        return { name: m[3] || `Item ${i + 1}`, price: Number(m[1]), qty: Number(m[2]) };
      });
      const ranked = list.map((x) => ({ ...x, u: x.price / x.qty })).sort((a, b) => a.u - b.u);
      const best = ranked[0];
      return { rows: [['Best value', best.name], [`Its price per ${n.per}`, money(best.u * n.per)]], table: { caption: 'Cheapest first', head: ['Item', 'Price', 'Quantity', `Per ${n.per}`, 'Dearer by'], rows: ranked.map((x) => [x.name, money(x.price), x.qty, unit(x.u * n.per, '', 4), best.u > 0 ? percent((x.u / best.u - 1) * 100, 1) : '—']) } };
    },
    about: {
      seo: 'Price per Unit Calculator: Compare Pack Sizes',
      intro: 'A price per unit calculator that ranks pack sizes and offers by cost per gram, litre, sheet or anything else, so you can see which is the best value.',
      notes: ['Unit price = price ÷ quantity, multiplied by the amount you choose, such as 100 g.', 'All quantities must be in the same unit; convert litres to millilitres first.', 'For multi-buys, enter the total price and the total quantity.'],
      example: '3.49 for 500, 5.99 for 1000, 1.99 for 250\nBest: 5.99 for 1000, 0.60 per 100',
      faq: [
        ['How do I compare two pack sizes?', 'Divide each price by its quantity. The smaller number is the better value, whatever the packs look like.'],
        ['Is the bigger pack always cheaper?', 'No. Shops sometimes price the medium size lowest per unit, particularly when it is on offer.'],
        ['Can I compare different units?', 'Only after converting them to one unit. The weight and volume converters on this site can do that.'],
      ],
    },
  },
  'invoice-due-date-calculator': {
    fields: [date('from', 'Invoice date', '2026-01-15'), select('terms', 'Payment terms', [['30', 'Net 30'], ['0', 'Due on receipt'], ['7', 'Net 7'], ['14', 'Net 14'], ['15', 'Net 15'], ['45', 'Net 45'], ['60', 'Net 60'], ['90', 'Net 90'], ['eom', 'End of month'], ['eom30', 'End of month + 30 days'], ['mfi', 'End of following month']]), check('skip', 'Move weekends to Monday')],
    run: ({ s, b }) => {
      const d = new Date(`${s.from}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) throw new Error('Enter a valid invoice date.');
      if (s.terms === 'eom' || s.terms === 'eom30') d.setUTCMonth(d.getUTCMonth() + 1, 0);
      else if (s.terms === 'mfi') d.setUTCMonth(d.getUTCMonth() + 2, 0);
      else d.setUTCDate(d.getUTCDate() + Number(s.terms));
      if (s.terms === 'eom30') d.setUTCDate(d.getUTCDate() + 30);
      if (b.skip && d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() + (d.getUTCDay() === 6 ? 2 : 1));
      if (Number.isNaN(d.getTime()) || d.getUTCFullYear() > 9999) throw new Error('That date is out of range.');
      const days = Math.round((d.getTime() - Date.parse(`${s.from}T00:00:00Z`)) / 864e5);
      return { rows: [['Due date', d.toISOString().slice(0, 10)], ['Day', d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })], ['Days to pay', days]] };
    },
    about: {
      intro: 'An invoice due date calculator for net 7 to net 90, end of month and end of following month terms, with an option to move weekend dates to Monday.',
      notes: ['Net terms count calendar days from the invoice date; the invoice date itself is day zero.', 'End of month + 30 days first moves to the last day of the month, then adds 30 days.', 'Public holidays are not skipped, only Saturdays and Sundays when you ask for it.'],
      example: 'Invoice 2026-01-15, net 30\nDue 2026-02-14, a Saturday',
      faq: [
        ['What does net 30 mean?', 'Payment is due within 30 calendar days of the invoice date, unless the contract counts from delivery or receipt.'],
        ['What does EOM mean on an invoice?', 'End of month: payment is due on the last day of the month in which the invoice is dated.'],
        ['Are weekends counted in payment terms?', 'Yes, unless the contract says business days. If the due date falls on a weekend, many contracts and banks move it to the next working day.'],
      ],
    },
  },
  'wacc-calculator': {
    fields: [num('e', 'Market value of equity', 600000, { min: 0 }), num('d', 'Market value of debt', 400000, { min: 0 }), num('re', 'Cost of equity (%)', 10, { min: 0, max: 1000 }), num('rd', 'Cost of debt (%)', 6, { min: 0, max: 1000 }), num('t', 'Corporate tax rate (%)', 25, { min: 0, max: 100 })],
    run: ({ n }) => {
      const v = n.e + n.d;
      if (v === 0) throw new Error('Enter a value for equity or debt.');
      const after = n.rd * (1 - n.t / 100);
      return { rows: [['WACC', percent((n.e / v) * n.re + (n.d / v) * after, 3)], ['Weight of equity', percent((n.e / v) * 100)], ['Weight of debt', percent((n.d / v) * 100)], ['After-tax cost of debt', percent(after, 3)]] };
    },
    about: {
      seo: 'WACC Calculator: Weighted Average Cost of Capital',
      intro: 'A WACC calculator that weights the cost of equity and the after-tax cost of debt by their market values, for use as a discount rate in valuations.',
      notes: ['WACC = E/V × Re + D/V × Rd × (1 − tax rate).', 'Use market values, not book values, for equity and where possible for debt.', 'It does not estimate the cost of equity; the CAPM formula, risk-free rate + beta × equity risk premium, is the usual way.'],
      example: 'Equity 600,000 at 10%, debt 400,000 at 6%, tax 25%\nWACC 7.8%',
      faq: [
        ['What is WACC used for?', 'As the discount rate for a company’s cash flows. A project returning more than the WACC adds value for the owners and lenders together.'],
        ['Why is the cost of debt reduced by tax?', 'Interest is normally deductible, so part of it is paid for by a lower tax bill.'],
        ['Is a lower WACC better?', 'It means cheaper capital, so more projects clear the bar. Adding debt lowers it at first, until the extra risk raises both costs.'],
      ],
    },
  },
};

function normalCdf(x: number) {
  // Abramowitz & Stegun 7.1.26 is only good to 1e-7; this series is exact enough for any z shown here.
  if (x > 8) return 1;
  let term = x;
  let total = x;
  for (let i = 1; i < 200; i++) {
    term *= (x * x) / (2 * i + 1);
    total += term;
  }
  return 0.5 + (total * Math.exp((-x * x) / 2)) / Math.sqrt(2 * Math.PI);
}

export default specs;
