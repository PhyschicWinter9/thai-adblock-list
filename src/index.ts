import * as fs from 'fs';
import * as path from 'path';
import { AdblockGenerator } from './lib/generator.js';
import { uBlockOriginConfig } from './configs/ublockOrigin.js';
import { adBlockPlusConfig } from './configs/adBlockPlus.js';
import { adGuardConfig } from './configs/adGuard.js';
import { 
  GeneratorConfig, 
  AdblockConfigs, 
  AdblockGeneratorError,
  EngineChecks,
  GenerationResult 
} from './types/index.js';
import { LEGACY_FILE, publishFiles, recover } from './lib/publish.js';
import { reviewRules } from './lib/quality.js';
import { createLogger } from './lib/utils.js';
import { checkRuleLoss, loadEngineChecks, parseList, validateOutput } from './lib/validation.js';

// Initialize logger
const logger = createLogger('Main');

// Main Configuration
const config: GeneratorConfig = {
  // Source file containing the rules
  sourceFile: 'adblock-filters-list/adblock-filters-list.txt',
  
  // Output directory
  outputDir: 'subscription',
  
  // Global settings
  version: '1.3',
  homepage: 'https://github.com/PhyschicWinter9/thai-adblock-list',
  expires: '1', // Days
  
  // Enable/disable specific adblockers
  enabledAdblockers: {
    uBlockOrigin: true,
    adBlockPlus: true,
    adGuard: true
  },
  
  // Generate domain list
  generateDomainList: true,

  // Safety limits, in percent
  maxRuleLossPercent: 10,
  maxSkippedPercent: 10,
  approvalFile: 'adblock-filters-list/approved-removals.json'
};

// Available adblock configurations
const adblockConfigs: AdblockConfigs = {
  uBlockOrigin: uBlockOriginConfig,
  adBlockPlus: adBlockPlusConfig,
  adGuard: adGuardConfig
};

const listFileName = (name: string): string => `thai-adblock-list-${name.toLowerCase()}.txt`;

/**
 * Compare the source with the last published rules
 */
function guardRuleLoss(rules: string[]): void {
  // CI compares with the published branch, because a pull request may also change the output files.
  const baselineFile =
    process.env['RULE_BASELINE_FILE'] ?? path.join(config.outputDir, listFileName('uBlockOrigin'));
  if (!fs.existsSync(baselineFile)) {
    if (process.env['ALLOW_NO_BASELINE'] === '1') {
      logger.warn('⚠️  Rule-loss guard skipped: ALLOW_NO_BASELINE=1');
      return;
    }
    throw new AdblockGeneratorError(
      `No published list to compare with: ${baselineFile}. Restore it from Git, or set ALLOW_NO_BASELINE=1 for a first generation.`,
      'NO_BASELINE'
    );
  }

  const approvals: unknown = fs.existsSync(config.approvalFile)
    ? JSON.parse(fs.readFileSync(config.approvalFile, 'utf8'))
    : [];
  const { removed, approvedBecause } = checkRuleLoss(
    parseList(fs.readFileSync(baselineFile, 'utf8')),
    rules,
    config.maxRuleLossPercent,
    approvals
  );
  logger.info(
    `🛡️  Rules removed since last publication: ${removed}${approvedBecause ? ` (approved: ${approvedBecause})` : ''}`
  );
}

/**
 * Build and check every output in memory
 */
function buildOutputs(generator: AdblockGenerator, rules: string[], checks: EngineChecks): GenerationResult[] {
  const results: GenerationResult[] = [];
  for (const [name, enabled] of Object.entries(config.enabledAdblockers)) {
    const adblockConfig = adblockConfigs[name];
    if (!enabled || !adblockConfig) continue; // validateConfiguration() rejects enabled lists without a config
    const check = checks[name as keyof EngineChecks];
    const result = generator.buildAdblockList(rules, adblockConfig, listFileName(name), check);
    validateOutput(result.fileName, result.content, check, rules, config.maxSkippedPercent);
    results.push(result);
    // The old URL gets the plainest syntax, because its subscribers may use any adblocker.
    if (name === 'adBlockPlus') results.push({ ...result, fileName: LEGACY_FILE });
  }
  if (config.generateDomainList) results.push(generator.buildDomainList(rules, 'domains.txt'));
  return results;
}

/**
 * Main function to orchestrate the generation process
 */
