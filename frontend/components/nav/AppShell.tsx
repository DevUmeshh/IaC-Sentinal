"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Play,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { fetchHealth } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/pipeline", label: "Run scan", icon: Play },
  { href: "/reports", label: "Run history", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const isNavActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isNavActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-sm font-medium transition-colors ${
              active
                ? "bg-[var(--action-soft)] text-[var(--action-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const [apiState, setApiState] = useState<"checking" | "online" | "offline">("checking");
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const apiIndicator = (
    <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
      <span
        aria-hidden="true"
        className={`inline-block w-2 h-2 rounded-full ${
          apiState === "online"
            ? "bg-[var(--status-sync)]"
            : apiState === "offline"
            ? "bg-[var(--status-critical)]"
            : "bg-[var(--status-warning)]"
        }`}
      />
      <span>
        {apiState === "online"
          ? "API connected"
          : apiState === "offline"
          ? "API offline"
          : "Checking API…"}
      </span>
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <Link
        href="/"
        onClick={() => setMobileOpen(false)}
        className="flex items-center gap-2.5 px-5 h-16 border-b border-[var(--border-default)] shrink-0"
      >
        <div className="w-8 h-8 rounded-[6px] bg-[var(--action-soft)] border border-[var(--border-default)] flex items-center justify-center text-[var(--action-primary)]">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--text-primary)] leading-tight truncate">
            IaC Sentinal
          </div>
          <div className="text-xs text-[var(--text-secondary)] leading-tight truncate">
            Drift review console
          </div>
        </div>
      </Link>

      {/* Navigation */}
      <Suspense fallback={<div className="flex-1 px-3 py-4" />}>
        <SidebarNav onNavigate={() => setMobileOpen(false)} />
      </Suspense>

      {/* Bottom status & theme switcher */}
      <div className="px-4 py-4 border-t border-[var(--border-default)] space-y-3 shrink-0">
        {apiIndicator}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          className="w-full flex items-center justify-between px-3 py-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-2">
            {theme === "light" ? (
              <Sun className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
            )}
            <span>{theme === "light" ? "Light theme" : "Dark theme"}</span>
          </span>
          <span className="text-xs text-[var(--text-secondary)]">Switch</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[var(--bg-page)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-[6px] focus:bg-[var(--action-primary)] focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to content
      </a>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] bg-[var(--bg-surface)] border-r border-[var(--border-default)]">
        {sidebarContent}
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-4 bg-[var(--bg-surface)] border-b border-[var(--border-default)] flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2">
          <ShieldCheck
            className="w-5 h-5 text-[var(--action-primary)]"
            aria-hidden="true"
          />
          <span className="text-sm font-semibold text-[var(--text-primary)]">
            IaC Sentinal
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            className="p-2 rounded-[6px] border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {theme === "light" ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="p-2 rounded-[6px] border border-[var(--border-default)] text-[var(--text-primary)] cursor-pointer"
          >
            {mobileOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/40"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[var(--bg-surface)] border-r border-[var(--border-default)]"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main
        id="main-content"
        className="flex-1 min-w-0 flex flex-col"
      >
        <div className="flex-1 w-full max-w-[1440px] min-[2400px]:max-w-[2000px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
          {children}
        </div>
        <footer className="border-t border-[var(--border-default)] px-6 lg:px-10 py-4 text-xs text-[var(--text-secondary)]">
          <div className="max-w-[1440px] min-[2400px]:max-w-[2000px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>IaC Sentinal — Terraform drift detection with human approval</span>
            <span>LLM proposes · Validator checks · Humans approve</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
