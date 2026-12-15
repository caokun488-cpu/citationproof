#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const SITE_URL = "https://cite.proofguardqa.com";
const SUPPORT_EMAIL = "support@proofguardqa.com";
const DOI_RE = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i;
const DOI_SEARCH_RE = /(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i;

function validDoiSyntax(doi) {
  const cleaned = String(doi || "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").replace(/[.,;)]+$/, "");
  return DOI_RE.test(cleaned);
}

function validIsbn13(raw) {
  const s = String(raw || "").replace(/[\s-]/g, "").toUpperCase();
  if (!/^(978|979)\d{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += parseInt(s[i], 10) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

function parseEntries(raw) {
  const text = String(raw || "").replace(/^\uFEFF/, "").trim();
  if (!text) return [];
  if (/@\w+\s*\{/.test(text)) {
    return text.split(/(?=@\w+\s*\{)/).filter(e => e.trim().startsWith("@")).map((ent, idx) => {
      const dm = ent.match(/doi\s*=\s*(?:\{([^}]*)\}|"([^"]*)")/i);
      const ym = ent.match(/year\s*=\s*(?:\{(\d{4})\}|"(\d{4})"|(\d{4}))/i);
      const tm = ent.match(/title\s*=\s*(?:\{([^}]*)\}|"([^"]*)")/i);
      return {
        uid: `R-${String(idx + 1).padStart(4, "0")}`,
        raw: ent.trim(),
        title: tm ? (tm[1] || tm[2]).trim() : null,
        year: ym ? parseInt(ym[1] || ym[2] || ym[3], 10) : null,
        doi: dm ? (dm[1] || dm[2]).trim() : null
      };
    });
  }
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map((line, idx) => {
    const dm = line.match(DOI_SEARCH_RE);
    const yrs = line.match(/(19\d{2}|20\d{2})/g);
    return {
      uid: `R-${String(idx + 1).padStart(4, "0")}`,
      raw: line,
      title: line,
      year: yrs ? parseInt(yrs[yrs.length - 1], 10) : null,
      doi: dm ? dm[1].replace(/[.,;)]+$/, "") : null
    };
  });
}

async function lookupDoiOnline(doi) {
  const enc = encodeURIComponent(doi);
  try {
    const cr = await fetch(`https://api.crossref.org/works/${enc}?mailto=${encodeURIComponent(SUPPORT_EMAIL)}`);
    if (cr.ok) {
      const j = await cr.json();
      const t = (j.message && j.message.title && j.message.title[0]) || "";
      return { ok: true, source: "Crossref", title: t, retracted: /^RETRACTED:/i.test(t) };
    }
    const oa = await fetch(`https://api.openalex.org/works/https://doi.org/${enc}?mailto=${encodeURIComponent(SUPPORT_EMAIL)}`);
    if (oa.ok) {
      const j = await oa.json();
      return { ok: true, source: "OpenAlex", title: j.title || "", retracted: Boolean(j.is_retracted || j.is_pulled) };
    }
    const hd = await fetch(`https://doi.org/api/handles/${doi}`);
    if (hd.status === 404) return { ok: false, nonexistent: true };
  } catch (_err) {
    return { ok: false, error: true };
  }
  return { ok: false };
}

async function runBuiltInNodeCheck(filePath, opts) {
  const raw = fs.readFileSync(filePath, "utf8");
  const entries = parseEntries(raw);
  const findings = [];
  for (const e of entries) {
    if (e.doi && !validDoiSyntax(e.doi)) {
      findings.push({ uid: e.uid, sev: "ERROR", msg: `Malformed DOI syntax: ${e.doi}` });
    }
    const isbnM = e.raw.match(/ISBN[:\s-]*((?:97[89][\d\s-]{10,16}))/i);
    if (isbnM && !validIsbn13(isbnM[1])) {
      findings.push({ uid: e.uid, sev: "ERROR", msg: `Invalid ISBN-13 checksum: ${isbnM[1]}` });
    }
    if (opts.online && e.doi && validDoiSyntax(e.doi)) {
      const res = await lookupDoiOnline(e.doi);
      if (res.nonexistent) findings.push({ uid: e.uid, sev: "ERROR", msg: `Non-existent DOI (404 across Crossref/OpenAlex/Handle): ${e.doi}` });
      else if (res.retracted) findings.push({ uid: e.uid, sev: "ERROR", msg: `Retracted work detected via ${res.source}: ${e.doi}` });
    }
  }
  return {
    tool: "CitationProof by ProofGuard QA (Node CLI)",
    profile: opts.profile,
    parsed_count: entries.length,
    finding_count: findings.length,
    findings,
    next_step: `For .docx local parsing, auto-DOI recovery & GB/T 7714-2025 / APA 7 / IEEE / BibTeX / RIS export, open ${SITE_URL}`
  };
}

function runSelfTest() {
  const sample = [
    "[1] Devlin J. BERT[C]. 2019. DOI: invalid-doi",
    "[2] Test Book[M]. ISBN: 978-0-306-40615-8",
    "[3] LeCun Y. Deep learning[J]. Nature, 2015. DOI: 10.1038/nature14539"
  ].join("\n");
  const entries = parseEntries(sample);
  if (entries.length !== 3) throw new Error("Expected 3 parsed entries");
  if (validDoiSyntax("invalid-doi")) throw new Error("Invalid DOI should fail");
  if (!validDoiSyntax("10.1038/nature14539")) throw new Error("Valid DOI should pass");
  if (validIsbn13("978-0-306-40615-8")) throw new Error("Invalid ISBN-13 should fail");
  if (!validIsbn13("978-0-306-40615-7")) throw new Error("Valid ISBN-13 should pass");
  console.log("citationproof CLI self-test PASSED.");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    runSelfTest();
    return;
  }
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log([
      "CitationProof by ProofGuard QA — CLI v2.0.0",
      "Usage: citationproof check <file> [--online] [--profile gbt7714-2025|apa7|ieee]",
      `Web & .docx App (0-byte body upload): ${SITE_URL}`
    ].join("\n"));
    return;
  }
  const cmd = args[0];
  const fileArg = args[1];
  if (cmd !== "check" || !fileArg) {
    console.error("Usage: citationproof check <file> [--online] [--profile gbt7714-2025|apa7|ieee]");
    process.exit(1);
  }
  const absFile = path.resolve(fileArg);
  if (!fs.existsSync(absFile)) {
    console.error(`File not found: ${absFile}`);
    process.exit(1);
  }
  const online = args.includes("--online");
  const profIdx = args.indexOf("--profile");
  const profile = profIdx >= 0 && args[profIdx + 1] ? args[profIdx + 1] : "gbt7714-2025";

  const pyEngine = path.resolve(__dirname, "..", "..", "engine", "diagnostic_fixer_core.py");
  if (fs.existsSync(pyEngine)) {
    const pyArgs = [pyEngine, "--file", absFile, "--profile", profile];
    if (online) pyArgs.push("--online");
    const run = spawnSync("python", pyArgs, { encoding: "utf8" });
    if (run.status === 0 && run.stdout.trim()) {
      console.log(run.stdout.trim());
      console.log(`\nFor .docx local parsing & full exports, visit: ${SITE_URL}`);
      return;
    }
  }

  const res = await runBuiltInNodeCheck(absFile, { online, profile });
  console.log(JSON.stringify(res, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
