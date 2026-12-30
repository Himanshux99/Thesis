// Next's internal request store: unlike cookies(), it can be read synchronously, which choosing a database client needs.
// If a Next upgrade changes it, every copy silently shows the normal data, so open the switcher after upgrading.
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external.js";
import { isStage, type Stage } from "./sim-stages";

export const switcherOn = () => process.env.NODE_ENV === "development" || process.env.ACCOUNT_SWITCHER === "on";

// Which testing copy this request asked for. null is the normal data, as are scripts, cron and tests.
export function currentStage(): Stage | null {
  if (!switcherOn()) return null;
  const store = workUnitAsyncStorage.getStore();
  const value = store?.type === "request" ? store.cookies.get("sim")?.value : undefined;
  return isStage(value) ? value : null;
}

// The app's schema name plus a suffix, so a copy can never be the real or the test schema.
export function stageUrl(url: string, stage: Stage) {
  const next = new URL(url);
  next.searchParams.set("schema", `${next.searchParams.get("schema") ?? "public"}_sim_${stage}`);
  return next.toString();
}
