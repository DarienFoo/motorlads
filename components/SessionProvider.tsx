"use client";

import { createContext, useContext } from "react";

// The signed-in rider's first name, loaded once by the app layout so the tabs
// never wait on it when you switch between them.
const NameContext = createContext("");

export function SessionProvider({ name, children }: { name: string; children: React.ReactNode }) {
  return <NameContext.Provider value={name}>{children}</NameContext.Provider>;
}

export function useFirstName() {
  return useContext(NameContext);
}
