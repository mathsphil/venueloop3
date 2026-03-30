import "./env.js";

import { eq } from "drizzle-orm";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";

import { auth } from "./auth.js";
import { db } from "./db/client.js";
import { venue, venueMember } from "./db/auth-schema.js";
import { adminV1Router } from "./routes/v1/admin.js";

const app = express();
const port = Number(process.env.PORT) || 3001;

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  }),
);

app.all("/api/auth/*", toNodeHandler(auth));

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/v1", adminV1Router);

app.get("/api/me/venues", async (req, res) => {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session?.user?.id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const memberships = await db
    .select({
      venueId: venue.id,
      venueName: venue.name,
      venueSlug: venue.slug,
      role: venueMember.role,
    })
    .from(venueMember)
    .innerJoin(venue, eq(venue.id, venueMember.venueId))
    .where(eq(venueMember.userId, session.user.id));

  res.json({ memberships });
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
