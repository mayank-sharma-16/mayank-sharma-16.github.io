import module from "node:module"

if (typeof module.registerHooks === "function") {
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "sharp" && context.parentURL?.includes("transformers")) {
        return { url: "virtual:no-sharp", shortCircuit: true }
      }
      return nextResolve(specifier, context)
    },
    load(url, context, nextLoad) {
      if (url === "virtual:no-sharp") {
        return {
          format: "module",
          source: "const noop = () => {}; export default noop;",
          shortCircuit: true,
        }
      }
      return nextLoad(url, context)
    },
  })
}

import { QuartzEmitterPlugin } from "../types"
import { FilePath, FullSlug, joinSegments } from "../../util/path"
import { Element, Root } from "hast"
import { toString } from "hast-util-to-string"
import type {
  FeatureExtractionPipeline,
  Text2TextGenerationPipeline,
  TokenClassificationPipeline,
} from "@huggingface/transformers"
import crypto from "crypto"
import fs from "fs"
import path from "path"

export interface TimelineSource {
  text: string
  sourceSlug: FullSlug
  sourceTitle: string
}

export interface TimelineEvent {
  year: number
  displayDate: string
  descriptions: TimelineSource[]
  embedding: number[]
  synthesizedText: string
  location: string | null
  lat: number | null
  lng: number | null
}

interface TimelineCache {
  embeddings: Record<string, number[]>
  syntheses: Record<string, string>
  locations: Record<string, string | null>
  coordinates: Record<string, { lat: number; lng: number } | null>
}

function parseHistoricalDate(dateStr: string): number {
  const clean = dateStr.trim().toUpperCase()
  const match = clean.match(/^(\d+)\s*(BCE|BC|CE|AD)?$/)
  if (!match) return 0
  const year = parseInt(match[1], 10)
  const era = match[2]
  return era === "BCE" || era === "BC" ? -year : year
}

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i]
    normA += vecA[i] * vecA[i]
    normB += vecB[i] * vecB[i]
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function encodeEmbeddingBase64(vec: number[]): string {
  const int8 = new Int8Array(vec.length)
  for (let i = 0; i < vec.length; i++) {
    int8[i] = Math.max(-127, Math.min(127, Math.round(vec[i] * 127)))
  }
  return Buffer.from(int8.buffer).toString("base64")
}

let transformersPromise: Promise<typeof import("@huggingface/transformers")> | null = null
function loadTransformersNode() {
  if (!transformersPromise) {
    transformersPromise = import("@huggingface/transformers").then((mod) => {
      mod.env.cacheDir = path.resolve(".quartz-cache/hf-models")
      mod.env.allowLocalModels = false
      return mod
    })
  }
  return transformersPromise
}

let embedderPromise: Promise<FeatureExtractionPipeline> | null = null
async function getEmbedder(): Promise<FeatureExtractionPipeline> {
  if (!embedderPromise) {
    const { pipeline } = await loadTransformersNode()
    embedderPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      dtype: "q8",
    }) as Promise<FeatureExtractionPipeline>
  }
  return embedderPromise!
}

let nerPromise: Promise<TokenClassificationPipeline> | null = null
async function getNer(): Promise<TokenClassificationPipeline> {
  if (!nerPromise) {
    const { pipeline } = await loadTransformersNode()
    nerPromise = pipeline("token-classification", "Xenova/bert-base-NER", {
      dtype: "q8",
    }) as Promise<TokenClassificationPipeline>
  }
  return nerPromise!
}

let textGeneratorPromise: Promise<Text2TextGenerationPipeline> | null = null
async function getTextGenerator(): Promise<Text2TextGenerationPipeline> {
  if (!textGeneratorPromise) {
    const { pipeline } = await loadTransformersNode()
    textGeneratorPromise = pipeline("text2text-generation", "Xenova/flan-t5-base", {
      dtype: "q8",
    }) as Promise<Text2TextGenerationPipeline>
  }
  return textGeneratorPromise!
}

async function getEmbedding(text: string, cache: TimelineCache): Promise<number[]> {
  const normalized = text.trim().toLowerCase()
  if (cache.embeddings[normalized]) {
    return cache.embeddings[normalized]
  }
  const embedder = await getEmbedder()
  const output = await embedder(text, { pooling: "mean", normalize: true })
  const vector = Array.from(output.data as Float32Array)
  cache.embeddings[normalized] = vector
  return vector
}

