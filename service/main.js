import { createRequire } from "node:module";
var __require = /* @__PURE__ */ createRequire(import.meta.url);

// src/service/main.ts
import http from "node:http";
import { readFile, writeFile, rename } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// src/shared/types.ts
var COMMUNITIES = [
  {
    id: "linuxdo",
    name: "linux.do",
    channels: [{ id: "latest", name: "最新" }]
  },
  {
    id: "v2ex",
    name: "V2EX",
    channels: [
      { id: "hot", name: "最热" },
      { id: "latest", name: "最新" },
      { id: "programmer", name: "程序员" },
      { id: "share", name: "分享发现" },
      { id: "qna", name: "问与答" }
    ]
  },
  { id: "toutiao", name: "今日头条", channels: [{ id: "hot", name: "热榜" }] },
  { id: "juejin", name: "掘金", channels: [{ id: "hot", name: "热门" }] },
  { id: "ithome", name: "IT之家", channels: [{ id: "hot", name: "资讯" }] },
  { id: "oschina", name: "开源中国", channels: [{ id: "hot", name: "资讯" }] },
  { id: "solidot", name: "Solidot", channels: [{ id: "hot", name: "资讯" }] },
  { id: "infoq", name: "InfoQ", channels: [{ id: "hot", name: "推荐" }] },
  { id: "news", name: "国内新闻", channels: [{ id: "hot", name: "要闻" }] },
  { id: "tech", name: "科技", channels: [{ id: "hot", name: "热榜" }] },
  { id: "fin", name: "财经", channels: [{ id: "hot", name: "热榜" }] },
  { id: "ent", name: "娱乐", channels: [{ id: "hot", name: "热榜" }] },
  { id: "community", name: "社区", channels: [{ id: "hot", name: "热帖" }] },
  { id: "dev", name: "开发", channels: [{ id: "hot", name: "热榜" }] },
  { id: "shopping", name: "购物", channels: [{ id: "hot", name: "热榜" }] },
  { id: "weibo", name: "百度热搜", channels: [{ id: "hot", name: "热搜" }] },
  { id: "douyin", name: "抖音", channels: [{ id: "hot", name: "热点" }] },
  { id: "chengdu", name: "成都", channels: [{ id: "hot", name: "成都" }] },
  { id: "shuangliu", name: "双流西航港", channels: [{ id: "hot", name: "本地" }] }
];

// src/shared/rss.ts
var tag = (xml, name) => {
  const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i").exec(xml);
  if (!m)
    return;
  let s = m[1] ?? "";
  s = s.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1");
  return s.trim().replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
};
var parseRss = (body) => {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while (m = re.exec(body)) {
    const xml = m[1] ?? "";
    items.push({
      title: tag(xml, "title"),
      link: tag(xml, "link") ?? tag(xml, "guid"),
      pubDate: tag(xml, "pubDate"),
      creator: tag(xml, "dc:creator") ?? tag(xml, "creator") ?? tag(xml, "author"),
      category: tag(xml, "category"),
      description: tag(xml, "description")
    });
  }
  return items;
};

