import "server-only";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { todayISO } from "../dates";
import type { Database, Tables } from "../types";
import { buildSeed } from "./seed";
import type { DataStore } from "./store";

// Sample-data store: held in memory, written to .data/db.json once something is saved.
// An untouched data set is re-generated when the date changes so it never goes stale.

const FILE = path.join(process.cwd(), ".data", "db.json");

type State = { seededOn: string; dirty: boolean; db: Database };
const globalState = globalThis as typeof globalThis & { __rajhans?: Promise<State>; __rajhansWrite?: Promise<void> };

function fresh(): State {
  const today = todayISO();
  return { seededOn: today, dirty: false, db: buildSeed(today) };
}

async function load(): Promise<State> {
  try {
    const saved = JSON.parse(await readFile(FILE, "utf8")) as State;
    if (saved?.db?.orders) return saved;
  } catch {
    // no saved data yet
  }
  return fresh();
}

async function state(): Promise<State> {
  globalState.__rajhans ??= load();
  let current = await globalState.__rajhans;
  if (!current.dirty && current.seededOn !== todayISO()) {
    current = fresh();
    globalState.__rajhans = Promise.resolve(current);
  }
  return current;
}

function persist(current: State): Promise<void> {
  current.dirty = true;
  globalState.__rajhansWrite = (globalState.__rajhansWrite ?? Promise.resolve()).then(async () => {
    try {
      await mkdir(path.dirname(FILE), { recursive: true });
      await writeFile(`${FILE}.tmp`, JSON.stringify(current));
      await rename(`${FILE}.tmp`, FILE);
    } catch (error) {
      // Read-only hosts (serverless) keep the change in memory only.
      console.warn("Sample data could not be written to disk:", (error as Error).message);
    }
  });
  return globalState.__rajhansWrite;
}

function rows<K extends keyof Tables>(db: Database, table: K): Tables[K][] {
  return db[table] as Tables[K][];
}

export const localStore: DataStore = {
  async list(table) {
    return structuredClone(rows((await state()).db, table));
  },
  async get(table, id) {
    const row = rows((await state()).db, table).find((r) => r.id === id);
    return row ? structuredClone(row) : null;
  },
  async insert(table, row) {
    const current = await state();
    const list = rows(current.db, table);
    if (list.some((r) => r.id === row.id)) throw new Error(`${row.id} already exists`);
    list.push(structuredClone(row));
    await persist(current);
    return row;
  },
  async update(table, id, patch) {
    const current = await state();
    const list = rows(current.db, table);
    const index = list.findIndex((r) => r.id === id);
    if (index < 0) throw new Error(`${id} was not found`);
    list[index] = { ...list[index], ...structuredClone(patch) };
    await persist(current);
    return structuredClone(list[index]);
  },
  async reset() {
    // Removing the saved file puts the store back to untouched sample data.
    globalState.__rajhans = Promise.resolve(fresh());
    globalState.__rajhansWrite = (globalState.__rajhansWrite ?? Promise.resolve()).then(() => rm(FILE, { force: true }).catch(() => {}));
    await globalState.__rajhansWrite;
  },
};
