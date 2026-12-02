import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  CONTACT_CHANNELS,
  STATS_LOCALES,
  STATS_PAGES,
  STATS_RANGES,
  buildReport,
  fieldOf,
  increment,
} from "../lib/stats.js";
import { requireAdmin } from "./admin.js";

const BOT_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse|preview|curl|wget|python/i;

const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("view"), page: z.enum(STATS_PAGES), locale: z.enum(STATS_LOCALES) }),
  z.object({ type: z.literal("contact"), channel: z.enum(CONTACT_CHANNELS) }),
  z.object({ type: z.literal("download"), id: z.string().min(1).max(100) }),
]);

const allowedOrigins = () => (process.env.CORS_ORIGIN ?? "").split(",").filter(Boolean);

export async function statsRoutes(app: FastifyInstance) {
  // `POST /api/stats`: tek bir olayı sayar. Sayaç hatası ziyaretçiyi etkilemez; yanıt gövdesizdir.
  app.post("/api/stats", { bodyLimit: 1024 }, async (req, reply) => {
    // Tarayıcı POST isteklerinde `Origin` gönderir; göndermeyen veya izin verilmeyen siteden gelen istek sayılmaz.
    const origin = req.headers.origin;
    if (!origin || !allowedOrigins().includes(origin)) return reply.code(403).send({ error: "Yasak" });

    const parsed = eventSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Geçersiz istek" });

    if (!BOT_PATTERN.test(req.headers["user-agent"] ?? "")) {
      try {
        // Tablonun şişmemesi için yalnızca var olan ürünlerin indirmeleri sayılır.
        if (parsed.data.type === "download") {
          const exists = await prisma.product.count({ where: { id: parsed.data.id } });
          if (!exists) return reply.code(204).send();
        }
        await increment(fieldOf(parsed.data));
      } catch (error) {
        req.log.error({ err: error }, "İstatistik yazılamadı");
      }
    }
    return reply.code(204).header("Cache-Control", "no-store").send();
  });

  // `GET /admin/stats?days=7|30|90`
  app.get<{ Querystring: { days?: string } }>("/admin/stats", { preHandler: requireAdmin }, async (req, reply) => {
    const range = STATS_RANGES.find((value) => value === Number(req.query.days));
    if (!range) return reply.code(400).send({ error: "Geçersiz dönem" });
    return buildReport(range);
  });
}
