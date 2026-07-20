import { getXAuthContext } from "../../../../../lib/auth/x-auth-context";
import { getCampaignLeadsWithStatus } from "../../../../../lib/campaign/queries";
import { apiError, UNAUTHORIZED } from "../../../../../lib/http/api-error";

type RouteParams = {
  params: Promise<{ id: string }>;
};

const CSV_COLUMNS = [
  "username",
  "display_name",
  "x_url",
  "lead_status",
  "message_status",
  "sent_at",
  "error",
  "job_attempts",
] as const;

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request, { params }: RouteParams) {
  const auth = await getXAuthContext();
  if (!auth) {
    return UNAUTHORIZED();
  }

  const { id } = await params;
  const format = new URL(request.url).searchParams.get("format") === "json" ? "json" : "csv";

  const leads = await getCampaignLeadsWithStatus(id, auth.userId);
  if (leads === null) {
    return apiError("Campaign not found", 404, "not_found");
  }

  if (format === "json") {
    return new Response(JSON.stringify(leads, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="campaign-${id}.json"`,
      },
    });
  }

  const rows = [
    CSV_COLUMNS.join(","),
    ...leads.map((lead) => CSV_COLUMNS.map((col) => csvEscape(lead[col])).join(",")),
  ];

  return new Response(rows.join("\n"), {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="campaign-${id}.csv"`,
    },
  });
}
