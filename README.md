# local-clipboard-mcp

A tiny local MCP server for macOS text clipboard access.

It intentionally exposes only two tools:

- `clipboard_write`: write text to the macOS clipboard
- `clipboard_read`: read text from the macOS clipboard

No file access, clipboard history, image handling, or network calls.

## Requirements

- macOS
- Node.js 20+

## Usage

Run it directly:

```bash
npm start
```

MCP client config:

```json
{
  "mcpServers": {
    "clipboard": {
      "command": "npm",
      "args": ["start", "--silent"],
      "cwd": "/path/to/clipboard-mcp"
    }
  }
}
```

## Test

```bash
npm test
```
