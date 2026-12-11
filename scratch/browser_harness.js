/**
 * Native Chrome DevTools Protocol (CDP) Browser Automation Harness
 * Uses system Google Chrome (v154+) and Node.js v24 native WebSocket.
 * Zero external npm dependencies.
 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOT_DIR = path.resolve(__dirname, 'screenshots');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

class BrowserSession {
  constructor(port = 9222) {
    this.port = port;
    this.chromeProcess = null;
    this.ws = null;
    this.msgId = 0;
    this.callbacks = new Map();
    this.consoleLogs = [];
    this.exceptions = [];
    this.networkRequests = [];
    this.networkResponses = [];
    this.failedRequests = [];
  }

  async launch() {
    const profileDir = path.resolve(__dirname, 'chrome_test_profile_' + Date.now());
    fs.mkdirSync(profileDir, { recursive: true });

    const args = [
      '--headless=new',
      `--remote-debugging-port=${this.port}`,
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profileDir}`,
      'about:blank',
    ];

    this.chromeProcess = spawn(CHROME_PATH, args);

    // Wait for CDP endpoint to be available and get a page target
    for (let i = 0; i < 30; i++) {
      try {
        const listStr = await this.httpGet(`http://127.0.0.1:${this.port}/json/list`);
        const list = JSON.parse(listStr);
        const pageTarget = list.find((t) => t.type === 'page');
        if (pageTarget && pageTarget.webSocketDebuggerUrl) {
          await this.connectWebSocket(pageTarget.webSocketDebuggerUrl);
          return;
        }
      } catch (e) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    throw new Error('Failed to launch and connect to Chrome CDP on port ' + this.port);
  }

  httpGet(url) {
    return new Promise((resolve, reject) => {
      http
        .get(url, (res) => {
          let data = '';
          res.on('data', (c) => (data += c));
          res.on('end', () => resolve(data));
        })
        .on('error', reject);
    });
  }

  async connectWebSocket(wsUrl) {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = async () => {
        // Enable necessary CDP domains
        await this.send('Page.enable');
        await this.send('Runtime.enable');
        await this.send('Network.enable');
        await this.send('DOM.enable');
        resolve();
      };

      this.ws.onerror = (err) => reject(err);

      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const cb = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) {
            cb.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          } else {
            cb.resolve(msg.result);
          }
        } else if (msg.method) {
          this.handleEvent(msg.method, msg.params);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.msgId;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  handleEvent(method, params) {
    if (method === 'Runtime.consoleAPICalled') {
      const text = params.args.map((a) => a.value ?? a.description ?? JSON.stringify(a)).join(' ');
      this.consoleLogs.push({ type: params.type, text, timestamp: params.timestamp });
    } else if (method === 'Runtime.exceptionThrown') {
      const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text;
      this.exceptions.push({ description: desc, details: params.exceptionDetails });
    } else if (method === 'Network.requestWillBeSent') {
      this.networkRequests.push({
        requestId: params.requestId,
        url: params.request.url,
        method: params.request.method,
      });
    } else if (method === 'Network.responseReceived') {
      this.networkResponses.push({
        requestId: params.requestId,
        url: params.response.url,
        status: params.response.status,
      });
    } else if (method === 'Network.loadingFailed') {
      this.failedRequests.push({
        requestId: params.requestId,
        errorText: params.errorText,
        canceled: params.canceled,
      });
    }
  }

  async navigate(url, waitMs = 2000) {
    await this.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, waitMs));
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return res.result?.value;
  }

  async setViewport(width, height, isMobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: isMobile,
    });
  }

  async screenshot(filename) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(res.data, 'base64');
    const filePath = path.join(SCREENSHOT_DIR, filename);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  async waitForSelector(selector, timeoutMs = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const exists = await this.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
      if (exists) return true;
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  }

  async click(selector) {
    const clicked = await this.evaluate(`
      (() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (el) {
          el.scrollIntoView();
          el.click();
          return true;
        }
        return false;
      })()
    `);
    if (!clicked) throw new Error(`Could not click selector: ${selector}`);
    await new Promise((r) => setTimeout(r, 500));
  }

  async type(selector, value) {
    const typed = await this.evaluate(`
      (() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (el) {
          el.focus();
          const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value'
          )?.set;
          if (nativeInputValueSetter) {
            nativeInputValueSetter.call(el, ${JSON.stringify(value)});
          } else {
            el.value = ${JSON.stringify(value)};
          }
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
        return false;
      })()
    `);
    if (!typed) throw new Error(`Could not type into selector: ${selector}`);
  }

  async close() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {}
    }
    if (this.chromeProcess) {
      try {
        this.chromeProcess.kill();
      } catch (e) {}
    }
  }
}

module.exports = { BrowserSession, SCREENSHOT_DIR };
