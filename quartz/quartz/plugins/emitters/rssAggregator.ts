import { QuartzEmitterPlugin } from "../types"
import { FilePath, joinSegments } from "../../util/path"
import { Element, Root } from "hast"
import { visit } from "unist-util-visit"
import fs from "fs"
import path from "path"

interface DiscoveredFeed {
  feedUrl: string
  siteOrigin: string
  siteTitle: string
  discoveredFrom: string[]
  lastChecked: number
}

interface FeedItem {
  title: string
  link: string
  pubDate: string
  timestamp: number
  summary: string
  feedTitle: string
  feedUrl: string
}

interface RssCache {
  checkedOrigins: Record<string, { feedUrl: string | null; checkedAt: number }>
  feeds: Record<string, DiscoveredFeed>
  items: FeedItem[]
}

const ORIGIN_RECHECK_MS = 1000 * 60 * 60 * 24 * 7
const FEED_RECHECK_MS = 1000 * 60 * 60 * 6
const FEED_PATHS = ["/feed", "/rss", "/rss.xml", "/atom.xml"]
const MAX_NEW_ORIGINS_PER_BUILD = 25
const MAX_BUILD_BUDGET_MS = 20_000
const CONCURRENCY = 8
const MAX_TOTAL_ITEMS = 120
const MAX_ITEMS_PER_FEED = 8

function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function getTagContent(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i")
  const match = block.match(re)
  return match ? decodeEntities(match[1]) : ""
}

function getAtomLink(block: string): string {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*>/i)
  if (alt) return alt[1]
  const plain = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i)
  return plain ? plain[1] : ""
}

function looksLikeFeed(xml: string): boolean {
  return /<(rss|feed|rdf:RDF)(\s|>)/i.test(xml.slice(0, 1200))
}

function parseFeedXml(
  xml: string,
  feedUrl: string,
  fallbackTitle: string,
): { title: string; items: FeedItem[] } {
  const channelTitle = getTagContent(xml, "title") || fallbackTitle
  const items: FeedItem[] = []
  const isAtom =
    /<feed(\s|>)/i.test(xml.slice(0, 800)) && !/<rss(\s|>)/i.test(xml.slice(0, 800))

  const blockRegex = isAtom
    ? /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi
    : /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi
  let match: RegExpExecArray | null

  while ((match = blockRegex.exec(xml)) !== null && items.length < MAX_ITEMS_PER_FEED) {
    const block = match[1]
    const title = getTagContent(block, "title") || "Untitled"
    const link = (isAtom ? getAtomLink(block) : getTagContent(block, "link")).trim()
    const rawDate =
      getTagContent(block, "pubDate") ||
      getTagContent(block, "published") ||
      getTagContent(block, "updated") ||
      getTagContent(block, "dc:date")
    const parsedTs = rawDate ? Date.parse(rawDate) : NaN
    const timestamp = Number.isNaN(parsedTs) ? 0 : parsedTs
    const rawSummary =
      getTagContent(block, "description") ||
      getTagContent(block, "summary") ||
      getTagContent(block, "content")

    if (!link.startsWith("http://") && !link.startsWith("https://")) continue

    items.push({
      title,
      link,
      pubDate: timestamp ? new Date(timestamp).toISOString().slice(0, 10) : "",
      timestamp,
      summary: rawSummary.slice(0, 220),
      feedTitle: channelTitle,
      feedUrl,
    })
  }

  return { title: channelTitle, items }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 2500): Promise<{
  contentType: string
  body: string
} | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "QuartzRssAggregator/1.0",
        Connection: "close",
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8",
      },
    })
    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      return null
    }
    const contentType = res.headers.get("content-type") || ""
    const body = (await res.text()).slice(0, 250_000)
    return { contentType, body }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function discoverFeedForOrigin(origin: string): Promise<string | null> {
  const home = await fetchTextWithTimeout(origin, 2500)
  if (!home) return null

  if (home.contentType.includes("xml") || looksLikeFeed(home.body)) {
    return origin
  }

  const linkRegex = /<link\b[^>]*>/gi
  let tagMatch: RegExpExecArray | null
  while ((tagMatch = linkRegex.exec(home.body.slice(0, 40_000))) !== null) {
    const tag = tagMatch[0]
    if (!/rel=["'][^"']*alternate[^"']*["']/i.test(tag)) continue
    if (!/type=["']application\/(rss|atom)\+xml["']/i.test(tag)) continue
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i)
    if (!hrefMatch) continue
    try {
      const candidate = new URL(hrefMatch[1], origin).href
      const feedRes = await fetchTextWithTimeout(candidate, 2000)
      if (feedRes && looksLikeFeed(feedRes.body)) {
        return candidate
      }
    } catch {
      // Ignore malformed link href
    }
  }

  const suffixResults = await Promise.all(
    FEED_PATHS.map(async (suffix) => {
      const candidate = origin + suffix
      const res = await fetchTextWithTimeout(candidate, 1800)
      return res && looksLikeFeed(res.body) ? candidate : null
    }),
  )

  return suffixResults.find((hit): hit is string => hit !== null) ?? null
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  deadline: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let index = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length && Date.now() < deadline) {
      const current = items[index++]
      await worker(current)
    }
  })
  await Promise.all(workers)
}

