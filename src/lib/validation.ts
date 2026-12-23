import { createHash } from 'node:crypto';
import { Filter } from 'adblockpluscore/lib/filterClasses.js';
import { parse as parseHost } from 'tldts';
import { AdblockGeneratorError, EngineCheck, EngineChecks, ValidationResult } from '../types/index.js';
import { isComment, normalizeRule, ruleHosts } from './utils.js';

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Load each engine's own parser. No single parser is enough: Adblock Plus accepts broken
 * selectors, uBlock Origin accepts empty rule bodies and AdGuard accepts broken regexes.
 */
export async function loadEngineChecks(): Promise<EngineChecks> {
  const { AstFilterParser } = await import('@gorhill/ubo-core/js/static-filtering-parser.js');
  const { CosmeticRule, NetworkRule } = await import('@adguard/tsurlfilter');
  const { RuleParser } = await import('@adguard/agtree');
  const { RawRuleConverter } = await import('@adguard/agtree/converter');
  const parser = new AstFilterParser({ nativeCssHas: true });

  /** uBlock Origin compiles selectors that plain CSS cannot express to JSON. */
  const isProcedural = (rule: string): boolean => {
    parser.parse(rule);
    return parser.isCosmeticFilter() && parser.result.compiled?.startsWith('{') === true;
  };

  return {
    uBlockOrigin: (rule): string | null => {
      parser.parse(rule);
      if (!parser.isFilter() || parser.hasError()) return 'uBlock Origin cannot parse this rule';
      if (rule.startsWith('#') && isProcedural(rule)) {
        return 'uBlock Origin ignores generic procedural rules; add a domain or use plain CSS';
      }
      return null;
    },
    adGuard: (rule): string | null => {
      try {
        for (const converted of RawRuleConverter.convertToAdg(rule).result) {
          if (RuleParser.parse(converted).category === 'Cosmetic') new CosmeticRule(converted, 1);
          else new NetworkRule(converted, 1);
        }
        return null;
      } catch (error) {
        return `AdGuard: ${errorText(error)}`;
      }
    },
    adBlockPlus: (rule): string | null => {
      const filter = Filter.fromText(Filter.normalize(rule));
      if (filter.type === 'invalid') return `Adblock Plus: ${filter.reason ?? 'invalid filter'}`;
      // Adblock Plus accepts these but reads them as something else: a selector or its own snippets
      if (/#@?#(?:\+js\(|\^)|#@?[$%]\??#/.test(rule)) return 'Adblock Plus: scriptlets, HTML and CSS rules are not supported';
      return /#@?#/.test(rule) && isProcedural(rule) ? 'Adblock Plus: selector is not plain CSS' : null;
    },
  };
}

/**
 * Decode a filter list, refusing anything that is not clean UTF-8 text
 */
export function decodeSource(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    throw new AdblockGeneratorError('Source file is not valid UTF-8', 'INVALID_ENCODING', errorText(error));
  }
  // eslint-disable-next-line no-control-regex
  if (/[\0-\x08\x0b\x0c\x0e-\x1f\ufffd]/.test(text)) {
    throw new AdblockGeneratorError('Source file contains binary or corrupted text', 'INVALID_ENCODING');
  }
  return text;
}

function hostError(host: string): string | null {
  const name = host.trim().replace(/^~/, '').replace(/\.\*$/, '.com'); // "site.*" is a valid entity
  if (name.includes('*') || name.startsWith('/')) return null;
  const parsed = parseHost(name);
  if (parsed.isIp) return null;
  if (!parsed.hostname || !(parsed.isIcann || parsed.isPrivate)) return `invalid or unknown domain "${host}"`;
  if (/\.([a-z]+)\.\1$/i.test(name)) return `repeated domain ending in "${host}"`;
  return null;
}

/** Every host a rule depends on, including its domain= limits */
function hostsOf(rule: string): string[] {
  const scoped = /#[@?$%]*#/.test(rule) ? null : /[$,](?:domain|from|to|denyallow)=([^,]+)/.exec(rule);
  return ruleHosts(rule).concat(scoped?.[1]?.split('|') ?? []);
}

