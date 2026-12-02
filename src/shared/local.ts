// 本地新闻纯解析函数（无副作用，供 service 与单测共用）。
// 成都：红星新闻官网 https://www.cdsb.com/（服务端直出，HTTP/1.1）。
// 双流西航港：Bing News RSS（双 query 合并，HTTP/1.1），只有摘要、无正文。
import type { Topic } from './types.js';
import { parseRss } from './rss.js';

const stripLocal = (s: string): string =>
  s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&lsquo;/g, '‘').replace(/&rsquo;/g, '’')
    .replace(/&hellip;/g, '…').replace(/&mdash;/g, '—').replace(/&rarr;/g, '→')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).trim();

const millisLocal = (v: string | null | undefined): number | null => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};

export const hashId = (s: string): string => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h.toString(36);
};

// “50分钟前 / 3小时前 / 11-30 14:01”（当年，+08:00）→ 时间戳
export const cdsbTime = (s: string, now = Date.now()): number | null => {
  const t = s.trim();
  let m = /(\d+)\s*分钟前/.exec(t);
  if (m) return now - Number(m[1]) * 60000;
  m = /(\d+)\s*小时前/.exec(t);
  if (m) return now - Number(m[1]) * 3600000;
  m = /(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{1,2})/.exec(t);
  if (m) {
    const y = new Date(now).getFullYear();
    const ts = Date.parse(`${y}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}T${m[3]!.padStart(2, '0')}:${m[4]!.padStart(2, '0')}:00+08:00`);
    return Number.isNaN(ts) ? null : ts;
  }
  return millisLocal(t);
};

// 首页 li.news_item → Topic（id 取文章 hash，稳定可复用）
export const parseCdsbHome = (body: string, now = Date.now()): Topic[] => {
  const out: Topic[] = [];
  const re = /<li class="news_item">[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="article_bd">([\s\S]*?)<\/div>[\s\S]*?<span class="soure">([^<]*)<\/span>[\s\S]*?<span class="time">([^<]*)<\/span>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const href = m[1]!.trim();
    const title = stripLocal(m[2] ?? '').slice(0, 200);
    if (!title || !/^https?:\/\//i.test(href)) continue;
    const id = /\/Articles\/\d+\/([0-9a-f]{8,})\.html/i.exec(href)?.[1] ?? hashId(href);
    out.push({
      community: 'chengdu', id, title,
      author: (m[3] ?? '').trim().slice(0, 20) || '红星新闻',
      avatar: null, channel: '成都', replies: null,
      time: cdsbTime(m[4] ?? '', now),
      url: href,
    });
    if (out.length >= 40) break;
  }
  return out;
};

// 文章页 <article class="cd-article_content"> 内文（懒加载图 data-original → src）
export const extractCdsbArticle = (body: string): string | null => {
  const start = body.indexOf('<article class="cd-article_content">');
  if (start < 0) return null;
  const end = body.indexOf('</article>', start);
  if (end < 0) return null;
  let inner = body.slice(start + '<article class="cd-article_content">'.length, end);
  inner = inner.replace(/<img\b([^>]*?)>/gi, (tag) => {
    const orig = /data-original="([^"]+)"/i.exec(tag)?.[1];
    if (!orig) return tag;
    return `<img${tag.slice(4, -1).replace(/\s+src="[^"]*"/i, '').replace(/\s+data-original="[^"]*"/i, '')} src="${orig}">`;
  });
  return inner;
};

// Bing News RSS：<link> 是站内跳转，真实地址在 url= 参数里
export const bingRealUrl = (link: string): string => {
  const m = /[?&]url=([^&]+)/.exec(link);
  if (!m) return link;
  try { return decodeURIComponent(m[1]!); } catch { return m[1]!; }
};

export const parseBingNewsRss = (xml: string, area: string): Topic[] => {
  const sources: string[] = [];
  const srcRe = /<News:Source>([^<]*)<\/News:Source>/gi;
  let sm: RegExpExecArray | null;
  while ((sm = srcRe.exec(xml))) sources.push(sm[1]!.trim());
  const out: Topic[] = [];
  parseRss(xml).forEach((item, i) => {
    const title = (item.title ?? '').trim();
    let url = (item.link ?? '').trim().replace(/&amp;/g, '&');
    if (!title || !url) return;
    url = bingRealUrl(url);
    if (!/^https?:\/\//i.test(url) || /bing\.com/i.test(url)) return;
    const desc = item.description ? stripLocal(item.description).slice(0, 300) : '';
    out.push({
      community: 'shuangliu', id: hashId(url),
      title: title.slice(0, 200),
      author: (sources[i] ?? '').slice(0, 20),
      avatar: null, channel: area, replies: null,
      time: millisLocal(item.pubDate ?? null),
      url,
      excerpt: desc || null,
    });
  });
  return out;
};

// 双 query 合并：去重（同 URL）、标题必须含 双流/西航港（Bing 会掺模糊结果）、按时间倒序
export const mergeBingLocal = (lists: Topic[][]): Topic[] => {
  const seen = new Set<string>();
  const out: Topic[] = [];
  for (const items of lists) {
    for (const t of items) {
      if (seen.has(t.id)) continue;
      if (!/双流|西航港/.test(t.title)) continue;
      seen.add(t.id);
      out.push(t);
    }
  }
  out.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  return out.slice(0, 30);
};