async function synthesizeWithML(
  descriptions: TimelineSource[],
  cache: TimelineCache,
): Promise<string> {
  if (descriptions.length === 1) return descriptions[0].text

  const uniqueTexts = Array.from(
    new Set(descriptions.map((d) => d.text.trim().replace(/\.$/, ""))),
  )
  if (uniqueTexts.length === 1) return uniqueTexts[0] + "."

  const cacheKey = crypto
    .createHash("sha256")
    .update(uniqueTexts.slice().sort().join("||"))
    .digest("hex")

  if (cache.syntheses[cacheKey]) {
    return cache.syntheses[cacheKey]
  }

  const generator = await getTextGenerator()
  const prompt = `Combine these descriptions of the same historical event into one clear, factual sentence:\n- ${uniqueTexts.join("\n- ")}`

  const output = await generator(prompt, {
    max_new_tokens: 96,
    do_sample: false,
  })

  const result = (output[0]?.generated_text ?? uniqueTexts.join("; ")).trim()
  cache.syntheses[cacheKey] = result
  return result
}

async function extractLocationWithML(
  synthesizedText: string,
  sourceTitles: string[],
  cache: TimelineCache,
): Promise<string | null> {
  const uniqueTitles = Array.from(new Set(sourceTitles)).join(", ")
  const cacheKey = crypto
    .createHash("sha256")
    .update(`v2::${uniqueTitles}::${synthesizedText}`)
    .digest("hex")

  if (cacheKey in cache.locations) {
    return cache.locations[cacheKey]
  }

  const ner = await getNer()
  const entities = (await ner(synthesizedText, { ignore_labels: ["O"] })) as {
    entity: string
    word: string
    score: number
  }[]

  const locSpans: string[] = []
  let current = ""
  for (const ent of entities) {
    if (ent.entity.endsWith("LOC") && ent.score > 0.6) {
      if (ent.entity.startsWith("B-")) {
        if (current) locSpans.push(current.trim())
        current = ent.word.replace(/^##/, "")
      } else if (ent.word.startsWith("##")) {
        current += ent.word.slice(2)
      } else {
        current += " " + ent.word
      }
    } else if (current) {
      locSpans.push(current.trim())
      current = ""
    }
  }
  if (current) locSpans.push(current.trim())

  const detectedPlaces = Array.from(new Set(locSpans.filter((s) => s.length > 2)))

  const generator = await getTextGenerator()
  const contextLine =
    detectedPlaces.length > 0
      ? `Mentioned places: ${detectedPlaces.join(", ")}`
      : `Article topic: ${uniqueTitles}`

  const prompt = [
    "Convert the event's geographic location into 'City, State, Country', 'City, Country', or 'Region, Country'. Reply 'Unknown' if no real place applies.",
    "Example: Archaeological evidence from northern Peru indicates humans chewed coca leaves. -> Northern Peru, Peru",
    "Example: Pastoralist communities consolidate between the North Caucasus and the lower Volga River. -> North Caucasus, Russia",
    "Example: Early PIE groups migrate southward toward Anatolia. -> Anatolia, Turkey",
    "Example: Chemists patent naloxone in New York. -> New York, New York, United States",
    `Event: ${synthesizedText}`,
    contextLine,
    "Geographic location:",
  ].join("\n")

  const output = await generator(prompt, {
    max_new_tokens: 24,
    do_sample: false,
  })

  let cleaned = (output[0]?.generated_text ?? "")
    .replace(/^(geographic\s+)?location\s*:+\s*/i, "")
    .replace(/\.$/, "")
    .trim()

  if (
    detectedPlaces.length === 0 &&
    sourceTitles.some((t) => t.trim().toLowerCase() === cleaned.toLowerCase())
  ) {
    cleaned = ""
  }

  const invalid = ["", "unknown", "none", "n/a", "location", "unspecified"]
  const result = invalid.includes(cleaned.toLowerCase()) ? null : cleaned
  cache.locations[cacheKey] = result
  return result
}


async function geocodeLocation(
  location: string | null,
  cache: TimelineCache,
): Promise<{ lat: number; lng: number } | null> {
  if (!location) return null
  const key = location.trim().toLowerCase()
  if (key in cache.coordinates) {
    return cache.coordinates[key]
  }

  await new Promise((r) => setTimeout(r, 1100))

  try {
    const endpoint = ["https://", "nominatim.openstreetmap.org/search?format=json&limit=1&q="].join("")
    const res = await fetch(endpoint + encodeURIComponent(location), {
      headers: { "User-Agent": "QuartzWikiTimelineBuilder/1.0" },
    })
    const data = (await res.json()) as { lat: string; lon: string }[]
    if (Array.isArray(data) && data.length > 0) {
      const coords = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
      cache.coordinates[key] = coords
      return coords
    }
  } catch {
    // Fallback if offline or rate-limited
  }

  cache.coordinates[key] = null
  return null
}

export const TimelineEmitter: QuartzEmitterPlugin = () => {
  return {
    name: "TimelineEmitter",
    async *emit({ argv }, content) {
      const rawEvents: {
        year: number
        displayDate: string
        text: string
        sourceSlug: FullSlug
        sourceTitle: string
      }[] = []

      for (const [tree, file] of content) {
        const slug = file.data.slug!
        if (!slug.startsWith("wiki/") || slug.endsWith("/index")) continue

        const title =
          (file.data.frontmatter?.title as string | undefined) ?? slug.split("/").pop() ?? slug
        const root = tree as Root

        let underTimelineHeading = false
        let timelineHeadingLevel = 0

        for (const node of root.children) {
          if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) {
            const level = parseInt(node.tagName[1], 10)
            const headingText = toString(node).trim().toLowerCase()

            if (headingText === "timeline") {
              underTimelineHeading = true
              timelineHeadingLevel = level
              continue
            } else if (underTimelineHeading && level <= timelineHeadingLevel) {
              underTimelineHeading = false
            }
          }

          if (underTimelineHeading && node.type === "element" && node.tagName === "ul") {
            for (const child of node.children) {
              if (child.type === "element" && child.tagName === "li") {
                const liClone: Element = {
                  ...child,
                  children: child.children.filter(
                    (c) => !(c.type === "element" && (c.tagName === "ul" || c.tagName === "ol")),
                  ),
                }
                const fullText = toString(liClone).trim()
                const colonIdx = fullText.indexOf(":")
                if (colonIdx !== -1) {
                  const displayDate = fullText.slice(0, colonIdx).trim()
                  const text = fullText.slice(colonIdx + 1).trim()
                  const year = parseHistoricalDate(displayDate)
                  rawEvents.push({
                    year,
                    displayDate,
                    text,
                    sourceSlug: slug,
                    sourceTitle: title,
                  })
                }
              }
            }
          }
        }
      }

      const cacheDir = path.resolve(".quartz-cache")
      const cacheFile = path.join(cacheDir, "timeline-ml-cache.json")
      let cache: TimelineCache = {
        embeddings: {},
        syntheses: {},
        locations: {},
        coordinates: {},
      }
      try {
        const parsed = JSON.parse(await fs.promises.readFile(cacheFile, "utf-8"))
        cache = {
          embeddings: parsed.embeddings ?? {},
          syntheses: parsed.syntheses ?? {},
          locations: parsed.locations ?? {},
          coordinates: parsed.coordinates ?? {},
        }
      } catch {
        // Cache does not exist yet
      }

      const groupedTimeline: TimelineEvent[] = []
      const SIMILARITY_THRESHOLD = 0.65

      for (const item of rawEvents) {
        const itemEmbedding = await getEmbedding(item.text, cache)

        const existing = groupedTimeline.find(
          (ev) =>
            ev.year === item.year &&
            cosineSimilarity(ev.embedding, itemEmbedding) >= SIMILARITY_THRESHOLD,
        )

        if (existing) {
          existing.descriptions.push({
            text: item.text,
            sourceSlug: item.sourceSlug,
            sourceTitle: item.sourceTitle,
          })
        } else {
          groupedTimeline.push({
            year: item.year,
            displayDate: item.displayDate,
            descriptions: [
              {
                text: item.text,
                sourceSlug: item.sourceSlug,
                sourceTitle: item.sourceTitle,
              },
            ],
            embedding: itemEmbedding,
            synthesizedText: "",
            location: null,
            lat: null,
            lng: null,
          })
        }
      }

      groupedTimeline.sort((a, b) => a.year - b.year)
      const cleanOutput = []

      for (const ev of groupedTimeline) {
        const synthesizedText = await synthesizeWithML(ev.descriptions, cache)
        const location = await extractLocationWithML(
          synthesizedText,
          ev.descriptions.map((d) => d.sourceTitle),
          cache,
        )
        const coords = await geocodeLocation(location, cache)
        const rawEmb = await getEmbedding(synthesizedText, cache)

        cleanOutput.push({
          year: ev.year,
          displayDate: ev.displayDate,
          location,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          descriptions: ev.descriptions,
          synthesizedText,
          emb: encodeEmbeddingBase64(rawEmb),
        })
      }

      await fs.promises.mkdir(cacheDir, { recursive: true })
      await fs.promises.writeFile(cacheFile, JSON.stringify(cache))

      const staticDir = joinSegments(argv.output, "static")
      const outputPath = joinSegments(staticDir, "timeline.json") as FilePath
      await fs.promises.mkdir(staticDir, { recursive: true })
      await fs.promises.writeFile(outputPath, JSON.stringify(cleanOutput))
      yield outputPath
    },
  }
}