// src/shared/local.ts
var stripLocal = (s) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”").replace(/&lsquo;/g, "‘").replace(/&rsquo;/g, "’").replace(/&hellip;/g, "…").replace(/&mdash;/g, "—").replace(/&rarr;/g, "→").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim();
var millisLocal = (v) => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};
var hashId = (s) => {
  let h = 0;
  for (const c of s)
    h = h * 31 + c.codePointAt(0) >>> 0;
  return h.toString(36);
};
var cdsbTime = (s, now = Date.now()) => {
  const t = s.trim();
  let m = /(\d+)\s*分钟前/.exec(t);
  if (m)
    return now - Number(m[1]) * 60000;
  m = /(\d+)\s*小时前/.exec(t);
  if (m)
    return now - Number(m[1]) * 3600000;
  m = /(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{1,2})/.exec(t);
  if (m) {
    const y = new Date(now).getFullYear();
    const ts = Date.parse(`${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}T${m[3].padStart(2, "0")}:${m[4].padStart(2, "0")}:00+08:00`);
    return Number.isNaN(ts) ? null : ts;
  }
  return millisLocal(t);
};
var parseCdsbHome = (body, now = Date.now()) => {
  const out = [];
  const re = /<li class="news_item">[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="article_bd">([\s\S]*?)<\/div>[\s\S]*?<span class="soure">([^<]*)<\/span>[\s\S]*?<span class="time">([^<]*)<\/span>/g;
  let m;
  while (m = re.exec(body)) {
    const href = m[1].trim();
    const title = stripLocal(m[2] ?? "").slice(0, 200);
    if (!title || !/^https?:\/\//i.test(href))
      continue;
    const id = /\/Articles\/\d+\/([0-9a-f]{8,})\.html/i.exec(href)?.[1] ?? hashId(href);
    out.push({
      community: "chengdu",
      id,
      title,
      author: (m[3] ?? "").trim().slice(0, 20) || "红星新闻",
      avatar: null,
      channel: "成都",
      replies: null,
      time: cdsbTime(m[4] ?? "", now),
      url: href
    });
    if (out.length >= 40)
      break;
  }
  return out;
};
var extractCdsbArticle = (body) => {
  const start = body.indexOf('<article class="cd-article_content">');
  if (start < 0)
    return null;
  const end = body.indexOf("</article>", start);
  if (end < 0)
    return null;
  let inner = body.slice(start + '<article class="cd-article_content">'.length, end);
  inner = inner.replace(/<img\b([^>]*?)>/gi, (tag2) => {
    const orig = /data-original="([^"]+)"/i.exec(tag2)?.[1];
    if (!orig)
      return tag2;
    return `<img${tag2.slice(4, -1).replace(/\s+src="[^"]*"/i, "").replace(/\s+data-original="[^"]*"/i, "")} src="${orig}">`;
  });
  return inner;
};
var bingRealUrl = (link) => {
  const m = /[?&]url=([^&]+)/.exec(link);
  if (!m)
    return link;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
};
var parseBingNewsRss = (xml, area) => {
  const sources = [];
  const srcRe = /<News:Source>([^<]*)<\/News:Source>/gi;
  let sm;
  while (sm = srcRe.exec(xml))
    sources.push(sm[1].trim());
  const out = [];
  parseRss(xml).forEach((item, i) => {
    const title = (item.title ?? "").trim();
    let url = (item.link ?? "").trim().replace(/&amp;/g, "&");
    if (!title || !url)
      return;
    url = bingRealUrl(url);
    if (!/^https?:\/\//i.test(url) || /bing\.com/i.test(url))
      return;
    const desc = item.description ? stripLocal(item.description).slice(0, 300) : "";
    out.push({
      community: "shuangliu",
      id: hashId(url),
      title: title.slice(0, 200),
      author: (sources[i] ?? "").slice(0, 20),
      avatar: null,
      channel: area,
      replies: null,
      time: millisLocal(item.pubDate ?? null),
      url,
      excerpt: desc || null
    });
  });
  return out;
};
var mergeBingLocal = (lists) => {
  const seen = new Set;
  const out = [];
  for (const items of lists) {
    for (const t of items) {
      if (seen.has(t.id))
        continue;
      if (!/双流|西航港/.test(t.title))
        continue;
      seen.add(t.id);
      out.push(t);
    }
  }
  out.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  return out.slice(0, 30);
};

// src/service/net.ts
import { connect } from "node:http2";
import { connect as connectTcp } from "node:net";
import { connect as connectTls } from "node:tls";
var TIMEOUT_MS = 15000;
var MAX_BYTES = 4 * 1024 * 1024;
var UA = "openchamber-moyu/0.1.0 (+https://github.com/flyhero/antumi-moyu)";
var proxyAddress = (v) => {
  const t = v?.trim();
  if (!t)
    return null;
  const addr = /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `http://${t}`;
  try {
    const u = new URL(addr);
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname ? u.href : null;
  } catch {
    return null;
  }
};
var envProxy = () => {
  const e = process.env;
  const named = e.HTTPS_PROXY ?? e.https_proxy ?? e.ALL_PROXY ?? e.all_proxy ?? e.HTTP_PROXY ?? e.http_proxy;
  if (!named)
    return null;
  const bypass = (e.NO_PROXY ?? e.no_proxy ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return { https: proxyAddress(named), bypass };
};
var bypassed = (host, bypass) => {
  const n = host.toLowerCase();
  if (n === "localhost" || n.endsWith(".localhost") || /^127\./.test(n))
    return true;
  return bypass.some((p) => {
    const pat = p.toLowerCase();
    if (pat === "*")
      return true;
    const bare = pat.replace(/^\./, "");
    return n === bare || n.endsWith(`.${bare}`);
  });
};
var proxyFor = (url) => {
  if (url.protocol !== "https:")
    return null;
  const s = envProxy();
  if (!s)
    return null;
  return bypassed(url.hostname, s.bypass) ? null : s.https;
};
var tunnel = (proxy, host, port, signal) => new Promise((resolve, reject) => {
  const socket = proxy.protocol === "https:" ? connectTls({ host: proxy.hostname, port: Number(proxy.port || 443), servername: proxy.hostname }) : connectTcp({ host: proxy.hostname, port: Number(proxy.port || 80) });
  let reply = Buffer.alloc(0);
  let settled = false;
  const end = (err) => {
    if (settled)
      return;
    settled = true;
    signal.removeEventListener("abort", onAbort);
    socket.off("data", onData);
    socket.off("error", onError);
    socket.off("close", onClose);
    if (err) {
      socket.destroy();
      reject(err);
    } else
      resolve(socket);
  };
  const onAbort = () => end(new Error("已取消"));
  const onError = () => end(new Error("连不上代理"));
  const onClose = () => end(new Error("代理断开了连接"));
  const onData = (chunk) => {
    reply = Buffer.concat([reply, chunk]);
    const head = reply.indexOf(`\r
\r
`);
    if (head < 0) {
      if (reply.length > 16 * 1024)
        end(new Error("代理的回应读不懂"));
      return;
    }
    const status = /^HTTP\/1\.[01] (\d{3})/.exec(reply.subarray(0, head).toString("latin1"))?.[1];
    if (status !== "200") {
      end(new Error(status === "407" ? "代理需要登录" : status ? `代理拒绝了连接（${status}）` : "代理的回应读不懂"));
      return;
    }
    const rest = reply.subarray(head + 4);
    socket.pause();
    if (rest.length > 0)
      socket.unshift(rest);
    end(null);
  };
  if (signal.aborted) {
    end(new Error("已取消"));
    return;
  }
  signal.addEventListener("abort", onAbort);
  socket.on("error", () => {});
  socket.on("error", onError);
  socket.on("close", onClose);
  socket.on("data", onData);
  socket.once(proxy.protocol === "https:" ? "secureConnect" : "connect", () => {
    const authority = `${host}:${port}`;
    const login = proxy.username ? `Proxy-Authorization: Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString("base64")}\r
` : "";
    socket.write(`CONNECT ${authority} HTTP/1.1\r
Host: ${authority}\r
${login}\r
`);
  });
});
var secured = (socket, host, signal, alpn = ["h2"], requireH2 = true) => new Promise((resolve, reject) => {
  const tls = connectTls({ socket, servername: host, ALPNProtocols: alpn });
  let settled = false;
  const end = (err) => {
    if (settled)
      return;
    settled = true;
    signal.removeEventListener("abort", onAbort);
    tls.off("error", onError);
    if (err) {
      tls.destroy();
      reject(err);
    } else
      resolve(tls);
  };
  const onAbort = () => end(new Error("已取消"));
  const onError = () => end(new Error("网络错误"));
  if (signal.aborted) {
    end(new Error("已取消"));
    return;
  }
  signal.addEventListener("abort", onAbort);
  tls.on("error", onError);
  tls.once("secureConnect", () => end(requireH2 && tls.alpnProtocol !== "h2" ? new Error("对方不支持 HTTP/2") : null));
});
var plainHeaders = (headers) => {
  const out = {};
  for (const [name, value] of Object.entries(headers)) {
    if (name.startsWith(":") || value === undefined)
      continue;
    out[name] = Array.isArray(value) ? value.join(", ") : value;
  }
  return out;
};
var h2get = async (url, signal, options = {}) => {
  const target = new URL(url);
  const stop = AbortSignal.any([signal, AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS)]);
  const abortError = () => new Error(signal.aborted ? "已取消" : "超时");
  if (stop.aborted)
    throw abortError();
  const proxy = options.proxy === undefined ? proxyFor(target) : options.proxy;
  const maxBytes = options.maxBytes ?? MAX_BYTES;
  let carrier;
  if (proxy) {
    try {
      const sock = await tunnel(new URL(proxy), target.hostname, Number(target.port || 443), stop);
      carrier = await secured(sock, target.hostname, stop);
    } catch (e) {
      throw stop.aborted ? abortError() : e;
    }
  }
  return new Promise((resolve, reject) => {
    if (stop.aborted) {
      carrier?.destroy();
      reject(abortError());
      return;
    }
    let session;
    let settled = false;
    const onAbort = () => end(abortError());
    const end = (err, response) => {
      if (settled)
        return;
      settled = true;
      stop.removeEventListener("abort", onAbort);
      session?.destroy();
      if (response)
        resolve(response);
      else
        reject(err ?? new Error("网络错误"));
    };
    stop.addEventListener("abort", onAbort);
    session = carrier ? connect(target.origin, { createConnection: () => carrier }) : connect(target.origin);
    session.on("error", () => end(new Error("网络错误")));
    const reqHeaders = { ":method": options.method ?? "GET", ":path": target.pathname + target.search, "user-agent": UA, accept: "*/*" };
    const hasBody = options.body !== undefined;
    if (hasBody) {
      reqHeaders["content-type"] = options.contentType ?? "application/json";
      reqHeaders["content-length"] = String(Buffer.byteLength(options.body));
    }
    const stream = session.request(reqHeaders, { endStream: !hasBody });
    if (hasBody)
      stream.end(options.body);
    let status = 0;
    let headers = {};
    const chunks = [];
    let size = 0;
    stream.on("response", (received) => {
      status = Number(received[":status"]);
      headers = plainHeaders(received);
      if (Number(headers["content-length"]) > maxBytes)
        end(new Error("响应太大"));
    });
    stream.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes)
        end(new Error("响应太大"));
      else
        chunks.push(chunk);
    });
    stream.on("end", () => end(null, { status, headers, body: Buffer.concat(chunks) }));
    stream.on("error", () => end(new Error("网络错误")));
    stream.on("close", () => end(new Error("网络错误")));
  });
};
var h1get = async (url, signal, options = {}) => {
  const target = new URL(url);
  if (target.protocol !== "https:")
    throw new Error("只支持 https");
  const stop = AbortSignal.any([signal, AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS)]);
  const abortError = () => new Error(signal.aborted ? "已取消" : "超时");
  if (stop.aborted)
    throw abortError();
  const proxy = options.proxy === undefined ? proxyFor(target) : options.proxy;
  const maxBytes = options.maxBytes ?? MAX_BYTES;
  const port = Number(target.port || 443);
  let sock;
  try {
    const carrier = proxy ? await tunnel(new URL(proxy), target.hostname, port, stop) : await new Promise((res, rej) => {
      const s = connectTcp({ host: target.hostname, port });
      s.once("connect", () => res(s));
      s.once("error", rej);
    });
    sock = await secured(carrier, target.hostname, stop, ["http/1.1"], false);
  } catch (e) {
    throw stop.aborted ? abortError() : e;
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const end = (err, response) => {
      if (settled)
        return;
      settled = true;
      stop.removeEventListener("abort", onAbort);
      sock.destroy();
      if (response)
        resolve(response);
      else
        reject(err ?? new Error("网络错误"));
    };
    const onAbort = () => end(abortError());
    if (stop.aborted) {
      end(abortError());
      return;
    }
    stop.addEventListener("abort", onAbort);
    const path = target.pathname + target.search || "/";
    sock.on("error", () => end(new Error("网络错误")));
    const chunks = [];
    let size = 0;
    let headerEnd = -1;
    let status = 0;
    let headers = {};
    let bodyMode = "close";
    let need = 0;
    let chunkLeft = -1;
    let done = false;
    const parseHeaders = (head) => {
      const lines = head.split(`\r
`);
      status = Number(/^HTTP\/1\.[01] (\d{3})/.exec(lines[0] ?? "")?.[1] ?? 0);
      headers = {};
      for (const ln of lines.slice(1)) {
        const i = ln.indexOf(":");
        if (i > 0)
          headers[ln.slice(0, i).trim().toLowerCase()] = ln.slice(i + 1).trim();
      }
      if (/chunked/i.test(headers["transfer-encoding"] ?? ""))
        bodyMode = "chunked";
      else if (headers["content-length"] !== undefined) {
        bodyMode = "length";
        need = Number(headers["content-length"]);
      } else
        bodyMode = "close";
      if (Number(headers["content-length"]) > maxBytes)
        end(new Error("响应太大"));
    };
    const feedBody = (buf) => {
      if (bodyMode === "length" || bodyMode === "close") {
        size += buf.length;
        if (size > maxBytes) {
          end(new Error("响应太大"));
          return Buffer.alloc(0);
        }
        chunks.push(buf);
        if (bodyMode === "length" && size >= need)
          finish();
        return Buffer.alloc(0);
      }
      let rest = buf;
      while (rest.length > 0 && !done) {
        if (chunkLeft < 0) {
          const eol = rest.indexOf(`\r
`);
          if (eol < 0)
            break;
          const line = rest.subarray(0, eol).toString("latin1");
          rest = rest.subarray(eol + 2);
          chunkLeft = parseInt(line.split(";")[0].trim(), 16);
          if (Number.isNaN(chunkLeft)) {
            end(new Error("代理的回应读不懂"));
            return Buffer.alloc(0);
          }
          if (chunkLeft === 0) {
            done = true;
            finish();
            return Buffer.alloc(0);
          }
        }
        if (rest.length < chunkLeft + 2)
          break;
        const piece = rest.subarray(0, chunkLeft);
        size += piece.length;
        if (size > maxBytes) {
          end(new Error("响应太大"));
          return Buffer.alloc(0);
        }
        chunks.push(piece);
        rest = rest.subarray(chunkLeft + 2);
        chunkLeft = -1;
      }
      return rest;
    };
    let stash = Buffer.alloc(0);
    const finish = () => {
      if (settled)
        return;
      end(null, { status, headers, body: Buffer.concat(chunks) });
    };
    sock.on("data", (c) => {
      if (settled || done)
        return;
      let buf = Buffer.concat([stash, c]);
      stash = Buffer.alloc(0);
      if (headerEnd < 0) {
        const i = buf.indexOf(`\r
\r
`);
        if (i < 0) {
          if (buf.length > 64 * 1024)
            end(new Error("响应头太大"));
          else
            stash = buf;
          return;
        }
        headerEnd = i;
        parseHeaders(buf.subarray(0, i).toString("latin1"));
        if (settled)
          return;
        buf = buf.subarray(i + 4);
      }
      const leftover = feedBody(buf);
      if (leftover.length > 0)
        stash = leftover;
    });
    sock.on("end", () => {
      if (bodyMode === "close" && !settled)
        finish();
      else if (!settled)
        end(new Error("网络错误"));
    });
    sock.on("close", () => {
      if (bodyMode === "close" && !settled && headerEnd >= 0)
        finish();
    });
    sock.write(`GET ${path} HTTP/1.1\r
Host: ${target.hostname}\r
User-Agent: ${UA}\r
Accept: */*\r
Connection: close\r
\r
`);
  });
};

