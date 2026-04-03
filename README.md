# Safari MCP Server (Enhanced)

A comprehensive Model Context Protocol (MCP) server for Safari browser automation via Selenium WebDriver. This enhanced fork adds element interaction, form handling, tab management, and content reading tools on top of the original dev-tools-focused server.

> **macOS only** — requires Safari and `safaridriver`.

## Quick Start

```bash
# Prerequisites: enable Safari's remote automation
safaridriver --enable

# Install & build
npm install
npm run build

# Run
npm start
```

### Claude Desktop Configuration

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "safari": {
      "command": "node",
      "args": ["/path/to/safari-mcp-server/build/index.js"]
    }
  }
}
```

---

## Tools Reference

Every tool requires a `sessionId` string (create one with `safari_start_session`). Optional `timeout` parameters default to **10 000 ms**.

### Session Management

| Tool | Description |
|------|-------------|
| `safari_start_session` | Start a new Safari session. Options: `enableInspection`, `enableProfiling`, `usesTechnologyPreview`. |
| `safari_close_session` | Close a session and quit the browser. |
| `safari_list_sessions` | List all active session IDs. |

### Navigation

| Tool | Parameters | Description |
|------|-----------|-------------|
| `safari_navigate` | `url` | Navigate to a URL. |
| `safari_go_back` | | Go back in history. |
| `safari_go_forward` | | Go forward in history. |
| `safari_refresh` | | Reload the current page. |
| `safari_get_page_info` | | Get the current URL and page title. |
| `safari_set_window_size` | `width`, `height` | Resize the browser window. |
| `safari_get_cookies` | | Get all cookies for the current domain. |
| `safari_set_cookie` | `name`, `value`, `domain?`, `path?`, `secure?`, `httpOnly?`, `expiry?` | Set a cookie. |

### Element Interaction

All element tools accept a `selector` (CSS) and an optional `timeout`.

| Tool | Extra Parameters | Description |
|------|-----------------|-------------|
| `safari_click` | | Click an element. Waits for it, scrolls into view, and retries on stale references. |
| `safari_type` | `text`, `clearFirst?` | Type text into an input. Clears existing value by default. |
| `safari_select` | `value`, `by?` (`value` \| `text` \| `index`) | Select an option from a `<select>` dropdown. |
| `safari_hover` | | Hover over an element (triggers CSS `:hover` and JS `mouseenter`). |
| `safari_scroll` | `x?`, `y?`, `selector?` | Scroll by pixel offset, or scroll to an element if `selector` is provided. |
| `safari_wait_for_element` | `state?` (`present` \| `visible` \| `clickable` \| `hidden`) | Wait for an element to reach a desired state. Returns `true`/`false`. |

### Form Handling

| Tool | Parameters | Description |
|------|-----------|-------------|
| `safari_fill_form` | `fields[]` (each: `selector`, `value`, `type?`) | Fill multiple fields at once. Auto-detects `<select>`, checkbox, radio, and text inputs. |
| `safari_submit_form` | `selector` | Submit a form (clicks submit button, falls back to `form.submit()`). |
| `safari_get_form_values` | `selector` | Read current values of every named field in a form. |

### Tab Management

| Tool | Parameters | Description |
|------|-----------|-------------|
| `safari_new_tab` | `url?` | Open a new tab, optionally loading a URL. Returns the new tab's index and handle. |
| `safari_switch_tab` | `tabIndex` | Switch to a tab by zero-based index. |
| `safari_list_tabs` | | List all tabs with index, title, URL, and active flag. |
| `safari_close_tab` | `tabIndex?` | Close a tab (defaults to current). Cannot close the last tab. |

### Content Reading

| Tool | Parameters | Description |
|------|-----------|-------------|
| `safari_get_text` | `selector` | Get the visible text of an element. |
| `safari_get_html` | `selector`, `outer?` | Get `outerHTML` (default) or `innerHTML` of an element. |
| `safari_get_attribute` | `selector`, `attribute` | Read a specific attribute value. |
| `safari_get_page_text` | | Get the full visible text of the entire page (`<body>`). |
| `safari_find_elements` | `selector`, `limit?` | Find all matching elements; returns tag name, text (first 200 chars), and attributes. Default limit: 100. |

### Dev Tools & Inspection

| Tool | Parameters | Description |
|------|-----------|-------------|
| `safari_execute_script` | `script`, `args?` | Execute arbitrary JavaScript in the page context. |
| `safari_take_screenshot` | | Capture a PNG screenshot (returned as base64). |
| `safari_inspect_element` | `selector` | Inspect an element: tag, text, all attributes, bounding rect. |
| `safari_get_console_logs` | `logLevel?` (`ALL` \| `DEBUG` \| `INFO` \| `WARNING` \| `SEVERE`) | Retrieve captured console logs. |
| `safari_get_network_logs` | | Retrieve captured network/resource logs. |
| `safari_clear_console_logs` | | Clear the console log buffer. |
| `safari_clear_network_logs` | | Clear the network log buffer. |
| `safari_get_performance_metrics` | | Navigation timing and paint metrics. |

---

## Error Handling

All element-interaction tools use **robust error handling**:

- **Explicit waits** — every tool waits up to `timeout` ms (default 10 s) for elements to appear.
- **Scroll into view** — elements are scrolled to the center of the viewport before interaction.
- **Stale element retry** — if a DOM reference becomes stale (e.g., after a re-render), the tool retries up to 2 times.
- **Clear error messages** — failures include the CSS selector and the underlying error so you can diagnose quickly.

## Development

```bash
npm run dev       # build + run
npm run watch     # watch mode
npm run inspect   # run with MCP inspector
npm test          # build + run basic tests
```

## License

MIT — see [LICENSE](LICENSE).

## Credits

Original server by [lxman](https://github.com/lxman/safari-mcp-server). Enhanced with interaction, form, tab, and content-reading tools.
