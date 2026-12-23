import { handleEdgeRequest, type EdgeEnv } from './worker';

// Cloudflare Pages _worker.js entrypoint delegating to shared edge handler without redirect
const pagesWorker = {
  async fetch(request: Request, env: EdgeEnv): Promise<Response> {
    return handleEdgeRequest(request, env);
  },
};

export default pagesWorker;
