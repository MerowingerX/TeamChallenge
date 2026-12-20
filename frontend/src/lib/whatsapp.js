// WhatsApp integration without API: share links open WhatsApp with a prefilled text,
// the user picks the chat/group. Works on Android, iPhone and WhatsApp Web.

export function waShareUrl(text) {
  // api.whatsapp.com directly: the wa.me redirect breaks emojis.
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function openWhatsApp(text) {
  window.open(waShareUrl(text), "_blank", "noopener");
}
