import { Page } from "patchright";
import * as fs from "fs";
import * as path from "path";
import { promisify } from "util";

const mkdir = promisify(fs.mkdir);
const writeFile = promisify(fs.writeFile);
const access = promisify(fs.access);

export interface NetworkEvent {
  timestamp: number;
  type: "request" | "response" | "requestFailed";
  url: string;
  method?: string;
  statusCode?: number;
  headers?: Record<string, string>;
  postData?: string;
  responseBody?: string;
  cookies?: any[];
}

export interface AuthEvent {
  timestamp: number;
  step: string;
  action: string;
  details?: any;
  screenshotPath?: string;
  htmlPath?: string;
}

export class AuthLogger {
  private baseDir: string;
  private screenshotsDir: string;
  private htmlDir: string;
  private networkDir: string;
  private eventsDir: string;
  private sessionId: string;
  private email: string;
  private authEvents: AuthEvent[] = [];
  private networkEvents: NetworkEvent[] = [];
  private startTime: number;
  private screenshotCounter: number = 0;
  private htmlCounter: number = 0;

  constructor(email: string) {
    this.email = email;
    this.sessionId = new Date().toISOString().replace(/[:.]/g, "-");
    this.startTime = Date.now();

    // Sanitize email for directory name
    const sanitizedEmail = email.replace(/[^a-zA-Z0-9@._-]/g, "_");

    // Create base directory structure: logs/{email}/
    this.baseDir = path.join(process.cwd(), "logs", sanitizedEmail);
    this.screenshotsDir = path.join(
      this.baseDir,
      "screenshots",
      this.sessionId,
    );
    this.htmlDir = path.join(this.baseDir, "html", this.sessionId);
    this.networkDir = path.join(this.baseDir, "network", this.sessionId);
    this.eventsDir = path.join(this.baseDir, "events", this.sessionId);
  }

  /**
   * Initialize the logger by creating all necessary directories
   */
  async initialize(): Promise<void> {
    try {
      await this.ensureDirectoryExists(this.baseDir);
      await this.ensureDirectoryExists(this.screenshotsDir);
      await this.ensureDirectoryExists(this.htmlDir);
      await this.ensureDirectoryExists(this.networkDir);
      await this.ensureDirectoryExists(this.eventsDir);

      console.log(`[AuthLogger] Initialized logging for ${this.email}`);
      console.log(`[AuthLogger] Base directory: ${this.baseDir}`);

      // Log initialization event
      await this.logEvent("initialization", "Logger initialized", {
        email: this.email,
        sessionId: this.sessionId,
        baseDir: this.baseDir,
      });
    } catch (error) {
      console.error("[AuthLogger] Failed to initialize:", error);
      throw error;
    }
  }

  /**
   * Ensure a directory exists, create it if it doesn't
   */
  private async ensureDirectoryExists(dir: string): Promise<void> {
    try {
      await access(dir);
    } catch {
      await mkdir(dir, { recursive: true });
    }
  }

  /**
   * Save the HTML content of the current page
   */
  async savePageHTML(
    page: Page,
    step: string,
    description?: string,
  ): Promise<string | null> {
    try {
      this.htmlCounter++;
      const timestamp = Date.now();
      const filename = `${String(this.htmlCounter).padStart(3, "0")}_${timestamp}_${step}.html`;
      const htmlPath = path.join(this.htmlDir, filename);

      const htmlContent = await page.content();
      await writeFile(htmlPath, htmlContent, "utf-8");

      console.log(`[AuthLogger] HTML saved: ${filename}`);

      // Log the HTML save event
      await this.logEvent(step, "HTML content saved", {
        description,
        filename,
        fullPath: htmlPath,
        size: `${(htmlContent.length / 1024).toFixed(2)} KB`,
      });

      return htmlPath;
    } catch (error) {
      console.error(`[AuthLogger] Failed to save HTML for ${step}:`, error);
      await this.logEvent(step, "HTML save failed", { error: String(error) });
      return null;
    }
  }

