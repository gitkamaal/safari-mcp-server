import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { SafariDriverManager } from './safari-driver.js';
import { LogLevel } from './types.js';

type ToolResult = Array<{ type: string; text?: string; data?: string; mimeType?: string }>;

export class SafariMCPServer {
  private server: Server;
  private driverManager: SafariDriverManager;

  constructor() {
    this.server = new Server({
      name: 'safari-devtools-mcp',
      version: '2.0.0'
    }, {
      capabilities: {
        tools: {}
      }
    });

    this.driverManager = new SafariDriverManager();
    this.setupHandlers();
  }

  private setupHandlers(): void {
    this.server.setRequestHandler(
      CallToolRequestSchema,
      async (request) => {
        const { name, arguments: args } = request.params;
        return { content: await this.handleToolCall(name, args || {}) };
      }
    );

    this.server.setRequestHandler(
      ListToolsRequestSchema,
      async () => ({ tools: this.getToolDefinitions() })
    );
  }

  private getToolDefinitions() {
    return [
      // ─── Session Management ──────────────────────────────────────
      {
        name: 'safari_start_session',
        description: 'Start a new Safari automation session with dev tools access',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Unique session identifier' },
            options: {
              type: 'object',
              properties: {
                enableInspection: { type: 'boolean', description: 'Enable Web Inspector for debugging' },
                enableProfiling: { type: 'boolean', description: 'Enable timeline profiling' },
                usesTechnologyPreview: { type: 'boolean', description: 'Use Safari Technology Preview' }
              }
            }
          },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_close_session',
        description: 'Close a Safari automation session',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_list_sessions',
        description: 'List all active Safari sessions',
        inputSchema: { type: 'object', properties: {} }
      },

      // ─── Navigation ──────────────────────────────────────────────
      {
        name: 'safari_navigate',
        description: 'Navigate to a URL in Safari',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            url: { type: 'string', description: 'URL to navigate to' }
          },
          required: ['sessionId', 'url']
        }
      },
      {
        name: 'safari_go_back',
        description: 'Navigate back in browser history',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_go_forward',
        description: 'Navigate forward in browser history',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_refresh',
        description: 'Refresh the current page',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_get_page_info',
        description: 'Get current page URL and title',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_set_window_size',
        description: 'Set the browser window size',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            width: { type: 'number', description: 'Window width in pixels' },
            height: { type: 'number', description: 'Window height in pixels' }
          },
          required: ['sessionId', 'width', 'height']
        }
      },
      {
        name: 'safari_get_cookies',
        description: 'Get all cookies for the current page',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_set_cookie',
        description: 'Set a cookie in the browser',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            name: { type: 'string', description: 'Cookie name' },
            value: { type: 'string', description: 'Cookie value' },
            domain: { type: 'string', description: 'Cookie domain (optional)' },
            path: { type: 'string', description: 'Cookie path (optional)' },
            secure: { type: 'boolean', description: 'Secure flag (optional)' },
            httpOnly: { type: 'boolean', description: 'HttpOnly flag (optional)' },
            expiry: { type: 'number', description: 'Expiry as Unix timestamp (optional)' }
          },
          required: ['sessionId', 'name', 'value']
        }
      },

      // ─── Element Interaction ─────────────────────────────────────
      {
        name: 'safari_click',
        description: 'Click an element identified by CSS selector. Waits for the element and scrolls it into view.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element to click' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },
      {
        name: 'safari_type',
        description: 'Type text into an input element. Clears existing value by default.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the input element' },
            text: { type: 'string', description: 'Text to type' },
            clearFirst: { type: 'boolean', description: 'Clear the field before typing (default true)' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector', 'text']
        }
      },
      {
        name: 'safari_select',
        description: 'Select an option from a <select> dropdown',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the <select> element' },
            value: { type: 'string', description: 'Value, visible text, or index to select' },
            by: { type: 'string', enum: ['value', 'text', 'index'], description: 'How to match the option (default "value")' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector', 'value']
        }
      },
      {
        name: 'safari_hover',
        description: 'Hover over an element to trigger hover states or tooltips',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element to hover' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },
      {
        name: 'safari_scroll',
        description: 'Scroll the page by a given pixel offset, or scroll to an element',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            x: { type: 'number', description: 'Horizontal scroll offset in pixels' },
            y: { type: 'number', description: 'Vertical scroll offset in pixels' },
            selector: { type: 'string', description: 'CSS selector to scroll to (overrides x/y)' },
            timeout: { type: 'number', description: 'Max wait time in ms if using selector (default 10000)' }
          },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_wait_for_element',
        description: 'Wait for an element to reach a specific state (present, visible, clickable, or hidden)',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element' },
            state: { type: 'string', enum: ['present', 'visible', 'clickable', 'hidden'], description: 'Desired state (default "visible")' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },

      // ─── Form Handling ───────────────────────────────────────────
      {
        name: 'safari_fill_form',
        description: 'Fill multiple form fields at once. Supports text inputs, selects, checkboxes, and radio buttons.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            fields: {
              type: 'array',
              description: 'Array of fields to fill',
              items: {
                type: 'object',
                properties: {
                  selector: { type: 'string', description: 'CSS selector for the field' },
                  value: { type: 'string', description: 'Value to set' },
                  type: { type: 'string', enum: ['text', 'select', 'checkbox', 'radio'], description: 'Field type (auto-detected if omitted)' }
                },
                required: ['selector', 'value']
              }
            },
            timeout: { type: 'number', description: 'Max wait time per field in ms (default 10000)' }
          },
          required: ['sessionId', 'fields']
        }
      },
      {
        name: 'safari_submit_form',
        description: 'Submit a form by clicking its submit button or calling form.submit()',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the <form> element' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },
      {
        name: 'safari_get_form_values',
        description: 'Read current values of all named fields in a form',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the <form> element' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },

      // ─── Tab Management ──────────────────────────────────────────
      {
        name: 'safari_new_tab',
        description: 'Open a new browser tab, optionally navigating to a URL',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            url: { type: 'string', description: 'URL to open in the new tab (optional)' }
          },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_switch_tab',
        description: 'Switch to a tab by its index',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            tabIndex: { type: 'number', description: 'Zero-based tab index' }
          },
          required: ['sessionId', 'tabIndex']
        }
      },
      {
        name: 'safari_list_tabs',
        description: 'List all open tabs with their titles and URLs',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_close_tab',
        description: 'Close a tab by index (defaults to the current tab). Cannot close the last remaining tab.',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            tabIndex: { type: 'number', description: 'Zero-based tab index to close (optional, defaults to current)' }
          },
          required: ['sessionId']
        }
      },

      // ─── Content Reading ─────────────────────────────────────────
      {
        name: 'safari_get_text',
        description: 'Get the visible text content of an element',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },
      {
        name: 'safari_get_html',
        description: 'Get the HTML content of an element (outerHTML or innerHTML)',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element' },
            outer: { type: 'boolean', description: 'Return outerHTML (default true) or innerHTML (false)' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector']
        }
      },
      {
        name: 'safari_get_attribute',
        description: 'Get the value of a specific attribute on an element',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element' },
            attribute: { type: 'string', description: 'Attribute name to read' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' }
          },
          required: ['sessionId', 'selector', 'attribute']
        }
      },
      {
        name: 'safari_get_page_text',
        description: 'Get the full visible text content of the entire page',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_find_elements',
        description: 'Find all elements matching a CSS selector and return their tag, text, and attributes',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector' },
            timeout: { type: 'number', description: 'Max wait time in ms (default 10000)' },
            limit: { type: 'number', description: 'Max number of elements to return (default 100)' }
          },
          required: ['sessionId', 'selector']
        }
      },

      // ─── Dev Tools ───────────────────────────────────────────────
      {
        name: 'safari_get_console_logs',
        description: 'Get browser console logs for debugging',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            logLevel: { type: 'string', enum: ['ALL', 'DEBUG', 'INFO', 'WARNING', 'SEVERE'], description: 'Filter logs by level' }
          },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_get_network_logs',
        description: 'Get network activity logs for performance analysis',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_clear_console_logs',
        description: 'Clear captured console logs for a session',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_clear_network_logs',
        description: 'Clear captured network logs for a session',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_execute_script',
        description: 'Execute JavaScript in the browser context',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            script: { type: 'string', description: 'JavaScript code to execute' },
            args: { type: 'array', description: 'Arguments to pass to the script' }
          },
          required: ['sessionId', 'script']
        }
      },
      {
        name: 'safari_take_screenshot',
        description: 'Take a screenshot of the current page',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      },
      {
        name: 'safari_inspect_element',
        description: 'Inspect a DOM element and get its properties, attributes, and bounding rect',
        inputSchema: {
          type: 'object',
          properties: {
            sessionId: { type: 'string', description: 'Session identifier' },
            selector: { type: 'string', description: 'CSS selector for the element' }
          },
          required: ['sessionId', 'selector']
        }
      },
      {
        name: 'safari_get_performance_metrics',
        description: 'Get page performance metrics (navigation timing, paint events)',
        inputSchema: {
          type: 'object',
          properties: { sessionId: { type: 'string', description: 'Session identifier' } },
          required: ['sessionId']
        }
      }
    ];
  }

  private async handleToolCall(name: string, args: Record<string, any>): Promise<ToolResult> {
    try {
      switch (name) {
        // Session
        case 'safari_start_session': return await this.startSession(args);
        case 'safari_close_session': return await this.closeSession(args);
        case 'safari_list_sessions': return await this.listSessions();

        // Navigation
        case 'safari_navigate': return await this.navigate(args);
        case 'safari_go_back': return await this.goBack(args);
        case 'safari_go_forward': return await this.goForward(args);
        case 'safari_refresh': return await this.refreshPage(args);
        case 'safari_get_page_info': return await this.getPageInfo(args);
        case 'safari_set_window_size': return await this.setWindowSize(args);
        case 'safari_get_cookies': return await this.getCookies(args);
        case 'safari_set_cookie': return await this.setCookie(args);

        // Element Interaction
        case 'safari_click': return await this.click(args);
        case 'safari_type': return await this.type(args);
        case 'safari_select': return await this.select(args);
        case 'safari_hover': return await this.hover(args);
        case 'safari_scroll': return await this.scroll(args);
        case 'safari_wait_for_element': return await this.waitForElement(args);

        // Form Handling
        case 'safari_fill_form': return await this.fillForm(args);
        case 'safari_submit_form': return await this.submitForm(args);
        case 'safari_get_form_values': return await this.getFormValues(args);

        // Tab Management
        case 'safari_new_tab': return await this.newTab(args);
        case 'safari_switch_tab': return await this.switchTab(args);
        case 'safari_list_tabs': return await this.listTabs(args);
        case 'safari_close_tab': return await this.closeTab(args);

        // Content Reading
        case 'safari_get_text': return await this.getText(args);
        case 'safari_get_html': return await this.getHtml(args);
        case 'safari_get_attribute': return await this.getAttribute(args);
        case 'safari_get_page_text': return await this.getPageText(args);
        case 'safari_find_elements': return await this.findElements(args);

        // Dev Tools
        case 'safari_get_console_logs': return await this.getConsoleLogs(args);
        case 'safari_get_network_logs': return await this.getNetworkLogs(args);
        case 'safari_clear_console_logs': return await this.clearConsoleLogs(args);
        case 'safari_clear_network_logs': return await this.clearNetworkLogs(args);
        case 'safari_execute_script': return await this.executeScript(args);
        case 'safari_take_screenshot': return await this.takeScreenshot(args);
        case 'safari_inspect_element': return await this.inspectElement(args);
        case 'safari_get_performance_metrics': return await this.getPerformanceMetrics(args);

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error: unknown) {
      return [{ type: 'text', text: `Error: ${error instanceof Error ? error.message : String(error)}` }];
    }
  }

  // ─── Session Handlers ──────────────────────────────────────────────

  private async startSession(args: Record<string, any>): Promise<ToolResult> {
    const { sessionId, options = {} } = args;
    await this.driverManager.createSession(sessionId, options);
    return [{ type: 'text', text: `Safari session '${sessionId}' started successfully.\nInspection: ${options.enableInspection !== false}\nProfiling: ${options.enableProfiling !== false}\nTechnology Preview: ${options.usesTechnologyPreview === true}` }];
  }

  private async closeSession(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.closeSession(args.sessionId);
    return [{ type: 'text', text: `Safari session '${args.sessionId}' closed successfully` }];
  }

  private async listSessions(): Promise<ToolResult> {
    const sessions = this.driverManager.getAllSessions();
    return [{ type: 'text', text: `Active Safari Sessions (${sessions.length}):\n${sessions.join('\n') || '(none)'}` }];
  }

  // ─── Navigation Handlers ───────────────────────────────────────────

  private async navigate(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.navigateToUrl(args.sessionId, args.url);
    return [{ type: 'text', text: `Successfully navigated to: ${args.url}` }];
  }

  private async goBack(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.goBack(args.sessionId);
    const url = await this.driverManager.getCurrentUrl(args.sessionId);
    return [{ type: 'text', text: `Navigated back. Current URL: ${url}` }];
  }

  private async goForward(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.goForward(args.sessionId);
    const url = await this.driverManager.getCurrentUrl(args.sessionId);
    return [{ type: 'text', text: `Navigated forward. Current URL: ${url}` }];
  }

  private async refreshPage(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.refresh(args.sessionId);
    return [{ type: 'text', text: 'Page refreshed successfully' }];
  }

  private async getPageInfo(args: Record<string, any>): Promise<ToolResult> {
    const [url, title] = await Promise.all([
      this.driverManager.getCurrentUrl(args.sessionId),
      this.driverManager.getPageTitle(args.sessionId)
    ]);
    return [{ type: 'text', text: `Page Info:\nURL: ${url}\nTitle: ${title}` }];
  }

  private async setWindowSize(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.setWindowSize(args.sessionId, args.width, args.height);
    return [{ type: 'text', text: `Window resized to ${args.width}x${args.height}` }];
  }

  private async getCookies(args: Record<string, any>): Promise<ToolResult> {
    const cookies = await this.driverManager.getCookies(args.sessionId);
    return [{ type: 'text', text: `Cookies (${cookies.length}):\n${JSON.stringify(cookies, null, 2)}` }];
  }

  private async setCookie(args: Record<string, any>): Promise<ToolResult> {
    const { sessionId, name, value, domain, path, secure, httpOnly, expiry } = args;
    await this.driverManager.setCookie(sessionId, { name, value, domain, path, secure, httpOnly, expiry });
    return [{ type: 'text', text: `Cookie '${name}' set successfully` }];
  }

  // ─── Element Interaction Handlers ──────────────────────────────────

  private async click(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.clickElement(args.sessionId, args.selector, args.timeout);
    return [{ type: 'text', text: `Clicked element: ${args.selector}` }];
  }

  private async type(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.typeInElement(args.sessionId, args.selector, args.text, args.clearFirst ?? true, args.timeout);
    return [{ type: 'text', text: `Typed text into: ${args.selector}` }];
  }

  private async select(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.selectOption(args.sessionId, args.selector, args.value, args.by || 'value', args.timeout);
    return [{ type: 'text', text: `Selected '${args.value}' in: ${args.selector}` }];
  }

  private async hover(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.hoverElement(args.sessionId, args.selector, args.timeout);
    return [{ type: 'text', text: `Hovering over: ${args.selector}` }];
  }

  private async scroll(args: Record<string, any>): Promise<ToolResult> {
    if (args.selector) {
      await this.driverManager.scrollToElement(args.sessionId, args.selector, args.timeout);
      return [{ type: 'text', text: `Scrolled to element: ${args.selector}` }];
    }
    await this.driverManager.scrollPage(args.sessionId, args.x || 0, args.y || 0);
    return [{ type: 'text', text: `Scrolled by (${args.x || 0}, ${args.y || 0})` }];
  }

  private async waitForElement(args: Record<string, any>): Promise<ToolResult> {
    const found = await this.driverManager.waitForElement(args.sessionId, args.selector, args.state || 'visible', args.timeout);
    return [{ type: 'text', text: found ? `Element '${args.selector}' reached state '${args.state || 'visible'}'` : `Timeout: element '${args.selector}' did not reach state '${args.state || 'visible'}'` }];
  }

  // ─── Form Handling Handlers ────────────────────────────────────────

  private async fillForm(args: Record<string, any>): Promise<ToolResult> {
    const result = await this.driverManager.fillForm(args.sessionId, args.fields, args.timeout);
    let text = `Filled ${result.filled}/${args.fields.length} fields`;
    if (result.errors.length > 0) {
      text += `\nErrors:\n${result.errors.join('\n')}`;
    }
    return [{ type: 'text', text }];
  }

  private async submitForm(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.submitForm(args.sessionId, args.selector, args.timeout);
    return [{ type: 'text', text: `Form submitted: ${args.selector}` }];
  }

  private async getFormValues(args: Record<string, any>): Promise<ToolResult> {
    const values = await this.driverManager.getFormValues(args.sessionId, args.selector, args.timeout);
    return [{ type: 'text', text: `Form values for '${args.selector}':\n${JSON.stringify(values, null, 2)}` }];
  }

  // ─── Tab Management Handlers ───────────────────────────────────────

  private async newTab(args: Record<string, any>): Promise<ToolResult> {
    const tab = await this.driverManager.newTab(args.sessionId, args.url);
    return [{ type: 'text', text: `New tab opened (index: ${tab.index}, handle: ${tab.handle})${args.url ? `, navigated to: ${args.url}` : ''}` }];
  }

  private async switchTab(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.switchTab(args.sessionId, args.tabIndex);
    return [{ type: 'text', text: `Switched to tab index ${args.tabIndex}` }];
  }

  private async listTabs(args: Record<string, any>): Promise<ToolResult> {
    const tabs = await this.driverManager.listTabs(args.sessionId);
    const lines = tabs.map(t => `[${t.index}]${t.active ? ' (active)' : ''} ${t.title} — ${t.url}`);
    return [{ type: 'text', text: `Open Tabs (${tabs.length}):\n${lines.join('\n')}` }];
  }

  private async closeTab(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.closeTab(args.sessionId, args.tabIndex);
    return [{ type: 'text', text: `Tab closed${args.tabIndex !== undefined ? ` (index ${args.tabIndex})` : ''}` }];
  }

  // ─── Content Reading Handlers ──────────────────────────────────────

  private async getText(args: Record<string, any>): Promise<ToolResult> {
    const text = await this.driverManager.getText(args.sessionId, args.selector, args.timeout);
    return [{ type: 'text', text }];
  }

  private async getHtml(args: Record<string, any>): Promise<ToolResult> {
    const html = await this.driverManager.getHtml(args.sessionId, args.selector, args.outer ?? true, args.timeout);
    return [{ type: 'text', text: html }];
  }

  private async getAttribute(args: Record<string, any>): Promise<ToolResult> {
    const value = await this.driverManager.getAttribute(args.sessionId, args.selector, args.attribute, args.timeout);
    return [{ type: 'text', text: `${args.attribute}="${value}"` }];
  }

  private async getPageText(args: Record<string, any>): Promise<ToolResult> {
    const text = await this.driverManager.getPageText(args.sessionId);
    return [{ type: 'text', text }];
  }

  private async findElements(args: Record<string, any>): Promise<ToolResult> {
    const elements = await this.driverManager.findElements(args.sessionId, args.selector, args.timeout, args.limit);
    return [{ type: 'text', text: `Found ${elements.length} elements matching '${args.selector}':\n${JSON.stringify(elements, null, 2)}` }];
  }

  // ─── Dev Tools Handlers ────────────────────────────────────────────

  private async getConsoleLogs(args: Record<string, any>): Promise<ToolResult> {
    const logs = await this.driverManager.getConsoleLogs(args.sessionId, (args.logLevel || 'ALL') as LogLevel);
    return [{ type: 'text', text: `Console Logs (${logs.length} entries):\n\n${JSON.stringify(logs, null, 2)}` }];
  }

  private async getNetworkLogs(args: Record<string, any>): Promise<ToolResult> {
    const logs = await this.driverManager.getNetworkLogs(args.sessionId);
    return [{ type: 'text', text: `Network Logs (${logs.length} entries):\n\n${JSON.stringify(logs, null, 2)}` }];
  }

  private async clearConsoleLogs(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.clearConsoleLogs(args.sessionId);
    return [{ type: 'text', text: `Console logs cleared for session '${args.sessionId}'` }];
  }

  private async clearNetworkLogs(args: Record<string, any>): Promise<ToolResult> {
    await this.driverManager.clearNetworkLogs(args.sessionId);
    return [{ type: 'text', text: `Network logs cleared for session '${args.sessionId}'` }];
  }

  private async executeScript(args: Record<string, any>): Promise<ToolResult> {
    const result = await this.driverManager.executeScript(args.sessionId, args.script, args.args || []);
    return [{ type: 'text', text: `Script execution result:\n${JSON.stringify(result, null, 2)}` }];
  }

  private async takeScreenshot(args: Record<string, any>): Promise<ToolResult> {
    const screenshot = await this.driverManager.takeScreenshot(args.sessionId);
    return [
      { type: 'text', text: `Screenshot captured successfully (${screenshot.length} bytes base64 data)` },
      { type: 'image', data: screenshot, mimeType: 'image/png' }
    ];
  }

  private async inspectElement(args: Record<string, any>): Promise<ToolResult> {
    const info = await this.driverManager.inspectElement(args.sessionId, args.selector);
    return [{ type: 'text', text: `Element inspection for '${args.selector}':\n\n${JSON.stringify(info, null, 2)}` }];
  }

  private async getPerformanceMetrics(args: Record<string, any>): Promise<ToolResult> {
    const metrics = await this.driverManager.getPerformanceMetrics(args.sessionId);
    return [{ type: 'text', text: `Performance Metrics:\n\n${JSON.stringify(metrics, null, 2)}` }];
  }

  // ─── Server Lifecycle ──────────────────────────────────────────────

  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Safari MCP Server running on stdio');
  }

  async shutdown(): Promise<void> {
    try {
      await this.driverManager.closeAllSessions();
      console.error('All Safari sessions closed');
    } catch (error) {
      console.error('Error during shutdown:', error);
    }
  }
}
