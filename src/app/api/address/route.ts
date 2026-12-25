import { NextResponse, type NextRequest } from "next/server";
import { isSignedIn, numberParam } from "@/lib/api-auth";
import { addressAt } from "@/lib/places";

/** The address at a point, for "Use my current location" in the listing form. */
export async function GET(request: NextRequest) {
  if (!(await isSignedIn(request))) return NextResponse.json({ address: null }, { status: 401 });
  const lat = numberParam(request, "lat");
  const lng = numberParam(request, "lng");
  return NextResponse.json({ address: lat != null && lng != null ? await addressAt(lat, lng) : null });
}
