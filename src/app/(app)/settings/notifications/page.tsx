"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Bell,
  Pill,
  CalendarClock,
  Laptop,
  Mail,
  Moon,
  Globe,
  Send,
  ShieldCheck,
  Check,
  Loader2,
  ChevronLeft,
  AlertCircle,
  Trash2,
} from "lucide-react";
import { NotificationSettings } from "@/checkins/types";

const COMMON_TIMEZONES = [
  { val: "Asia/Kolkata", label: "India Standard Time (IST - Asia/Kolkata)" },
  { val: "UTC", label: "Coordinated Universal Time (UTC)" },
  { val: "Europe/London", label: "UK Time (GMT/BST - Europe/London)" },
  { val: "America/New_York", label: "US Eastern Time (EST/EDT - America/New_York)" },
  { val: "America/Chicago", label: "US Central Time (CST/CDT - America/Chicago)" },
  { val: "America/Los_Angeles", label: "US Pacific Time (PST/PDT - America/Los_Angeles)" },
  { val: "Asia/Dubai", label: "Gulf Standard Time (GST - Asia/Dubai)" },
  { val: "Asia/Singapore", label: "Singapore Time (SGT - Asia/Singapore)" },
];

export default function NotificationSettingsPage() {
  const [settings, setSettings] = useState<NotificationSettings>({
    user_id: "",
    medicine_reminders: true,
    check_ins: true,
    browser_push: false,
    email: false,
    quiet_start: "22:00",
    quiet_end: "07:00",
    timezone: "Asia/Kolkata",
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pushSupported, setPushSupported] = useState<boolean>(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch("/api/notifications/settings");
        if (typeof window !== "undefined") {
          setPushSupported("serviceWorker" in navigator && "PushManager" in window);
        }
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.settings) {
            setSettings(json.settings);
          }
        }
      } catch {
        setErrorMessage("Could not load notification preferences.");
      } finally {
        setIsLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleToggle = (key: keyof NotificationSettings) => {
    setSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
    setSaveSuccess(false);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      setIsSaving(true);
      setErrorMessage(null);
      setSaveSuccess(false);

      const res = await fetch("/api/notifications/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        setErrorMessage(json.error || "Failed to save settings.");
      }
    } catch {
      setErrorMessage("Network error saving settings.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTestNotification = async () => {
    try {
      setIsTesting(true);
      setTestResult(null);

      const res = await fetch("/api/notifications/test", {
        method: "POST",
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setTestResult("Test notification sent! Check your notification bell icon in the top header.");
      } else {
        setTestResult(json.error || "Test notification delivery failed.");
      }
    } catch {
      setTestResult("Error dispatching test notification.");
    } finally {
      setIsTesting(false);
    }
  };

  const handleUnsubscribeAll = async () => {
    if (!confirm("Are you sure you want to unsubscribe and remove all push subscriptions for this device?")) {
      return;
    }

    try {
      setIsSaving(true);
      await fetch("/api/push/subscribe?all=true", {
        method: "DELETE",
      });

      setSettings((prev) => ({
        ...prev,
        browser_push: false,
      }));

      setSaveSuccess(true);
      setTestResult("All push device subscriptions have been removed.");
    } catch {
      setErrorMessage("Error removing push subscriptions.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 w-full max-w-4xl mx-auto p-8 text-center text-sm text-text-muted">
        Loading notification settings...
      </div>
    );
  }

  return (
    <div className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-text-main transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to settings</span>
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Preferences &amp; Privacy
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-main tracking-tight">
            Notification settings
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1 max-w-xl">
            Manage how and when SafeSteps reaches out for medication reminders, recovery check-ins, and health trend updates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleSave()}
          disabled={isSaving}
          className="self-start sm:self-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover active:bg-primary-active text-white text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Saving...</span>
            </>
          ) : saveSuccess ? (
            <>
              <Check className="w-4 h-4" />
              <span>Saved!</span>
            </>
          ) : (
            <span>Save preferences</span>
          )}
        </button>
      </div>

      {/* Zero Diagnostic Leakage Privacy Card (Stitch Zero Leakage Banner) */}
      <div className="bg-[#EFF4FF] border border-[#BFDBFE] rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 shadow-2xs">
        <div className="w-9 h-9 rounded-xl bg-[#DBEAFE] text-[#1E40AF] flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5 text-[#1E40AF]" />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs sm:text-sm text-[#1E3A8A]">
              Zero Diagnostic Leakage Guarantee
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#BFDBFE] text-[#1E3A8A] text-[10px] font-bold uppercase tracking-wider">
              Privacy Shield
            </span>
          </div>
          <p className="text-xs text-[#1E3A8A] leading-relaxed max-w-2xl">
            For your complete confidentiality, notifications on lock screens and browser alerts will always say general text like <strong className="font-semibold">&ldquo;SafeSteps: You have a scheduled check-in&rdquo;</strong> without any health details or symptom terms.
          </p>
        </div>
      </div>

      {/* Section 1: Notification Channels & Types */}
      <div className="bg-white border border-border/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-border/60">
          <Bell className="w-4 h-4 text-primary" />
          <h2 className="font-bold text-sm sm:text-base text-text-main">
            Notification Channels &amp; Types
          </h2>
        </div>

        <div className="space-y-4 divide-y divide-border/40">
          {/* Medicine Reminders Toggle */}
          <div className="flex items-center justify-between gap-4 pt-3 first:pt-0">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Pill className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-xs sm:text-sm text-text-main">
                  Medicine reminders
                </span>
                <span className="text-xs text-text-muted">
                  Receive prompts when it is time to take your scheduled doses or inhalers.
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.medicine_reminders}
              onClick={() => handleToggle("medicine_reminders")}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                settings.medicine_reminders ? "bg-primary" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  settings.medicine_reminders ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Proactive Check-ins Toggle */}
          <div className="flex items-center justify-between gap-4 pt-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs sm:text-sm text-text-main">
                    Proactive recovery check-ins
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                    Max 2 / day
                  </span>
                </div>
                <span className="text-xs text-text-muted">
                  Allow SafeSteps to send follow-up questions (12 to 24 hours) after health consultations.
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.check_ins}
              onClick={() => handleToggle("check_ins")}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                settings.check_ins ? "bg-primary" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  settings.check_ins ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Browser Web Push Toggle */}
          <div className="flex items-center justify-between gap-4 pt-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Laptop className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-xs sm:text-sm text-text-main">
                  Browser push notifications
                </span>
                <span className="text-xs text-text-muted">
                  {pushSupported
                    ? "Show desktop notifications on this device even when the tab is in background."
                    : "Browser notifications not supported in this browser."}
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              disabled={!pushSupported}
              aria-checked={settings.browser_push}
              onClick={() => handleToggle("browser_push")}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40 disabled:cursor-not-allowed ${
                settings.browser_push ? "bg-primary" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  settings.browser_push ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Email Notifications Toggle */}
          <div className="flex items-center justify-between gap-4 pt-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <Mail className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-xs sm:text-sm text-text-main">
                  Email updates
                </span>
                <span className="text-xs text-text-muted">
                  Send generic reminder notices to your registered account email.
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.email}
              onClick={() => handleToggle("email")}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                settings.email ? "bg-primary" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  settings.email ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Section 2: Quiet Hours & Timezone */}
      <div className="bg-white border border-border/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-border/60">
          <Moon className="w-4 h-4 text-primary" />
          <h2 className="font-bold text-sm sm:text-base text-text-main">
            Quiet Hours &amp; Time Zone
          </h2>
        </div>

        <p className="text-xs text-text-muted">
          Notifications and check-ins are paused during your quiet window and shifted forward to your morning start time.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="quiet-start" className="text-xs font-semibold text-text-main">
              Quiet hours start (Sleep time)
            </label>
            <input
              type="time"
              id="quiet-start"
              value={settings.quiet_start}
              onChange={(e) => setSettings((prev) => ({ ...prev, quiet_start: e.target.value }))}
              className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quiet-end" className="text-xs font-semibold text-text-main">
              Quiet hours end (Wake time)
            </label>
            <input
              type="time"
              id="quiet-end"
              value={settings.quiet_end}
              onChange={(e) => setSettings((prev) => ({ ...prev, quiet_end: e.target.value }))}
              className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        {/* Timezone picker */}
        <div className="space-y-1.5 pt-2">
          <label htmlFor="timezone-select" className="text-xs font-semibold text-text-main flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-primary" />
            <span>Time Zone</span>
          </label>
          <select
            id="timezone-select"
            value={settings.timezone}
            onChange={(e) => setSettings((prev) => ({ ...prev, timezone: e.target.value }))}
            className="w-full p-2.5 rounded-xl border border-border bg-white text-xs sm:text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-primary"
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.val} value={tz.val}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Section 3: Delivery Test & One-Click Unsubscribe */}
      <div className="bg-white border border-border/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-border/60">
          <Send className="w-4 h-4 text-primary" />
          <h2 className="font-bold text-sm sm:text-base text-text-main">
            Notification Delivery Test &amp; Management
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <span className="font-bold text-xs sm:text-sm text-text-main">
              Verify notification delivery
            </span>
            <p className="text-xs text-text-muted">
              Sends an immediate test alert to verify your in-app and browser notifications.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSendTestNotification}
            disabled={isTesting}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isTesting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Dispatching...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Send test notification</span>
              </>
            )}
          </button>
        </div>

        {testResult && (
          <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 font-medium">
            {testResult}
          </div>
        )}

        {/* One-Click Unsubscribe from all devices */}
        <div className="pt-4 border-t border-border/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="font-bold text-xs text-urgency-red flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" />
              <span>One-Click Unsubscribe</span>
            </span>
            <p className="text-xs text-text-muted">
              Unsubscribe in one click and delete all push device subscriptions on this account.
            </p>
          </div>

          <button
            type="button"
            onClick={handleUnsubscribeAll}
            className="px-3.5 py-1.5 rounded-lg border border-red-200 text-urgency-red hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            Unsubscribe all devices
          </button>
        </div>
      </div>

      {/* Error Message if any */}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-urgency-red font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
