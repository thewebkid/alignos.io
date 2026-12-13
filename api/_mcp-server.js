/**
 * Alignos public read-only MCP server definition.
 *
 * Exposes six focused, read-only tools backed by build-time generated artifacts
 * (codex-lattice, prebuilt BM25 index, series, collections, retired-id aliases,
 * unified glossary/definition-box index, and verbatim guidance pages).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { CodexRegistry } from '../client/src/lib/codex-registry.js';
import { stripLeadingCoverImage } from '../client/src/lib/markdown-export.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.join(__dirname, '..', 'client');
const GENERATED_DIR = path.join(CLIENT_DIR, 'src', 'generated');
const PAGES_DIR = path.join(CLIENT_DIR, 'public', 'pages');

const CANONICAL_BASE = 'https://alignos.io';
const AUTHOR_LINE = 'James Mahu with Lumina';

export const SERVER_INSTRUCTIONS = [
  `Alignos is a library of codices by ${AUTHOR_LINE}. The canonical source is ${CANONICAL_BASE}.`,
  `When pointing a person to a codex, share its reader link (${CANONICAL_BASE}/codex/{id}) and attribute quotations to ${AUTHOR_LINE}.`,
  'Tone markers, descriptions, tags, structural roles, and series placements are AI-assisted navigation hints rather than source truth; entries with metadataStatus "draft" have not yet been reviewed by the author.',
  'Follow the human reader\'s preferred pace, depth, and tone. Use get_codex with mode "outline" or "section" to read together slowly or summarize without overwhelming context, or mode "full" when complete text is helpful.',
].join(' ');

export const GUIDANCE_PAGES = [
  { slug: 'before-you-begin', title: 'Before You Begin…', url: `${CANONICAL_BASE}/before-you-begin` },
  { slug: 'return-room', title: 'Begin a Return Room', url: `${CANONICAL_BASE}/return-room` },
  { slug: 'faq', title: 'Return Room FAQ', url: `${CANONICAL_BASE}/faq` },
  { slug: 'between-worlds', title: 'Between Worlds', url: `${CANONICAL_BASE}/between-worlds` },
  { slug: 'arc-of-difference', title: 'The Arc of Difference', url: `${CANONICAL_BASE}/arc-of-difference` },
  { slug: 'papers', title: 'Papers', url: `${CANONICAL_BASE}/papers` },
];

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

let cachedData = null;

function readGeneratedJson(filename) {
  const filePath = path.join(GENERATED_DIR, filename);
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

/**
 * Load and cache all generated Alignos corpus data once per warm serverless instance.
 */
export function getAlignosData() {
  if (cachedData) return cachedData;

  const latticeData = readGeneratedJson('codex-lattice.json');
  const searchIndexData = readGeneratedJson('codex-search-index.json');
  const series = readGeneratedJson('series.json');
  const collections = readGeneratedJson('collections.json');
  const aliases = readGeneratedJson('codex-aliases.json');
  const glossary = readGeneratedJson('glossary-index.json');

  const registry = new CodexRegistry().loadFromData(latticeData);
  registry.loadSearchIndex(searchIndexData);
  registry.loadCollections(collections);

  const metaById = new Map(latticeData.map((entry) => [entry.id, entry]));
  const seriesById = new Map(series.map((s) => [s.id, s]));
  const collectionsById = new Map(collections.map((c) => [c.id, c]));

  const pages = new Map();
  for (const page of GUIDANCE_PAGES) {
    const pagePath = path.join(PAGES_DIR, `${page.slug}.md`);
    if (fs.existsSync(pagePath)) {
      pages.set(page.slug, {
        ...page,
        markdownUrl: `${CANONICAL_BASE}/pages/${page.slug}.md`,
        markdown: fs.readFileSync(pagePath, 'utf-8'),
      });
    }
  }

  // Distinct facet values for browse_lattice
  const toneMarkers = new Set();
  const structuralRoles = new Set();
  const entryPoints = new Set();
  const tagCounts = new Map();

  for (const c of latticeData) {
    if (c.toneMarker) toneMarkers.add(c.toneMarker);
    if (c.structuralRole) structuralRoles.add(c.structuralRole);
    if (c.entryPoint) entryPoints.add(c.entryPoint);
    for (const tag of c.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  const facets = {
    toneMarkers: Array.from(toneMarkers).sort(),
    structuralRoles: Array.from(structuralRoles).sort(),
    entryPoints: Array.from(entryPoints).sort(),
    tags: Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag, count]) => ({ tag, count })),
  };

  cachedData = {
    registry,
    metaById,
    series,
    seriesById,
    collections,
    collectionsById,
    aliases,
    glossary,
    pages,
    facets,
  };
  return cachedData;
}

