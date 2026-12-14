import fs from "fs"
import path from "path"
import matter from "gray-matter"
import { visit } from "unist-util-visit"
import { QuartzTransformerPlugin } from "../types"
import { FullSlug, slugifyFilePath } from "../../util/path"

interface TermEntry {
  term: string
  slug: FullSlug
}

export interface Options {
  minLength: number
  caseSensitive: boolean
  ignoreFolders: string[]
}

const defaultOptions: Options = {
  minLength: 3, // Avoid linking tiny common words like "AI" or "Go" unless desired
  caseSensitive: false,
  ignoreFolders: ["templates", "tools"],
}

// Helper to build a map of all page titles & aliases before parsing begins
function buildGlossary(contentDir: string, opts: Options): TermEntry[] {
  const entries: TermEntry[] = []

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name)
      const relPath = path.relative(contentDir, fullPath)

      if (entry.isDirectory()) {
        if (!opts.ignoreFolders.includes(entry.name)) walk(fullPath)
        continue
      }

      if (!entry.name.endsWith(".md")) continue

      const raw = fs.readFileSync(fullPath, "utf-8")
      const { data } = matter(raw)
      const slug = slugifyFilePath(relPath as any)

      // Collect page title (frontmatter title or filename)
      const fileName = entry.name.replace(/\.md$/, "")
      const terms = new Set<string>([fileName])
      if (typeof data.title === "string") terms.add(data.title)

      // Collect frontmatter aliases if present
      if (Array.isArray(data.aliases)) {
        data.aliases.forEach((alias) => {
          if (typeof alias === "string") terms.add(alias)
        })
      }

      for (const term of terms) {
        const clean = term.trim()
        if (clean.length >= opts.minLength && fileName.toLowerCase() !== "index") {
          entries.push({ term: clean, slug })
        }
      }
    }
  }

  walk(contentDir)

  // Sort longest terms first so "Cognitive Behavioral Therapy" matches before "Therapy"
  return entries.sort((a, b) => b.term.length - a.term.length)
}

export const AutoLink: QuartzTransformerPlugin<Partial<Options>> = (userOpts) => {
  const opts = { ...defaultOptions, ...userOpts }
  let glossary: TermEntry[] | null = null

  return {
    name: "AutoLink",
    markdownPlugins(ctx) {
      return [
        () => (tree, file) => {
          // Build the glossary once per build
          if (!glossary) {
            glossary = buildGlossary(ctx.argv.directory, opts)
          }

          const currentSlug = file.data.slug
          const linkedSlugs = new Set<string>()

          // Build a combined regex for all terms using word boundaries
          const activeTerms = glossary.filter((g) => g.slug !== currentSlug)
          if (activeTerms.length === 0) return

          const escapedTerms = activeTerms.map((g) =>
            g.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
          )
          const flags = opts.caseSensitive ? "g" : "gi"
          const regex = new RegExp(`\\b(${escapedTerms.join("|")})\\b`, flags)

          // Map lowercase/exact term back to its target slug
          const termToSlug = new Map<string, FullSlug>()
          for (const item of activeTerms) {
            const key = opts.caseSensitive ? item.term : item.term.toLowerCase()
            if (!termToSlug.has(key)) termToSlug.set(key, item.slug)
          }

          // Walk only plain text nodes, skipping headings, links, and code
          visit(tree, "text", (node: any, index, parent: any) => {
            if (!parent || index === undefined) return
            const forbiddenParents = ["link", "linkReference", "heading", "code", "inlineCode"]
            if (forbiddenParents.includes(parent.type)) return

            const text: string = node.value
            let match: RegExpExecArray | null
            let lastIndex = 0
            const newNodes: any[] = []

            regex.lastIndex = 0
            while ((match = regex.exec(text)) !== null) {
              const matchedText = match[0]
              const lookupKey = opts.caseSensitive ? matchedText : matchedText.toLowerCase()
              const targetSlug = termToSlug.get(lookupKey)

              // Skip if target not found or already linked once on this page
              if (!targetSlug || linkedSlugs.has(targetSlug)) continue

              linkedSlugs.add(targetSlug)

              // Push text preceding the match
              if (match.index > lastIndex) {
                newNodes.push({
                  type: "text",
                  value: text.slice(lastIndex, match.index),
                })
              }

              // Push the new Markdown link node
              newNodes.push({
                type: "link",
                url: `/${targetSlug}`,
                children: [{ type: "text", value: matchedText }],
              })

              lastIndex = match.index + matchedText.length
            }

            if (newNodes.length > 0) {
              if (lastIndex < text.length) {
                newNodes.push({ type: "text", value: text.slice(lastIndex) })
              }
              parent.children.splice(index, 1, ...newNodes)
              return index + newNodes.length
            }
          })
        },
      ]
    },
  }
}
