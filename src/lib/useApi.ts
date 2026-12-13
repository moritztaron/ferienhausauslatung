import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "./api";

/** Lädt JSON von der API, neu bei Änderung des Pfads oder per reload(). */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api
      .get<T>(path)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError("");
        setStatus(200);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errorMessage(err));
        setStatus((err as { status?: number }).status ?? 0);
      });
    return () => {
      cancelled = true;
    };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, status, reload };
}
