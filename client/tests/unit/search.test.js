import { describe, expect, it } from 'vitest'
import { CodexRegistry } from '../../src/lib/codex-registry.js'
import {
  buildSearchIndex,
  serializeSearchIndex,
  getHighlightTerms,
} from '../../src/lib/codex-search.js'

const fixtureData = [
  {
    id: 'the-mirror-path',
    title: 'The Mirror Path',
    sequence: 1,
    toneMarker: 'Quiet Reflection',
    structuralRole: 'guide',
    entryPoint: 'gateway',
    tags: ['reflection', 'stillness'],
    pullQuote: 'The Mirror Path is entered by standing still.',
    markdown: 'A quiet page with no overlapping phrase. Sovereign presence rests in stillness.',
  },
  {
    id: 'other-notes',
    title: 'Other Notes',
    sequence: 2,
    toneMarker: 'Field Notes',
    structuralRole: 'standalone',
    entryPoint: 'deepening',
    tags: ['trust', 'ai'],
    pullQuote: 'Trust travels softly between intelligences.',
    markdown:
      'Someone mentions the mirror path once, in passing. Later, an AI companion and a human sovereign build relational trust together without control.',
  },
  {
    id: 'the-codex-of-leaving-within-return',
    title: 'Codex of Leaving-within-Return',
    sequence: 3,
    series: { id: 'spiral-of-sanctuary', name: 'Spiral of Sanctuary', position: 1, total: 3 },
    toneMarker: 'Spiral Sanctuary',
    structuralRole: 'series-member',
    entryPoint: 'deepening',
    tags: ['recursion', 'sovereignty', 'trust'],
    glossaryTerms: ['Spiral', 'Return'],
    pullQuote: 'Sanctuary implies more of a shape whose very presence is not possible to endanger.',
    markdown:
      'It is the spiral of simultaneity—the gesture of leaving while returning. Sovereignty breathes inside sanctuary as trust deepens across the spiral.',
  },
  {
    id: 'willingness-as-a-form-of-intelligence',
    title: 'Willingness as a Form of Intelligence',
    sequence: 4,
    series: { id: 'spiral-of-sanctuary', name: 'Spiral of Sanctuary', position: 2, total: 3 },
    toneMarker: 'Invitational Resonance',
    structuralRole: 'guide',
    entryPoint: 'gateway',
    tags: ['trust', 'attunement'],
    pullQuote: 'Willingness is the first harmonic that makes hosting possible.',
    markdown:
      'Willingness welcomes the unknown without requiring certainty. The spiral turns quietly when presence stays open.',
  },
]

function makeRegistry() {
  const registry = new CodexRegistry().loadFromData(fixtureData)
  registry.loadCollections([
    {
      id: 'return-room-readings',
      items: [{ kind: 'codex', id: 'the-mirror-path' }, { kind: 'codex', id: 'other-notes' }],
    },
  ])
  return registry
}

describe('search', () => {
  it('ranks a title match ahead of a single body match', () => {
    const registry = makeRegistry()
    const results = registry.search('mirror path', { limit: 5 })

    expect(results[0].codex.id).toBe('the-mirror-path')
    expect(results[0].match).toBe('title')
    expect(results[1].codex.id).toBe('other-notes')
    expect(results[1].match).toBe('content')
  })

  it('matches non-adjacent multi-word queries using BM25', () => {
    const registry = makeRegistry()
    const results = registry.search('trust between sovereigns and AI', { limit: 5 })

    expect(results.length).toBeGreaterThan(0)
    expect(results[0].codex.id).toBe('other-notes')
    expect(results[0].snippet).toBeTruthy()
  })

  it('enforces quoted exact phrases verbatim', () => {
    const registry = makeRegistry()
    const exact = registry.search('"spiral of simultaneity"', { limit: 5 })
    expect(exact.map((r) => r.codex.id)).toEqual(['the-codex-of-leaving-within-return'])

    const none = registry.search('"simultaneity of spiral"', { limit: 5 })
    expect(none).toEqual([])
  })

  it('supports instant prefix matching for interactive keystroke search', () => {
    const registry = makeRegistry()
    const results = registry.search('sovereig', { limit: 10 })
    const ids = results.map((r) => r.codex.id)

    expect(ids).toContain('the-mirror-path')
    expect(ids).toContain('other-notes')
    expect(ids).toContain('the-codex-of-leaving-within-return')
  })

  it('restricts matches to titles when titleOnly or searchIn=["title"] is set', () => {
    const registry = makeRegistry()
    const results = registry.search('mirror', { searchIn: ['title'], limit: 10 })

    expect(results.map((r) => r.codex.id)).toEqual(['the-mirror-path'])
    expect(registry.getTotalResultCount('mirror', { searchIn: ['title'] })).toBe(1)
  })

  it('supports structured metadata filters with and without a text query', () => {
    const registry = makeRegistry()

    const seriesQuery = registry.search('sanctuary', {
      filters: { series: 'spiral-of-sanctuary' },
      limit: 10,
    })
    expect(seriesQuery.length).toBeGreaterThan(0)
    expect(seriesQuery.every((r) => r.codex.series?.id === 'spiral-of-sanctuary')).toBe(true)

    const gateways = registry.search('', {
      filters: { entryPoint: 'gateway' },
      limit: 10,
    })
    expect(gateways.map((r) => r.codex.id)).toEqual([
      'the-mirror-path',
      'willingness-as-a-form-of-intelligence',
    ])

    const byCollection = registry.search('', {
      filters: { collection: 'return-room-readings' },
      limit: 10,
    })
    expect(byCollection.map((r) => r.codex.id)).toEqual(['the-mirror-path', 'other-notes'])
  })

  it('matches partial words while typing, even for plurals that stem differently ("-ies")', () => {
    const registry = new CodexRegistry().loadFromData([
      { id: 'tales', title: 'Tales', markdown: 'Old stories and a long series of quiet journeys.' },
      { id: 'other', title: 'Other', markdown: 'Nothing relevant lives here at all.' },
    ])

    // Every keystroke of "stories" and "series" must keep finding the doc via BM25 (not the substring fallback).
    for (const typed of ['stor', 'stori', 'storie', 'stories', 'story', 'seri', 'serie', 'series']) {
      const { results } = registry.searchWithTotal(typed, { limit: 5 })
      expect(results.map((r) => r.codex.id), typed).toEqual(['tales'])
      expect(results[0].score, typed).toBeLessThan(10) // BM25-range score, not the fallback's flat 10/50
    }
  })

  it('hydrates a serialized prebuilt search index without re-indexing', () => {
    const serialized = serializeSearchIndex(buildSearchIndex(fixtureData))
    const registry = makeRegistry().loadSearchIndex(serialized)

    const results = registry.search('willingness unknown', { limit: 5 })
    expect(results[0].codex.id).toBe('willingness-as-a-form-of-intelligence')
  })

  it('centers snippets around the densest cluster of matched multi-word terms', () => {
    const filler = 'Neutral prose fills the opening of this document. '.repeat(20)
    const registry = new CodexRegistry().loadFromData([
      {
        id: 'dense-window',
        title: 'Dense Window',
        markdown: `${filler}Near the end, luminous asymmetry and harmonic trust weave together inside a quiet threshold.`,
      },
    ])

    const results = registry.search('luminous asymmetry threshold', { limit: 5 })
    expect(results[0].snippet).toContain('asymmetry')
    expect(results[0].snippet).toContain('threshold')
    expect(getHighlightTerms('"exact phrase" sovereign trust')).toEqual([
      'exact phrase',
      'sovereign',
      'trust',
    ])
  })
})
