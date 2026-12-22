import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  chatMessages,
  notifications,
  outfits,
  plannerEvents,
  tryOnResults,
  users,
  wardrobeItems,
} from './src/db/schema.ts';
import {
  findDuplicateWardrobeItem,
  getOrCreateUser,
  hashImageData,
  listChatMessages,
  listNotifications,
  listOutfits,
  listPlannerWithConflicts,
  listTryOnResults,
  listWardrobe,
} from './src/db/queries.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  analyzeGarmentImage,
  analyzeShoppingGaps,
  generateOutfitsFromWardrobe,
  generateStudioStylingBrief,
  generateVirtualTryOn,
  runStylistChat,
} from './src/lib/gemini.ts';
import { fetchLiveWeather } from './src/lib/weather.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

// Helper to ensure user row exists in Postgres and attach numeric userId
async function resolveDbUser(req: AuthRequest) {
  const tokenUser = req.user!;
  return getOrCreateUser(
    tokenUser.uid,
    tokenUser.email || '',
    tokenUser.name || '',
    tokenUser.picture || '',
  );
}

function getHttpError(err: unknown): { status: number; message: string } {
  const status =
    typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
      ? err.status
      : 500;
  const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
  return { status, message };
}

// Validation schemas
const profileUpdateSchema = z.object({
  displayName: z.string().trim().max(100).optional(),
  location: z.string().trim().min(1).max(80).optional(),
  budgetMonthly: z.number().int().min(0).max(50000).optional(),
  clothingSize: z.string().trim().max(20).optional(),
  shoeSize: z.string().trim().max(20).optional(),
  preferredColors: z.array(z.string().trim().max(40)).max(12).optional(),
  preferredStyles: z.array(z.string().trim().max(40)).max(12).optional(),
  preferredOccasions: z.array(z.string().trim().max(40)).max(12).optional(),
  notificationsEnabled: z.boolean().optional(),
  weatherAlertsEnabled: z.boolean().optional(),
  laundryWarningsEnabled: z.boolean().optional(),
  privacyHideProfile: z.boolean().optional(),
  subscriptionTier: z.enum(['Free', 'Atelier Pro']).optional(),
});

const wardrobeCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.enum(['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessories']),
  color: z.string().trim().min(1).max(50),
  secondaryColor: z.string().trim().max(50).optional().default(''),
  pattern: z.string().trim().max(50).optional().default('Solid'),
  style: z.string().trim().max(60).optional().default('Minimalist'),
  season: z.enum(['All Season', 'Spring/Summer', 'Fall/Winter', 'Transitional']).optional().default('All Season'),
  brand: z.string().trim().max(80).optional().default(''),
  size: z.string().trim().max(20).optional().default(''),
  imageUrl: z.string().min(1),
  status: z.enum(['available', 'laundry', 'archived']).optional().default('available'),
  notes: z.string().trim().max(500).optional().default(''),
  allowDuplicate: z.boolean().optional().default(false),
});

const wardrobeUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: z.enum(['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessories']).optional(),
  color: z.string().trim().min(1).max(50).optional(),
  secondaryColor: z.string().trim().max(50).optional(),
  pattern: z.string().trim().max(50).optional(),
  style: z.string().trim().max(60).optional(),
  season: z.enum(['All Season', 'Spring/Summer', 'Fall/Winter', 'Transitional']).optional(),
  brand: z.string().trim().max(80).optional(),
  size: z.string().trim().max(20).optional(),
  status: z.enum(['available', 'laundry', 'archived']).optional(),
  isFavorite: z.boolean().optional(),
  wearCount: z.number().int().min(0).optional(),
  lastWornDate: z.string().max(20).optional(),
  notes: z.string().trim().max(500).optional(),
});

const outfitUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  feedback: z.enum(['like', 'dislike']).nullable().optional(),
  isSaved: z.boolean().optional(),
  itemIds: z.array(z.number().int().positive()).min(1).max(8).optional(),
});

const plannerCreateSchema = z.object({
  outfitId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occasion: z.string().trim().max(60).optional().default('Everyday'),
  reminderTime: z.string().trim().max(20).optional().default('08:00'),
  notes: z.string().trim().max(400).optional().default(''),
});

