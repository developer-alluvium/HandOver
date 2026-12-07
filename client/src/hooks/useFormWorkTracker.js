import { useCallback, useEffect, useRef } from "react";

const PING_INTERVAL_MS = 20000;
const IDLE_CUTOFF_MS = 120000;

function makeSessionId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `odex_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Tracks active time from opening an ODEX New Entry form (VGM, Form 13, e-SB)
 * until submission. Writes to HandOver's /api/audit/session/ping endpoint.
 */
export default function useFormWorkTracker({ module = "ODEX_VGM", referenceNo = "" }) {
  const sessionIdRef = useRef(makeSessionId());
  const startedAtRef = useRef(new Date().toISOString());
  const activeSecondsRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const refNoRef = useRef(referenceNo);
  const submittedRef = useRef(false);

  useEffect(() => {
    refNoRef.current = referenceNo;
  }, [referenceNo]);

  const getApiPingUrl = () => {
    const raw = import.meta.env.VITE_API_BASE_URL || "";
    const base = raw.endsWith("/") ? raw : `${raw}/`;
    return `${base}audit/session/ping`;
  };

  const getActor = () => {
    try {
      const raw = localStorage.getItem("userData") || localStorage.getItem("exim_user");
      if (raw) {
        const u = JSON.parse(raw);
        return {
          username: u?.username || u?.email || "system",
          userRole: u?.role || "User",
        };
      }
    } catch {
      // ignore storage errors
    }
    return { username: "system", userRole: "User" };
  };

  const sendPing = useCallback(
    (status = "open", useBeacon = false, overrideRef = "") => {
      const url = getApiPingUrl();
      if (!url) return;
      const actor = getActor();
      const nowIso = new Date().toISOString();
      const ref = String(overrideRef || refNoRef.current || "").trim();
      const payload = JSON.stringify({
        sessionId: sessionIdRef.current,
        source: "odex",
        module,
        stage: "odex_entry",
        job_no: ref || undefined,
        referenceNo: ref || undefined,
        username: actor.username,
        userRole: actor.userRole,
        startedAt: startedAtRef.current,
        lastActiveAt: nowIso,
        endedAt: status !== "open" ? nowIso : undefined,
        activeSeconds: activeSecondsRef.current,
        status,
      });

      if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        try {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon(url, blob);
          return;
        } catch {
          // Fall back to fetch keepalive
        }
      }

      const token = localStorage.getItem("authToken");
      fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: payload,
        keepalive: true,
      }).catch(() => {});
    },
    [module]
  );

  useEffect(() => {
    sessionIdRef.current = makeSessionId();
    startedAtRef.current = new Date().toISOString();
    activeSecondsRef.current = 0;
    lastActivityRef.current = Date.now();
    submittedRef.current = false;

    sendPing("open");

    const markActive = () => {
      lastActivityRef.current = Date.now();
    };

    const tickTimer = setInterval(() => {
      if (
        !submittedRef.current &&
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        Date.now() - lastActivityRef.current < IDLE_CUTOFF_MS
      ) {
        activeSecondsRef.current += 1;
      }
    }, 1000);

    const flushTimer = setInterval(() => {
      if (!submittedRef.current && activeSecondsRef.current > 0) {
        sendPing("open");
      }
    }, PING_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        sendPing(submittedRef.current ? "submitted" : "open", true);
      } else {
        lastActivityRef.current = Date.now();
      }
    };

    const onUnload = () => {
      if (!submittedRef.current) {
        sendPing("closed", true);
      }
    };

    const activityEvents = ["mousemove", "keydown", "mousedown", "scroll", "touchstart"];
    activityEvents.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onUnload);

    return () => {
      clearInterval(tickTimer);
      clearInterval(flushTimer);
      activityEvents.forEach((ev) => window.removeEventListener(ev, markActive));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onUnload);
      if (!submittedRef.current) {
        sendPing("closed", true);
      }
    };
  }, [sendPing]);

  const markSubmitted = useCallback(
    (finalRef = "") => {
      submittedRef.current = true;
      sendPing("submitted", false, finalRef);
    },
    [sendPing]
  );

  return { markSubmitted };
}
