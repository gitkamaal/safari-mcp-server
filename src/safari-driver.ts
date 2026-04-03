import { Builder, By, until, logging, WebDriver, WebElement, Key } from 'selenium-webdriver';
import safari from 'selenium-webdriver/safari.js';
import {
  SafariSession,
  SafariSessionOptions,
  ConsoleLogEntry,
  NetworkLogEntry,
  ElementInspectionResult,
  PerformanceMetrics,
  LogLevel
} from './types.js';

const DEFAULT_WAIT_TIMEOUT = 10000; // 10 seconds
const MAX_RETRIES = 2;

/**
 * Helper: resolve a session or throw.
 */
function requireSession(sessions: Map<string, SafariSession>, sessionId: string): SafariSession {
  const session = sessions.get(sessionId);
  if (!session) {
    throw new Error(`Session ${sessionId} not found`);
  }
  return session;
}

/**
 * Helper: find an element with explicit wait + scroll-into-view + stale-element retry.
 */
async function findElementRobust(
  driver: WebDriver,
  selector: string,
  timeout: number = DEFAULT_WAIT_TIMEOUT
): Promise<WebElement> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Wait for element to be located in DOM
      const element = await driver.wait(
        until.elementLocated(By.css(selector)),
        timeout,
        `Element not found: ${selector}`
      );

      // Scroll into view so it becomes interactable
      await driver.executeScript(
        'arguments[0].scrollIntoView({block:"center",inline:"center"})',
        element
      );

      // Brief pause to let scroll settle
      await driver.sleep(100);

      return element;
    } catch (err: any) {
      lastError = err;
      // Only retry on stale element references
      if (err.name === 'StaleElementReferenceError' && attempt < MAX_RETRIES) {
        await driver.sleep(200);
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new Error(`Failed to find element: ${selector}`);
}

/**
 * Helper: wait for an element to be visible and interactable.
 */
async function waitForVisible(
  driver: WebDriver,
  selector: string,
  timeout: number = DEFAULT_WAIT_TIMEOUT
): Promise<WebElement> {
  const locator = By.css(selector);
  await driver.wait(until.elementLocated(locator), timeout, `Element not found: ${selector}`);
  const element = await driver.wait(
    until.elementIsVisible(driver.findElement(locator)),
    timeout,
    `Element not visible: ${selector}`
  );
  await driver.executeScript(
    'arguments[0].scrollIntoView({block:"center",inline:"center"})',
    element
  );
  return element;
}

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class SafariDriverManager {
  private sessions: Map<string, SafariSession> = new Map();

  // ─── Session Management ────────────────────────────────────────────

  async createSession(sessionId: string, options: SafariSessionOptions = {}): Promise<SafariSession> {
    if (this.sessions.has(sessionId)) {
      throw new Error(`Session ${sessionId} already exists`);
    }

    try {
      const safariOptions = new safari.Options();

      if (options.enableInspection) {
        try { (safariOptions as any).setAutomaticInspection(true); } catch (_) { /* unsupported */ }
      }
      if (options.enableProfiling) {
        try { (safariOptions as any).setAutomaticProfiling(true); } catch (_) { /* unsupported */ }
      }
      if (options.usesTechnologyPreview) {
        safariOptions.setTechnologyPreview(true);
      }

      const loggingPrefs = new logging.Preferences();
      loggingPrefs.setLevel(logging.Type.BROWSER, logging.Level.ALL);
      loggingPrefs.setLevel(logging.Type.PERFORMANCE, logging.Level.ALL);

      const driver = await new Builder()
        .forBrowser('safari')
        .setSafariOptions(safariOptions)
        .setLoggingPrefs(loggingPrefs)
        .build();

      const session: SafariSession = { driver, sessionId, options, createdAt: new Date() };
      this.sessions.set(sessionId, session);
      return session;
    } catch (error) {
      throw new Error(`Failed to create Safari session: ${errMsg(error)}`);
    }
  }

  getSession(sessionId: string): SafariSession | undefined {
    return this.sessions.get(sessionId);
  }

  async closeSession(sessionId: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      await session.driver.quit();
      this.sessions.delete(sessionId);
    } catch (error) {
      throw new Error(`Failed to close session: ${errMsg(error)}`);
    }
  }

  getAllSessions(): string[] {
    return Array.from(this.sessions.keys());
  }

  async closeAllSessions(): Promise<void> {
    for (const sessionId of this.getAllSessions()) {
      try { await this.closeSession(sessionId); } catch (_) { /* best effort */ }
    }
  }

  // ─── Navigation (original) ─────────────────────────────────────────

  async navigateToUrl(sessionId: string, url: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.get(url); }
    catch (error) { throw new Error(`Navigation failed: ${errMsg(error)}`); }
  }

  async getCurrentUrl(sessionId: string): Promise<string> {
    const session = requireSession(this.sessions, sessionId);
    return session.driver.getCurrentUrl();
  }

  async getPageTitle(sessionId: string): Promise<string> {
    const session = requireSession(this.sessions, sessionId);
    return session.driver.getTitle();
  }

  // ─── Navigation (new) ─────────────────────────────────────────────

  async goBack(sessionId: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.navigate().back(); }
    catch (error) { throw new Error(`Go back failed: ${errMsg(error)}`); }
  }

  async goForward(sessionId: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.navigate().forward(); }
    catch (error) { throw new Error(`Go forward failed: ${errMsg(error)}`); }
  }

  async refresh(sessionId: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.navigate().refresh(); }
    catch (error) { throw new Error(`Refresh failed: ${errMsg(error)}`); }
  }

  async setWindowSize(sessionId: string, width: number, height: number): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      await session.driver.manage().window().setRect({ width, height });
    } catch (error) {
      throw new Error(`Set window size failed: ${errMsg(error)}`);
    }
  }

  async getCookies(sessionId: string): Promise<any[]> {
    const session = requireSession(this.sessions, sessionId);
    try { return await session.driver.manage().getCookies(); }
    catch (error) { throw new Error(`Get cookies failed: ${errMsg(error)}`); }
  }

  async setCookie(sessionId: string, cookie: { name: string; value: string; domain?: string; path?: string; secure?: boolean; httpOnly?: boolean; expiry?: number }): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.manage().addCookie(cookie); }
    catch (error) { throw new Error(`Set cookie failed: ${errMsg(error)}`); }
  }

  // ─── Element Interaction ───────────────────────────────────────────

  async clickElement(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await findElementRobust(session.driver, selector, timeout);
      await session.driver.wait(until.elementIsEnabled(element), timeout, `Element not enabled: ${selector}`);
      await element.click();
    } catch (error) {
      throw new Error(`Click failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async typeInElement(sessionId: string, selector: string, text: string, clearFirst: boolean = true, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await findElementRobust(session.driver, selector, timeout);
      await session.driver.wait(until.elementIsEnabled(element), timeout, `Element not enabled: ${selector}`);
      if (clearFirst) {
        await element.clear();
      }
      await element.sendKeys(text);
    } catch (error) {
      throw new Error(`Type failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async selectOption(sessionId: string, selector: string, value: string, by: 'value' | 'text' | 'index' = 'value', timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const selectEl = await findElementRobust(session.driver, selector, timeout);

      if (by === 'index') {
        const options = await selectEl.findElements(By.tagName('option'));
        const idx = parseInt(value, 10);
        if (idx < 0 || idx >= options.length) throw new Error(`Index ${idx} out of range (0-${options.length - 1})`);
        await options[idx].click();
      } else if (by === 'text') {
        const option = await selectEl.findElement(By.xpath(`.//option[normalize-space(.)='${value}']`));
        await option.click();
      } else {
        const option = await selectEl.findElement(By.css(`option[value='${value}']`));
        await option.click();
      }
    } catch (error) {
      throw new Error(`Select failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async hoverElement(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await findElementRobust(session.driver, selector, timeout);
      await session.driver.actions({ bridge: true }).move({ origin: element }).perform();
    } catch (error) {
      throw new Error(`Hover failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async scrollPage(sessionId: string, x: number = 0, y: number = 0): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      await session.driver.executeScript(`window.scrollBy(${x}, ${y})`);
    } catch (error) {
      throw new Error(`Scroll failed: ${errMsg(error)}`);
    }
  }

  async scrollToElement(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await session.driver.wait(
        until.elementLocated(By.css(selector)),
        timeout,
        `Element not found: ${selector}`
      );
      await session.driver.executeScript(
        'arguments[0].scrollIntoView({block:"center",inline:"center",behavior:"smooth"})',
        element
      );
    } catch (error) {
      throw new Error(`Scroll to element failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async waitForElement(sessionId: string, selector: string, state: 'present' | 'visible' | 'clickable' | 'hidden' = 'visible', timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<boolean> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const locator = By.css(selector);
      if (state === 'present') {
        await session.driver.wait(until.elementLocated(locator), timeout);
      } else if (state === 'visible') {
        await session.driver.wait(until.elementLocated(locator), timeout);
        await session.driver.wait(until.elementIsVisible(session.driver.findElement(locator)), timeout);
      } else if (state === 'clickable') {
        const el = await session.driver.wait(until.elementLocated(locator), timeout);
        await session.driver.wait(until.elementIsVisible(el), timeout);
        await session.driver.wait(until.elementIsEnabled(el), timeout);
      } else if (state === 'hidden') {
        // Wait until the element is either gone or not visible
        await session.driver.wait(async () => {
          const elements = await session.driver.findElements(locator);
          if (elements.length === 0) return true;
          try {
            return !(await elements[0].isDisplayed());
          } catch (_) {
            return true; // stale = gone
          }
        }, timeout);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  // ─── Form Handling ─────────────────────────────────────────────────

  async fillForm(sessionId: string, fields: Array<{ selector: string; value: string; type?: 'text' | 'select' | 'checkbox' | 'radio' }>, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<{ filled: number; errors: string[] }> {
    const session = requireSession(this.sessions, sessionId);
    let filled = 0;
    const errors: string[] = [];

    for (const field of fields) {
      try {
        const element = await findElementRobust(session.driver, field.selector, timeout);
        const tagName = (await element.getTagName()).toLowerCase();
        const inputType = ((await element.getAttribute('type')) || '').toLowerCase();
        const fieldType = field.type || (tagName === 'select' ? 'select' : (inputType === 'checkbox' ? 'checkbox' : (inputType === 'radio' ? 'radio' : 'text')));

        switch (fieldType) {
          case 'select': {
            const option = await element.findElement(By.css(`option[value='${field.value}']`));
            await option.click();
            break;
          }
          case 'checkbox': {
            const checked = await element.isSelected();
            const want = field.value === 'true' || field.value === '1';
            if (checked !== want) await element.click();
            break;
          }
          case 'radio': {
            if (!(await element.isSelected())) await element.click();
            break;
          }
          default: {
            await element.clear();
            await element.sendKeys(field.value);
          }
        }
        filled++;
      } catch (error) {
        errors.push(`${field.selector}: ${errMsg(error)}`);
      }
    }
    return { filled, errors };
  }

  async submitForm(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const form = await findElementRobust(session.driver, selector, timeout);
      // Try to find a submit button first
      try {
        const submitBtn = await form.findElement(By.css('button[type="submit"], input[type="submit"]'));
        await submitBtn.click();
      } catch (_) {
        // Fall back to form.submit()
        await session.driver.executeScript('arguments[0].submit()', form);
      }
    } catch (error) {
      throw new Error(`Submit form failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async getFormValues(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<Record<string, any>> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const form = await findElementRobust(session.driver, selector, timeout);
      const values = await session.driver.executeScript(`
        const form = arguments[0];
        const data = {};
        const elements = form.elements;
        for (let i = 0; i < elements.length; i++) {
          const el = elements[i];
          if (!el.name) continue;
          if (el.type === 'checkbox') {
            data[el.name] = el.checked;
          } else if (el.type === 'radio') {
            if (el.checked) data[el.name] = el.value;
          } else if (el.tagName.toLowerCase() === 'select') {
            data[el.name] = el.value;
          } else {
            data[el.name] = el.value;
          }
        }
        return data;
      `, form);
      return values as Record<string, any>;
    } catch (error) {
      throw new Error(`Get form values failed on '${selector}': ${errMsg(error)}`);
    }
  }

  // ─── Tab Management ────────────────────────────────────────────────

  async newTab(sessionId: string, url?: string): Promise<{ handle: string; index: number }> {
    const session = requireSession(this.sessions, sessionId);
    try {
      // Open new tab via JS
      await session.driver.executeScript('window.open("")');
      const handles = await session.driver.getAllWindowHandles();
      const newHandle = handles[handles.length - 1];
      await session.driver.switchTo().window(newHandle);
      if (url) {
        await session.driver.get(url);
      }
      return { handle: newHandle, index: handles.length - 1 };
    } catch (error) {
      throw new Error(`New tab failed: ${errMsg(error)}`);
    }
  }

  async switchTab(sessionId: string, tabIndex: number): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const handles = await session.driver.getAllWindowHandles();
      if (tabIndex < 0 || tabIndex >= handles.length) {
        throw new Error(`Tab index ${tabIndex} out of range (0-${handles.length - 1})`);
      }
      await session.driver.switchTo().window(handles[tabIndex]);
    } catch (error) {
      throw new Error(`Switch tab failed: ${errMsg(error)}`);
    }
  }

  async listTabs(sessionId: string): Promise<Array<{ index: number; handle: string; title: string; url: string; active: boolean }>> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const handles = await session.driver.getAllWindowHandles();
      const currentHandle = await session.driver.getWindowHandle();
      const tabs: Array<{ index: number; handle: string; title: string; url: string; active: boolean }> = [];

      for (let i = 0; i < handles.length; i++) {
        await session.driver.switchTo().window(handles[i]);
        tabs.push({
          index: i,
          handle: handles[i],
          title: await session.driver.getTitle(),
          url: await session.driver.getCurrentUrl(),
          active: handles[i] === currentHandle
        });
      }

      // Switch back to the original tab
      await session.driver.switchTo().window(currentHandle);
      return tabs;
    } catch (error) {
      throw new Error(`List tabs failed: ${errMsg(error)}`);
    }
  }

  async closeTab(sessionId: string, tabIndex?: number): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const handles = await session.driver.getAllWindowHandles();
      if (handles.length <= 1) throw new Error('Cannot close the last tab');

      if (tabIndex !== undefined) {
        if (tabIndex < 0 || tabIndex >= handles.length) {
          throw new Error(`Tab index ${tabIndex} out of range (0-${handles.length - 1})`);
        }
        await session.driver.switchTo().window(handles[tabIndex]);
      }

      await session.driver.close();
      // Switch to the previous/first remaining tab
      const remaining = await session.driver.getAllWindowHandles();
      await session.driver.switchTo().window(remaining[0]);
    } catch (error) {
      throw new Error(`Close tab failed: ${errMsg(error)}`);
    }
  }

  // ─── Content Reading ───────────────────────────────────────────────

  async getText(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<string> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await findElementRobust(session.driver, selector, timeout);
      return await element.getText();
    } catch (error) {
      throw new Error(`Get text failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async getHtml(sessionId: string, selector: string, outer: boolean = true, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<string> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await findElementRobust(session.driver, selector, timeout);
      const prop = outer ? 'outerHTML' : 'innerHTML';
      return await session.driver.executeScript(`return arguments[0].${prop}`, element) as string;
    } catch (error) {
      throw new Error(`Get HTML failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async getAttribute(sessionId: string, selector: string, attribute: string, timeout: number = DEFAULT_WAIT_TIMEOUT): Promise<string | null> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await findElementRobust(session.driver, selector, timeout);
      return await element.getAttribute(attribute);
    } catch (error) {
      throw new Error(`Get attribute '${attribute}' failed on '${selector}': ${errMsg(error)}`);
    }
  }

  async getPageText(sessionId: string): Promise<string> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const body = await session.driver.findElement(By.tagName('body'));
      return await body.getText();
    } catch (error) {
      throw new Error(`Get page text failed: ${errMsg(error)}`);
    }
  }

  async findElements(sessionId: string, selector: string, timeout: number = DEFAULT_WAIT_TIMEOUT, limit: number = 100): Promise<Array<{ index: number; tagName: string; text: string; attributes: Record<string, string> }>> {
    const session = requireSession(this.sessions, sessionId);
    try {
      // Wait briefly for at least one element
      try {
        await session.driver.wait(until.elementLocated(By.css(selector)), timeout);
      } catch (_) {
        return []; // no elements found
      }

      const results = await session.driver.executeScript(`
        const els = document.querySelectorAll(arguments[0]);
        const limit = arguments[1];
        const results = [];
        for (let i = 0; i < Math.min(els.length, limit); i++) {
          const el = els[i];
          const attrs = {};
          for (const attr of el.attributes) {
            attrs[attr.name] = attr.value;
          }
          results.push({
            index: i,
            tagName: el.tagName.toLowerCase(),
            text: el.textContent?.substring(0, 200) || '',
            attributes: attrs
          });
        }
        return results;
      `, selector, limit);
      return results as Array<{ index: number; tagName: string; text: string; attributes: Record<string, string> }>;
    } catch (error) {
      throw new Error(`Find elements failed for '${selector}': ${errMsg(error)}`);
    }
  }

  // ─── Original: Console / Network / Script / Screenshot / Inspect / Perf ──

  async getConsoleLogs(sessionId: string, logLevel: LogLevel = 'ALL'): Promise<ConsoleLogEntry[]> {
    const session = requireSession(this.sessions, sessionId);
    try {
      await session.driver.executeScript(`
        if (!window.__safariMCPConsoleLogs) {
          window.__safariMCPConsoleLogs = [];
          const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
          ['log','warn','error','info','debug'].forEach(m => {
            console[m] = function(...args) {
              const msg = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
              window.__safariMCPConsoleLogs.push({ level: m.toUpperCase(), message: msg, timestamp: Date.now(), source: 'browser' });
              orig[m].apply(console, args);
            };
          });
        }
      `);
      const logs = await session.driver.executeScript('return window.__safariMCPConsoleLogs || []');
      const filtered = logLevel === 'ALL' ? logs : (logs as any[]).filter((l: any) => l.level === logLevel);
      return (filtered as any[]).map((l: any) => ({ level: l.level, message: l.message, timestamp: l.timestamp, source: l.source || 'browser' }));
    } catch (error) { throw new Error(`Failed to get console logs: ${errMsg(error)}`); }
  }

  async getNetworkLogs(sessionId: string): Promise<NetworkLogEntry[]> {
    const session = requireSession(this.sessions, sessionId);
    try {
      await session.driver.executeScript(`
        if (!window.__safariMCPNetworkLogs) {
          window.__safariMCPNetworkLogs = [];
          const existing = performance.getEntriesByType('resource');
          existing.forEach(e => {
            window.__safariMCPNetworkLogs.push({ method:'Network.resourceFinished', url:e.name, status:null, requestHeaders:null, responseHeaders:null, timestamp:Date.now()-(performance.now()-e.startTime), duration:e.duration });
          });
          if ('PerformanceObserver' in window) {
            new PerformanceObserver(list => {
              for (const e of list.getEntries()) {
                if (e.entryType==='resource') {
                  window.__safariMCPNetworkLogs.push({ method:'Network.resourceFinished', url:e.name, status:null, requestHeaders:null, responseHeaders:null, timestamp:Date.now()-(performance.now()-e.startTime), duration:e.duration });
                }
              }
            }).observe({ entryTypes:['resource'] });
          }
          const origFetch = window.fetch;
          window.fetch = function(...args) {
            const url = typeof args[0]==='string' ? args[0] : args[0].url;
            const start = Date.now();
            return origFetch.apply(this,args).then(r => {
              window.__safariMCPNetworkLogs.push({ method:'Network.responseReceived', url, status:r.status, requestHeaders:args[1]?.headers||null, responseHeaders:Object.fromEntries(r.headers.entries()), timestamp:start, duration:Date.now()-start });
              return r;
            }).catch(e => {
              window.__safariMCPNetworkLogs.push({ method:'Network.loadingFailed', url, status:null, requestHeaders:args[1]?.headers||null, responseHeaders:null, timestamp:start, duration:Date.now()-start, error:e.message });
              throw e;
            });
          };
        }
      `);
      const logs = await session.driver.executeScript('return window.__safariMCPNetworkLogs || []');
      return (logs as any[]).map((l: any) => ({ method: l.method, url: l.url, status: l.status, requestHeaders: l.requestHeaders, responseHeaders: l.responseHeaders, timestamp: l.timestamp, ...(l.duration !== undefined && { duration: l.duration }) }));
    } catch (error) { throw new Error(`Failed to get network logs: ${errMsg(error)}`); }
  }

  async executeScript(sessionId: string, script: string, args: any[] = []): Promise<any> {
    const session = requireSession(this.sessions, sessionId);
    try { return await session.driver.executeScript(script, ...args); }
    catch (error) { throw new Error(`Script execution failed: ${errMsg(error)}`); }
  }

  async takeScreenshot(sessionId: string): Promise<string> {
    const session = requireSession(this.sessions, sessionId);
    try { return await session.driver.takeScreenshot(); }
    catch (error) { throw new Error(`Screenshot failed: ${errMsg(error)}`); }
  }

  async inspectElement(sessionId: string, selector: string): Promise<ElementInspectionResult> {
    const session = requireSession(this.sessions, sessionId);
    try {
      const element = await session.driver.findElement(By.css(selector));
      const [tagName, text, attributes, boundingRect] = await Promise.all([
        element.getTagName(),
        element.getText(),
        session.driver.executeScript(`const el=arguments[0];const a={};for(let at of el.attributes){a[at.name]=at.value}return a;`, element),
        session.driver.executeScript(`const r=arguments[0].getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};`, element)
      ]);
      return { tagName, text: text.substring(0, 500), attributes: attributes as Record<string, string>, boundingRect: boundingRect as any };
    } catch (error) { throw new Error(`Element inspection failed: ${errMsg(error)}`); }
  }

  async getPerformanceMetrics(sessionId: string): Promise<PerformanceMetrics> {
    const session = requireSession(this.sessions, sessionId);
    try {
      return await session.driver.executeScript(`
        const t=performance.timing; const p=performance.getEntriesByType('paint');
        return { navigationStart:t.navigationStart, loadEventEnd:t.loadEventEnd, domContentLoadedEventEnd:t.domContentLoadedEventEnd,
          firstPaint:p.find(e=>e.name==='first-paint')?.startTime, firstContentfulPaint:p.find(e=>e.name==='first-contentful-paint')?.startTime };
      `) as PerformanceMetrics;
    } catch (error) { throw new Error(`Failed to get performance metrics: ${errMsg(error)}`); }
  }

  async clearConsoleLogs(sessionId: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.executeScript('if(window.__safariMCPConsoleLogs)window.__safariMCPConsoleLogs=[]'); }
    catch (error) { throw new Error(`Failed to clear console logs: ${errMsg(error)}`); }
  }

  async clearNetworkLogs(sessionId: string): Promise<void> {
    const session = requireSession(this.sessions, sessionId);
    try { await session.driver.executeScript('if(window.__safariMCPNetworkLogs)window.__safariMCPNetworkLogs=[]'); }
    catch (error) { throw new Error(`Failed to clear network logs: ${errMsg(error)}`); }
  }
}
