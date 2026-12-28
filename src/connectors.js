// Finds the connectors this Sprite may use. The Sprites gateway adds each key, so no key is read or stored here.
const GATEWAY = process.env.GATEWAY_URL || 'http://sprite.internal/v1/gateway';

export async function discover() {
  const res = await fetch(`${GATEWAY}/list`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`The Sprites gateway answered ${res.status}`);
  const found = {};
  for (const c of (await res.json()).connections ?? []) {
    if (c.gateway_base_url) found[c.provider] ??= c.gateway_base_url.replace(/\/$/, '');
  }
  return found;
}
