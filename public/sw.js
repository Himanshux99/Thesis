// Shows push messages. Nothing is cached.
self.addEventListener("push", (event) => {
  const { text, link } = event.data.json();
  event.waitUntil(self.registration.showNotification("Project Hub", { body: text, data: link }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data || "/"));
});
