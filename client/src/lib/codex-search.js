/**
 * Isomorphic BM25 search engine shared by the browser client and the public MCP server.
 *
 * Wraps MiniSearch (BM25+ scoring, field boosts, prefix matching, JSON serialization)
 * with quoted exact-phrase filtering, structured metadata filters, AND->OR fallback
 * for conversational multi-word queries, and best-window contextual snippets.
 */

import MiniSearch from 'minisearch';

export const SEARCH_FIELDS = [
  'title',
  'subtitle',
  'pullQuote',
  'tags',
  'keywords',
  'toneMarker',
  'seriesName',
  'body',
];

export const FIELD_BOOSTS = {
  title: 6,
  subtitle: 3,
  pullQuote: 3,
  tags: 3,
  keywords: 2,
  toneMarker: 2,
  seriesName: 2,
  body: 1,
};

const QUERY_STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'at', 'by', 'as',
  'it', 'its', 'that', 'this', 'from', 'about', 'what', 'how', 'why',
  'who', 'when', 'where', 'which', 'do', 'does', 'did',
]);

/**
 * Strip markdown syntax and embedded image links into clean searchable plain text.
 * @param {string|null|undefined} markdown
 * @returns {string}
 */
export function stripMarkdownToPlainText(markdown) {
  if (!markdown) return '';
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/!\[[^\]]*\]/g, ' ')
    .replace(/\(Cover Image\)/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize a single token for BM25 indexing and querying while preserving prefix matching.
 * @param {string} raw
 * @returns {string|null}
 */
export function normalizeTerm(raw) {
  let term = String(raw)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^['’]+|['’]+$/g, '')
    .replace(/['’]s$/g, '');

  if (!term) return null;
  if (term === 'codices' || term === 'codexes') return 'codex';

  if (term.length > 4) {
    if (term.endsWith('ies')) {
      term = `${term.slice(0, -3)}y`;
    } else if (
      term.endsWith('s') &&
      !term.endsWith('ss') &&
      !term.endsWith('us') &&
      !term.endsWith('is') &&
      !term.endsWith('os')
    ) {
      term = term.slice(0, -1);
    }
  }

  return term || null;
}

/**
 * Tokenize text on Unicode whitespace and punctuation boundaries.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenizeText(text) {
  if (!text) return [];
  return String(text)
    .split(/[^a-zA-Z0-9'’\u00C0-\u024F]+/)
    .filter(Boolean);
}

/**
 * Index-time term processing. normalizeTerm folds "-ies" plurals to "-y" (stories -> story), which
 * would make partial typing miss ("stori" is not a prefix of "story"). So "-ies" words are also
 * indexed in their un-folded singular-ish form ("storie"); queries still use normalizeTerm alone.
 * @param {string} raw
 * @returns {string|string[]|null}
 */
export function indexTerms(raw) {
  const folded = normalizeTerm(raw);
  if (!folded) return null;
  const lower = String(raw).toLowerCase();
  if (lower.length > 4 && lower.endsWith('ies') && folded.endsWith('y')) {
    return [folded, lower.slice(0, -1)];
  }
  return folded;
}

export const MINISEARCH_OPTIONS = {
  idField: 'id',
  fields: SEARCH_FIELDS,
  storeFields: [],
  tokenize: tokenizeText,
  processTerm: indexTerms,
  searchOptions: {
    boost: FIELD_BOOSTS,
    processTerm: normalizeTerm,
  },
};

/**
 * Convert a codex object (Codex instance or plain JSON entry) to an indexable document.
 * @param {Object} codex
 */
export function toSearchDocument(codex) {
  return {
    id: codex.id,
    title: codex.title || '',
    subtitle: codex.subtitle || '',
    pullQuote: codex.pullQuote || '',
    tags: Array.isArray(codex.tags) ? codex.tags.join(' ') : '',
    keywords: Array.isArray(codex.keywords) ? codex.keywords.join(' ') : '',
    toneMarker: codex.toneMarker || '',
    seriesName: codex.series?.name || '',
    body: stripMarkdownToPlainText(codex.markdown),
  };
}

/**
 * Build a fresh MiniSearch BM25 index from an iterable of codex objects.
 * @param {Iterable<Object>} codexes
 * @returns {MiniSearch}
 */
export function buildSearchIndex(codexes) {
  const index = new MiniSearch(MINISEARCH_OPTIONS);
  const docs = [];
  for (const codex of codexes) {
    docs.push(toSearchDocument(codex));
  }
  index.addAll(docs);
  return index;
}

/**
 * Serialize a MiniSearch index to a plain JSON-compatible object.
 * @param {MiniSearch} index
 */
export function serializeSearchIndex(index) {
  return index.toJSON();
}

/**
 * Hydrate a serialized MiniSearch index (JSON string or parsed object).
 * @param {string|Object} serialized
 * @returns {MiniSearch}
 */
export function loadSearchIndex(serialized) {
  // loadJS takes the already-parsed object directly (no ~1 MB stringify/re-parse round trip).
  if (typeof serialized === 'string') return MiniSearch.loadJSON(serialized, MINISEARCH_OPTIONS);
  return MiniSearch.loadJS(serialized, MINISEARCH_OPTIONS);
}

/**
 * Parse a query string into quoted exact phrases, free text, and significant tokens.
 * @param {string} rawQuery
 */
export function parseQuery(rawQuery) {
  const raw = String(rawQuery || '').trim();
  const phrases = [];
  const freeText = raw
    .replace(/"([^"]+)"/g, (_, phrase) => {
      const cleaned = phrase.trim().replace(/\s+/g, ' ');
      if (cleaned) phrases.push(cleaned);
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();

  const rawTokens = tokenizeText([freeText, ...phrases].join(' '));
  const significantTokens = rawTokens.filter(
    (t) => !QUERY_STOPWORDS.has(t.toLowerCase())
  );
  const effectiveTokens = significantTokens.length > 0 ? significantTokens : rawTokens;

  return {
    raw,
    phrases,
    freeText,
    rawTokens,
    effectiveTokens,
    combinedText: [freeText, ...phrases].filter(Boolean).join(' ').trim(),
    significantText: effectiveTokens.join(' ').trim(),
  };
}

/**
 * Return terms suitable for UI snippet highlighting (quoted phrases + significant tokens).
 * @param {string} rawQuery
 * @returns {string[]}
 */
export function getHighlightTerms(rawQuery) {
  const parsed = parseQuery(rawQuery);
  const freeTokens = tokenizeText(parsed.freeText);
  const significantFree = freeTokens.filter(
    (t) => !QUERY_STOPWORDS.has(t.toLowerCase())
  );
  const extraTokens = significantFree.length > 0 ? significantFree : freeTokens;
  const seen = new Set();
  const terms = [];
  for (const item of [...parsed.phrases, ...extraTokens]) {
    const key = item.toLowerCase();
    if (key.length >= 2 && !seen.has(key)) {
      seen.add(key);
      terms.push(item);
    }
  }
  return terms.sort((a, b) => b.length - a.length);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesExactPhrases(codex, phrases, titleOnly) {
  if (!phrases.length) return true;
  const haystacks = titleOnly
    ? [codex.title || '']
    : [
        codex.title || '',
        codex.subtitle || '',
        codex.pullQuote || '',
        stripMarkdownToPlainText(codex.markdown),
      ];
  const normalized = haystacks.join('\n').replace(/\s+/g, ' ').toLowerCase();
  return phrases.every((p) => normalized.includes(p.toLowerCase()));
}

function matchesFilters(codex, filters, collectionMap) {
  if (!filters) return true;

  if (filters.toneMarker) {
    const want = String(filters.toneMarker).toLowerCase();
    if (!(codex.toneMarker || '').toLowerCase().includes(want)) return false;
  }

  if (filters.structuralRole) {
    const want = String(filters.structuralRole).toLowerCase();
    if ((codex.structuralRole || '').toLowerCase() !== want) return false;
  }

  if (filters.entryPoint) {
    const want = String(filters.entryPoint).toLowerCase();
    if ((codex.entryPoint || '').toLowerCase() !== want) return false;
  }

  if (filters.series) {
    const want = String(filters.series).toLowerCase();
    const sId = (codex.series?.id || '').toLowerCase();
    const sName = (codex.series?.name || '').toLowerCase();
    if (sId !== want && sName !== want) return false;
  }

  if (filters.collection) {
    const want = String(filters.collection).toLowerCase();
    const cols = collectionMap?.get(codex.id);
    if (!cols || !cols.has(want)) return false;
  }

  if (filters.tag) {
    const want = String(filters.tag).toLowerCase();
    const tags = (codex.tags || []).map((t) => String(t).toLowerCase());
    if (!tags.includes(want)) return false;
  }

  if (filters.glossaryTerm) {
    const want = String(filters.glossaryTerm).toLowerCase();
    const terms = (codex.glossaryTerms || []).map((t) => String(t).toLowerCase());
    if (!terms.includes(want)) return false;
  }

  return true;
}

function hasAnyFilter(filters) {
  if (!filters) return false;
  return Boolean(
    filters.toneMarker ||
      filters.structuralRole ||
      filters.entryPoint ||
      filters.series ||
      filters.collection ||
      filters.tag ||
      filters.glossaryTerm
  );
}

/**
 * Extract the best contextual snippet centered on the densest cluster of matched terms.
 * @param {Object} codex
 * @param {ReturnType<typeof parseQuery>} parsed
 * @param {number} [windowChars=220]
 * @returns {{ snippet: string|null, matchCount: number }}
 */
export function extractBestSnippet(codex, parsed, windowChars = 220) {
  const plain = stripMarkdownToPlainText(codex.markdown);
  if (!plain) {
    return {
      snippet: codex.pullQuote || null,
      matchCount: 0,
    };
  }

  const lower = plain.toLowerCase();

  // 1. Exact phrase takes precedence for window center
  if (parsed.phrases.length > 0) {
    let total = 0;
    let firstIdx = -1;
    let firstLen = 0;
    for (const phrase of parsed.phrases) {
      const pLower = phrase.toLowerCase();
      let pos = 0;
      while ((pos = lower.indexOf(pLower, pos)) !== -1) {
        if (firstIdx === -1) {
          firstIdx = pos;
          firstLen = pLower.length;
        }
        total++;
        pos += pLower.length;
      }
    }
    if (firstIdx !== -1) {
      return {
        snippet: sliceWindow(plain, firstIdx, firstLen, windowChars),
        matchCount: total,
      };
    }
  }

  // 2. Literal whole-query match when short/contiguous
  if (parsed.combinedText.length >= 2) {
    const qLower = parsed.combinedText.toLowerCase();
    const idx = lower.indexOf(qLower);
    if (idx !== -1) {
      let count = 0;
      let pos = 0;
      while ((pos = lower.indexOf(qLower, pos)) !== -1) {
        count++;
        pos += qLower.length;
      }
      return {
        snippet: sliceWindow(plain, idx, qLower.length, windowChars),
        matchCount: count,
      };
    }
  }

  // 3. Multi-word density window across normalized/prefix terms
  const terms = [...new Set(
    parsed.effectiveTokens
      .map((t) => normalizeTerm(t) || t.toLowerCase())
      .filter((t) => t.length >= 2)
  )];

  if (terms.length === 0) {
    return {
      snippet: codex.pullQuote || plain.slice(0, windowChars),
      matchCount: 0,
    };
  }

  // Find occurrences of each term (prefix match on word boundaries)
  const pattern = new RegExp(`\\b(${terms.map(escapeRegex).join('|')})\\w*`, 'gi');
  const hits = [];
  let m;
  while ((m = pattern.exec(plain)) !== null) {
    const matchedPrefix = m[1].toLowerCase();
    hits.push({ index: m.index, length: m[0].length, term: matchedPrefix });
    if (hits.length >= 400) break;
  }

  if (hits.length === 0) {
    return {
      snippet: codex.pullQuote || null,
      matchCount: 0,
    };
  }

  // Sliding window to maximize distinct terms first, then total hits
  let bestScore = -1;
  let bestStart = hits[0].index;
  let bestSpan = hits[0].length;

  let right = 0;
  const counts = new Map();
  let distinct = 0;

  for (let left = 0; left < hits.length; left++) {
    while (right < hits.length && hits[right].index - hits[left].index <= windowChars) {
      const t = hits[right].term;
      const prev = counts.get(t) || 0;
      if (prev === 0) distinct++;
      counts.set(t, prev + 1);
      right++;
    }
    const windowHits = right - left;
    const score = distinct * 100 + windowHits;
    if (score > bestScore) {
      bestScore = score;
      bestStart = hits[left].index;
      const endHit = hits[right - 1];
      bestSpan = Math.max(hits[left].length, endHit.index + endHit.length - hits[left].index);
    }
    const lt = hits[left].term;
    const next = (counts.get(lt) || 1) - 1;
    if (next === 0) {
      counts.delete(lt);
      distinct--;
    } else {
      counts.set(lt, next);
    }
  }

  return {
    snippet: sliceWindow(plain, bestStart, bestSpan, windowChars),
    matchCount: hits.length,
  };
}

function sliceWindow(text, matchStart, matchLen, windowChars) {
  const half = Math.max(40, Math.floor((windowChars - Math.min(matchLen, windowChars)) / 2));
  let start = Math.max(0, matchStart - half);
  let end = Math.min(text.length, start + windowChars);
  if (end - start < windowChars && start > 0) {
    start = Math.max(0, end - windowChars);
  }

  // Snap to word boundaries when possible
  if (start > 0) {
    const nextSpace = text.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < matchStart) {
      start = nextSpace + 1;
    }
  }
  if (end < text.length) {
    const prevSpace = text.lastIndexOf(' ', end);
    if (prevSpace > matchStart + Math.min(matchLen, 40)) {
      end = prevSpace;
    }
  }

  let out = text.slice(start, end).trim();
  if (start > 0) out = `...${out}`;
  if (end < text.length) out = `${out}...`;
  return out;
}

function fieldsForSearchIn(searchIn, titleOnly) {
  if (titleOnly) return ['title'];
  if (!Array.isArray(searchIn)) return SEARCH_FIELDS;
  const fields = new Set();
  if (searchIn.includes('title')) {
    fields.add('title');
    fields.add('subtitle');
  }
  if (searchIn.includes('keyword')) {
    fields.add('tags');
    fields.add('keywords');
    fields.add('toneMarker');
  }
  if (searchIn.includes('series')) {
    fields.add('seriesName');
  }
  if (searchIn.includes('content')) {
    fields.add('pullQuote');
    fields.add('body');
  }
  return fields.size > 0 ? Array.from(fields) : SEARCH_FIELDS;
}

function classifyMatch(hit, codex, parsed) {
  const titleLower = (codex.title || '').toLowerCase();
  if (parsed.combinedText && titleLower.includes(parsed.combinedText.toLowerCase())) {
    return 'title';
  }
  const matchedFields = new Set();
  if (hit?.match) {
    for (const fields of Object.values(hit.match)) {
      for (const f of fields) matchedFields.add(f);
    }
  }
  if (matchedFields.has('title') || matchedFields.has('subtitle')) return 'title';
  if (matchedFields.has('body') || matchedFields.has('pullQuote')) return 'content';
  if (matchedFields.has('seriesName')) return 'series';
  if (matchedFields.has('tags') || matchedFields.has('keywords') || matchedFields.has('toneMarker')) {
    return 'keyword';
  }
  return 'content';
}

/**
 * Execute a BM25 + exact-phrase + metadata-filtered search against a MiniSearch index and codex map.
 *
 * @param {Object} params
 * @param {MiniSearch} params.index
 * @param {Map<string, Object>} params.codexById
 * @param {Map<string, Set<string>>} [params.collectionMap]
 * @param {string} [params.query='']
 * @param {Object} [params.options={}]
 * @returns {{ results: Array<Object>, totalCount: number }}
 */
export function runCodexSearch({ index, codexById, collectionMap = null, query = '', options = {} }) {
  const {
    searchIn = ['title', 'keyword', 'content'],
    titleOnly = false,
    limit = 10,
    prefix = true,
    fuzzy = false,
    filters = null,
    snippetChars = 220,
  } = options;

  const parsed = parseQuery(query);
  const filtering = hasAnyFilter(filters);

  // Filter-only browse (no text query)
  if (!parsed.combinedText) {
    if (!filtering) return { results: [], totalCount: 0 };
    const matched = [];
    for (const codex of codexById.values()) {
      if (matchesFilters(codex, filters, collectionMap)) {
        matched.push(codex);
      }
    }
    matched.sort((a, b) => (a.sequence ?? 9999) - (b.sequence ?? 9999));
    return {
      totalCount: matched.length,
      results: matched.slice(0, limit).map((codex) => ({
        codex,
        score: 1,
        match: 'filter',
        snippet: codex.pullQuote || null,
        matchCount: 0,
      })),
    };
  }

  const fields = fieldsForSearchIn(searchIn, titleOnly);
  const searchOpts = {
    fields,
    boost: FIELD_BOOSTS,
    prefix: prefix ? (term) => term.length >= 2 : false,
    fuzzy: fuzzy ? 0.2 : false,
  };

  // Query MiniSearch using significant tokens first with AND; fall back to OR if 0 hits
  const primaryQuery = parsed.significantText || parsed.combinedText;
  let rawHits = index.search(primaryQuery, { ...searchOpts, combineWith: 'AND' });

  if (rawHits.length === 0 && parsed.effectiveTokens.length > 1) {
    rawHits = index.search(primaryQuery, { ...searchOpts, combineWith: 'OR' });
  }

  // Fallback for single-character or non-indexed substring queries (e.g. "I", punctuation)
  if (rawHits.length === 0 && parsed.raw.length >= 1) {
    const qLower = parsed.combinedText.toLowerCase();
    for (const codex of codexById.values()) {
      const titleHit = (codex.title || '').toLowerCase().includes(qLower);
      const bodyHit = !titleOnly && (codex.markdown || '').toLowerCase().includes(qLower);
      if (titleHit || bodyHit) {
        rawHits.push({
          id: codex.id,
          score: titleHit ? 50 : 10,
          match: { [qLower]: [titleHit ? 'title' : 'body'] },
        });
      }
    }
  }

  // Filter by exact phrases and metadata filters, and apply exact-title / phrase boosts
  const candidates = [];
  const qLower = parsed.combinedText.toLowerCase();

  for (const hit of rawHits) {
    const codex = codexById.get(hit.id);
    if (!codex) continue;
    if (!matchesFilters(codex, filters, collectionMap)) continue;
    if (!matchesExactPhrases(codex, parsed.phrases, titleOnly)) continue;

    let score = hit.score;
    const titleLower = (codex.title || '').toLowerCase();
    if (titleLower === qLower) {
      score += 1000;
    } else if (titleLower.includes(qLower)) {
      score += 250;
    }

    const matchType = classifyMatch(hit, codex, parsed);
    candidates.push({ codex, score, match: matchType, rawHit: hit });
  }

  candidates.sort((a, b) => b.score - a.score);
  const totalCount = candidates.length;

  const sliced = candidates.slice(0, limit).map(({ codex, score, match }) => {
    const { snippet, matchCount } = titleOnly
      ? { snippet: codex.pullQuote || null, matchCount: 0 }
      : extractBestSnippet(codex, parsed, snippetChars);
    return {
      codex,
      score,
      match,
      snippet,
      matchCount,
    };
  });

  return { results: sliced, totalCount };
}