  /**
   * Take a screenshot of the current page
   */
  async takeScreenshot(
    page: Page,
    step: string,
    description?: string,
  ): Promise<string | null> {
    try {
      this.screenshotCounter++;
      const timestamp = Date.now();
      const filename = `${String(this.screenshotCounter).padStart(3, "0")}_${timestamp}_${step}.png`;
      const screenshotPath = path.join(this.screenshotsDir, filename);

      await page.screenshot({
        path: screenshotPath,
        fullPage: true,
        type: "png",
      });

      console.log(`[AuthLogger] Screenshot saved: ${filename}`);

      // Log the screenshot event
      await this.logEvent(
        step,
        "Screenshot captured",
        {
          description,
          filename,
          fullPath: screenshotPath,
        },
        screenshotPath,
      );

      return screenshotPath;
    } catch (error) {
      console.error(
        `[AuthLogger] Failed to take screenshot for ${step}:`,
        error,
      );
      await this.logEvent(step, "Screenshot failed", { error: String(error) });
      return null;
    }
  }

  /**
   * Capture both screenshot and HTML of the current page
   */
  async capturePageState(
    page: Page,
    step: string,
    description?: string,
  ): Promise<{ screenshotPath: string | null; htmlPath: string | null }> {
    const screenshotPath = await this.takeScreenshot(page, step, description);
    const htmlPath = await this.savePageHTML(page, step, description);

    return { screenshotPath, htmlPath };
  }

  /**
   * Log an authentication event
   */
  async logEvent(
    step: string,
    action: string,
    details?: any,
    screenshotPath?: string,
    htmlPath?: string,
  ): Promise<void> {
    const event: AuthEvent = {
      timestamp: Date.now(),
      step,
      action,
      details,
      screenshotPath,
      htmlPath,
    };

    this.authEvents.push(event);

    // Also write individual event to console for real-time monitoring
    console.log(`[AuthLogger] Event: [${step}] ${action}`, details || "");

    // Periodically save events to disk (every 5 events)
    if (this.authEvents.length % 5 === 0) {
      await this.saveEvents();
    }
  }

  /**
   * Log a network event (request or response)
   */
  async logNetworkEvent(event: NetworkEvent): Promise<void> {
    this.networkEvents.push(event);

    // Periodically save network events (every 10 events)
    if (this.networkEvents.length % 10 === 0) {
      await this.saveNetworkEvents();
    }
  }

  /**
   * Setup CDP network monitoring for a page
   */
  async setupNetworkMonitoring(page: Page): Promise<void> {
    try {
      const client = await page.context().newCDPSession(page);
      await client.send("Network.enable");

      // Log all requests
      client.on("Network.requestWillBeSent", async (params: any) => {
        await this.logNetworkEvent({
          timestamp: Date.now(),
          type: "request",
          url: params.request.url,
          method: params.request.method,
          headers: params.request.headers,
          postData: params.request.postData,
        });
      });

      // Log all responses
      client.on("Network.responseReceived", async (params: any) => {
        const response = params.response;

        // Try to get response body for important requests
        let responseBody: string | undefined;
        try {
          if (
            response.url.includes("oauth") ||
            response.url.includes("token") ||
            response.url.includes("auth")
          ) {
            const bodyResult = await client.send("Network.getResponseBody", {
              requestId: params.requestId,
            });
            responseBody = bodyResult.body;
          }
        } catch (e) {
          // Response body might not be available for all requests
        }

        await this.logNetworkEvent({
          timestamp: Date.now(),
          type: "response",
          url: response.url,
          method: response.requestMethod,
          statusCode: response.status,
          headers: response.headers,
          responseBody,
        });
      });

      // Log failed requests
      client.on("Network.loadingFailed", async (params: any) => {
        await this.logNetworkEvent({
          timestamp: Date.now(),
          type: "requestFailed",
          url: params.documentURL || "unknown",
        });
      });

      console.log("[AuthLogger] Network monitoring enabled");
      await this.logEvent(
        "network-monitoring",
        "CDP network monitoring enabled",
      );
    } catch (error) {
      console.error("[AuthLogger] Failed to setup network monitoring:", error);
      await this.logEvent(
        "network-monitoring",
        "Failed to enable network monitoring",
        {
          error: String(error),
        },
      );
    }
  }

  /**
   * Log cookies from the page context
   */
  async logCookies(page: Page, step: string): Promise<void> {
    try {
      const cookies = await page.context().cookies();
      const cookieFile = path.join(
        this.networkDir,
        `cookies_${step}_${Date.now()}.json`,
      );

      await writeFile(cookieFile, JSON.stringify(cookies, null, 2));

      await this.logEvent(step, "Cookies captured", {
        count: cookies.length,
        file: cookieFile,
      });
    } catch (error) {
      console.error("[AuthLogger] Failed to log cookies:", error);
    }
  }

