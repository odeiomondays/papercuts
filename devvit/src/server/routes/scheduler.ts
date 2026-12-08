import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

/** Every day at 00:00 UTC (devvit.json): today's boss gets its post. */
scheduler.post('/daily-post', async (c) => {
  try {
    const post = await createDailyPost();
    return c.json({ status: 'success', postId: post?.id ?? null }, 200);
  } catch (error) {
    console.error(`Daily post failed: ${error}`);
    return c.json({ status: 'error' }, 500);
  }
});
