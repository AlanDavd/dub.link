import { prisma } from "@/lib/prisma";
import { Webhook } from "@prisma/client";
import { WorkspaceProps } from "../types";
import { sendWebhooks } from "./qstash";
import type { WebhookEventPayload, WebhookTrigger } from "./types";

const getWorkspaceWebhooks = (workspaceId: string, trigger: WebhookTrigger) =>
  prisma.webhook.findMany({
    where: {
      projectId: workspaceId,
      disabledAt: null,
      triggers: {
        array_contains: [trigger],
      },
    },
    select: {
      id: true,
      url: true,
      secret: true,
    },
  });

// Send workspace level webhook
export const sendWorkspaceWebhook = async ({
  trigger,
  workspace,
  data,
  webhooks,
}: {
  trigger: WebhookTrigger;
  workspace: Pick<WorkspaceProps, "id" | "webhookEnabled">;
  data: WebhookEventPayload;
  webhooks?: Pick<Webhook, "id" | "url" | "secret">[]; // optionally accept webhooks when sending bulk webhooks
}) => {
  if (!workspace.webhookEnabled) {
    return;
  }

  if (webhooks === undefined) {
    webhooks = await getWorkspaceWebhooks(workspace.id, trigger);
  }

  return sendWebhooks({
    trigger,
    webhooks,
    data,
  });
};

// Send one workspace webhook event per item (e.g. per link in a bulk operation),
// looking up the workspace's webhooks only once
export const sendBulkWorkspaceWebhooks = async ({
  trigger,
  workspace,
  data,
}: {
  trigger: WebhookTrigger;
  workspace: Pick<WorkspaceProps, "id" | "webhookEnabled">;
  data: WebhookEventPayload[];
}) => {
  if (!workspace.webhookEnabled || data.length === 0) {
    return;
  }

  const webhooks = await getWorkspaceWebhooks(workspace.id, trigger);

  if (webhooks.length === 0) {
    return;
  }

  // ponytail: one QStash publish per event per webhook (bulk endpoints cap at 100 links);
  // switch to qstash.batchJSON if this path ever handles larger batches
  return Promise.allSettled(
    data.map((item) => sendWebhooks({ trigger, webhooks, data: item })),
  );
};
