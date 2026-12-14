async function runCron(env, extraBody = {}) {
  const response = await env.APP.fetch(
    "https://scaling-goggles.internal/api/cron/attendance",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CRON_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        source: "cloudflare-cron",
        ...extraBody,
      }),
    }
  );

  const text = await response.text();
  console.log(`[CronWorker] status=${response.status} body=${text.slice(0, 600)}`);

  if (!response.ok) {
    throw new Error(`Cron target failed with HTTP ${response.status}`);
  }

  return new Response(text, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      runCron(env, {
        cron: controller.cron,
        scheduledTime: controller.scheduledTime,
      })
    );
  },

  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("Not Found", { status: 404 });
    }

    const authHeader = request.headers.get("Authorization");
    if (!env.CRON_SECRET || authHeader !== `Bearer ${env.CRON_SECRET}`) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    let extraBody = {};
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      extraBody = (await request.json().catch(() => ({}))) || {};
    }

    return runCron(env, extraBody);
  },
};
