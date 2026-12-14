import { describe, expect, it, vi } from "vitest";
import { isChatSuggestionList, mergeMessages, syncLatestMessages } from "@/lib/chat/client";
import type { ChatMessage } from "@/lib/chat/model";

const message = (id: string): ChatMessage => ({
  id, senderId: "ben", text: id, createdAt: "2026-12-14T12:00:00.000Z",
});

it("requires a list of complete suggestions rather than indexing a cached string", () => {
  expect(isChatSuggestionList("Hi Maya! How's your semester going?")).toBe(false);
  expect(isChatSuggestionList(["Hi Maya! How's your semester going?"])).toBe(true);
  expect(isChatSuggestionList([42])).toBe(false);
});

describe("chat refresh", () => {
  it("fills every page between the newest messages and the last successful refresh", async () => {
    const loadPage = vi.fn()
      .mockResolvedValueOnce({ messages: [message("08"), message("09")], nextBefore: "08" })
      .mockResolvedValueOnce({ messages: [message("06"), message("07")], nextBefore: "06" })
      .mockResolvedValueOnce({ messages: [message("04"), message("05")], nextBefore: "04" });

    const refreshed = await syncLatestMessages("05", loadPage);
    expect(loadPage.mock.calls).toEqual([[null], ["08"], ["06"]]);
    expect(refreshed.latest).toBe("09");
    expect(mergeMessages([message("03"), message("04"), message("05"), message("09")], refreshed.messages).map(({ id }) => id))
      .toEqual(["03", "04", "05", "06", "07", "08", "09"]);
  });

  it("keeps older messages on demand when the previous server page overlaps", async () => {
    const page = { messages: [message("06"), message("07")], nextBefore: "06" };
    const loadPage = vi.fn().mockResolvedValue(page);
    expect(await syncLatestMessages("06", loadPage)).toEqual({ ...page, latest: "07" });
    expect(loadPage.mock.calls).toEqual([[null]]);
  });
});
