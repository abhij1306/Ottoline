// A made-up company and a scripted stand-in for the model, for tests only. The product has no such stand-in.
const Q = [['2024-10-01', '2024-12-31'], ['2025-01-01', '2025-03-31'], ['2025-04-01', '2025-06-30'], ['2025-07-01', '2025-09-30'], ['2025-10-01', '2025-12-31']];
const accn = (end) => `0000000001-${end.slice(2, 4)}-${end.slice(5, 7)}0001`, filed = (end) => new Date(Date.parse(end) + 40 * 864e5).toISOString().slice(0, 10), form = (end) => (end.endsWith('09-30') ? '10-K' : '10-Q');
const row = (start, end, val) => ({ ...(start ? { start } : {}), end, val, accn: accn(end), form: form(end), filed: filed(end) });
/** Cash flow lines are filed as the year so far, as real companies do. The year ends on 30 September. */
const flow = (v) => { const year = v.slice(0, 4), out = []; let sum = 0; year.forEach((x, i) => { sum += x; out.push(row(Q[0][0], Q[i][1], sum)); }); return [...out, row(...Q[4], v[4])]; };
const single = (v) => [...v.slice(0, 3).map((x, i) => row(...Q[i], x)), ...flow(v).slice(1)], point = (v) => v.map((x, i) => row(null, Q[i][1], x)), tag = (rows, label) => ({ label, description: '', units: { USD: rows } });
export const facts = { cik: 1, entityName: 'Teacup Works', facts: { 'us-gaap': {
  Revenues: tag(single([100e6, 110e6, 120e6, 130e6, 140e6]), 'Revenues'), CostOfRevenue: tag(single([80e6, 88e6, 96e6, 90e6, 112e6]), 'Cost of Revenue'), GrossProfit: tag(single([20e6, 22e6, 24e6, 40e6, 28e6]), 'Gross Profit'),
  NetIncomeLoss: tag(single([10e6, 11e6, 12e6, 20e6, 14e6]), 'Net Income'), NetCashProvidedByUsedInOperatingActivities: tag(flow([5e6, -20e6, -10e6, 8e6, -30e6]), 'Cash from operations'), InventoryWriteDown: tag(flow([3e6, 4e6, 5e6, -6e6, 1e6]), 'Inventory Write-down'),
  Assets: tag(point([500e6, 510e6, 520e6, 530e6, 540e6]), 'Assets'), InventoryNet: tag(point([50e6, 60e6, 70e6, 90e6, 120e6]), 'Inventory') } } };
export const company = { cik: '0000000001', name: 'Teacup Works', ticker: 'TEA', trade: 'Teacups', yearEnd: '0930', filings: Q.map(([, end]) => ({ id: accn(end), form: form(end), filed: filed(end), period: end, items: '', url: `https://www.sec.gov/Archives/edgar/data/1/${accn(end)}/tea.htm` })).reverse() };
export const page = (year, extra = '') => `<html><body><div>Item 7. Management’s Discussion</div><p>Net sales rose to $${year} million because customers bought more teacups than in the prior year.</p><p>${extra}</p><table><tr><td>Inventories</td><td>$</td><td>120,000</td></tr><tr><td>Loss</td><td>(</td><td>4,500</td><td>)</td></tr></table></body></html>`;
export const sec = { lookUp: async () => [{ cik: company.cik, ticker: 'TEA', name: company.name }], company: async () => company, facts: async () => facts, text: async (cik, id) => { const { toPassages } = await import('../src/passages.js'), f = company.filings.find((x) => x.id === id); return { ...f, passages: toPassages(page(140, 'We value inventory at the lower of cost and net realizable value.')).map((p, i) => ({ ...p, n: i + 1, url: f.url })) }; } };

/** Each agent is told apart by its brief. `script[name]` is a list of turns: tool calls, or a function of the conversation so far. */
export class Script {
  constructor(script) { Object.assign(this, { script, at: {}, seen: [] }); }
  async turn({ system, messages, tools }) {
    const who = (/^You are (.+?), (?:a specialist|who)/.exec(system) ?? /You are (.+?), (?:a specialist|who)/.exec(JSON.stringify(messages[0].content)))[1]; const quiet = { 'The source checker': ['report_wrong', { wrong: [] }], 'The plain-words checker': ['report_misleading', { misleads: [] }] }[who]; if (quiet && !this.script[who]) return { usd: 0.01, message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'p', name: quiet[0], input: quiet[1] }] } };
    const n = (this.at[who] = (this.at[who] ?? -1) + 1); this.seen.push({ who, tools: tools.map((t) => t.name), messages: structuredClone(messages) });
    const step = this.script[who]?.[n]; if (!step) throw new Error(`The script for ${who} has no turn ${n}: ${JSON.stringify(messages.at(-1)).slice(0, 600)}`); const calls = typeof step === 'function' ? step(messages) : step;
    return { usd: 0.01, message: { stop_reason: 'tool_use', content: calls.map(([name, input], i) => ({ type: 'tool_use', id: `t${who.length}${n}${i}`, name, input })) } };
  }
}
