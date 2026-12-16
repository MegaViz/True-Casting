import {
  NOTIFICATION_TYPES,
  type NotificationTypeDef,
} from "../../modules/notifications/notification-types";
import { whatsappTemplate } from "./templates";

it("uses stable parameter ordering and the requested template language", () => {
  expect(
    whatsappTemplate("application.selected", "te", {
      listingTitle: "Casting call",
      companyName: "Studio\nOne",
    }),
  ).toEqual({
    name: "application_selected",
    language: { code: "te" },
    components: [
      {
        type: "body",
        parameters: [
          { type: "text", text: "Studio One" },
          { type: "text", text: "Casting call" },
        ],
      },
    ],
  });
  expect(whatsappTemplate("chat.message", "en", {})).toBeNull();
  expect(whatsappTemplate("constructor", "en", {})).toBeNull();
  for (const [type, definition] of Object.entries<NotificationTypeDef>(
    NOTIFICATION_TYPES,
  )) {
    if (definition.whatsapp)
      expect(whatsappTemplate(type, "hi", {})).not.toBeNull();
  }
});
