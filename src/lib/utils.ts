import { AdblockGeneratorError } from '../types/index.js';

/**
 * Host names a rule names directly. A host cut off by "*" is only a prefix, so it is skipped.
 */
export function ruleHosts(rule: string): string[] {
  const cosmetic = /^([^#]*)#[@?$%]*#/.exec(rule);
  if (cosmetic) return cosmetic[1] ? cosmetic[1].split(',') : [];
  const anchored = /^(?:@@)?\|\|([^/^$*|?:]*)(.?)/.exec(rule);
  return anchored && anchored[2] !== '*' ? [anchored[1] ?? ''] : [];
}

/**
 * Extract unique domains from adblock rules
 */
export function extractDomains(rules: string[]): string[] {
  const hosts = rules
    .filter(rule => !isComment(rule))
    .flatMap(ruleHosts)
    .map(host => host.trim().toLowerCase().replace(/\.$/, ''));
  // Skip wildcards, excluded sites (~) and regular expressions (/.../)
  return [...new Set(hosts.filter(host => host !== '' && !/[*~/]/.test(host)))].sort();
}

/**
 * Check if a rule is a comment
 */
export function isComment(rule: string): boolean {
  return rule.trim().startsWith('!');
}

/**
 * Remove the space around a rule. Space inside it can be part of a selector, regex or argument.
 */
export function normalizeRule(rule: string): string {
  return rule.trim();
}

/**
 * Safe file path validation
 */
export function validateFilePath(filePath: string): void {
  if (!filePath || typeof filePath !== 'string') {
    throw new AdblockGeneratorError(
      'Invalid file path provided',
      'INVALID_FILE_PATH',
      { filePath }
    );
  }
  
  // Basic path injection protection
  if (filePath.includes('..') || filePath.includes('~')) {
    throw new AdblockGeneratorError(
      'Potentially unsafe file path',
      'UNSAFE_FILE_PATH',
      { filePath }
    );
  }
}

/**
 * Create a safe logger function
 */
export function createLogger(prefix: string): {
  info: (message: string, ...args: unknown[]) => void;
  warn: (message: string, ...args: unknown[]) => void;
  error: (message: string, ...args: unknown[]) => void;
} {
  return {
    info: (message: string, ...args: unknown[]): void => {
      console.log(`[${new Date().toISOString()}] ${prefix} INFO: ${message}`, ...args);
    },
    warn: (message: string, ...args: unknown[]): void => {
      console.warn(`[${new Date().toISOString()}] ${prefix} WARN: ${message}`, ...args);
    },
    error: (message: string, ...args: unknown[]): void => {
      console.error(`[${new Date().toISOString()}] ${prefix} ERROR: ${message}`, ...args);
    }
  };
}
