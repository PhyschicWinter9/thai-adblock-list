import { EngineCheck } from '../types/index.js';
import { isComment, normalizeRule } from './utils.js';

export interface Finding {
  level: 'WARNING' | 'INFO';
  line: number;
  rule: string;
  message: string;
}

interface Cosmetic {
  domains: string[];
  /** Compound selectors and the combinators between them, or null when it cannot be compared safely */
  parts: string[][] | null;
}
interface Network {
  pattern: string;
  types: string[];
  /** Every option that is not a resource type, such as domain= */
  limits: string;
}

const TYPES = /^(?:image|media|script|stylesheet|xmlhttprequest|subdocument|font|websocket|ping|object|other)$/;
/** Class names that describe layout, so they are likely to be on real content too */
const LAYOUT =
  /^(?:(?:sm|md|lg|xl)\\:)?(?:row|container(?:-fluid)?|col(?:-\w+)*|clearfix|(?:[mp][trblxy]?|gap)-[\w.]+|grid(?:-cols-\d+)?|flex(?:-\w+)?|(?:justify|items|overflow|rounded)-\w+|w-full|block|card|widget|sidebar|img-responsive|modal-content|notranslate|page_\w+)$/;

const isSubset = (some: string[], all: string[]): boolean => some.every((item) => all.includes(item));

function parseCosmetic(rule: string): Cosmetic | null {
  const match = /^([^#]*)##(?!\+js|\^)(.+)$/.exec(rule);
  if (!match) return null;
  const selector = match[2] ?? '';
  const domains = match[1] ? match[1].split(',') : [];
  // Selector lists, functions other than :nth-*() and excluded sites are not compared
  if (/,|~/.test(rule) || /:(?!nth-(?:of-type|child)\()/.test(selector.replace(/\\.|\[[^\]]*\]/g, ''))) {
    return { domains, parts: null };
  }
  const chunks = selector.match(/(?:\[[^\]]*\]|\\.|[^\s>+[\\])+|\s*[>+]\s*|\s+/g) ?? [];
  const parts = chunks.map((chunk) =>
    /^\s*[>+]?\s*$/.test(chunk)
      ? [chunk.trim() || ' ']
      : (chunk.match(/\[[^\]]*\]|[.#:]?(?:\\.|[\w-]|\(\w+\))+/g) ?? [])
  );
  return { domains, parts };
}

function parseNetwork(rule: string): Network | null {
  const match = /^(\|\|[^$|]+)(?:\$([^$]+))?$/.exec(rule);
  if (!match) return null;
  const options = match[2]?.split(',') ?? [];
  return {
    pattern: match[1] ?? '',
    types: options.filter((option) => TYPES.test(option)),
    limits: options.filter((option) => !TYPES.test(option)).join(','),
  };
}

function coversNetwork(broad: Network, narrow: Network): boolean {
  if (broad.limits !== '' && broad.limits !== narrow.limits) return false;
  if (/popup|document|important|badfilter|redirect/.test(narrow.limits) && broad.limits !== narrow.limits) return false;
  if (broad.types.length > 0 && (narrow.types.length === 0 || !isSubset(narrow.types, broad.types))) return false;
  // The broad pattern must match the narrow one as text, so "*" is only matched by "*".
  const body = broad.pattern
    .slice(2)
    .replace(/[.+?(){}[\]\\/]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\^/g, '[/?&:=^]');
  return new RegExp(`^\\|\\|(?:[^/^*]+\\.)?${body}`).test(narrow.pattern);
}

function coversCosmetic(broad: Cosmetic, narrow: Cosmetic): boolean {
  const { parts } = narrow;
  if (!broad.parts || !parts) return false;
  const inScope = (site: string): boolean =>
    broad.domains.some((domain) => site === domain || site.endsWith(`.${domain}`));
  if (broad.domains.length > 0 && (narrow.domains.length === 0 || !narrow.domains.every(inScope))) return false;

  const [wanted] = broad.parts;
  if (broad.parts.length === 1 && wanted) {
    // Hiding the element itself, or one it is inside. A "+" sibling is neither.
    return parts.some(
      (part, index) => index % 2 === 0 && isSubset(wanted, part) && !parts.slice(index).some(([sign]) => sign === '+')
    );
  }
  return broad.parts.length === parts.length && broad.parts.every((part, index) => isSubset(part, parts[index] ?? []));
}

function risks(rule: string, cosmetic: Cosmetic | null, network: Network | null): Omit<Finding, 'line' | 'rule'>[] {
  const found: Omit<Finding, 'line' | 'rule'>[] = [];
  const warn = (message: string): number => found.push({ level: 'WARNING', message });
  const info = (message: string): number => found.push({ level: 'INFO', message });

  if (/#\+js\((?:no-window-open-if|nowoif|window\.open-defuser)\)/.test(rule)) {
    warn('blocks every new window the page opens, including downloads and logins');
  }
  if (network?.limits === '' && network.types.length > 0 && /^\|\|[^/*]+\^$/.test(network.pattern)) {
    warn(`blocks all ${network.types.join(' and ')} requests to this host, on every site`);
  }
  const extension = /\/\*(\.\w+)$/.exec(network?.pattern ?? '')?.[1];
  if (extension) warn(`blocks every ${extension} file in this folder, not only ads`);

  if (cosmetic) {
    if (cosmetic.domains.length === 0) warn('applies to every site, because it names no domain');
    const names = (cosmetic.parts ?? []).filter((_, index) => index % 2 === 0).flat();
    const hooks = names.filter((name) => /^[.#[]/.test(name));
    if (cosmetic.parts && hooks.length === 0) {
      warn('has no class, ID or attribute, so any page change can make it hide something else');
    } else if (hooks.length > 0 && hooks.every((name) => name.startsWith('.') && LAYOUT.test(name.slice(1)))) {
      warn('uses only general layout names, which real content may share');
    } else if (names.some((name) => name.startsWith(':nth-'))) {
      info('depends on the position of the element, so a page change can break it');
    }
    if (/\.elementor-element-[0-9a-f]{6,8}\b/.test(rule)) {
      info('uses an ID that Elementor generates, which changes when that block is rebuilt');
    }
  }
  return found;
}

/**
 * Point out rules worth a second look. This only reports: it never rejects, edits or removes a rule.
 */
export function reviewRules(lines: string[], adBlockPlus: EngineCheck): Finding[] {
  const rules = lines
    .map((text, index) => ({ line: index + 1, rule: normalizeRule(text) }))
    .filter(({ rule }) => rule !== '' && !isComment(rule))
    .map((entry) => ({ ...entry, cosmetic: parseCosmetic(entry.rule), network: parseNetwork(entry.rule) }));

  return rules.flatMap((entry, index) => {
    const { line, rule, cosmetic, network } = entry;
    const found = risks(rule, cosmetic, network);
    if (adBlockPlus(rule)) found.push({ level: 'INFO', message: 'is left out of the Adblock Plus list' });
    const covering = rules.find((other, position) => {
      // Of two equal rules, report only the second
      if (other.rule === rule) return position < index;
      if (cosmetic && other.cosmetic) return coversCosmetic(other.cosmetic, cosmetic);
      return network !== null && other.network !== null && coversNetwork(other.network, network);
    });
    if (covering) found.push({ level: 'INFO', message: `already covered by line ${covering.line}: ${covering.rule}` });
    return found.map((finding) => ({ ...finding, line, rule }));
  });
}
