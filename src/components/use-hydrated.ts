import { useSyncExternalStore } from "react";

// False until React is running, so a form cannot be submitted natively before then.
export const useHydrated = () => useSyncExternalStore(() => () => {}, () => true, () => false);
