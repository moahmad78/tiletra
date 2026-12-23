"use client";

import { useEffect, useState } from "react";
import HelpLogin from "@/components/helpdesk/HelpLogin";
import Desk from "@/components/helpdesk/Desk";
import { api } from "@/components/helpdesk/kit";

const NAME_KEY = "intrihub_help_name";

export default function HelpDeskPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    api("/api/help/auth/me").then((r) => {
      setName(localStorage.getItem(NAME_KEY) || "");
      setSignedIn(Boolean(r.authenticated));
    });
    const out = () => {
      setName("");
      setSignedIn(false);
    };
    window.addEventListener("helpdesk:signed-out", out);
    return () => window.removeEventListener("helpdesk:signed-out", out);
  }, []);

  if (signedIn === null) return <div className="min-h-dvh bg-[#f3f7fc]" />;
  if (!signedIn || !name) {
    return (
      <HelpLogin
        key={String(signedIn)}
        signedIn={signedIn}
        onDone={(n) => {
          localStorage.setItem(NAME_KEY, n);
          setName(n);
          setSignedIn(true);
        }}
      />
    );
  }
  return (
    <Desk
      staffName={name}
      onLogout={async () => {
        await api("/api/help/auth/logout", "POST");
        localStorage.removeItem(NAME_KEY);
        setName("");
        setSignedIn(false);
      }}
    />
  );
}
