import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Member } from "../../shared/types";
import { api } from "./api";

const ME_KEY = "fh_member_id";

interface FamilyContextValue {
  members: Member[];
  me: Member | null;
  setMe(id: number | null): void;
  reloadMembers(): Promise<void>;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [meId, setMeId] = useState<number | null>(() => {
    const raw = localStorage.getItem(ME_KEY);
    return raw ? Number(raw) : null;
  });

  const reloadMembers = useCallback(async () => {
    setMembers(await api.get<Member[]>("/api/members"));
  }, []);

  useEffect(() => {
    void reloadMembers();
  }, [reloadMembers]);

  const setMe = useCallback((id: number | null) => {
    if (id === null) localStorage.removeItem(ME_KEY);
    else localStorage.setItem(ME_KEY, String(id));
    setMeId(id);
  }, []);

  const value = useMemo<FamilyContextValue | null>(() => {
    if (!members) return null;
    const me = members.find((m) => m.id === meId && m.active) ?? null;
    return { members, me, setMe, reloadMembers };
  }, [members, meId, setMe, reloadMembers]);

  if (!value) return <div className="p-8 text-center text-stone-500">Lade …</div>;
  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily(): FamilyContextValue {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error("useFamily außerhalb von FamilyProvider");
  return ctx;
}
