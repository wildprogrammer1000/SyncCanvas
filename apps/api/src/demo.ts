import Redis from "ioredis";
import { ServiceUnavailableException } from "@nestjs/common";
import { digest, secret } from "./access";
export const redis = new Redis(process.env.REDIS_URL!, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
});
export const isTrial = (name: string) => /^demo-[A-Za-z0-9_-]{43}$/.test(name);
export const trialKey = (id: string) => "sync:demo:" + digest(id);
const ttl = 7200;
export async function createTrial() {
  const id = "demo-" + secret();
  try {
    if (!(await redis.set(trialKey(id), Buffer.from([0, 0]), "EX", ttl, "NX")))
      throw Error("Duplicate trial");
    return { id };
  } catch {
    throw new ServiceUnavailableException(
      "체험 보드를 만들 수 없습니다. 잠시 후 다시 시도하세요.",
    );
  }
}
export async function saveTrial(id: string, state: Buffer) {
  if (state.length > 256 * 1024) throw Error("Demo size limit");
  // Never extend the lifetime or recreate an expired board on delayed writes.
  return redis.set(trialKey(id), state, "KEEPTTL", "XX");
}
