"use client";

import { useEffect, useState } from "react";

export default function ExpiryCountdown({ expiresAt }: { expiresAt: string }) {
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setDaysRemaining(Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000)));
    const timeout = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 60_000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [expiresAt]);

  return <span>{daysRemaining === null ? "—" : daysRemaining} days</span>;
}
