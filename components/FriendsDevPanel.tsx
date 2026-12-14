"use client";

import { useState } from "react";
import Button from "@/components/Button";
import { useFriends } from "@/components/FriendsProvider";

type Feedback = { kind: "success" | "error"; message: string } | null;

export default function FriendsDevPanel() {
  const { developmentTools } = useFriends();
  const [selectedUserId, setSelectedUserId] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  if (process.env.NODE_ENV !== "development" || !developmentTools) return null;
  const tools = developmentTools;

  const selectedId =
    selectedUserId || tools.users[0]?.id || "";
  const selectedUser = tools.users.find(
    (user) => user.id === selectedId,
  );

  async function simulateRequest() {
    if (!selectedUser || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await tools.simulateIncomingRequest(selectedUser.id);
      setFeedback({
        kind: "success",
        message: `Simulated request from ${selectedUser.firstName}.`,
      });
    } catch (cause) {
      setFeedback({
        kind: "error",
        message:
          cause instanceof Error ? cause.message : "Could not simulate request.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function resetState() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await tools.reset();
      setFeedback({ kind: "success", message: "Mock friend state reset." });
    } catch (cause) {
      setFeedback({
        kind: "error",
        message:
          cause instanceof Error ? cause.message : "Could not reset mock state.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-6 rounded-xl border border-dashed border-border bg-surface p-4">
      <summary className="cursor-pointer rounded-sm text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        Development tools
      </summary>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          Incoming request from
          <select
            className="min-h-11 rounded-lg border border-border bg-bg px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            value={selectedId}
            onChange={(event) => setSelectedUserId(event.target.value)}
            disabled={busy || tools.users.length === 0}
          >
            {tools.users.length === 0 ? (
              <option value="">No mock users available</option>
            ) : (
              tools.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.firstName} {user.lastName}
                </option>
              ))
            )}
          </select>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            disabled={busy || !selectedUser}
            onClick={() => void simulateRequest()}
          >
            Simulate request
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            disabled={busy}
            onClick={() => void resetState()}
          >
            Reset mock state
          </Button>
        </div>
      </div>
      {feedback && (
        <p
          className={`mt-3 text-sm ${
            feedback.kind === "error" ? "text-red-700" : "text-muted"
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.message}
        </p>
      )}
    </details>
  );
}
