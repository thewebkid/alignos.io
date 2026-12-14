# codex-search Specification

## Purpose

Provides an isomorphic BM25 full-text and metadata search engine backed by a build-time serialized index so both the browser search UI and the public MCP server deliver fast, relevance-ranked results across the Alignos corpus.

## Requirements

### Requirement: Prebuilt search index generated at lattice build
The lattice build SHALL generate a serialized full-text search index over all published codices indexing at minimum title, subtitle, pull quote, tags, keywords, tone marker, series name, and body text. Both the browser client and the MCP server SHALL be able to load the prebuilt index without rebuilding it per request.

#### Scenario: Index builds with the lattice
- **WHEN** the lattice build runs
- **THEN** a serialized search index artifact is written alongside the generated lattice JSON and covers all published codices

### Requirement: BM25 multi-word relevance ranking
The search engine SHALL tokenize multi-word queries and rank matching codices using BM25 relevance weighting where title matches outrank pull-quote, tag, and body matches, rare terms carry greater weight than ubiquitous corpus terms, and scores normalize for codex length.

#### Scenario: Multi-word query matches non-adjacent words
- **WHEN** a caller searches for `"trust between sovereigns and AI"`
- **THEN** codices discussing sovereigns, AI, and trust are returned in relevance order even when that exact phrase does not appear verbatim

#### Scenario: Title match outranks incidental body mention
- **WHEN** a caller searches for `"mirror path"`
- **THEN** *The Mirror Path* ranks ahead of a codex that mentions the phrase once in passing

### Requirement: Quoted exact-phrase search
When a query contains one or more double-quoted phrases, the search engine SHALL require each quoted phrase to appear verbatim (case-insensitively) in the returned codices.

#### Scenario: Exact phrase filters out loose matches
- **WHEN** a caller searches for `"spiral of simultaneity"`
- **THEN** only codices containing the exact phrase `spiral of simultaneity` are returned

### Requirement: Instant prefix matching for interactive browser search
Interactive browser search SHALL support prefix matching on the active query term so partial words typed keystroke by keystroke return results immediately without waiting for network round trips.

#### Scenario: Partial word returns immediate results
- **WHEN** a visitor types `"sovereig"` in the navigation search overlay
- **THEN** codices matching `"sovereign"` and `"sovereignty"` appear immediately with snippets

#### Scenario: Titles-only toggle restricts scope
- **WHEN** a visitor enables "Titles only" in search and enters a query
- **THEN** only codices matching the query in their title are returned

### Requirement: Structured metadata filtering
The search engine SHALL support optional filtering by `toneMarker`, `structuralRole`, `entryPoint`, `series`, `collection`, and `tag`, either combined with a text query or used on its own to list matching codices.

#### Scenario: Filter combined with query
- **WHEN** a caller searches for `"sanctuary"` filtered to `series: "spiral-of-sanctuary"`
- **THEN** only matching codices in the Spiral of Sanctuary series are returned

#### Scenario: Filter without text query
- **WHEN** a caller provides `entryPoint: "gateway"` with an empty query string
- **THEN** all published codices whose `entryPoint` is `gateway` are returned

### Requirement: Contextual snippets for matched codices
For every text-matched search result, the search engine SHALL provide a plain contextual snippet centered on the best matching passage in the codex body (falling back to the pull quote when matched only on metadata) and an accurate total match count.

#### Scenario: Multi-word query produces relevant snippet
- **WHEN** a multi-word query matches words spread across a paragraph
- **THEN** the returned snippet centers on the passage with the highest density of matched query terms
