// A small W3C WebDriver client, for the real-browser smoke set (R4): real Safari through safaridriver,
// and the installed Firefox through geckodriver. Playwright drives neither.
//
// Only the endpoints the smoke set uses are here, and every request has a timeout, so a hung driver or a
// stalled macOS runner fails the job instead of sitting until its limit (A's condition 6, B's week-9 log).
// It needs no dependency: plain `fetch` and `child_process`. Test-only: never imported from `src/`
// (`scripts/check-dist-clean.mjs` checks that `dist/` holds nothing of it).
//
// Author: Claude (Opus 5.5, claude-opus-5-5), working as B, 2026-12-26 (week 9, R4).
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

/** The W3C element reference key. */
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';

/** Raised for a WebDriver error response, with the endpoint and the driver's message. */
export class WebDriverError extends Error {}

/**
 * Starts a driver process and waits until it answers `/status`.
 *
 * @param {string} command - The driver (`safaridriver`, `geckodriver`, or a path to one).
 * @param {string[]} args - Its arguments; they must make it listen on `port`.
 * @param {number} port - The port it listens on.
 * @returns {Promise<{ url: string, stop: () => void }>} Its base URL, and a function that stops it.
 * @throws {Error} If it doesn't answer within 30 s, or exits first.
 */
export async function startDriver(command, args, port) {
  const proc = spawn(command, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  let exited = null;
  proc.on('exit', (code) => (exited = code));
  proc.on('error', (e) => (exited = e.message));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    if (exited !== null) throw new Error(`${command} exited before it was ready (${exited})`);
    try {
      const res = await fetch(`${url}/status`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return { url, stop: () => proc.kill() };
    } catch {
      // Not listening yet.
    }
    await sleep(500);
  }
  proc.kill();
  throw new Error(`${command} did not answer on port ${port} within 30 s`);
}

/** One WebDriver session. */
export class Session {
  /**
   * @param {string} base - The driver's base URL.
   * @param {string} id - The session id.
   * @param {Record<string, unknown>} capabilities - What the driver returned.
   */
  constructor(base, id, capabilities) {
    this.base = base;
    this.id = id;
    this.capabilities = capabilities;
  }

  /**
   * Opens a session.
   *
   * @param {string} base - The driver's base URL.
   * @param {Record<string, unknown>} alwaysMatch - The capabilities.
   * @returns {Promise<Session>} The session.
   */
  static async create(base, alwaysMatch) {
    const value = await request(base, 'POST', '/session', { capabilities: { alwaysMatch } }, 120_000);
    return new Session(base, value.sessionId, value.capabilities);
  }

  /**
   * One command in this session.
   *
   * @param {string} method - HTTP method.
   * @param {string} path - The path after `/session/{id}`.
   * @param {unknown} [body] - The JSON body.
   * @param {number} [timeoutMs] - The request's timeout.
   * @returns {Promise<any>} The response's `value`.
   */
  cmd(method, path, body, timeoutMs = 60_000) {
    return request(this.base, method, `/session/${this.id}${path}`, body, timeoutMs);
  }

  /** @param {string} url */
  navigate(url) {
    return this.cmd('POST', '/url', { url });
  }

  /**
   * Runs a script in the page (synchronous).
   *
   * @param {string} script - The function body; `arguments` holds `args`.
   * @param {unknown[]} [args]
   * @returns {Promise<any>} What it returned.
   */
  execute(script, args = []) {
    return this.cmd('POST', '/execute/sync', { script, args });
  }

  /**
   * Runs an asynchronous script; it calls `arguments[arguments.length - 1]` with its result.
   *
   * @param {string} script - The function body.
   * @param {unknown[]} [args]
   * @param {number} [timeoutMs] - Its timeout, also set as the session's script timeout.
   * @returns {Promise<any>} The value passed to the callback.
   */
  async executeAsync(script, args = [], timeoutMs = 60_000) {
    await this.cmd('POST', '/timeouts', { script: timeoutMs });
    return this.cmd('POST', '/execute/async', { script, args }, timeoutMs + 10_000);
  }

  /**
   * The first element matching a CSS selector.
   *
   * @param {string} css
   * @returns {Promise<string>} Its element id.
   */
  async find(css) {
    const value = await this.cmd('POST', '/element', { using: 'css selector', value: css });
    return value[ELEMENT];
  }

  /** @param {string} css - Clicks the first element matching it. */
  async click(css) {
    await this.cmd('POST', `/element/${await this.find(css)}/click`, {});
  }

  /**
   * Types into an element (Element Send Keys).
   *
   * @param {string} css
   * @param {string} text
   */
  async type(css, text) {
    await this.cmd('POST', `/element/${await this.find(css)}/value`, { text });
  }

  /** @param {object[]} actions - Perform Actions' input sources. */
  async perform(actions) {
    await this.cmd('POST', '/actions', { actions });
    await this.cmd('DELETE', '/actions');
  }

  /**
   * Polls a script until it returns something truthy.
   *
   * @param {string} script - A function body returning the condition's value.
   * @param {string} what - Named in the error.
   * @param {number} [timeoutMs]
   * @returns {Promise<any>} The truthy value.
   * @throws {Error} After `timeoutMs`, with the last value seen.
   */
  async until(script, what, timeoutMs = 20_000) {
    const end = Date.now() + timeoutMs;
    let last;
    while (Date.now() < end) {
      last = await this.execute(script);
      if (last) return last;
      await sleep(200);
    }
    throw new Error(`timed out after ${timeoutMs} ms waiting for ${what} (last: ${JSON.stringify(last)})`);
  }

  /** Ends the session; errors are ignored. */
  async close() {
    await this.cmd('DELETE', '', undefined, 30_000).catch(() => {});
  }
}

/**
 * One HTTP request to the driver.
 *
 * @param {string} base
 * @param {string} method
 * @param {string} path
 * @param {unknown} body
 * @param {number} timeoutMs
 * @returns {Promise<any>} The response's `value`.
 * @throws {WebDriverError} For an error response or a timeout.
 */
async function request(base, method, path, body, timeoutMs) {
  let res;
  try {
    res = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json; charset=utf-8' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new WebDriverError(`${method} ${path}: ${e instanceof Error && e.name === 'TimeoutError' ? `no answer within ${timeoutMs} ms` : String(e)}`);
  }
  const json = await res.json().catch(() => ({}));
  const value = json.value;
  if (!res.ok || (value && typeof value === 'object' && 'error' in value)) {
    throw new WebDriverError(`${method} ${path}: ${value?.error ?? res.status}: ${value?.message ?? ''}`.slice(0, 600));
  }
  return value;
}
