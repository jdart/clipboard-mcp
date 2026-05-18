import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';

function startServer() {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      CLIPBOARD_MCP_MEMORY: '1',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const messages = [];
  let buffer = '';

  server.stdout.setEncoding('utf8');
  server.stdout.on('data', (chunk) => {
    buffer += chunk;

    for (;;) {
      const newlineIndex = buffer.indexOf('\n');

      if (newlineIndex === -1) {
        break;
      }

      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      if (line !== '') {
        messages.push(JSON.parse(line));
      }
    }
  });

  return {
    async call(method, params = {}) {
      const id = messages.length + 1;

      server.stdin.write(`${JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params,
      })}\n`);

      return waitFor(() => messages.find((message) => message.id === id));
    },
    close() {
      server.kill();
    },
  };
}

async function waitFor(callback) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < 1000) {
    const value = callback();

    if (value !== undefined) {
      return value;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error('Timed out waiting for MCP response');
}

test('exposes text clipboard read and write tools', async () => {
  const server = startServer();

  try {
    const initialized = await server.call('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    });

    assert.equal(initialized.result.serverInfo.name, 'local-clipboard');

    const listed = await server.call('tools/list');
    assert.deepEqual(listed.result.tools.map((tool) => tool.name), [
      'clipboard_write',
      'clipboard_read',
    ]);

    const written = await server.call('tools/call', {
      name: 'clipboard_write',
      arguments: { text: 'php artisan cache:clear' },
    });

    assert.deepEqual(written.result.content, [
      { type: 'text', text: 'Copied 23 characters to the clipboard.' },
    ]);

    const read = await server.call('tools/call', {
      name: 'clipboard_read',
      arguments: {},
    });

    assert.deepEqual(read.result.content, [
      { type: 'text', text: 'php artisan cache:clear' },
    ]);
  } finally {
    server.close();
  }
});
