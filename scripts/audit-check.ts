import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

interface AllowlistEntry {
  id?: string;
  package?: string;
  severity?: string;
  cve?: string;
  reason: string;
  expires?: string;
  reviewedBy?: string;
}

interface AuditAllowlistFile {
  description?: string;
  lastUpdated?: string;
  allowlist: AllowlistEntry[];
}

interface VulnerabilityFinding {
  name: string;
  severity: string;
  isDirect: boolean;
  via: Array<string | { name: string; title: string; url: string; severity: string; range: string }>;
  effects: string[];
  range: string;
  nodes: string[];
  fixAvailable: boolean | object;
}

interface AuditReport {
  auditReportVersion: number;
  vulnerabilities: Record<string, VulnerabilityFinding>;
  metadata: {
    vulnerabilities: {
      info: number;
      low: number;
      moderate: number;
      high: number;
      critical: number;
      total: number;
    };
    dependencies?: {
      prod?: number;
      dev?: number;
      optional?: number;
      peer?: number;
      total?: number;
    };
  };
}

function loadAllowlist(): AuditAllowlistFile {
  const allowlistPath = path.join(process.cwd(), "audit-allowlist.json");
  if (!fs.existsSync(allowlistPath)) {
    return { allowlist: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(allowlistPath, "utf-8"));
  } catch (err: any) {
    console.warn("⚠️ Warning: Failed to parse audit-allowlist.json:", err.message);
    return { allowlist: [] };
  }
}

function runNpmAudit(): AuditReport {
  try {
    // npm audit returns exit code 1 if vulnerabilities exist
    const output = execSync("npm audit --json", {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 10 * 1024 * 1024,
    });
    return JSON.parse(output);
  } catch (error: any) {
    if (error.stdout) {
      try {
        return JSON.parse(error.stdout.toString());
      } catch {
        throw new Error("Failed to parse npm audit JSON output");
      }
    }
    throw error;
  }
}

function main() {
  console.log("🔒 Running SafeSteps Dependency Security Audit...");

  const allowlistData = loadAllowlist();
  const allowlist = allowlistData.allowlist || [];
  const now = new Date();

  let auditData: AuditReport;
  try {
    auditData = runNpmAudit();
  } catch (err: any) {
    console.error("❌ Failed to execute npm audit:", err.message);
    process.exit(1);
  }

  const { high, critical, total } = auditData.metadata.vulnerabilities;
  console.log(`• Total dependencies audited: ${auditData.metadata.dependencies?.total || "N/A"}`);
  console.log(`• Vulnerabilities detected: ${total} (Critical: ${critical}, High: ${high})`);

  if (high === 0 && critical === 0) {
    console.log("✅ Security audit clean: 0 High or Critical vulnerabilities detected.");
    process.exit(0);
  }

  const blockingVulnerabilities: Array<{
    package: string;
    severity: string;
    advisoryId?: string;
    title?: string;
    url?: string;
  }> = [];

  const toleratedVulnerabilities: Array<{
    package: string;
    severity: string;
    reason: string;
  }> = [];

  for (const [pkgName, vuln] of Object.entries(auditData.vulnerabilities)) {
    const sev = vuln.severity?.toLowerCase();
    if (sev === "high" || sev === "critical") {
      // Extract advisory information from 'via'
      const advisoryItems = vuln.via.filter((v): v is { name: string; title: string; url: string; severity: string; range: string } => typeof v !== "string");
      const advisoryId = advisoryItems[0]?.url ? advisoryItems[0].url.split("/").pop() : undefined;
      const title = advisoryItems[0]?.title || "Unknown advisory";
      const url = advisoryItems[0]?.url || "";

      // Check allowlist
      const matchedAllowlist = allowlist.find((entry) => {
        const matchesPkg = entry.package?.toLowerCase() === pkgName.toLowerCase();
        const matchesId = entry.id && advisoryId && entry.id.toLowerCase() === advisoryId.toLowerCase();
        return matchesPkg || matchesId;
      });

      if (matchedAllowlist) {
        // Verify expiration
        if (matchedAllowlist.expires && new Date(matchedAllowlist.expires) < now) {
          console.warn(`⚠️ Allowlist entry for '${pkgName}' expired on ${matchedAllowlist.expires}!`);
          blockingVulnerabilities.push({ package: pkgName, severity: sev, advisoryId, title, url });
        } else {
          toleratedVulnerabilities.push({ package: pkgName, severity: sev, reason: matchedAllowlist.reason });
        }
      } else {
        blockingVulnerabilities.push({ package: pkgName, severity: sev, advisoryId, title, url });
      }
    }
  }

  if (toleratedVulnerabilities.length > 0) {
    console.log(`\nℹ️ Tolerated under audit-allowlist.json (${toleratedVulnerabilities.length} items):`);
    for (const t of toleratedVulnerabilities) {
      console.log(`  - [${t.severity.toUpperCase()}] ${t.package}: ${t.reason}`);
    }
  }

  if (blockingVulnerabilities.length > 0) {
    console.error(`\n❌ SECURITY AUDIT FAILED: ${blockingVulnerabilities.length} unallowlisted High/Critical vulnerability(ies) found:`);
    for (const b of blockingVulnerabilities) {
      console.error(`  - [${b.severity.toUpperCase()}] ${b.package}: ${b.title} (${b.url || b.advisoryId || "N/A"})`);
    }
    console.error("\nIf an issue cannot be patched upstream immediately and is proven benign in production, add it to audit-allowlist.json with clinical/security justification and expiration date.");
    process.exit(1);
  }

  console.log("✅ Security audit check passed (all detected high/critical items tolerated by allowlist).");
  process.exit(0);
}

main();
