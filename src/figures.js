// Turns a company's filed figures into clean quarters. A cash flow statement prints the year so far,
// so a single quarter often has to be worked out by taking one filing from the next. That is recorded, never hidden.
const DAY = 86_400_000;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;
const near = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= 4 * DAY;

/** The lines Ottoline puts on the easel. Companies tag the same line differently, so each has several names. */
export const MEASURES = {
  sales: ['Sales', 'flow', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'],
  cost_of_sales: ['Cost of sales', 'flow', 'CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold'],
  gross_profit: ['Gross profit', 'flow', 'GrossProfit'],
  research: ['Research and development', 'flow', 'ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
  overheads: ['Selling and administration', 'flow', 'SellingGeneralAndAdministrativeExpense'],
  operating_income: ['Operating income', 'flow', 'OperatingIncomeLoss'],
  tax: ['Income tax', 'flow', 'IncomeTaxExpenseBenefit'],
  net_income: ['Net income', 'flow', 'NetIncomeLoss', 'ProfitLoss'],
  share_pay: ['Pay in shares', 'flow', 'ShareBasedCompensation'],
  depreciation: ['Depreciation and amortisation', 'flow', 'DepreciationDepletionAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAndAmortization', 'Depreciation'],
  inventory_write_down: ['Inventory written down', 'flow', 'InventoryWriteDown', 'InventoryValuationReserves'],
  cash_from_operations: ['Cash from operations', 'flow', 'NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capital_spending: ['Capital spending', 'flow', 'PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  paid_ahead_change: ['Customers paid ahead, change', 'flow', 'IncreaseDecreaseInContractWithCustomerLiability', 'IncreaseDecreaseInDeferredRevenue'],
  buybacks: ['Shares bought back', 'flow', 'PaymentsForRepurchaseOfCommonStock'],
  dividends: ['Dividends paid', 'flow', 'PaymentsOfDividendsCommonStock', 'PaymentsOfDividends', 'PaymentsOfOrdinaryDividends'],
  cash: ['Cash', 'point', 'CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  receivables: ['Owed by customers', 'point', 'AccountsReceivableNetCurrent', 'ReceivablesNetCurrent', 'AccountsNotesAndLoansReceivableNetCurrent'],
  inventory: ['Inventory', 'point', 'InventoryNet'],
  finished_goods: ['of which finished goods', 'point', 'InventoryFinishedGoodsNetOfReserves', 'InventoryFinishedGoods'],
  fixed_assets: ['Buildings and equipment', 'point', 'PropertyPlantAndEquipmentNet', 'PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization'],
  goodwill: ['Goodwill', 'point', 'Goodwill'],
  total_assets: ['Total assets', 'point', 'Assets'],
  payables: ['Owed to suppliers', 'point', 'AccountsPayableCurrent', 'AccountsPayableTradeCurrent'],
  deferred_revenue: ['Paid ahead by customers', 'point', 'ContractWithCustomerLiabilityCurrent', 'DeferredRevenueCurrent', 'ContractWithCustomerLiability'],
  debt: ['Long-term debt', 'point', 'LongTermDebtNoncurrent', 'LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations', 'ConvertibleLongTermNotesPayable', 'SeniorLongTermNotes', 'SecuredLongTermDebt', 'LongTermLineOfCredit'],
  debt_due: ['Debt due within a year', 'point', 'DebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'LongTermDebtCurrent', 'ShortTermBorrowings'],
  short_investments: ['Short-term investments', 'point', 'MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  equity: ['Shareholders’ equity', 'point', 'StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  shares: ['Number of shares', 'point', 'CommonStockSharesOutstanding'],
  contracted_sales: ['Contracted sales to come', 'point', 'RevenueRemainingPerformanceObligation'],
  purchase_commitments: ['Promised to suppliers', 'point', 'PurchaseObligation', 'UnrecordedUnconditionalPurchaseObligationBalanceSheetAmount'],
};

/** Lines that the checks read and the table leaves out. */
export const MORE = {
  allowance: ['Set aside for customers who may not pay', 'point', 'AllowanceForDoubtfulAccountsReceivableCurrent', 'AllowanceForDoubtfulAccountsReceivable', 'AccountsReceivableAllowanceForCreditLossCurrent'],
  other_assets: ['Other assets', 'point', 'OtherAssetsNoncurrent'],
  prepaid: ['Paid in advance and other', 'point', 'PrepaidExpenseAndOtherAssetsCurrent', 'PrepaidExpenseCurrent'],
  intangibles: ['Rights and brands', 'point', 'IntangibleAssetsNetExcludingGoodwill', 'FiniteLivedIntangibleAssetsNet'],
  current_assets: ['Assets due within a year', 'point', 'AssetsCurrent'],
  current_debts: ['Owed within a year', 'point', 'LiabilitiesCurrent'],
  liabilities: ['Everything owed', 'point', 'Liabilities'],
  interest: ['Interest paid on debt', 'flow', 'InterestExpense', 'InterestExpenseDebt', 'InterestExpenseNonoperating'],
  impairment: ['Value written off', 'flow', 'GoodwillImpairmentLoss', 'AssetImpairmentCharges', 'GoodwillAndIntangibleAssetImpairment'],
  bought: ['Paid for other businesses', 'flow', 'PaymentsToAcquireBusinessesNetOfCashAcquired'],
};
const LINES = { ...MEASURES, ...MORE };

const PERIODIC = /^(10-[KQ]|20-F|40-F|6-K)/;
const latest = (rows) => rows.reduce((a, b) => (b.filed >= a.filed ? b : a));

export class Figures {
  constructor(facts, company) {
    this.name = company?.name ?? facts.entityName; this.cik = String(facts.cik).padStart(10, '0'); this.facts = facts.facts;
    this.filings = new Map((company?.filings ?? []).map((f) => [f.id, f]));
  }
  concept(tag) { for (const [book, tags] of Object.entries(this.facts)) if (tags[tag]) return { book, tag, ...tags[tag] }; return null; }
  rows(tag) {
    const c = this.concept(tag); if (!c) return null;
    const unit = Object.keys(c.units).sort((a, b) => c.units[b].length - c.units[a].length)[0];
    return { ...c, unit, rows: c.units[unit].filter((r) => PERIODIC.test(r.form)) };
  }
  source(tag, r) { return { concept: tag, filing: r.accn, form: r.form, filed: r.filed, start: r.start, end: r.end, url: this.filings.get(r.accn)?.url ?? `https://data.sec.gov/api/xbrl/companyconcept/CIK${this.cik}/${this.concept(tag).book}/${tag}.json` }; }

  /** The last quarter ends, newest last. */
  quarters(n = 8) {
    const ends = new Set();
    for (const tag of ['Assets', 'StockholdersEquity', 'Liabilities']) for (const r of this.rows(tag)?.rows ?? []) if (!r.start && r.end <= r.filed) ends.add(r.end);
    // Balance sheet dates that no quarter ends on, such as an opening balance restated, are too close together to be quarters.
    const all = [...ends].sort().reverse(), out = [];
    for (const e of all) if (!out.length || days(e, out.at(-1)) > 80) out.push(e);
    return out.slice(0, n).reverse();
  }

  /** One line over the given quarter ends. Each value says how it was reached and from which filings. */
  line(tag, ends, view = 'quarter') {
    const c = this.rows(tag); if (!c) return null;
    const point = c.rows.length && !c.rows.some((r) => r.start);
    return ends.map((end) => {
      const at = c.rows.filter((r) => near(r.end, end)); if (!at.length) return null;
      if (point) { const r = latest(at); return { end, value: r.val, unit: c.unit, how: 'as filed', from: [this.source(tag, r)] }; }
      const spans = new Map(); for (const r of at) if (r.start) { const k = r.start; spans.set(k, spans.has(k) ? latest([spans.get(k), r]) : r); }
      const list = [...spans.values()].sort((a, b) => days(b.start, b.end) - days(a.start, a.end));
      const filed = (r) => ({ end, value: r.val, unit: c.unit, months: Math.round(days(r.start, r.end) / 30.4), how: 'as filed', from: [this.source(tag, r)] });
      if (view === 'filed') { const r = list.find((x) => days(x.start, x.end) < 380); return r ? filed(r) : null; }
      const direct = list.find((r) => { const d = days(r.start, r.end); return d > 75 && d < 105; }); let worked = null;
      for (const whole of list) {
        if (direct && days(whole.start, whole.end) < 330) break;
        const before = c.rows.filter((r) => r.start && near(r.start, whole.start) && r.end < whole.end && days(r.end, whole.end) > 76 && days(r.end, whole.end) < 106);
        if (!before.length) continue;
        const part = latest(before);
        worked = { end, value: whole.val - part.val, unit: c.unit, months: 3, how: `${Math.round(days(whole.start, whole.end) / 30.4)} months less the first ${Math.round(days(part.start, part.end) / 30.4)}`, from: [this.source(tag, whole), this.source(tag, part)] };
        // Some companies label the figure for the whole year as if it were the last quarter. Then the quarter is worked out.
        if (direct && !(Math.abs(direct.val - whole.val) < Math.abs(whole.val) * 0.01 && Math.abs(worked.value - direct.val) > Math.abs(direct.val) * 0.05)) return filed(direct);
        return worked;
      }
      return direct ? filed(direct) : null;
    });
  }

  /** A named line, taking the first tag that covers most of the quarters asked for. */
  measure(key, ends, view) {
    const [label, , ...tags] = LINES[key] ?? []; if (!label) throw new Error(`There is no measure called ${key}. Choose from: ${Object.keys(MEASURES).join(', ')}`);
    let best = key === 'sales' ? this.wholeSales(tags, ends, view) : null; if (best) return best;
    for (const tag of tags) { const values = this.line(tag, ends, view), n = values?.filter(Boolean).length ?? 0; if (n > (best?.n ?? 0)) best = { key, label, tag, values, n }; if (n === ends.length) break; }
    if (!best && key === 'gross_profit') {
      const s = this.measure('sales', ends, view), c = this.measure('cost_of_sales', ends, view);
      if (s && c) best = { key, label, tag: `${s.tag} less ${c.tag}`, n: 1, values: s.values.map((v, i) => v && c.values[i] && v.months === c.values[i].months ? { ...v, value: v.value - c.values[i].value, how: 'sales less cost of sales', from: [...v.from, ...c.values[i].from] } : null) };
    }
    return best;
  }
  /** Some companies file two sales lines, and one leaves out part of the business. The right one fits cost and gross profit, or is the larger. */
  wholeSales(tags, ends, view) {
    const all = tags.map((tag) => { const values = this.line(tag, ends, view); return { key: 'sales', label: MEASURES.sales[0], tag, values, n: values?.filter(Boolean).length ?? 0 }; }).filter((x) => x.n), most = Math.max(...all.map((x) => x.n)), fit = all.filter((x) => x.n >= most - 1); if (fit.length < 2) return fit[0] ?? null;
    const total = (vs) => { const v = vs?.slice(-4).filter(Boolean); return v?.length ? v.reduce((a, x) => a + x.value, 0) / v.length : null; }, line = (k) => MEASURES[k].slice(2).map((t) => total(this.line(t, ends, view))).find((x) => x !== null && x !== undefined), g = line('gross_profit'), c = line('cost_of_sales');
    const off = (x) => (g && c ? Math.abs(total(x.values) - c - g) / Math.abs(c + g) : 1), sure = fit.filter((x) => off(x) < 0.02); return (sure.length ? sure : fit).sort((a, b) => (sure.length ? off(a) - off(b) : total(b.values) - total(a.values)))[0];
  }
  easel(n = 8, view) { const ends = this.quarters(n); return { ends, lines: Object.keys(MEASURES).map((k) => this.measure(k, ends, view)).filter(Boolean) }; }

  /** Searches every line this company has ever filed, by words in its name or description. */
  find(words, limit = 25) {
    const want = [].concat(words).flatMap((w) => String(w).toLowerCase().split(/\s+/)).filter(Boolean), out = [];
    for (const tags of Object.values(this.facts)) for (const [tag, c] of Object.entries(tags)) {
      const text = `${tag} ${c.label ?? ''} ${c.description ?? ''}`.toLowerCase(), hits = want.filter((w) => text.includes(w)).length; if (!hits) continue;
      const rows = Object.values(c.units).flat(), last = rows.reduce((a, b) => (b.end > a ? b.end : a), '');
      out.push({ tag, label: c.label, last_reported: last, score: hits + (want.every((w) => tag.toLowerCase().includes(w)) ? 2 : 0) + last.slice(0, 7) / 1e9 });
    }
    return out.sort((a, b) => b.score - a.score || (b.last_reported > a.last_reported ? 1 : -1)).slice(0, limit).map(({ score, ...x }) => x);
  }

  /** The same period reported with one value first and another later. */
  repainted({ since = '2022-01-01', least = 0.005 } = {}) {
    const out = [];
    for (const [key, [label, , ...tags]] of Object.entries(MEASURES)) for (const tag of tags) {
      const c = this.rows(tag); if (!c) continue; const by = new Map();
      for (const r of c.rows) if (r.end >= since) { const k = `${r.start ?? ''}|${r.end}`; by.set(k, [...(by.get(k) ?? []), r]); }
      for (const rows of by.values()) {
        const s = rows.sort((a, b) => (a.filed < b.filed ? -1 : 1)), first = s[0], change = s.find((r) => Math.abs(r.val - first.val) > Math.abs(first.val || 1) * least);
        if (change) out.push({ key, label, tag, unit: c.unit, start: first.start, end: first.end, first: { value: first.val, from: [this.source(tag, first)] }, later: { value: change.val, from: [this.source(tag, change)] } });
      }
    }
    return out;
  }
}
const MONTHS = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
export const monthOf = (end) => MONTHS.format(new Date(end));
