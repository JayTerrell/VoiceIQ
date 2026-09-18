import * as dns from "node:dns/promises";
import * as net from "node:net";
import * as http from "node:http";
import * as https from "node:https";
import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { chromium } from "playwright-core";
import { isSafeAddress } from "./safeNetwork";
import { ObjectStorageService } from "./objectStorage";

const storage = new ObjectStorageService();
const MAX_BYTES = 5 * 1024 * 1024;
const USER_AGENT = "VoiceIQ/1.0 (+https://voiceiq.app/source-fetch)";

export class LinkParseError extends Error {
  public readonly code: "link_auth_required" | "link_unreadable";
  constructor(code: "link_auth_required" | "link_unreadable", message: string) {
    super(message);
    this.code = code;
  }
}

export async function assertSafeUrl(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { throw new LinkParseError("link_unreadable", "Enter a valid public http(s) URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.hostname === "localhost" || url.hostname.endsWith(".local") || net.isIP(url.hostname) ||
      url.hostname.includes("..")) {
    throw new LinkParseError("link_unreadable", "This URL is not a public web page.");
  }
  const addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isSafeAddress(address))) {
    throw new LinkParseError("link_unreadable", "This URL points to a private or unavailable network.");
  }
  return url;
}

export async function canonicalizeUrl(input: string) {
  const url = await assertSafeUrl(input);
  url.hash = "";
  return url.toString();
}

async function requestPinned(url: URL) {
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.hostname === "localhost" || url.hostname.endsWith(".local") || net.isIP(url.hostname) || url.hostname.includes("..")) {
    throw new LinkParseError("link_unreadable", "This URL is not a public web page.");
  }
  const addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
  const address = addresses.find(({ address: candidate }) => isSafeAddress(candidate))?.address;
  if (!address || addresses.some(({ address: candidate }) => !isSafeAddress(candidate))) {
    throw new LinkParseError("link_unreadable", "This URL points to a private or unavailable network.");
  }
  const transport = url.protocol === "https:" ? https : http;
  return await new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const request = transport.request({
      protocol: url.protocol,
      hostname: address,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method: "GET",
      headers: { host: url.host, "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,text/plain;q=.8" },
      ...(url.protocol === "https:" ? { servername: url.hostname } : {}),
      timeout: 20_000,
    }, (response) => {
      const chunks: Buffer[] = [];
      let total = 0;
      response.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BYTES) request.destroy(new LinkParseError("link_unreadable", "That page is too large to parse."));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks) }));
      response.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new LinkParseError("link_unreadable", "The page took too long to respond.")));
    request.on("error", reject);
    request.end();
  });
}

function readBody(response: { headers: http.IncomingHttpHeaders; body: Buffer }) {
  const type = String(response.headers["content-type"] ?? "").toLowerCase();
  if (!type.includes("text/html") && !type.includes("text/plain") && !type.includes("application/xhtml")) {
    throw new LinkParseError("link_unreadable", "That link does not contain readable HTML or text.");
  }
  return { text: response.body.toString("utf8"), type };
}

async function fetchPublicPage(start: URL) {
  let url = start;
  for (let hop = 0; hop <= 5; hop += 1) {
    const response = await requestPinned(url);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = String(response.headers.location || "");
      if (!location || hop === 5) throw new LinkParseError("link_unreadable", "The page redirected too many times.");
      url = new URL(location, url);
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      throw new LinkParseError("link_auth_required", "That page requires access. Paste the text instead.");
    }
    if (response.status < 200 || response.status >= 300) throw new LinkParseError("link_unreadable", "The page could not be fetched.");
    return { ...(await readBody(response)), finalUrl: url.toString(), status: response.status };
  }
  throw new LinkParseError("link_unreadable", "The page could not be fetched safely.");
}

function cleanHtml(html: string) {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  for (const node of Array.from(document.querySelectorAll("script,style,iframe,object,embed,form,input,link,meta,video,audio,source,track,svg,use,img"))) node.remove();
  for (const element of Array.from(document.querySelectorAll("*"))) {
    element.removeAttribute("style");
    element.removeAttribute("xmlns");
    element.removeAttribute("xmlns:xlink");
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name) || ["src", "href", "srcset", "action", "poster", "data", "background"].includes(attribute.name) ||
          /^(javascript|data):/i.test(attribute.value)) element.removeAttribute(attribute.name);
    }
  }
  return "<!doctype html><html><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src 'none'; media-src 'none'; connect-src 'none'; font-src 'none'; frame-src 'none'; style-src 'unsafe-inline'\"><style>body{font-family:system-ui;max-width:900px;margin:48px auto;padding:0 32px;line-height:1.6;color:#202020}</style></head><body>" +
    (document.body?.innerHTML ?? "") + "</body></html>";
}

export async function acquireLink(urlInput: string, ownerId?: string) {
  let url: URL;
  try { url = new URL(urlInput); } catch { throw new LinkParseError("link_unreadable", "Enter a valid public http(s) URL."); }
  const page = await fetchPublicPage(url);
  const dom = new JSDOM(page.text, { url: page.finalUrl });
  const document = dom.window.document;
  const og = (name: string) => document.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.getAttribute("content")?.trim() || null;
  const article = new Readability(document).parse();
  const articleText = article?.textContent?.replace(/\s+/g, " ").trim() || "";
  const visibleText = document.body?.textContent?.replace(/\s+/g, " ").trim() || "";
  const text = articleText || visibleText;
  if (text.length < 120 || (/sign in|log in|enable javascript|verify you are human/i.test(text) && text.length < 500)) {
    throw new LinkParseError("link_auth_required", "This page is behind a login or JavaScript shell. Paste the text instead.");
  }
  const safeHtml = cleanHtml(page.text);
  const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true });
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 1000 } });
    const browserPage = await context.newPage();
    await browserPage.route("**/*", (route) => route.abort());
    await browserPage.setContent(safeHtml, { waitUntil: "domcontentloaded", timeout: 15_000 });
    const screenshotBytes = await browserPage.screenshot({ type: "png", fullPage: false });
    await context.close();
    const screenshot = await storage.uploadBuffer("link.png", Buffer.from(screenshotBytes), "image/png");
    if (ownerId) await storage.trySetObjectEntityAclPolicy(screenshot, { owner: ownerId, visibility: "private" });
    return {
      title: og("og:title") || og("twitter:title") || article?.title || document.title || page.finalUrl,
      rawText: [`TITLE: ${og("og:title") || article?.title || document.title || ""}`, `DESCRIPTION: ${og("og:description") || ""}`, text].join("\n\n").slice(0, 200_000),
      meta: { canonicalUrl: page.finalUrl, finalUrl: page.finalUrl, fetchedStatus: page.status, contentType: page.type, ogTitle: og("og:title"), ogDescription: og("og:description"), ogImage: og("og:image"), ogSiteName: og("og:site_name"), screenshotKey: screenshot },
    };
  } finally { await browser.close(); }
}