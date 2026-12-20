/// <reference path="../pb_data/types.d.ts" />

// App settings: name, real client IP behind Caddy, rate limit for the QR login.
migrate((app) => {
  const settings = app.settings();
  settings.meta.appName = "TrainingsChallenge";
  if ($os.getenv("APP_URL")) {
    settings.meta.appURL = $os.getenv("APP_URL");
  }

  // Caddy sets X-Forwarded-For; trust it so rate limits work per client.
  settings.trustedProxy.headers = ["X-Forwarded-For"];
  settings.trustedProxy.useLeftmostIP = false;

  settings.rateLimits.enabled = true;
  settings.rateLimits.rules.push({
    label: "POST /api/tc/join",
    audience: "",
    duration: 60,
    maxRequests: 10,
  });

  // Daily backup at 03:00 (UTC) into pb_data/backups, keep two weeks.
  settings.backups.cron = "0 3 * * *";
  settings.backups.cronMaxKeep = 14;

  app.save(settings);
}, (app) => {
  const settings = app.settings();
  settings.rateLimits.rules = settings.rateLimits.rules.filter((r) => r.label !== "POST /api/tc/join");
  app.save(settings);
});
