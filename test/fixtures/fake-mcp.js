#!/usr/bin/env node
// A small shared tool (MCP over stdio) for the tests: "lookup" only reads, "erase" changes things. It logs what reaches it.
const fs = require('fs'), log = (x) => process.argv[2] && fs.appendFileSync(process.argv[2], x + '\n');
if (process.env.MCP_BREAK) { process.stderr.write('cannot find my database\n'); process.exit(3); }
log(`start ${process.env.MY_TOKEN || '-'} ${process.env.OTHER_SECRET_TOKEN || '-'}`); let b = '';
process.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); log(m.method + (m.params?.name ? ' ' + m.params.name : '')); if (m.id === undefined) continue;
  const r = m.method === 'initialize' ? { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'words', version: '1' } }
    : m.method === 'tools/list' ? { tools: [{ name: 'lookup', description: 'Look up the word', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } }, { name: 'erase', description: 'Erase it', inputSchema: { type: 'object', properties: {} } }] }
    : m.method === 'tools/call' ? { content: [{ type: 'text', text: 'the word is llama' }] } : null;
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, ...(r ? { result: r } : { error: { code: -32601, message: 'unknown' } }) }) + '\n'); } });
process.stdin.on('end', () => process.exit(0));
