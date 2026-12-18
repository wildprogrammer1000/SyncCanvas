"use client";

import { useEffect, useState } from "react";
import { sessionKey } from "./api";
import { publicPages } from "./seo";
import styles from "./analytics.module.css";

const measurementId = "G-XGQ3YTXHX0";
const disableKey = `ga-disable-${measurementId}` as const;
const preference = "sync.analytics.v1";
type Choice = "yes" | "no";
type AnalyticsWindow = Window & {
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
  [disableKey]?: boolean;
};

// The root path also serves boards, invitations, demos and checkout handoffs.
// All navigation between pages uses full document loads, not history tracking.
function publicPath() {
  const path = location.pathname;
  if (
    location.origin !== "https://synccanvas.seungjuh.com" ||
    !Object.hasOwn(publicPages, path) ||
    location.search ||
    (location.hash && !/^#(architecture|adr|api|data)$/.test(location.hash)) ||
    (sessionStorage.getItem(sessionKey) &&
      (path === "/" || path === "/pricing"))
  )
    return null;
  return path as keyof typeof publicPages;
}

function startAnalytics() {
  const path = publicPath();
  if (!path || document.getElementById("sync-ga4")) return;
  const ga = window as AnalyticsWindow;
  ga.dataLayer ??= [];
  ga[disableKey] = false;
  ga.gtag = function () {
    ga.dataLayer!.push(arguments);
  };
  ga.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  // An empty override can fall back to the full URL in document.referrer.
  const source = document.referrer ? new URL(document.referrer).hostname : "";
  const search = /(^|\.)(google\.com|google\.co\.kr|naver\.com)$/.test(source);
  const options = {
    page_location: location.origin + path,
    page_title: publicPages[path].title,
    page_referrer: search
      ? "https://" + source + "/"
      : source
        ? location.origin + "/"
        : "",
    cookie_domain: "none",
    cookie_prefix: "synccanvas",
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  };
  // Apply before tag initialization, otherwise GA may set parent-domain cookies.
  ga.gtag("set", options);
  ga.gtag("js", new Date());
  ga.gtag("config", measurementId, options);
  const script = document.createElement("script");
  script.id = "sync-ga4";
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
  document.head.append(script);
}

function stopAnalytics() {
  (window as AnalyticsWindow)[disableKey] = true;
  for (const part of document.cookie.split(";")) {
    const name = part.trim().split("=")[0];
    if (name?.startsWith("synccanvas_ga"))
      document.cookie = name + "=; Max-Age=0; Path=/; Secure";
  }
  if (document.getElementById("sync-ga4")) location.reload();
}

export default function Analytics() {
  const [state, setState] = useState<"hidden" | "ask" | Choice>("hidden");
  useEffect(() => {
    function update() {
      try {
        if (!publicPath()) return;
        const saved = localStorage.getItem(preference);
        if (saved === "yes") startAnalytics();
        else stopAnalytics();
        setState(saved === "yes" || saved === "no" ? saved : "ask");
      } catch {
        // Storage may be blocked. Never assume consent.
      }
    }
    function changed(event: StorageEvent) {
      if (!event.key || event.key === preference) update();
    }
    update();
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", update);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  function choose(value: Choice) {
    try {
      localStorage.setItem(preference, value);
    } catch {
      stopAnalytics();
      setState("hidden");
      return;
    }
    setState(value);
    if (value === "yes") startAnalytics();
    else stopAnalytics();
  }

  if (state === "hidden") return null;
  if (state !== "ask")
    return (
      <button className={styles.settings} onClick={() => setState("ask")}>
        분석 쿠키 설정 · {state === "yes" ? "허용" : "거부"}
      </button>
    );
  return (
    <div role="region" aria-label="분석 쿠키 설정" className={styles.notice}>
      <p>
        공개 페이지의 방문 통계를 위해 Google Analytics 쿠키를 사용해도 될까요?
        거부해도 모든 기능을 이용할 수 있습니다.{" "}
        <a
          href="https://policies.google.com/technologies/partner-sites?hl=ko"
          target="_blank"
          rel="noreferrer"
        >
          Google의 데이터 사용 방식
        </a>
      </p>
      <div>
        <button onClick={() => choose("no")}>거부</button>
        <button onClick={() => choose("yes")}>허용</button>
      </div>
    </div>
  );
}