function ruleError(rule: string, checks: EngineChecks): string | null {
  if (/^(<{7}|={7}|>{7}|\|{7})(\s|$)/.test(rule)) return 'Git conflict marker';
  if (/^<(!doctype|\?xml|\/?[a-z][a-z0-9]*[\s>])/i.test(rule)) return 'HTML instead of a filter rule';
  if (/^![#+]/.test(rule)) {
    return 'conditions are not supported, because an adblocker that ignores them would apply the rule everywhere';
  }
  if (isComment(rule)) return null;
  if (rule.startsWith('[')) return 'list headers are added by the generator';
  if (/^(?:@@)?[\w-]+(\.[\w-]+)*\^?(\$.*)?$/.test(rule)) return 'unanchored pattern; start it with "||"';
  for (const host of hostsOf(rule)) {
    const error = hostError(host);
    if (error) return error;
  }
  // The source is written in uBlock Origin syntax and must also convert to AdGuard.
  // Adblock Plus supports less, so rules it cannot use are left out of its list instead.
  const error = checks.uBlockOrigin(rule) ?? checks.adGuard(rule);
  if (error) return error;
  // Hiding exceptions need no check: Adblock Plus cannot use the rule they cancel either.
  if (/^@@|[$,]badfilter(?:,|$)/.test(rule) && checks.adBlockPlus(rule)) {
    return 'Adblock Plus cannot use this exception, so its list would block more than the others';
  }
  return null;
}

/**
 * Validate and clean rules
 */
export function validateRules(lines: string[], checks: EngineChecks): ValidationResult {
  const validRules: string[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  lines.forEach((line, index) => {
    const rule = normalizeRule(line);
    if (rule === '') return;
    const error = ruleError(rule, checks);
    if (error) {
      errors.push(`Line ${index + 1}: ${error}: ${rule.slice(0, 120)}`);
      return;
    }
    if (rule.length > 8000) warnings.push(`Line ${index + 1}: Rule is very long (${rule.length} characters)`);
    validRules.push(rule);
  });

  if (errors.length === 0 && validRules.every(isComment)) errors.push('The source contains no filter rules');
  return { validRules, errors, warnings };
}

/**
 * Check a finished list exactly as it would be published
 */
export function validateOutput(
  name: string,
  content: string,
  check: EngineCheck,
  sourceRules: string[],
  maxSkippedPercent: number
): void {
  const rules = parseList(content);
  const source = new Set(sourceRules.filter((rule) => !isComment(rule)));
  const expected = source.size;
  const broken = rules.find((rule) => check(rule) !== null);
  if (broken !== undefined) {
    throw new AdblockGeneratorError(`${name} contains an unusable rule: ${broken}`, 'INVALID_OUTPUT');
  }
  const altered = rules.find((rule) => !source.has(rule));
  if (altered !== undefined) {
    throw new AdblockGeneratorError(`${name} contains a rule that is not in the source: ${altered}`, 'INVALID_OUTPUT');
  }
  if (!content.startsWith('[') || rules.length < expected * (1 - maxSkippedPercent / 100)) {
    throw new AdblockGeneratorError(
      `${name} looks incomplete: ${rules.length} of ${expected} source rules`,
      'INCOMPLETE_OUTPUT'
    );
  }
}

/** Rules of a published list, without header and comments */
export function parseList(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map(normalizeRule)
    .filter((line) => line !== '' && !line.startsWith('[') && !isComment(line));
}

/**
 * Stop when too many published rules disappear, unless that exact removal was approved
 */
export function checkRuleLoss(
  baseline: string[],
  sourceRules: string[],
  maxLossPercent: number,
  approvals: unknown
): { removed: number; approvedBecause?: string } {
  if (baseline.length === 0) {
    throw new AdblockGeneratorError('The published list used for comparison is empty', 'NO_BASELINE');
  }
  const current = new Set(sourceRules);
  const previous = [...new Set(baseline)];
  const removed = previous.filter((rule) => !current.has(rule)).sort();
  const percent = (removed.length / previous.length) * 100;
  if (percent <= maxLossPercent) return { removed: removed.length };

  const digest = createHash('sha256').update(removed.join('\n')).digest('hex');
  const approval = (Array.isArray(approvals) ? approvals : []).find(
    (entry: { digest?: unknown; reason?: unknown } | null) =>
      entry?.digest === digest && typeof entry.reason === 'string' && entry.reason.trim() !== ''
  ) as { reason: string } | undefined;
  if (approval) return { removed: removed.length, approvedBecause: approval.reason };

  throw new AdblockGeneratorError(
    `${removed.length} of ${previous.length} published rules (${percent.toFixed(1)}%) would disappear; the limit is ${maxLossPercent}%.\n` +
      `${removed.slice(0, 10).map((rule) => `  - ${rule.slice(0, 120)}`).join('\n')}\n` +
      'If this is intentional, add this entry with a reason to the approval file:\n' +
      `  { "digest": "${digest}", "reason": "" }`,
    'RULE_LOSS'
  );
}
