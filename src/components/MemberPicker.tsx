import { useState, type FormEvent } from "react";
import { MEMBER_COLORS, type Member } from "../../shared/types";
import { api, errorMessage } from "../lib/api";
import { useFamily } from "../lib/family";
import { Button, ColorDot, ErrorBox, inputClass, Modal } from "./ui";

export function nextColor(members: Member[]): string {
  const used = new Set(members.map((m) => m.color.toLowerCase()));
  return MEMBER_COLORS.find((c) => !used.has(c)) ?? MEMBER_COLORS[members.length % MEMBER_COLORS.length];
}

/** Auswahl "Wer bist du?" – wird im Browser gespeichert. */
export function MemberPicker({ onClose }: { onClose?: () => void }) {
  const { members, me, setMe, reloadMembers } = useFamily();
  const active = members.filter((m) => m.active);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await api.post<Member>("/api/members", { name, color: nextColor(members) });
      await reloadMembers();
      setMe(created.id);
      onClose?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Wer bist du?" onClose={onClose ?? (() => {})}>
      <p className="mb-4 text-sm text-stone-600">
        Damit alle sehen, wer etwas eingetragen hat. Die Auswahl merkt sich dieses Gerät.
      </p>
      {active.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-2">
          {active.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMe(m.id);
                onClose?.();
              }}
              className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium ring-1 hover:bg-stone-50 ${
                me?.id === m.id ? "bg-teal-50 ring-teal-600" : "ring-stone-300"
              }`}
            >
              <ColorDot color={m.color} />
              <span className="truncate">{m.name}</span>
            </button>
          ))}
        </div>
      )}
      <form onSubmit={add} className="space-y-2">
        <span className="block text-sm font-medium text-stone-700">
          {active.length ? "Nicht in der Liste? Namen hinzufügen:" : "Lege dich als erstes Familienmitglied an:"}
        </span>
        <div className="flex gap-2">
          <input
            className={inputClass}
            placeholder="Vorname"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" disabled={busy || !name.trim()}>
            Hinzufügen
          </Button>
        </div>
        <ErrorBox>{error}</ErrorBox>
      </form>
    </Modal>
  );
}
