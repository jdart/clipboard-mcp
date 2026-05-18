#!/usr/bin/env node

import { execFile } from 'node:child_process';
import { createInterface } from 'node:readline';

const protocolVersion = '2025-03-26';
let memoryClipboard = '';

const tools = [
  {
    name: 'clipboard_write',
    description: 'Write text to the macOS clipboard.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'The text to copy to the clipboard.',
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'clipboard_read',
    description: 'Read text from the macOS clipboard.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];

const input = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

input.on('line', async (line) => {
  if (line.trim() === '') {
    return;
  }

  let message;

  try {
    message = JSON.parse(line);
  } catch (error) {
    write({
      jsonrpc: '2.0',
      error: {
        code: -32700,
        message: 'Parse error',
      },
    });

    return;
  }

  if (message.id === undefined) {
    return;
  }

  try {
    write({
      jsonrpc: '2.0',
      id: message.id,
      result: await handle(message.method, message.params ?? {}),
    });
  } catch (error) {
    write({
      jsonrpc: '2.0',
      id: message.id,
      error: {
        code: -32000,
        message: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
});

async function handle(method, params) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'local-clipboard',
          version: '0.1.0',
        },
      };

    case 'ping':
      return {};

    case 'tools/list':
      return { tools };

    case 'tools/call':
      return callTool(params);

    default:
      throw new Error(`Unsupported method: ${method}`);
  }
}

async function callTool(params) {
  if (params.name === 'clipboard_write') {
    const text = params.arguments?.text;

    if (typeof text !== 'string') {
      throw new Error('clipboard_write requires a string text argument.');
    }

    await writeClipboard(text);

    return {
      content: [
        {
          type: 'text',
          text: `Copied ${text.length} characters to the clipboard.`,
        },
      ],
    };
  }

  if (params.name === 'clipboard_read') {
    return {
      content: [
        {
          type: 'text',
          text: await readClipboard(),
        },
      ],
    };
  }

  throw new Error(`Unknown tool: ${params.name}`);
}

async function writeClipboard(text) {
  if (process.env.CLIPBOARD_MCP_MEMORY === '1') {
    memoryClipboard = text;

    return;
  }

  await execClipboard('pbcopy', [], text);
}

async function readClipboard() {
  if (process.env.CLIPBOARD_MCP_MEMORY === '1') {
    return memoryClipboard;
  }

  return execClipboard('pbpaste');
}

function execClipboard(command, args = [], inputText = undefined) {
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr.trim() || error.message));

        return;
      }

      resolve(stdout);
    });

    if (inputText !== undefined) {
      child.stdin.end(inputText);
    }
  });
}

function write(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}
