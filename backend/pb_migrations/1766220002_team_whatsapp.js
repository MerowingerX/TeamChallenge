/// <reference path="../pb_data/types.d.ts" />

// Optional WhatsApp group/channel invite link per team (shown as button in the app).
migrate((app) => {
  const teams = app.findCollectionByNameOrId("teams");
  teams.fields.add(new URLField({
    name: "whatsapp_url",
    onlyDomains: ["chat.whatsapp.com", "whatsapp.com", "www.whatsapp.com", "wa.me"],
  }));
  app.save(teams);
}, (app) => {
  const teams = app.findCollectionByNameOrId("teams");
  teams.fields.removeByName("whatsapp_url");
  app.save(teams);
});
