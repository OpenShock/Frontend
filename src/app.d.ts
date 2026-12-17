/// <reference types="temporal-polyfill/global" />
import type { PageMeta } from '#lib/metadata.js';
import type { TurnstileInstance } from '#lib/types/TurnstileInstance.js';

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    interface PageData {
      meta?: PageMeta;
      /** Set by the server loads of server-rendered pages, see #lib/sidebar/cookie.server.ts. */
      sidebarOpen?: boolean;
    }
    // interface PageState {}
    // interface Platform {}
  }
  declare interface Window {
    turnstile?: TurnstileInstance;
  }
  interface Navigator {
    userAgentData?: {
      mobile?: boolean;
    };
  }
  interface ObjectConstructor {
    hasOwn<T extends object, K extends PropertyKey>(o: T, prop: K): o is T & Record<K, unknown>;
  }
}

export {};
