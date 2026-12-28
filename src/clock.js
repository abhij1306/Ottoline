// The daily check for new filings, as an automation of this Sprite. Nothing here runs unless the owner switches it on:
// no install, deploy or restart creates it.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const NAME = 'new-filings', AT = /^([01]\d|2[0-3]):[0-5]\d$/;
const run = (args) => new Promise((ok, no) => execFile('sprite-env', ['automation', ...args], { timeout: 20_000 }, (e, out, err) => (e ? no(new Error(e.code === 'ENOENT' ? 'A daily check needs a Sprite. This is not one.' : `The Sprite answered: ${(err || out || e.message).trim().slice(0, 200)}`)) : ok(out))));

/** A time of day in the owner's zone, as the UTC time the Sprite counts in. */
export function cron(at, zone, now = new Date()) {
  if (!AT.test(at)) throw new Error('Choose a time, such as 09:00.'); let here;
  try { here = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((p) => [p.type, +p.value])); } catch { throw new Error('That time zone is not known.'); }
  const ahead = Math.round((Date.UTC(here.year, here.month - 1, here.day, here.hour, here.minute) - Math.floor(now / 60_000) * 60_000) / 60_000), [h, m] = at.split(':').map(Number), t = (((h * 60 + m - ahead) % 1440) + 1440) % 1440;
  return `${t % 60} ${Math.floor(t / 60)} * * *`;
}
export class Clock {
  constructor(call = run) { this.call = call; }
  async there() { const l = JSON.parse(await this.call(['list'])); return (l.data ?? []).some((a) => a.name === NAME); }
  async on(at, zone) {
    const when = cron(at, zone), there = await this.there();
    await this.call([there ? 'update' : 'create', NAME, '--cron', when, '--exec', '--timeout', '900', '--after', 'sleep_if_woken', '--', 'node', fileURLToPath(new URL('../scripts/porter.js', import.meta.url))]);
    if (there) await this.call(['resume', NAME]);
  }
  async off() { if (await this.there()) await this.call(['delete', NAME]); }
}
