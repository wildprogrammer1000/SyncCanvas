"use client";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { sessionKey } from "./api";

// Keep the public home server-rendered without loading the editor bundle.
export const BoardEntry = dynamic(() => import("./home"));

export function SessionRedirect() {
  useEffect(() => {
    if (sessionStorage.getItem(sessionKey)) location.replace("/dashboard");
  }, []);
  return null;
}
