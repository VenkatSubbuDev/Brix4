import { NextResponse, type NextRequest } from "next/server";
import { isSignedIn, numberParam } from "@/lib/api-auth";
import { nearbyPlaces } from "@/lib/places";

// Nearby places for the app; the website's property page asks lib/places directly.
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  if (!(await isSignedIn(request))) return NextResponse.json({ groups: [], centre: false }, { status: 401 });
  const text = (name: string) => request.nextUrl.searchParams.get(name)?.trim().slice(0, 80) || null;
  return NextResponse.json(
    await nearbyPlaces({ latitude: numberParam(request, "lat"), longitude: numberParam(request, "lng"), locality: text("locality"), city: text("city") ?? "" })
  );
}
