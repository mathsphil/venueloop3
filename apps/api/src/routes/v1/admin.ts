import { and, eq } from "drizzle-orm";
import { fromNodeHeaders } from "better-auth/node";
import { Router } from "express";

import { auth } from "../../auth.js";
import { db } from "../../db/client.js";
import { venue, venueMember } from "../../db/auth-schema.js";

function jsonError(
  res: import("express").Response,
  status: number,
  code: string,
  message: string,
) {
  res.status(status).json({ error: { code, message } });
}

export const adminV1Router = Router();

adminV1Router.get("/venues", async (req, res) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session?.user?.id) {
    jsonError(res, 401, "UNAUTHORIZED", "Sign in required.");
    return;
  }

  const rows = await db
    .select({
      id: venue.id,
      name: venue.name,
      slug: venue.slug,
      timezone: venue.timezone,
      role: venueMember.role,
    })
    .from(venueMember)
    .innerJoin(venue, eq(venue.id, venueMember.venueId))
    .where(eq(venueMember.userId, session.user.id));

  res.json({ venues: rows });
});

adminV1Router.get("/venues/:venueId", async (req, res) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session?.user?.id) {
    jsonError(res, 401, "UNAUTHORIZED", "Sign in required.");
    return;
  }

  const { venueId } = req.params;

  const venueRow = await db
    .select({
      id: venue.id,
      name: venue.name,
      slug: venue.slug,
      timezone: venue.timezone,
    })
    .from(venue)
    .where(eq(venue.id, venueId))
    .limit(1);

  if (!venueRow[0]) {
    jsonError(res, 404, "NOT_FOUND", "Venue not found.");
    return;
  }

  const membership = await db
    .select({ role: venueMember.role })
    .from(venueMember)
    .where(
      and(
        eq(venueMember.venueId, venueId),
        eq(venueMember.userId, session.user.id),
      ),
    )
    .limit(1);

  if (!membership[0]) {
    jsonError(
      res,
      403,
      "FORBIDDEN",
      "You do not have access to this venue.",
    );
    return;
  }

  res.json({
    venue: { ...venueRow[0], role: membership[0].role },
  });
});
