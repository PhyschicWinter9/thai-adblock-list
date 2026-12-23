import { AdblockConfig } from '../types/index.js';

export const adGuardConfig: AdblockConfig = {
  // Basic information
  extensionName: 'AdGuard',
  title: 'Thai Adblock List for AdGuard',
  description: 'Comprehensive adblock list for Thai websites optimized for AdGuard products',
  
  // Additional header content specific to AdGuard
  additionalHeader: `! This list is optimized for AdGuard products
! AdGuard supports extended syntax and advanced filtering
! Compatible with AdGuard Browser Extension, AdGuard for Windows/Mac/Android/iOS`,
};