async function main(checkOnly = process.argv.includes('--check')): Promise<void> {
  try {
    logger.info('🚀 Starting Thai Adblock List Generator...');
    
    // Undo an interrupted publish first, so the rule-loss guard compares with a complete list
    if (!checkOnly && recover(config.outputDir)) {
      logger.warn('⚠️  Restored the previous lists after an interrupted run');
    }
    validateConfiguration();
    
    const generator = new AdblockGenerator(config);
    const checks = await loadEngineChecks();
    const rules = generator.loadRules(config.sourceFile, checks);
    guardRuleLoss(rules);
    
    // Nothing is written until every output has been built and checked
    const results = buildOutputs(generator, rules, checks);
    printGenerationSummary(results);
    if (checkOnly) {
      // Hints for the maintainer. They never fail the check or change a rule.
      const lines = fs.readFileSync(config.sourceFile, 'utf8').split(/\r\n?|\n/);
      for (const { level, line, message, rule } of reviewRules(lines, checks.adBlockPlus)) {
        logger.info(`${level} line ${line}: ${message}: ${rule.slice(0, 120)}`);
      }
      logger.info('✅ Check passed, nothing was written');
      return;
    }
    publishFiles(config.outputDir, new Map(results.map(({ fileName, content }) => [fileName, content])));
    logger.info('🎉 Thai Adblock List generation completed!');
    
  } catch (error) {
    logger.error('💥 Fatal error during generation:');
    if (error instanceof AdblockGeneratorError) {
      logger.error(`Code: ${error.code}`);
      logger.error(`Message: ${error.message}`);
      if (error.details) {
        logger.error(`Details: ${JSON.stringify(error.details, null, 2)}`);
      }
    } else {
      logger.error(`${error}`);
    }
    process.exit(1);
  }
}

/**
 * Validate the main configuration
 */
function validateConfiguration(): void {
  // Check if source file exists
  if (!fs.existsSync(config.sourceFile)) {
    throw new AdblockGeneratorError(
      `Source file not found: ${config.sourceFile}`,
      'SOURCE_FILE_NOT_FOUND',
      { sourceFile: config.sourceFile }
    );
  }
  
  // Check if at least one adblock is enabled
  const enabledCount = Object.values(config.enabledAdblockers)
    .filter(Boolean).length;
  
  if (enabledCount === 0 && !config.generateDomainList) {
    throw new AdblockGeneratorError(
      'No adblockers enabled and domain list generation disabled',
      'NO_OUTPUTS_ENABLED'
    );
  }
  
  // Validate adblock configurations
  for (const [name, enabled] of Object.entries(config.enabledAdblockers)) {
    if (enabled && !adblockConfigs[name]) {
      throw new AdblockGeneratorError(
        `Adblock configuration missing for enabled adblock: ${name}`,
        'MISSING_ADBLOCK_CONFIG',
        { adblockName: name }
      );
    }
  }
  
  logger.info('✅ Configuration validation passed');
}

/**
 * Print generation summary
 */
function printGenerationSummary(results: GenerationResult[]): void {
  if (results.length === 0) {
    logger.warn('⚠️  No files were generated');
    return;
  }
  
  logger.info('\n📊 Generation Summary:');
  logger.info('═'.repeat(50));
  
  let totalOriginalRules = 0;
  let totalProcessedRules = 0;
  
  for (const result of results) {
    const efficiency = ((result.rulesProcessed / result.originalRulesCount) * 100).toFixed(1);
    
    logger.info(`📄 ${result.fileName}`);
    logger.info(`   Original rules: ${result.originalRulesCount.toLocaleString()}`);
    logger.info(`   Processed rules: ${result.rulesProcessed.toLocaleString()}`);
    logger.info(`   Efficiency: ${efficiency}%`);
    logger.info(`   Comments: ${result.statistics.comments}`);
    logger.info(`   Network filters: ${result.statistics.networkFilters}`);
    logger.info(`   Element hiding: ${result.statistics.elementHiding}`);
    logger.info(`   Exceptions: ${result.statistics.exceptions}`);
    logger.info('');
    
    totalOriginalRules = Math.max(totalOriginalRules, result.originalRulesCount);
    totalProcessedRules += result.rulesProcessed;
  }
  
  logger.info(`📈 Total files generated: ${results.length}`);
  logger.info(`📊 Total rules processed: ${totalProcessedRules.toLocaleString()}`);
  logger.info('═'.repeat(50));
}

/**
 * Handle uncaught errors
 */
process.on('uncaughtException', (error) => {
  logger.error('💥 Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Run the generator
if (require.main === module) {
  main().catch((error) => {
    logger.error('💥 Main process error:', error);
    process.exit(1);
  });
}

export { main, config, adblockConfigs };