#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const SITE_URL = "https://cite.proofguardqa.com";
const SUPPORT_EMAIL = "support@proofguardqa.com";
const DOI_RE = /^10\.\d{4,9}\/[-._;()/:<>A-Z0-9]+$/i;
const DOI_SEARCH_RE = /(10\.\d{4,9}\/[-._;()/:<>A-Z0-9]+)/i;

function trimUnbalancedDoiTail(candidate) {
  let s = String(candidate || "").trim().replace(/[.,;:。；，”’"'\s]+$/, "");
  const pairs = { ")": "(", "]": "[", ">": "<", "）": "（", "】": "【" };
  while (s.length > 0) {
    const last = s[s.length - 1];
    if (/[.,;:。；，”’"']/.test(last)) {
      s = s.slice(0, -1);
      continue;
    }
    if (pairs[last]) {
      const openCh = pairs[last];
      const openCount = s.split(openCh).length - 1;
      const closeCount = s.split(last).length - 1;
      if (closeCount > openCount) {
        s = s.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return s.trim();
}

function extractCanonicalDoi(rawVal) {
  if (!rawVal) return null;
  let s = String(rawVal)
    .normalize("NFKC")
    .trim()
    .replace(/^doi\s*[:：]\s*/i, "")
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  const m = s.match(DOI_SEARCH_RE);
  if (!m) return null;
  const cleaned = trimUnbalancedDoiTail(m[1]);
  return cleaned || null;
}

function validDoiSyntax(doi) {
  if (!doi) return false;
  const cleaned = String(doi)
    .normalize("NFKC")
    .trim()
    .replace(/^doi\s*[:：]\s*/i, "")
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  return DOI_RE.test(trimUnbalancedDoiTail(cleaned));
}

function validIsbn10(raw) {
  const s = String(raw || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += (10 - i) * (s[i] === "X" ? 10 : parseInt(s[i], 10));
  }
  return sum % 11 === 0;
}

function validIsbn13(raw) {
  const s = String(raw || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^(978|979)\d{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += parseInt(s[i], 10) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

function validIssn(raw) {
  const s = String(raw || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^\d{7}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    sum += (8 - i) * (s[i] === "X" ? 10 : parseInt(s[i], 10));
  }
  return sum % 11 === 0;
}

function mergeWrappedNumberedLines(lines) {
  const numberedRe = /^(?:\[\d+\]|［\d+］|\(\d+\)|\d+[\.、])\s*/;
  const numberedCount = lines.filter(ln => numberedRe.test(ln)).length;
  if (numberedCount < 2) return lines;
  const merged = [];
  for (const ln of lines) {
    if (numberedRe.test(ln) || merged.length === 0) {
      merged.push(ln);
    } else {
      merged[merged.length - 1] = `${merged[merged.length - 1].replace(/\s+$/, "")} ${ln.trim()}`.trim();
    }
  }
  return merged;
}

function parseEntries(raw) {
  const text = String(raw || "").replace(/^\uFEFF/, "").trim();
  if (!text) return [];
  if (/@\w+\s*\{/.test(text)) {
    return text.split(/(?=@\w+\s*\{)/).filter(e => e.trim().startsWith("@")).map((ent, idx) => {
      const dm = ent.match(/doi\s*=\s*(?:\{([^{}]*)\}|"([^"]*)")/i);
      const ym = ent.match(/year\s*=\s*(?:\{(\d{4})\}|"(\d{4})"|(\d{4}))/i);
      const tm = ent.match(/title\s*=\s*(?:\{([^{}]*)\}|"([^"]*)")/i);
      const rawDoi = dm ? (dm[1] || dm[2]).trim() : null;
      return {
        uid: `R-${String(idx + 1).padStart(4, "0")}`,
        raw: ent.trim(),
        title: tm ? (tm[1] || tm[2]).trim() : null,
        year: ym ? parseInt(ym[1] || ym[2] || ym[3], 10) : null,
        doi: rawDoi ? (extractCanonicalDoi(rawDoi) || rawDoi) : null,
        raw_doi: rawDoi
      };
    });
  }
  if (/^TY\s*-\s*/m.test(text)) {
    return text.split(/\r?\nER\s*-/).map(b => b.trim()).filter(Boolean).map((blk, idx) => {
      let title = null, year = null, rawDoi = null;
      for (const ln of blk.split(/\r?\n/)) {
        const m = ln.trim().match(/^([A-Z0-9]{2})\s*-\s*(.*)$/);
        if (!m) continue;
        if (m[1] === "TI" || m[1] === "T1") title = m[2].trim();
        else if ((m[1] === "PY" || m[1] === "Y1") && /^\d{4}/.test(m[2].trim())) year = parseInt(m[2].trim().slice(0, 4), 10);
        else if (m[1] === "DO") rawDoi = m[2].trim();
      }
      return {
        uid: `R-${String(idx + 1).padStart(4, "0")}`,
        raw: blk,
        title,
        year,
        doi: rawDoi ? (extractCanonicalDoi(rawDoi) || rawDoi) : null,
        raw_doi: rawDoi
      };
    });
  }
  const rawLines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const lines = mergeWrappedNumberedLines(rawLines);
  return lines.map((line, idx) => {
    const labelM = line.match(/doi\s*[:：]\s*(\S+)/i);
    const rawDoi = labelM ? labelM[1] : null;
    const canon = extractCanonicalDoi(rawDoi || line);
    const masked = line.replace(/https?:\/\/\S+/g, " ").replace(DOI_SEARCH_RE, " ").replace(/:\s*\d+\s*[-–—]\s*\d+/g, " ");
    const yrs = masked.match(/(?<!\d)(19\d{2}|20\d{2})(?!\d)/g);
    return {
      uid: `R-${String(idx + 1).padStart(4, "0")}`,
      raw: line,
      title: line,
      year: yrs ? parseInt(yrs[yrs.length - 1], 10) : null,
      doi: canon,
      raw_doi: rawDoi || canon
    };
  });
}

async function lookupDoiOnline(doi) {
  const canon = extractCanonicalDoi(doi) || doi;
  const enc = encodeURIComponent(canon);
  let sawNetworkErr = false;
  try {
    const cr = await fetch(`https://api.crossref.org/works/${enc}?mailto=${encodeURIComponent(SUPPORT_EMAIL)}`);
    if (cr.ok) {
      const j = await cr.json();
      const t = (j.message && j.message.title && j.message.title[0]) || "";
      const rel = (j.message && j.message.relation) || {};
      const ret = Boolean(rel["is-retracted-by"]) || /^RETRACTED:/i.test(t);
      return { ok: true, source: "Crossref", title: t, retracted: ret };
    }
    if (cr.status >= 500 || cr.status === 429 || cr.status === 403) sawNetworkErr = true;

    const oa = await fetch(`https://api.openalex.org/works/https://doi.org/${enc}?mailto=${encodeURIComponent(SUPPORT_EMAIL)}`);
    if (oa.ok) {
      const j = await oa.json();
      return { ok: true, source: "OpenAlex", title: j.title || "", retracted: Boolean(j.is_retracted || j.is_pulled) };
    }
    if (oa.status >= 500 || oa.status === 429 || oa.status === 403) sawNetworkErr = true;

    const dc = await fetch(`https://api.datacite.org/dois/${enc}`);
    if (dc.ok) {
      const j = await dc.json();
      const attrs = (j.data && j.data.attributes) || {};
      const t = (attrs.titles && attrs.titles[0] && attrs.titles[0].title) || "";
      return { ok: true, source: "DataCite", title: t, retracted: false };
    }
    if (dc.status >= 500 || dc.status === 429 || dc.status === 403) sawNetworkErr = true;

    const hdPath = canon.split("/").map(seg => encodeURIComponent(seg)).join("/");
    const hd = await fetch(`https://doi.org/api/handles/${hdPath}`);
    if (hd.status === 404 && !sawNetworkErr) return { ok: false, nonexistent: true };
    if (hd.status === 200) return { ok: true, source: "DOI Handle", title: "", retracted: false };
  } catch (_err) {
    return { ok: false, error: true };
  }
  return { ok: false, error: sawNetworkErr };
}

async function runBuiltInNodeCheck(filePath, opts) {
  const raw = fs.readFileSync(filePath, "utf8");
  const entries = parseEntries(raw);
  const findings = [];
  for (const e of entries) {
    if (e.raw_doi && !validDoiSyntax(e.raw_doi)) {
      findings.push({ uid: e.uid, sev: "ERROR", msg: `Malformed DOI syntax: ${e.raw_doi}` });
    } else if (e.doi && !validDoiSyntax(e.doi)) {
      findings.push({ uid: e.uid, sev: "ERROR", msg: `Malformed DOI syntax: ${e.doi}` });
    }
    const isbnM = e.raw.match(/ISBN[:\s-]*((?:97[89][\d\s-]{10,16})|(?:[\d\s-]{9,14}[\dX]))/i);
    if (isbnM) {
      const cleanIsbn = isbnM[1].replace(/[\s-]/g, "");
      const ok = cleanIsbn.length === 13 ? validIsbn13(cleanIsbn) : validIsbn10(cleanIsbn);
      if (!ok) findings.push({ uid: e.uid, sev: "ERROR", msg: `Invalid ISBN checksum: ${isbnM[1]}` });
    }
    const issnM = e.raw.match(/ISSN[:\s-]*(\d{4}-?\d{3}[\dX])/i);
    if (issnM && !validIssn(issnM[1])) {
      findings.push({ uid: e.uid, sev: "ERROR", msg: `Invalid ISSN checksum: ${issnM[1]}` });
    }
    if (opts.online && e.doi && validDoiSyntax(e.doi)) {
      const res = await lookupDoiOnline(e.doi);
      if (res.nonexistent) findings.push({ uid: e.uid, sev: "ERROR", msg: `DOI did not resolve across Crossref/OpenAlex/DataCite/Handle: ${e.doi}` });
      else if (res.retracted) findings.push({ uid: e.uid, sev: "ERROR", msg: `Retracted work detected via ${res.source}: ${e.doi}` });
      else if (res.error) findings.push({ uid: e.uid, sev: "WARNING", msg: `Lookup temporarily unavailable for DOI: ${e.doi}` });
    }
  }
  return {
    tool: "CitationProof by ProofGuard QA (Node CLI v4.0.0)",
    engine: "node-fallback",
    profile: opts.profile,
    parsed_count: entries.length,
    finding_count: findings.length,
    findings,
    web_app: SITE_URL
  };
}

function runSelfTest() {
  const sample = [
    "[1] Devlin J. BERT[C]. 2019. DOI: invalid-doi",
    "[2] Test Book[M]. ISBN: 978-0-306-40615-8",
    "[3] LeCun Y. Deep learning[J]. Nature, 2015.",
    "DOI: https://doi.org/10.1038/nature14539.",
    "[4] Wakefield AJ. Lancet[J]. 1998. DOI: 10.1016/S0140-6736(97)11096-0.",
    "[5] Wiley SICI[J]. 1998. DOI: 10.1002/(SICI)1097-0258(19980815)17:15<1623::AID-SIM968>3.0.CO;2-2."
  ].join("\n");
  const entries = parseEntries(sample);
  if (entries.length !== 5) throw new Error(`Expected 5 merged entries, got ${entries.length}`);
  if (entries[2].doi !== "10.1038/nature14539") throw new Error(`URL-DOI mismatch: ${entries[2].doi}`);
  if (entries[3].doi !== "10.1016/S0140-6736(97)11096-0") throw new Error(`Paren DOI truncated: ${entries[3].doi}`);
  if (entries[4].doi !== "10.1002/(SICI)1097-0258(19980815)17:15<1623::AID-SIM968>3.0.CO;2-2") {
    throw new Error(`Angle-bracket DOI mismatch: ${entries[4].doi}`);
  }
  if (extractCanonicalDoi("10.1234/foo(bar)。") !== "10.1234/foo(bar)") throw new Error("CN punct trim failed");
  if (validDoiSyntax("invalid-doi")) throw new Error("Invalid DOI should fail");
  if (!validDoiSyntax("10.18653/v1/N19-1423")) throw new Error("Valid DOI should pass");
  if (!validIsbn10("0-306-40615-2")) throw new Error("Valid ISBN-10 should pass");
  if (!validIssn("0378-5955")) throw new Error("Valid ISSN should pass");
  if (validIsbn13("978-0-306-40615-8")) throw new Error("Invalid ISBN-13 should fail");
  if (!validIsbn13("978-0-306-40615-7")) throw new Error("Valid ISBN-13 should pass");
  const risSample = "TY  - JOUR\nTI  - Test RIS\nPY  - 2024\nDO  - https://doi.org/10.1038/nature14539\nER  -\n";
  const risEntries = parseEntries(risSample);
  if (risEntries.length !== 1 || risEntries[0].doi !== "10.1038/nature14539") throw new Error("RIS parsing failed");
  console.log("citationproof CLI v4.0.0 self-test PASSED.");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    runSelfTest();
    return;
  }
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log([
      "CitationProof by ProofGuard QA — CLI v4.0.0",
      "Usage: citationproof check <file> [--online] [--profile gbt7714-2025|apa7|ieee] [--json]",
      `Web & .docx App (0-byte body upload): ${SITE_URL}`
    ].join("\n"));
    return;
  }
  const cmd = args[0];
  const fileArg = args[1];
  if (cmd !== "check" || !fileArg) {
    console.error("Usage: citationproof check <file> [--online] [--profile gbt7714-2025|apa7|ieee] [--json]");
    process.exit(1);
  }
  const absFile = path.resolve(fileArg);
  if (!fs.existsSync(absFile)) {
    console.error(`File not found: ${absFile}`);
    process.exit(1);
  }
  const online = args.includes("--online");
  const jsonOnly = args.includes("--json");
  const profIdx = args.indexOf("--profile");
  const profile = profIdx >= 0 && args[profIdx + 1] ? args[profIdx + 1] : "gbt7714-2025";

  const pyEngine = path.resolve(__dirname, "..", "..", "engine", "diagnostic_fixer_core.py");
  if (fs.existsSync(pyEngine)) {
    const pyArgs = [pyEngine, "--file", absFile, "--profile", profile];
    if (online) pyArgs.push("--online");
    const run = spawnSync("python", pyArgs, { encoding: "utf8" });
    if (run.status === 0 && run.stdout.trim()) {
      console.log(run.stdout.trim());
      if (jsonOnly) {
        console.error(`For .docx local parsing & full exports, visit: ${SITE_URL}`);
      } else {
        console.log(`\nFor .docx local parsing & full exports, visit: ${SITE_URL}`);
      }
      return;
    }
    if (run.status !== 0 && run.stderr) {
      console.error(`[citationproof] python engine skipped (${run.stderr.trim().slice(0, 120)}), using Node engine.`);
    }
  }

  const res = await runBuiltInNodeCheck(absFile, { online, profile });
  console.log(JSON.stringify(res, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
