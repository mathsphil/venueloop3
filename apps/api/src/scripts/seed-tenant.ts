import "../env.js";

import { sql } from "drizzle-orm";

import { auth } from "../auth.js";
import { db } from "../db/client.js";
import { user, venue, venueMember } from "../db/auth-schema.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required env var: ${name}. Add it to .env at the repo root or apps/api/.env (e.g. SEED_ADMIN_EMAIL=you@example.com).`,
    );
  }
  return value;
}

async function findUserIdByEmail(email: string) {
  const normalized = email.toLowerCase();
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(sql`lower(${user.email}) = ${normalized}`)
    .limit(1);
  return rows[0]?.id ?? null;
}

async function main() {
  const adminEmail = requireEnv("SEED_ADMIN_EMAIL");
  const venueName = process.env.SEED_VENUE_NAME ?? "VenueLoop";
  const venueSlug = process.env.SEED_VENUE_SLUG ?? "venueloop";
  const timezone = process.env.SEED_VENUE_TIMEZONE ?? "Europe/London";

  let userId = await findUserIdByEmail(adminEmail);

  if (!userId) {
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!password) {
      throw new Error(
        `No Better Auth user found for ${adminEmail}. Either sign up first (e.g. POST ${process.env.BETTER_AUTH_URL ?? "http://localhost:3001"}/api/auth/sign-up/email), or set SEED_ADMIN_PASSWORD in .env so this script can create the user automatically.`,
      );
    }

    const name =
      process.env.SEED_ADMIN_NAME ??
      adminEmail.split("@")[0] ??
      "Admin";

    try {
      await auth.api.signUpEmail({
        body: {
          email: adminEmail,
          password,
          name,
        },
      });
    } catch {
      // User may already exist (e.g. signed up manually) — continue and resolve by email.
    }

    userId = await findUserIdByEmail(adminEmail);
    if (!userId) {
      throw new Error(
        "Could not create or find the admin user. If the email is already registered, use the same password you signed up with and remove SEED_ADMIN_PASSWORD, or sign in via the API first so the user row exists.",
      );
    }
  }

  const existingVenue = await db
    .select({ id: venue.id })
    .from(venue)
    .where(sql`lower(${venue.slug}) = ${venueSlug.toLowerCase()}`)
    .limit(1);

  const venueId =
    existingVenue[0]?.id ??
    (
      await db
        .insert(venue)
        .values({
          name: venueName,
          slug: venueSlug,
          timezone,
        })
        .returning({ id: venue.id })
    )[0]!.id;

  await db
    .insert(venueMember)
    .values({
      venueId,
      userId,
      role: "venue_admin",
    })
    .onConflictDoNothing({
      target: [venueMember.venueId, venueMember.userId],
    });

  console.log("Tenant seed complete", {
    venueId,
    venueSlug,
    adminEmail,
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
