"use client";

import { createContext, useContext, type ReactNode } from "react";
import { can, canSee, ROLES, type Action, type Module, type SessionUser } from "@/lib/auth/roles";

type App = { user: SessionUser; today: string; assistantReady: boolean };

const Context = createContext<App | null>(null);

export function AppProvider({ value, children }: { value: App; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp() {
  const app = useContext(Context);
  if (!app) throw new Error("useApp must be used inside the portal");
  const { role } = app.user;
  return {
    ...app,
    can: (action: Action) => can(role, action),
    canSee: (module: Module) => canSee(role, module),
    prices: ROLES[role].prices,
  };
}
