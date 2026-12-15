# CitationProof Verification Methodology (R01–R10)

CitationProof runs deterministic rules locally before sending optional minimal bibliographic metadata (`title`, `first_author`, `year`, `doi`) directly from the user's browser or CLI to public scholarly registries:

1. **R01–R02 (Proposal Thresholds & Exact Integer Ratio Bounds)**: Tracks minimum count, recent-N-year window, and English share using cross-multiplied integer bounds (`PASS` / `FAIL` / `UNKNOWN`) so missing years never produce false passes or false failures.
2. **R03 (In-Text Numbering Integrity)**: Matches `[1]`, `[2, 4]`, `[7-10]`, `［18］` locally from Word `.docx` text (skipping `<w:del>` tracked deletions and `<w:instrText>` field instructions; supporting Word `<w:numPr>` auto-numbering) without uploading any manuscript prose.
3. **R04–R05 (Deterministic Identifiers & Checksums)**: Deduplicates via hyphen-preserving canonical DOI keys (`normalize_doi_key`), validates Wiley/Elsevier balanced delimiters `( )` and `< >`, masks DOI/URL/ISBN/page-range spans before year inference, and validates ISBN-10/13 and ISSN check digits.
4. **R06–R09 (4-Registry Audit & Retraction Cascade)**: Queries `api.crossref.org`, `api.openalex.org` (`include_pulled=true`), `api.datacite.org`, and `doi.org/api/handles/`. Network errors (`429`/`5xx`/timeouts) resolve to `API_UNAVAILABLE`, and unindexed entries remain `UNVERIFIED_INSUFFICIENT_EVIDENCE` rather than being labeled fabricated.
5. **R10 (Lossless Numbering & Cite-Key Safe Exports)**: Preserves original reference numbering and BibTeX citation keys by default across `GB/T 7714-2025`, `APA 7`, `IEEE`, `.bib`, `.ris`, and privacy-safe summary cards.
