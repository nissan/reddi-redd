import { catalogDocument } from "../../../../src/a2ui/catalog.ts";

// The A2UI catalog this app's concierge renders (#82). Its URL is the catalogId in every createSurface message.
export const dynamic = "force-static";

export function GET() {
  return Response.json(catalogDocument(), {
    headers: { "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" },
  });
}
