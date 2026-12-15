# `citationproof` CLI & Zero-Upload Academic Verifier (`v4.0.0`)

[![Web App](https://img.shields.io/badge/Web_App-cite.proofguardqa.com-0284c7)](https://cite.proofguardqa.com/)
[![CI](https://github.com/caokun488-cpu/citationproof/actions/workflows/ci.yml/badge.svg)](https://github.com/caokun488-cpu/citationproof/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](#license)

Zero-manuscript-upload bibliography auditor & deterministic repair utility (**`CitationProof by ProofGuard QA`**). Catches DOI mismatches (grafted DOIs), unresolved DOIs, retracted papers (`Crossref` + `OpenAlex` + `DataCite` + `doi.org` Handle Root), ISBN/ISSN checksum errors, in-text numbering gaps, and formatting defects across `GB/T 7714-2025`, `APA 7`, and `IEEE` — **without uploading manuscript prose**.

> **Principle #1 (Conservative Evidence)**: Insufficient public-index evidence is never labeled as fabrication, original citation numbering & LaTeX `\cite{key}` keys are preserved by default, and manuscript prose stays 100% local in browser memory (`0 bytes` sent to backend).

- **Live Zero-Upload Web App (`.docx` drag-drop, bare-DOI batch converter & exports)**: https://cite.proofguardqa.com/
- **GitHub Docs & Methodology**: [`docs/methodology.md`](./docs/methodology.md) | Cite via [`CITATION.cff`](./CITATION.cff)
- **Support**: `support@proofguardqa.com`

## Quick Usage (Node >= 18)

```bash
# Offline deterministic audit (pure JSON output on stdout for CI / scripts)
npx citationproof check references.bib --json

# Online 4-registry verification (Crossref + OpenAlex + DataCite + doi.org)
npx citationproof check references.bib --online --profile gbt7714-2025 --json
npx citationproof check references.ris --online
npx citationproof check bibliography.txt --profile ieee
```

## GitHub Actions snippet for LaTeX / Overleaf repos

Add `.github/workflows/citation-check.yml` to verify `.bib` syntax & ISBN/DOI checksums on every push:

```yaml
name: Bibliography Integrity
on: [push, pull_request]
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npx citationproof check references.bib --online --json
```

## 20 Specialized Zero-Upload Web Tools (`cite.proofguardqa.com`)

| Tool / 细分工具 | Live URL |
|---|---|
| Full `.docx` & Reference Verifier (`引文校验主工作台`) | https://cite.proofguardqa.com/ |
| Citation Integrity Check (`参考文献真实性核查`) | https://cite.proofguardqa.com/check |
| AI Hallucinated Citation Checker (`AI 生成参考文献核查`) | https://cite.proofguardqa.com/ai-citation-checker |
| Word `.docx` Numbering Checker (`Word 正文序号与孤立文献`) | https://cite.proofguardqa.com/word-reference-checker |
| Batch DOI to BibTeX / `GB/T 7714` (`纯 DOI 批量转国标/BibTeX`) | https://cite.proofguardqa.com/doi-to-bibtex |
| `GB/T 7714-2025` Formatter (`新国标参考文献格式`) | https://cite.proofguardqa.com/gbt7714-2025 |
| DOI Hijack / Mismatch Checker (`DOI 张冠李戴检测`) | https://cite.proofguardqa.com/doi-verify |
| Missing DOI Auto-Finder (`参考文献批量补全 DOI`) | https://cite.proofguardqa.com/doi-finder |
| Retracted Paper Checker (`撤稿论文高危筛查`) | https://cite.proofguardqa.com/retraction-check |
| Thesis Proposal Ratio Calculator (`开题报告文献比例计算`) | https://cite.proofguardqa.com/proposal-ratio |
| Recent 5-Year Ratio (`近五年文献占比核验`) | https://cite.proofguardqa.com/recent-five-years |
| In-Text Numbering Gap Checker (`正文引文断号检测`) | https://cite.proofguardqa.com/citation-gaps |
| Duplicate Reference Finder (`重复文献查重`) | https://cite.proofguardqa.com/duplicates |
| ISBN-10/13 & ISSN Checksum (`书号/刊号校验码`) | https://cite.proofguardqa.com/isbn-issn-checker |
| Blind-Review Bibliography Audit (`硕博盲审文献清单`) | https://cite.proofguardqa.com/blind-review-checklist |
| Safe BibTeX Validator & Escaper (`BibTeX 防断引修复`) | https://cite.proofguardqa.com/bibtex-fix |
| Overleaf `.bib` Cite-Key Audit (`Overleaf 防破坏导出`) | https://cite.proofguardqa.com/latex-overleaf-bib-audit |
| RIS to BibTeX / `GB/T` Converter (`RIS 格式转换`) | https://cite.proofguardqa.com/ris-convert |
| APA 7 & IEEE Style Checker (`APA 7 / IEEE 校验`) | https://cite.proofguardqa.com/apa-ieee |
| Methodology & Embed Widget (`四库方法学 / 课题组嵌入组件`) | https://cite.proofguardqa.com/embed |

## License

MIT — ProofGuard QA Studio
