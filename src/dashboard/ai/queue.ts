/** One job at a time, the most pressing first. */
export const PRIORITY = { chat: 0, decision: 1, talk: 2 } as const;
type Job = { run: () => Promise<void>; priority: number };

export function createQueue() {
  const jobs: Job[] = [];
  let running = false;
  const next = async () => {
    if (running) return;
    const job = jobs.shift();
    if (!job) return;
    running = true;
    try {
      await job.run();
    } finally {
      running = false;
      void next();
    }
  };
  return {
    add<T>(work: () => Promise<T>, priority: number = PRIORITY.decision) {
      return new Promise<T>((resolve, reject) => {
        const job = { priority, run: () => work().then(resolve, reject) };
        const at = jobs.findIndex((j) => j.priority > priority);
        if (at < 0) jobs.push(job);
        else jobs.splice(at, 0, job);
        void next();
      });
    },
    get idle() {
      return !running && !jobs.length;
    },
  };
}
