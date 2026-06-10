import { Queue } from "bullmq";

export const CAMPAIGN_QUEUE_NAME = "campaign-send";

let queue: Queue | null = null;

function getConnectionOptions() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  return {
    url: redisUrl,
    maxRetriesPerRequest: null,
  };
}

export function getCampaignQueue() {
  if (queue) {
    return queue;
  }

  const connection = getConnectionOptions();
  if (!connection) {
    return null;
  }

  queue = new Queue(CAMPAIGN_QUEUE_NAME, { connection });
  return queue;
}