  /**
   * Save all auth events to disk
   */
  private async saveEvents(): Promise<void> {
    try {
      const eventsFile = path.join(this.eventsDir, "auth_events.json");
      await writeFile(eventsFile, JSON.stringify(this.authEvents, null, 2));
    } catch (error) {
      console.error("[AuthLogger] Failed to save events:", error);
    }
  }

  /**
   * Save all network events to disk
   */
  private async saveNetworkEvents(): Promise<void> {
    try {
      const networkFile = path.join(this.networkDir, "network_events.json");
      await writeFile(networkFile, JSON.stringify(this.networkEvents, null, 2));
    } catch (error) {
      console.error("[AuthLogger] Failed to save network events:", error);
    }
  }

  /**
   * Generate a summary of the authentication session
   */
  async generateSummary(success: boolean, error?: string): Promise<void> {
    const endTime = Date.now();
    const duration = endTime - this.startTime;

    const summary = {
      email: this.email,
      sessionId: this.sessionId,
      startTime: new Date(this.startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      duration: `${(duration / 1000).toFixed(2)}s`,
      success,
      error,
      stats: {
        totalEvents: this.authEvents.length,
        totalNetworkEvents: this.networkEvents.length,
        screenshotsTaken: this.screenshotCounter,
        htmlPagesSaved: this.htmlCounter,
      },
      directories: {
        base: this.baseDir,
        screenshots: this.screenshotsDir,
        html: this.htmlDir,
        network: this.networkDir,
        events: this.eventsDir,
      },
    };

    try {
      const summaryFile = path.join(
        this.baseDir,
        `summary_${this.sessionId}.json`,
      );
      await writeFile(summaryFile, JSON.stringify(summary, null, 2));

      console.log(`[AuthLogger] Summary saved: ${summaryFile}`);
      console.log(`[AuthLogger] Session completed in ${summary.duration}`);
      console.log(
        `[AuthLogger] Total events: ${summary.stats.totalEvents}, Screenshots: ${summary.stats.screenshotsTaken}, HTML pages: ${summary.stats.htmlPagesSaved}, Network events: ${summary.stats.totalNetworkEvents}`,
      );
    } catch (error) {
      console.error("[AuthLogger] Failed to save summary:", error);
    }
  }

  /**
   * Remove base directory path from a full path for display
   */
  private getRelativePath(fullPath: string): string {
    return fullPath.replace(this.baseDir + "/", "");
  }

  /**
   * Generate an interactive HTML debug viewer
   */
  async generateDebugHTML(): Promise<void> {
    try {
      const debugFile = path.join(this.baseDir, "index.html");

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Auth Debug - ${this.email}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: #f5f5f5;
      padding: 20px;
    }
    .container { max-width: 1400px; margin: 0 auto; }
    .header {
      background: white;
      padding: 20px;
      border-radius: 8px;
      margin-bottom: 20px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header h1 { color: #333; margin-bottom: 10px; }
    .header p { color: #666; }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 15px;
      margin-bottom: 20px;
    }
    .stat-card {
      background: white;
      padding: 15px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .stat-card h3 { color: #666; font-size: 14px; margin-bottom: 5px; }
    .stat-card .value { color: #333; font-size: 24px; font-weight: bold; }
    .timeline {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .timeline h2 { margin-bottom: 20px; color: #333; }
    .event {
      border-left: 3px solid #4CAF50;
      padding: 15px;
      margin-bottom: 15px;
      background: #f9f9f9;
      border-radius: 4px;
      position: relative;
    }
    .event.failed { border-left-color: #f44336; }
    .event-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .event-step {
      font-weight: bold;
      color: #333;
      font-size: 16px;
    }
    .event-time {
      color: #999;
      font-size: 12px;
    }
    .event-action {
      color: #666;
      margin-bottom: 10px;
    }
    .event-details {
      background: white;
      padding: 10px;
      border-radius: 4px;
      margin-top: 10px;
      font-size: 12px;
      color: #666;
      max-height: 400px;
      overflow: auto;
    }
    .json-key { color: #881391; font-weight: bold; }
    .json-string { color: #1A1AA6; }
    .json-number { color: #098658; }
    .json-boolean { color: #0E5C99; }
    .json-null { color: #999; }
    .json-object { margin-left: 20px; }
    .file-link {
      color: #2196F3;
      text-decoration: underline;
      cursor: pointer;
    }
    .file-link:hover {
      color: #0b7dda;
    }
    .event-links {
      margin-top: 10px;
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .btn {
      display: inline-block;
      padding: 8px 16px;
      background: #4CAF50;
      color: white;
      text-decoration: none;
      border-radius: 4px;
      font-size: 12px;
      transition: background 0.3s;
    }
    .btn:hover { background: #45a049; }
    .btn-secondary { background: #2196F3; }
    .btn-secondary:hover { background: #0b7dda; }
    .btn-info { background: #FF9800; }
    .btn-info:hover { background: #e68900; }
    .filter-bar {
      margin-bottom: 20px;
      padding: 15px;
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .filter-bar input {
      padding: 8px 12px;
      border: 1px solid #ddd;
      border-radius: 4px;
      width: 100%;
      max-width: 400px;
    }
    pre {
      white-space: pre-wrap;
      word-wrap: break-word;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Authentication Debug Log</h1>
      <p><strong>Email:</strong> ${this.email}</p>
      <p><strong>Session ID:</strong> ${this.sessionId}</p>
      <p><strong>Started:</strong> ${new Date(this.startTime).toLocaleString()}</p>
    </div>

    <div class="stats">
      <div class="stat-card">
        <h3>Total Events</h3>
        <div class="value">${this.authEvents.length}</div>
      </div>
      <div class="stat-card">
        <h3>Screenshots</h3>
        <div class="value">${this.screenshotCounter}</div>
      </div>
      <div class="stat-card">
        <h3>HTML Pages</h3>
        <div class="value">${this.htmlCounter}</div>
      </div>
      <div class="stat-card">
        <h3>Network Events</h3>
        <div class="value">${this.networkEvents.length}</div>
      </div>
    </div>

    <div class="filter-bar">
      <input type="text" id="searchInput" placeholder="Search events..." onkeyup="filterEvents()">
    </div>

    <div class="timeline">
      <h2>Event Timeline</h2>
      ${this.authEvents
        .map((event, index) => {
          const time = new Date(event.timestamp).toLocaleTimeString();
          const isFailed =
            event.action.toLowerCase().includes("failed") ||
            event.action.toLowerCase().includes("error");
          const screenshotLink = event.screenshotPath
            ? `<a href="${path.relative(this.baseDir, event.screenshotPath)}" target="_blank" class="btn">View Screenshot</a>`
            : "";
          const htmlLink = event.htmlPath
            ? `<a href="${path.relative(this.baseDir, event.htmlPath)}" target="_blank" class="btn btn-info">View HTML</a>`
            : "";

          // Clean up details to remove baseDir paths
          let cleanedDetails = event.details;
          if (cleanedDetails) {
            cleanedDetails = JSON.parse(JSON.stringify(cleanedDetails));
            if (cleanedDetails.fullPath) {
              cleanedDetails.fullPath = this.getRelativePath(
                cleanedDetails.fullPath,
              );
            }
            if (cleanedDetails.baseDir) {
              delete cleanedDetails.baseDir;
            }
            if (cleanedDetails.file) {
              cleanedDetails.file = this.getRelativePath(cleanedDetails.file);
            }
            // Also check for screenshot/html file paths in details
            if (cleanedDetails.screenshotPath) {
              cleanedDetails.screenshotPath = this.getRelativePath(
                cleanedDetails.screenshotPath,
              );
            }
            if (cleanedDetails.htmlPath) {
              cleanedDetails.htmlPath = this.getRelativePath(
                cleanedDetails.htmlPath,
              );
            }
          }

          const details = cleanedDetails
            ? `<div class="event-details"><pre>${JSON.stringify(cleanedDetails, null, 2)}</pre></div>`
            : "";

          return `
          <div class="event ${isFailed ? "failed" : ""}" data-step="${event.step}" data-action="${event.action}">
            <div class="event-header">
              <span class="event-step">${index + 1}. ${event.step}</span>
              <span class="event-time">${time}</span>
            </div>
            <div class="event-action">${event.action}</div>
            ${details}
            <div class="event-links">
              ${screenshotLink}
              ${htmlLink}
            </div>
          </div>
        `;
        })
        .join("")}
    </div>

    <div class="timeline" style="margin-top: 20px;">
      <h2>Additional Resources</h2>
      <div class="event-links">
        <a href="events/${this.sessionId}/auth_events.json" target="_blank" class="btn btn-secondary">View Events JSON</a>
        <a href="network/${this.sessionId}/network_events.json" target="_blank" class="btn btn-secondary">View Network JSON</a>
        <a href="summary_${this.sessionId}.json" target="_blank" class="btn btn-secondary">View Summary JSON</a>
      </div>
    </div>
  </div>

  <script>
    function filterEvents() {
      const searchValue = document.getElementById('searchInput').value.toLowerCase();
      const events = document.querySelectorAll('.event');

      events.forEach(event => {
        const step = event.dataset.step.toLowerCase();
        const action = event.dataset.action.toLowerCase();
        const text = event.textContent.toLowerCase();

        if (step.includes(searchValue) || action.includes(searchValue) || text.includes(searchValue)) {
          event.style.display = '';
        } else {
          event.style.display = 'none';
        }
      });
    }

    function syntaxHighlight(json) {
      if (typeof json !== 'string') {
        json = JSON.stringify(json, null, 2);
      }
      json = json.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return json.replace(/("(\\\\u[a-zA-Z0-9]{4}|\\\\[^u]|[^\\\\"])*"(\\s*:)?|\\b(true|false|null)\\b|-?\\d+(?:\\\\.\\d*)?(?:[eE][+\\\\-]?\\d+)?)/g, function (match) {
        let cls = 'json-number';
        if (/^"/.test(match)) {
          if (/:$/.test(match)) {
            cls = 'json-key';
          } else {
            cls = 'json-string';
          }
        } else if (/true|false/.test(match)) {
          cls = 'json-boolean';
        } else if (/null/.test(match)) {
          cls = 'json-null';
        }
        return '<span class="' + cls + '">' + match + '</span>';
      });
    }

    // Make file paths clickable
    function makeFilePathsClickable(html) {
      // Match file paths in JSON strings (e.g., "file": "path/to/file.json")
      return html.replace(/"((?:network|events|html|screenshots)[^"]+\\.(?:json|html|png))"/g, function(match, filepath) {
        return '"<a href="' + filepath + '" target="_blank" class="file-link">' + filepath + '</a>"';
      });
    }

    // Format all JSON in event details on page load
    document.addEventListener('DOMContentLoaded', function() {
      document.querySelectorAll('.event-details pre').forEach(function(pre) {
        try {
          const json = JSON.parse(pre.textContent);
          let formatted = syntaxHighlight(json);
          formatted = makeFilePathsClickable(formatted);
          pre.innerHTML = formatted;
        } catch(e) {
          // Not valid JSON, leave as is
        }
      });
    });
  </script>
</body>
</html>`;

      await writeFile(debugFile, html, "utf-8");
      console.log(`[AuthLogger] Debug HTML created: ${debugFile}`);

      // Also rename any existing debug.html to index.html for backwards compatibility
      const oldDebugFile = path.join(this.baseDir, "debug.html");
      try {
        await access(oldDebugFile);
        await writeFile(oldDebugFile, "", "utf-8"); // Clear old file
      } catch {
        // File doesn't exist, no need to clean up
      }
    } catch (error) {
      console.error("[AuthLogger] Failed to generate debug HTML:", error);
    }
  }

  /**
   * Finalize logging - save all remaining data and generate summary
   */
  async finalize(success: boolean, error?: string): Promise<void> {
    try {
      // Save any remaining events
      await this.saveEvents();
      await this.saveNetworkEvents();

      // Generate summary
      await this.generateSummary(success, error);

      // Generate debug HTML viewer
      await this.generateDebugHTML();

      console.log(`[AuthLogger] Logging finalized for ${this.email}`);
    } catch (error) {
      console.error("[AuthLogger] Failed to finalize logging:", error);
    }
  }

  /**
   * Get the base directory for this logger
   */
  getBaseDir(): string {
    return this.baseDir;
  }

  /**
   * Get the session ID
   */
  getSessionId(): string {
    return this.sessionId;
  }
}
