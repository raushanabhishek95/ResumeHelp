"use client";

import { useEffect } from "react";

const REVEAL_SELECTOR = [
  ".section-head",
  ".problem-ledger__item",
  ".process-step",
  ".pricing-card",
  ".addon-tile",
  ".group-banner",
  ".sample-card",
  ".trust-matrix__cell",
  ".about-editorial",
  ".faq__accordion details",
  ".order-panel",
].join(", ");

export function HomeEffects() {
  useEffect(() => {
    document.body.classList.add("has-mobile-sticky");

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const handleHashClick = (event: Event) => {
      const anchor = event.currentTarget as HTMLAnchorElement;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("#")) return;

      if (href === "#") {
        event.preventDefault();
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
        return;
      }

      const target = document.querySelector(href);
      if (target instanceof HTMLElement) {
        event.preventDefault();
        target.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });
        if (target.hasAttribute("tabindex")) {
          target.focus({ preventScroll: true });
        }
      }
    };

    const hashAnchors = Array.from(
      document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')
    );
    hashAnchors.forEach((anchor) =>
      anchor.addEventListener("click", handleHashClick)
    );

    const stickyCta = document.querySelector<HTMLElement>("[data-sticky-cta]");
    const watchedSections = [
      document.getElementById("plans"),
      document.getElementById("order"),
    ].filter((el): el is HTMLElement => Boolean(el));

    let stickyObserver: IntersectionObserver | null = null;
    if (stickyCta && watchedSections.length > 0 && "IntersectionObserver" in window) {
      const visibleSections = new Set<string>();
      stickyObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              visibleSections.add(entry.target.id);
            } else {
              visibleSections.delete(entry.target.id);
            }
          });
          stickyCta.hidden = visibleSections.size > 0;
        },
        { threshold: 0.05 }
      );
      watchedSections.forEach((section) => stickyObserver?.observe(section));
    }

    let revealObserver: IntersectionObserver | null = null;
    const revealTargets: HTMLElement[] = [];

    if (!prefersReducedMotion && "IntersectionObserver" in window) {
      const siblingIndices = new WeakMap<Element, number>();
      const viewportCutoff = window.innerHeight * 0.92;

      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= viewportCutoff) return;

        const parent = el.parentElement;
        const idx = parent ? siblingIndices.get(parent) ?? 0 : 0;
        if (parent) siblingIndices.set(parent, idx + 1);

        el.style.setProperty("--reveal-delay", `${Math.min(idx, 5) * 45}ms`);
        el.classList.add("reveal-ready");
        revealTargets.push(el);
      });

      if (revealTargets.length > 0) {
        revealObserver = new IntersectionObserver(
          (entries, obs) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const target = entry.target as HTMLElement;
              target.classList.add("is-visible");
              obs.unobserve(target);
            }
          },
          { rootMargin: "0px 0px -36px 0px", threshold: 0.08 }
        );
        revealTargets.forEach((el) => revealObserver?.observe(el));
      }
    }

    return () => {
      document.body.classList.remove("has-mobile-sticky");
      hashAnchors.forEach((anchor) =>
        anchor.removeEventListener("click", handleHashClick)
      );
      stickyObserver?.disconnect();
      revealObserver?.disconnect();
      revealTargets.forEach((el) => {
        el.classList.remove("reveal-ready", "is-visible");
        el.style.removeProperty("--reveal-delay");
      });
    };
  }, []);

  return null;
}