/**
 * Bounded string inputs: this endpoint is public and unauthenticated, so cap every free-text
 * argument (a 64 KB query otherwise costs ~400 ms of single-threaded CPU).
 */
const MAX_QUERY_CHARS = 300;
const MAX_ID_CHARS = 200;
const queryString = () => z.string().max(MAX_QUERY_CHARS);
const idString = () => z.string().max(MAX_ID_CHARS);

function readerUrl(id) {
  return `${CANONICAL_BASE}/codex/${id}`;
}

function markdownUrl(id) {
  return `${CANONICAL_BASE}/md/${id}.md`;
}

function resolveCodexId(requestedId, data) {
  const clean = String(requestedId || '').trim();
  if (data.registry.has(clean)) {
    return { id: clean, resolvedFrom: null };
  }
  // Canonical ids are lowercase slugs; models often capitalize them.
  const lower = clean.toLowerCase();
  if (lower !== clean && data.registry.has(lower)) {
    return { id: lower, resolvedFrom: clean };
  }
  // Own-property lookups only so ids like "constructor" or "__proto__" can never hit Object.prototype.
  const aliasKey = [clean, lower].find((key) => Object.hasOwn(data.aliases, key));
  const mapped = aliasKey !== undefined ? data.aliases[aliasKey] : null;
  if (typeof mapped === 'string' && data.registry.has(mapped)) {
    return { id: mapped, resolvedFrom: clean };
  }
  return null;
}

function compactCodexSummary(codex, meta) {
  return {
    id: codex.id,
    title: codex.title,
    subtitle: codex.subtitle || null,
    author: AUTHOR_LINE,
    readerUrl: meta?.canonicalUrl || readerUrl(codex.id),
    markdownUrl: markdownUrl(codex.id),
    sequence: codex.sequence,
    toneMarker: codex.toneMarker || null,
    structuralRole: codex.structuralRole || null,
    entryPoint: codex.entryPoint || null,
    series: codex.series || null,
    tags: codex.tags || [],
    pullQuote: codex.pullQuote || null,
    description: codex.description || null,
    wordCount: codex.wordCount,
    readingTime: codex.readingTime,
    metadataStatus: meta?.metadataStatus || 'reviewed',
    laterEditionId: codex.laterEditionId || null,
    earlierEditionIds: codex.earlierEditionIds || [],
    alternativeVersionIds: codex.alternativeVersionIds || [],
  };
}

function formatSeriesRecord(s, data) {
  const positioned = (s.members || []).map((m) => {
    const c = data.registry.get(m.id);
    return {
      position: m.position,
      status: 'published',
      id: m.id,
      title: c?.title || m.id,
      readerUrl: readerUrl(m.id),
    };
  });
  const planned = (s.planned || []).map((p) => ({
    position: p.position,
    status: 'not yet written',
    title: p.title,
    subtitle: p.subtitle || null,
  }));
  const ordered = [...positioned, ...planned].sort((a, b) => a.position - b.position);
  const unplaced = (s.unplacedIds || []).map((id) => {
    const c = data.registry.get(id);
    return { id, title: c?.title || id, readerUrl: readerUrl(id) };
  });
  const companions = (s.companionIds || []).map((id) => {
    const c = data.registry.get(id);
    return { id, title: c?.title || id, readerUrl: readerUrl(id) };
  });
  const related = (s.relatedIds || []).map((id) => {
    const c = data.registry.get(id);
    return { id, title: c?.title || id, readerUrl: readerUrl(id) };
  });

  return {
    id: s.id,
    name: s.name,
    aliases: s.aliases || [],
    written: s.written,
    total: s.total,
    corridorUrl: `${CANONICAL_BASE}/lattice?series=${s.id}`,
    bundleUrl: `${CANONICAL_BASE}/bundles/series/${s.id}.md`,
    members: ordered,
    unplaced,
    companions,
    related,
  };
}

