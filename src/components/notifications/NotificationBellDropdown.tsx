"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  Calendar,
  Pill,
  ShieldAlert,
  Info,
  Settings,
  ArrowRight,
  ShieldCheck,
  X,
} from "lucide-react";
import { InAppNotification } from "@/checkins/types";

export function NotificationBellDropdown() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [filter, setFilter] = useState<"all" | "unread" | "check_in">("all");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ignore = false;

    async function loadNotifications() {
      try {
        const res = await fetch("/api/notifications");
        if (!ignore && res.ok) {
          const json = await res.json();
          if (json.success && json.notifications) {
            setNotifications(json.notifications);
          }
        }
      } catch {
        // Safe ignore in offline/guest mode
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    loadNotifications();
    // Refresh notifications every 60 seconds
    const interval = setInterval(loadNotifications, 60000);
    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, []);

  // Handle outside click & Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read" }),
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, read_at: new Date().toISOString() }))
        );
      }
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = async (notif: InAppNotification) => {
    if (!notif.read_at) {
      try {
        await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "mark_read", notificationId: notif.id }),
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, read_at: new Date().toISOString() } : n))
        );
      } catch {
        // ignore
      }
    }

    setIsOpen(false);
    if (notif.data?.url) {
      router.push(notif.data.url);
    } else if (notif.kind === "check_in" && notif.data?.checkInId) {
      router.push(`/check-ins/${notif.data.checkInId}`);
    } else if (notif.kind === "medicine_reminder") {
      router.push("/medicines");
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === "unread") return !n.read_at;
    if (filter === "check_in") return n.kind === "check_in";
    return true;
  });

  const getNotificationIcon = (kind: string) => {
    switch (kind) {
      case "check_in":
        return <Calendar className="w-4 h-4 text-teal-700" />;
      case "medicine_reminder":
        return <Pill className="w-4 h-4 text-primary" />;
      case "interaction":
        return <ShieldAlert className="w-4 h-4 text-amber-600" />;
      default:
        return <Info className="w-4 h-4 text-slate-600" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer shrink-0"
      >
        <Bell className="w-5 h-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] px-1 items-center justify-center rounded-full bg-urgency-red text-white text-[11px] font-bold shadow-xs animate-in zoom-in-50">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Dropdown (Stitch Notification Center) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Notification center"
          className="absolute right-0 mt-2 w-[calc(100vw-32px)] sm:w-96 max-w-sm bg-white rounded-2xl shadow-2xl border border-border overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          {/* Header */}
          <div className="p-4 border-b border-border/70 flex items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm sm:text-base text-text-main">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-semibold text-xs">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline transition-colors cursor-pointer px-2 py-1"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Close notification panel"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/50 bg-white">
            {[
              { id: "all" as const, label: `All (${notifications.length})` },
              { id: "unread" as const, label: `Unread (${unreadCount})` },
              { id: "check_in" as const, label: "Check-ins" },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filter === id
                    ? "bg-slate-900 text-white"
                    : "text-text-muted hover:text-text-main hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Notifications List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-border/40">
            {isLoading && notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-text-muted">Loading notifications...</div>
            ) : filteredNotifications.length === 0 ? (
              <div className="p-8 flex flex-col items-center justify-center text-center gap-2">
                <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center text-primary">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <span className="font-semibold text-sm text-text-main">You&apos;re all caught up</span>
                <p className="text-xs text-text-muted max-w-[220px]">
                  No unread alerts or recovery follow-ups at this time.
                </p>
              </div>
            ) : (
              filteredNotifications.map((notif) => {
                const isUnread = !notif.read_at;
                return (
                  <div
                    key={notif.id}
                    onClick={() => handleNotificationClick(notif)}
                    className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 ${
                      isUnread ? "bg-teal-50/40" : "bg-white"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                      {getNotificationIcon(notif.kind)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-bold text-xs sm:text-sm text-text-main truncate">
                          {notif.title}
                        </span>
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-primary shrink-0" aria-label="Unread" />
                        )}
                      </div>
                      <p className="text-xs text-text-muted line-clamp-2 leading-relaxed">
                        {notif.body}
                      </p>
                      <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-400">
                        <span>
                          {new Date(notif.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span className="font-semibold text-primary inline-flex items-center gap-0.5">
                          View details &rarr;
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-3 bg-slate-50 border-t border-border/70 flex items-center justify-between text-xs">
            <Link
              href="/settings/notifications"
              onClick={() => setIsOpen(false)}
              className="font-medium text-text-muted hover:text-primary flex items-center gap-1.5 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Notification settings</span>
            </Link>

            <Link
              href="/check-ins"
              onClick={() => setIsOpen(false)}
              className="font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <span>All check-ins</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
