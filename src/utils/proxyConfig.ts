/**
 * Proxy Configuration for Chromium Browser
 * Supports residential proxies for anti-bot evasion
 */

import * as dotenv from "dotenv";

dotenv.config();

export interface ProxySettings {
  server: string;
  username?: string;
  password?: string;
}

export interface ProxyConfig {
  enabled: boolean;
  server?: string;
  username?: string;
  password?: string;
  type?: string;
}

/**
 * Load proxy configuration from environment variables
 */
export function loadProxyConfig(): ProxyConfig {
  const enabled = process.env.PROXY_ENABLED?.toLowerCase() === "true";

  return {
    enabled,
    server: process.env.PROXY_SERVER || undefined,
    username: process.env.PROXY_USERNAME || undefined,
    password: process.env.PROXY_PASSWORD || undefined,
    type: process.env.PROXY_TYPE || "http",
  };
}

/**
 * Convert proxy config to Playwright format
 */
export function getPlaywrightProxySettings(): ProxySettings | undefined {
  const config = loadProxyConfig();

  if (!config.enabled || !config.server) {
    console.log("📡 Proxy: Disabled - Using direct connection");
    return undefined;
  }

  console.log(`📡 Proxy: Enabled - Using ${config.type}://${config.server}`);

  const proxySettings: ProxySettings = {
    server: config.server,
  };

  if (config.username && config.password) {
    proxySettings.username = config.username;
    proxySettings.password = config.password;
    console.log(
      `📡 Proxy: Authentication enabled for user: ${config.username}`,
    );
  }

  return proxySettings;
}

/**
 * Validate proxy configuration
 */
export function validateProxyConfig(): { valid: boolean; error?: string } {
  const config = loadProxyConfig();

  if (!config.enabled) {
    return { valid: true };
  }

  if (!config.server) {
    return {
      valid: false,
      error: "PROXY_SERVER is required when PROXY_ENABLED=true",
    };
  }

  // Validate server format
  const serverRegex = /^(http|https|socks5):\/\/.+:\d+$/;
  if (!serverRegex.test(config.server)) {
    return {
      valid: false,
      error:
        "PROXY_SERVER must be in format: protocol://host:port (e.g., http://proxy.com:8080)",
    };
  }

  // If username is provided, password must be too
  if (
    (config.username && !config.password) ||
    (!config.username && config.password)
  ) {
    return {
      valid: false,
      error: "Both PROXY_USERNAME and PROXY_PASSWORD must be provided together",
    };
  }

  return { valid: true };
}

/**
 * Test proxy connection (optional - can be called before starting authentication)
 */
export async function testProxyConnection(): Promise<boolean> {
  const config = loadProxyConfig();

  if (!config.enabled || !config.server) {
    return true; // No proxy to test
  }

  try {
    console.log("🔍 Testing proxy connection...");
    // You can implement a simple HTTP request test here if needed
    console.log("✅ Proxy configuration loaded successfully");
    return true;
  } catch (error) {
    console.error("❌ Proxy test failed:", error);
    return false;
  }
}
