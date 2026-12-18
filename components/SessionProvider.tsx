"use client";

import { createContext, useContext } from "react";
import type { VehicleType } from "@/lib/session";

type Value = { name: string; vehicleType: VehicleType | null };

// The signed-in rider's first name and vehicle, loaded once by the app layout so the tabs
// never wait on them when you switch between them.
const SessionContext = createContext<Value>({ name: "", vehicleType: null });

export function SessionProvider({
  name,
  vehicleType,
  children,
}: Value & { children: React.ReactNode }) {
  return <SessionContext.Provider value={{ name, vehicleType }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}

export function useFirstName() {
  return useContext(SessionContext).name;
}
