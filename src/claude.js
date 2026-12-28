// The agents' minds. Each agent is a separate Claude conversation with its own brief and tools.
// Claude is reached through the Sprite's connector, so there is no key here. Every call is priced and kept under two limits.
import Anthropic from '@anthropic-ai/sdk';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// The stronger model draws the conclusions. The lighter one does the reading and the talking, at half the price.
export const MODELS = { strong: process.env.STRONG_MODEL || 'claude-opus-5-6', light: process.env.LIGHT_MODEL || 'claude-sonnet-5-6' }, MODEL = MODELS.light;
// Dollars per million tokens: read, written to cache, read from cache, answered.
const PRICES = { 'claude-opus-5-6': [4, 5, 0.2, 20], 'claude-sonnet-5-6': [2, 2.5, 0.1, 10] };
export const priceOf = (u, model = MODEL) => { const p = PRICES[model] ?? PRICES['claude-opus-5-6']; return ((u.input_tokens ?? 0) * p[0] + (u.cache_creation_input_tokens ?? 0) * p[1] + (u.cache_read_input_tokens ?? 0) * p[2] + (u.output_tokens ?? 0) * p[3]) / 1e6; };

/** All that has ever been spent, kept in a file so a restart can't forget it. */
export class Purse {
  constructor(file, limit, daily = () => Infinity) { Object.assign(this, { file, limit, daily, line: Promise.resolve() }); }
  async read() { try { return JSON.parse(await readFile(this.file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return { usd: 0, calls: 0, days: {} }; throw e; } }
  /** What may still be spent today. */
  async left() { const { usd, days = {} } = await this.read(); return Math.max(0, Math.min((await this.limit()) - usd, (await this.daily()) - (days[this.day()] ?? 0))); }
  day() { return new Date().toISOString().slice(0, 10); }
  async check() { const { usd, days = {} } = await this.read(), limit = await this.limit(), daily = await this.daily(); if ((days[this.day()] ?? 0) >= daily) throw Object.assign(new Error(`The studio has used today's AI allowance of $${daily}. It opens again tomorrow, or raise it in Settings.`), { code: 'money' }); if (usd >= limit) throw Object.assign(new Error(`The studio has used its whole AI allowance of $${limit}. Raise it in Settings to go on.`), { code: 'money' }); }
  add(usd) { return (this.line = this.line.then(async () => { const s = await this.read(); s.usd += usd; s.calls++; s.days = { ...s.days, [this.day()]: (s.days?.[this.day()] ?? 0) + usd }; await mkdir(dirname(this.file), { recursive: true }); await writeFile(`${this.file}.new`, JSON.stringify(s)); await rename(`${this.file}.new`, this.file); })); }
}

export class Mind {
  constructor({ client, purse, model = MODEL, pause = 2000 }) { Object.assign(this, { client, purse, model, pause }); }
  static over(base, purse) { return new Mind({ client: new Anthropic({ baseURL: base, apiKey: 'added-by-the-connector', maxRetries: 3 }), purse }); }
  async turn({ system, tools, messages, effort = 'medium', model = this.model }) {
    await this.purse.check(); let r;
    for (let again = 0; ; again++) try {
      // If a safety check stops a request by mistake, another Claude model answers it instead of ending the examination.
      r = await this.client.beta.messages.stream({
        model, max_tokens: 32_000, system, tools, messages, output_config: { effort }, thinking: { type: 'adaptive', display: 'updates' },
        cache_control: { type: 'ephemeral' }, fallbacks: 'default', betas: ['server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18'],
      }).finalMessage(); break;
    } catch (e) {
      if (/spend|billing|credit balance|usage limit/i.test(e.message)) throw Object.assign(new Error('The Claude account has reached its own spending cap or credit.'), { code: 'money' });
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw Object.assign(new Error('Claude refused the connection. Check the Anthropic connector on Fly.io.'), { code: 'fatal' });
      // A dropped line, a full queue or a server fault passes. A request that is wrong stays wrong.
      if ((e.status >= 400 && e.status < 500 && ![408, 409, 429].includes(e.status)) || again > 2) throw Object.assign(new Error(`Claude could not answer: ${String(e.message).slice(0, 300)}`), { status: e.status });
      await new Promise((go) => setTimeout(go, this.pause * 3 ** again));
    }
    const usd = priceOf(r.usage, model); await this.purse.add(usd); return { message: r, usd };
  }
}

/** Checks what a model sent against the tool's schema. Returns the first problem, or nothing. */
export function misfit(schema, v, at = 'the input') {
  const kind = Array.isArray(v) ? 'array' : v === null ? 'null' : Number.isInteger(v) && schema.type === 'integer' ? 'integer' : typeof v;
  if (schema.type && schema.type !== kind) return `${at} should be ${schema.type}, not ${kind}`;
  if (schema.enum && !schema.enum.includes(v)) return `${at} should be one of ${schema.enum.join(', ')}`;
  if (kind === 'array') for (const [i, x] of v.entries()) { const p = schema.items && misfit(schema.items, x, `${at}[${i}]`); if (p) return p; }
  if (kind === 'object') { for (const k of schema.required ?? []) if (v[k] === undefined) return `${at} is missing ${k}`; for (const [k, x] of Object.entries(v)) { const p = schema.properties?.[k] && misfit(schema.properties[k], x, `${at}.${k}`); if (p) return p; } }
}

const show = (r) => { if (r?.blocks) return r.blocks; const t = typeof r === 'string' ? r : JSON.stringify(r); return t.length > 24_000 ? `${t.slice(0, 24_000)}\n[cut here: ask for less at a time]` : t; };

/** One agent at work. It thinks, picks tools, reads what comes back, and goes on until its finishing tool accepts the work. */
export class Agent {
  constructor({ mind, name, system, tools, finish, effort, model = MODEL, turns = 16, cap = Infinity, till, note = () => {}, hear = () => null, shared }) { Object.assign(this, { shared, mind, name, system, tools, finish, effort, model, turns, cap, till, note, hear, messages: [], usd: 0 }); }
  /** Goes on from a conversation that was saved. `keep` saves it after every step, so a stop or a restart loses nothing. */
  remember({ load, keep }) { const old = load(); if (old?.length) { this.messages = old; this.back = true; } this.keep = keep; return this; }
  async work(task) {
    // The conversation only ever grows, so an agent sent back to its work still remembers all of it.
    const again = this.back && this.messages.length; this.push(task); let warned = 0; const all = [...this.tools, this.finish], defs = (this.shared ?? all).map(({ name, description, input_schema }) => ({ name, description, input_schema }));
    for (let n = 1; n <= this.turns + 4; n++) {
      // Whatever the owner said in the meantime is read before the next step.
      const heard = this.hear(); if (heard) this.push(heard);
      this.till?.check(this.cap < Infinity); this.till?.hold(1); const ask = () => this.mind.turn({ system: this.system, tools: defs, messages: this.messages, effort: this.effort, model: this.model });
      // A saved conversation may no longer be accepted, such as after an update. Then the work starts from the brief, which says what was handed in.
      const { message: m, usd } = await ask().catch((e) => { if (!again || n > 1 || e.status !== 400) throw e; this.messages = []; this.push(task); return ask(); }).finally(() => this.till?.hold(-1)); this.usd += usd; this.till?.add(this.name, usd);
      if (m.stop_reason === 'refusal') throw new Error(`Claude declined this part of the work${m.stop_details?.explanation ? `: ${m.stop_details.explanation}` : '.'}`);
      if (m.stop_reason === 'max_tokens') throw new Error('The answer was cut off.');
      this.messages.push({ role: 'assistant', content: m.content });
      for (const b of m.content) { const t = b.type === 'thinking' ? b.thinking : b.type === 'text' ? b.text : ''; if (t?.trim()) this.note('says', t.trim()); }
      const calls = m.stop_reason === 'tool_use' ? m.content.filter((b) => b.type === 'tool_use') : [], late = n >= this.turns || this.usd > this.cap * 0.65 || this.till?.low(this.cap < Infinity);
      if (!calls.length) { this.push(`Use a tool. When the work is done, call ${this.finish.name}.`); continue; }
      if (late) warned++; let done; const back = await Promise.all(calls.map(async (c) => {
        try {
          const tool = all.find((t) => t.name === c.name); if (!tool) throw new Error(`There is no tool called ${c.name}.`);
          if (late && warned > 1 && tool !== this.finish) throw new Error(`There is no time left for more work. Call ${this.finish.name} with what you have.`);
          const wrong = misfit(tool.input_schema, c.input); if (wrong) throw new Error(wrong);
          this.note('does', tool.say?.(c.input) ?? c.name.replaceAll('_', ' ')); const r = await tool.run(c.input, this); if (tool === this.finish) done = { value: r };
          return { type: 'tool_result', tool_use_id: c.id, content: show(r ?? 'Done.') };
        } catch (e) { if (['money', 'fatal', 'stopped'].includes(e.code)) throw e; this.note('snag', `${c.name.replaceAll('_', ' ')}: ${e.message.slice(0, 300)}`); return { type: 'tool_result', tool_use_id: c.id, is_error: true, content: e.message.slice(0, 3000) }; }
      }));
      this.messages.push({ role: 'user', content: late && !done ? [...back, { type: 'text', text: `Time is nearly up. Call ${this.finish.name} now with what you have, and say what you did not get to.` }] : back });
      this.keep?.(this.messages); if (done) return done.value;
    }
    throw new Error(`${this.name} ran out of time without finishing.`);
  }
  push(text) { const last = this.messages.at(-1); if (last?.role === 'user') last.content = [...[].concat(typeof last.content === 'string' ? { type: 'text', text: last.content } : last.content), { type: 'text', text }]; else this.messages.push({ role: 'user', content: text }); }
}
