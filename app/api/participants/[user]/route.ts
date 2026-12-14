import { NextResponse } from "next/server";

type Context = { params: Promise<{ user: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { user } = await params;
  if (!/^[a-z0-9_-]{1,64}$/i.test(user)) {
    return NextResponse.json({ error: "Invalid handle" }, { status: 400 });
  }

  try {
    const response = await fetch("https://www.kaggle.com/api/i/users.ProfileService/GetProfile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userName: user }),
      signal: AbortSignal.timeout(6500),
      next: { revalidate: 86400 },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: response.status === 429 ? 429 : 502 });
    }
    const profile = await response.json();
    if (profile.userName?.toLowerCase() !== user.toLowerCase()) {
      return NextResponse.json({ error: "Unknown participant" }, { status: 404 });
    }
    const { gitHubUserName, websiteUrl, bio, tagline } = profile;
    return NextResponse.json({ gitHubUserName, websiteUrl, bio, tagline }, {
      headers: { "Cache-Control": "public, s-maxage=86400" },
    });
  } catch {
    return NextResponse.json({ error: "Profile temporarily unavailable" }, { status: 503 });
  }
}
