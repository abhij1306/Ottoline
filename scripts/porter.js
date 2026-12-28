// Run by the Sprite's daily automation. It only knocks on the owner's door of the server that is already running.
const r = await fetch('http://127.0.0.1:3000/api/porter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); console.log(await r.text()); if (!r.ok) process.exit(1);
