// Run by the Sprite's daily automation, which exists only while the owner has it switched on. It only knocks on the owner's door of the server that is already running.
const r = await fetch('http://127.0.0.1:3000/api/porter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"daily":true}' }); console.log(await r.text()); if (!r.ok) process.exit(1);
