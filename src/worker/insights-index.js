import targetbudWorker from "./index.js";

const INSIGHTS_WORKERS_DEV_HOST = "targetbud-insights.thari6262.workers.dev";

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === INSIGHTS_WORKERS_DEV_HOST) {
      url.hostname = "insights.targetbud.com";
      return targetbudWorker.fetch(new Request(url, request), env, ctx);
    }
    return targetbudWorker.fetch(request, env, ctx);
  }
};
