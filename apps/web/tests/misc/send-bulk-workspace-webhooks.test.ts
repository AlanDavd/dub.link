import { prisma } from "@/lib/prisma";
import { sendBulkWorkspaceWebhooks } from "@/lib/webhook/publish";
import { sendWebhooks } from "@/lib/webhook/qstash";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { webhook: { findMany: vi.fn() } },
}));

vi.mock("@/lib/webhook/qstash", () => ({
  sendWebhooks: vi.fn().mockResolvedValue([]),
}));

const findManyMock = vi.mocked(prisma.webhook.findMany);
const sendWebhooksMock = vi.mocked(sendWebhooks);

const webhooks = [
  { id: "wh_1", url: "https://example.com/1", secret: "whsec_1" },
  { id: "wh_2", url: "https://example.com/2", secret: "whsec_2" },
];
const links = [{ id: "link_1" }, { id: "link_2" }, { id: "link_3" }] as any[];

describe("sendBulkWorkspaceWebhooks", () => {
  beforeEach(() => {
    findManyMock.mockReset();
    sendWebhooksMock.mockClear();
  });

  it("looks up webhooks once and sends one event per link", async () => {
    findManyMock.mockResolvedValue(webhooks as any);

    await sendBulkWorkspaceWebhooks({
      trigger: "link.updated",
      workspace: { id: "ws_1", webhookEnabled: true },
      data: links,
    });

    expect(findManyMock).toHaveBeenCalledTimes(1);
    expect(sendWebhooksMock).toHaveBeenCalledTimes(links.length);
    for (const link of links) {
      expect(sendWebhooksMock).toHaveBeenCalledWith({
        trigger: "link.updated",
        webhooks,
        data: link,
      });
    }
  });

  it("does nothing when webhooks are disabled for the workspace", async () => {
    await sendBulkWorkspaceWebhooks({
      trigger: "link.created",
      workspace: { id: "ws_1", webhookEnabled: false },
      data: links,
    });

    expect(findManyMock).not.toHaveBeenCalled();
    expect(sendWebhooksMock).not.toHaveBeenCalled();
  });

  it("does nothing when no webhook subscribes to the trigger", async () => {
    findManyMock.mockResolvedValue([]);

    await sendBulkWorkspaceWebhooks({
      trigger: "link.deleted",
      workspace: { id: "ws_1", webhookEnabled: true },
      data: links,
    });

    expect(sendWebhooksMock).not.toHaveBeenCalled();
  });
});