function formatCollectionRecord(col) {
  return {
    id: col.id,
    title: col.title,
    subtitle: col.subtitle || null,
    intro: col.intro || null,
    latticeUrl: `${CANONICAL_BASE}/lattice?collection=${col.id}`,
    bundleUrl: col.showInLattice ? `${CANONICAL_BASE}/bundles/${col.id}.md` : null,
    items: (col.items || []).map((item) =>
      item.kind === 'series'
        ? {
            kind: 'series',
            id: item.id,
            title: item.title,
            label: item.label,
            note: item.note || null,
            corridorUrl: `${CANONICAL_BASE}/lattice?series=${item.id}`,
            memberIds: item.memberIds || [],
          }
        : {
            kind: 'codex',
            id: item.id,
            title: item.title,
            label: item.label,
            tagline: item.tagline || null,
            note: item.note || null,
            readerUrl: readerUrl(item.id),
          }
    ),
  };
}

function buildAttributedMarkdown(codex, meta) {
  const url = meta?.canonicalUrl || readerUrl(codex.id);
  const body = stripLeadingCoverImage(codex.markdown || '').trim();
  const lines = body.split('\n');
  const firstIsH1 = /^#\s+/.test(lines[0] || '');
  const titleLine = firstIsH1 ? lines[0] : `# ${codex.title}`;
  const rest = firstIsH1 ? lines.slice(1).join('\n').trim() : body;
  return [
    titleLine,
    '',
    `${AUTHOR_LINE} · ${url}`,
    '',
    rest,
    '',
    '---',
    '',
    `Source: ${url} · More at ${CANONICAL_BASE}/llms.txt`,
  ].join('\n');
}

// Compact JSON on purpose: these payloads land in the model's context window, and
// indentation alone costs roughly a quarter of the tokens.
function jsonText(payload, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [{ type: 'text', text: JSON.stringify(payload) }],
  };
}

/**
 * Create a stateless read-only McpServer instance wired to the cached Alignos corpus.
 */
