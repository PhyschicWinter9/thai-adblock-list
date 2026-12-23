import * as fs from 'fs';
import * as path from 'path';
import {
  GeneratorConfig,
  AdblockConfig,
  EngineCheck,
  EngineChecks,
  GenerationResult,
  AdblockGeneratorError,
} from '../types/index.js';
import { createLogger, extractDomains, isComment, validateFilePath } from './utils.js';
import { decodeSource, validateRules } from './validation.js';

export class AdblockGenerator {
  private readonly logger = createLogger('Generator');
  /** DD-MM-YYYY in UTC, taken once: the same in every time zone and in every file */
  private readonly today = new Date().toISOString().slice(0, 10).split('-').reverse().join('-');
  
  constructor(private readonly config: GeneratorConfig) {
    this.validateConfig(config);
  }

  /**
   * Validate generator configuration
   */
  private validateConfig(config: GeneratorConfig): void {
    if (!config.sourceFile) {
      throw new AdblockGeneratorError(
        'Source file is required',
        'MISSING_SOURCE_FILE'
      );
    }
    
    if (!config.outputDir) {
      throw new AdblockGeneratorError(
        'Output directory is required',
        'MISSING_OUTPUT_DIR'
      );
    }
    
    if (!config.version) {
      throw new AdblockGeneratorError(
        'Version is required',
        'MISSING_VERSION'
      );
    }
  }

  /**
   * Load rules from a file
   */
  public loadRules(filePath: string, checks: EngineChecks): string[] {
    try {
      validateFilePath(filePath);
      
      const fullPath = path.resolve(filePath);
      
      if (!fs.existsSync(fullPath)) {
        throw new AdblockGeneratorError(
          `Source file not found: ${fullPath}`,
          'FILE_NOT_FOUND',
          { filePath: fullPath }
        );
      }
      
      this.logger.info(`Loading rules from: ${fullPath}`);
      
      const lines = decodeSource(fs.readFileSync(fullPath)).split(/\r\n?|\n/);
      const validationResult = validateRules(lines, checks);
      
      if (validationResult.warnings.length > 0) {
        this.logger.warn(`Found ${validationResult.warnings.length} warnings during validation`);
        validationResult.warnings.slice(0, 5).forEach(warning => {
          this.logger.warn(warning);
        });
        if (validationResult.warnings.length > 5) {
          this.logger.warn(`... and ${validationResult.warnings.length - 5} more warnings`);
        }
      }
      
      if (validationResult.errors.length > 0) {
        this.logger.error(`Found ${validationResult.errors.length} errors during validation`);
        validationResult.errors.slice(0, 20).forEach(error => {
          this.logger.error(error);
        });
        throw new AdblockGeneratorError(
          `Nothing was changed. Fix the ${validationResult.errors.length} line(s) listed above in ${filePath}, then run "npm run validate" again.`,
          'VALIDATION_FAILED'
        );
      }
      
      this.logger.info(`Successfully loaded ${validationResult.validRules.filter(rule => !isComment(rule)).length} rules`);
      return validationResult.validRules;
      
    } catch (error) {
      if (error instanceof AdblockGeneratorError) {
        throw error;
      }
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new AdblockGeneratorError(
        `Failed to load rules from ${filePath}: ${errorMessage}`,
        'LOAD_RULES_FAILED',
        { originalError: error, filePath }
      );
    }
  }

  /**
   * Generate header for adblock list
   */
  public generateHeader(adblockConfig: AdblockConfig): string {
    const header = `[${adblockConfig.extensionName}]
! Version: ${this.config.version}-${this.today.replace(/-/g, '')}
! Title: ${adblockConfig.title}
! Last modified: ${this.today}
! Expires: ${this.config.expires} day (update frequency)
! Homepage: ${this.config.homepage}
! Description: ${adblockConfig.description}
!
! This is a list of adservers and trackers that are blocked by default.
!
! This list is maintained by PhyschicWinter9.
! Please report unblocked adservers or other issues here: ${this.config.homepage}/issues
!
${adblockConfig.additionalHeader ?? ''}
!
`;
    return header;
  }

  /**
   * Build an adblock list in source order. A rule is copied as it is, or left out when it is
   * repeated or the engine cannot use it.
   */
  public buildAdblockList(
    rules: string[],
    adblockConfig: AdblockConfig,
    fileName: string,
    check: EngineCheck
  ): GenerationResult {
    const seen = new Set<string>();
    const lines = rules.filter(rule => {
      if (isComment(rule)) return true;
      if (seen.has(rule)) return false;
      seen.add(rule);
      const problem = check(rule);
      if (problem) this.logger.warn(`Left out of ${fileName}: ${rule} (${problem})`);
      return !problem;
    });

    return { fileName, content: `${this.generateHeader(adblockConfig) + lines.join('\n')}\n` };
  }

  /**
   * Build the domain list
   */
  public buildDomainList(rules: string[], fileName: string): GenerationResult {
    const domains = extractDomains(rules);
    const header = `[Domain List]
! Created: ${this.today}
! Homepage: ${this.config.homepage}
! Total domains: ${domains.length}
!
! Inventory of the hosts that the rules start with, including exceptions.
! Do NOT use this file as a DNS or hosts blocklist: it includes normal websites.
!
`;

    return { fileName, content: `${header + domains.join('\n')}\n` };
  }
}
