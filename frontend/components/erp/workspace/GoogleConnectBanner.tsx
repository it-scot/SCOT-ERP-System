"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Link2Off,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Tag,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  GoogleCalendarIcon,
  GoogleClassroomIcon,
  GoogleDocsIcon,
  GoogleLogoIcon,
  GoogleMeetIcon,
  GoogleSheetsIcon,
} from "@/components/erp/workspace/GoogleIcons";
import {
  formatWorkspaceDateTime,
  type WorkspaceConnectionStatus,
} from "@/lib/workspace";

export function GoogleConnectBanner({
  status,
  connecting,
  syncing,
  disconnecting,
  onConnect,
  onSync,
  onDisconnect,
  onOpenLabels,
}: {
  status: WorkspaceConnectionStatus | undefined;
  connecting: boolean;
  syncing: boolean;
  disconnecting: boolean;
  onConnect: () => void;
  onSync: () => void;
  onDisconnect: () => Promise<void>;
  onOpenLabels: () => void;
}) {
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  if (!status) {
    return (
      <div className="h-32 animate-pulse rounded-2xl border border-slate-200/80 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60" />
    );
  }

  // Server not yet configured with GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
  if (!status.configured) {
    return (
      <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 p-5 shadow-sm sm:p-6 dark:border-amber-800/70 dark:from-amber-950/50 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
              <Terminal className="size-5" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-sans text-base font-bold text-slate-900 dark:text-slate-100">
                  Google Workspace OAuth Setup Required (Local Development)
                </h2>
                <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-800/60 dark:text-amber-100">
                  Not Configured
                </span>
              </div>
              <p className="font-sans text-sm text-slate-600 dark:text-slate-300">
                Add your Google Cloud OAuth 2.0 Web Client credentials in{" "}
                <code className="rounded bg-slate-200/80 px-1.5 py-0.5 text-xs dark:bg-slate-800">
                  backend/.env
                </code>{" "}
                and restart the backend server to connect Google Sheets, Docs, Classroom, and Meet.
              </p>
              <div className="mt-3 rounded-xl border border-slate-200/90 bg-slate-950 p-3 font-mono text-xs text-slate-100 overflow-x-auto">
                <p>GOOGLE_CLIENT_ID=&lt;your-web-client-id&gt;.apps.googleusercontent.com</p>
                <p>GOOGLE_CLIENT_SECRET=&lt;your-client-secret&gt;</p>
                <p>GOOGLE_OAUTH_REDIRECT_URI={status.redirectUri}</p>
                <p>WORKSPACE_TOKEN_ENCRYPTION_KEY=&lt;64-hex-chars&gt;</p>
              </div>
              <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
                Add{" "}
                <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                  {status.redirectUri}
                </span>{" "}
                as an Authorized Redirect URI in Google Cloud Console.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Connected state — compact productivity header bar
  if (status.connected) {
    return (
      <>
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-sm sm:px-5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              {status.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={status.avatarUrl}
                  alt={status.googleName ?? status.googleEmail ?? "Google account"}
                  className="size-10 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                />
              ) : (
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-50 dark:bg-blue-950/60">
                  <GoogleLogoIcon className="size-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {status.googleName ?? status.googleEmail}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800">
                    <CheckCircle2 className="size-3" />
                    Connected
                  </span>
                </div>
                <p className="truncate font-sans text-xs text-slate-500 dark:text-slate-400">
                  {status.googleEmail}
                  {status.lastSyncedAt
                    ? ` · Synced ${formatWorkspaceDateTime(status.lastSyncedAt)}`
                    : " · Ready to sync"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenLabels}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-sans text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Tag className="size-3.5" />
                Manage Labels
              </button>
              <button
                type="button"
                onClick={onSync}
                disabled={syncing}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/80 px-3 font-sans text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-60 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-950"
              >
                <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Sync Workspace"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDisconnect(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 font-sans text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
              >
                <Link2Off className="size-3.5" />
                Disconnect
              </button>
            </div>
          </div>
        </div>

        <Dialog open={confirmDisconnect} onOpenChange={setConfirmDisconnect}>
          <DialogContent className="sm:max-w-md dark:border-slate-700 dark:bg-slate-900">
            <DialogHeader>
              <DialogTitle>Disconnect Google Account?</DialogTitle>
              <DialogDescription>
                This will revoke SCOT ERP&apos;s access to{" "}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {status.googleEmail}
                </span>{" "}
                and remove synced Google Meet and Classroom events from your Overview Calendar. Your personal SCOT ERP labels will remain saved if you reconnect later.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <button
                type="button"
                onClick={() => setConfirmDisconnect(false)}
                className="h-9 cursor-pointer rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={disconnecting}
                onClick={async () => {
                  try {
                    await onDisconnect();
                    setConfirmDisconnect(false);
                  } catch {
                    // Error surfaced in dashboard banner
                  }
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {disconnecting && <Loader2 className="size-3.5 animate-spin" />}
                Disconnect Account
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // Disconnected / Expired / Revoked hero onboarding card
  const isReconnect =
    status.status === "EXPIRED" ||
    status.status === "REVOKED" ||
    status.status === "ERROR";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white via-blue-50/40 to-indigo-50/40 p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/30">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mx-auto mb-4 flex items-center justify-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
            <GoogleSheetsIcon className="size-6" />
          </span>
          <span className="grid size-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
            <GoogleDocsIcon className="size-6" />
          </span>
          <span className="grid size-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
            <GoogleClassroomIcon className="size-6" />
          </span>
          <span className="grid size-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
            <GoogleMeetIcon className="size-6" />
          </span>
          <span className="grid size-11 place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
            <GoogleCalendarIcon className="size-6" />
          </span>
        </div>

        {isReconnect && (
          <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              {status.lastError ??
                "Your Google session expired or was revoked. Reconnect to restore My Workspace."}
            </span>
          </div>
        )}

        <h2 className="font-sans text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {isReconnect
            ? "Reconnect Your Google Workspace Account"
            : "Connect Your Google Workspace Account"}
        </h2>
        <p className="mt-2 font-sans text-sm text-slate-600 dark:text-slate-300">
          Organize your Google Sheets and Docs with custom labels, view Google Classroom courses and deadlines, schedule Google Meet sessions, and see everything on your SCOT ERP Overview Calendar.
        </p>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            disabled={connecting}
            onClick={onConnect}
            className="inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-xl bg-slate-900 px-5 font-sans text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            {connecting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <GoogleLogoIcon className="size-4" />
            )}
            {isReconnect ? "Reconnect Google Account" : "Connect Google Account"}
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            Private to your account only
          </span>
          <span>Read-only Google Drive &amp; Classroom access</span>
          <span>Encrypted tokens stored securely on server</span>
          {status.allowedDomain && (
            <span className="font-medium text-blue-700 dark:text-blue-300">
              Domain: @{status.allowedDomain}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
