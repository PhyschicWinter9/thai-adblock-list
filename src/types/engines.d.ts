// Minimal typings for the untyped filtering engines used by validation and tests.
declare module '@gorhill/ubo-core' {
  export class StaticNetFilteringEngine {
    static create(): Promise<StaticNetFilteringEngine>;
    useLists(lists: { name: string; raw: string }[]): Promise<void>;
    /** 0 = no match, 1 = blocked, 2 = allowed */
    matchRequest(request: { originURL: string; url: string; type: string }): number;
  }
}

declare module '@gorhill/ubo-core/js/static-filtering-parser.js' {
  export class AstFilterParser {
    constructor(options?: { nativeCssHas?: boolean });
    parse(raw: string): void;
    isFilter(): boolean;
    isCosmeticFilter(): boolean;
    hasError(): boolean;
    result: { compiled?: string };
  }
}

declare module 'adblockpluscore/lib/filterClasses.js' {
  export class Filter {
    static fromText(text: string): Filter;
    static normalize(text: string): string;
    text: string;
    type: string;
    reason?: string;
  }
}

declare module 'adblockpluscore/lib/matcher.js' {
  import type { Filter } from 'adblockpluscore/lib/filterClasses.js';
  export class CombinedMatcher {
    add(filter: Filter): void;
    match(url: unknown, typeMask: number, documentHostname: string): Filter | null;
  }
}

declare module 'adblockpluscore/lib/url.js' {
  export function parseURL(url: string): unknown;
}

declare module 'adblockpluscore/lib/contentTypes.js' {
  export const contentTypes: Record<string, number>;
}
