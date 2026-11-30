/**
 * SafeSteps Secret Leak Scanner Script (scripts/check-secrets.ts)
 *
 * Scans the repository codebase for accidentally committed secrets,
 * unmasked API keys, private certificates, or database credentials.
 * Exits with code 1 if potential secrets are detected in tracked source files.
 */

import fs from "fs";
import path from "path";

// High-confidence patterns for real credentials
const SECRET_PATTERNS: { name: string; regex: RegExp }[] = [
  {
    name: "Google Gemini / Cloud API Key",
    regex: /(?:AIza[0-9A-Za-z-_]{35}|AQ\.[0-9A-Za-z-_]{35,})/,
  },
  {
    name: "Supabase Secret Service Role Key",
    regex: /sb_secret_[0-9A-Za-z-_]{24,}/,
  },
  {
    name: "Groq Cloud API Key",
    regex: /gsk_[0-9A-Za-z]{40,}/,
  },
  {
    name: "Private Key Header",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    name: "AWS Access Key ID",
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
];

// Directories and file types excluded from scanner
const IGNORED_DIRS = new Set([
  ".git",
  ".next",
  "node_modules",
  "dist",
  "out",
  ".gemini",
  "browser_sandbox",
  "browser_evidence",
]);

const IGNORED_FILES = new Set([
  "package-lock.json",
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  "check-secrets.ts", // Ignore scanner pattern definitions
]);

const IGNORED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".svg",
  ".log",
  ".woff",
  ".woff2",
  ".ttf",
]);

interface Finding {
  file: string;
  line: number;
  threatName: string;
  snippet: string;
}

function scanDirectory(dir: string, findings: Finding[]): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      scanDirectory(fullPath, findings);
    } else if (entry.isFile()) {
      if (IGNORED_FILES.has(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (IGNORED_EXTENSIONS.has(ext)) continue;

      scanFile(fullPath, findings);
    }
  }
}

function scanFile(filePath: string, findings: Finding[]): void {
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];

      for (const { name, regex } of SECRET_PATTERNS) {
        if (regex.test(lineText)) {
          // Mask sensitive part of the snippet in report output
          const match = lineText.match(regex);
          const rawSecret = match ? match[0] : "";
          const maskedSecret = rawSecret.length > 8
            ? rawSecret.slice(0, 4) + "..." + rawSecret.slice(-4)
            : "****";
          const safeSnippet = lineText.replace(regex, maskedSecret).trim();

          findings.push({
            file: path.relative(process.cwd(), filePath),
            line: i + 1,
            threatName: name,
            snippet: safeSnippet.slice(0, 100),
          });
        }
      }
    }
  } catch {
    // Skip unreadable / binary files
  }
}

export function runSecretScan(): { clean: boolean; findings: Finding[] } {
  const findings: Finding[] = [];
  const rootDir = process.cwd();
  scanDirectory(rootDir, findings);
  return {
    clean: findings.length === 0,
    findings,
  };
}

// Direct CLI execution
if (process.argv[1]?.endsWith("check-secrets.ts")) {
  console.log("🔍 Scanning SafeSteps codebase for potential credential leaks...");
  const { clean, findings } = runSecretScan();

  if (!clean) {
    console.error(`\n❌ SECURITY ALERT: Found ${findings.length} potential credential leak(s):`);
    for (const f of findings) {
      console.error(`  - [${f.threatName}] ${f.file}:${f.line} -> "${f.snippet}"`);
    }
    process.exit(1);
  } else {
    console.log("✅ Codebase clean: No exposed API keys or private credentials detected in tracked files.");
    process.exit(0);
  }
}
