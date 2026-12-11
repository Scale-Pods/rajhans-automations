import "server-only";
import { localStore } from "./local-store";
import type { DataStore } from "./store";

// Swap point for Supabase: return a Supabase-backed DataStore here.
export const db: DataStore = localStore;