export const RssAggregatorEmitter: QuartzEmitterPlugin = () => {
  return {
    name: "RssAggregatorEmitter",
    async *emit({ argv }, content) {
      const startedAt = Date.now()
      const deadline = startedAt + MAX_BUILD_BUDGET_MS
      const originSources = new Map<string, Set<string>>()

      for (const [tree, file] of content) {
        const slug = file.data.slug ?? ""
        const root = tree as Root
        visit(root, "element", (node: Element) => {
          if (node.tagName !== "a") return
          const href = typeof node.properties?.href === "string" ? node.properties.href : ""
          if (!href.startsWith("http://") && !href.startsWith("https://")) return
          try {
            const parsed = new URL(href)
            if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return
            const origin = parsed.origin
            if (!originSources.has(origin)) {
              originSources.set(origin, new Set())
            }
            if (slug) originSources.get(origin)!.add(slug)
          } catch {
            // Skip invalid URLs
          }
        })
      }

      const cacheDir = path.resolve(".quartz-cache")
      const cacheFile = path.join(cacheDir, "rss-cache.json")
      let cache: RssCache = { checkedOrigins: {}, feeds: {}, items: [] }
      try {
        const parsed = JSON.parse(await fs.promises.readFile(cacheFile, "utf-8"))
        cache = {
          checkedOrigins: parsed.checkedOrigins ?? {},
          feeds: parsed.feeds ?? {},
          items: parsed.items ?? [],
        }
      } catch {
        // Start with an empty running feed list
      }

      const now = Date.now()
      const originsToProbe: [string, Set<string>][] = []

      for (const entry of originSources.entries()) {
        const [origin, slugs] = entry
        const prev = cache.checkedOrigins[origin]
        if (prev?.feedUrl && cache.feeds[prev.feedUrl]) {
          cache.feeds[prev.feedUrl].discoveredFrom = Array.from(
            new Set([...cache.feeds[prev.feedUrl].discoveredFrom, ...Array.from(slugs)]),
          )
        }
        const stale = !prev || now - prev.checkedAt > ORIGIN_RECHECK_MS
        if (stale && originsToProbe.length < MAX_NEW_ORIGINS_PER_BUILD) {
          originsToProbe.push(entry)
        }
      }

      await runPool(originsToProbe, CONCURRENCY, deadline, async ([origin, slugs]) => {
        const feedUrl = await discoverFeedForOrigin(origin)
        cache.checkedOrigins[origin] = { feedUrl, checkedAt: Date.now() }
        if (feedUrl) {
          const existing = cache.feeds[feedUrl]
          cache.feeds[feedUrl] = {
            feedUrl,
            siteOrigin: origin,
            siteTitle: existing?.siteTitle ?? new URL(origin).hostname,
            discoveredFrom: Array.from(
              new Set([...(existing?.discoveredFrom ?? []), ...Array.from(slugs)]),
            ),
            lastChecked: existing?.lastChecked ?? 0,
          }
        }
      })

      const feedsToScrape = Object.values(cache.feeds).filter(
        (feed) => now - feed.lastChecked > FEED_RECHECK_MS,
      )
      const freshItems: FeedItem[] = []

      await runPool(feedsToScrape, CONCURRENCY, deadline, async (feed) => {
        const res = await fetchTextWithTimeout(feed.feedUrl, 2500)
        if (!res || !looksLikeFeed(res.body)) return
        const parsed = parseFeedXml(res.body, feed.feedUrl, feed.siteTitle)
        feed.siteTitle = parsed.title
        feed.lastChecked = Date.now()
        freshItems.push(...parsed.items)
      })

      const deduped = new Map<string, FeedItem>()
      for (const item of [...freshItems, ...cache.items]) {
        if (!deduped.has(item.link)) {
          deduped.set(item.link, item)
        }
      }

      const sortedItems = Array.from(deduped.values())
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, MAX_TOTAL_ITEMS)

      cache.items = sortedItems

await fs.promises.mkdir(cacheDir, { recursive: true })
await fs.promises.writeFile(cacheFile, JSON.stringify(cache))
const payload = {
feeds: Object.values(cache.feeds).map((f) => ({
title: f.siteTitle,
feedUrl: f.feedUrl,
})),
items: sortedItems,
}
const staticDir = joinSegments(argv.output, "static")
const outputPath = joinSegments(staticDir, "rss-feed.json") as FilePath
await fs.promises.mkdir(staticDir, { recursive: true })
await fs.promises.writeFile(outputPath, JSON.stringify(payload))
yield outputPath
},
}
}