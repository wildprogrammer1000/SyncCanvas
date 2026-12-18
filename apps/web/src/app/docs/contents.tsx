"use client";
import { useEffect, useState } from "react";
import { Network, Files, Braces, Database } from "lucide-react";
import s from "./docs.module.css";

const links = [
  ["architecture", "다이어그램", Network],
  ["adr", "ADR", Files],
  ["api", "API 설계서", Braces],
  ["data", "데이터 모델", Database],
] as const;

export default function Contents() {
  const [active, setActive] = useState<string>("architecture");
  useEffect(() => {
    const sections = links.map(([id]) => document.getElementById(id)!);
    function update() {
      const current = sections
        .filter((section) => section.getBoundingClientRect().top <= 160)
        .pop();
      setActive(current?.id ?? "architecture");
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <div className={s.contents} role="navigation" aria-label="문서 목차">
      <small>문서 목차</small>
      {links.map(([id, title, Icon]) => (
        <a
          key={id}
          href={"#" + id}
          aria-current={id === active ? "location" : undefined}
        >
          <Icon size={17} />
          {title}
        </a>
      ))}
    </div>
  );
}
