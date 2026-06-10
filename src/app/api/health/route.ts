export async function GET() {
  return Response.json({
    status: "ok",
    service: "x-outreach-saas",
    timestamp: new Date().toISOString(),
  });
}