const plannerUpdateSchema = z.object({
  outfitId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(1).max(120).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  occasion: z.string().trim().max(60).optional(),
  reminderTime: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(400).optional(),
  status: z.enum(['scheduled', 'worn', 'cancelled']).optional(),
});

// Public live weather endpoint (uses Open-Meteo, no key required)
app.get('/api/weather', async (req, res) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : 'Singapore';
    const weather = await fetchLiveWeather(city);
    res.json({ weather });
  } catch (error) {
    const { message } = getHttpError(error);
    res.status(400).json({ error: message });
  }
});

// Authenticated Profile & Bootstrap
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    res.json({ profile: user });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details supplied.' });
      return;
    }

    const updated = await db
      .update(users)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(users.id, user.id))
      .returning();

    if (parsed.data.subscriptionTier && parsed.data.subscriptionTier !== user.subscriptionTier) {
      await db.insert(notifications).values({
        userId: user.id,
        type: 'subscription',
        title: `Plan updated to ${parsed.data.subscriptionTier}`,
        message: `Your StyleAI membership preference is now set to ${parsed.data.subscriptionTier}.`,
        isRead: false,
      });
    }

    res.json({ profile: updated[0] });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.get('/api/profile/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const [items, userOutfits, events, tryOns, alerts, messages] = await Promise.all([
      listWardrobe(user.id),
      listOutfits(user.id),
      listPlannerWithConflicts(user.id),
      listTryOnResults(user.id),
      listNotifications(user.id),
      listChatMessages(user.id),
    ]);
    res.json({
      exportedAt: new Date().toISOString(),
      profile: user,
      wardrobeItems: items.map((i) => ({ ...i, imageUrl: i.imageUrl.startsWith('data:') ? '[embedded-image]' : i.imageUrl })),
      outfits: userOutfits,
      plannerEvents: events,
      tryOnResults: tryOns.map((t) => ({
        ...t,
        garmentImageUrl: t.garmentImageUrl.startsWith('data:') ? '[embedded-image]' : t.garmentImageUrl,
        resultImageUrl: t.resultImageUrl.startsWith('data:') ? '[embedded-image]' : t.resultImageUrl,
      })),
      notifications: alerts,
      chatMessages: messages,
    });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    await db.delete(users).where(eq(users.id, user.id));
    res.json({ deleted: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Digital Wardrobe CRUD + duplicate SHA-256 detection
app.get('/api/wardrobe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const items = await listWardrobe(user.id);
    res.json({ items });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/wardrobe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = wardrobeCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete the required clothing details.' });
      return;
    }

    const { allowDuplicate, ...data } = parsed.data;
    const isSafeUrl =
      data.imageUrl.startsWith('data:image/') || data.imageUrl.startsWith('/src/assets/images/');
    if (!isSafeUrl) {
      res.status(400).json({ error: 'Please upload a valid image file.' });
      return;
    }

    const imageHash = hashImageData(data.imageUrl);
    if (!allowDuplicate) {
      const duplicate = await findDuplicateWardrobeItem(user.id, imageHash);
      if (duplicate) {
        res.status(409).json({
          error: `This looks identical to "${duplicate.name}" already in your wardrobe.`,
          duplicate,
        });
        return;
      }
    }

    const inserted = await db
      .insert(wardrobeItems)
      .values({ ...data, userId: user.id, imageHash })
      .returning();

    res.status(201).json({ item: inserted[0] });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.patch('/api/wardrobe/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }
    const parsed = wardrobeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid clothing update fields.' });
      return;
    }

    const updated = await db
      .update(wardrobeItems)
      .set(parsed.data)
      .where(and(eq(wardrobeItems.id, itemId), eq(wardrobeItems.userId, user.id)))
      .returning();

    if (!updated.length) {
      res.status(404).json({ error: 'Wardrobe item not found.' });
      return;
    }

    // Create laundry conflict warning notification if scheduled outfits use this item
    if (parsed.data.status === 'laundry' && user.laundryWarningsEnabled) {
      const events = await listPlannerWithConflicts(user.id);
      const conflictEvents = events.filter((ev) =>
        ev.conflicts.some((c) => c.type === 'laundry' && c.itemId === itemId),
      );
      if (conflictEvents.length > 0) {
        await db.insert(notifications).values({
          userId: user.id,
          type: 'laundry',
          title: `Laundry conflict: ${updated[0].name}`,
          message: `Moved to laundry, affecting "${conflictEvents[0].title}" scheduled on ${conflictEvents[0].date}.`,
          isRead: false,
        });
      }
    }

    res.json({ item: updated[0] });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/wardrobe/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }

    const deleted = await db
      .delete(wardrobeItems)
      .where(and(eq(wardrobeItems.id, itemId), eq(wardrobeItems.userId, user.id)))
      .returning();

    if (!deleted.length) {
      res.status(404).json({ error: 'Wardrobe item not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// AI Garment Auto-Tagging (Vision)
app.post('/api/ai/analyze-garment', requireAuth, async (req: AuthRequest, res) => {
  try {
    await resolveDbUser(req);
    const schema = z.object({ imageUrl: z.string().min(20) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !parsed.data.imageUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Please upload a valid garment photograph.' });
      return;
    }
    const analysis = await analyzeGarmentImage(parsed.data.imageUrl);
    res.json({ analysis });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Outfits CRUD + AI Generator
app.get('/api/outfits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const rows = await listOutfits(user.id);
    res.json({ outfits: rows });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/generate-outfits', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const schema = z.object({
      occasion: z.string().trim().min(1).max(60).default('Work'),
      season: z.string().trim().min(1).max(60).default('All Season'),
      count: z.number().int().min(1).max(4).default(3),
      weatherSummary: z.string().max(160).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid outfit generator parameters.' });
      return;
    }

    const allItems = await listWardrobe(user.id);
    const available = allItems.filter((item) => item.status === 'available');
    if (available.length < 2) {
      res.status(400).json({
        error: 'Add at least 2 available items to your wardrobe to generate outfits.',
      });
      return;
    }

    const generated = await generateOutfitsFromWardrobe({
      items: available.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        color: i.color,
        pattern: i.pattern,
        style: i.style,
        season: i.season,
      })),
      occasion: parsed.data.occasion,
      season: parsed.data.season,
      weatherSummary: parsed.data.weatherSummary,
      preferences: {
        colors: user.preferredColors,
        styles: user.preferredStyles,
      },
      count: parsed.data.count,
    });

    if (generated.length === 0) {
      res.status(500).json({ error: 'Could not assemble a valid outfit. Please try again.' });
      return;
    }

    const saved = await db
      .insert(outfits)
      .values(
        generated.map((o) => ({
          userId: user.id,
          name: o.name,
          occasion: o.occasion,
          season: o.season,
          colorHarmony: o.colorHarmony,
          rationale: o.rationale,
          itemIds: o.itemIds,
          isSaved: false,
        })),
      )
      .returning();

    res.status(201).json({ outfits: saved });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.patch('/api/outfits/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const outfitId = Number(req.params.id);
    if (!Number.isInteger(outfitId) || outfitId <= 0) {
      res.status(400).json({ error: 'Invalid outfit ID.' });
      return;
    }
    const parsed = outfitUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid outfit update.' });
      return;
    }

    if (parsed.data.itemIds) {
      const owned = await listWardrobe(user.id);
      const ownedIds = new Set(owned.map((i) => i.id));
      if (!parsed.data.itemIds.every((id) => ownedIds.has(id))) {
        res.status(400).json({ error: 'Outfits can only include your own wardrobe items.' });
        return;
      }
    }

    const updated = await db
      .update(outfits)
      .set(parsed.data)
      .where(and(eq(outfits.id, outfitId), eq(outfits.userId, user.id)))
      .returning();

    if (!updated.length) {
      res.status(404).json({ error: 'Outfit not found.' });
      return;
    }
    res.json({ outfit: updated[0] });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/outfits/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const outfitId = Number(req.params.id);
    await db
      .delete(outfits)
      .where(and(eq(outfits.id, outfitId), eq(outfits.userId, user.id)));
    res.json({ deleted: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Outfit Planner + Conflict/Repetition Detection
app.get('/api/planner', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const events = await listPlannerWithConflicts(user.id);
    res.json({ events });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/planner', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = plannerCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid event title and date.' });
      return;
    }

    if (parsed.data.outfitId) {
      const owned = await db
        .select({ id: outfits.id })
        .from(outfits)
        .where(and(eq(outfits.id, parsed.data.outfitId), eq(outfits.userId, user.id)))
        .limit(1);
      if (!owned.length) {
        res.status(400).json({ error: 'Selected outfit was not found.' });
        return;
      }
    }

    const inserted = await db
      .insert(plannerEvents)
      .values({ ...parsed.data, userId: user.id })
      .returning();

    await db.insert(notifications).values({
      userId: user.id,
      type: 'event',
      title: `Scheduled: ${inserted[0].title}`,
      message: `Outfit plan set for ${inserted[0].date}${inserted[0].reminderTime ? ` at ${inserted[0].reminderTime}` : ''}.`,
      isRead: false,
    });

    const events = await listPlannerWithConflicts(user.id);
    const created = events.find((e) => e.id === inserted[0].id) || inserted[0];
    res.status(201).json({ event: created });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.patch('/api/planner/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const eventId = Number(req.params.id);
    const parsed = plannerUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid planner update.' });
      return;
    }

    const updated = await db
      .update(plannerEvents)
      .set(parsed.data)
      .where(and(eq(plannerEvents.id, eventId), eq(plannerEvents.userId, user.id)))
      .returning();

    if (!updated.length) {
      res.status(404).json({ error: 'Planned event not found.' });
      return;
    }

    // Increment wear count when marking an event as worn
    if (parsed.data.status === 'worn' && updated[0].outfitId) {
      const outfitRows = await db
        .select()
        .from(outfits)
        .where(and(eq(outfits.id, updated[0].outfitId), eq(outfits.userId, user.id)))
        .limit(1);
      if (outfitRows[0]) {
        const items = await listWardrobe(user.id);
        for (const itemId of outfitRows[0].itemIds) {
          const item = items.find((i) => i.id === itemId);
          if (item) {
            await db
              .update(wardrobeItems)
              .set({ wearCount: item.wearCount + 1, lastWornDate: updated[0].date })
              .where(eq(wardrobeItems.id, item.id));
          }
        }
      }
    }

    const events = await listPlannerWithConflicts(user.id);
    res.json({ event: events.find((e) => e.id === eventId) || updated[0] });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/planner/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const eventId = Number(req.params.id);
    await db
      .delete(plannerEvents)
      .where(and(eq(plannerEvents.id, eventId), eq(plannerEvents.userId, user.id)));
    res.json({ deleted: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// AI Virtual Try-On Studio (fashn.ai-inspired clean studio renders)
app.get('/api/try-on', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const results = await listTryOnResults(user.id);
    res.json({ results });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/try-on', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const schema = z.object({
      garmentImageUrl: z.string().min(20),
      garmentName: z.string().trim().min(1).max(120).default('Uploaded Garment'),
      garmentCategory: z
        .enum(['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessories'])
        .default('Dresses'),
      modelPreset: z.string().trim().max(60).default('Studio Classic'),
      stylingNotes: z.string().trim().max(300).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !parsed.data.garmentImageUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Please upload a garment photograph (PNG, JPG, or WebP).' });
      return;
    }

    const resultImageUrl = await generateVirtualTryOn({
      garmentImageDataUrl: parsed.data.garmentImageUrl,
      garmentName: parsed.data.garmentName,
      garmentCategory: parsed.data.garmentCategory,
      modelPreset: parsed.data.modelPreset,
      stylingNotes: parsed.data.stylingNotes,
    });

    const inserted = await db
      .insert(tryOnResults)
      .values({
        userId: user.id,
        garmentName: parsed.data.garmentName,
        garmentCategory: parsed.data.garmentCategory,
        garmentImageUrl: parsed.data.garmentImageUrl,
        modelPreset: parsed.data.modelPreset,
        resultImageUrl,
        promptNotes: parsed.data.stylingNotes,
        isSaved: true,
      })
      .returning();

    res.status(201).json({ result: inserted[0] });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/ai/try-on-brief', requireAuth, async (req: AuthRequest, res) => {
  try {
    await resolveDbUser(req);
    const schema = z.object({
      garmentImageUrl: z.string().min(20),
      garmentName: z.string().trim().min(1).max(120).default('Uploaded Garment'),
      garmentCategory: z
        .enum(['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessories'])
        .default('Dresses'),
      modelPreset: z.string().trim().max(60).default('Studio Classic'),
      stylingNotes: z.string().trim().max(300).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !parsed.data.garmentImageUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Please upload a garment photograph first.' });
      return;
    }

    const brief = await generateStudioStylingBrief({
      garmentImageDataUrl: parsed.data.garmentImageUrl,
      garmentName: parsed.data.garmentName,
      garmentCategory: parsed.data.garmentCategory,
      modelPreset: parsed.data.modelPreset,
      stylingNotes: parsed.data.stylingNotes,
    });

    res.json({ brief });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/try-on/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const id = Number(req.params.id);
    await db
      .delete(tryOnResults)
      .where(and(eq(tryOnResults.id, id), eq(tryOnResults.userId, user.id)));
    res.json({ deleted: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Conversational AI Fashion Assistant
app.get('/api/assistant/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const messages = await listChatMessages(user.id);
    res.json({ messages });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/assistant/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const schema = z.object({
      message: z.string().trim().min(1).max(1500),
      weatherSummary: z.string().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a styling question.' });
      return;
    }

    const [history, items] = await Promise.all([
      listChatMessages(user.id),
      listWardrobe(user.id),
    ]);

    const wardrobeSummary = items.length
      ? items
          .map((i) => `${i.name} (${i.category}, ${i.color}, ${i.style}, ${i.season}, status: ${i.status})`)
          .join('; ')
      : 'No items uploaded yet.';

    const profileSummary = `Location: ${user.location}; Styles: ${user.preferredStyles.join(', ')}; Colors: ${user.preferredColors.join(', ')}; Monthly budget: $${user.budgetMonthly}; Occasions: ${user.preferredOccasions.join(', ')}`;

    const userMsgRow = await db
      .insert(chatMessages)
      .values({ userId: user.id, role: 'user', content: parsed.data.message })
      .returning();

    const reply = await runStylistChat({
      history,
      userMessage: parsed.data.message,
      wardrobeSummary,
      profileSummary,
      weatherSummary: parsed.data.weatherSummary,
    });

    const assistantMsgRow = await db
      .insert(chatMessages)
      .values({ userId: user.id, role: 'assistant', content: reply })
      .returning();

    res.status(201).json({
      userMessage: userMsgRow[0],
      assistantMessage: assistantMsgRow[0],
    });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.delete('/api/assistant/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    await db.delete(chatMessages).where(eq(chatMessages.userId, user.id));
    res.json({ cleared: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Smart Wardrobe Gap & Shopping Assistant
app.post('/api/ai/shopping-gaps', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const items = await listWardrobe(user.id);
    const summary = items.length
      ? items.map((i) => `${i.name} (${i.category}, ${i.color}, ${i.style}, ${i.season})`).join('; ')
      : 'Empty wardrobe starting from scratch';

    const suggestions = await analyzeShoppingGaps({
      wardrobeSummary: summary,
      preferredStyles: user.preferredStyles,
      preferredColors: user.preferredColors,
      budgetMonthly: user.budgetMonthly,
      occasionFocus: user.preferredOccasions,
    });

    res.json({ suggestions });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Notifications & Reminders
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const rows = await listNotifications(user.id);
    res.json({ notifications: rows });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
    res.json({ ok: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/notifications/mark-all-read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveDbUser(req);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, user.id));
    res.json({ ok: true });
  } catch (error) {
    const { status, message } = getHttpError(error);
    res.status(status).json({ error: message });
  }
});

// Mount Vite middleware in development or serve static build in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StyleAI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StyleAI server:', err);
  process.exit(1);
});