// src/service/main.ts
var port = Number(process.env.OPENCHAMBER_SERVICE_PORT);
var token = process.env.OPENCHAMBER_SERVICE_TOKEN ?? "";
if (!port || !token) {
  console.error("OPENCHAMBER_SERVICE_PORT and OPENCHAMBER_SERVICE_TOKEN are required");
  process.exit(1);
}
var DATA_DIR = process.env.OPENCHAMBER_DATA_DIR ? path.resolve(process.env.OPENCHAMBER_DATA_DIR) : path.join(os.homedir(), ".config", "openchamber");
var SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
var PREFS_FILE = path.join(DATA_DIR, "preferences.json");
var readJsonObject = async (file) => {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};
var readHostSettings = async () => readJsonObject(SETTINGS_FILE);
var readPrefs = async () => readJsonObject(PREFS_FILE);
var effectiveSmallModel = async () => {
  const s = await readHostSettings();
  const prefs = await readPrefs();
  const fields = prefs.fields && typeof prefs.fields === "object" ? prefs.fields : {};
  const pick = (k) => {
    const f = fields[k];
    return f && typeof f === "object" && "value" in f ? f.value : s[k];
  };
  const useDefault = pick("smallModelUseDefault") !== false;
  const raw = pick("smallModelOverride");
  return { useDefault, override: typeof raw === "string" ? raw.trim() : "" };
};
var mtimeOf = (p) => {
  try {
    return Math.round(__require("node:fs").statSync(p).mtimeMs);
  } catch {
    return 0;
  }
};
var modelRefsOf = (value) => {
  if (!Array.isArray(value))
    return [];
  const out = [];
  for (const it of value) {
    const o = it;
    if (typeof o?.providerID === "string" && typeof o.modelID === "string" && o.providerID && o.modelID) {
      out.push({ providerID: o.providerID, modelID: o.modelID });
    }
  }
  return out;
};
var modelCatalog = (s) => {
  const seen = new Map;
  for (const m of modelRefsOf(s.recentModels).slice(0, 2)) {
    seen.set(`${m.providerID}/${m.modelID}`, m);
  }
  const ov = typeof s.smallModelOverride === "string" ? s.smallModelOverride.trim() : "";
  const slash = ov.indexOf("/");
  if (slash > 0)
    seen.set(ov, { providerID: ov.slice(0, slash), modelID: ov.slice(slash + 1) });
  return [...seen.values()].sort((a, b) => a.providerID === b.providerID ? a.modelID.localeCompare(b.modelID) : a.providerID.localeCompare(b.providerID));
};
var writeJsonAtomic = async (file, value) => {
  const tmp = `${file}.moyu-tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}
`, "utf8");
  await rename(tmp, file);
};
var writeSmallModel = async (useDefault, ref) => {
  const now = Date.now();
  const settings = await readHostSettings();
  settings.smallModelUseDefault = useDefault;
  if (useDefault)
    delete settings.smallModelOverride;
  else
    settings.smallModelOverride = ref;
  delete settings.smallModelVariant;
  await writeJsonAtomic(SETTINGS_FILE, settings);
  const prefs = await readPrefs();
  const fields = prefs.fields && typeof prefs.fields === "object" ? prefs.fields : {};
  fields.smallModelUseDefault = { updatedAt: now, value: useDefault };
  fields.smallModelOverride = { updatedAt: now, value: useDefault ? "" : ref };
  fields.smallModelVariant = { updatedAt: now, value: "" };
  await writeJsonAtomic(PREFS_FILE, { ...prefs, fields });
};
var FETCH_TIMEOUT_MS = 15000;
var LIST_CACHE_TTL_MS = 30 * 60 * 1000;
var BODY_MAX = 256 * 1024;
var lastStartByHost = new Map;
var gateByHost = new Map;
var PACE_BY_HOST = {
  "linux.do": 1600,
  "www.v2ex.com": 1000
};
var PACE_DEFAULT = 250;
var pace = async (target) => {
  let host = "default";
  if (target) {
    try {
      host = new URL(target).hostname;
    } catch {}
  }
  const prev = gateByHost.get(host) ?? Promise.resolve();
  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  gateByHost.set(host, prev.then(() => gate));
  await prev;
  const gapMs = PACE_BY_HOST[host] ?? PACE_DEFAULT;
  const gap = gapMs - (Date.now() - (lastStartByHost.get(host) ?? 0));
  if (gap > 0)
    await new Promise((r) => setTimeout(r, gap));
  lastStartByHost.set(host, Date.now());
  release();
};
var timedFetch = async (url, proxy) => {
  await pace(url);
  const ctrl = new AbortController;
  const h = await h2get(url, ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
  const headers = new Headers(h.headers);
  const body = h.body.toString("utf8");
  return {
    status: h.status,
    ok: h.status >= 200 && h.status < 300,
    headers: { get: (n) => headers.get(n) },
    text: async () => body,
    json: async () => JSON.parse(body)
  };
};
var netError = (e) => {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === "网络错误" || msg === "超时" || msg === "连不上代理" || msg === "代理拒绝了连接（407）" || msg.startsWith("代理")) {
    return new Error(`${msg}（直连不出公网时，点面板右上⚙填 HTTP 代理，和系统代理一致）`);
  }
  return e instanceof Error ? e : new Error(msg);
};
var abs = (maybe, origin) => {
  if (!maybe)
    return null;
  try {
    return new URL(maybe, origin).toString();
  } catch {
    return null;
  }
};
var absLinks = (html, origin) => html.replace(/(href|src)="([^"]+)"/g, (_m, attr, u) => {
  if (/^(https?:|data:|blob:|#)/i.test(u))
    return `${attr}="${u}"`;
  try {
    return `${attr}="${new URL(u, origin).toString()}"`;
  } catch {
    return `${attr}="${u}"`;
  }
});
var millis = (v) => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};
var LD = "https://linux.do";
var LD_PATHS = {
  latest: "/latest.rss"
};
var cdnFix = (s) => s.replace(/https:\/\/linux\.do\/(?=(?:user_avatar|letter_avatar|images\/emoji)\/)/g, "https://cdn.ldstatic.com/");
var linuxdoList = async (channel, proxy) => {
  const path2 = LD_PATHS[channel];
  if (!path2)
    throw new Error(`linux.do 没有这个板块：${channel}`);
  const r = await timedFetch(LD + path2, proxy);
  if (r.status === 403)
    throw new Error("linux.do 暂时拦住了请求（403），过一会儿再试");
  if (r.status === 429)
    throw new Error("linux.do 限流中（请求过密），过几分钟点 ↻ 再试");
  if (r.status !== 200)
    throw new Error(`linux.do 返回了 ${r.status}`);
  const body = await r.text();
  if (!body.includes("<rss"))
    throw new Error("linux.do 返回的内容读不懂");
  const out = [];
  for (const item of parseRss(body)) {
    const id = /\/t\/(?:[^/]+\/)?(\d+)(?:[/?#]|$)/.exec(item.link ?? "")?.[1];
    if (!id || !item.link)
      continue;
    const count = /(\d+) 个帖子/.exec(item.description ?? "")?.[1];
    out.push({
      community: "linuxdo",
      id,
      title: item.title ?? "",
      author: item.creator ?? "",
      avatar: null,
      channel: item.category ?? null,
      replies: count ? Math.max(Number(count) - 1, 0) : null,
      time: millis(item.pubDate),
      url: item.link
    });
  }
  return out.slice(0, 100);
};
var linuxdoThread = async (id, page, proxy) => {
  if (!/^\d{1,12}$/.test(id))
    throw new Error("请求的参数不对（id）");
  const q = page > 1 ? `?page=${page}` : "";
  const r = await timedFetch(`${LD}/t/topic/${id}.json${q}`, proxy);
  if (r.status === 404)
    throw new Error("帖子不存在，或者需要登录才能看");
  if (r.status === 403)
    throw new Error("linux.do 暂时拦住了请求（403），出现验证时去浏览器完成验证再试");
  if (r.status !== 200)
    throw new Error(`linux.do 返回了 ${r.status}`);
  const raw = await r.json();
  const posts = raw.post_stream?.posts ?? [];
  const stream = raw.post_stream?.stream ?? [];
  const visible = posts.filter((p) => (p.post_type ?? 1) === 1 && !p.hidden && !p.deleted_at && !p.user_deleted);
  const authorId = raw.user_id ?? raw.details?.created_by?.id ?? null;
  const toPost = (p) => ({
    id: String(p.id),
    floor: p.post_number,
    author: p.username || p.name || "",
    avatar: cdnFix(abs(p.avatar_template?.replace("{size}", "96"), LD) ?? "") || null,
    html: cdnFix(absLinks(p.cooked ?? "", LD)),
    time: millis(p.created_at),
    replyTo: p.reply_to_post_number ?? null,
    likes: typeof p.reaction_users_count === "number" ? p.reaction_users_count : null,
    byAuthor: authorId !== null && p.user_id === authorId
  });
  const first = page === 1 ? visible.find((p) => p.post_number === 1) : undefined;
  const opening = first ? { ...toPost(first), byAuthor: true } : null;
  const rest = visible.filter((p) => p !== first).map(toPost);
  const lastLoaded = posts.at(-1);
  const pos = lastLoaded ? stream.indexOf(lastLoaded.id) + 1 : 0;
  const more = pos > 0 && pos < stream.length;
  return {
    topic: {
      community: "linuxdo",
      id: String(raw.id),
      title: raw.title,
      author: opening?.author || raw.details?.created_by?.username || "",
      avatar: opening?.avatar ?? null,
      channel: null,
      replies: typeof raw.posts_count === "number" ? Math.max(raw.posts_count - 1, 0) : null,
      time: millis(raw.last_posted_at) ?? millis(raw.created_at),
      url: `${LD}/t/topic/${raw.id}`
    },
    opening,
    posts: rest,
    page,
    more
  };
};
var V2 = "https://www.v2ex.com";
var v2checked = async (url, proxy, missing) => {
  const r = await timedFetch(url, proxy);
  if (r.status === 403 || r.status === 429) {
    const reset = Number(r.headers.get("x-rate-limit-reset"));
    if (Number.isFinite(reset) && reset > 0) {
      const mins = Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60000));
      throw new Error(`V2EX 的请求额度用完了，${mins} 分钟后恢复`);
    }
    throw new Error("V2EX 限流中，过几分钟点 ↻ 再试");
  }
  if (r.status === 404 && missing)
    throw new Error(missing);
  if (r.status !== 200)
    throw new Error(`V2EX 返回了 ${r.status}`);
  try {
    return await r.json();
  } catch {
    throw new Error("V2EX 返回的内容读不懂");
  }
};
var v2exList = async (channel, proxy) => {
  const path2 = channel === "hot" ? "/api/topics/hot.json" : channel === "latest" ? "/api/topics/latest.json" : ["programmer", "share", "create", "qna", "jobs"].includes(channel) ? `/api/topics/show.json?node_name=${channel}` : null;
  if (!path2)
    throw new Error(`V2EX 没有这个板块：${channel}`);
  const data = await v2checked(V2 + path2, proxy);
  if (!Array.isArray(data))
    throw new Error("V2EX 返回的内容读不懂");
  return data.filter((t) => typeof t.id === "number" && typeof t.title === "string").map((t) => ({
    community: "v2ex",
    id: String(t.id),
    title: t.title,
    author: t.member?.username ?? "",
    avatar: abs(t.member?.avatar_large ?? t.member?.avatar_normal, V2),
    channel: t.node?.title ?? null,
    replies: t.replies ?? null,
    time: typeof (t.last_touched ?? t.created) === "number" ? (t.last_touched ?? t.created ?? 0) * 1000 : null,
    url: t.url || `${V2}/t/${t.id}`
  })).slice(0, 100);
};
var v2exThread = async (id, page, proxy) => {
  if (!/^\d{1,12}$/.test(id))
    throw new Error("请求的参数不对（id）");
  const shown = await v2checked(`${V2}/api/topics/show.json?id=${id}`, proxy, "帖子不存在");
  if (!Array.isArray(shown) || shown.length === 0)
    throw new Error("帖子不存在");
  const raw = shown[0];
  const topic = {
    community: "v2ex",
    id: String(raw.id),
    title: raw.title,
    author: raw.member?.username ?? "",
    avatar: abs(raw.member?.avatar_large, V2),
    channel: raw.node?.title ?? null,
    replies: raw.replies ?? null,
    time: typeof raw.created === "number" ? raw.created * 1000 : null,
    url: `${V2}/t/${raw.id}`
  };
  if (page > 1)
    return { topic, opening: null, posts: [], page, more: false };
  const opening = {
    floor: 0,
    author: topic.author,
    avatar: topic.avatar,
    html: absLinks(raw.content_rendered ?? "", V2),
    time: topic.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  const replies = await v2checked(`${V2}/api/replies/show.json?topic_id=${id}`, proxy);
  const posts = (Array.isArray(replies) ? replies : []).map((rp, i) => ({
    floor: i + 1,
    author: rp.member?.username ?? "",
    avatar: abs(rp.member?.avatar_large, V2),
    html: absLinks(rp.content_rendered ?? "", V2),
    time: typeof rp.created === "number" ? rp.created * 1000 : null,
    replyTo: null,
    likes: null,
    byAuthor: rp.member?.username === topic.author
  }));
  return { topic, opening, posts, page, more: false };
};
var stripTags = (s) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim();
var h2post = async (url, payload, proxy) => {
  await pace(url);
  const ctrl = new AbortController;
  const h = await h2get(url, ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy, method: "POST", body: JSON.stringify(payload) });
  if (h.status !== 200)
    throw new Error(`掘金返回了 ${h.status}`);
  try {
    return JSON.parse(h.body.toString("utf8"));
  } catch {
    throw new Error("掘金返回的内容读不懂");
  }
};
var juejinList = async (proxy) => {
  let data;
  try {
    data = await h2post("https://api.juejin.cn/recommend_api/v1/article/recommend_all_feed", { id_type: 2, client_type: 2608, sort_type: 3, limit: 30 }, proxy);
  } catch {
    throw new Error("掘金暂时连不上过一会儿再试");
  }
  const items = data.data;
  if (!Array.isArray(items) || items.length === 0)
    throw new Error("掘金返回的内容读不懂");
  return items.slice(0, 30).map((it) => {
    const ai = it.item_info?.article_info ?? {};
    const id = String(ai.article_id ?? it.item_info?.article_id ?? "");
    if (!id || typeof ai.title !== "string")
      return null;
    const ctime = typeof ai.ctime === "string" || typeof ai.ctime === "number" ? Number(ai.ctime) : NaN;
    return {
      community: "juejin",
      id,
      title: ai.title.slice(0, 200),
      author: typeof it.item_info?.author_user_info?.user_name === "string" ? it.item_info.author_user_info.user_name : "",
      avatar: null,
      channel: "热门",
      replies: typeof ai.comment_count === "number" ? ai.comment_count : null,
      time: Number.isFinite(ctime) && ctime > 0 ? ctime * (ctime < 1000000000000 ? 1000 : 1) : null,
      url: `https://juejin.cn/post/${id}`,
      excerpt: typeof ai.brief_content === "string" ? ai.brief_content.slice(0, 220) : ""
    };
  }).filter((t) => !!t && !!t.title);
};
var ithomeList = async (proxy) => {
  let data;
  try {
    const r = await timedFetch("https://m.ithome.com/api/news/newslistpageget?TagIds=0&page=1", proxy);
    if (r.status !== 200)
      throw new Error(`IT之家返回了 ${r.status}`);
    data = await r.json();
  } catch (e) {
    if (e instanceof Error && /IT之家返回/.test(e.message))
      throw e;
    throw new Error("IT之家暂时连不上过一会儿再试");
  }
  const items = data.Result;
  if (!Array.isArray(items) || items.length === 0)
    throw new Error("IT之家返回的内容读不懂");
  return items.slice(0, 30).map((it) => {
    const o = it;
    if (typeof o.title !== "string")
      return null;
    const u = typeof o.url === "string" ? o.url : "";
    const t = typeof o.postdate === "string" ? Date.parse(o.postdate) : NaN;
    return {
      community: "ithome",
      id: String(typeof o.newsid === "number" ? o.newsid : o.newsid ?? ""),
      title: o.title.slice(0, 200),
      author: "",
      avatar: null,
      channel: "资讯",
      replies: null,
      time: Number.isNaN(t) ? null : t,
      url: u.startsWith("http") ? u : `https://www.ithome.com${u}`,
      excerpt: typeof o.description === "string" ? o.description.slice(0, 220) : ""
    };
  }).filter((t) => !!t && !!t.title && !!t.url);
};
var infoqList = async (proxy) => {
  const r = await timedFetch("https://www.infoq.cn/", proxy);
  if (r.status !== 200)
    throw new Error(`InfoQ 返回了 ${r.status}`);
  const body = await r.text();
  const re = /<a[^>]*com-article-title[^>]*href="(https:\/\/www\.infoq\.cn\/article\/[^"]+)"[^>]*>[\s\S]*?<span[^>]*>([^<]{5,150})<\/span>/g;
  const out = [];
  const seen = new Set;
  let m;
  while (m = re.exec(body)) {
    const href = m[1];
    if (seen.has(href))
      continue;
    seen.add(href);
    const title = stripTags(m[2] ?? "").slice(0, 200);
    if (!title)
      continue;
    out.push({
      community: "infoq",
      id: String(out.length + 1),
      title,
      author: "",
      avatar: null,
      channel: "推荐",
      replies: null,
      time: null,
      url: href
    });
    if (out.length >= 50)
      break;
  }
  if (out.length === 0)
    throw new Error("InfoQ 返回的内容读不懂");
  return out;
};
var formatHot = (v) => v >= 1e4 ? `${(v / 1e4).toFixed(1)}万` : String(v);
var toutiaoList = async (proxy) => {
  let r;
  try {
    r = await timedFetch("https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc", proxy);
  } catch {
    throw new Error("头条榜单暂时连不上，过几分钟按 R 再试");
  }
  if (r.status !== 200)
    throw new Error(`头条榜单返回了 ${r.status}`);
  let data;
  try {
    data = await r.json();
  } catch {
    throw new Error("头条榜单读不懂");
  }
  const items = data.data;
  if (!Array.isArray(items) || items.length === 0)
    throw new Error("头条榜单读不懂");
  return items.slice(0, 50).map((it, i) => {
    const url = typeof it.Url === "string" && it.Url.startsWith("http") ? it.Url : `https://www.toutiao.com/trending/${typeof it.ClusterIdStr === "string" ? it.ClusterIdStr : ""}/`;
    return {
      community: "toutiao",
      id: String(i + 1),
      title: typeof it.Title === "string" && it.Title ? it.Title.slice(0, 200) : `热榜 ${i + 1}`,
      author: typeof it.HotValue === "number" ? `热度 ${formatHot(it.HotValue)}` : "",
      avatar: null,
      channel: "热榜",
      replies: null,
      time: null,
      url
    };
  });
};
var oscExcerpt = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220);
var oschinaList = async (proxy) => {
  await pace("https://www.oschina.net/news/rss");
  const ctrl = new AbortController;
  let raw;
  try {
    const h = await h1get("https://www.oschina.net/news/rss", ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
    if (h.status !== 200)
      throw new Error(`开源中国返回了 ${h.status}`);
    raw = h.body.toString("utf8");
  } catch (e) {
    if (e instanceof Error && /开源中国返回/.test(e.message))
      throw e;
    throw new Error("开源中国暂时连不上，过几分钟按 R 再试");
  }
  const items = parseRss(raw);
  if (items.length === 0)
    throw new Error("开源中国返回的内容读不懂");
  return items.slice(0, 50).map((item, i) => {
    const link = typeof item.link === "string" ? item.link.replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
    const m = /\/news\/(\d+)/.exec(link);
    return {
      community: "oschina",
      id: m?.[1] ?? String(i + 1),
      title: (item.title ?? "").slice(0, 200),
      author: typeof item.creator === "string" ? item.creator : "",
      avatar: null,
      channel: "资讯",
      replies: null,
      time: millis(typeof item.pubDate === "string" ? item.pubDate : null),
      url: link || "https://www.oschina.net/news",
      excerpt: oscExcerpt(typeof item.description === "string" ? item.description : "")
    };
  }).filter((t) => t.title);
};
var solidotList = async (proxy) => {
  await pace("https://www.solidot.org/index.rss");
  const ctrl = new AbortController;
  let raw;
  try {
    const h = await h1get("https://www.solidot.org/index.rss", ctrl.signal, { timeoutMs: 30000, proxy });
    if (h.status !== 200)
      throw new Error(`Solidot 返回了 ${h.status}`);
    raw = h.body.toString("utf8");
  } catch (e) {
    if (e instanceof Error && /Solidot 返回/.test(e.message))
      throw e;
    throw new Error("Solidot 暂时连不上，过一会儿再试");
  }
  const items = parseRss(raw);
  if (items.length === 0)
    throw new Error("Solidot 返回的内容读不懂");
  return items.slice(0, 30).map((item, i) => {
    const link = (item.link ?? "").trim();
    const m = /[?&]sid=(\d+)/.exec(link);
    return {
      community: "solidot",
      id: m?.[1] ?? String(i + 1),
      title: (item.title ?? "").slice(0, 200),
      author: "",
      avatar: null,
      channel: "资讯",
      replies: null,
      time: millis(typeof item.pubDate === "string" ? item.pubDate : null),
      url: link || "https://www.solidot.org/",
      excerpt: oscExcerpt(typeof item.description === "string" ? item.description : "")
    };
  }).filter((t) => t.title);
};
var chengduList = async (proxy) => {
  await pace("https://www.cdsb.com/");
  const ctrl = new AbortController;
  let raw;
  try {
    const h = await h1get("https://www.cdsb.com/", ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
    if (h.status !== 200)
      throw new Error(`成都新闻返回了 ${h.status}`);
    raw = h.body.toString("utf8");
  } catch (e) {
    if (e instanceof Error && /成都新闻返回/.test(e.message))
      throw e;
    throw new Error("成都新闻暂时连不上，过一会儿点 ↻ 再试");
  }
  const topics = parseCdsbHome(raw);
  if (topics.length === 0)
    throw new Error("成都新闻返回的内容读不懂");
  return topics.slice(0, 30);
};
var BING_LOCAL_QUERIES = [
  { q: "成都双流西航港", area: "西航港" },
  { q: "成都双流", area: "双流" }
];
var shuangliuList = async (proxy) => {
  const batches = [];
  for (const { q, area } of BING_LOCAL_QUERIES) {
    await pace("https://www.bing.com/news/search");
    const ctrl = new AbortController;
    try {
      const h = await h1get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setlang=zh-CN`, ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
      if (h.status !== 200)
        continue;
      const items = parseBingNewsRss(h.body.toString("utf8"), area);
      if (items.length > 0)
        batches.push(items);
    } catch {}
  }
  const merged = mergeBingLocal(batches);
  if (merged.length > 0)
    return merged;
  const e = process.env;
  const direct = !proxy && !e.HTTPS_PROXY && !e.https_proxy && !e.ALL_PROXY && !e.all_proxy && !e.HTTP_PROXY && !e.http_proxy;
  if (direct)
    throw new Error("Bing 直连被挡：面板点⚙填 HTTP 代理（和系统代理一致），保存后点 ↻");
  throw new Error("双流本地新闻暂时连不上，过一会儿点 ↻ 再试");
};
var fetchH1Text = async (url, proxy, timeoutMs = FETCH_TIMEOUT_MS) => {
  await pace(url);
  const ctrl = new AbortController;
  const h = await h1get(url, ctrl.signal, { timeoutMs, proxy });
  if (h.status !== 200)
    throw new Error(`返回了 ${h.status}`);
  return h.body.toString("utf8");
};
var rssTopics = (items, community, channel, sourceName) => {
  const out = [];
  for (const item of items) {
    const link = (item.link ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").trim();
    const title = stripTags(item.title ?? "").slice(0, 200);
    if (!title || !/^https?:\/\//i.test(link))
      continue;
    out.push({
      community,
      id: hashId(link),
      title,
      author: sourceName,
      avatar: null,
      channel,
      replies: null,
      time: millis(typeof item.pubDate === "string" ? item.pubDate : null),
      url: link,
      excerpt: item.description ? stripTags(item.description).slice(0, 300) : null
    });
    if (out.length >= 40)
      break;
  }
  return out;
};
var mergeTopics = (batches, limit = 40) => {
  const seen = new Set;
  const out = [];
  const maxLen = Math.max(0, ...batches.map((b) => b.length));
  for (let i = 0;i < maxLen && out.length < limit; i++) {
    for (const b of batches) {
      const t = b[i];
      if (!t || seen.has(t.id))
        continue;
      seen.add(t.id);
      out.push(t);
      if (out.length >= limit)
        break;
    }
  }
  return out;
};
var combineFeeds = async (feeds, community, channel, proxy) => {
  const batches = [];
  for (const f of feeds) {
    try {
      batches.push(rssTopics(parseRss(await fetchH1Text(f.url, proxy)), community, channel, f.name));
    } catch {}
  }
  const merged = mergeTopics(batches, 40);
  if (merged.length === 0)
    throw new Error("暂时连不上，过一会儿点 ↻ 再试");
  return merged;
};
var newsList = (proxy) => combineFeeds([
  { url: "https://plink.anyfeeder.com/thepaper", name: "澎湃新闻" },
  { url: "https://plink.anyfeeder.com/zaobao/realtime/china", name: "联合早报" }
], "news", "要闻", proxy);
var techList = (proxy) => combineFeeds([
  { url: "https://www.ifanr.com/feed", name: "爱范儿" },
  { url: "https://sspai.com/feed", name: "少数派" }
], "tech", "科技", proxy);
var shoppingList = (proxy) => combineFeeds([
  { url: "https://post.smzdm.com/feed/", name: "什么值得买" }
], "shopping", "购物", proxy);
var finList = async (proxy) => {
  let data;
  try {
    const r = await timedFetch("https://feed.mix.sina.com.cn/api/roll/get?pageid=153&lid=2516&num=20&page=1", proxy);
    if (r.status !== 200)
      throw new Error(`新浪财经返回了 ${r.status}`);
    data = await r.json();
  } catch (e) {
    if (e instanceof Error && /新浪财经返回/.test(e.message))
      throw e;
    throw new Error("新浪财经暂时连不上，过一会儿点 ↻ 再试");
  }
  const rows = data.result?.data;
  if (!Array.isArray(rows) || rows.length === 0)
    throw new Error("新浪财经返回的内容读不懂");
  const out = rows.slice(0, 40).map((o) => {
    if (typeof o.title !== "string" || typeof o.url !== "string" || !/^https?:/i.test(o.url))
      return null;
    const ctime = Number(o.ctime);
    const intro = typeof o.intro === "string" ? o.intro : typeof o.summary === "string" ? o.summary : "";
    return {
      community: "fin",
      id: hashId(o.url),
      title: o.title.slice(0, 200),
      author: typeof o.media_name === "string" && o.media_name ? o.media_name : "新浪财经",
      avatar: null,
      channel: "财经",
      replies: null,
      time: Number.isFinite(ctime) && ctime > 0 ? ctime * 1000 : null,
      url: o.url,
      excerpt: intro ? stripTags(intro).slice(0, 300) : null
    };
  }).filter((t) => !!t);
  if (out.length === 0)
    throw new Error("新浪财经返回的内容读不懂");
  return out;
};
var entList = async (proxy) => {
  let data;
  try {
    const r = await timedFetch("https://movie.douban.com/j/search_subjects?type=movie&tag=" + encodeURIComponent("热门") + "&page_limit=20&page_start=0", proxy);
    if (r.status !== 200)
      throw new Error(`豆瓣电影返回了 ${r.status}`);
    data = await r.json();
  } catch (e) {
    if (e instanceof Error && /豆瓣电影返回/.test(e.message))
      throw e;
    throw new Error("豆瓣电影暂时连不上，过一会儿点 ↻ 再试");
  }
  const items = data.subjects;
  if (!Array.isArray(items) || items.length === 0)
    throw new Error("豆瓣电影返回的内容读不懂");
  return items.slice(0, 40).map((o) => {
    if (typeof o.title !== "string" || typeof o.url !== "string")
      return null;
    const hasRate = typeof o.rate === "string" && !!o.rate;
    return {
      community: "ent",
      id: o.id ? String(o.id) : hashId(o.url),
      title: `${o.title}${hasRate ? `（豆瓣 ${o.rate} 分）` : ""}`.slice(0, 200),
      author: "豆瓣电影",
      avatar: null,
      channel: "娱乐",
      replies: null,
      time: null,
      url: o.url,
      excerpt: hasRate ? `豆瓣评分 ${String(o.rate)}` : null
    };
  }).filter((t) => !!t);
};
var communityList = async (proxy) => {
  let body;
  try {
    const r = await timedFetch("https://bbs.hupu.com/bxj", proxy);
    if (r.status !== 200)
      throw new Error(`虎扑返回了 ${r.status}`);
    body = await r.text();
  } catch (e) {
    if (e instanceof Error && /虎扑返回/.test(e.message))
      throw e;
    throw new Error("虎扑暂时连不上，过一会儿点 ↻ 再试");
  }
  const re = /<a[^>]+href="(\/\d{6,}\.html)"[^>]*>([\s\S]*?)<\/a>/g;
  const out = [];
  const seen = new Set;
  let m;
  while (m = re.exec(body)) {
    const href = m[1];
    const title = stripTags(m[2] ?? "").slice(0, 200);
    if (title.length < 5)
      continue;
    const id = /\d+/.exec(href)?.[0] ?? href;
    if (seen.has(id))
      continue;
    seen.add(id);
    out.push({ community: "community", id, title, author: "虎扑", avatar: null, channel: "社区", replies: null, time: null, url: `https://bbs.hupu.com${href}` });
    if (out.length >= 40)
      break;
  }
  if (out.length === 0)
    throw new Error("虎扑返回的内容读不懂");
  return out;
};
var devList = async (proxy) => {
  let body;
  try {
    const r = await timedFetch("https://github.com/trending?since=daily", proxy);
    if (r.status !== 200)
      throw new Error(`GitHub 返回了 ${r.status}`);
    body = await r.text();
  } catch (e) {
    if (e instanceof Error && /GitHub 返回/.test(e.message))
      throw e;
    throw new Error("GitHub 暂时连不上，过一会儿点 ↻ 再试");
  }
  const blocks = body.match(/<article class="Box-row">[\s\S]*?<\/article>/g) ?? [];
  const out = [];
  for (const b of blocks) {
    const path2 = /<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"/.exec(b)?.[1];
    if (!path2 || !/^\/[^/]+\/[^/]+$/.test(path2))
      continue;
    const desc = stripTags(/<p class="col-9[^"]*"[^>]*>([\s\S]*?)<\/p>/.exec(b)?.[1] ?? "").slice(0, 220);
    out.push({ community: "dev", id: path2, title: path2.slice(1).slice(0, 200), author: "GitHub", avatar: null, channel: "开发", replies: null, time: null, url: `https://github.com${path2}`, excerpt: desc || null });
    if (out.length >= 30)
      break;
  }
  if (out.length === 0)
    throw new Error("GitHub Trending 返回的内容读不懂");
  return out;
};
var weiboList = async (proxy) => {
  let data;
  try {
    data = JSON.parse(await fetchH1Text("https://top.baidu.com/api/board?platform=wise&tab=realtime", proxy));
  } catch (e) {
    if (e instanceof SyntaxError)
      throw new Error("百度热搜返回的内容读不懂");
    throw new Error("百度热搜暂时连不上，过一会儿点 ↻ 再试");
  }
  const words = [];
  const walk = (x) => {
    if (!x || typeof x !== "object")
      return;
    if (Array.isArray(x)) {
      for (const it of x)
        walk(it);
      return;
    }
    const o = x;
    if (typeof o.word === "string" && o.word.trim()) {
      words.push({ word: o.word.trim(), url: typeof o.url === "string" ? o.url : undefined });
    }
    for (const k in o)
      walk(o[k]);
  };
  walk(data);
  if (words.length === 0)
    throw new Error("百度热搜返回的内容读不懂");
  const out = [];
  const seen = new Set;
  for (const w of words) {
    if (seen.has(w.word))
      continue;
    seen.add(w.word);
    out.push({
      community: "weibo",
      id: hashId(w.word),
      title: w.word.slice(0, 200),
      author: "百度热搜",
      avatar: null,
      channel: "热搜",
      replies: null,
      time: null,
      url: w.url || `https://www.baidu.com/s?wd=${encodeURIComponent(w.word)}`
    });
    if (out.length >= 50)
      break;
  }
  return out;
};
var douyinList = async (proxy) => {
  let data;
  try {
    const r = await timedFetch("https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/", proxy);
    if (r.status !== 200)
      throw new Error(`抖音返回了 ${r.status}`);
    data = await r.json();
  } catch (e) {
    if (e instanceof Error && /抖音返回/.test(e.message))
      throw e;
    throw new Error("抖音热榜暂时连不上，过一会儿点 ↻ 再试");
  }
  const list = data.word_list;
  if (!Array.isArray(list) || list.length === 0)
    throw new Error("抖音热榜返回的内容读不懂");
  return list.slice(0, 50).map((o) => {
    if (typeof o.word !== "string" || !o.word.trim())
      return null;
    const word = o.word.trim();
    return {
      community: "douyin",
      id: hashId(word),
      title: word.slice(0, 200),
      author: typeof o.hot_value === "number" ? `热度 ${formatHot(o.hot_value)}` : "",
      avatar: null,
      channel: "热点",
      replies: null,
      time: null,
      url: `https://www.douyin.com/search/${encodeURIComponent(word)}`,
      excerpt: typeof o.sentence === "string" && o.sentence.trim() ? o.sentence.trim().slice(0, 200) : null
    };
  }).filter((t) => !!t);
};
var FEED_COMMUNITIES = new Set(["news", "tech", "fin", "ent", "community", "dev", "shopping", "weibo", "douyin"]);
var hotThread = async (community, id, proxy) => {
  if (!/^\d{1,12}$/.test(id))
    throw new Error("请求的参数不对（id）");
  const topics = (await cachedList(community, "hot", proxy)).topics;
  const t = topics[Number(id) - 1];
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const opening = {
    floor: 0,
    author: "",
    avatar: null,
    html: `<p>榜单只收录标题，<a href="${safeUrl}">在浏览器中查看原文</a></p>`,
    time: null,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var juejinThread = async (id, proxy) => {
  if (!/^\d{1,20}$/.test(id))
    throw new Error("请求的参数不对（id）");
  const topics = (await cachedList("juejin", "hot", proxy)).topics;
  const t = topics.find((x) => x.id === id);
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  let data;
  try {
    data = await h2post("https://api.juejin.cn/content_api/v1/article/detail", { article_id: id, client_type: 2608 }, proxy);
  } catch {
    throw new Error("掘金正文连不上，稍后按 R 重试，或点下方链接去浏览器看");
  }
  const mc = data.data?.article_info?.mark_content;
  const body = typeof mc === "string" && mc.trim() ? `<pre>${escHtml(mc.slice(0, 20000))}</pre><p><a href="${safeUrl}">在浏览器中查看原文</a></p>` : (t.excerpt ? `<p>${escHtml(t.excerpt)}</p>` : "") + `<p><a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  const opening = {
    floor: 0,
    author: t.author,
    avatar: null,
    html: body,
    time: t.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var ithomeThread = async (id, proxy) => {
  const topics = (await cachedList("ithome", "hot", proxy)).topics;
  const t = topics.find((x) => x.id === id);
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const linkCard = `<p><a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  await pace(t.url);
  const ctrl = new AbortController;
  let raw;
  try {
    const h = await h1get(t.url, ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
    if (h.status !== 200)
      throw new Error(`IT之家返回了 ${h.status}`);
    raw = h.body.toString("utf8");
  } catch (e) {
    if (e instanceof Error && /IT之家返回/.test(e.message))
      throw e;
    throw new Error("IT之家正文连不上，稍后点↻重试或去浏览器看");
  }
  const body = raw;
  const anchor = body.indexOf('id="paragraph"');
  if (anchor < 0) {
    const opening2 = {
      floor: 0,
      author: "",
      avatar: null,
      html: (t.excerpt ? `<p>${escHtml(t.excerpt)}</p>` : "") + linkCard,
      time: t.time,
      replyTo: null,
      likes: null,
      byAuthor: true
    };
    return { topic: t, opening: opening2, posts: [], page: 1, more: false };
  }
  const start = Math.max(0, body.lastIndexOf("<div", anchor));
  let k = start, depth = 0;
  while (k < body.length && k >= 0) {
    if (body.startsWith("<div", k)) {
      depth++;
      k = body.indexOf(">", k) + 1;
      if (k === 0)
        break;
    } else if (body.startsWith("</div>", k)) {
      depth--;
      k += 6;
      if (depth === 0)
        break;
    } else
      k++;
  }
  const inner = absLinks(body.slice(start, k), "https://www.ithome.com");
  const opening = {
    floor: 0,
    author: "",
    avatar: null,
    html: `${inner}${linkCard}`,
    time: t.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var escHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
var oschinaThread = async (id, proxy) => {
  const topics = (await cachedList("oschina", "hot", proxy)).topics;
  const t = topics.find((x) => x.id === id) ?? (/^\d{1,12}$/.test(id) ? topics[Number(id) - 1] : undefined);
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const body = t.excerpt ? `<p>${escHtml(t.excerpt)}</p><p><a href="${safeUrl}">在浏览器中查看原文</a></p>` : `<p>榜单只收录标题，<a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  const opening = {
    floor: 0,
    author: t.author,
    avatar: null,
    html: body,
    time: t.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var feedThread = async (community, id, proxy) => {
  const topics = (await cachedList(community, "hot", proxy)).topics;
  const t = topics.find((x) => x.id === id);
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const body = t.excerpt ? `<p>${escHtml(t.excerpt)}</p><p><a href="${safeUrl}">在浏览器中查看原文</a></p>` : `<p><a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  const opening = {
    floor: 0,
    author: t.author,
    avatar: null,
    html: body,
    time: t.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var solidotThread = async (id, proxy) => {
  const topics = (await cachedList("solidot", "hot", proxy)).topics;
  const t = topics.find((x) => x.id === id);
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const sbody = t.excerpt ? `<p>${escHtml(t.excerpt)}</p><p><a href="${safeUrl}">在浏览器中查看原文</a></p>` : `<p><a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  const sopening = {
    floor: 0,
    author: "",
    avatar: null,
    html: sbody,
    time: t.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening: sopening, posts: [], page: 1, more: false };
};
var chengduThread = async (id, proxy) => {
  const topics = (await cachedList("chengdu", "hot", proxy)).topics;
  const t = topics.find((x) => x.id === id);
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const linkCard = `<p><a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  await pace(t.url);
  const ctrl = new AbortController;
  let raw;
  try {
    const h = await h1get(t.url, ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
    if (h.status !== 200)
      throw new Error(`成都新闻返回了 ${h.status}`);
    raw = h.body.toString("utf8");
  } catch (e) {
    if (e instanceof Error && /成都新闻返回/.test(e.message))
      throw e;
    throw new Error("成都新闻正文连不上，稍后点↻重试或去浏览器看");
  }
  const inner = extractCdsbArticle(raw);
  if (!inner) {
    const opening2 = {
      floor: 0,
      author: t.author,
      avatar: null,
      html: linkCard,
      time: t.time,
      replyTo: null,
      likes: null,
      byAuthor: true
    };
    return { topic: t, opening: opening2, posts: [], page: 1, more: false };
  }
  const opening = {
    floor: 0,
    author: t.author,
    avatar: null,
    html: `${absLinks(inner, "https://static.cdsb.com")}${linkCard}`,
    time: t.time,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var infoqThread = async (id, proxy) => {
  if (!/^\d{1,12}$/.test(id))
    throw new Error("请求的参数不对（id）");
  const topics = (await cachedList("infoq", "hot", proxy)).topics;
  const t = topics[Number(id) - 1];
  if (!t)
    throw new Error("帖子不存在");
  const safeUrl = t.url.replace(/&/g, "&amp;");
  const linkCard = `<p><a href="${safeUrl}">在浏览器中查看原文</a></p>`;
  let r;
  try {
    r = await timedFetch(t.url, proxy);
  } catch {
    throw new Error("InfoQ 正文连不上，按 R 重试，或点下方链接去浏览器看");
  }
  if (r.status !== 200)
    throw new Error(`InfoQ 返回了 ${r.status}`);
  const body = await r.text();
  const start = body.indexOf('<div class="ProseMirror">');
  if (start < 0) {
    const opening2 = {
      floor: 0,
      author: "",
      avatar: null,
      html: linkCard,
      time: null,
      replyTo: null,
      likes: null,
      byAuthor: true
    };
    return { topic: t, opening: opening2, posts: [], page: 1, more: false };
  }
  let k = start, depth = 0;
  while (k < body.length) {
    if (body.startsWith("<div", k)) {
      depth++;
      k = body.indexOf(">", k) + 1;
      if (k === 0)
        break;
    } else if (body.startsWith("</div>", k)) {
      depth--;
      k += 6;
      if (depth === 0)
        break;
    } else
      k++;
  }
  const inner = absLinks(body.slice(start, k), "https://www.infoq.cn");
  const opening = {
    floor: 0,
    author: "",
    avatar: null,
    html: `${inner}${linkCard}`,
    time: null,
    replyTo: null,
    likes: null,
    byAuthor: true
  };
  return { topic: t, opening, posts: [], page: 1, more: false };
};
var searchCache = new Map;
var SEARCH_CACHE_TTL_MS = 6 * 3600 * 1000;
var bingSearch = async (q, proxy) => {
  const key = q.slice(0, 120);
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < SEARCH_CACHE_TTL_MS)
    return hit.results;
  await pace("https://www.bing.com/search");
  const ctrl = new AbortController;
  let body;
  try {
    const h = await h1get(`https://www.bing.com/search?q=${encodeURIComponent(q)}&setlang=zh-CN`, ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy });
    if (h.status !== 200)
      throw new Error(`搜索返回了 ${h.status}`);
    body = h.body.toString("utf8");
  } catch (e) {
    if (e instanceof Error && /搜索返回/.test(e.message))
      throw e;
    throw new Error("搜索暂时连不上过一会儿再试");
  }
  const blocks = body.match(/<li class="b_algo"[\s\S]*?<\/li>/g) ?? [];
  const qchars = q.replace(/[^\p{Script=Han}A-Za-z0-9]+/gu, "");
  const grams = new Set;
  for (let i = 0;i + 1 < qchars.length; i++)
    grams.add(qchars.slice(i, i + 2));
  const need = Math.min(2, grams.size);
  const out = [];
  for (const b of blocks) {
    const raw = b.replace(/&amp;/g, "&");
    const href = /<h2><a[^>]+href="([^"]+)"/.exec(raw)?.[1] ?? "";
    let url = "";
    const m = /[?&]u=a1([^&]+)/.exec(href);
    if (m) {
      try {
        const pad = m[1].replace(/-/g, "+").replace(/_/g, "/");
        url = Buffer.from(pad, "base64").toString("utf8");
      } catch {}
    }
    if (!url && /^https?:\/\//.test(href) && !/bing\.com/i.test(href))
      url = href;
    const title = stripTags(/<h2><a[^>]*>([\s\S]*?)<\/a><\/h2>/.exec(raw)?.[1] ?? "").slice(0, 120);
    if (!title)
      continue;
    const site = /<cite>([^<]*)<\/cite>/.exec(raw)?.[1]?.trim() ?? "";
    const snippet = stripTags(/<div class="b_caption">[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/.exec(raw)?.[1] ?? "").slice(0, 200);
    if (need > 0) {
      const hay = title + snippet;
      let hits = 0;
      for (const g of grams)
        if (hay.includes(g))
          hits++;
      if (hits < need)
        continue;
    }
    out.push({ title, snippet, url, site });
    if (out.length >= 8)
      break;
  }
  if (out.length === 0)
    throw new Error("搜索没有返回可用结果");
  searchCache.set(key, { at: Date.now(), results: out });
  return out;
};
var listCache = new Map;
var cachedList = async (community, channel, proxy, force = false) => {
  const key = `${community}/${channel}/${proxy ?? ""}`;
  const hit = listCache.get(key);
  if (!force && hit && Date.now() - hit.at < LIST_CACHE_TTL_MS)
    return { topics: hit.topics, cached: true, at: hit.at };
  try {
    const topics = await fetchList(community, channel, proxy);
    const at = Date.now();
    listCache.set(key, { at, topics });
    return { topics, cached: false, at };
  } catch (e) {
    if (hit && hit.topics.length > 0)
      return { topics: hit.topics, cached: true, at: hit.at };
    throw e;
  }
};
var threadCache = new Map;
var cachedThread = async (key, proxy, force, load) => {
  const k = `${key}/${proxy ?? ""}`;
  const hit = threadCache.get(k);
  if (!force && hit && Date.now() - hit.at < LIST_CACHE_TTL_MS)
    return { thread: hit.thread, cached: true };
  try {
    const thread = await load();
    threadCache.set(k, { at: Date.now(), thread });
    return { thread, cached: false };
  } catch (e) {
    if (hit)
      return { thread: hit.thread, cached: true };
    throw e;
  }
};
var fetchList = async (community, channel, proxy) => {
  if (community === "toutiao")
    return toutiaoList(proxy);
  if (community === "news")
    return newsList(proxy);
  if (community === "tech")
    return techList(proxy);
  if (community === "fin")
    return finList(proxy);
  if (community === "ent")
    return entList(proxy);
  if (community === "community")
    return communityList(proxy);
  if (community === "dev")
    return devList(proxy);
  if (community === "shopping")
    return shoppingList(proxy);
  if (community === "weibo")
    return weiboList(proxy);
  if (community === "douyin")
    return douyinList(proxy);
  if (community === "juejin")
    return juejinList(proxy);
  if (community === "ithome")
    return ithomeList(proxy);
  if (community === "oschina")
    return oschinaList(proxy);
  if (community === "solidot")
    return solidotList(proxy);
  if (community === "infoq")
    return infoqList(proxy);
  if (community === "chengdu")
    return chengduList(proxy);
  if (community === "shuangliu")
    return shuangliuList(proxy);
  if (community === "linuxdo")
    return linuxdoList(channel, proxy);
  if (community === "v2ex")
    return v2exList(channel, proxy);
  throw new Error("bad-community");
};
var proxyOf = (req, url) => {
  const header = req.headers["x-proxy"];
  const q = url.searchParams.get("proxy");
  const v = (Array.isArray(header) ? header[0] : header ?? q)?.trim();
  if (v)
    return v;
  return;
};
var json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};
var readBody = (req) => new Promise((resolve) => {
  let text = "";
  req.on("data", (c) => {
    text += c.toString("utf8");
    if (text.length > BODY_MAX)
      req.destroy();
  });
  req.on("end", () => {
    if (!text)
      return resolve({});
    try {
      resolve(JSON.parse(text));
    } catch {
      resolve(null);
    }
  });
});
var server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${token}`)
    return json(res, 401, { ok: false, error: "unauthorized" });
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname === "/health")
    return json(res, 200, { ok: true });
  if (req.method === "GET" && url.pathname === "/communities")
    return json(res, 200, { ok: true, communities: COMMUNITIES });
  if (req.method === "GET" && url.pathname === "/list") {
    const community = url.searchParams.get("community");
    const channel = url.searchParams.get("channel") ?? "";
    if (!COMMUNITIES.some((c) => c.id === community))
      return json(res, 400, { ok: false, error: "bad-community" });
    const px = proxyOf(req, url) ?? undefined;
    const force = url.searchParams.get("force") === "1";
    cachedList(community, channel, px, force).then(({ topics, cached, at }) => json(res, 200, { ok: true, topics, cached, cachedAt: at }), (e) => json(res, 200, { ok: false, error: netError(e).message }));
    return;
  }
  if (req.method === "GET" && url.pathname === "/thread") {
    const community = url.searchParams.get("community");
    const id = url.searchParams.get("id") ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const px = proxyOf(req, url) ?? undefined;
    const force = url.searchParams.get("force") === "1";
    cachedThread(`${community}:${id}:${page}`, px, force, async () => {
      if (community === "infoq")
        return infoqThread(id, px);
      if (community === "chengdu")
        return chengduThread(id, px);
      if (community === "shuangliu")
        return feedThread(community, id, px);
      if (community === "oschina")
        return oschinaThread(id, px);
      if (community === "solidot")
        return solidotThread(id, px);
      if (community === "juejin")
        return juejinThread(id, px);
      if (community === "ithome")
        return ithomeThread(id, px);
      if (community === "toutiao")
        return hotThread(community, id, px);
      if (FEED_COMMUNITIES.has(community))
        return feedThread(community, id, px);
      return community === "linuxdo" ? linuxdoThread(id, page, px) : v2exThread(id, page, px);
    }).then(({ thread }) => json(res, 200, { ok: true, thread }), (e) => json(res, 200, { ok: false, error: netError(e).message }));
    return;
  }
  if (req.method === "GET" && url.pathname === "/settings/model") {
    Promise.all([readHostSettings(), effectiveSmallModel()]).then(([s, eff]) => json(res, 200, {
      ok: true,
      useDefault: eff.useDefault,
      override: eff.override,
      models: modelCatalog(s),
      mtime: Math.max(mtimeOf(SETTINGS_FILE), mtimeOf(PREFS_FILE))
    }));
    return;
  }
  if (req.method === "POST" && url.pathname === "/settings/model") {
    readBody(req).then(async (body) => {
      const b = body ?? {};
      const useDefault = b.useDefault !== false;
      const providerID = typeof b.providerID === "string" ? b.providerID.trim() : "";
      const modelID = typeof b.modelID === "string" ? b.modelID.trim() : "";
      if (!useDefault && (!providerID || !modelID)) {
        return json(res, 400, { ok: false, error: "bad-model" });
      }
      try {
        const ref = `${providerID}/${modelID}`;
        await writeSmallModel(useDefault, ref);
        const eff = await effectiveSmallModel();
        return json(res, 200, {
          ok: true,
          useDefault: eff.useDefault,
          override: eff.override,
          mtime: Math.max(mtimeOf(SETTINGS_FILE), mtimeOf(PREFS_FILE))
        });
      } catch (e) {
        return json(res, 200, { ok: false, error: e instanceof Error ? e.message : "写入宿主设置失败" });
      }
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/search") {
    const q = url.searchParams.get("q") ?? "";
    if (!q.trim())
      return json(res, 400, { ok: false, error: "bad-query" });
    const px = proxyOf(req, url) ?? undefined;
    bingSearch(q.slice(0, 120), px).then((results) => json(res, 200, { ok: true, results }), (e) => json(res, 200, { ok: false, error: netError(e).message }));
    return;
  }
  if (req.method === "GET" && url.pathname === "/image") {
    const src = url.searchParams.get("url") ?? "";
    let u;
    try {
      u = new URL(src);
    } catch {
      return json(res, 400, { ok: false, error: "bad-url" });
    }
    const allowed = /^(linux\.do|cdn\.ldstatic\.com|.*\.v2ex\.com|v2ex\.com|.*\.infoq\.cn|static001\.geekbang\.org|www\.cdsb\.com|static\.cdsb\.com|images\.cdsb\.com|appstatic\.cdsb\.com)$/.test(u.hostname);
    if (u.protocol !== "https:" || !allowed)
      return json(res, 400, { ok: false, error: "bad-host" });
    (async () => {
      await pace(u.toString());
      const ctrl = new AbortController;
      const px = proxyOf(req, url) ?? undefined;
      try {
        const h = await h2get(u.toString(), ctrl.signal, { timeoutMs: FETCH_TIMEOUT_MS, proxy: px, maxBytes: 4 * 1024 * 1024 });
        const ct = h.headers["content-type"] ?? "image/*";
        if (!ct.startsWith("image/"))
          return json(res, 200, { ok: false, error: "not-image" });
        res.writeHead(200, { "Content-Type": ct, "Cache-Control": "public, max-age=3600" });
        res.end(h.body);
      } catch (e) {
        json(res, 200, { ok: false, error: netError(e).message });
      }
    })();
    return;
  }
  return json(res, 404, { ok: false, error: "not-found" });
});
server.listen(port, "127.0.0.1");
