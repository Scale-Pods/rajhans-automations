import "server-only";
import type { Database, Tables } from "../types";

// The only contract the application knows about. To move to Supabase, write one
// more implementation of this interface and return it from ./index.ts.
export interface DataStore {
  list<K extends keyof Tables>(table: K): Promise<Tables[K][]>;
  get<K extends keyof Tables>(table: K, id: string): Promise<Tables[K] | null>;
  insert<K extends keyof Tables>(table: K, row: Tables[K]): Promise<Tables[K]>;
  update<K extends keyof Tables>(table: K, id: string, patch: Partial<Tables[K]>): Promise<Tables[K]>;
  /** Restore the sample data set (local store only). */
  reset?(): Promise<void>;
}

export type Snapshot = Database;
