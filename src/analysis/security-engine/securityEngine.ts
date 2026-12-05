import type { ModuleNode, SecurityFinding, SecuritySeverity } from '../types';

interface SecurityRule {
  ruleId: string;
  severity: SecuritySeverity;
  category: SecurityFinding['category'];
  pattern: RegExp;
  explanation: string;
  remediation: string;
  languages?: string[];
}

const LINE_RULES: SecurityRule[] = [
  {
    ruleId: 'SEC-SECRET-AWS',
    severity: 'critical',
    category: 'hardcoded-secret',
    pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
    explanation: 'Potential AWS Access Key ID embedded directly in source code.',
    remediation: 'Move credentials to environment variables or a secrets manager and rotate exposed keys.',
  },
  {
    ruleId: 'SEC-SECRET-GITHUB',
    severity: 'critical',
    category: 'hardcoded-secret',
    pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b/,
    explanation: 'Potential GitHub Personal Access Token detected in source.',
    remediation: 'Revoke this token immediately and inject tokens via runtime secrets.',
  },
  {
    ruleId: 'SEC-SECRET-PRIVKEY',
    severity: 'critical',
    category: 'hardcoded-secret',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
    explanation: 'Private cryptographic key literal committed inside repository source.',
    remediation: 'Remove the private key from source control and rotate the certificate/keypair.',
  },
  {
    ruleId: 'SEC-SECRET-GENERIC',
    severity: 'high',
    category: 'hardcoded-secret',
    pattern:
      /\b(?:api_?key|secret_?key|jwt_?secret|auth_?token|db_?password|password)\b\s*[:=]\s*['"][A-Za-z0-9_\-./+=]{12,}['"]/i,
    explanation: 'Hardcoded secret or credential string literal assigned to sensitive key.',
    remediation: 'Read credentials from environment configuration instead of hardcoding literals.',
  },
  {
    ruleId: 'SEC-SINK-EVAL',
    severity: 'high',
    category: 'dangerous-sink',
    pattern: /\b(?:eval|exec)\s*\(|new\s+Function\s*\(/,
    explanation: 'Dynamic code evaluation (`eval`/`exec`/`new Function`) enables arbitrary code execution if reached by untrusted input.',
    remediation: 'Replace dynamic evaluation with explicit parsers, JSON.parse, or safe lookup tables.',
  },
  {
    ruleId: 'SEC-SINK-XSS',
    severity: 'medium',
    category: 'dangerous-sink',
    pattern: /\.innerHTML\s*=|dangerouslySetInnerHTML/,
    explanation: 'Direct HTML DOM injection can introduce Cross-Site Scripting (XSS) if content is unsanitized.',
    remediation: 'Use safe text bindings or sanitize HTML strictly with DOMPurify before rendering.',
  },
  {
    ruleId: 'SEC-SINK-SHELL',
    severity: 'high',
    category: 'dangerous-sink',
    pattern: /subprocess\.[A-Za-z_]+\([^)]*shell\s*=\s*True|os\.system\s*\(|child_process\.exec\s*\(/,
    explanation: 'Shell command execution with shell=True or raw command strings risks OS command injection.',
    remediation: 'Use argument arrays (`execFile`, `subprocess.run([...], shell=False)`) with validated inputs.',
  },
  {
    ruleId: 'SEC-DESER-PICKLE-YAML',
    severity: 'high',
    category: 'insecure-deserialization',
    pattern: /\bpickle\.loads?\s*\(|\byaml\.load\s*\(/,
    explanation: 'Unsafe deserialization (`pickle.load` or `yaml.load` without SafeLoader) can execute arbitrary Python objects.',
    remediation: 'Use `yaml.safe_load` or JSON/MessagePack schemas for untrusted payloads.',
  },
  {
    ruleId: 'SEC-SQLI-INTERP',
    severity: 'high',
    category: 'sql-injection',
    pattern:
      /(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[\s\S]{0,60}(?:\$\{[^}]+\}|f['"]|%s|\+\s*[A-Za-z_]\w*)/i,
    explanation: 'SQL query appears to concatenate or interpolate variables directly into a query string.',
    remediation: 'Use parameterized queries or prepared statements provided by your database driver.',
  },
  {
    ruleId: 'SEC-CRYPTO-WEAK',
    severity: 'medium',
    category: 'weak-crypto',
    pattern: /createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)|hashlib\.(?:md5|sha1)\s*\(/i,
    explanation: 'Legacy MD5/SHA-1 hash functions are vulnerable to collision attacks and unsuitable for security/passwords.',
    remediation: 'Use SHA-256/SHA-512 for integrity checks or Argon2/bcrypt/scrypt for password hashing.',
  },
  {
    ruleId: 'SEC-CONFIG-TLS',
    severity: 'medium',
    category: 'unsafe-config',
    pattern: /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]0['"]/,
    explanation: 'TLS certificate verification is explicitly disabled, exposing connections to MitM interception.',
    remediation: 'Restore strict TLS certificate validation in production environments.',
  },
  {
    ruleId: 'SEC-CONFIG-DEBUG',
    severity: 'low',
    category: 'unsafe-config',
    pattern: /^\s*DEBUG\s*=\s*True\b/,
    explanation: 'Debug mode enabled in configuration can expose stack traces and internal environment state.',
    remediation: 'Bind debug flags to environment variables defaulting to False.',
  },
];

const PACKAGE_ADVISORIES: Array<{
  pkg: string;
  minSafeMajor: number;
  minSafeMinor: number;
  minSafePatch: number;
  note: string;
}> = [
  {
    pkg: 'lodash',
    minSafeMajor: 4,
    minSafeMinor: 17,
    minSafePatch: 21,
    note: 'lodash < 4.17.21 has known prototype pollution and ReDoS advisories.',
  },
  {
    pkg: 'minimist',
    minSafeMajor: 1,
    minSafeMinor: 2,
    minSafePatch: 6,
    note: 'minimist < 1.2.6 is affected by prototype pollution advisories.',
  },
  {
    pkg: 'axios',
    minSafeMajor: 1,
    minSafeMinor: 6,
    minSafePatch: 0,
    note: 'axios < 1.6.0 has SSRF / XSRF handling advisories.',
  },
  {
    pkg: 'pyyaml',
    minSafeMajor: 5,
    minSafeMinor: 4,
    minSafePatch: 0,
    note: 'PyYAML < 5.4 has arbitrary code execution issues via FullLoader.',
  },
  {
    pkg: 'django',
    minSafeMajor: 4,
    minSafeMinor: 2,
    minSafePatch: 0,
    note: 'Django < 4.2 may lack active security patches.',
  },
  {
    pkg: 'flask',
    minSafeMajor: 2,
    minSafeMinor: 2,
    minSafePatch: 5,
    note: 'Flask < 2.2.5 has session cookie Vary header advisories.',
  },
];

function isSemverBelow(
  versionStr: string,
  minMaj: number,
  minMin: number,
  minPatch: number,
): boolean {
  const m = versionStr.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return false;
  const maj = Number(m[1]);
  const min = Number(m[2]);
  const pat = Number(m[3] || 0);
  if (maj !== minMaj) return maj < minMaj;
  if (min !== minMin) return min < minMin;
  return pat < minPatch;
}

export function scanSecurityFindings(nodes: ModuleNode[]): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  let seq = 1;

  for (const node of nodes) {
    const base = node.name.toLowerCase();

    // Check dependency manifests
    if (base === 'package.json') {
      try {
        const pkg = JSON.parse(node.content) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
        for (const [dep, ver] of Object.entries(deps)) {
          const adv = PACKAGE_ADVISORIES.find((a) => a.pkg === dep.toLowerCase());
          if (adv && isSemverBelow(ver, adv.minSafeMajor, adv.minSafeMinor, adv.minSafePatch)) {
            findings.push({
              id: `sec-${seq++}`,
              ruleId: 'SEC-DEP-OUTDATED',
              severity: 'medium',
              category: 'vulnerable-dependency',
              filePath: node.id,
              line: 1,
              evidence: `"${dep}": "${ver}"`,
              explanation: adv.note,
              remediation: `Upgrade ${dep} to >= ${adv.minSafeMajor}.${adv.minSafeMinor}.${adv.minSafePatch}.`,
            });
          }
        }
      } catch {
        // Ignore invalid JSON
      }
      continue;
    }

    if (base === 'requirements.txt') {
      const lines = node.content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const m = line.trim().match(/^([A-Za-z0-9_-]+)==([0-9.]+)/);
        if (!m) return;
        const adv = PACKAGE_ADVISORIES.find((a) => a.pkg === m[1].toLowerCase());
        if (adv && isSemverBelow(m[2], adv.minSafeMajor, adv.minSafeMinor, adv.minSafePatch)) {
          findings.push({
            id: `sec-${seq++}`,
            ruleId: 'SEC-DEP-OUTDATED',
            severity: 'medium',
            category: 'vulnerable-dependency',
            filePath: node.id,
            line: idx + 1,
            evidence: line.trim(),
            explanation: adv.note,
            remediation: `Upgrade ${m[1]} to >= ${adv.minSafeMajor}.${adv.minSafeMinor}.${adv.minSafePatch}.`,
          });
        }
      });
      continue;
    }

    if (node.analysisCapability === 'inventory-only') continue;

    const lines = node.content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const trimmed = lineText.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) continue;

      for (const rule of LINE_RULES) {
        if (rule.pattern.test(lineText)) {
          findings.push({
            id: `sec-${seq++}`,
            ruleId: rule.ruleId,
            severity: rule.severity,
            category: rule.category,
            filePath: node.id,
            line: i + 1,
            evidence: trimmed.slice(0, 120),
            explanation: rule.explanation,
            remediation: rule.remediation,
          });
          break; // Max 1 finding per line to reduce noise
        }
      }
    }
  }

  const sevRank: Record<SecuritySeverity, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  return findings.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);
}
