import { AdblockConfig } from '../types/index.js';

export const uBlockOriginConfig: AdblockConfig = {
  // Basic information
  extensionName: 'uBlock Origin',
  title: 'Thai Adblock List for uBlock Origin',
  description: 'Comprehensive adblock list for Thai websites optimized for uBlock Origin',
  
  // Additional header content specific to uBlock Origin
  additionalHeader: `! This list is optimized for uBlock Origin
! uBlock Origin supports advanced syntax and network filtering
! For best results, use with uBlock Origin v1.40.0 or later`,
};
