import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  chatMessages,
  notifications,
  outfits,
  plannerEvents,
  tryOnResults,
  users,
  wardrobeItems,
} from './schema.ts';
import { STUDIO_IMAGES, type PlannerConflict } from '../types.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error('A database error occurred. Please try again.', { cause: error });
}

export function hashImageData(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  photoUrl?: string,
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({
          email: email || existing[0].email,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'StyleAI Member',
        photoUrl: photoUrl || '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    const user = inserted[0];

    // Seed initial curated editorial starter garments into Postgres for brand-new accounts
    // so users immediately experience StyleAI's studio workflow and can edit/delete freely.
    const existingItems = await db
      .select({ id: wardrobeItems.id })
      .from(wardrobeItems)
      .where(eq(wardrobeItems.userId, user.id))
      .limit(1);

    if (existingItems.length === 0) {
      const seededItems = await db
        .insert(wardrobeItems)
        .values([
          {
            userId: user.id,
            name: 'Oxblood Satin Wrap Dress',
            category: 'Dresses',
            color: 'Oxblood',
            secondaryColor: 'Burgundy',
            pattern: 'Solid',
            style: 'Quiet Luxury',
            season: 'All Season',
            brand: 'Atelier Sample',
            size: user.clothingSize || 'M',
            imageUrl: STUDIO_IMAGES.oxbloodDress,
            imageHash: hashImageData(`starter:oxblood-dress:${user.id}`),
            status: 'available',
            isFavorite: true,
            wearCount: 3,
            notes: 'Fluid satin lapel dress suitable for dinners, gallery openings, and tailored events.',
          },
          {
            userId: user.id,
            name: 'Cream Ribbed Cashmere Knit',
            category: 'Tops',
            color: 'Ivory',
            secondaryColor: 'Cream',
            pattern: 'Ribbed',
            style: 'Minimalist',
            season: 'Fall/Winter',
            brand: 'Atelier Sample',
            size: user.clothingSize || 'M',
            imageUrl: STUDIO_IMAGES.cashmereKnit,
            imageHash: hashImageData(`starter:cashmere-knit:${user.id}`),
            status: 'available',
            isFavorite: true,
            wearCount: 6,
            notes: 'Sculpted turtleneck rib knit that layers cleanly under tailored coats.',
          },
          {
            userId: user.id,
            name: 'Sand Gabardine Trench Coat',
            category: 'Outerwear',
            color: 'Sand',
            secondaryColor: 'Beige',
            pattern: 'Solid',
            style: 'Tailored',
            season: 'Transitional',
            brand: 'Atelier Sample',
            size: user.clothingSize || 'M',
            imageUrl: STUDIO_IMAGES.sandTrench,
            imageHash: hashImageData(`starter:sand-trench:${user.id}`),
            status: 'available',
            isFavorite: false,
            wearCount: 4,
            notes: 'Belted double-breasted silhouette with dark horn buttons.',
          },
          {
            userId: user.id,
            name: 'Oxblood Sculpted Ankle Boots',
            category: 'Footwear',
            color: 'Oxblood',
            secondaryColor: 'Espresso',
            pattern: 'Solid',
            style: 'Minimalist',
            season: 'All Season',
            brand: 'Atelier Sample',
            size: user.shoeSize || '38',
            imageUrl: STUDIO_IMAGES.oxbloodBoots,
            imageHash: hashImageData(`starter:oxblood-boots:${user.id}`),
            status: 'available',
            isFavorite: true,
            wearCount: 5,
            notes: 'Polished calfskin ankle boots with architectural block heel.',
          },
        ])
        .returning();

      const dress = seededItems.find((i) => i.category === 'Dresses');
      const knit = seededItems.find((i) => i.category === 'Tops');
      const trench = seededItems.find((i) => i.category === 'Outerwear');
      const boots = seededItems.find((i) => i.category === 'Footwear');

      if (dress && boots) {
        await db.insert(outfits).values([
          {
            userId: user.id,
            name: 'Evening Oxblood Monochrome',
            occasion: 'Dinner',
            season: 'All Season',
            colorHarmony: 'Tonal Oxblood & Sand',
            rationale:
              'Anchors the fluid satin wrap dress with matching calfskin ankle boots and optional trench layering for sharp tonal balance.',
            itemIds: [dress.id, boots.id, ...(trench ? [trench.id] : [])],
            isSaved: true,
            feedback: 'like',
          },
          ...(knit && trench
            ? [
                {
                  userId: user.id,
                  name: 'Gallery Minimalist Layering',
                  occasion: 'Work',
                  season: 'Transitional',
                  colorHarmony: 'Ivory, Sand & Oxblood',
                  rationale:
                    'Warm cream ribbed texture softens the structured sand trench while deep oxblood boots punctuate the silhouette.',
                  itemIds: [knit.id, trench.id, boots.id],
                  isSaved: true,
                },
              ]
            : []),
        ]);
      }

      await db.insert(tryOnResults).values([
        {
          userId: user.id,
          garmentName: 'Oxblood Satin Wrap Dress',
          garmentCategory: 'Dresses',
          garmentImageUrl: STUDIO_IMAGES.oxbloodDress,
          modelPreset: 'Studio Classic',
          resultImageUrl: STUDIO_IMAGES.heroModel,
          promptNotes: 'Clean cyclorama studio try-on sample.',
          isSaved: true,
        },
        {
          userId: user.id,
          garmentName: 'Tailored Ivory Linen Ensemble',
          garmentCategory: 'Outerwear',
          garmentImageUrl: STUDIO_IMAGES.sandTrench,
          modelPreset: 'Minimalist Editorial',
          resultImageUrl: STUDIO_IMAGES.ivoryBlazerLook,
          promptNotes: 'Editorial studio lookbook reference.',
          isSaved: true,
        },
      ]);

      await db.insert(notifications).values({
        userId: user.id,
        type: 'daily',
        title: 'Welcome to your StyleAI atelier',
        message:
          'We added 4 curated starter garments and 2 studio try-on looks to your wardrobe. Upload your own pieces from camera or gallery anytime.',
        isRead: false,
      });
    }

    return user;
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function listWardrobe(userId: number) {
  try {
    return await db
      .select()
      .from(wardrobeItems)
      .where(eq(wardrobeItems.userId, userId))
      .orderBy(desc(wardrobeItems.createdAt));
  } catch (error) {
    wrapDbError('listWardrobe', error);
  }
}

export async function findDuplicateWardrobeItem(userId: number, imageHash: string) {
  try {
    const rows = await db
      .select({ id: wardrobeItems.id, name: wardrobeItems.name, imageUrl: wardrobeItems.imageUrl })
      .from(wardrobeItems)
      .where(and(eq(wardrobeItems.userId, userId), eq(wardrobeItems.imageHash, imageHash)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findDuplicateWardrobeItem', error);
  }
}

export async function listOutfits(userId: number) {
  try {
    return await db
      .select()
      .from(outfits)
      .where(eq(outfits.userId, userId))
      .orderBy(desc(outfits.createdAt));
  } catch (error) {
    wrapDbError('listOutfits', error);
  }
}

export async function listPlannerWithConflicts(userId: number) {
  try {
    const [events, allOutfits, allItems] = await Promise.all([
      db
        .select()
        .from(plannerEvents)
        .where(eq(plannerEvents.userId, userId))
        .orderBy(desc(plannerEvents.date)),
      db.select().from(outfits).where(eq(outfits.userId, userId)),
      db.select().from(wardrobeItems).where(eq(wardrobeItems.userId, userId)),
    ]);

    const outfitMap = new Map(allOutfits.map((o) => [o.id, o]));
    const itemMap = new Map(allItems.map((i) => [i.id, i]));

    return events.map((ev) => {
      const conflicts: PlannerConflict[] = [];
      if (ev.status !== 'cancelled' && ev.outfitId) {
        const outfit = outfitMap.get(ev.outfitId);
        if (outfit) {
          for (const itemId of outfit.itemIds) {
            const item = itemMap.get(itemId);
            if (!item) continue;
            if (item.status === 'laundry') {
              conflicts.push({
                type: 'laundry',
                itemId: item.id,
                message: `${item.name} is currently in laundry.`,
              });
            } else if (item.status === 'archived') {
              conflicts.push({
                type: 'archived',
                itemId: item.id,
                message: `${item.name} is archived and unavailable.`,
              });
            }
          }
        }

        // Repetition check: same outfit scheduled within 3 days
        const evTime = new Date(ev.date + 'T00:00:00Z').getTime();
        const repeated = events.find((other) => {
          if (other.id === ev.id || other.status === 'cancelled') return false;
          if (other.outfitId !== ev.outfitId) return false;
          const otherTime = new Date(other.date + 'T00:00:00Z').getTime();
          const diffDays = Math.abs(evTime - otherTime) / (1000 * 60 * 60 * 24);
          return diffDays <= 3;
        });
        if (repeated) {
          conflicts.push({
            type: 'repetition',
            message: `This look is also scheduled on ${repeated.date}.`,
          });
        }
      }

      return { ...ev, conflicts };
    });
  } catch (error) {
    wrapDbError('listPlannerWithConflicts', error);
  }
}

export async function listTryOnResults(userId: number) {
  try {
    return await db
      .select()
      .from(tryOnResults)
      .where(eq(tryOnResults.userId, userId))
      .orderBy(desc(tryOnResults.createdAt));
  } catch (error) {
    wrapDbError('listTryOnResults', error);
  }
}

export async function listChatMessages(userId: number) {
  try {
    return await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.userId, userId))
      .orderBy(chatMessages.createdAt);
  } catch (error) {
    wrapDbError('listChatMessages', error);
  }
}

export async function listNotifications(userId: number) {
  try {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt));
  } catch (error) {
    wrapDbError('listNotifications', error);
  }
}
