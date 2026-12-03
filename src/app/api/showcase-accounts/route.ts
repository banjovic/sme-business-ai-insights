import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SHOWCASE_EMAILS } from "@/lib/showcase";

export const dynamic = "force-dynamic";

// Public endpoint: returns ONLY the seeded showcase (demo) accounts.
// Accounts registered by real users are never exposed here.
export async function GET() {
  try {
    const businesses = await prisma.business.findMany({
      where: { user: { email: { in: Array.from(SHOWCASE_EMAILS) } } },
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: "desc" },
    });

    const accounts = businesses.map((b) => ({
      id: b.id,
      name: b.name,
      email: b.user.email,
      sector: b.sector,
      location: b.location,
      isDemo: true,
      createdAt: b.createdAt.toISOString(),
    }));

    return NextResponse.json(accounts);
  } catch (err) {
    console.error("Failed to fetch showcase accounts:", err);
    return NextResponse.json({ error: "Failed to load showcase accounts" }, { status: 500 });
  }
}
