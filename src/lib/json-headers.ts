// Sends the batch this page was drawn for, so the server can refuse a stale tab.
export const jsonHeaders = () => ({
  "content-type": "application/json",
  "x-batch": document.querySelector<HTMLElement>("[data-batch]")?.dataset.batch ?? "",
});
