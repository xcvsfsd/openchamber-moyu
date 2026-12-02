// 本地新闻解析单测：内联 fixture，不发任何网络请求。
import { describe, expect, test } from 'bun:test';
import { bingRealUrl, cdsbTime, extractCdsbArticle, hashId, mergeBingLocal, parseBingNewsRss, parseCdsbHome } from './local.js';

const CDSB_HOME = `
<ul class="clear" id="js_newslist">
<li class="news_item">
<a href="https://static.cdsb.com/micropub/Articles/202611/2315b08a86fb3b4b94dcb39ea89d72ec.html?from=official" target="_blank">
<div class="article_hd"><img class="lazy" alt="水利部：河湖长制正式写入水法"></div>
<div class="article_bd">水利部：河湖长制正式写入水法，水库纳入条文</div>
<div class="article_ft"><span class="soure">红星新闻</span><span class="time">50分钟前</span></div>
</a></li>
<li class="news_item">
<a href="https://static.cdsb.com/micropub/Articles/202611/b8ee3528e855618f707f4d9349365353.html?from=official" target="_blank">
<div class="article_bd">&ldquo;生死簿&rdquo;老茶馆追踪</div>
<div class="article_ft"><span class="soure">红星新闻</span><span class="time">11-30 14:01</span></div>
</a></li>
</ul>`;

const CDSB_ARTICLE = `
<body><div class="wrapper"><section class="cd-article">
<h1 class="title">标题</h1>
<article class="cd-article_content">
<p>第一段正文。</p><p><img class="lazy" src="www/images/placeholder.jpg" data-original="https://images.cdsb.com/x.jpg"/></p><p>第二段。</p>
</article></section></div></body>`;

const BING_RSS = `<?xml version="1.0" encoding="utf-8" ?>
<rss version="2.0"><channel><title>西航港 - BingNews</title>
<item><title>西航港这些道路准备实施改造</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=abc&amp;url=https%3a%2f%2fnews.qq.com%2frain%2fa%2f20211125A0928I00&amp;c=1&amp;mkt=en-us</link><description>每天驾车出小区时心情降至冰点。</description><pubDate>Thu, 25 Nov 2021 09:42:00 GMT</pubDate><News:Source>腾讯网</News:Source></item>
<item><title>西航港街道开展应急演练</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=def&amp;url=https%3a%2f%2fwww.sohu.com%2fa%2f1107669971_387251&amp;c=2&amp;mkt=en-us</link><description>50人共同参与的复合场景演练。</description><pubDate>Sat, 28 Nov 2026 08:48:00 GMT</pubDate><News:Source>搜狐</News:Source></item>
</channel></rss>`;

describe('parseCdsbHome', () => {
  test('解析标题/链接/来源/时间', () => {
    const now = Date.parse('2026-11-30T15:00:00+08:00');
    const topics = parseCdsbHome(CDSB_HOME, now);
    expect(topics.length).toBe(2);
    expect(topics[0]!.community).toBe('chengdu');
    expect(topics[0]!.title).toContain('河湖长制');
    expect(topics[0]!.id).toBe('2315b08a86fb3b4b94dcb39ea89d72ec');
    expect(topics[0]!.author).toBe('红星新闻');
    expect(topics[0]!.time).toBe(now - 50 * 60000);
    expect(topics[1]!.title).toBe('“生死簿”老茶馆追踪');
    expect(topics[1]!.time).toBe(Date.parse('2026-11-30T14:01:00+08:00'));
  });
});

describe('cdsbTime', () => {
  test('小时前', () => {
    const now = Date.now();
    expect(cdsbTime('3小时前', now)).toBe(now - 3 * 3600000);
  });
  test('读不懂返回 null', () => {
    expect(cdsbTime('刚刚', Date.now())).toBeNull();
  });
});

describe('extractCdsbArticle', () => {
  test('抽正文并修复懒加载图', () => {
    const inner = extractCdsbArticle(CDSB_ARTICLE);
    expect(inner).not.toBeNull();
    expect(inner!).toContain('第一段正文');
    expect(inner!).toContain('src="https://images.cdsb.com/x.jpg"');
    expect(inner!).not.toContain('data-original');
    expect(inner!).not.toContain('placeholder');
  });
  test('无正文返回 null', () => {
    expect(extractCdsbArticle('<html><body>空</body></html>')).toBeNull();
  });
});

describe('parseBingNewsRss', () => {
  test('解出真实链接/出处/摘要/时间', () => {
    const topics = parseBingNewsRss(BING_RSS, '西航港');
    expect(topics.length).toBe(2);
    expect(topics[0]!.url).toBe('https://news.qq.com/rain/a/20211125A0928I00');
    expect(topics[0]!.author).toBe('腾讯网');
    expect(topics[0]!.channel).toBe('西航港');
    expect(topics[0]!.excerpt).toContain('降至冰点');
    expect(topics[0]!.community).toBe('shuangliu');
    expect(topics[1]!.id).toBe(hashId('https://www.sohu.com/a/1107669971_387251'));
  });
  test('bing 跳转解不开的丢掉', () => {
    expect(bingRealUrl('http://www.bing.com/news/apiclick.aspx?ref=x')).toContain('bing.com');
  });
});

describe('mergeBingLocal', () => {
  const mk = (title: string, url: string, time: number | null) => ({
    community: 'shuangliu' as const, id: hashId(url), title, author: '搜狐',
    avatar: null, channel: '双流', replies: null, time, url, excerpt: '摘要',
  });
  test('过滤模糊结果、去重、按时间倒序', () => {
    const merged = mergeBingLocal([
      [mk('双流新盘首开', 'https://a.example/1', 100), mk('国乒奔赴成都冲冠', 'https://a.example/2', 300)],
      [mk('西航港街道演练', 'https://a.example/3', 200), mk('双流新盘首开', 'https://a.example/1', 100)],
    ]);
    expect(merged.map((t) => t.title)).toEqual(['西航港街道演练', '双流新盘首开']);
  });
});
