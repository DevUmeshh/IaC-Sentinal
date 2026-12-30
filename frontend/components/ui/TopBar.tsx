"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { fetchHealth } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/pipeline", label: "Run scan" },
  { href: "/reports", label: "Run history" },
  { href: "/settings", label: "Settings" },
];

export function TopBar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [apiState, setApiState] = useState<"checking" | "online" | "offline">("checking");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        await fetchHealth();
        if (active) setApiState("online");
      } catch {
        if (active) setApiState("offline");
      }
    };
    check();
    const timer = setInterval(check, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
      <div
        className="app-container flex items-center justify-between gap-[var(--space-4)]"
        style={{ height: "var(--topbar-height)" }}
      >
        <div className="flex items-center gap-[var(--space-6)] min-w-0">
          <Link
            href="/"
            className="text-[length:var(--text-base)] font-semibold text-[var(--color-text)] whitespace-nowrap"
          >
            IaC Sentinal
          </Link>

          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-[var(--space-1)]">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-[var(--space-3)] py-[var(--space-1)] rounded-[var(--radius)] text-[length:var(--text-sm)] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[var(--color-subtle)] text-[var(--color-text)]"
                      : "text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-hover)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-[var(--space-3)] shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-[var(--space-2)] text-[length:var(--text-xs)] ${
              apiState === "online"
                ? "text-[var(--color-ok)]"
                : apiState === "offline"
                ? "text-[var(--color-danger)]"
                : "text-[var(--color-text-muted)]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-[6px] h-[6px] rounded-full ${
                apiState === "online"
                  ? "bg-[var(--color-ok)]"
                  : apiState === "offline"
                  ? "bg-[var(--color-danger)]"
                  : "bg-[var(--color-text-muted)]"
              }`}
            />
            {apiState === "online"
              ? "API connected"
              : apiState === "offline"
              ? "API offline"
              : "Checking API"}
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            className="px-[var(--space-2)] py-[var(--space-1)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--text-xs)] font-medium text-[var(--color-text)] hover:bg-[var(--color-hover)] cursor-pointer whitespace-nowrap"
          >
            {theme === "light" ? "Dark" : "Light"}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="md:hidden px-[var(--space-2)] py-[var(--space-1)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--text-xs)] font-medium text-[var(--color-text)] cursor-pointer"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[var(--color-border)] bg-[var(--color-surface)] px-[var(--space-4)] py-[var(--space-2)] flex flex-col gap-[var(--space-1)]"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius)] text-[length:var(--text-sm)] font-medium ${
                  active
                    ? "bg-[var(--color-subtle)] text-[var(--color-text)]"
                    : "text-[var(--color-text-muted)] hover:bg-[var(--color-hover)] hover:text-[var(--color-text)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="px-[var(--space-3)] pt-[var(--space-2)] mt-[var(--space-1)] border-t border-[var(--color-border)] text-[length:var(--text-xs)] text-[var(--color-text-muted)]">
            {apiState === "online"
              ? "API connected"
              : apiState === "offline"
              ? "API offline"
              : "Checking API"}
          </div>
        </nav>
      )}
    </header>
  );
}
