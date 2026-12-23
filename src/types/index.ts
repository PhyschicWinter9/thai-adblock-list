/**
 * Configuration for the main generator
 */
export interface GeneratorConfig {
  /** Source file containing the adblock rules */
  sourceFile: string;
  /** Output directory for generated files */
  outputDir: string;
  /** Version of the generated lists */
  version: string;
  /** Homepage URL for the project */
  homepage: string;
  /** Expiration time in days */
  expires: string;
  /** Enable/disable specific adblockers */
  enabledAdblockers: Record<string, boolean>;
  /** Generate domain list */
  generateDomainList: boolean;
  /** Largest share of published rules that may disappear without approval */
  maxRuleLossPercent: number;
  /** Largest share of source rules an engine's list may leave out */
  maxSkippedPercent: number;
  /** File listing approved bulk removals */
  approvalFile: string;
}

/**
 * Returns why an engine cannot use a rule, or null when it can
 */
export type EngineCheck = (rule: string) => string | null;

export interface EngineChecks {
  uBlockOrigin: EngineCheck;
  adBlockPlus: EngineCheck;
  adGuard: EngineCheck;
}

/**
 * Configuration for a specific adblock extension
 */
export interface AdblockConfig {
  /** Name of the extension/software */
  extensionName: string;
  /** Title for the filter list */
  title: string;
  /** Description of the filter list */
  description: string;
  /** Additional header content */
  additionalHeader?: string;
}

/**
 * Error types for the generator
 */
export class AdblockGeneratorError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'AdblockGeneratorError';
  }
}

/**
 * Validation result interface
 */
export interface ValidationResult {
  validRules: string[];
  errors: string[];
  warnings: string[];
}

/**
 * Generation result interface
 */
export interface GenerationResult {
  fileName: string;
  content: string;
}

/**
 * Available adblock configurations type
 */
export type AdblockConfigs = Record<string, AdblockConfig>;