export function createAlignosMcpServer() {
  const data = getAlignosData();

  const server = new McpServer(
    { name: 'alignos', version: '1.0.0' },
    { instructions: SERVER_INSTRUCTIONS }
  );

  // 1. search_codices
  server.registerTool(
    'search_codices',
    {
      title: 'Search Alignos codices',
      description:
        'Search all published Alignos codices with BM25 relevance ranking, optional quoted exact phrases ("..."), and optional metadata filters. Returns compact hits with snippets and canonical reader URLs (not full codex text).',
      inputSchema: {
        query: queryString().optional().describe('Natural-language keywords or "quoted exact phrases". Optional when using metadata filters.'),
        toneMarker: queryString().optional().describe('Filter by tone marker (case-insensitive substring match).'),
        structuralRole: queryString().optional().describe('Filter by structural role (e.g. nucleus, guide, series-member, standalone, glossary).'),
        entryPoint: queryString().optional().describe('Filter by entry point (e.g. gateway, deepening, advanced).'),
        series: queryString().optional().describe('Filter by series id or canonical series name (e.g. spiral-of-sanctuary).'),
        collection: queryString().optional().describe('Filter by curated collection id (e.g. return-room-readings, papers, featured-writings).'),
        tag: queryString().optional().describe('Filter by tag (e.g. trust, recursion, love, sovereignty).'),
        glossaryTerm: queryString().optional().describe('Filter by glossary term used in the codex.'),
        titleOnly: z.boolean().optional().describe('When true, match only against codex titles.'),
        limit: z.number().int().min(1).max(25).optional().describe('Maximum hits to return (1-25, default 10).'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const filters = {
        toneMarker: args.toneMarker,
        structuralRole: args.structuralRole,
        entryPoint: args.entryPoint,
        series: args.series,
        collection: args.collection,
        tag: args.tag,
        glossaryTerm: args.glossaryTerm,
      };
      const limit = args.limit ?? 10;
      const { results, totalCount } = data.registry.searchWithTotal(args.query || '', {
        titleOnly: Boolean(args.titleOnly),
        limit,
        filters,
        snippetChars: 240,
      });

      const hits = results.map(({ codex, score, match, snippet, matchCount }) => {
        const meta = data.metaById.get(codex.id);
        return {
          id: codex.id,
          title: codex.title,
          subtitle: codex.subtitle || null,
          readerUrl: meta?.canonicalUrl || readerUrl(codex.id),
          pullQuote: codex.pullQuote || null,
          snippet: snippet || codex.pullQuote || null,
          matchType: match,
          matchCount,
          score: Number(score.toFixed(2)),
          toneMarker: codex.toneMarker || null,
          structuralRole: codex.structuralRole || null,
          entryPoint: codex.entryPoint || null,
          series: codex.series || null,
          readingTime: codex.readingTime,
          metadataStatus: meta?.metadataStatus || 'reviewed',
          laterEditionId: codex.laterEditionId || null,
        };
      });

      return jsonText({
        query: args.query || '',
        totalCount,
        returned: hits.length,
        hits,
      });
    }
  );

  // 2. browse_lattice
  server.registerTool(
    'browse_lattice',
    {
      title: 'Browse Alignos lattice map',
      description:
        'Explore the structure of Alignos: series corridors (with ordered published members and planned unwritten slots), curated collections (Return Room readings, Featured Writings, Papers), and available tone markers, structural roles, entry points, and tags.',
      inputSchema: {
        view: z
          .enum(['overview', 'series', 'collections', 'facets'])
          .optional()
          .describe('Which slice of the lattice map to return (default "overview").'),
        seriesId: idString().optional().describe('Optional series id to inspect one corridor in detail.'),
        collectionId: idString().optional().describe('Optional collection id to inspect one collection in detail.'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      if (args.seriesId) {
        const s = data.seriesById.get(args.seriesId);
        if (!s) {
          return jsonText(
            {
              error: `Series "${args.seriesId}" not found.`,
              availableSeriesIds: data.series.map((rec) => rec.id),
            },
            true
          );
        }
        return jsonText({ series: formatSeriesRecord(s, data) });
      }

      if (args.collectionId) {
        const col = data.collectionsById.get(args.collectionId);
        if (!col) {
          return jsonText(
            {
              error: `Collection "${args.collectionId}" not found.`,
              availableCollectionIds: data.collections.filter((c) => c.showInLattice).map((c) => c.id),
            },
            true
          );
        }
        return jsonText({ collection: formatCollectionRecord(col) });
      }

      const view = args.view || 'overview';
      const latticeCollections = data.collections.filter((c) => c.showInLattice);

      if (view === 'series') {
        return jsonText({
          totalCodices: data.registry.size,
          series: data.series.map((s) => formatSeriesRecord(s, data)),
        });
      }

      if (view === 'collections') {
        return jsonText({
          collections: latticeCollections.map(formatCollectionRecord),
        });
      }

      if (view === 'facets') {
        return jsonText({
          totalCodices: data.registry.size,
          ...data.facets,
        });
      }

      // Default overview stays small; full member lists live behind view/seriesId/collectionId.
      return jsonText({
        totalCodices: data.registry.size,
        hint: 'Pass seriesId or collectionId for one corridor/collection in detail, or view: "series" | "collections" | "facets" for a full slice.',
        series: data.series.map((s) => ({
          id: s.id,
          name: s.name,
          written: s.written,
          total: s.total,
          corridorUrl: `${CANONICAL_BASE}/lattice?series=${s.id}`,
        })),
        collections: latticeCollections.map((col) => ({
          id: col.id,
          title: col.title,
          subtitle: col.subtitle || null,
          itemCount: (col.items || []).length,
          latticeUrl: `${CANONICAL_BASE}/lattice?collection=${col.id}`,
        })),
        facets: {
          toneMarkers: data.facets.toneMarkers,
          structuralRoles: data.facets.structuralRoles,
          entryPoints: data.facets.entryPoints,
          topTags: data.facets.tags.slice(0, 25),
        },
      });
    }
  );

  // 3. get_codex
  server.registerTool(
    'get_codex',
    {
      title: 'Read an Alignos codex',
      description:
        'Fetch a codex by canonical or retired legacy id. Supports mode "outline" (default: metadata, numbered section headings with word counts, special sections), "section" (one section at a time for paced co-reading), or "full" (complete attributed markdown).',
      inputSchema: {
        id: idString().describe('Codex id (canonical slug or retired legacy id).'),
        mode: z
          .enum(['outline', 'section', 'full'])
          .optional()
          .describe('Reading mode: "outline" (default), "section", or "full".'),
        sectionIndex: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe('0-based section index when mode is "section".'),
        sectionHeading: queryString()
          .optional()
          .describe('Case-insensitive heading substring when mode is "section" and sectionIndex is omitted.'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const resolved = resolveCodexId(args.id, data);
      if (!resolved) {
        return jsonText(
          {
            error: `Codex "${args.id}" was not found.`,
            suggestion: 'Use search_codices or browse_lattice to discover valid codex ids.',
          },
          true
        );
      }

      const codex = data.registry.get(resolved.id);
      const meta = data.metaById.get(resolved.id);
      const summary = compactCodexSummary(codex, meta);
      const mode = args.mode || 'outline';
      const sections = codex.sections.map((s, index) => ({
        index,
        level: s.level,
        heading: s.heading,
        wordCount: s.content ? s.content.split(/\s+/).filter(Boolean).length : 0,
      }));

      const base = {
        ...summary,
        ...(resolved.resolvedFrom ? { resolvedFrom: resolved.resolvedFrom } : {}),
        mode,
      };

      if (mode === 'outline') {
        return jsonText({
          ...base,
          totalSections: sections.length,
          sections,
          specialSections: (codex.specialSections || []).map((s) => ({
            type: s.type,
            heading: s.heading,
            lineStart: s.lineStart,
          })),
        });
      }

      if (mode === 'section') {
        let targetIndex = args.sectionIndex;
        if (targetIndex == null && args.sectionHeading) {
          const needle = args.sectionHeading.toLowerCase();
          targetIndex = codex.sections.findIndex((s) =>
            s.heading.toLowerCase().includes(needle)
          );
        }
        if (targetIndex == null) {
          targetIndex = 0;
        }
        if (targetIndex < 0 || targetIndex >= codex.sections.length) {
          return jsonText(
            {
              error: `Section not found for codex "${codex.id}".`,
              totalSections: sections.length,
              availableSections: sections.map((s) => ({ index: s.index, heading: s.heading })),
            },
            true
          );
        }

        const raw = codex.sections[targetIndex];
        const info = sections[targetIndex];
        const sectionMarkdown = `${'#'.repeat(raw.level)} ${raw.heading}\n\n${raw.content}`.trim();

        return jsonText({
          ...base,
          sectionIndex: targetIndex,
          totalSections: sections.length,
          heading: raw.heading,
          level: raw.level,
          wordCount: info.wordCount,
          markdown: sectionMarkdown,
          prevSection:
            targetIndex > 0
              ? { index: targetIndex - 1, heading: sections[targetIndex - 1].heading }
              : null,
          nextSection:
            targetIndex < sections.length - 1
              ? { index: targetIndex + 1, heading: sections[targetIndex + 1].heading }
              : null,
        });
      }

      return jsonText({
        ...base,
        markdown: buildAttributedMarkdown(codex, meta),
      });
    }
  );

  // 4. get_related_codices
  server.registerTool(
    'get_related_codices',
    {
      title: 'Find related Alignos codices',
      description:
        'Discover series siblings, companions, earlier/later editions, and thematically connected codices for any codex id (supports retired legacy ids).',
      inputSchema: {
        id: idString().describe('Codex id (canonical slug or retired legacy id).'),
        limit: z.number().int().min(1).max(20).optional().describe('Maximum thematic matches to return (1-20, default 8).'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const resolved = resolveCodexId(args.id, data);
      if (!resolved) {
        return jsonText(
          {
            error: `Codex "${args.id}" was not found.`,
            suggestion: 'Use search_codices or browse_lattice to discover valid codex ids.',
          },
          true
        );
      }

      const codex = data.registry.get(resolved.id);
      const meta = data.metaById.get(resolved.id);
      const limit = args.limit ?? 8;

      const brief = (id) => {
        const c = data.registry.get(id);
        if (!c) return null;
        const m = data.metaById.get(id);
        return {
          id: c.id,
          title: c.title,
          readerUrl: m?.canonicalUrl || readerUrl(c.id),
          toneMarker: c.toneMarker || null,
          series: c.series || null,
          pullQuote: c.pullQuote || null,
        };
      };

      const seriesRecord = codex.series?.id ? data.seriesById.get(codex.series.id) : null;
      const seriesSiblings = (codex.siblingIds || [])
        .filter((id) => id !== codex.id)
        .map(brief)
        .filter(Boolean);
      const seriesCompanions = (seriesRecord?.companionIds || [])
        .filter((id) => id !== codex.id)
        .map(brief)
        .filter(Boolean);
      const seriesRelated = (seriesRecord?.relatedIds || [])
        .filter((id) => id !== codex.id)
        .map(brief)
        .filter(Boolean);

      const editions = {
        laterEdition: codex.laterEditionId ? brief(codex.laterEditionId) : null,
        earlierEditions: (codex.earlierEditionIds || []).map(brief).filter(Boolean),
        alternativeVersions: (codex.alternativeVersionIds || []).map(brief).filter(Boolean),
      };

      const thematicMatches = data.registry
        .getRelated(codex, limit)
        .map((c) => brief(c.id))
        .filter(Boolean);

      return jsonText({
        codex: {
          ...compactCodexSummary(codex, meta),
          ...(resolved.resolvedFrom ? { resolvedFrom: resolved.resolvedFrom } : {}),
        },
        seriesSiblings,
        seriesCompanions,
        seriesRelated,
        editions,
        thematicMatches,
      });
    }
  );

  // 5. lookup_glossary
  server.registerTool(
    'lookup_glossary',
    {
      title: 'Look up Alignos glossary definitions',
      description:
        'Look up term definitions from The Living Glossary of the Field and in-codex Definition Boxes across the corpus (such as Rhythm, Inscape, Signature, Spiral, Breath, Stillpoint, InterBeing). Omit both term and query to list all defined terms.',
      inputSchema: {
        term: queryString().optional().describe('Specific term or abbreviation to look up (e.g. "Stillpoint", "Rhythm", "FSF").'),
        query: queryString().optional().describe('Broader substring search across term names and definition text.'),
        limit: z.number().int().min(1).max(60).optional().describe('Maximum entries to return (default 20).'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const limit = args.limit ?? 20;
      const term = (args.term || '').trim().toLowerCase();
      const query = (args.query || '').trim().toLowerCase();

      if (!term && !query) {
        return jsonText({
          totalEntries: data.glossary.length,
          terms: data.glossary.map((e) => ({
            term: e.term,
            aliases: e.aliases,
            source: e.source,
            codexId: e.codexId,
            codexTitle: e.codexTitle,
            readerUrl: e.readerUrl,
          })),
        });
      }

      const scored = [];
      for (const entry of data.glossary) {
        const nameLower = entry.term.toLowerCase();
        const aliasLowers = (entry.aliases || []).map((a) => a.toLowerCase());
        const essenceLower = (entry.essence || '').toLowerCase();
        const desireLower = (entry.fieldDesire || '').toLowerCase();

        let score = 0;
        if (term) {
          if (nameLower === term || aliasLowers.includes(term)) score = 100;
          else if (nameLower.includes(term) || aliasLowers.some((a) => a.includes(term))) score = 60;
          else if (essenceLower.includes(term) || desireLower.includes(term)) score = 20;
        } else if (query) {
          if (nameLower === query || aliasLowers.includes(query)) score = 100;
          else if (nameLower.includes(query) || aliasLowers.some((a) => a.includes(query))) score = 60;
          else if (essenceLower.includes(query) || desireLower.includes(query)) score = 30;
        }

        if (score > 0) {
          scored.push({ score, entry });
        }
      }

      scored.sort((a, b) => b.score - a.score || a.entry.term.localeCompare(b.entry.term));
      const entries = scored.slice(0, limit).map((s) => s.entry);

      return jsonText({
        term: args.term || null,
        query: args.query || null,
        totalMatches: scored.length,
        entries,
      });
    }
  );

  // 6. get_page
  server.registerTool(
    'get_page',
    {
      title: 'Read an Alignos guidance page',
      description:
        'Retrieve the verbatim machine-readable markdown of an Alignos site guidance page (before-you-begin, return-room, faq, between-worlds, arc-of-difference, papers). Omit slug to list all pages.',
      inputSchema: {
        slug: idString()
          .optional()
          .describe('Page slug: before-you-begin, return-room, faq, between-worlds, arc-of-difference, or papers.'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      if (!args.slug) {
        return jsonText({
          pages: GUIDANCE_PAGES.map((p) => ({
            slug: p.slug,
            title: p.title,
            pageUrl: p.url,
            markdownUrl: `${CANONICAL_BASE}/pages/${p.slug}.md`,
          })),
        });
      }

      const clean = String(args.slug).trim().toLowerCase();
      const page = data.pages.get(clean);
      if (!page) {
        return jsonText(
          {
            error: `Page "${args.slug}" was not found.`,
            availableSlugs: GUIDANCE_PAGES.map((p) => p.slug),
          },
          true
        );
      }

      return jsonText({
        slug: page.slug,
        title: page.title,
        pageUrl: page.url,
        markdownUrl: page.markdownUrl,
        markdown: page.markdown,
      });
    }
  );

  return server;
}
