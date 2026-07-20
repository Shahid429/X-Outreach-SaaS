import { xApiFetch } from "../x/client";

export type ResolvedLead = {
  xUserId: string;
  username: string;
  displayName: string;
  receivesYourDm: boolean;
};

export async function resolveLeadByUsername(username: string, accessToken: string) {
  const url = new URL(`https://api.x.com/2/users/by/username/${encodeURIComponent(username)}`);
  url.searchParams.set("user.fields", "receives_your_dm,name,username,profile_image_url");

  const response = await xApiFetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    return {
      ok: false as const,
      error: `lookup_failed_${response.status}:${text}`,
    };
  }

  const payload = (await response.json()) as {
    data?: {
      id?: string;
      username?: string;
      name?: string;
      receives_your_dm?: boolean;
    };
  };

  if (!payload.data?.id || !payload.data.username) {
    return {
      ok: false as const,
      error: "lookup_missing_data",
    };
  }

  return {
    ok: true as const,
    data: {
      xUserId: payload.data.id,
      username: payload.data.username,
      displayName: payload.data.name ?? payload.data.username,
      receivesYourDm: payload.data.receives_your_dm ?? true,
    } satisfies ResolvedLead,
  };
}
