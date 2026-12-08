import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { productInclude, serializeProduct } from "../lib/serialize.js";
import { signAdminToken, verifyAdminToken } from "../lib/auth.js";
import { slugify } from "../lib/slug.js";
import { uploadMedia } from "../lib/cloudinary.js";

const COOKIE_NAME = "greenpi_admin";
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as "none" | "lax",
  path: "/",
};

const locationInput = z.object({
  adTr: z.string().min(1),
  adEn: z.string().nullable().optional(),
  adRu: z.string().nullable().optional(),
  adAr: z.string().nullable().optional(),
  adAz: z.string().nullable().optional(),
  aciklamaTr: z.string().nullable().optional(),
  aciklamaEn: z.string().nullable().optional(),
  aciklamaRu: z.string().nullable().optional(),
  aciklamaAr: z.string().nullable().optional(),
  aciklamaAz: z.string().nullable().optional(),
  sira: z.number().int().optional(),
  xPercent: z.number().min(0).max(100).nullable().optional(),
  yPercent: z.number().min(0).max(100).nullable().optional(),
});

const categoryInput = z.object({
  adTr: z.string().min(1),
  adEn: z.string().nullable().optional(),
  adRu: z.string().nullable().optional(),
  adAr: z.string().nullable().optional(),
  adAz: z.string().nullable().optional(),
  aciklamaTr: z.string().nullable().optional(),
  aciklamaEn: z.string().nullable().optional(),
  aciklamaRu: z.string().nullable().optional(),
  aciklamaAr: z.string().nullable().optional(),
  aciklamaAz: z.string().nullable().optional(),
  sira: z.number().int().optional(),
});

const passwordInput = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

async function getAdminPasswordHash(): Promise<string | null> {
  const settings = await prisma.adminSettings.findUnique({ where: { id: "admin" } });
  return settings?.passwordHash ?? process.env.ADMIN_PASSWORD_HASH ?? null;
}

const productInput = z.object({
  marka: z.string().min(1),
  urunTr: z.string().min(1),
  urunEn: z.string().nullable().optional(),
  urunRu: z.string().nullable().optional(),
  urunAr: z.string().nullable().optional(),
  urunAz: z.string().nullable().optional(),
  katalogLink: z.string().url().nullable().optional(),
  urunWebLink: z.string().url().nullable().optional(),
  datasheetLink: z.string().url().nullable().optional(),
  gorselUrl: z.string().nullable().optional(),
  model3dUrl: z.string().nullable().optional(),
  aciklamaTr: z.string().nullable().optional(),
  aciklamaEn: z.string().nullable().optional(),
  aciklamaRu: z.string().nullable().optional(),
  aciklamaAr: z.string().nullable().optional(),
  aciklamaAz: z.string().nullable().optional(),
  yayinda: z.boolean().optional(),
  lokasyonlar: z.array(z.string()).default([]),
  kategoriler: z.array(z.string()).default([]),
});

// Ürün-lokasyon bağlantılarını sıra bilgisiyle hazırlar: daha önce bağlı olan lokasyonlarda
// mevcut sıra korunur, yeni eklenen lokasyonlarda ürün listenin sonuna eklenir.
async function buildLocationLinks(locationIds: string[], existing: Map<string, number> = new Map()) {
  const uniqueIds = Array.from(new Set(locationIds));
  const newIds = uniqueIds.filter((id) => !existing.has(id));
  const maxRows = newIds.length
    ? await prisma.productLocation.groupBy({
        by: ["locationId"],
        where: { locationId: { in: newIds } },
        _max: { sira: true },
      })
    : [];
  const maxByLocation = new Map(maxRows.map((r) => [r.locationId, r._max.sira ?? 0]));
  return uniqueIds.map((locationId) => ({
    locationId,
    sira: existing.get(locationId) ?? (maxByLocation.get(locationId) ?? 0) + 1,
  }));
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE_NAME];
  if (!token || !verifyAdminToken(token)) {
    reply.code(401).send({ error: "Yetkisiz" });
  }
}

export async function adminRoutes(app: FastifyInstance) {
  app.post<{ Body: { password?: string } }>("/admin/login", async (req, reply) => {
    const password = req.body?.password;
    const hash = await getAdminPasswordHash();
    if (!hash || !password || !(await bcrypt.compare(password, hash))) {
      return reply.code(401).send({ error: "Sifre yanlis" });
    }
    const token = signAdminToken();
    reply.setCookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: 60 * 60 * 12 });
    return { ok: true };
  });

  app.post("/admin/logout", async (req, reply) => {
    reply.clearCookie(COOKIE_NAME, cookieOptions);
    return { ok: true };
  });

  app.get("/admin/me", { preHandler: requireAdmin }, async () => {
    return { ok: true };
  });

  app.put("/admin/password", { preHandler: requireAdmin }, async (req, reply) => {
    const parsed = passwordInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const { currentPassword, newPassword } = parsed.data;

    const hash = await getAdminPasswordHash();
    if (!hash || !(await bcrypt.compare(currentPassword, hash))) {
      return reply.code(401).send({ error: "Mevcut sifre yanlis" });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await prisma.adminSettings.upsert({
      where: { id: "admin" },
      update: { passwordHash: newHash },
      create: { id: "admin", passwordHash: newHash },
    });

    return { ok: true };
  });

  app.post<{ Querystring: { folder?: string } }>(
    "/admin/upload",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const folder =
        req.query.folder === "hero-videos"
          ? "hero-videos"
          : req.query.folder === "product-models"
            ? "product-models"
            : "product-images";
      const file = await req.file();
      if (!file) return reply.code(400).send({ error: "Dosya bulunamadi" });

      const buffer = await file.toBuffer();
      const url = await uploadMedia(buffer, file.mimetype, folder);
      return { url };
    }
  );

  app.get("/admin/products", { preHandler: requireAdmin }, async () => {
    const products = await prisma.product.findMany({
      include: productInclude,
      orderBy: [{ marka: "asc" }, { urunTr: "asc" }],
    });
    return products.map(serializeProduct);
  });

  app.post("/admin/products", { preHandler: requireAdmin }, async (req, reply) => {
    const parsed = productInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const data = parsed.data;

    const baseId = slugify(`${data.marka}-${data.urunTr}`);
    let id = baseId;
    let n = 1;
    while (await prisma.product.findUnique({ where: { id } })) {
      n += 1;
      id = `${baseId}-${n}`;
    }

    const locationLinks = await buildLocationLinks(data.lokasyonlar);

    const created = await prisma.product.create({
      data: {
        id,
        marka: data.marka,
        urunTr: data.urunTr,
        urunEn: data.urunEn ?? null,
        urunRu: data.urunRu ?? null,
        urunAr: data.urunAr ?? null,
        urunAz: data.urunAz ?? null,
        katalogLink: data.katalogLink ?? null,
        urunWebLink: data.urunWebLink ?? null,
        datasheetLink: data.datasheetLink ?? null,
        gorselUrl: data.gorselUrl ?? null,
        model3dUrl: data.model3dUrl ?? null,
        aciklamaTr: data.aciklamaTr ?? null,
        aciklamaEn: data.aciklamaEn ?? null,
        aciklamaRu: data.aciklamaRu ?? null,
        aciklamaAr: data.aciklamaAr ?? null,
        aciklamaAz: data.aciklamaAz ?? null,
        yayinda: data.yayinda ?? true,
        lokasyonlar: { createMany: { data: locationLinks } },
        kategoriler: { createMany: { data: data.kategoriler.map((categoryId) => ({ categoryId })) } },
      },
      include: productInclude,
    });

    return serializeProduct(created);
  });

  app.put<{ Params: { id: string } }>(
    "/admin/products/:id",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const parsed = productInput.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const data = parsed.data;
      const { id } = req.params;

      const exists = await prisma.product.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Urun bulunamadi" });

      const currentLinks = await prisma.productLocation.findMany({ where: { productId: id } });
      const locationLinks = await buildLocationLinks(
        data.lokasyonlar,
        new Map(currentLinks.map((l) => [l.locationId, l.sira])),
      );

      await prisma.$transaction([
        prisma.productLocation.deleteMany({ where: { productId: id } }),
        prisma.productCategory.deleteMany({ where: { productId: id } }),
        prisma.product.update({
          where: { id },
          data: {
            marka: data.marka,
            urunTr: data.urunTr,
            urunEn: data.urunEn ?? null,
            urunRu: data.urunRu ?? null,
            urunAr: data.urunAr ?? null,
            urunAz: data.urunAz ?? null,
            katalogLink: data.katalogLink ?? null,
            urunWebLink: data.urunWebLink ?? null,
            datasheetLink: data.datasheetLink ?? null,
            gorselUrl: data.gorselUrl ?? null,
            model3dUrl: data.model3dUrl ?? null,
            aciklamaTr: data.aciklamaTr ?? null,
            aciklamaEn: data.aciklamaEn ?? null,
            aciklamaRu: data.aciklamaRu ?? null,
            aciklamaAr: data.aciklamaAr ?? null,
            aciklamaAz: data.aciklamaAz ?? null,
            yayinda: data.yayinda ?? true,
            lokasyonlar: { createMany: { data: locationLinks } },
            kategoriler: { createMany: { data: data.kategoriler.map((categoryId) => ({ categoryId })) } },
          },
        }),
      ]);

      const updated = await prisma.product.findUniqueOrThrow({ where: { id }, include: productInclude });
      return serializeProduct(updated);
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/admin/products/:id",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const exists = await prisma.product.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Urun bulunamadi" });
      await prisma.product.delete({ where: { id } });
      return { ok: true };
    }
  );

  app.get("/admin/locations", { preHandler: requireAdmin }, async () => {
    return prisma.location.findMany({ orderBy: { sira: "asc" } });
  });

  app.post("/admin/locations", { preHandler: requireAdmin }, async (req, reply) => {
    const parsed = locationInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const data = parsed.data;

    const baseId = slugify(data.adTr);
    let id = baseId;
    let n = 1;
    while (await prisma.location.findUnique({ where: { id } })) {
      n += 1;
      id = `${baseId}-${n}`;
    }

    const maxSira = await prisma.location.aggregate({ _max: { sira: true } });
    const created = await prisma.location.create({
      data: {
        id,
        adTr: data.adTr,
        adEn: data.adEn ?? null,
        adRu: data.adRu ?? null,
        adAr: data.adAr ?? null,
        adAz: data.adAz ?? null,
        aciklamaTr: data.aciklamaTr ?? null,
        aciklamaEn: data.aciklamaEn ?? null,
        aciklamaRu: data.aciklamaRu ?? null,
        aciklamaAr: data.aciklamaAr ?? null,
        aciklamaAz: data.aciklamaAz ?? null,
        sira: data.sira ?? (maxSira._max.sira ?? 0) + 1,
        xPercent: data.xPercent ?? null,
        yPercent: data.yPercent ?? null,
      },
    });
    return created;
  });

  app.put<{ Params: { id: string } }>(
    "/admin/locations/:id",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const parsed = locationInput.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const data = parsed.data;
      const { id } = req.params;

      const exists = await prisma.location.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Lokasyon bulunamadi" });

      const updated = await prisma.location.update({
        where: { id },
        data: {
          adTr: data.adTr,
          adEn: data.adEn ?? null,
          adRu: data.adRu ?? null,
          adAr: data.adAr ?? null,
          adAz: data.adAz ?? null,
          aciklamaTr: data.aciklamaTr ?? null,
          aciklamaEn: data.aciklamaEn ?? null,
          aciklamaRu: data.aciklamaRu ?? null,
          aciklamaAr: data.aciklamaAr ?? null,
          aciklamaAz: data.aciklamaAz ?? null,
          sira: data.sira ?? exists.sira,
          xPercent: data.xPercent ?? null,
          yPercent: data.yPercent ?? null,
        },
      });
      return updated;
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/admin/locations/:id",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const exists = await prisma.location.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Lokasyon bulunamadi" });
      await prisma.location.delete({ where: { id } });
      return { ok: true };
    }
  );

  // Bir lokasyondaki ürünlerin gösterim sırası (sitede mekana tıklanınca açılan liste).
  app.get<{ Params: { id: string } }>(
    "/admin/locations/:id/product-order",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const exists = await prisma.location.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Lokasyon bulunamadi" });

      const links = await prisma.productLocation.findMany({
        where: { locationId: id },
        include: {
          product: { select: { id: true, marka: true, urunTr: true, gorselUrl: true, yayinda: true } },
        },
        orderBy: [{ sira: "asc" }, { product: { marka: "asc" } }, { product: { urunTr: "asc" } }],
      });
      return links.map((l) => ({ ...l.product, sira: l.sira }));
    }
  );

  app.put<{ Params: { id: string } }>(
    "/admin/locations/:id/product-order",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const parsed = z.object({ productIds: z.array(z.string()) }).safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const { productIds } = parsed.data;
      const { id } = req.params;

      const links = await prisma.productLocation.findMany({
        where: { locationId: id },
        select: { productId: true },
      });
      const linked = new Set(links.map((l) => l.productId));
      const unique = new Set(productIds);
      if (
        unique.size !== productIds.length ||
        unique.size !== linked.size ||
        productIds.some((pid) => !linked.has(pid))
      ) {
        return reply
          .code(409)
          .send({ error: "Ürün listesi güncel değil, sayfayı yenileyip tekrar deneyin" });
      }

      await prisma.$transaction(
        productIds.map((productId, index) =>
          prisma.productLocation.update({
            where: { productId_locationId: { productId, locationId: id } },
            data: { sira: index + 1 },
          })
        )
      );
      return { ok: true };
    }
  );

  app.get("/admin/categories", { preHandler: requireAdmin }, async () => {
    return prisma.category.findMany({ orderBy: { sira: "asc" } });
  });

  app.post("/admin/categories", { preHandler: requireAdmin }, async (req, reply) => {
    const parsed = categoryInput.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const data = parsed.data;

    const baseId = slugify(data.adTr);
    let id = baseId;
    let n = 1;
    while (await prisma.category.findUnique({ where: { id } })) {
      n += 1;
      id = `${baseId}-${n}`;
    }

    const maxSira = await prisma.category.aggregate({ _max: { sira: true } });
    const created = await prisma.category.create({
      data: {
        id,
        adTr: data.adTr,
        adEn: data.adEn,
        adRu: data.adRu,
        adAr: data.adAr,
        adAz: data.adAz,
        aciklamaTr: data.aciklamaTr,
        aciklamaEn: data.aciklamaEn,
        aciklamaRu: data.aciklamaRu,
        aciklamaAr: data.aciklamaAr,
        aciklamaAz: data.aciklamaAz,
        sira: data.sira ?? (maxSira._max.sira ?? 0) + 1,
      },
    });
    return created;
  });

  app.put<{ Params: { id: string } }>(
    "/admin/categories/:id",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const parsed = categoryInput.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
      const data = parsed.data;
      const { id } = req.params;

      const exists = await prisma.category.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Kategori bulunamadi" });

      const updated = await prisma.category.update({
        where: { id },
        data: {
          adTr: data.adTr,
          adEn: data.adEn,
          adRu: data.adRu,
          adAr: data.adAr,
          adAz: data.adAz,
          aciklamaTr: data.aciklamaTr,
          aciklamaEn: data.aciklamaEn,
          aciklamaRu: data.aciklamaRu,
          aciklamaAr: data.aciklamaAr,
          aciklamaAz: data.aciklamaAz,
          sira: data.sira ?? exists.sira,
        },
      });
      return updated;
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/admin/categories/:id",
    { preHandler: requireAdmin },
    async (req, reply) => {
      const { id } = req.params;
      const exists = await prisma.category.findUnique({ where: { id } });
      if (!exists) return reply.code(404).send({ error: "Kategori bulunamadi" });
      await prisma.category.delete({ where: { id } });
      return { ok: true };
    }
  );
}
